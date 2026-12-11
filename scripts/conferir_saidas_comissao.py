#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Saídas de uma comissão em um ano, por tipo, conclusividade e categoria de PL.

Fonte: Dados Abertos da ALESP.

Uso:
    python scripts/conferir_saidas_comissao.py --comissao CCJR --ano 2026
    python scripts/conferir_saidas_comissao.py --comissao CCJR --ano 2026 --relatorio

Fonte principal:
    dados_abertos/deliberacoes-comissoes.xml

O XML traz elementos <reuniaoDeliberacao>, mas nem todo elemento é saída.
Conta-se somente registro que emite parecer da comissão — favorável, contrário
ou outro — registra proposição aprovada/rejeitada conclusivamente, ou registra
resultado `Aprovado o projeto`, `Aprovado o substitutivo`, `Aprovado o PDL`.
O XML traz:
    - deliberacao
    - dtReuniao
    - idProcesso
    - idReuniao
    - nrOrdem

Cada ocorrência conta; a mesma proposição pode ter mais de uma saída no ano.
Eventos internos como vista, cota, juntada, voto vencido, registros sem emissão/rejeição de parecer ou resultado
conclusivo reconhecido não contam. `Rejeitado o voto` conta como emissão/
rejeição de parecer. `Ciência do vencedor`, `Ciência do voto vencedor`,
`Ciência do voto vencido`, `Ciência do vencido`, `Aprovado o voto vencedor`,
`Aprovado o voto vencido`, `Aprovado o vencedor`, `Aprovado o vencido` ou
equivalente não contam como saída; são listados como registros descartados
porque `Rejeitado o voto` já contou. Um prefixo como "[SEM EFEITO]" não conta
por si só, mas também não invalida um registro que contém emissão de parecer
ou resultado conclusivo.
A comissão vem de reunioes-comissoes.xml + comissoes-permanentes.xml.
O ano é o ano de dtReuniao, não o ano legislativo da proposição.

Conclusividade (C/NC), na ausência de campo próprio, é inferida quando o
texto normalizado de <deliberacao> contém "conclusiv". Redação Final é
registrada em coluna própria quando o texto contém "redação final";
não entra no tipo PL/PR/PLC nem em C/NC. Este critério foi verificado contra
a regra atual de Entradas (despacho inicial + espécie + tramitação) na
CCJR 2026, sem divergências. Redação Final só é esperada na CCJR, mas o
script conta o registro na comissão onde ele aparece.

Tipos vêm de proposituras.xml (idDocumento + idNatureza):
    PL, PR, PLC, PEC, PDL, Moções; Processos quando resolvidos pela API
    (nomes internos de Entradas: PL, PR, PLC, PEC, Processos, PDL, Moções)
Registros fora de proposituras.xml são tratados como Processos quando a API
pública do portal resolve os metadados; sem metadados, são ignorados.

Categorias de PL, mutuamente exclusivas, reutilizam a lógica de Entradas:
    Outros, Denominação, Utilidade Pública, Datas Comemorativas,
    Municípios de Interesse Turístico ou Estância Turística.
Prioridade: Denominação > Utilidade Pública > Datas Comemorativas > Turismo >
Outros. Critérios: palavras-chave, palavras-chave-processo, ementa.

Gera (slug = <sigla>_<ano>, em minúsculas):
    dados_abertos/saidas_<slug>.csv
    dados_abertos/contagem_saidas_<slug>.csv
    dados_abertos/saidas_conclusivo_<slug>.csv
    dados_abertos/saidas_pl_categorias_<slug>.csv
    dados_abertos/saidas_pl_categorias_contagem_<slug>.csv
    dados_abertos/redacoes_finais_<slug>.csv
    dados_abertos/<slug>_saidas_relatorio.html   (somente com --relatorio)
    dados_abertos/saidas_comissoes.json           (índice da intranet)
"""

from __future__ import annotations

import argparse
import collections
import csv
import json
import re
import sys
from datetime import datetime
from html import escape
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DADOS_DIR = BASE_DIR / "dados_abertos"
SCRIPTS_DIR = BASE_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import conferir_entradas_comissao as entradas  # noqa: E402

# Reaproveita normalização, tipos, categorias, leitura e renderização base.
normalizar = entradas.normalizar
chave_busca = entradas.chave_busca
mil = entradas.mil
data_br = entradas.data_br
gravar_csv = entradas.gravar_csv
COMISSOES_CONHECIDAS = entradas.COMISSOES_CONHECIDAS
ORDEM_TIPOS = entradas.ORDEM_TIPOS
CATEGORIA_OUTROS = entradas.CATEGORIA_OUTROS
CATEGORIA_DENOMINACAO = entradas.CATEGORIA_DENOMINACAO
CATEGORIA_UTILIDADE_PUBLICA = entradas.CATEGORIA_UTILIDADE_PUBLICA
CATEGORIA_DATAS_COMEMORATIVAS = entradas.CATEGORIA_DATAS_COMEMORATIVAS
CATEGORIA_TURISMO = entradas.CATEGORIA_TURISMO
ESTILO_RELATORIO = entradas.ESTILO_RELATORIO
_truncar = entradas._truncar
_slug_ancora = entradas._slug_ancora

CATEGORIAS_PL = [
    CATEGORIA_OUTROS,
    CATEGORIA_DENOMINACAO,
    CATEGORIA_UTILIDADE_PUBLICA,
    CATEGORIA_DATAS_COMEMORATIVAS,
    CATEGORIA_TURISMO,
]

PROPOSITURAS_XML = DADOS_DIR / "proposituras.xml"
COMISSOES_XML = DADOS_DIR / "comissoes-permanentes.xml"
TRAMITACOES_XML = DADOS_DIR / "tramitacao.xml"
REUNIOES_XML = DADOS_DIR / "reunioes-comissoes.xml"
DELIBERACOES_XML = DADOS_DIR / "deliberacoes-comissoes.xml"
PALAVRAS_CHAVE_XML = DADOS_DIR / "palavras-chave.xml"
PALAVRAS_CHAVE_PROCESSO_XML = DADOS_DIR / "palavras-chave-processo.xml"
META_DOWNLOAD = DADOS_DIR / "download_meta.json"
INDICE_RELATORIOS = DADOS_DIR / "saidas_comissoes.json"
URL_DADOS_ABERTOS = entradas.URL_DADOS_ABERTOS

CLASSE_SAIDA = "Saída"
CLASSE_REDACAO_FINAL = "Redação Final"

# Saída = emissão de parecer da comissão. O parecer pode ser favorável,
# contrário ou outro; também contam resultados conclusivos (aprovação ou
# rejeição), inclusive pontuação intercalada como "Aprovada, conclusivamente, a",
# e resultados como "Aprovado o projeto", "Aprovado o substitutivo" e
# "Aprovado o PDL".
# Não são saídas eventos internos como vista, cota, juntada, voto vencido,
# "Ciência...", nem saídas por falta de quórum.
RE_PARECER_EMITIDO = re.compile(
    r"\b(aprovad[oa]s?|rejeitad[oa]s?)\s+"
    r"(?:como\s+parecer|o\s+parecer|parecer)\b"
)
RE_PARECER_EMITIDO_NA = re.compile(
    r"\b(aprovad[oa]s?|rejeitad[oa]s?)\s+"
    r"(?:na|no|nos|nas|em|pela|pelas|pelo|pelos)\s+.*?\bo\s+parecer\b"
)
RE_RESULTADO_CONCLUSIVO = re.compile(
    r"\b(aprovad[oa]s?|rejeitad[oa]s?)\b(?=.*\bconclusivamente\b)"
)
RE_RESULTADO_PRINCIPAL = re.compile(
    r"\b(aprovad[oa]s?|rejeitad[oa]s?)\s+o\s+"
    r"(?:projeto|substitutivo|pdl)\b"
)
RE_CONCEDIDA_VISTA = re.compile(r"\bconcedida\s+vista\b")
RE_APROVADA_COTA = re.compile(
    r"\b(?:aprovad[oa]s?|apovada)\s+(?:a\s+)?cota\b"
)
RE_APROVADA_JUNTADA = re.compile(r"\baprovad[oa]s?\s+(?:a\s+)?juntada\b")
RE_APROVADO_VOTO_VENCIDO = re.compile(
    r"\baprovad[oa]s?\s+o\s+voto\s+vencido\b"
)
RE_CIENCIA_VENCEDOR = re.compile(
    r"\bciencia\s+d[oa]\s+vencedor[a]?\b"
)
RE_CIENCIA_VOTO_VENCEDOR = re.compile(
    r"\bciencia\s+d[oa]\s+voto\s+vencedor[a]?\b"
)
RE_CIENCIA_VOTO_VENCIDO = re.compile(
    r"\bciencia\s+d[oa]\s+voto\s+vencid[oa]\b"
)
RE_CIENCIA_VENCIDO = re.compile(
    r"\bciencia\s+d[oa]\s+vencid[oa]\b"
)
RE_NAO_DELIBERADO = re.compile(r"\bnao\s+deliberad[oa]s?\b")
RE_REJEITADO_VOTO = re.compile(
    r"\brejeitad[oa]s?\s+o\s+voto\b(?!\s+(?:vencido|vencida|vencedor|vencedora)\b)"
)
RE_CIENCIA_OU_APROVACAO_VOTO_VENCEDOR = re.compile(
    r"\b(?:"
    r"ciencia\s+d[oa]\s+(?:voto\s+)?(?:vencedor[a]?|vencid[oa])"
    r"|aprovad[oa]s?\s+o\s+(?:voto\s+)?(?:vencedor[a]?|vencid[oa])"
    r")\b"
)

MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA = (
    "Ciência do vencedor não conta como saída; Rejeitado o voto já contou."
)

CAMPOS_COMPLETOS = [
    "id_saida",
    "id_saida_origem",
    "id_documento",
    "id_processo",
    "tipo",
    "tipo_processo",
    "numero_ano",
    "data_saida",
    "data_iso",
    "id_reuniao",
    "nr_ordem",
    "nr_ordem_num",
    "texto_saida",
    "classificacao",
    "qtd_saidas_ano",
    "conclusivo",
    "motivo_conclusivo",
    "comissao_atual",
    "comissao_atual_id",
    "comissao_atual_fonte",
    "comissao_atual_motivo",
    "comissoes_deliberacao",
    "comissao_sigla",
    "comissao_nome",
    "id_comissao",
    "comissoes_reuniao_id",
    "comissoes_reuniao",
    "comissoes_reuniao_siglas",
    "nr_comissoes_reuniao",
    "reuniao_conjunta",
    "reuniao_data",
    "reuniao_situacao",
    "reuniao_tipo_convocacao",
    "ementa",
]


def saida_de_parecer(texto: str) -> bool:
    """Saída só quando há parecer emitido ou resultado conclusivo registrado."""
    low = normalizar(texto)
    if RE_CONCEDIDA_VISTA.search(low):
        return False
    return bool(
        RE_PARECER_EMITIDO.search(low)
        or RE_PARECER_EMITIDO_NA.search(low)
        or RE_RESULTADO_CONCLUSIVO.search(low)
        or RE_RESULTADO_PRINCIPAL.search(low)
    )


def conclusiva(texto: str) -> bool:
    """C quando a deliberação contém a marca textual de conclusividade."""
    return "conclusiv" in normalizar(texto)


def redacoes_finais(texto: str) -> bool:
    """Redação Final quando o parecer menciona redação final."""
    return "redacao final" in normalizar(texto)


def nr_ordem_num(valor: str) -> int:
    try:
        return int(str(valor).strip())
    except (TypeError, ValueError):
        return 0


def carregar_comissoes_por_id(caminho: Path) -> dict[str, dict[str, str]]:
    """idComissao -> dados da comissão (primeira ocorrência não vazia)."""
    comissoes: dict[str, dict[str, str]] = {}
    if not caminho.exists():
        return comissoes
    with open(caminho, "rb") as fh:
        for _, elem in _iterparse(fh, "comissao"):
            id_comissao = (elem.findtext("idComissao") or "").strip()
            if not id_comissao:
                elem.clear()
                continue
            sigla = (elem.findtext("siglaComissao") or "").strip().upper()
            nome = (elem.findtext("nomeComissao") or "").strip()
            registro = {
                "id_comissao": id_comissao,
                "sigla": sigla,
                "nome": nome,
                "data_fim": (elem.findtext("dataFimComissao") or "").strip(),
            }
            atual = comissoes.get(id_comissao)
            if atual is None or (not atual.get("sigla") and sigla):
                comissoes[id_comissao] = registro
            elem.clear()
    return comissoes


def _iterparse(fh, tag_final: str):
    """Iterparse limpando só o elemento externo relevante."""
    import xml.etree.ElementTree as ET

    for evento, elem in ET.iterparse(fh, events=("end",)):
        if elem.tag != tag_final:
            continue
        yield evento, elem


def carregar_reunioes(caminho: Path) -> dict[str, list[dict[str, str]]]:
    """idReuniao -> todas as reuniões da comissão; reuniões conjuntas repetem idReuniao.

    Chave lógica da fonte: idReuniao + idComissao. Não indexar só por
    idReuniao, pois reuniões conjuntas têm várias comissões para a mesma
    reunião.
    """
    reunioes: dict[str, list[dict[str, str]]] = collections.defaultdict(list)
    with open(caminho, "rb") as fh:
        for _, elem in _iterparse(fh, "reuniaoComissao"):
            id_reuniao = (elem.findtext("idReuniao") or "").strip()
            if id_reuniao:
                reunioes[id_reuniao].append(
                    {
                        "id_reuniao": id_reuniao,
                        "id_comissao": (elem.findtext("idComissao") or "").strip(),
                        "id_comissao_reuniao": (elem.findtext("idComissao") or "").strip(),
                        "id_pauta": (elem.findtext("idPauta") or "").strip(),
                        "reuniao_data": (elem.findtext("data") or "").strip(),
                        "reuniao_situacao": (elem.findtext("situacao") or "").strip(),
                        "reuniao_tipo_convocacao": (
                            elem.findtext("tipoConvocacao") or ""
                        ).strip(),
                        "nr_convocacao": (elem.findtext("nrConvocacao") or "").strip(),
                        "presidente": (elem.findtext("presidente") or "").strip(),
                    }
                )
            elem.clear()
    return dict(reunioes)


def _reunioes_para_id(
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    id_reuniao: str,
) -> list[dict[str, str]]:
    """Compatibilidade: aceita mapa antigo idReuniao->dict e novo ->lista."""
    valor = reunioes.get(id_reuniao, [])
    if isinstance(valor, dict):
        return [valor]
    return list(valor or [])


def reuniao_para(
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    id_reuniao: str,
    id_comissao: str | None = None,
) -> dict[str, str]:
    """Escolhe registro da reunião; em conjunta, prefere idReuniao+idComissao."""
    lista = _reunioes_para_id(reunioes, id_reuniao)
    if not lista:
        return {}
    if id_comissao:
        for reuniao in lista:
            if reuniao.get("id_comissao") == id_comissao:
                return reuniao
    return lista[0]


def ids_reuniao_da_comissao(
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    id_comissao: str,
) -> set[str]:
    """idReuniao com reunião para idComissao, incluindo reuniões conjuntas."""
    ids: set[str] = set()
    for id_reuniao, lista in reunioes.items():
        for reuniao in _reunioes_para_id(reunioes, id_reuniao):
            if reuniao.get("id_comissao") == id_comissao:
                ids.add(id_reuniao)
                break
    return ids


def ids_comissao_da_reuniao(
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    id_reuniao: str,
) -> set[str]:
    ids = {r.get("id_comissao", "") for r in _reunioes_para_id(reunioes, id_reuniao)}
    ids.discard("")
    return ids


def sigla_por_id_comissao(comissoes: dict[str, dict[str, str]]) -> dict[str, str]:
    mapa = {
        idc: (reg.get("sigla") or "").strip().upper()
        for idc, reg in comissoes.items()
        if (reg.get("sigla") or "").strip()
    }
    return mapa


def nomes_por_sigla(comissoes: dict[str, dict[str, str]]) -> dict[str, str]:
    nomes = dict(entradas.COMISSOES_CONHECIDAS)
    for reg in comissoes.values():
        sigla = (reg.get("sigla") or "").strip().upper()
        if sigla:
            nomes[sigla] = reg.get("nome") or nomes.get(sigla, "")
    return {s.upper(): n for s, n in nomes.items()}


def siglas_conhecidas(comissoes: dict[str, dict[str, str]]) -> set[str]:
    siglas = {s.upper() for s in entradas.COMISSOES_CONHECIDAS}
    for reg in comissoes.values():
        sigla = (reg.get("sigla") or "").strip().upper()
        if sigla:
            siglas.add(sigla)
    return siglas


def id_comissao_por_sigla(comissoes: dict[str, dict[str, str]]) -> dict[str, str]:
    mapa = sigla_por_id_comissao(comissoes)
    return {sigla: idc for idc, sigla in mapa.items()}


def comissoes_reuniao_siglas(
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    id_reuniao: str,
    comissoes: dict[str, dict[str, str]],
) -> list[str]:
    mapa_id_sigla = sigla_por_id_comissao(comissoes)
    siglas = {
        mapa_id_sigla.get(r.get("id_comissao", ""), "")
        for r in _reunioes_para_id(reunioes, id_reuniao)
    }
    siglas.discard("")
    return sorted(siglas)


def evento_comissao_entrada(texto: str, comissoes: dict[str, dict[str, str]]) -> str:
    """Retorna sigla quando `texto` é Entrada/Reentrada na comissão X."""
    low_key = chave_busca(texto)
    if not low_key.startswith(("entrada na ", "reentrada na ")):
        return ""
    nomes = nomes_por_sigla(comissoes)
    for sigla in siglas_conhecidas(comissoes):
        alvos = entradas.montar_alvos(sigla, nomes.get(sigla, ""))
        if low_key in alvos:
            return sigla
    return ""


def siglas_em_texto(texto: str, comissoes: dict[str, dict[str, str]]) -> list[str]:
    """Siglas de comissão citadas no texto (não implica contagem)."""
    low = normalizar(texto)
    encontradas = []
    for sigla in siglas_conhecidas(comissoes):
        if re.search(rf"\b{re.escape(sigla.lower())}\b", low):
            encontradas.append(sigla)
    return sorted(set(encontradas))


def carregar_eventos_entrada(
    caminho: Path, ids_documento: set[str], comissoes: dict[str, dict[str, str]]
) -> dict[str, list[dict[str, str]]]:
    """Eventos Entrada/Reentrada por idProcesso, com sigla inferida."""
    eventos: dict[str, list[dict[str, str]]] = collections.defaultdict(list)
    if not ids_documento or not caminho.exists():
        return {}
    with open(caminho, "rb") as fh:
        for _, elem in _iterparse(fh, "tramitacao"):
            id_documento = (elem.findtext("idProcesso") or "").strip()
            if id_documento not in ids_documento:
                elem.clear()
                continue
            descricao = re.sub(r"\s+", " ", (elem.findtext("descricao") or "").strip())
            sigla = evento_comissao_entrada(descricao, comissoes)
            if sigla:
                eventos[id_documento].append(
                    {
                        "id_documento": id_documento,
                        "id_tramitacao": (elem.findtext("idTramitacao") or "").strip(),
                        "data": ((elem.findtext("data") or "").strip())[:10],
                        "data_reuniao": (elem.findtext("data") or "").strip(),
                        "nr_ordem": (elem.findtext("nrOrdem") or "").strip(),
                        "descricao": descricao,
                        "sigla_inferida": sigla,
                    }
                )
            elem.clear()
    for lista in eventos.values():
        lista.sort(
            key=lambda e: (
                e.get("data_reuniao", e.get("data", "")),
                e.get("id_tramitacao", ""),
                nr_ordem_num(e.get("nr_ordem", "")),
            )
        )
    return dict(eventos)


def comissao_atual(
    id_processo: str,
    id_reuniao: str,
    data_reuniao: str,
    comissoes_da_reuniao: set[str],
    tramitacao_xml: Path,
    comissoes: dict[str, dict[str, str]],
    eventos_entrada: dict[str, list[dict[str, str]]] | None = None,
) -> dict[str, str]:
    """Comissão atual da proposição para saída, exclusiva por proposição.

    `id_reuniao` é aceito para contexto/diagnóstico; a evidência decisiva em
    reunião conjunta é a última Entrada/Reentrada em `tramitacao.xml`.
    Restrita às `comissoes_da_reuniao` vinculadas ao idReuniao.
    """
    comissoes_da_reuniao = {c.upper() for c in comissoes_da_reuniao if c}
    mapa_id_sigla = sigla_por_id_comissao(comissoes)
    mapa_sigla_id = id_comissao_por_sigla(comissoes)

    # Reunião não conjunta: comissão da reunião.
    if len(comissoes_da_reuniao) <= 1:
        ids_comissao = {idc for idc, s in mapa_id_sigla.items() if s in comissoes_da_reuniao}
        id_comissao_atual = next(iter(ids_comissao), "")
        sigla_atual = mapa_id_sigla.get(id_comissao_atual, "")
        return {
            "comissao_atual": sigla_atual,
            "comissao_atual_id": id_comissao_atual,
            "comissao_atual_fonte": "reunião única",
            "comissao_atual_motivo": "Somente uma comissão vinculada ao idReuniao",
            "ultima_entrada": "",
        }

    # Reunião conjunta: última Entrada/Reentrada antes da saída.
    if eventos_entrada is None:
        eventos_entrada = carregar_eventos_entrada(
            tramitacao_xml, {id_processo}, comissoes
        )
    eventos = eventos_entrada.get(id_processo, [])
    data_limite = data_reuniao or ""
    anteriores = [
        ev
        for ev in eventos
        if (ev.get("data_reuniao") or ev.get("data", "")) <= data_limite
    ]
    if not anteriores:
        # Fallback por data (sem hora) só se timestamp completo não casar.
        data_dia = (data_reuniao or "")[:10]
        anteriores = [ev for ev in eventos if ev.get("data", "") <= data_dia]
    if not anteriores:
        return {
            "comissao_atual": "",
            "comissao_atual_id": "",
            "comissao_atual_fonte": "tramitação.entrada_corrente",
            "comissao_atual_motivo": "Reunião conjunta sem Entrada/Reentrada anterior verificável",
            "ultima_entrada": "",
        }

    ultima = anteriores[-1]
    sigla_atual = (ultima.get("sigla_inferida") or "").upper()
    if sigla_atual not in comissoes_da_reuniao:
        return {
            "comissao_atual": "",
            "comissao_atual_id": "",
            "comissao_atual_fonte": "tramitação.entrada_corrente",
            "comissao_atual_motivo": (
                "Última Entrada/Reentrada não pertence às comissões vinculadas ao idReuniao: "
                + (ultima.get("descricao") or "")
            ),
            "ultima_entrada": ultima.get("descricao", ""),
        }

    id_comissao_atual = mapa_sigla_id.get(sigla_atual, "")
    return {
        "comissao_atual": sigla_atual,
        "comissao_atual_id": id_comissao_atual,
        "comissao_atual_fonte": "tramitação.entrada_corrente",
        "comissao_atual_motivo": (
            "Reunião conjunta; última Entrada/Reentrada corrente: "
            + (ultima.get("descricao") or "")
        ),
        "ultima_entrada": ultima.get("descricao", ""),
    }


def comissao_por_sigla_ou_nome(
    comissoes: dict[str, dict[str, str]], argumento: str
) -> dict[str, str]:
    """Localiza comissão permanente por sigla ou nome; aceita sigla/nome."""
    arg = argumento.strip()
    arg_upper = arg.upper()
    for registro in comissoes.values():
        if registro.get("sigla", "").upper() == arg_upper:
            return registro
    for registro in comissoes.values():
        if chave_busca(registro.get("nome", "")) == chave_busca(arg):
            return registro
    # Fallback só nome; idComissao será descoberto nas reuniões só se houver
    # correspondência por nome no próprio comissoes-permanentes.
    for registro in comissoes.values():
        if arg_upper in registro.get("sigla", "").upper():
            return registro
    raise ValueError(
        f"Comissão não encontrada em comissoes-permanentes.xml: {argumento}. "
        "Use sigla (ex.: CCJR) ou nome completo."
    )


def coletar_saidas(
    caminho_deliberacoes: Path,
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    comissoes: dict[str, dict[str, str]],
    ids_reuniao_comissao: set[str],
    id_comissao: str,
    sigla: str,
    nome: str,
    ano: str,
) -> list[dict]:
    """Registros <reuniaoDeliberacao> da comissão no ano."""
    saidas: list[dict] = []
    with open(caminho_deliberacoes, "rb") as fh:
        for _, elem in _iterparse(fh, "reuniaoDeliberacao"):
            id_reuniao = (elem.findtext("idReuniao") or "").strip()
            if id_reuniao not in ids_reuniao_comissao:
                elem.clear()
                continue
            data_reuniao = (elem.findtext("dtReuniao") or "").strip()
            data_iso = data_reuniao[:10]
            if not data_iso.startswith(f"{ano}-"):
                elem.clear()
                continue
            id_documento = (elem.findtext("idProcesso") or "").strip()
            if not id_documento:
                elem.clear()
                continue
            texto_saida = re.sub(
                r"\s+", " ", (elem.findtext("deliberacao") or "").strip()
            )
            rejeitado_voto = registro_rejeitado_voto(
                texto_saida
            ) and not RE_CONCEDIDA_VISTA.search(normalizar(texto_saida))
            if not (saida_de_parecer(texto_saida) or rejeitado_voto):
                elem.clear()
                continue
            nr_ordem = (elem.findtext("nrOrdem") or "").strip()
            reuniao = reuniao_para(reunioes, id_reuniao, id_comissao)
            reunioes_reuniao = _reunioes_para_id(reunioes, id_reuniao)
            comissoes_reuniao_id = sorted(
                {r.get("id_comissao", "") for r in reunioes_reuniao if r.get("id_comissao")}
            )
            comissoes_reuniao = comissoes_reuniao_siglas(reunioes, id_reuniao, comissoes)
            classificacao = (
                CLASSE_REDACAO_FINAL if redacoes_finais(texto_saida) else CLASSE_SAIDA
            )
            conclusivo = "C" if conclusiva(texto_saida) else "NC"
            if classificacao == CLASSE_REDACAO_FINAL:
                motivo_conclusivo = (
                    "Redação Final separada; C/NC não se aplica a esta coluna"
                )
            elif conclusivo == "C":
                motivo_conclusivo = "Texto da saída contém marca de deliberação conclusiva"
            else:
                motivo_conclusivo = (
                    "Texto da saída não contém marca de deliberação conclusiva"
                )
            saidas.append(
                {
                    "id_saida": f"{id_reuniao}:{id_comissao}:{id_documento}",
                    "id_saida_origem": f"{id_reuniao}:{id_documento}",
                    "id_documento": id_documento,
                    "tipo": "",
                    "tipo_processo": "",
                    "numero_ano": "",
                    "data_iso": data_iso,
                    "id_reuniao": id_reuniao,
                    "nr_ordem": nr_ordem,
                    "nr_ordem_num": nr_ordem_num(nr_ordem),
                    "texto_saida": texto_saida,
                    "classificacao": classificacao,
                    "conclusivo": conclusivo,
                    "motivo_conclusivo": motivo_conclusivo,
                    "comissao_sigla": sigla,
                    "comissao_nome": nome,
                    "id_comissao": id_comissao,
                    "comissoes_reuniao_id": comissoes_reuniao_id,
                    "comissoes_reuniao": comissoes_reuniao,
                    "comissoes_reuniao_siglas": comissoes_reuniao,
                    "nr_comissoes_reuniao": len(comissoes_reuniao_id),
                    "reuniao_conjunta": len(comissoes_reuniao_id) > 1,
                    "reuniao_data": reuniao.get("reuniao_data", data_reuniao),
                    "data_reuniao": data_reuniao,
                    "reuniao_situacao": reuniao.get("reuniao_situacao", ""),
                    "reuniao_tipo_convocacao": reuniao.get(
                        "reuniao_tipo_convocacao", ""
                    ),
                    "candidato_processo": False,
                }
            )
            elem.clear()
    return saidas


def atribuir_comissao_atual(
    saidas: list[dict],
    *,
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    comissoes: dict[str, dict[str, str]],
    id_comissao: str,
    sigla: str,
    caminho_tramitacao: Path,
) -> tuple[list[dict], list[dict]]:
    """Filtra saídas para contar somente na comissão atual da proposição."""
    atribuidas: list[dict] = []
    registros_sem_comissao_atual: list[dict] = []
    ids_documento = {o["id_documento"] for o in saidas if o.get("id_documento")}
    eventos_entrada = carregar_eventos_entrada(caminho_tramitacao, ids_documento, comissoes)
    mapa_id_sigla = sigla_por_id_comissao(comissoes)

    for saida in saidas:
        id_reuniao = saida.get("id_reuniao", "")
        id_processo = saida.get("id_documento", "")
        ids_comissao_reuniao = ids_comissao_da_reuniao(reunioes, id_reuniao)
        comissoes_reuniao = comissoes_reuniao_siglas(reunioes, id_reuniao, comissoes)
        siglas_da_reuniao = {s.upper() for s in comissoes_reuniao}
        reuniao_conjunta = len(ids_comissao_reuniao) > 1
        comissoes_deliberacao = siglas_em_texto(saida.get("texto_saida", ""), comissoes)

        ids_comissao_reuniao_disponiveis = ids_comissao_reuniao or {
            saida.get("id_comissao", id_comissao)
        }
        info_atual = comissao_atual(
            id_processo,
            id_reuniao,
            saida.get("data_reuniao", saida.get("reuniao_data", saida.get("data_iso", ""))),
            {mapa_id_sigla.get(idc, "") for idc in ids_comissao_reuniao_disponiveis},
            caminho_tramitacao,
            comissoes,
            eventos_entrada,
        )

        # Não restringe saída em reunião não conjunta a ids descobertos pela
        # inferência de Entrada; a própria reunião já prova a comissão.
        if not reuniao_conjunta:
            ids_para_inferencia = {id_comissao}
            info_atual = comissao_atual(
                id_processo,
                id_reuniao,
                saida.get("data_reuniao", saida.get("reuniao_data", saida.get("data_iso", ""))),
                {sigla} | siglas_da_reuniao,
                caminho_tramitacao,
                comissoes,
                eventos_entrada,
            )
            comissao_atual_id = id_comissao
            comissao_atual_sigla = sigla.upper()
            comissao_atual_fonte = "reunião única"
            comissao_atual_motivo = "Somente uma comissão vinculada ao idReuniao"
            ultima_entrada = info_atual.get("ultima_entrada", "")
        else:
            comissao_atual_id = info_atual.get("comissao_atual_id", "")
            comissao_atual_sigla = info_atual.get("comissao_atual", "")
            comissao_atual_fonte = info_atual.get("comissao_atual_fonte", "")
            comissao_atual_motivo = info_atual.get("comissao_atual_motivo", "")
            ultima_entrada = info_atual.get("ultima_entrada", "")

        enriquecimento = {
            "comissoes_deliberacao": comissoes_deliberacao,
            "comissoes_reuniao": comissoes_reuniao,
            "comissoes_reuniao_siglas": comissoes_reuniao,
            "comissoes_reuniao_id": sorted(ids_comissao_reuniao),
            "nr_comissoes_reuniao": len(ids_comissao_reuniao),
            "reuniao_conjunta": reuniao_conjunta,
            "comissao_atual": comissao_atual_sigla,
            "comissao_atual_id": comissao_atual_id,
            "comissao_atual_fonte": comissao_atual_fonte,
            "comissao_atual_motivo": comissao_atual_motivo,
            "ultima_entrada": ultima_entrada,
            "id_saida": f"{id_reuniao}:{id_comissao}:{id_processo}",
            "id_saida_origem": f"{id_reuniao}:{id_processo}",
        }
        saida.update(enriquecimento)

        if comissao_atual_id == id_comissao or (
            not reuniao_conjunta and saida.get("id_comissao", id_comissao) == id_comissao
        ):
            atribuidas.append(saida)
        else:
            registros_sem_comissao_atual.append(
                {
                    "id_saida_origem": f"{id_reuniao}:{id_processo}",
                    "id_reuniao": id_reuniao,
                    "id_documento": id_processo,
                    "id_processo": id_processo,
                    "nr_ordem": saida.get("nr_ordem", ""),
                    "data_iso": saida.get("data_iso", ""),
                    "deliberacao": saida.get("texto_saida", ""),
                    "comissao_sigla": saida.get("comissao_sigla", sigla),
                    "id_comissao_ignorado": id_comissao,
                    "comissao_atual": comissao_atual_sigla,
                    "comissao_atual_id": comissao_atual_id,
                    "comissao_atual_motivo": comissao_atual_motivo,
                    "comissoes_reuniao": comissoes_reuniao,
                    "comissoes_reuniao_id": sorted(ids_comissao_reuniao),
                    "comissoes_deliberacao": comissoes_deliberacao,
                    "motivo": (
                        "Saída em reunião conjunta não atribuída a esta comissão; "
                        "comissão atual verificada: "
                        + (comissao_atual_sigla or "(não verificada)")
                    ),
                }
            )
    return atribuidas, registros_sem_comissao_atual


def resumo_de(itens: list[dict]) -> dict:
    """Contagens da mesma tabela de Entradas, com nomes de Saídas."""
    normais = [o for o in itens if o.get("classificacao") == CLASSE_SAIDA]
    redacoes_finais = [
        o for o in itens if o.get("classificacao") == CLASSE_REDACAO_FINAL
    ]
    return {
        "saidas": len(normais),
        "redacoes_finais": len(redacoes_finais),
        "total_saidas": len(itens),
        "proposicoes_com_saida": len({o["id_documento"] for o in itens}),
        "proposicoes_com_redacao_final": len(
            {o["id_documento"] for o in redacoes_finais}
        ),
        "saidas_conclusivas": sum(1 for o in normais if o.get("conclusivo") == "C"),
        "saidas_nao_conclusivas": sum(
            1 for o in normais if o.get("conclusivo") != "C"
        ),
    }


def analisar_categorias_pl_saidas(
    linhas: list[dict],
    ementas: dict[str, str],
    mapa: dict[str, set[str]],
    conjuntos: dict[str, set[str]],
) -> tuple[list[dict], list[dict]]:
    """Detalha os PLs nas 5 categorias mutuamente exclusivas."""
    pl_linhas = [o for o in linhas if o.get("tipo") == "PL"]
    por_id: dict[str, list[dict]] = collections.defaultdict(list)
    for linha in pl_linhas:
        por_id[linha["id_documento"]].append(linha)

    denom = conjuntos.get("denominacao", set())
    util = conjuntos.get("utilidade_publica", set())
    calend = conjuntos.get("datas_comemorativas", set())
    tur = conjuntos.get("turismo", set())

    contagem: list[dict] = []
    detalhe: list[dict] = []
    for nome in CATEGORIAS_PL:
        ids_cat = mapa.get(nome, set())
        itens_cat = [o for idp in ids_cat for o in por_id.get(idp, [])]
        r = resumo_de(itens_cat)
        contagem.append(
            {
                "categoria": nome,
                "proposicoes": len(ids_cat),
                **r,
            }
        )
        contagem[-1]["proposicoes_com_saida"] = len(ids_cat)

        for idp in sorted(ids_cat):
            regs = por_id.get(idp, [])
            if not regs:
                continue
            normais = [o for o in regs if o.get("classificacao") == CLASSE_SAIDA]
            fins = [
                o for o in regs if o.get("classificacao") == CLASSE_REDACAO_FINAL
            ]
            conclusivo = (
                "C"
                if any(o.get("conclusivo") == "C" for o in normais)
                else ("NC" if normais else "")
            )
            motivo = next(
                (
                    o.get("motivo_conclusivo", "")
                    for o in normais
                    if o.get("conclusivo") == "C"
                ),
                normais[0].get("motivo_conclusivo", "") if normais else "",
            )
            detalhe.append(
                {
                    "id_documento": idp,
                    "tipo": "PL",
                    "numero_ano": regs[0].get("numero_ano", ""),
                    "categoria": nome,
                    "denominacao": "1" if idp in denom else "0",
                    "utilidade_publica": "1" if idp in util else "0",
                    "datas_comemorativas": "1" if idp in calend else "0",
                    "turismo": "1" if idp in tur else "0",
                    "ementa": ementas.get(idp, ""),
                    "saidas": len(normais),
                    "redacoes_finais": len(fins),
                    "total_saidas": len(regs),
                    "saidas_conclusivas": sum(
                        1 for o in normais if o.get("conclusivo") == "C"
                    ),
                    "saidas_nao_conclusivas": sum(
                        1 for o in normais if o.get("conclusivo") != "C"
                    ),
                    "conclusivo": conclusivo,
                    "motivo_conclusivo": motivo,
                    "criterios": "; ".join(
                        m
                        for c, m in []  # preenchido pelo chamador quando disponível
                    ),
                    "datas_saida": "; ".join(
                        data_br(o["data_iso"])
                        for o in sorted(regs, key=lambda x: x["data_iso"])
                    ),
                }
            )

    ordem = {c: i for i, c in enumerate(CATEGORIAS_PL)}
    detalhe.sort(key=lambda x: (ordem.get(x["categoria"], 99), x["numero_ano"]))
    return contagem, detalhe


def adicionar_criterios_detalhe(
    detalhe: list[dict],
    explicacoes: dict[str, list[tuple[str, str]]],
) -> list[dict]:
    """Acrescenta critérios de categoria vindos de mapear_categorias_pl."""
    for item in detalhe:
        idp = item["id_documento"]
        categoria = item["categoria"]
        regras = explicacoes.get(idp, [])
        decisiva = next((m for c, m in regras if c == categoria), "")
        outras = [
            f"{c.replace('PL - ', '')}: {m}" for c, m in regras if c != categoria
        ]
        if decisiva:
            curto = categoria.replace("PL - ", "")
            criterio = f"Categoria {curto}: {decisiva}"
            if outras:
                criterio += " (também se aplicaria — " + "; ".join(outras) + ")"
            item["criterios"] = criterio
        else:
            curto = categoria.replace("PL - ", "")
            item["criterios"] = f"Categoria {curto}: complemento, sem critério específico"
        item["criterio_decisivo"] = decisiva
        item["criterios_aplicaveis"] = "; ".join(m for _, m in regras)
    return detalhe


def listar_registros_sem_reuniao(
    caminho_deliberacoes: Path,
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
) -> list[dict]:
    """Registros de saída cujo idReuniao não pode ser ligado a uma reunião."""
    orfaos: list[dict] = []
    with open(caminho_deliberacoes, "rb") as fh:
        for _, elem in _iterparse(fh, "reuniaoDeliberacao"):
            id_reuniao = (elem.findtext("idReuniao") or "").strip()
            if id_reuniao in reunioes:
                elem.clear()
                continue
            texto_saida = re.sub(
                r"\s+", " ", (elem.findtext("deliberacao") or "").strip()
            )
            id_documento = (elem.findtext("idProcesso") or "").strip()
            rejeitado_voto = registro_rejeitado_voto(
                texto_saida
            ) and not RE_CONCEDIDA_VISTA.search(normalizar(texto_saida))
            if not (saida_de_parecer(texto_saida) or rejeitado_voto):
                elem.clear()
                continue
            data_reuniao = (elem.findtext("dtReuniao") or "").strip()
            orfaos.append(
                {
                    "id_reuniao": id_reuniao,
                    "id_documento": id_documento,
                    "id_processo": id_documento,
                    "data_iso": data_reuniao[:10],
                    "data_reuniao": data_reuniao,
                    "nr_ordem": (elem.findtext("nrOrdem") or "").strip(),
                    "deliberacao": texto_saida,
                    "motivo": "idReuniao sem correspondente em reunioes-comissoes.xml; comissão não pode ser atribuída",
                }
            )
            elem.clear()
    orfaos.sort(
        key=lambda o: (
            o.get("data_iso", ""),
            o.get("id_reuniao", ""),
            o.get("nr_ordem", ""),
            o.get("id_documento", ""),
        )
    )
    return orfaos


def registro_concedida_vista(texto: str) -> bool:
    """Registros de vista, que podem ser omitidos da lista de descartados."""
    return bool(RE_CONCEDIDA_VISTA.search(normalizar(texto)))


def registro_rejeitado_voto(texto: str) -> bool:
    """Rejeição de voto do relator/relatora; conta como emissão de parecer."""
    return bool(RE_REJEITADO_VOTO.search(normalizar(texto)))


def registro_ciencia_voto_vencedor(texto: str) -> bool:
    """Ciência ou aprovação de voto vencedor/vencido."""
    return bool(RE_CIENCIA_OU_APROVACAO_VOTO_VENCEDOR.search(normalizar(texto)))


def classificar_registro_descartado(texto: str) -> tuple[str, str]:
    """Categoria e motivo de um registro não contado como saída."""
    low = normalizar(texto)
    if RE_APROVADA_COTA.search(low):
        return (
            "Aprovada cota",
            "Cota aprovada/inserida; não é emissão de parecer nem resultado contado",
        )
    if RE_APROVADA_JUNTADA.search(low):
        return (
            "Aprovada a juntada",
            "Juntada aprovada; não é emissão de parecer nem resultado contado",
        )
    if RE_APROVADO_VOTO_VENCIDO.search(low):
        return (
            "Aprovado o voto vencido",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_CIENCIA_VENCEDOR.search(low):
        return (
            "Ciência do vencedor",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_CIENCIA_VOTO_VENCEDOR.search(low):
        return (
            "Ciência do voto vencedor",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_CIENCIA_VOTO_VENCIDO.search(low):
        return (
            "Ciência do voto vencido",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_CIENCIA_VENCIDO.search(low):
        return (
            "Ciência do vencido",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_NAO_DELIBERADO.search(low):
        return (
            "Não deliberado",
            "Registro de não deliberação; não é saída de parecer/resultado contado",
        )
    if registro_ciencia_voto_vencedor(texto):
        return (
            "Ciência do voto vencedor",
            MOTIVO_CIENCIA_VOTO_VENCEDOR_JA_SAIDA,
        )
    if RE_REJEITADO_VOTO.search(low):
        return (
            "Rejeitado o voto",
            "Rejeitado o voto conta como emissão/rejeição de parecer",
        )
    if normalizar(texto).startswith("[sem efeito]"):
        return (
            "[SEM EFEITO]",
            "Registro marcado como sem efeito, sem saída de parecer/resultado reconhecido",
        )
    return (
        "Outro registro não contado",
        "Não corresponde a emissão de parecer, resultado conclusivo, projeto/substitutivo/PDL aprovado ou rejeição conclusiva reconhecida",
    )


def coletar_registros_descartados(
    caminho_deliberacoes: Path,
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    ids_reuniao_comissao: set[str],
    sigla: str,
    ano: str,
) -> tuple[list[dict], int]:
    """Registros da comissão/ano não contados, exceto Concedida vista."""
    descartados: list[dict] = []
    concedida_vista_omitida = 0
    with open(caminho_deliberacoes, "rb") as fh:
        for _, elem in _iterparse(fh, "reuniaoDeliberacao"):
            id_reuniao = (elem.findtext("idReuniao") or "").strip()
            if id_reuniao not in ids_reuniao_comissao:
                elem.clear()
                continue
            data_reuniao = (elem.findtext("dtReuniao") or "").strip()
            data_iso = data_reuniao[:10]
            if not data_iso.startswith(f"{ano}-"):
                elem.clear()
                continue
            texto_saida = re.sub(
                r"\s+", " ", (elem.findtext("deliberacao") or "").strip()
            )
            if saida_de_parecer(texto_saida):
                elem.clear()
                continue
            if registro_concedida_vista(texto_saida):
                concedida_vista_omitida += 1
                elem.clear()
                continue
            if registro_rejeitado_voto(texto_saida):
                # Rejeitado o voto já contou; não também listar como descartado.
                elem.clear()
                continue
            id_documento = (elem.findtext("idProcesso") or "").strip()
            nr_ordem = (elem.findtext("nrOrdem") or "").strip()
            reuniao = reuniao_para(reunioes, id_reuniao)
            tipo_descartado, motivo = classificar_registro_descartado(texto_saida)
            descartados.append(
                {
                    "id_saida": f"{id_reuniao}:{id_documento}",
                    "id_documento": id_documento,
                    "id_processo": id_documento,
                    "id_reuniao": id_reuniao,
                    "nr_ordem": nr_ordem,
                    "nr_ordem_num": nr_ordem_num(nr_ordem),
                    "data_iso": data_iso,
                    "data_reuniao": reuniao.get("reuniao_data", data_reuniao),
                    "reuniao_data": reuniao.get("reuniao_data", data_reuniao),
                    "reuniao_situacao": reuniao.get("reuniao_situacao", ""),
                    "comissao_sigla": sigla,
                    "texto_saida": texto_saida,
                    "deliberacao": texto_saida,
                    "tipo_descartado": tipo_descartado,
                    "motivo": motivo,
                    "motivo_descartado": motivo,
                }
            )
            elem.clear()
    descartados.sort(
        key=lambda o: (
            o.get("data_iso", ""),
            o.get("id_reuniao", ""),
            o.get("nr_ordem_num", 0),
            o.get("nr_ordem", ""),
            o.get("id_documento", ""),
        )
    )
    return descartados, concedida_vista_omitida


def construir_resumo(
    linhas: list[dict], contagem_categorias: list[dict]
) -> list[dict]:
    resumo: list[dict] = []
    for tipo in ORDEM_TIPOS:
        r = resumo_de([o for o in linhas if o.get("tipo") == tipo])
        resumo.append({"tipo": tipo, **r})
        if tipo == "PL":
            for c in contagem_categorias:
                resumo.append(
                    {
                        "tipo": c["categoria"],
                        "saidas": c["saidas"],
                        "redacoes_finais": c["redacoes_finais"],
                        "total_saidas": c["total_saidas"],
                        "proposicoes_com_saida": c["proposicoes_com_saida"],
                        "proposicoes_com_redacao_final": c[
                            "proposicoes_com_redacao_final"
                        ],
                        "saidas_conclusivas": c["saidas_conclusivas"],
                        "saidas_nao_conclusivas": c["saidas_nao_conclusivas"],
                    }
                )
    resumo.append({"tipo": "Total", **resumo_de(linhas)})
    return resumo


def linhas_csv_completo(linhas: list[dict]) -> list[dict]:
    por_id = collections.Counter(o["id_documento"] for o in linhas)
    saida: list[dict] = []
    for l in sorted(
        linhas,
        key=lambda x: (
            ORDEM_TIPOS.index(x["tipo"]) if x.get("tipo") in ORDEM_TIPOS else 999,
            x.get("data_iso", ""),
            x.get("id_documento", ""),
            x.get("id_reuniao", ""),
            x.get("nr_ordem_num", 0),
            x.get("nr_ordem", ""),
        ),
    ):
        saida.append(
            {
                "id_saida": l.get("id_saida", ""),
                "id_saida_origem": l.get("id_saida_origem", ""),
                "id_documento": l["id_documento"],
                "id_processo": l["id_documento"],
                "tipo": l.get("tipo", ""),
                "tipo_processo": l.get("tipo_processo", ""),
                "numero_ano": l.get("numero_ano", ""),
                "data_saida": data_br(l["data_iso"]) if l.get("data_iso") else "",
                "data_iso": l.get("data_iso", ""),
                "id_reuniao": l.get("id_reuniao", ""),
                "nr_ordem": l.get("nr_ordem", ""),
                "nr_ordem_num": l.get("nr_ordem_num", 0),
                "texto_saida": l.get("texto_saida", ""),
                "classificacao": l.get("classificacao", ""),
                "qtd_saidas_ano": por_id[l["id_documento"]],
                "conclusivo": l.get("conclusivo", "NC"),
                "motivo_conclusivo": l.get("motivo_conclusivo", ""),
                "comissao_atual": l.get("comissao_atual", ""),
                "comissao_atual_id": l.get("comissao_atual_id", ""),
                "comissao_atual_fonte": l.get("comissao_atual_fonte", ""),
                "comissao_atual_motivo": l.get("comissao_atual_motivo", ""),
                "comissoes_deliberacao": "; ".join(l.get("comissoes_deliberacao", [])),
                "comissao_sigla": l.get("comissao_sigla", ""),
                "comissao_nome": l.get("comissao_nome", ""),
                "id_comissao": l.get("id_comissao", ""),
                "comissoes_reuniao_id": "; ".join(l.get("comissoes_reuniao_id", [])),
                "comissoes_reuniao": "; ".join(l.get("comissoes_reuniao", [])),
                "comissoes_reuniao_siglas": "; ".join(l.get("comissoes_reuniao_siglas", [])),
                "nr_comissoes_reuniao": l.get("nr_comissoes_reuniao", 0),
                "reuniao_conjunta": l.get("reuniao_conjunta", False),
                "reuniao_data": l.get("reuniao_data", ""),
                "reuniao_situacao": l.get("reuniao_situacao", ""),
                "reuniao_tipo_convocacao": l.get("reuniao_tipo_convocacao", ""),
                "ementa": l.get("ementa", ""),
            }
        )
    return saida


def linhas_csv_conclusivo(linhas: list[dict]) -> list[dict]:
    saida: list[dict] = []
    for l in linhas_csv_completo(linhas):
        saida.append(
            {
                "id_saida": l["id_saida"],
                "id_documento": l["id_documento"],
                "tipo": l["tipo"],
                "tipo_processo": l["tipo_processo"],
                "numero_ano": l["numero_ano"],
                "data_saida": l["data_saida"],
                "id_reuniao": l["id_reuniao"],
                "nr_ordem": l["nr_ordem"],
                "classificacao": l["classificacao"],
                "conclusivo": l["conclusivo"],
                "motivo_conclusivo": l["motivo_conclusivo"],
                "reuniao_data": l["reuniao_data"],
                "texto_saida": l["texto_saida"],
            }
        )
    return saida


def _tabela_saidas(itens: list[dict], titulo_coluna_saida: str = "Saída registrada") -> str:
    if not itens:
        return '<p class="vazio">Nenhuma saída neste grupo.</p>'
    partes = [
        "<table><thead><tr><th>Data</th><th>Proposição</th>"
        + f"<th>{escape(titulo_coluna_saida)}</th>"
        + "<th>Por que está neste número</th></tr></thead><tbody>"
    ]
    for l in itens:
        if l.get("classificacao") == CLASSE_REDACAO_FINAL:
            selo = '<span class="selo rf">Redação Final</span>'
        else:
            classe_selo = "c" if l.get("conclusivo") == "C" else "nc"
            selo = f'<span class="selo {classe_selo}">{escape(l.get("conclusivo", "NC"))}</span>'
        id_documento = l["id_documento"]
        extras = [
            f'<span class="id">id {entradas.link_proposicao_alesp(id_documento, id_documento)}</span>'
        ]
        if l.get("tipo_processo"):
            extras.append(f'<span class="id">{escape(l["tipo_processo"])}</span>')
        if l.get("ementa"):
            extras.append(
                f'<span class="ementa">{escape(_truncar(l["ementa"], 260))}</span>'
            )
        titulo_proposicao = (
            f"{l.get('tipo', '')} {l.get('numero_ano', '')}".strip()
        )
        proposicao = (
            f"{selo}<br><strong>"
            + entradas.link_proposicao_alesp(id_documento, titulo_proposicao)
            + "</strong><br>"
            + "<br>".join(extras)
        )
        id_reuniao = l.get("id_reuniao", "")
        meta = [
            f'<span class="id">idReuniao {entradas.link_reuniao_alesp(id_reuniao, id_reuniao)}</span>',
            f'<span class="id">idComissao {escape(l.get("id_comissao", ""))}</span>',
            f'<span class="id">nrOrdem {escape(l.get("nr_ordem", ""))}</span>',
            f'<span class="id">idProcesso {entradas.link_proposicao_alesp(id_documento, id_documento)}</span>',
            f'<span class="id">comissão atual {escape(l.get("comissao_atual", ""))}</span>',
            f'<span class="id">comissões reunião {escape("; ".join(l.get("comissoes_reuniao", [])))}</span>',
            f'<span class="id">comissões deliberação {escape("; ".join(l.get("comissoes_deliberacao", [])))}</span>',
        ]
        motivo = escape(l.get("motivo_conclusivo") or "Sem motivo registrado")
        partes.append(
            "<tr>"
            f'<td class="data">{data_br(l["data_iso"])}</td>'
            f"<td>{proposicao}</td>"
            f'<td class="texto">{escape(l.get("texto_saida", ""))}'
            + "<br>"
            + "<br>".join(meta)
            + "</td>"
            f'<td class="motivo">{motivo}</td>'
            "</tr>"
        )
    partes.append("</tbody></table>")
    return "".join(partes)


def _tabela_descartados(itens: list[dict]) -> str:
    """Tabela de registros do recorte que não entram nas contagens."""
    if not itens:
        return '<p class="vazio">Nenhum registro descartado a listar; <b>Concedida vista</b> foi omitida.</p>'
    contagem_tipos = collections.Counter(o.get("tipo_descartado", "Outro") for o in itens)
    resumo_tipos = "".join(
        f"<li><b>{escape(tipo)}</b>: {mil(qtd)}</li>"
        for tipo, qtd in sorted(contagem_tipos.items())
    )
    partes = [
        '<p class="contagem">Registros descartados listados: '
        + mil(len(itens))
        + ".</p>",
        f"<ul>{resumo_tipos}</ul>",
        "<table><thead><tr><th>Data</th><th>Proposição / reunião</th>"
        "<th>Registro</th><th>Tipo descartado</th><th>Motivo</th>"
        "</tr></thead><tbody>",
    ]
    for o in itens:
        data = data_br(o["data_iso"]) if o.get("data_iso") else ""
        id_documento = o.get("id_documento", "")
        id_reuniao = o.get("id_reuniao", "")
        tipo_numero = " ".join(
            str(o.get(campo) or "").strip() for campo in ("tipo", "numero_ano")
        ).strip()
        proposicao = (
            f"<strong>{escape(tipo_numero or 'tipo + nº/ano não informado')}</strong><br>"
            f'idProcesso {entradas.link_proposicao_alesp(id_documento, id_documento)}<br>'
            f'<span class="id">idReuniao {entradas.link_reuniao_alesp(id_reuniao, id_reuniao)}</span><br>'
            f'<span class="id">nrOrdem {escape(o.get("nr_ordem", ""))}</span>'
        )
        reuniao_meta = []
        if o.get("reuniao_data"):
            reuniao_meta.append(
                f'<span class="id">reunião {entradas.link_reuniao_alesp(id_reuniao, o["reuniao_data"])}</span>'
            )
        if o.get("reuniao_situacao"):
            reuniao_meta.append(
                f'<span class="id">{entradas.link_reuniao_alesp(id_reuniao, o["reuniao_situacao"])}</span>'
            )
        if reuniao_meta:
            proposicao += "<br>" + "<br>".join(reuniao_meta)
        registro = escape(o.get("deliberacao") or o.get("texto_saida") or "")
        partes.append(
            "<tr>"
            f'<td class="data">{data}</td>'
            f"<td>{proposicao}</td>"
            f'<td class="texto">{registro}</td>'
            f"<td>{escape(o.get('tipo_descartado', 'Outro registro não contado'))}</td>"
            f'<td class="motivo">{escape(o.get("motivo") or o.get("motivo_descartado") or "")}</td>'
            "</tr>"
        )
    partes.append("</tbody></table>")
    return "".join(partes)


def _grupo(
    titulo: str,
    itens: list[dict],
    *,
    ancora: str = "",
    aberto: bool | None = None,
) -> str:
    if aberto is None:
        aberto = len(itens) <= 50
    atributos = f' id="{ancora}"' if ancora else ""
    if aberto and itens:
        atributos += " open"
    return (
        f"<details{atributos}><summary>{escape(titulo)} ({mil(len(itens))})"
        "</summary>"
        + _tabela_saidas(itens)
        + "</details>"
    )


def gerar_relatorio_html(
    caminho: Path,
    *,
    sigla: str,
    nome: str,
    ano: str,
    linhas: list[dict],
    ementas: dict[str, str],
    contagem_categorias: list[dict],
    mapa_categorias: dict[str, set[str]],
    explicacoes_categorias: dict[str, list[tuple[str, str]]],
    resumo: list[dict],
    alvos_deteccao: list[str],
    registros_descartados: list[dict] | None = None,
    concedida_vista_omitida: int = 0,
) -> None:
    """Relatório HTML navegável com detalhe de cada saída e registro descartado."""

    def ordenar(itens: list[dict]) -> list[dict]:
        return sorted(
            itens,
            key=lambda x: (
                ORDEM_TIPOS.index(x["tipo"]) if x.get("tipo") in ORDEM_TIPOS else 999,
                x.get("data_iso", ""),
                x.get("id_documento", ""),
                x.get("id_reuniao", ""),
                x.get("nr_ordem_num", 0),
            ),
        )

    por_tipo = {tipo: [o for o in linhas if o.get("tipo") == tipo] for tipo in ORDEM_TIPOS}
    total = resumo_de(linhas)
    categoria_por_id = {
        idp: categoria
        for categoria, ids in mapa_categorias.items()
        for idp in ids
    }

    resumo_linhas = []
    for tipo in ORDEM_TIPOS:
        itens_tipo = por_tipo[tipo]
        r = resumo_de(itens_tipo)
        ancora = f"tipo-{_slug_ancora(tipo)}"
        resumo_linhas.append(
            f'<tr><td><a href="#{ancora}">{escape(tipo)}</a></td>'
            f'<td>{mil(r["saidas"])}</td>'
            f'<td>{mil(r["redacoes_finais"])}</td>'
            f'<td>{mil(r["total_saidas"])}</td>'
            f'<td>{mil(r["proposicoes_com_saida"])}</td>'
            f'<td>{mil(r["saidas_conclusivas"])}</td>'
            f'<td>{mil(r["saidas_nao_conclusivas"])}</td></tr>'
        )
        if tipo == "PL":
            for c in contagem_categorias:
                curto = c["categoria"].replace("PL - ", "")
                ancora_cat = f"cat-{_slug_ancora(curto)}"
                resumo_linhas.append(
                    f'<tr class="sub"><td>&nbsp;&nbsp;'
                    f'<a href="#{ancora_cat}">{escape(curto)}</a></td>'
                    f'<td>{mil(c["saidas"])}</td>'
                    f'<td>{mil(c["redacoes_finais"])}</td>'
                    f'<td>{mil(c["total_saidas"])}</td>'
                    f'<td>{mil(c["proposicoes_com_saida"])}</td>'
                    f'<td>{mil(c["saidas_conclusivas"])}</td>'
                    f'<td>{mil(c["saidas_nao_conclusivas"])}</td></tr>'
                )
    resumo_linhas.append(
        '<tr class="total"><td><b>TOTAL</b></td>'
        f'<td><b>{mil(total["saidas"])}</b></td>'
        f'<td><b>{mil(total["redacoes_finais"])}</b></td>'
        f'<td><b>{mil(total["total_saidas"])}</b></td>'
        f'<td><b>{mil(total["proposicoes_com_saida"])}</b></td>'
        f'<td><b>{mil(total["saidas_conclusivas"])}</b></td>'
        f'<td><b>{mil(total["saidas_nao_conclusivas"])}</b></td></tr>'
    )

    secoes: list[str] = []
    for tipo in ORDEM_TIPOS:
        itens = por_tipo[tipo]
        r = resumo_de(itens)
        normais = [o for o in itens if o.get("classificacao") == CLASSE_SAIDA]
        c_itens = ordenar([o for o in normais if o.get("conclusivo") == "C"])
        nc_itens = ordenar([o for o in normais if o.get("conclusivo") != "C"])
        rf_itens = ordenar(
            [o for o in itens if o.get("classificacao") == CLASSE_REDACAO_FINAL]
        )
        ancora = f"tipo-{_slug_ancora(tipo)}"
        blocos = [
            f'<section id="{ancora}"><h2>{escape(tipo)}</h2>',
            '<p class="contagem">'
            f'{mil(r["saidas"])} saída(s) normal(is) — '
            f'<b>{mil(r["saidas_conclusivas"])} C</b> / '
            f'{mil(r["saidas_nao_conclusivas"])} NC; '
            f'{mil(r["redacoes_finais"])} Redação(ões) Final(is); '
            f'{mil(r["total_saidas"])} no total.</p>',
        ]
        if tipo == "PL":
            blocos.append(
                "<p>Os PLs estão detalhados por categoria nas subseções abaixo.</p>"
            )
            for c in contagem_categorias:
                curto = c["categoria"].replace("PL - ", "")
                ancora_cat = f"cat-{_slug_ancora(curto)}"
                ids_cat = mapa_categorias.get(c["categoria"], set())
                itens_cat = [o for o in itens if o["id_documento"] in ids_cat]
                cat_normais = [
                    o for o in itens_cat if o.get("classificacao") == CLASSE_SAIDA
                ]
                cat_c = ordenar([o for o in cat_normais if o.get("conclusivo") == "C"])
                cat_nc = ordenar([o for o in cat_normais if o.get("conclusivo") != "C"])
                cat_rf = ordenar(
                    [o for o in itens_cat if o.get("classificacao") == CLASSE_REDACAO_FINAL]
                )
                rotulos = []
                for idp in ids_cat:
                    regras = explicacoes_categorias.get(idp, [])
                    decisiva = next(
                        (m for cat, m in regras if cat == c["categoria"]), ""
                    )
                    rotulos.append(
                        f"{idp}: {decisiva or 'complemento'}"
                    )
                blocos.append(
                    f'<h3 id="{ancora_cat}">{escape(curto)}</h3>'
                    '<p class="contagem">'
                    f'{mil(c["saidas"])} saída(s) — '
                    f'<b>{mil(c["saidas_conclusivas"])} C</b> / '
                    f'{mil(c["saidas_nao_conclusivas"])} NC; '
                    f'{mil(c["redacoes_finais"])} Redação(ões) Final(is).</p>'
                )
                if cat_c:
                    blocos.append(_grupo("Saídas conclusivas (C)", cat_c))
                if cat_nc:
                    blocos.append(_grupo("Saídas não conclusivas (NC)", cat_nc))
                if cat_rf:
                    blocos.append(_grupo("Redações Finais", cat_rf))
        else:
            if c_itens:
                blocos.append(_grupo("Saídas conclusivas (C)", c_itens))
            if nc_itens:
                blocos.append(_grupo("Saídas não conclusivas (NC)", nc_itens))
            if rf_itens:
                blocos.append(_grupo("Redações Finais", rf_itens))
        blocos.append("</section>")
        secoes.append("".join(blocos))

    descartados = registros_descartados or []
    concedida_vista_omitida = int(concedida_vista_omitida or 0)
    secao_descartados = "".join(
        [
            '<section id="descartados"><h2>Registros descartados '
            "(não são saídas contadas)</h2>",
            '<p class="contagem">Registros não contados listados: '
            + mil(len(descartados))
            + ".</p>",
            '<p class="contagem"><b>Concedida vista</b> (inclusive conjunta): '
            + mil(concedida_vista_omitida)
            + " registro(s) omitido(s), conforme critério. "
            "<b>Aprovado o projeto</b>, <b>Aprovado o substitutivo</b> e "
            "<b>Aprovado o PDL</b>, quando registrados, contam como saídas.</p>",
            _tabela_descartados(descartados),
            "</section>",
        ]
    )

    notas = [
        '<section id="notas"><h2>Como ler este relatório</h2>',
        '<div class="nota"><ul>',
        "<li>Conta-se somente registro que emite parecer da comissão "
        "(favorável, contrário ou outro), resultado conclusivo de aprovação/"
        "rejeição, <i>Aprovado o projeto</i>, <i>Aprovado o substitutivo</i>, "
        "<i>Aprovado o PDL</i> ou equivalente reconhecido; a mesma proposição "
        "pode aparecer mais de uma vez no ano. Registros não contados estão "
        "em <a href=\"#descartados\">Registros descartados</a>, exceto "
        "<i>Concedida vista</i>.</li>",
        "<li><b>Rejeitado o voto</b>: conta como emissão/rejeição de parecer. "
        "<i>Ciência do vencedor</i>, <i>Ciência do voto vencedor</i>, "
        "<i>Ciência do voto vencido</i>, <i>Ciência do vencido</i>, "
        "<i>Aprovado o voto vencedor</i>, <i>Aprovado o voto vencido</i>, "
        "<i>Aprovado o vencedor</i>, <i>Aprovado o vencido</i> ou equivalente "
        "não conta como saída; vai para <a href=\"#descartados\">Registros "
        "descartados</a> informando que <i>Ciência do vencedor</i> não conta "
        "como saída porque <b>Rejeitado o voto</b> já contou. Preservam-se "
        "<code>idReuniao</code>, <code>idComissao</code>, <code>idProcesso</code>, "
        "<code>nrOrdem</code>, <code>id_saida</code>, <code>id_saida_origem</code>, "
        "<code>comissao_atual</code> e campos <code>motivo</code>/"
        "<code>motivo_descartado</code>.</li>",
        "<li><b>C/NC</b>: classificação inferida quando o texto normalizado "
        "da <code>deliberacao</code> contém <i>conclusiv</i>; demais saídas "
        "normais são NC.</li>",
        "<li><b>Redação Final</b>: saídas cujo texto contém "
        "<i>redação final</i>, em coluna própria, fora de C/NC e "
        "fora do tipo comum.</li>",
        "<li><b>Categorias de PL</b>: critério por indexador ou texto da "
        "ementa, na prioridade Denominação &gt; Utilidade Pública &gt; Datas "
        "Comemorativas &gt; Turismo &gt; Outros.</li>",
        "<li><b>Processos</b>: ids que não estão em <code>proposituras.xml</code> "
        "são resolvidos pela API do portal e cacheados; se a API falhar, são "
        "ignorados.</li>",
        "<li><b>Fontes</b>: <code>deliberacoes-comissoes.xml</code>, "
        "<code>reunioes-comissoes.xml</code>, <code>comissoes-permanentes.xml</code>, "
        "<code>proposituras.xml</code>, <code>palavras-chave.xml</code>, "
        "<code>palavras-chave-processo.xml</code>.</li>",
        f"<li>Marcas/textos usados: {escape(', '.join(alvos_deteccao))}.</li>",
        "</ul></div></section>",
    ]
    navegacao = ['<nav><h2>Sumário</h2><ul>', '<li><a href="#resumo">Resumo</a></li>']
    for tipo in ORDEM_TIPOS:
        navegacao.append(
            f'<li><a href="#tipo-{_slug_ancora(tipo)}">{escape(tipo)}</a></li>'
        )
    navegacao.append('<li><a href="#descartados">Registros descartados</a></li>')
    navegacao.append('<li><a href="#notas">Como ler</a></li>')
    navegacao.append("</ul></nav>")

    html_doc = "".join(
        [
            "<!doctype html>\n<html lang=\"pt-BR\">\n<head>\n",
            '<meta charset="utf-8">\n',
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n',
            f"<title>Saídas na {escape(sigla)} em {escape(ano)}</title>\n",
            ESTILO_RELATORIO,
            "\n</head>\n<body>\n<header>\n",
            f"<h1>Saídas na {escape(sigla)} em {escape(ano)}</h1>\n",
            f"<p><b>Comissão:</b> {escape(sigla)} — "
            f"{escape(nome or '(nome não encontrado)')}<br>\n",
            f"<b>Total geral:</b> {mil(total['total_saidas'])} "
            f"({mil(total['saidas'])} saídas normais + "
            f"{mil(total['redacoes_finais'])} Redações Finais)</p>\n",
            '<p class="aviso">Gerado por '
            "<code>scripts/conferir_saidas_comissao.py --relatorio</code>."
            "</p>\n</header>\n",
            "".join(navegacao),
            "\n<main>\n",
            '<section id="resumo"><h2>Resumo</h2>',
            "<p>Clique em um tipo ou categoria para ver as proposições que "
            "compõem o número e o motivo de cada classificação.</p>",
            '<table><thead><tr><th>Tipo / categoria</th><th>Saídas</th>'
            "<th>Red. Final</th><th>Total</th><th>Propos.</th>"
            "<th>Concl.</th><th>Não concl.</th></tr></thead><tbody>",
            "".join(resumo_linhas),
            "</tbody></table></section>\n",
            "".join(secoes),
            "\n",
            secao_descartados,
            "\n",
            "".join(notas),
            "\n</main>\n",
            '<p class="aviso">Ciência do Vencedor está excluído desse relatório '
            "- as proposições que tiveram ciência do vencedor já foram "
            "contabilizadas no momento da rejeição do voto do relator</p>\n",
            "</body>\n</html>\n",
        ]
    )
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(html_doc, encoding="utf-8")


def _iso_mtime(caminho: Path) -> str:
    return datetime.fromtimestamp(caminho.stat().st_mtime).astimezone().isoformat(
        timespec="seconds"
    )


def metadados_fonte() -> dict:
    """Quando a base deliberacoes-comissoes.xml foi obtida."""
    meta: dict = {}
    if META_DOWNLOAD.exists():
        try:
            meta = json.loads(META_DOWNLOAD.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            meta = {}
    if not isinstance(meta, dict):
        meta = {}
    registro = meta.get("deliberacoes-comissoes.xml")
    if not isinstance(registro, dict):
        registro = {}
    caminho = DELIBERACOES_XML
    arquivos = {}
    if caminho.exists():
        arquivos["deliberacoes-comissoes.xml"] = {
            "obtido_em": registro.get("obtido_em") or _iso_mtime(caminho),
            "last_modified": registro.get("last_modified") or "",
            "tamanho": caminho.stat().st_size,
        }
    return {
        "nome": "Dados Abertos da ALESP",
        "url": URL_DADOS_ABERTOS,
        "arquivos": arquivos,
    }


def atualizar_indice_relatorios(
    *,
    sigla: str,
    nome: str,
    ano: str,
    resumo: list[dict],
    rf_por_tipo: dict[str, int],
    arquivos: dict[str, str],
    comissoes_cadastradas: list[dict[str, str]],
    registros_sem_reuniao: list[dict] | None = None,
    registros_sem_comissao_atual: list[dict] | None = None,
) -> Path:
    """Mantém o índice por comissão/ano consumido pela intranet."""
    indice: dict = {}
    if INDICE_RELATORIOS.exists():
        try:
            indice = json.loads(INDICE_RELATORIOS.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            indice = {}
    if not isinstance(indice, dict):
        indice = {}
    existentes = [
        r
        for r in indice.get("relatorios", [])
        if isinstance(r, dict)
        and not (r.get("sigla") == sigla and str(r.get("ano")) == str(ano))
    ]
    total = next((r for r in resumo if r.get("tipo") == "Total"), {})
    fonte = metadados_fonte()
    dados_obtidos = (fonte["arquivos"].get("deliberacoes-comissoes.xml") or {}).get(
        "obtido_em", ""
    )
    relatorio = {
        "sigla": sigla,
        "nome": nome,
        "ano": int(ano),
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "dados_obtidos_em": dados_obtidos,
        "totais": {
            "saidas": total.get("saidas", 0),
            "redacoes_finais": total.get("redacoes_finais", 0),
            "total_saidas": total.get("total_saidas", 0),
            "proposicoes_com_saida": total.get("proposicoes_com_saida", 0),
            "proposicoes_com_redacao_final": total.get(
                "proposicoes_com_redacao_final", 0
            ),
            "saidas_conclusivas": total.get("saidas_conclusivas", 0),
            "saidas_nao_conclusivas": total.get("saidas_nao_conclusivas", 0),
        },
        "tabela": resumo,
        "redacoes_finais_por_tipo": {
            tipo: int(rf_por_tipo.get(tipo, 0)) for tipo in ORDEM_TIPOS
        },
        "arquivos": arquivos,
    }
    relatorios = existentes + [relatorio]
    relatorios.sort(key=lambda r: (str(r.get("sigla", "")), int(r.get("ano", 0))))

    comissoes: dict[str, str] = {
        sigla_: nome_ for sigla_, nome_ in COMISSOES_CONHECIDAS.items()
    }
    for c in comissoes_cadastradas:
        if c.get("sigla"):
            comissoes[str(c["sigla"])] = c.get("nome") or comissoes.get(
                str(c["sigla"]), ""
            )
    for r in indice.get("relatorios", []):
        if isinstance(r, dict) and r.get("sigla") and r.get("nome"):
            comissoes.setdefault(str(r.get("sigla")), str(r.get("nome")))
    comissoes[sigla] = nome or comissoes.get(sigla, "")

    inconsistencias = indice.get("inconsistencias", {})
    if not isinstance(inconsistencias, dict):
        inconsistencias = {}
    registros_sem_reuniao = registros_sem_reuniao or []
    inconsistencias["registros_sem_reuniao"] = registros_sem_reuniao
    inconsistencias["registros_sem_reuniao_total"] = len(registros_sem_reuniao)
    registros_sem_comissao_atual = registros_sem_comissao_atual or []
    inconsistencias["registros_sem_comissao_atual"] = registros_sem_comissao_atual
    inconsistencias["registros_sem_comissao_atual_total"] = len(registros_sem_comissao_atual)

    novo = {
        "versao": 1,
        "atualizado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "fonte": fonte,
        "comissoes": [
            {"sigla": s, "nome": n} for s, n in sorted(comissoes.items()) if n
        ],
        "relatorios": relatorios,
        "inconsistencias": inconsistencias,
    }
    INDICE_RELATORIOS.parent.mkdir(parents=True, exist_ok=True)
    temporario = INDICE_RELATORIOS.with_suffix(".tmp")
    temporario.write_text(
        json.dumps(novo, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    temporario.replace(INDICE_RELATORIOS)
    return INDICE_RELATORIOS


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Saídas de uma comissão em um ano, por tipo/C/NC/categoria."
    )
    parser.add_argument(
        "--comissao",
        required=True,
        help="Sigla ou nome da comissão (ex.: CCJR, CAD, CFOP).",
    )
    parser.add_argument(
        "--ano",
        required=True,
        type=int,
        help="Ano das saídas (ex.: 2026).",
    )
    parser.add_argument(
        "--nome",
        default="",
        help="Nome completo da comissão (opcional; se omitido, é descoberto).",
    )
    parser.add_argument(
        "--relatorio",
        action="store_true",
        help="Gera também relatório HTML com o detalhe de cada número.",
    )
    args = parser.parse_args()

    ano = str(args.ano)
    obrigatorios = [
        PROPOSITURAS_XML,
        COMISSOES_XML,
        REUNIOES_XML,
        DELIBERACOES_XML,
        TRAMITACOES_XML,
        PALAVRAS_CHAVE_XML,
        PALAVRAS_CHAVE_PROCESSO_XML,
    ]
    for caminho in obrigatorios:
        if not caminho.exists():
            print(f"Arquivo nao encontrado: {caminho}")
            print(
                "Rode: python scripts/baixar_dados_abertos.py --only "
                "proposituras,comissoes,reunioes,deliberacoes,tramitacao,"
                "palavras_chave,palavras_chave_processo"
            )
            return 1

    comissoes = carregar_comissoes_por_id(COMISSOES_XML)
    try:
        comissao = comissao_por_sigla_ou_nome(comissoes, args.comissao.strip())
    except ValueError as exc:
        print(exc)
        return 1

    sigla = (comissao.get("sigla") or args.comissao.strip()).upper()
    id_comissao = comissao["id_comissao"]
    nome = args.nome.strip() or comissao.get("nome") or COMISSOES_CONHECIDAS.get(
        sigla, ""
    )
    slug = f"{sigla.lower()}_{ano}"

    comissoes_sigla = {sigla_: nome_ for sigla_, nome_ in COMISSOES_CONHECIDAS.items()}
    comissoes_sigla[sigla] = nome

    reunioes = carregar_reunioes(REUNIOES_XML)
    registros_sem_reuniao = listar_registros_sem_reuniao(DELIBERACOES_XML, reunioes)
    ids_reuniao_comissao = ids_reuniao_da_comissao(reunioes, id_comissao)

    print(f"Comissão: {sigla} - {nome or '(nome não encontrado)'}")
    print(f"idComissao: {id_comissao}")
    print(f"Ano: {ano}")
    print(f"Reuniões da comissão localizadas: {mil(len(ids_reuniao_comissao))}")
    if registros_sem_reuniao:
        print(
            f"! {mil(len(registros_sem_reuniao))} registro(s) sem idReuniao "
            "correspondente; ignorados e registrados em inconsistencias."
        )
    print(
        "Fonte principal: deliberacoes-comissoes.xml "
        "(reuniaoDeliberacao); junções: reunioes-comissoes, "
        "comissoes-permanentes, proposituras"
    )
    dados_obtidos = (
        metadados_fonte()["arquivos"].get("deliberacoes-comissoes.xml") or {}
    ).get("obtido_em", "")
    if dados_obtidos:
        print(
            "Dados obtidos em: "
            f"{data_br(dados_obtidos[:10])} ({dados_obtidos[11:16]})"
        )
    print("Campos da fonte: deliberacao, dtReuniao, idProcesso, idReuniao, nrOrdem")

    print("\nIndexando proposituras...")
    proposituras, ementas, total_prop = entradas.indexar_proposituras(PROPOSITURAS_XML)
    print(f"  {mil(total_prop)} lidas; {mil(len(proposituras))} dos 7 grupos indexadas")

    print(f"Coletando saídas de {ano} (streaming)...")
    saidas, _ignoradas_processo, registros_sem_comissao_atual = _coletar_e_resolver(
        ano=ano,
        sigla=sigla,
        nome=nome,
        id_comissao=id_comissao,
        reunioes=reunioes,
        comissoes=comissoes,
        ids_reuniao_comissao=ids_reuniao_comissao,
        proposituras=proposituras,
        ementas=ementas,
        caminho_tramitacao=TRAMITACOES_XML,
    )
    print(f"  {mil(len(saidas))} saídas encontradas")
    reunioes_conjuntas = sum(
        1
        for id_reuniao in ids_reuniao_comissao
        if len(ids_comissao_da_reuniao(reunioes, id_reuniao)) > 1
    )
    if reunioes_conjuntas:
        print(f"  {mil(reunioes_conjuntas)} idReuniao conjunto(s) considerado(s)")
    if registros_sem_comissao_atual:
        atribuidos_outra = sum(
            1 for r in registros_sem_comissao_atual if r.get("comissao_atual_id")
        )
        sem_atribuicao = len(registros_sem_comissao_atual) - atribuidos_outra
        print(
            f"  {mil(len(registros_sem_comissao_atual))} registro(s) em reunião "
            f"conjunta não contados nesta comissão; {mil(atribuidos_outra)} "
            f"atribuído(s) a outra comissão; {mil(sem_atribuicao)} sem "
            "comissão atual verificável."
        )
    if not saidas:
        print(
            "Nenhuma saída encontrada. Confira a sigla/nome da comissão "
            "e o ano."
        )

    por_prop = collections.Counter(o["id_documento"] for o in saidas)
    for linha in saidas:
        linha["qtd_saidas_ano"] = por_prop[linha["id_documento"]]
        if not linha.get("ementa"):
            linha["ementa"] = ementas.get(linha["id_documento"], "")

    print("Carregando palavras-chave (indexadores)...")
    palavras = entradas.carregar_palavras_chave(PALAVRAS_CHAVE_XML)
    ids_palavras = {
        chave: {pid for pid, p in palavras.items() if p == normalizar(nome_pal)}
        for chave, nome_pal in entradas.NOMES_PALAVRAS.items()
    }
    for chave, ids_pal in ids_palavras.items():
        if not ids_pal:
            print(f"  ! indexador nao encontrado: {entradas.NOMES_PALAVRAS[chave]}")
    pl_ids = {o["id_documento"] for o in saidas if o.get("tipo") == "PL"}
    print(f"  Carregando indexadores de {mil(len(pl_ids))} PLs...")
    palavras_por_processo = entradas.carregar_palavras_por_processo(
        PALAVRAS_CHAVE_PROCESSO_XML, pl_ids
    )
    (
        mapa_categorias,
        conjuntos_categorias,
        explicacoes_categorias,
    ) = entradas.mapear_categorias_pl(
        saidas, ementas, palavras_por_processo, ids_palavras
    )

    contagem_categorias, detalhe_categorias = analisar_categorias_pl_saidas(
        saidas, ementas, mapa_categorias, conjuntos_categorias
    )
    detalhe_categorias = adicionar_criterios_detalhe(
        detalhe_categorias, explicacoes_categorias
    )
    resumo = construir_resumo(saidas, contagem_categorias)

    print(f"\n=== SAÍDAS NA {sigla} EM {ano} ===")
    cabecalho = (
        f"{'Tipo':<62}{'Saidas':>9}{'Red. Final':>11}{'Total':>8}"
        f"{'Propos.':>9}{'Concl.':>8}{'Nao concl.':>11}"
    )
    print(cabecalho)
    print("-" * len(cabecalho))
    for linha in resumo:
        if linha["tipo"] == "Total":
            continue
        print(
            f"{linha['tipo']:<62}{mil(linha['saidas']):>9}"
            f"{mil(linha['redacoes_finais']):>11}"
            f"{mil(linha['total_saidas']):>8}"
            f"{mil(linha['proposicoes_com_saida']):>9}"
            f"{mil(linha['saidas_conclusivas']):>8}"
            f"{mil(linha['saidas_nao_conclusivas']):>11}"
        )
    print("-" * len(cabecalho))
    total = next(r for r in resumo if r.get("tipo") == "Total")
    print(
        f"{'TOTAL':<62}{mil(total['saidas']):>9}{mil(total['redacoes_finais']):>11}"
        f"{mil(total['total_saidas']):>8}{mil(total['proposicoes_com_saida']):>9}"
        f"{mil(total['saidas_conclusivas']):>8}"
        f"{mil(total['saidas_nao_conclusivas']):>11}"
    )
    print(
        "\nObs.: Concl./Nao concl. contam apenas saídas normais; "
        "Red. Final fica em coluna própria."
    )

    rf = [o for o in saidas if o.get("classificacao") == CLASSE_REDACAO_FINAL]
    rf_por_tipo = collections.Counter(o.get("tipo", "") for o in rf)
    print(f"\n=== REDAÇÕES FINAIS POR TIPO ({len(rf)}) ===")
    for tipo in ORDEM_TIPOS:
        print(f"{tipo:<12}{mil(rf_por_tipo[tipo]):>6}")

    print(f"\n=== CONCLUSIVIDADE ({len(saidas)} saídas) ===")
    print("C :", sum(1 for o in saidas if o.get("conclusivo") == "C" and o.get("classificacao") != CLASSE_REDACAO_FINAL))
    print("NC:", sum(1 for o in saidas if o.get("conclusivo") != "C" and o.get("classificacao") != CLASSE_REDACAO_FINAL))

    # Nomes dos arquivos (slug = sigla_ano).
    csv_saidas = DADOS_DIR / f"saidas_{slug}.csv"
    csv_resumo = DADOS_DIR / f"contagem_saidas_{slug}.csv"
    csv_conclusivo = DADOS_DIR / f"saidas_conclusivo_{slug}.csv"
    csv_rf = DADOS_DIR / f"redacoes_finais_{slug}.csv"
    csv_pl_categorias = DADOS_DIR / f"saidas_pl_categorias_{slug}.csv"
    csv_contagem_pl_categorias = DADOS_DIR / f"saidas_pl_categorias_contagem_{slug}.csv"

    linhas_csv = linhas_csv_completo(saidas)
    gravar_csv(csv_saidas, CAMPOS_COMPLETOS, linhas_csv)
    gravar_csv(csv_rf, CAMPOS_COMPLETOS, [l for l in linhas_csv if l["classificacao"] == CLASSE_REDACAO_FINAL])
    gravar_csv(
        csv_resumo,
        [
            "tipo",
            "saidas",
            "redacoes_finais",
            "total_saidas",
            "proposicoes_com_saida",
            "proposicoes_com_redacao_final",
            "saidas_conclusivas",
            "saidas_nao_conclusivas",
        ],
        resumo,
    )
    gravar_csv(
        csv_conclusivo,
        [
            "id_saida",
            "id_documento",
            "tipo",
            "tipo_processo",
            "numero_ano",
            "data_saida",
            "id_reuniao",
            "nr_ordem",
            "classificacao",
            "conclusivo",
            "motivo_conclusivo",
            "reuniao_data",
            "texto_saida",
        ],
        linhas_csv_conclusivo(saidas),
    )
    gravar_csv(
        csv_pl_categorias,
        [
            "id_documento",
            "tipo",
            "numero_ano",
            "categoria",
            "denominacao",
            "utilidade_publica",
            "datas_comemorativas",
            "turismo",
            "ementa",
            "saidas",
            "redacoes_finais",
            "total_saidas",
            "saidas_conclusivas",
            "saidas_nao_conclusivas",
            "conclusivo",
            "motivo_conclusivo",
            "criterios",
            "criterio_decisivo",
            "criterios_aplicaveis",
            "datas_saida",
        ],
        detalhe_categorias,
    )
    gravar_csv(
        csv_contagem_pl_categorias,
        [
            "categoria",
            "proposicoes",
            "saidas",
            "redacoes_finais",
            "total_saidas",
            "proposicoes_com_saida",
            "proposicoes_com_redacao_final",
            "saidas_conclusivas",
            "saidas_nao_conclusivas",
        ],
        contagem_categorias,
    )

    html_relatorio = DADOS_DIR / f"{slug}_saidas_relatorio.html"
    if args.relatorio:
        print("\nGerando relatorio HTML com o detalhe de cada numero...")
        registros_descartados, concedida_vista_omitida = coletar_registros_descartados(
            DELIBERACOES_XML,
            reunioes,
            ids_reuniao_comissao,
            sigla,
            ano,
        )
        # Enriquece somente a renderização; não altera seleção nem contagens.
        for registro in registros_descartados:
            id_documento = registro.get("id_documento", "")
            if id_documento in proposituras:
                tipo, numero, ano_prop = proposituras[id_documento]
                registro["tipo"] = tipo
                registro["numero_ano"] = f"{numero}/{ano_prop}"
            else:
                registro.setdefault("tipo", "")
                registro.setdefault("numero_ano", "")
        print(
            f"Registros descartados listados: {mil(len(registros_descartados))}; "
            f"Concedida vista omitida: {mil(concedida_vista_omitida)}."
        )
        gerar_relatorio_html(
            html_relatorio,
            sigla=sigla,
            nome=nome,
            ano=ano,
            linhas=saidas,
            ementas=ementas,
            contagem_categorias=contagem_categorias,
            mapa_categorias=mapa_categorias,
            explicacoes_categorias=explicacoes_categorias,
            resumo=resumo,
            alvos_deteccao=[
                "saida_de_parecer reconhece parecer favorável/contrário/outro",
                "C quando deliberacao contém 'conclusiv'; senão NC",
                "Aprovado o projeto / Aprovado o substitutivo / Aprovado o PDL contam",
                "deliberacao contém 'redação final' => Redação Final separada",
                "Rejeitado o voto conta como emissão/rejeição de parecer",
                "Ciência do vencedor/Ciência do voto vencedor/Ciência do voto vencido/Ciência do vencido/Aprovado o voto vencedor/Aprovado o voto vencido/Aprovado o vencedor/Aprovado o vencido não conta; registro descartado porque Rejeitado o voto já contou",
                "registros descartados listados; Concedida vista omitida",
            ],
            registros_descartados=registros_descartados,
            concedida_vista_omitida=concedida_vista_omitida,
        )
        print(f"Relatorio HTML: {html_relatorio}")

    arquivos_indice = {
        "relatorio_html": html_relatorio.name if html_relatorio.exists() else "",
        "csv_resumo": csv_resumo.name if csv_resumo.exists() else "",
        "csv_saidas": csv_saidas.name if csv_saidas.exists() else "",
        "csv_conclusivo": csv_conclusivo.name if csv_conclusivo.exists() else "",
        "csv_redacoes_finais": csv_rf.name if csv_rf.exists() else "",
        "csv_pl_categorias": csv_pl_categorias.name if csv_pl_categorias.exists() else "",
    }
    comissoes_cadastradas = [
        {"sigla": s, "nome": n} for s, n in sorted(comissoes_sigla.items()) if n
    ]
    comissoes_cadastradas.append({"sigla": sigla, "nome": nome})
    indice = atualizar_indice_relatorios(
        sigla=sigla,
        nome=nome,
        ano=ano,
        resumo=resumo,
        rf_por_tipo={tipo: rf_por_tipo.get(tipo, 0) for tipo in ORDEM_TIPOS},
        arquivos=arquivos_indice,
        comissoes_cadastradas=comissoes_cadastradas,
        registros_sem_reuniao=registros_sem_reuniao,
        registros_sem_comissao_atual=registros_sem_comissao_atual,
    )
    print(f"\nIndice da intranet: {indice}")
    print(f"\nCSV completo: {csv_saidas}")
    print(f"CSV-resumo: {csv_resumo}")
    print(f"CSV de conclusividade: {csv_conclusivo}")
    print(f"CSV de redacoes finais: {csv_rf}")
    print(f"CSV de categorias de PL: {csv_pl_categorias}")
    print(f"CSV de contagem das categorias de PL: {csv_contagem_pl_categorias}")
    return 0


def _coletar_e_resolver(
    *,
    ano: str,
    sigla: str,
    nome: str,
    id_comissao: str,
    reunioes: dict[str, list[dict[str, str]]] | dict[str, dict[str, str]],
    comissoes: dict[str, dict[str, str]],
    ids_reuniao_comissao: set[str],
    proposituras: dict[str, tuple[str, str, str]],
    ementas: dict[str, str],
    caminho_tramitacao: Path = TRAMITACOES_XML,
) -> tuple[list[dict], int, list[dict]]:
    """Coleta saídas, atribui comissão atual e resolve tipo/número/processo."""
    saidas_brutas = coletar_saidas(
        DELIBERACOES_XML,
        reunioes,
        comissoes,
        ids_reuniao_comissao,
        id_comissao,
        sigla,
        nome,
        ano,
    )
    saidas, registros_sem_comissao_atual = atribuir_comissao_atual(
        saidas_brutas,
        reunioes=reunioes,
        comissoes=comissoes,
        id_comissao=id_comissao,
        sigla=sigla,
        caminho_tramitacao=caminho_tramitacao,
    )
    for saida in saidas:
        id_documento = saida["id_documento"]
        if id_documento in proposituras:
            tipo, nro, ano_prop = proposituras[id_documento]
            saida["tipo"] = tipo
            saida["numero_ano"] = f"{nro}/{ano_prop}"
            saida["candidato_processo"] = False
            if ementas.get(id_documento):
                saida["ementa"] = ementas[id_documento]
        else:
            saida["tipo"] = ""
            saida["numero_ano"] = ""
            saida["candidato_processo"] = True
    saidas, ignoradas = entradas.resolver_processos(saidas, proposituras, ementas)
    for saida in saidas:
        saida.setdefault("ementa", ementas.get(saida["id_documento"], ""))
    return saidas, ignoradas, registros_sem_comissao_atual


if __name__ == "__main__":
    raise SystemExit(main())
