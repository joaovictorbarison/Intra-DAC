#!/usr/bin/env python3
"""
Saídas de uma comissão sem parecer, por propositura e conclusividade.

Quadros:
    5a - Retiradas / Arquivadas
    5b - Retiradas por Prazo Constitucional
    6  - Não Apreciadas - Relator Especial

Uso:
    python scripts/extrair_saidas_sem_parecer.py --comissao CAD --ano 2025
    python scripts/extrair_saidas_sem_parecer.py \
        --comissao "Comissão de Assuntos Desportivos" --ano 2024

Não há comissão ou ano fixos: `--comissao` aceita sigla ou nome completo e
`--ano` seleciona qualquer ano disponível na tramitação. Saídas, CSV e HTML
usam a sigla/ano informados nesta execução.

Fonte:
    dados_abertos/tramitacao.xml
    dados_abertos/proposituras.xml
    dados_abertos/comissoes-permanentes.xml
    dados_abertos/palavras-chave.xml
    dados_abertos/palavras-chave-processo.xml

A reconstrução é em streaming com xml.etree.ElementTree.iterparse. Os ciclos
são cronológicos por proposição e usam exatamente os eventos de entrada /
reentrada aceitos por conferir_entradas_comissao.montar_alvos:

    Entrada na <SIGLA>
    Reentrada na <SIGLA>
    Entrada na <nome completo>
    Reentrada na <nome completo>

Um ciclo só emite 5a/5b/6 no ano pedido quando nenhuma saída anterior (em
particular Parecer Aprovado na própria comissão) já o tiver encerrado. A
primeira saída válida dentro do ciclo vence; saídas posteriores não contam.

Quadro 5b (regra restrita): proposição de autoria do Governador OU com veto;
`Incluído na Ordem do Dia`; sem emissão de parecer ou outra saída após a
última entrada/reentrada. `Comunicado Vencimento do Prazo` não é exigido.
Autoria/veto são verificados no XML e, para autoria do Governador e veto,
também nos metadados da API pública do portal quando disponível.

Saída auditável (delimitador ';', UTF-8 com BOM):
    dados_abertos/auditoria/saidas_sem_parecer_<SIGLA>_<ANO>.csv

Relatório HTML com resumo e detalhamento por quadro/propositura/categoria,
links, texto original, conclusividade, origem e ementa:
    dados_abertos/<sigla_ano>_saidas_sem_parecer_relatorio.html

O HTML traz também uma seção de conferência de anexações/juntadas do ano
("Anexado ao projeto de lei ...", "Junte-se ...", etc.), com a primeira
saída reconhecida depois de cada uma. A anexação NÃO é contada como saída
sem parecer nos Quadros 5a, 5b e 6.

Campos CSV:
    quadro, numero_ano, tipo, subtipo_pl, regime_nc_c,
    data_entrada_comissao, data_saida, texto_tramitacao_saida, ementa

Conclusividade (NC/C) e subtipo_pl reutilizam as regras e categorias de
conferir_entradas_comissao; Redação Final pertence aos demais relatórios e
não é uma saída deste quadro. Os sete tipos aqui tratados são:
PL, PR, PLC, PEC, Processos, PDL, Moções; PL é subdividido em Outros,
Denominação, Utilidade Pública, Datas Comemorativas e Turismo.
"""

from __future__ import annotations

import argparse
import collections
import json
import re
import sys
import xml.etree.ElementTree as ET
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

import conferir_entradas_comissao as entradas
import conferir_saidas_comissao as saidas

PROPOSITURAS_XML = DADOS_DIR / "proposituras.xml"
TRAMITACOES_XML = DADOS_DIR / "tramitacao.xml"
COMISSOES_XML = DADOS_DIR / "comissoes-permanentes.xml"
PALAVRAS_CHAVE_XML = DADOS_DIR / "palavras-chave.xml"
PALAVRAS_CHAVE_PROCESSO_XML = DADOS_DIR / "palavras-chave-processo.xml"
AUDITORIA_DIR = DADOS_DIR / "auditoria"
INDICE_RELATORIOS = DADOS_DIR / "saidas_sem_parecer_comissoes.json"

ORDEM_TIPOS = entradas.ORDEM_TIPOS
CATEGORIA_OUTROS = entradas.CATEGORIA_OUTROS
CATEGORIA_DENOMINACAO = entradas.CATEGORIA_DENOMINACAO
CATEGORIA_UTILIDADE_PUBLICA = entradas.CATEGORIA_UTILIDADE_PUBLICA
CATEGORIA_DATAS_COMEMORATIVAS = entradas.CATEGORIA_DATAS_COMEMORATIVAS
CATEGORIA_TURISMO = entradas.CATEGORIA_TURISMO
CATEGORIAS_PL = [
    CATEGORIA_OUTROS,
    CATEGORIA_DENOMINACAO,
    CATEGORIA_UTILIDADE_PUBLICA,
    CATEGORIA_DATAS_COMEMORATIVAS,
    CATEGORIA_TURISMO,
]

QUADROS = [
    ("5a", "Quadro 5a — Retiradas / Arquivadas"),
    ("5b", "Quadro 5b — Retiradas por Prazo Constitucional"),
    ("6", "Quadro 6 — Não Apreciadas - Relator Especial"),
]

CAMPOS_AUDITORIA = [
    "quadro",
    "numero_ano",
    "tipo",
    "subtipo_pl",
    "regime_nc_c",
    "data_entrada_comissao",
    "data_saida",
    "texto_tramitacao_saida",
    "ementa",
]

# ---------------------------------------------------------------------------
# Padrões de saída. As formas não observadas no XML não são supostas; as
# variantes abaixo cobrem as formulações registradas no ALESP, sem contar
# pedidos de retirada ou comunicados internos quando não há ato de saída.
# ---------------------------------------------------------------------------

RE_SAIDA_5A = re.compile(
    r"\barquive-se\b"
    r"|\barquivem-se\b"
    r"|\barquivar-se\b"
    r"|\barquivamento\b"
    r"|\barquivad[oa]s?\b"
    r"|\bdeferid[oa]s?\b.{0,80}\bpedido\s+de\s+retirada\b"
    r"|\bfica\s+deferid[oa]\b.{0,80}\bpedido\s+de\s+retirada\b"
    r"|\bnos\s+termos.{0,80}\bpedido\s+de\s+retirada\b.{0,50}\barquive-se\b",
    re.IGNORECASE,
)

RE_RETIRADA_POR_AUTOR = re.compile(
    r"\bretirad[oa]s?\s+(?:"
    r"pelo\s+autor|pela\s+autora|do\s+autor|da\s+autora|pelo\s+autor[a]?"
    r")\b",
    re.IGNORECASE,
)
RE_SOLICITACAO_RETIRADA = re.compile(
    r"\b(?:solicitando|solicita|solicitacao|requerimento|pedido|requer)\b",
    re.IGNORECASE,
)
RE_INCLUSAO_ORDEM_DIA = re.compile(
    r"\binclu[íi]d[oa]s?\s+na\s+ordem\s+do\s+dia\b", re.IGNORECASE
)
RE_VETO_RECEBIDO = re.compile(
    r"\bdistribu[íi]do\s*\(veto\)\b"
    r"|\bdistribu[íi]do\s+veto\b"
    r"|\bdistribu[íi]do.{0,80}\bveto\b"
    r"|\bopondo\s+veto\b"
    r"|\bveto\s+(?:total|parcial)\b"
    r"|\bmensagem.{0,120}\bopondo\s+veto\b",
    re.IGNORECASE,
)

# Anexação/juntada de proposições. NÃO é saída sem parecer: serve apenas para
# conferência no detalhamento (o secretário verifica se a anexação resultou em
# saída). Em Remanescentes de anos anteriores, a anexação exclui a propositura.
_RE_PROJETO = r"(?:projeto\s+de\s+lei|propositura|processo)"
RE_ANEXACAO = re.compile(
    rf"\banexad[oa]s?\b.{{0,120}}\b{_RE_PROJETO}\b"
    rf"|\b{_RE_PROJETO}\b.{{0,120}}\banexad[oa]s?\b"
    r"|\bjunte-se\b"
    r"|\banexa[cç][aã]o\b"
    r"|\bpor\s+força\s+da\s+juntada\b",
    re.IGNORECASE,
)

_DESIGNADO_RE = r"(?:designad[oa]s?|designado\(a\))"
_RELATOR_RE = r"(?:relator(?:a)?|relator\(a\))"

RE_RELATOR_ESPECIAL = re.compile(
    rf"\b{_DESIGNADO_RE}\s+{_RELATOR_RE}\s+especial\b"
    rf"|\b{_DESIGNADO_RE}\s+como\s+{_RELATOR_RE}\s+especial\b"
    rf"|\b{_DESIGNADO_RE}\s+(?:novo|nova)\s+{_RELATOR_RE}\s+especial\b"
    rf"|\b{_RELATOR_RE}\s+especial\s+{_DESIGNADO_RE}\b",
    re.IGNORECASE,
)

# Sinais de inspeção (Etapa 1). São mais amplos que RE_SAIDA_* de propósito:
# mostram formulações candidatas antes de decidir se fecham ciclo.
INDICIOS = {
    "5a": re.compile(
        r"\b(arquiv|arquive-se|arquivar-se|retirad|retirada|retirado|"
        r"removid[oa]s?\s+d[ao]\s+pauta)\w*\b.*",
        re.IGNORECASE,
    ),
    "5b": re.compile(
        r"\b(prazo|constitucional|vencimento|vencido|vencida|esgotad|"
        r"esgotamento|expira[cç][aã]o|decurso|ordem\s+do\s+dia|governador|"
        r"veto|urg[eê]ncia\s+constitucional)\w*\b.*",
        re.IGNORECASE,
    ),
    "6": re.compile(
        r"\b(relator\s+especial|relatora\s+especial|n[aã]o\s+apreciad|"
        r"sem\s+parecer|prazo\s+regimental|substitui[cç][aã]o.*comiss[aã]o|"
        r"esgot.*prazo|prazo.*esgot)\w*\b.*",
        re.IGNORECASE,
    ),
}


def normalizar(texto: str) -> str:
    return entradas.normalizar(texto)


def chave_busca(texto: str) -> str:
    return entradas.chave_busca(texto)


def mil(n: int) -> str:
    return entradas.mil(n)


def data_br(iso: str) -> str:
    return entradas.data_br(iso)


def limpar_texto(texto: str) -> str:
    return re.sub(r"\s+", " ", (texto or "").strip())


def evento_entrada(texto: str, alvos: set[str]) -> bool:
    """Mesma regra de entrada/reentrada usada em conferir_entradas."""
    return chave_busca(texto) in alvos


def parecer_aprovado(low: str, texto_original: str | None = None) -> bool:
    """Parecer/resultado já emitido pela comissão (ou outra saída reconhecida)."""
    original = texto_original if texto_original is not None else low
    if saidas.RE_CONCEDIDA_VISTA.search(low):
        return False
    if saidas.saida_de_parecer(original):
        return True
    if saidas.registro_rejeitado_voto(original):
        return True
    # Formas estritas de 'Parecer Aprovado' usadas pelo ALESP.
    return bool(
        re.search(
            r"\b(?:aprovad[oa]s?|rejeitad[oa]s?)\s+"
            r"(?:como\s+parecer|o\s+parecer|parecer)\b"
            r"|\bparecer\s+aprovad[oa]s?\b",
            low,
        )
    )


def classificar_evento_ciclo(
    texto: str, anteriores: list[dict] | None = None
) -> str | None:
    """
    Retorna 'parecer', '5a', '5b', '6' ou None.

    `anteriores` contém eventos já ocorridos no ciclo atual, incluindo o
    `Comunicado Vencimento do Prazo`, e permite reconhecer a inclusão
    automática na Ordem do Dia. A ordem preserva a regra da primeira saída:
    parecer emitido não é reclassificado como saída sem parecer. Qualquer
    'parecer' fecha ciclo; apenas 5a/5b/6 são emitidos nos quadros.
    """
    limpo = limpar_texto(texto)
    low = normalizar(limpo)
    if not low:
        return None
    if parecer_aprovado(low, limpo):
        return "parecer"
    if RE_SAIDA_5A.search(low):
        return "5a"
    if RE_RETIRADA_POR_AUTOR.search(low) and not RE_SOLICITACAO_RETIRADA.search(low):
        return "5a"
    if RE_RELATOR_ESPECIAL.search(low):
        return "6"
    return None


def evento_saida_ou_candidato(low: str) -> bool:
    return bool(classificar_evento_ciclo(low) or RE_INCLUSAO_ORDEM_DIA.search(low))


def reconstruir_ciclos(
    historico: dict[str, list[dict]],
    *,
    ano: str,
    alvos: set[str],
    comissao: str,
    nome_comissao: str,
) -> tuple[list[dict], list[dict], list[dict]]:
    """
    Reconstrói ciclos por proposição; devolve saídas, eventos em ciclo e
    eventos adicionais (internos) observados no ano para inspeção (Etapa 1).
    """
    saidas_ciclo: list[dict] = []
    eventos_em_ciclo_abertos: list[dict] = []
    eventos_internos_ano: list[dict] = []

    for id_documento, eventos in historico.items():
        ciclo_aberto: dict | None = None
        eventos_ciclo: list[dict] = []
        for ev in eventos:
            data = (ev.get("data") or "")[:10]
            texto = limpar_texto(ev.get("texto") or "")
            low = ev.get("low") or normalizar(texto)
            id_tramitacao = ev.get("id_tramitacao") or ""
            no_ano = data.startswith(f"{ano}-")

            if ciclo_aberto is None:
                if evento_entrada(texto, alvos):
                    ciclo_aberto = {
                        "id_documento": id_documento,
                        "data_entrada_comissao_iso": data,
                        "id_tramitacao_entrada": id_tramitacao,
                        "texto_entrada": texto,
                    }
                    eventos_ciclo = [ev]
                continue

            if no_ano:
                registro_interno = {
                    **ev,
                    "id_documento": id_documento,
                    "texto": texto,
                    "low": low,
                    "data_entrada_comissao_iso": ciclo_aberto[
                        "data_entrada_comissao_iso"
                    ],
                }
                eventos_em_ciclo_abertos.append(registro_interno)

            tipo_saida = classificar_evento_ciclo(texto, eventos_ciclo)
            if tipo_saida:
                if no_ano and tipo_saida in {"5a", "5b", "6"}:
                    saidas_ciclo.append(
                        {
                            "quadro": tipo_saida,
                            "id_documento": id_documento,
                            "data_entrada_comissao_iso": ciclo_aberto[
                                "data_entrada_comissao_iso"
                            ],
                            "data_saida_iso": data,
                            "id_tramitacao_saida": id_tramitacao,
                            "texto_tramitacao_saida": texto,
                            "texto_tramitacao_saida_low": low,
                            # Preenchidos pelo chamador.
                            "numero_ano": "",
                            "tipo": "",
                            "subtipo_pl": "",
                            "regime_nc_c": "NC",
                            "ementa": "",
                            "comissao": comissao,
                            "nome_comissao": nome_comissao,
                        }
                    )
                ciclo_aberto = None
                eventos_ciclo = []
                continue

            eventos_ciclo.append(ev)
            if no_ano:
                eventos_internos_ano.append(registro_interno)

    return saidas_ciclo, eventos_em_ciclo_abertos, eventos_internos_ano


def coletar_candidatos_quadro_5b(
    historico: dict[str, list[dict]],
    *,
    ano: str,
    alvos: set[str],
) -> list[dict]:
    """
    `Incluído na Ordem do Dia`, no ano, após a última entrada/reentrada,
    sem emissão de parecer ou outra saída após essa entrada. A presença de
    `Comunicado Vencimento do Prazo` não é exigida.
    """
    candidatos: list[dict] = []
    for id_documento, eventos in historico.items():
        for indice, ev in enumerate(eventos):
            data = (ev.get("data") or "")[:10]
            texto = limpar_texto(ev.get("texto") or "")
            low = ev.get("low") or normalizar(texto)
            if not data.startswith(f"{ano}-") or not RE_INCLUSAO_ORDEM_DIA.search(low):
                continue
            if classificar_evento_ciclo(texto):
                continue

            ultima_entrada_idx: int | None = None
            for anterior_idx in range(indice - 1, -1, -1):
                if evento_entrada(eventos[anterior_idx].get("texto") or "", alvos):
                    ultima_entrada_idx = anterior_idx
                    break
            if ultima_entrada_idx is None:
                continue

            eventos_desde_entrada = eventos[ultima_entrada_idx + 1 : indice]
            if any(
                RE_INCLUSAO_ORDEM_DIA.search(
                    anterior.get("low") or normalizar(anterior.get("texto") or "")
                )
                for anterior in eventos_desde_entrada
            ):
                continue
            if any(
                classificar_evento_ciclo(anterior.get("texto") or "")
                for anterior in eventos_desde_entrada
            ):
                continue

            ultima_entrada = eventos[ultima_entrada_idx]
            evento_veto = next(
                (
                    anterior
                    for anterior in eventos[:indice]
                    if RE_VETO_RECEBIDO.search(
                        anterior.get("low") or normalizar(anterior.get("texto") or "")
                    )
                ),
                None,
            )
            comunicado_vencimento = any(
                "comunicado vencimento do prazo"
                in (anterior.get("low") or normalizar(anterior.get("texto") or ""))
                for anterior in eventos_desde_entrada
            )
            candidatos.append(
                {
                    "quadro": "5b",
                    "id_documento": id_documento,
                    "data_entrada_comissao_iso": (ultima_entrada.get("data") or "")[
                        :10
                    ],
                    "id_tramitacao_entrada": ultima_entrada.get("id_tramitacao") or "",
                    "texto_entrada": limpar_texto(ultima_entrada.get("texto") or ""),
                    "data_saida_iso": data,
                    "id_tramitacao_saida": ev.get("id_tramitacao") or "",
                    "texto_tramitacao_saida": texto,
                    "texto_tramitacao_saida_low": low,
                    "numero_ano": "",
                    "tipo": "",
                    "subtipo_pl": "",
                    "regime_nc_c": "NC",
                    "ementa": "",
                    "comissao": "",
                    "nome_comissao": "",
                    "recebeu_veto": evento_veto is not None,
                    "evento_veto": limpar_texto((evento_veto or {}).get("texto") or ""),
                    "comunicado_vencimento": comunicado_vencimento,
                }
            )
    return candidatos


def autoria_governador_api(meta: dict) -> bool:
    """Autoria do Governador no campo `autores` da API do portal."""
    for autor in meta.get("autores") or []:
        if not isinstance(autor, dict):
            continue
        nome = normalizar(str(autor.get("nome") or "")).strip()
        nome = re.sub(r"[^\w\s]", " ", nome).strip()
        nome = re.sub(r"\s+", " ", nome)
        if nome in {"governador", "governador do estado", "sr governador"}:
            return True
        if re.search(r"\bgovernador\b", nome) and "vice governador" not in nome:
            return True
    return False


def converter_candidatos_quadro_5b(
    candidatos: list[dict],
    *,
    autoria_governador: set[str],
    metadados_api: dict[str, dict],
) -> list[dict]:
    """Mantém candidatos que são de autoria do Governador ou sofreram veto."""
    saidas: list[dict] = []
    for candidato in candidatos:
        id_documento = candidato["id_documento"]
        meta = metadados_api.get(id_documento, {})
        veto_api = bool(meta.get("houveVeto"))
        autoria_api = autoria_governador_api(meta)
        autoria_gov = id_documento in autoria_governador or autoria_api
        recebeu_veto = bool(candidato.get("recebeu_veto")) or veto_api
        if not (autoria_gov or recebeu_veto):
            continue
        item = dict(candidato)
        item["autoria_governador"] = autoria_gov
        item["recebeu_veto"] = recebeu_veto
        item["autoria_governador_api"] = autoria_api
        item["veto_api"] = veto_api
        autores = [
            (autor.get("nome") or "").strip()
            for autor in (meta.get("autores") or [])
            if isinstance(autor, dict) and (autor.get("nome") or "").strip()
        ]
        item["autores"] = "; ".join(autores)
        item["motivo_quadro_5b"] = " OR ".join(
            motivo
            for motivo, aplica in [
                ("Autoria do Governador", autoria_gov),
                ("Proposição com veto", recebeu_veto),
                ("Incluído na Ordem do Dia", True),
                ("Sem emissão de parecer após a última entrada", True),
            ]
            if aplica
        )
        saidas.append(item)
    return saidas


def buscar_metadados_api_processos(ids: set[str]) -> dict[str, dict]:
    """Consulta metadados de autoria/veto; sem internet, o XML ainda vale."""
    if not ids:
        return {}
    try:
        import requests
        from requests import RequestException
    except ImportError:  # pragma: no cover
        print("  ! requests ausente; não foi possível consultar autoria/veto na API")
        return {}

    sessao = requests.Session()
    sessao.headers.update({"User-Agent": entradas.UA_API})
    resultados: dict[str, dict] = {}
    print(f"  Consultando API do portal para {len(ids)} candidato(s) do Quadro 5b...")
    for id_documento in sorted(ids):
        try:
            resposta = sessao.get(
                entradas.API_PROCESSO.format(id=id_documento), timeout=15
            )
            if resposta.status_code != 200:
                print(f"    ! {id_documento}: HTTP {resposta.status_code}")
                continue
            dados = resposta.json()
            if isinstance(dados, dict):
                resultados[id_documento] = dados
        except (RequestException, ValueError, OSError) as exc:
            print(f"    ! {id_documento}: {type(exc).__name__}")
    return resultados


def coletar_ids_relevantes(
    caminho: Path,
    *,
    ano: str,
    alvos: set[str],
) -> tuple[set[str], list[dict]]:
    """Primeira varredura streaming do ano.

    Devolve os ids com evento relevante no ano e as anexações do ano em
    proposituras que já tiveram entrada na comissão até o fim do ano. As
    anexações servem só para conferência no detalhamento; não entram nas
    contagens dos Quadros 5a, 5b e 6.
    """
    fim_ano = f"{ano}-12-31"
    ids: set[str] = set()
    ids_com_entrada: set[str] = set()
    anexacoes_brutas: list[dict] = []
    with open(caminho, "rb") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "tramitacao":
                continue
            try:
                data = (elem.findtext("data") or "").strip()[:10]
                id_documento = (elem.findtext("idProcesso") or "").strip()
                if not id_documento or not data:
                    continue
                texto = limpar_texto(elem.findtext("descricao") or "")
                low = normalizar(texto)
                if evento_entrada(texto, alvos) and data <= fim_ano:
                    ids_com_entrada.add(id_documento)
                if not data.startswith(f"{ano}-"):
                    continue
                if evento_entrada(texto, alvos) or evento_saida_ou_candidato(low):
                    ids.add(id_documento)
                if RE_ANEXACAO.search(low):
                    anexacoes_brutas.append(
                        {
                            "id_documento": id_documento,
                            "data_anexacao": data,
                            "id_tramitacao": (
                                elem.findtext("idTramitacao") or ""
                            ).strip(),
                            "texto_anexacao": texto,
                        }
                    )
            finally:
                elem.clear()
    anexacoes = [
        anexacao
        for anexacao in anexacoes_brutas
        if anexacao["id_documento"] in ids_com_entrada
    ]
    ids.update(anexacao["id_documento"] for anexacao in anexacoes)
    return ids, anexacoes


def coletar_anexacoes(
    historico: dict[str, list[dict]],
    *,
    ano: str,
    anexacoes_brutas: list[dict],
) -> list[dict]:
    """Anexações do ano com a primeira saída reconhecida depois de cada uma."""
    registros: list[dict] = []
    for bruta in anexacoes_brutas:
        id_documento = bruta["id_documento"]
        eventos = historico.get(id_documento, [])
        data_anexacao = bruta["data_anexacao"]
        indice = next(
            (
                i
                for i, ev in enumerate(eventos)
                if (ev.get("data") or "")[:10] == data_anexacao
                and (ev.get("id_tramitacao") or "") == bruta["id_tramitacao"]
                and limpar_texto(ev.get("texto") or "")
                == bruta["texto_anexacao"]
            ),
            None,
        )
        saida_apos: dict = {}
        proximos: list[dict] = []
        if indice is not None:
            for posterior in eventos[indice + 1 :]:
                data = (posterior.get("data") or "")[:10]
                texto = limpar_texto(posterior.get("texto") or "")
                if data < data_anexacao:
                    continue
                if len(proximos) < 5:
                    proximos.append({"data": data, "texto": texto})
                if saida_apos:
                    continue
                if classificar_evento_ciclo(texto):
                    saida_apos = {"data": data, "texto": texto}
                elif RE_INCLUSAO_ORDEM_DIA.search(
                    posterior.get("low") or normalizar(texto)
                ):
                    saida_apos = {
                        "data": data,
                        "texto": texto,
                        "candidato_5b": True,
                    }
        registros.append(
            {
                **bruta,
                "saida_apos": saida_apos,
                "proximos_eventos": proximos,
                "numero_ano": "",
                "tipo": "",
                "ementa": "",
            }
        )
    return registros


def coletar_historico_streaming(caminho: Path, ids: set[str]) -> dict[str, list[dict]]:
    """
    Histórico completo das proposições relevantes, em streaming.

    Usa a mesma ordenação cronológica de conferir_entradas: data + idTramitacao.
    Eventos são copiados antes de elem.clear(); nada retém a árvore XML inteira.
    """
    eventos: dict[str, list[dict]] = collections.defaultdict(list)
    if not ids:
        return {}
    with open(caminho, "rb") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "tramitacao":
                continue
            try:
                id_documento = (elem.findtext("idProcesso") or "").strip()
                if id_documento not in ids:
                    continue
                texto = limpar_texto(elem.findtext("descricao") or "")
                eventos[id_documento].append(
                    {
                        "data": (elem.findtext("data") or "").strip()[:10],
                        "id_tramitacao": (elem.findtext("idTramitacao") or "").strip(),
                        "nr_ordem": (elem.findtext("nrOrdem") or "").strip(),
                        "texto": texto,
                        "low": normalizar(texto),
                    }
                )
            finally:
                elem.clear()
    for lista in eventos.values():
        lista.sort(key=lambda ev: (ev["data"], ev["id_tramitacao"]))
    return dict(eventos)


def resolver_proposicao(
    id_documento: str,
    proposituras: dict[str, tuple[str, str, str]],
    ementas: dict[str, str],
    *,
    data_saida: str,
    id_tramitacao: str,
) -> tuple[str, str, str] | None:
    """tipo, numero/ano, ementa; resolve Processos pela API já usada."""
    if id_documento in proposituras:
        tipo, numero, ano = proposituras[id_documento]
        numero_ano = f"{numero}/{ano}"
        ementa = ementas.get(id_documento, "")
    else:
        registro = {
            "id_documento": id_documento,
            "data_iso": data_saida,
            "id_tramitacao": id_tramitacao,
            "texto_tramitacao": "",
            "tipo_processo": "",
            "tipo": "",
            "numero_ano": "",
            "candidato_processo": True,
        }
        resolvidas, _ignoradas = entradas.resolver_processos(
            [registro], proposituras, ementas
        )
        if not resolvidas:
            return None
        tipo, numero, ano = proposituras.get(id_documento, ("", "", ""))
        numero_ano = f"{numero}/{ano}" if numero or ano else ""
        ementa = ementas.get(id_documento, "")
    if tipo not in ORDEM_TIPOS:
        return None
    return tipo, numero_ano, ementa


def categorias_por_proposicao(
    ids_proposicoes: set[str],
    ementas: dict[str, str],
) -> dict[str, str]:
    """idDocumento -> categoria PL mutuamente exclusiva (regra de Entradas)."""
    if not ids_proposicoes:
        return {}
    ids_palavras: dict[str, set[str]] = {k: set() for k in entradas.NOMES_PALAVRAS}
    if PALAVRAS_CHAVE_XML.exists():
        palavras = entradas.carregar_palavras_chave(PALAVRAS_CHAVE_XML)
        ids_palavras = {
            chave: {
                pid for pid, palavra in palavras.items() if palavra == normalizar(nome)
            }
            for chave, nome in entradas.NOMES_PALAVRAS.items()
        }
    else:
        print(
            f"  ! indexadores nao encontrados: {PALAVRAS_CHAVE_XML}; usando {CATEGORIA_OUTROS}"
        )

    palavras_por_processo: dict[str, set[str]] = {}
    if PALAVRAS_CHAVE_PROCESSO_XML.exists():
        palavras_por_processo = entradas.carregar_palavras_por_processo(
            PALAVRAS_CHAVE_PROCESSO_XML, ids_proposicoes
        )
    elif ids_proposicoes:
        print(
            "  ! indexadores por processo nao encontrados: "
            f"{PALAVRAS_CHAVE_PROCESSO_XML}; usando {CATEGORIA_OUTROS}"
        )

    linhas_base = [
        {"id_documento": idp, "tipo": "PL"} for idp in sorted(ids_proposicoes)
    ]
    mapa, _conjuntos, _explicacoes = entradas.mapear_categorias_pl(
        linhas_base, ementas, palavras_por_processo, ids_palavras
    )
    return {idp: categoria for categoria, ids in mapa.items() for idp in ids}


def imprimir_descoberta(
    eventos: list[dict],
    eventos_em_ciclo: list[dict],
    saidas_ciclo: list[dict] | None = None,
) -> None:
    """Etapa 1: padrões reais no XML, com contagens antes de fechar saída."""
    print("\n=== ETAPA 1 — DESCOBERTA DE PADRÕES NO XML ===")
    print(
        "Eventos listados são de proposições com ciclo aberto na comissão, "
        "no ano selecionado; contagens são sobre descrições distintas exatas."
    )
    origem = eventos_em_ciclo or eventos
    saidas_ciclo = saidas_ciclo or []
    for quadro, titulo in [
        ("5a", "1) Arquivamento ou Retirada (Quadro 5a)"),
        ("5b", "2) Prazo Constitucional (Quadro 5b)"),
        ("6", "3) Relator Especial (Quadro 6)"),
    ]:
        if quadro == "5a":
            regex = INDICIOS["5a"]
        elif quadro == "5b":
            regex = INDICIOS["5b"]
        else:
            regex = INDICIOS["6"]
        print(f"\n--- {titulo} ---")
        confirmadas = collections.Counter(
            limpar_texto(l.get("texto_tramitacao_saida") or "")
            for l in saidas_ciclo
            if l.get("quadro") == quadro
        )
        if confirmadas:
            print("Saídas confirmadas pela classificação final:")
            for descricao, total in confirmadas.most_common(20):
                print(f"{total:4d} ✓ {descricao[:1000]}")
        print(
            "Descrições candidatas no XML (inclui pedidos/requerimentos não contados):"
        )
        contagem = collections.Counter(
            limpar_texto(ev.get("texto") or "")
            for ev in origem
            if regex.search(normalizar(ev.get("texto") or ""))
        )
        if not contagem:
            print("(nenhuma descrição candidata encontrada)")
            continue
        for descricao, total in contagem.most_common(40):
            marca = "✓" if classificar_evento_ciclo(descricao) == quadro else "·"
            print(f"{total:4d} {marca} {descricao[:1000]}")


def contagem_vazia() -> collections.Counter:
    return collections.Counter({"NC": 0, "C": 0})


def renderizar_tabela(titulo: str, linhas: list[dict], quadro: str) -> None:
    print(f"\n=== {titulo} ===")
    por_chave: dict[tuple[str, str], collections.Counter] = collections.defaultdict(
        contagem_vazia
    )
    extras_pl: set[str] = set()
    for linha in linhas:
        if linha.get("quadro") != quadro:
            continue
        tipo = linha.get("tipo") or "(sem tipo)"
        regime = linha.get("regime_nc_c") if linha.get("regime_nc_c") == "C" else "NC"
        por_chave[(tipo, "")][regime] += 1
        if tipo == "PL":
            subtipo = linha.get("subtipo_pl") or CATEGORIA_OUTROS
            por_chave[(tipo, subtipo)][regime] += 1
            if subtipo not in CATEGORIAS_PL:
                extras_pl.add(subtipo)

    largura = 58
    cabecalho = f"{'Propositura':<{largura}}{'NC':>8}{'C':>8}{'Total':>8}"
    print(cabecalho)
    print("-" * len(cabecalho))

    def valores(chave: tuple[str, str]) -> tuple[int, int, int]:
        cont = por_chave.get(chave, contagem_vazia())
        nc = int(cont.get("NC", 0))
        c = int(cont.get("C", 0))
        return nc, c, nc + c

    def imprimir(chave: tuple[str, str], rotulo: str, recuo: str = "") -> None:
        nc, c, total = valores(chave)
        nome = recuo + rotulo
        print(f"{nome:<{largura}}{mil(nc):>8}{mil(c):>8}{mil(total):>8}")

    for tipo in ORDEM_TIPOS:
        imprimir((tipo, ""), tipo)
        if tipo == "PL":
            for categoria in CATEGORIAS_PL + sorted(extras_pl):
                imprimir((tipo, categoria), categoria, "  ")
            # Redação Final pertence aos demais relatórios; não há saída
            # Redação Final nos quadros 5a/5b/6. A linha explicita o zero.
            imprimir(("Redação Final", ""), "Redação Final")

    print("-" * len(cabecalho))
    total_nc = sum(
        1
        for linha in linhas
        if linha.get("quadro") == quadro and linha.get("regime_nc_c") != "C"
    )
    total_c = sum(
        1
        for linha in linhas
        if linha.get("quadro") == quadro and linha.get("regime_nc_c") == "C"
    )
    total = total_nc + total_c
    print(f"{'TOTAL':<{largura}}{mil(total_nc):>8}{mil(total_c):>8}{mil(total):>8}")


def construir_tabela_quadro(linhas: list[dict], quadro: str) -> list[dict]:
    """Linhas `Propositura | NC | C | Total`, com PL subdividido."""
    por_chave: dict[tuple[str, str], collections.Counter] = collections.defaultdict(
        contagem_vazia
    )
    for linha in linhas:
        if linha.get("quadro") != quadro:
            continue
        tipo = linha.get("tipo") or "(sem tipo)"
        regime = "C" if linha.get("regime_nc_c") == "C" else "NC"
        por_chave[(tipo, "")][regime] += 1
        if tipo == "PL":
            subtipo = linha.get("subtipo_pl") or CATEGORIA_OUTROS
            por_chave[(tipo, subtipo)][regime] += 1

    extras = sorted(
        subtipo
        for tipo, subtipo in por_chave
        if tipo == "PL" and subtipo and subtipo not in CATEGORIAS_PL
    )

    def valores(chave: tuple[str, str]) -> tuple[int, int, int]:
        cont = por_chave.get(chave, contagem_vazia())
        nc = int(cont.get("NC", 0))
        c = int(cont.get("C", 0))
        return nc, c, nc + c

    def linha_tabela(
        propositura: str,
        chave: tuple[str, str],
        *,
        sub: bool = False,
        tipo: str = "",
        subtipo_pl: str = "",
    ) -> dict:
        nc, c, total = valores(chave)
        return {
            "propositura": propositura,
            "nc": nc,
            "c": c,
            "total": total,
            "sub": sub,
            "tipo": tipo,
            "subtipo_pl": subtipo_pl,
        }

    saida: list[dict] = []
    for tipo in ORDEM_TIPOS:
        saida.append(linha_tabela(tipo, (tipo, ""), tipo=tipo))
        if tipo == "PL":
            for categoria in CATEGORIAS_PL + extras:
                curto = categoria.replace("PL - ", "")
                saida.append(
                    linha_tabela(
                        curto,
                        (tipo, categoria),
                        sub=True,
                        tipo=tipo,
                        subtipo_pl=categoria,
                    )
                )
            saida.append(
                linha_tabela(
                    "Redação Final", ("Redação Final", ""), tipo="Redação Final"
                )
            )

    total_nc = sum(
        1
        for l in linhas
        if l.get("quadro") == quadro and l.get("regime_nc_c") != "C"
    )
    total_c = sum(
        1
        for l in linhas
        if l.get("quadro") == quadro and l.get("regime_nc_c") == "C"
    )
    saida.append(
        {
            "propositura": "TOTAL",
            "nc": total_nc,
            "c": total_c,
            "total": total_nc + total_c,
            "sub": False,
            "tipo": "Total",
            "subtipo_pl": "",
        }
    )
    return saida


def contagem_quadro(linhas: list[dict], quadro: str, regime: str | None = None) -> int:
    return sum(
        1
        for l in linhas
        if l.get("quadro") == quadro
        and (regime is None or ("C" if l.get("regime_nc_c") == "C" else "NC") == regime)
    )


def atualizar_indice_saidas_sem_parecer(
    *,
    sigla: str,
    nome: str,
    ano: str,
    linhas: list[dict],
    comissoes_cadastradas: dict[str, str] | None = None,
    csv_auditoria: Path,
    html_relatorio: Path,
) -> Path:
    """Mantém `saidas_sem_parecer_comissoes.json`, um registro por comissão/ano."""
    indice: dict = {}
    if INDICE_RELATORIOS.exists():
        try:
            indice = json.loads(INDICE_RELATORIOS.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            indice = {}
    if not isinstance(indice, dict):
        indice = {}

    total_5a = contagem_quadro(linhas, "5a")
    total_5a_nc = contagem_quadro(linhas, "5a", "NC")
    total_5a_c = contagem_quadro(linhas, "5a", "C")
    total_5b = contagem_quadro(linhas, "5b")
    total_5b_nc = contagem_quadro(linhas, "5b", "NC")
    total_5b_c = contagem_quadro(linhas, "5b", "C")
    total_5 = total_5a + total_5b
    total_5_nc = total_5a_nc + total_5b_nc
    total_5_c = total_5a_c + total_5b_c
    total_6 = contagem_quadro(linhas, "6")
    total_6_nc = contagem_quadro(linhas, "6", "NC")
    total_6_c = contagem_quadro(linhas, "6", "C")
    total = total_5 + total_6
    total_nc = total_5_nc + total_6_nc
    total_c = total_5_c + total_6_c

    tabela_por_quadro = {
        quadro: construir_tabela_quadro(linhas, quadro) for quadro, _titulo in QUADROS
    }
    tabela = [
        {"quadro": quadro, **row}
        for quadro, _titulo in QUADROS
        for row in tabela_por_quadro[quadro]
    ]
    totais = {
        "total_5a": total_5a,
        "total_5a_nc": total_5a_nc,
        "total_5a_c": total_5a_c,
        "total_5b": total_5b,
        "total_5b_nc": total_5b_nc,
        "total_5b_c": total_5b_c,
        "total_5": total_5,
        "total_5_nc": total_5_nc,
        "total_5_c": total_5_c,
        "total_6": total_6,
        "total_6_nc": total_6_nc,
        "total_6_c": total_6_c,
        "total": total,
        "total_saidas": total,
        "total_nc": total_nc,
        "total_c": total_c,
        "total_conclusivas": total_c,
        "total_nao_conclusivas": total_nc,
        "proposicoes_com_saida": len(
            {l.get("id_documento", "") for l in linhas if l.get("id_documento")}
        ),
    }

    fonte = entradas.metadados_fonte()
    dados_obtidos = (fonte["arquivos"].get("tramitacao.xml") or {}).get(
        "obtido_em", ""
    )
    arquivos = {
        "relatorio_html": html_relatorio.name if html_relatorio.exists() else "",
        "csv_auditoria": (
            f"auditoria/{csv_auditoria.name}" if csv_auditoria.exists() else ""
        ),
    }
    relatorio = {
        "sigla": sigla,
        "nome": nome,
        "ano": int(ano),
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "dados_obtidos_em": dados_obtidos,
        "totais": totais,
        "tabela": tabela,
        "tabela_por_quadro": tabela_por_quadro,
        "arquivos": arquivos,
    }
    relatorios = [
        r
        for r in indice.get("relatorios", [])
        if isinstance(r, dict)
        and not (r.get("sigla") == sigla and str(r.get("ano")) == str(ano))
    ]
    relatorios.append(relatorio)
    relatorios.sort(key=lambda r: (str(r.get("sigla", "")), int(r.get("ano", 0))))

    comissoes_map: dict[str, str] = dict(entradas.COMISSOES_CONHECIDAS)
    for chave, valor in (comissoes_cadastradas or {}).items():
        comissoes_map[chave.upper()] = valor or comissoes_map.get(chave.upper(), "")
    for r in indice.get("relatorios", []):
        if isinstance(r, dict) and r.get("sigla"):
            comissoes_map.setdefault(str(r.get("sigla")), str(r.get("nome") or ""))
    comissoes_map[sigla] = nome or comissoes_map.get(sigla, "")

    novo = {
        "versao": 1,
        "atualizado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "fonte": fonte,
        "comissoes": [
            {"sigla": s, "nome": n} for s, n in sorted(comissoes_map.items()) if n
        ],
        "relatorios": relatorios,
    }
    INDICE_RELATORIOS.parent.mkdir(parents=True, exist_ok=True)
    temporario = INDICE_RELATORIOS.with_suffix(".tmp")
    temporario.write_text(
        json.dumps(novo, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    temporario.replace(INDICE_RELATORIOS)
    return INDICE_RELATORIOS


def _slug(texto: str) -> str:
    return entradas._slug_ancora(texto)


def _truncar(texto: str, limite: int) -> str:
    return entradas._truncar(texto, limite)


def motivo_saida(linha: dict) -> str:
    quadro = linha.get("quadro", "")
    if quadro == "5a":
        base = "Retirada/arquivamento sem emissão de parecer neste ciclo."
    elif quadro == "5b":
        base = linha.get("motivo_quadro_5b") or (
            "Governador OR veto; Incluído na Ordem do Dia; "
            "sem emissão de parecer após a última entrada."
        )
    elif quadro == "6":
        base = (
            "Relator Especial; sem emissão de parecer após a última entrada; "
            "expressão registrada no texto da tramitação."
        )
    else:
        base = "Saída sem parecer."
    conclusividade = linha.get("motivo_conclusivo") or "Sem motivo registrado"
    return f"{base} Conclusividade: {conclusividade}"


def _tabela_sem_parecer(itens: list[dict]) -> str:
    if not itens:
        return '<p class="vazio">Nenhuma saída neste grupo.</p>'
    partes = [
        (
            "<table><thead><tr><th>Data</th><th>Proposição</th>"
            "<th>Saída registrada</th><th>Por que está neste número</th>"
            "</tr></thead><tbody>"
        )
    ]
    for l in itens:
        id_documento = l.get("id_documento", "")
        regime = "C" if l.get("regime_nc_c") == "C" else "NC"
        selo = f'<span class="selo {"c" if regime == "C" else "nc"}">{regime}</span>'
        titulo_proposicao = f"{l.get('tipo', '')} {l.get('numero_ano', '')}".strip()
        proposicao = (
            f"{selo}<br><strong>"
            + entradas.link_proposicao_alesp(id_documento, titulo_proposicao)
            + "</strong><br>"
            + f'<span class="id">id {entradas.link_proposicao_alesp(id_documento, id_documento)}</span><br>'
            + f'<span class="id">idTramitacao {escape(l.get("id_tramitacao_saida", ""))}</span><br>'
            + f'<span class="id">Entrada {escape(data_br(l.get("data_entrada_comissao_iso", "")))}</span>'
        )
        if l.get("tipo") == "PL" and l.get("subtipo_pl"):
            proposicao += (
                '<br><span class="id">Subtipo PL: '
                + escape(l.get("subtipo_pl", ""))
                + "</span>"
            )
        extras = []
        if l.get("ementa"):
            extras.append(
                '<span class="ementa">'
                + escape(_truncar(l.get("ementa", ""), 320))
                + "</span>"
            )
        if l.get("evento_veto"):
            extras.append(
                '<span class="meta">Evento de veto: '
                + escape(_truncar(l.get("evento_veto", ""), 240))
                + "</span>"
            )
        if l.get("autores"):
            extras.append(
                '<span class="meta">Autoria: '
                + escape(_truncar(l.get("autores", ""), 240))
                + "</span>"
            )
        if extras:
            proposicao += "<br>" + "<br>".join(extras)
        data_saida = data_br(l.get("data_saida_iso", ""))
        texto_saida = escape(l.get("texto_tramitacao_saida", ""))
        partes.append(
            "<tr>"
            f'<td class="data">{escape(data_saida)}</td>'
            f"<td>{proposicao}</td>"
            f'<td class="texto">{texto_saida}</td>'
            f'<td class="motivo">{escape(motivo_saida(l))}</td>'
            "</tr>"
        )
    partes.append("</tbody></table>")
    return "".join(partes)


def _grupo_html(
    titulo: str, itens: list[dict], ancora: str = "", aberto: bool | None = None
) -> str:
    if aberto is None:
        aberto = len(itens) <= 50
    atributos = f' id="{ancora}"' if ancora else ""
    if aberto and itens:
        atributos += " open"
    return (
        f"<details{atributos}><summary>{escape(titulo)} ({mil(len(itens))})"
        "</summary>" + _tabela_sem_parecer(itens) + "</details>"
    )


def _render_resumo_html(linhas: list[dict], quadro: str, ancora_quadro: str) -> str:
    por_chave: dict[tuple[str, str], collections.Counter] = collections.defaultdict(
        contagem_vazia
    )
    for linha in linhas:
        if linha.get("quadro") != quadro:
            continue
        tipo = linha.get("tipo") or "(sem tipo)"
        regime = "C" if linha.get("regime_nc_c") == "C" else "NC"
        por_chave[(tipo, "")][regime] += 1
        if tipo == "PL":
            subtipo = linha.get("subtipo_pl") or CATEGORIA_OUTROS
            por_chave[(tipo, subtipo)][regime] += 1

    def valores(chave: tuple[str, str]) -> tuple[int, int, int]:
        cont = por_chave.get(chave, contagem_vazia())
        nc = int(cont.get("NC", 0))
        c = int(cont.get("C", 0))
        return nc, c, nc + c

    def linha_html(
        chave: tuple[str, str], rotulo: str, ancora: str, recuo: bool = False
    ) -> str:
        nc, c, total = valores(chave)
        classe = ' class="sub"' if recuo else ""
        return (
            f'<tr{classe}><td><a href="#{ancora}">'
            + ("&nbsp;&nbsp;" if recuo else "")
            + escape(rotulo)
            + f"</a></td><td>{mil(nc)}</td><td>{mil(c)}</td>"
            + f"<td>{mil(total)}</td></tr>"
        )

    extras = sorted(
        subtipo
        for tipo, subtipo in por_chave
        if tipo == "PL" and subtipo and subtipo not in CATEGORIAS_PL
    )
    rows: list[str] = []
    for tipo in ORDEM_TIPOS:
        ancora_tipo = f"{ancora_quadro}-tipo-{_slug(tipo)}"
        rows.append(linha_html((tipo, ""), tipo, ancora_tipo))
        if tipo == "PL":
            for categoria in CATEGORIAS_PL + extras:
                curto = categoria.replace("PL - ", "")
                ancora_cat = f"{ancora_quadro}-cat-{_slug(curto)}"
                rows.append(linha_html((tipo, categoria), curto, ancora_cat, True))
            rows.append(
                linha_html(
                    ("Redação Final", ""),
                    "Redação Final",
                    f"{ancora_quadro}-tipo-redacao-final",
                )
            )

    total_nc = sum(
        1 for l in linhas if l.get("quadro") == quadro and l.get("regime_nc_c") != "C"
    )
    total_c = sum(
        1 for l in linhas if l.get("quadro") == quadro and l.get("regime_nc_c") == "C"
    )
    rows.append(
        '<tr class="total"><td><b>TOTAL</b></td>'
        f"<td><b>{mil(total_nc)}</b></td><td><b>{mil(total_c)}</b></td>"
        f"<td><b>{mil(total_nc + total_c)}</b></td></tr>"
    )
    return (
        "<table><thead><tr><th>Propositura</th><th>NC</th><th>C</th>"
        "<th>Total</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table>"
    )


def _render_quadro_html(titulo: str, linhas: list[dict], quadro: str) -> str:
    ancora_quadro = f"quadro-{quadro}"
    itens_quadro = [l for l in linhas if l.get("quadro") == quadro]
    resumo = _render_resumo_html(linhas, quadro, ancora_quadro)
    secoes: list[str] = [
        f'<section id="{ancora_quadro}"><h2>{escape(titulo)}</h2>',
        '<p class="contagem">'
        + f"{mil(sum(1 for l in itens_quadro if l.get('regime_nc_c') != 'C'))} NC / "
        + f"{mil(sum(1 for l in itens_quadro if l.get('regime_nc_c') == 'C'))} C; "
        + f"{mil(len(itens_quadro))} no total.</p>",
        resumo,
    ]

    def ordenar(itens: list[dict]) -> list[dict]:
        return sorted(
            itens,
            key=lambda x: (
                x.get("data_saida_iso", ""),
                x.get("numero_ano", ""),
                x.get("id_documento", ""),
                x.get("id_tramitacao_saida", ""),
            ),
        )

    for tipo in ORDEM_TIPOS + ["Redação Final"]:
        if tipo == "Redação Final":
            continue
        itens_tipo = [l for l in itens_quadro if l.get("tipo") == tipo]
        ancora_tipo = f"{ancora_quadro}-tipo-{_slug(tipo)}"
        blocos = [
            f'<section id="{ancora_tipo}"><h3>{escape(tipo)}</h3>',
            (
                f'<p class="contagem">{mil(len(itens_tipo))} saída(s); '
                f"{mil(sum(1 for l in itens_tipo if l.get('regime_nc_c') == 'C'))} C / "
                f"{mil(sum(1 for l in itens_tipo if l.get('regime_nc_c') != 'C'))} NC.</p>"
            ),
        ]
        if tipo == "PL":
            for categoria in CATEGORIAS_PL:
                curto = categoria.replace("PL - ", "")
                itens_cat = [
                    l
                    for l in itens_tipo
                    if (l.get("subtipo_pl") or CATEGORIA_OUTROS) == categoria
                ]
                ancora_cat = f"{ancora_quadro}-cat-{_slug(curto)}"
                if itens_cat:
                    blocos.append(_grupo_html(curto, ordenar(itens_cat), ancora_cat))
                else:
                    blocos.append(f'<div id="{ancora_cat}"></div>')
            blocos.append(f'<div id="{ancora_quadro}-tipo-redacao-final"></div>')
            extras = sorted(
                {
                    l.get("subtipo_pl") or CATEGORIA_OUTROS
                    for l in itens_tipo
                    if (l.get("subtipo_pl") or CATEGORIA_OUTROS) not in CATEGORIAS_PL
                }
            )
            for categoria in extras:
                curto = categoria.replace("PL - ", "")
                itens_cat = [
                    l
                    for l in itens_tipo
                    if (l.get("subtipo_pl") or CATEGORIA_OUTROS) == categoria
                ]
                blocos.append(
                    _grupo_html(
                        curto,
                        ordenar(itens_cat),
                        f"{ancora_quadro}-cat-{_slug(curto)}",
                    )
                )
        else:
            blocos.append(_grupo_html("Saídas", ordenar(itens_tipo)))
        blocos.append("</section>")
        secoes.append("".join(blocos))

    secoes.append("</section>")
    return "".join(secoes)


def _render_anexacoes_html(anexacoes: list[dict]) -> str:
    """Seção de conferência de anexações/juntadas; não altera as contagens."""
    partes = [
        '<section id="anexacoes"><h2>Anexações / juntadas (conferência)</h2>',
        (
            '<p class="aviso">Esta seção é apenas para conferência: a anexação '
            "<b>não</b> é contada como saída sem parecer nos Quadros 5a, 5b e 6. "
            "Confira se a anexação resultou (ou não) em saída da comissão.</p>"
        ),
    ]
    if not anexacoes:
        partes.append(
            "<p>Nenhuma anexação/juntada registrada no ano para proposituras "
            "desta comissão.</p></section>"
        )
        return "".join(partes)
    linhas = []
    for item in anexacoes:
        saida = item.get("saida_apos") or {}
        if saida:
            rotulo = escape(data_br(saida.get("data", "")))
            if saida.get("candidato_5b"):
                rotulo += " (Incluído na Ordem do Dia - conferir Quadro 5b)"
            detalhe = (
                f"<b>{rotulo}</b><br><small>"
                f"{escape(_truncar(saida.get('texto', ''), 240))}</small>"
            )
        else:
            detalhe = "<b>Nenhuma saída reconhecida após a anexação</b>"
        proximos = item.get("proximos_eventos") or []
        if proximos:
            detalhe += (
                "<br><small>Próximos eventos:<br>"
                + "<br>".join(
                    f"{escape(data_br(ev.get('data', '')))} - "
                    f"{escape(_truncar(ev.get('texto', ''), 160))}"
                    for ev in proximos
                )
                + "</small>"
            )
        linhas.append(
            "<tr>"
            f"<td>{escape(item.get('numero_ano') or item.get('id_documento') or '')}"
            f"<br><small>{escape(item.get('tipo', ''))}</small></td>"
            f"<td>{escape(data_br(item.get('data_anexacao', '')))}</td>"
            f"<td>{escape(_truncar(item.get('texto_anexacao', ''), 240))}</td>"
            f"<td>{detalhe}</td>"
            f"<td>{escape(_truncar(item.get('ementa', ''), 200))}</td>"
            "</tr>"
        )
    partes.append(
        "<table><thead><tr><th>Propositura</th><th>Data da anexação</th>"
        "<th>Texto da anexação</th><th>Saída posterior</th><th>Ementa</th>"
        "</tr></thead><tbody>" + "".join(linhas) + "</tbody></table></section>"
    )
    return "".join(partes)


def gerar_relatorio_html(
    caminho: Path,
    *,
    sigla: str,
    nome: str,
    ano: str,
    linhas: list[dict],
    anexacoes: list[dict] | None = None,
) -> None:
    """Relatório HTML navegável, no mesmo modelo dos relatórios anteriores."""
    total = len(linhas)
    total_5a = sum(1 for l in linhas if l.get("quadro") == "5a")
    total_5b = sum(1 for l in linhas if l.get("quadro") == "5b")
    total_6 = sum(1 for l in linhas if l.get("quadro") == "6")

    secoes = [_render_quadro_html(titulo, linhas, quadro) for quadro, titulo in QUADROS]
    notas = [
        '<section id="notas"><h2>Como ler este relatório</h2>',
        '<div class="nota"><ul>',
        (
            "<li><b>Propositura</b>: PL é subdividido por categoria; os demais "
            "tipos são PR, PLC, PEC, Processos, PDL e Moções. Redação Final não "
            "integra os quadros 5a/5b/6.</li>"
        ),
        (
            "<li><b>C/NC</b>: conclusividade inferida pelas mesmas regras de "
            "Entradas; todas as saídas são sem emissão de parecer pela comissão "
            "neste ciclo.</li>"
        ),
        (
            "<li><b>Quadro 5a</b>: retiradas/arquivamentos reconhecidos no XML; "
            "pedidos de retirada isolados e remoção apenas de pauta não contam.</li>"
        ),
        (
            "<li><b>Quadro 5b</b>: proposição de autoria do Governador <b>ou</b> "
            "com veto; <i>Incluído na Ordem do Dia</i>; nenhuma emissão de "
            "parecer ou outra saída após a última entrada/reentrada. "
            "<i>Comunicado Vencimento do Prazo</i> não é exigido.</li>"
        ),
        (
            "<li><b>Quadro 6</b>: nenhuma emissão de parecer após a última "
            "entrada/reentrada e uma das expressões de designação de Relator "
            "Especial informadas.</li>"
        ),
        (
            "<li><b>Parecer</b>: parecer aprovado, parecer favorável/contrário/"
            "outro, resultado conclusivo reconhecido ou rejeição de voto, conforme "
            "a mesma detecção de `conferir_saidas_comissao`.</li>"
        ),
        (
            "<li><b>Anexações</b>: a seção de conferência lista juntadas/"
            "anexações do ano (<i>Anexado ao projeto de lei</i>, <i>Junte-se ...</i>, "
            "etc.) e a primeira saída reconhecida depois de cada uma. "
            "<b>Não</b> altera os totais dos Quadros 5a/5b/6.</li>"
        ),
        (
            "<li><b>Fontes</b>: <code>tramitacao.xml</code>, "
            "<code>proposituras.xml</code>, <code>comissoes-permanentes.xml</code>, "
            "palavras-chave e API pública do portal para autoria/veto quando "
            "disponível.</li>"
        ),
        "</ul></div></section>",
    ]
    navegacao = [
        "<nav><h2>Sumário</h2><ul>",
    ]
    for quadro, titulo in QUADROS:
        navegacao.append(f'<li><a href="#quadro-{quadro}">{escape(titulo)}</a></li>')
    navegacao.extend(
        [
            '<li><a href="#anexacoes">Anexações / juntadas (conferência)</a></li>',
            '<li><a href="#notas">Como ler</a></li>',
            "</ul></nav>",
        ]
    )

    html_doc = "".join(
        [
            '<!doctype html>\n<html lang="pt-BR">\n<head>\n',
            '<meta charset="utf-8">\n',
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n',
            f"<title>Saídas sem parecer na {escape(sigla)} em {escape(ano)}</title>\n",
            entradas.ESTILO_RELATORIO,
            "\n</head>\n<body>\n<header>\n",
            f"<h1>Saídas sem parecer na {escape(sigla)} em {escape(ano)}</h1>\n",
            (
                f"<p><b>Comissão:</b> {escape(sigla)} — "
                f"{escape(nome or '(nome não encontrado)')}<br>\n"
            ),
            (
                f"<b>Total geral:</b> {mil(total)} "
                f"(Quadro 5a {mil(total_5a)} + Quadro 5b {mil(total_5b)} "
                f"+ Quadro 6 {mil(total_6)})</p>\n"
            ),
            (
                '<p class="aviso">Gerado por '
                "<code>scripts/extrair_saidas_sem_parecer.py</code>."
                "</p>\n</header>\n"
            ),
            "".join(navegacao),
            "\n<main>\n",
            '<section id="resumo"><h2>Resumo</h2>',
            (
                "<p><b>Total 5 = Total 5a + Total 5b</b>: "
                f"{mil(total_5a)} + {mil(total_5b)} = {mil(total_5a + total_5b)}. "
                f"<b>Total 6</b>: {mil(total_6)}.</p></section>\n"
            ),
            "\n".join(secoes),
            "\n",
            _render_anexacoes_html(anexacoes or []),
            "\n",
            "".join(notas),
            "\n</main>\n</body>\n</html>\n",
        ]
    )
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(html_doc, encoding="utf-8")


def linhas_auditoria(linhas: list[dict]) -> list[dict]:
    ordem_quadro = {"5a": 0, "5b": 1, "6": 2}
    ordem_tipo = {tipo: i for i, tipo in enumerate(ORDEM_TIPOS)}
    ordenadas = sorted(
        linhas,
        key=lambda l: (
            ordem_quadro.get(l.get("quadro", ""), 99),
            ordem_tipo.get(l.get("tipo", ""), 99),
            l.get("numero_ano", ""),
            l.get("data_saida_iso", ""),
            l.get("id_documento", ""),
            l.get("id_tramitacao_saida", ""),
        ),
    )
    saida: list[dict] = []
    for l in ordenadas:
        saida.append(
            {
                "quadro": l.get("quadro", ""),
                "numero_ano": l.get("numero_ano", ""),
                "tipo": l.get("tipo", ""),
                "subtipo_pl": l.get("subtipo_pl", "") if l.get("tipo") == "PL" else "",
                "regime_nc_c": "C" if l.get("regime_nc_c") == "C" else "NC",
                "data_entrada_comissao": (
                    data_br(l["data_entrada_comissao_iso"])
                    if l.get("data_entrada_comissao_iso")
                    else ""
                ),
                "data_saida": data_br(l["data_saida_iso"])
                if l.get("data_saida_iso")
                else "",
                "texto_tramitacao_saida": l.get("texto_tramitacao_saida", ""),
                "ementa": l.get("ementa", ""),
            }
        )
    return saida


def resolver_comissao(argumento: str, comissoes_dict: dict[str, str]) -> str:
    arg = argumento.strip()
    arg_upper = arg.upper()
    if arg_upper in entradas.COMISSOES_CONHECIDAS or arg_upper in comissoes_dict:
        return arg_upper
    for sigla, nome in {**entradas.COMISSOES_CONHECIDAS, **comissoes_dict}.items():
        if chave_busca(nome or "") == chave_busca(arg):
            return sigla.upper()
    return arg_upper


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Saídas sem parecer: Quadros 5a, 5b e 6 por propositura NC/C."
    )
    parser.add_argument(
        "--comissao",
        required=True,
        help="Sigla ou nome da comissão (qualquer comissão cadastrada).",
    )
    parser.add_argument(
        "--ano",
        required=True,
        type=int,
        help="Ano da saída na comissão; qualquer ano disponível.",
    )
    args = parser.parse_args()

    ano = str(args.ano)
    obrigatorios = [PROPOSITURAS_XML, TRAMITACOES_XML]
    for caminho in obrigatorios:
        if not caminho.exists():
            print(f"Arquivo nao encontrado: {caminho}")
            print("Rode: python scripts/baixar_dados_abertos.py")
            return 1

    comissoes_dict = (
        entradas.carregar_comissoes(COMISSOES_XML) if COMISSOES_XML.exists() else {}
    )
    sigla = resolver_comissao(args.comissao, comissoes_dict)
    nome = comissoes_dict.get(sigla) or entradas.COMISSOES_CONHECIDAS.get(sigla, "")
    if not nome:
        nome = entradas.descobrir_nome_comissao(sigla, comissoes_dict, TRAMITACOES_XML)
    if not nome:
        print(
            f"Aviso: nome completo da comissão {sigla} não encontrado. "
            "A regra por sigla continua ativa."
        )

    alvos = entradas.montar_alvos(sigla, nome)
    print(f"Comissão: {sigla} - {nome or '(nome não encontrado)'}")
    print(f"Ano: {ano}")
    print(f"Textos de entrada: {sorted(alvos)}")

    print("\nIndexando proposituras (streaming)...")
    proposituras, ementas, total_prop = entradas.indexar_proposituras(PROPOSITURAS_XML)
    print(f"  {mil(total_prop)} lidas; {mil(len(proposituras))} dos 7 grupos indexadas")

    print(f"\n[Etapa 1 + 2] Reconstruindo ciclos da {sigla} em {ano} (streaming)...")
    ids_relevantes, anexacoes_brutas = coletar_ids_relevantes(
        TRAMITACOES_XML, ano=ano, alvos=alvos
    )
    print(f"  {mil(len(ids_relevantes))} proposição(ões) com eventos relevantes no ano")
    historico = coletar_historico_streaming(TRAMITACOES_XML, ids_relevantes)
    print(f"  histórico completo carregado para {mil(len(historico))} proposição(ões)")
    anexacoes = coletar_anexacoes(
        historico, ano=ano, anexacoes_brutas=anexacoes_brutas
    )
    print(f"  {mil(len(anexacoes))} anexação(ões) no ano para conferência (não contam)")

    brutas, eventos_em_ciclo, eventos_internos = reconstruir_ciclos(
        historico,
        ano=ano,
        alvos=alvos,
        comissao=sigla,
        nome_comissao=nome,
    )

    # Quadro 5b — regra restrita, independente do Quadro 5a e do Quadro 6.
    candidatos_5b = coletar_candidatos_quadro_5b(historico, ano=ano, alvos=alvos)
    metadados_api_5b = buscar_metadados_api_processos(
        {c["id_documento"] for c in candidatos_5b}
    )
    saidas_5b = converter_candidatos_quadro_5b(
        candidatos_5b,
        autoria_governador=set(),  # autoria confirmada no campo `autores` da API
        metadados_api=metadados_api_5b,
    )
    print(
        f"  Quadro 5b: {mil(len(candidatos_5b))} candidato(s) com Incluído; "
        f"{mil(len(saidas_5b))} com Governador OU veto"
    )
    brutas.extend(saidas_5b)

    # Etapa 1: mostrar padrões antes de consolidar/restringir a regex final.
    imprimir_descoberta(eventos_internos, eventos_em_ciclo, brutas)

    # Metadados dos tipos, processos e ementas; filtra os sete grupos.
    saidas_sem_parecer: list[dict] = []
    for item in brutas:
        id_documento = item["id_documento"]
        meta = resolver_proposicao(
            id_documento,
            proposituras,
            ementas,
            data_saida=item["data_saida_iso"],
            id_tramitacao=item.get("id_tramitacao_saida", ""),
        )
        if meta is None:
            continue
        tipo, numero_ano, ementa = meta
        item["tipo"] = tipo
        item["numero_ano"] = numero_ano
        item["ementa"] = ementa or ementas.get(id_documento, "")
        item["subtipo_pl"] = ""
        saidas_sem_parecer.append(item)

    ids_saida = {l["id_documento"] for l in saidas_sem_parecer}
    historico_saidas = {idp: historico.get(idp, []) for idp in ids_saida}

    tipos_por_id = {idp: tipo for idp, (tipo, _nro, _ano) in proposituras.items()}
    ids_pl = {l["id_documento"] for l in saidas_sem_parecer if l["tipo"] == "PL"}
    print(f"  {mil(len(saidas_sem_parecer))} saída(s) em proposituras dos 7 grupos")
    print(f"  Carregando subtipo PL para {mil(len(ids_pl))} PL(s)...")

    categorias_por_id = categorias_por_proposicao(ids_pl, ementas)
    for linha in saidas_sem_parecer:
        if linha["tipo"] == "PL":
            linha["subtipo_pl"] = categorias_por_id.get(
                linha["id_documento"], CATEGORIA_OUTROS
            )

    print(f"Classificando NC/C na {sigla} (regra de Entradas)...")
    conclusivo_por_id = entradas.classificar_conclusivo_proposicoes(
        historico_saidas,
        comissoes_dict,
        tipos_por_id,
        categorias_por_id,
        ementas,
        sigla,
        nome,
    )
    for linha in saidas_sem_parecer:
        info = conclusivo_por_id.get(linha["id_documento"], {})
        regime = info.get("conclusivo", "NC")
        linha["regime_nc_c"] = "C" if regime == "C" else "NC"
        linha["motivo_conclusivo"] = info.get(
            "motivo", "Despacho inicial de distribuição não encontrado"
        )

    anexacoes_resolvidas: list[dict] = []
    for anexacao in anexacoes:
        meta = resolver_proposicao(
            anexacao["id_documento"],
            proposituras,
            ementas,
            data_saida=anexacao["data_anexacao"],
            id_tramitacao=anexacao["id_tramitacao"],
        )
        if meta is None:
            continue
        tipo, numero_ano, ementa = meta
        anexacao["tipo"] = tipo
        anexacao["numero_ano"] = numero_ano
        anexacao["ementa"] = ementa or ementas.get(anexacao["id_documento"], "")
        anexacoes_resolvidas.append(anexacao)

    print("\n=== ETAPA 2 — QUADROS DE SAÍDA SEM PARECER ===")
    for quadro, titulo in QUADROS:
        renderizar_tabela(titulo, saidas_sem_parecer, quadro)

    total_5a = sum(1 for l in saidas_sem_parecer if l["quadro"] == "5a")
    total_5b = sum(1 for l in saidas_sem_parecer if l["quadro"] == "5b")
    total_6 = sum(1 for l in saidas_sem_parecer if l["quadro"] == "6")
    total_5 = total_5a + total_5b
    total_5a_c = sum(
        1 for l in saidas_sem_parecer if l["quadro"] == "5a" and l["regime_nc_c"] == "C"
    )
    total_5a_nc = total_5a - total_5a_c
    total_5b_c = sum(
        1 for l in saidas_sem_parecer if l["quadro"] == "5b" and l["regime_nc_c"] == "C"
    )
    total_5b_nc = total_5b - total_5b_c
    total_5_c = total_5a_c + total_5b_c
    total_5_nc = total_5a_nc + total_5b_nc

    print(f"\nTotal 5a = {mil(total_5a)} (NC {mil(total_5a_nc)} + C {mil(total_5a_c)})")
    print(f"Total 5b = {mil(total_5b)} (NC {mil(total_5b_nc)} + C {mil(total_5b_c)})")
    print(
        f"Total 5  = Total 5a + Total 5b = {mil(total_5a)} + {mil(total_5b)} = {mil(total_5)}"
    )
    print(f"Total 5 NC/C = {mil(total_5_nc)} + {mil(total_5_c)} = {mil(total_5)}")
    print(f"Total 6  = {mil(total_6)}")

    AUDITORIA_DIR.mkdir(parents=True, exist_ok=True)
    csv_auditoria = AUDITORIA_DIR / f"saidas_sem_parecer_{sigla}_{ano}.csv"
    linhas_csv = linhas_auditoria(saidas_sem_parecer)
    entradas.gravar_csv(csv_auditoria, CAMPOS_AUDITORIA, linhas_csv)
    print(f"\nCSV de auditoria ({mil(len(linhas_csv))} linha(s)): {csv_auditoria}")

    slug = f"{sigla.lower()}_{ano}"
    html_relatorio = DADOS_DIR / f"{slug}_saidas_sem_parecer_relatorio.html"
    gerar_relatorio_html(
        html_relatorio,
        sigla=sigla,
        nome=nome,
        ano=ano,
        linhas=saidas_sem_parecer,
        anexacoes=anexacoes_resolvidas,
    )
    print(f"Relatório HTML de detalhamento: {html_relatorio}")

    indice = atualizar_indice_saidas_sem_parecer(
        sigla=sigla,
        nome=nome,
        ano=ano,
        linhas=saidas_sem_parecer,
        comissoes_cadastradas=comissoes_dict,
        csv_auditoria=csv_auditoria,
        html_relatorio=html_relatorio,
    )
    print(f"Índice da intranet: {indice}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
