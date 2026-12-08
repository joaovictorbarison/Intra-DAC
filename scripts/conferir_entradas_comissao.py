#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Entradas/reentradas de uma comissão em um ano, com classificação C/NC.

Uso:
    python scripts/conferir_entradas_comissao.py --comissao CAD --ano 2026
    python scripts/conferir_entradas_comissao.py --comissao CCJR --ano 2026
    python scripts/conferir_entradas_comissao.py --comissao CAD --ano 2026 \
        --nome "Comissão de Assuntos Desportivos"
    python scripts/conferir_entradas_comissao.py --comissao CCJR --ano 2025 \
        --relatorio

Com --relatorio, alem dos CSVs, gera um HTML navegavel em que cada numero
da tabela e aberto: lista as proposicoes que o compoem, o texto da entrada
e o motivo da classificacao (aprovacao anterior no caso de Redacao Final,
regra de especie/despacho no caso de C/NC, criterio do indexador/ementa no
caso das categorias de PL).

A comissão é buscada tanto pela SIGLA quanto pelo NOME COMPLETO. O nome é
obtido, nesta ordem: (1) argumento --nome; (2) comissoes-permanentes.xml;
(3) extraído do próprio despacho de distribuição ("SIGLA - Nome").

Textos de entrada considerados (comparação sobre o texto normalizado,
sem acentos, minúsculo e sem ponto final):
  1. "Entrada na <SIGLA>"
  2. "Entrada na <nome completo>"
  3. "Reentrada na <nome completo>"
  4. "Reentrada na <SIGLA>"

Cada ocorrência conta. Somente na CCJR (a única comissão que realiza
Redação Final), uma entrada/reentrada é classificada como "Redação Final"
quando, na mesma propositura, a última aprovação anterior a ela foi uma
aprovação do projeto com emenda, subemenda, emenda de plenário ou
substitutivo, e não houve veto entre a aprovação e a entrada. Nas demais
comissões a ocorrência permanece "Entrada". Redações Finais não entram na
contagem do tipo (PL, PLC, PR...).

Detalha os PLs em cinco categorias mutuamente exclusivas (prioridade:
Denominação > Utilidade Pública > Datas Comemorativas > Turismo > Outros):
  - Denominação: indexador "DENOMINAÇÃO" ou ementa iniciada por "Denomina"
  - Utilidade Pública: indexador "UTILIDADE PÚBLICA" ou ementa
  - Datas Comemorativas: indexadores "CALENDÁRIO OFICIAL" e "CALENDÁRIO ESCOLAR"
  - Turismo: indexadores MIT/ESTÂNCIA TURÍSTICA ou ementa
  - Outros: complemento

Conclusividade na comissão escolhida — regra de ESPÉCIE (prevalece):
  - PEC: sempre não conclusiva (NC).
  - Moção: sempre conclusiva (C).
  - PL de utilidade pública: conclusivo na CCJR (C); nas demais, NC.
  - PL de denominação ou de datas comemorativas: conclusivo na SEGUNDA
    comissão apenas quando a distribuição tem EXATAMENTE 2 comissões.
    Com 3 comissões, não é conclusivo. Em ambos os casos, NC se a
    comissão escolhida não for essa segunda.
  - PL de consolidação de leis (ementa iniciada por "Consolida"): NC.

Demais casos: usa apenas a marca explícita "(deliberação conclusiva)" do
despacho inicial. Se a comissão escolhida estiver marcada, C; senão, NC.
Não se infere conclusividade pelo número de comissões.

O regime de tramitação não é usado: o XML de regimes só traz Ordinária,
Urgência e Prioridade (não existe valor "conclusivo"); a conclusividade
vem da espécie e da marca do despacho inicial.

Processos (RGL, Contas, CFC, Contrato) NÃO estão em proposituras.xml.
Eles aparecem apenas em tramitacao.xml; por isso, quando um idProcesso
com texto de entrada/reentrada não existe em proposituras.xml, o tipo e o
número são obtidos da API pública do portal (processo/detalhes/principais)
e guardados em cache local (processos_api_cache.json). Sem a API, esses
registros continuam sendo ignorados, como antes.

Gera (slug = <sigla>_<ano>, em minúsculas):
  dados_abertos/entradas_<slug>_novos_criterios.csv
  dados_abertos/redacoes_finais_<slug>.csv
  dados_abertos/contagem_entradas_<slug>_novos_criterios.csv
  dados_abertos/pl_ementas_<slug>.csv
  dados_abertos/contagem_pl_ementas_<slug>.csv
  dados_abertos/conclusivo_entradas_<slug>.csv
  dados_abertos/pl_categorias_<slug>.csv
  dados_abertos/contagem_pl_categorias_<slug>.csv
  dados_abertos/<slug>_relatorio.html   (somente com --relatorio)
  dados_abertos/entradas_comissoes.json  (índice lido pela intranet)

O índice é atualizado a cada execução (mesmo sem --relatorio) e guarda os
números de todas as comissões/anos já processados, além da data em que os
XMLs foram obtidos (download_meta.json ou, na falta dele, a data do arquivo).
"""

from __future__ import annotations

import argparse
import collections
import csv
import functools
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime
from html import escape
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent.parent
DADOS_DIR = BASE_DIR / "dados_abertos"
PROPOSITURAS_XML = DADOS_DIR / "proposituras.xml"
TRAMITACOES_XML = DADOS_DIR / "tramitacao.xml"
COMISSOES_XML = DADOS_DIR / "comissoes-permanentes.xml"
PALAVRAS_CHAVE_XML = DADOS_DIR / "palavras-chave.xml"
PALAVRAS_CHAVE_PROCESSO_XML = DADOS_DIR / "palavras-chave-processo.xml"

# API pública do portal para metadados de processo (usada quando o id não
# está em proposituras.xml). O resultado é cacheado localmente.
API_PROCESSO = (
    "https://legis-api-portal-prd.al.sp.gov.br"
    "/processo/detalhes/principais/{id}"
)
CACHE_PROCESSOS = DADOS_DIR / "processos_api_cache.json"
META_DOWNLOAD = DADOS_DIR / "download_meta.json"
# Índice consumido pela intranet (aba Entradas): um registro por comissão/ano.
INDICE_RELATORIOS = DADOS_DIR / "entradas_comissoes.json"
URL_DADOS_ABERTOS = "https://www3.al.sp.gov.br/repositorio/dados-abertos/"
UA_API = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
# tipoProcesso da API -> tipo usado nas tabelas (para ids que são propositura).
TIPOS_API = {
    "Projeto de Lei": "PL",
    "Projeto de Lei Complementar": "PLC",
    "Projeto de Resolução": "PR",
    "Projeto de Decreto Legislativo": "PDL",
    "Proposta de Emenda à Constituição": "PEC",
    "Moção": "Moções",
}

NATUREZA_TIPO = {
    "1": "PL",
    "2": "PLC",
    "3": "PR",
    "4": "PDL",
    "5": "PEC",
    "6": "Moções",
    "81": "Processos",
    "1000000000": "Processos",
}
ORDEM_TIPOS = ["PL", "PR", "PLC", "PEC", "Processos", "PDL", "Moções"]

RE_APROV = re.compile(r"\baprovad[oa]s?\b")
RE_AMEND = re.compile(r"\b(substitutiv[oa]s?|emendas?|subemendas?)\b")
RE_NEG = re.compile(r"(rejeitad[oa]s?|prejudicad[oa]s?|contrari[oa]s?|sem|salvo|nao)\s*$")
RE_PROP_EMENDA = re.compile(r"proposta de\s*$")

EXPRESSAO_UTILIDADE_PUBLICA = "declara de utilidade publica"
EXPRESSOES_INTERESSE_TURISTICO = (
    "classifica como de interesse turistico",
    "municipio de interesse turistico",
    "estancia turistica",
)
RECORTE_UTILIDADE_PUBLICA = "PL - Declara de Utilidade Pública"
RECORTE_INTERESSE_TURISTICO = "PL - Interesse Turístico"

CATEGORIA_OUTROS = "PL - Outros"
CATEGORIA_DENOMINACAO = "PL - Denominação"
CATEGORIA_UTILIDADE_PUBLICA = "PL - Utilidade Pública"
CATEGORIA_DATAS_COMEMORATIVAS = "PL - Datas Comemorativas"
CATEGORIA_TURISMO = "PL - Municípios de Interesse Turístico ou Estância Turística"

NOMES_PALAVRAS = {
    "denominacao": "DENOMINAÇÃO",
    "calendario_oficial": "CALENDÁRIO OFICIAL",
    "calendario_escolar": "CALENDÁRIO ESCOLAR",
    "utilidade_publica": "UTILIDADE PÚBLICA",
    "municipio_interesse_turistico": "MUNICÍPIO DE INTERESSE TURÍSTICO - MIT",
    "estancia_turistica": "ESTÂNCIA TURÍSTICA",
}

# Comissão em que PLs de utilidade pública são conclusivos.
COMISSAO_UTILIDADE_PUBLICA = "CCJR"

# Única comissão que realiza Redação Final.
COMISSAO_REDACAO_FINAL = "CCJR"

# Lista oficial sigla -> nome completo (fallback embutido).
COMISSOES_CONHECIDAS = {
    "CAPRT": "Comissão de Administração Pública e Relações do Trabalho",
    "CAD": "Comissão de Assuntos Desportivos",
    "CAMM": "Comissão de Assuntos Metropolitanos e Municipais",
    "CAE": "Comissão de Atividades Econômicas",
    "CCTI": "Comissão de Ciência, Tecnologia, Inovação e Informação",
    "CCJR": "Comissão de Constituição, Justiça e Redação",
    "CDD": (
        "Comissão de Defesa dos Direitos da Pessoa Humana, da Cidadania, "
        "da Participação e das Questões Sociais"
    ),
    "CDDPD": "Comissão de Defesa dos Direitos das Pessoas com Deficiência",
    "CDDC": "Comissão de Defesa dos Direitos do Consumidor",
    "CDDM": "Comissão de Defesa e dos Direitos das Mulheres",
    "CEC": "Comissão de Educação e Cultura",
    "CFOP": "Comissão de Finanças, Orçamento e Planejamento",
    "CFC": "Comissão de Fiscalização e Controle",
    "CHDRU": "Comissão de Habitação, Desenvolvimento e Reforma Urbana",
    "CI": "Comissão de Infraestrutura",
    "CMADS": "Comissão de Meio Ambiente e Desenvolvimento Sustentável",
    "CRI": "Comissão de Relações Internacionais",
    "CS": "Comissão de Saúde",
    "CSPAP": "Comissão de Segurança Pública e Assuntos Penitenciários",
    "CTC": "Comissão de Transportes e Comunicações",
    "CT": "Comissão de Turismo",
}


def normalizar(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", texto or "")
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    texto = re.sub(r"\s+", " ", texto).strip().lower()
    return texto.rstrip(" .")


def chave_busca(texto: str) -> str:
    """Normaliza para comparação de nomes, ignorando pontuação (ex.: vírgulas)."""
    texto = normalizar(texto)
    texto = re.sub(r"[^\w\s]", " ", texto)
    return re.sub(r"\s+", " ", texto).strip()


def aprovacao_com_emenda(texto_normalizado: str) -> bool:
    """True se o texto registra aprovação do projeto com emenda/subemenda/substitutivo."""
    if not RE_APROV.search(texto_normalizado):
        return False
    for casamento in RE_AMEND.finditer(texto_normalizado):
        antes = texto_normalizado[max(0, casamento.start() - 50) : casamento.start()]
        if RE_NEG.search(antes) or RE_PROP_EMENDA.search(antes):
            continue
        if not RE_APROV.search(texto_normalizado[: casamento.start()]):
            continue
        return True
    return False


def evento_de_veto(texto_normalizado: str) -> bool:
    if "prazo para sancao ou veto" in texto_normalizado or "sancao ou veto" in texto_normalizado:
        return False
    return (
        "(veto)" in texto_normalizado
        or "opondo veto" in texto_normalizado
        or "veto parcial" in texto_normalizado
        or "veto total" in texto_normalizado
        or "veto a" in texto_normalizado
        or "veto ao" in texto_normalizado
        or "veto à" in texto_normalizado
    )


def mil(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def data_br(iso: str) -> str:
    if len(iso) >= 10 and iso[4] == "-" and iso[7] == "-":
        return f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}"
    return iso


ALESP_BASE_URL = "https://www.al.sp.gov.br"
ALESP_PROCESSO_URL = ALESP_BASE_URL + "/processo/{id}"
ALESP_REUNIAO_URL = ALESP_BASE_URL + "/comissao/reuniao/{id}"


def url_proposicao_alesp(id_documento: str) -> str:
    """URL da proposição no Portal da ALESP."""
    id_processo = str(id_documento or "").strip()
    if not id_processo:
        return ""
    return ALESP_PROCESSO_URL.format(id=id_processo)


def url_reuniao_alesp(id_reuniao: str) -> str:
    """URL da reunião no Portal da ALESP."""
    id_reuniao_limpo = str(id_reuniao or "").strip()
    if not id_reuniao_limpo:
        return ""
    return ALESP_REUNIAO_URL.format(id=id_reuniao_limpo)


def _link_alesp(url: str, rotulo: object) -> str:
    rotulo_texto = "" if rotulo is None else str(rotulo)
    rotulo_html = escape(rotulo_texto)
    if not url:
        return rotulo_html
    return f'<a href="{escape(url, quote=True)}">{rotulo_html}</a>'


def link_proposicao_alesp(id_documento: str, rotulo: object | None = None) -> str:
    """Link HTML para uma proposição, preservando o rótulo atual."""
    rotulo_efetivo = id_documento if rotulo is None else rotulo
    return _link_alesp(url_proposicao_alesp(id_documento), rotulo_efetivo)


def link_reuniao_alesp(id_reuniao: str, rotulo: object | None = None) -> str:
    """Link HTML para uma reunião, preservando o rótulo atual."""
    rotulo_efetivo = id_reuniao if rotulo is None else rotulo
    return _link_alesp(url_reuniao_alesp(id_reuniao), rotulo_efetivo)


@functools.lru_cache(maxsize=None)
def montar_alvos(sigla: str, nome: str) -> set[str]:
    """Os 4 textos normalizados de entrada/reentrada, por sigla e nome completo."""
    alvos = {
        f"entrada na {chave_busca(sigla)}",
        f"reentrada na {chave_busca(sigla)}",
    }
    if nome:
        alvos.add(f"entrada na {chave_busca(nome)}")
        alvos.add(f"reentrada na {chave_busca(nome)}")
    return alvos


def indexar_proposituras(
    caminho: Path,
) -> tuple[dict[str, tuple[str, str, str]], dict[str, str], int]:
    proposituras: dict[str, tuple[str, str, str]] = {}
    ementas: dict[str, str] = {}
    total = 0
    for _, elem in ET.iterparse(caminho, events=("end",)):
        if elem.tag != "propositura":
            continue
        total += 1
        tipo = NATUREZA_TIPO.get(elem.findtext("idNatureza"))
        if tipo:
            id_doc = elem.findtext("idDocumento")
            if id_doc:
                nro = elem.findtext("nroLegislativo") or "s/n"
                ano = elem.findtext("anoLegislativo") or "s/a"
                proposituras[id_doc] = (tipo, nro, ano)
                ementas[id_doc] = elem.findtext("ementa") or ""
        elem.clear()
    return proposituras, ementas, total


def coletar_entradas(
    caminho: Path,
    proposituras: dict[str, tuple[str, str, str]],
    ano: str,
    alvos: set[str],
) -> tuple[list[dict], set[str]]:
    """Entradas do ano. Também devolve ids com texto de entrada mas fora de
    proposituras.xml (candidatos a processo), para resolução posterior."""
    entradas: list[dict] = []
    candidatos: set[str] = set()
    for _, elem in ET.iterparse(caminho, events=("end",)):
        if elem.tag != "tramitacao":
            continue
        data_iso = elem.findtext("data") or ""
        if not data_iso.startswith(f"{ano}-"):
            elem.clear()
            continue
        id_proc = elem.findtext("idProcesso") or ""
        descricao = re.sub(r"\s+", " ", (elem.findtext("descricao") or "")).strip()
        if chave_busca(descricao) in alvos:
            registro = {
                "id_documento": id_proc,
                "data_iso": data_iso[:10],
                "id_tramitacao": elem.findtext("idTramitacao") or "",
                "texto_tramitacao": descricao,
                "tipo_processo": "",
                "candidato_processo": False,
            }
            if id_proc in proposituras:
                tipo, nro, ano_prop = proposituras[id_proc]
                registro["tipo"] = tipo
                registro["numero_ano"] = f"{nro}/{ano_prop}"
            else:
                registro["tipo"] = ""
                registro["numero_ano"] = ""
                registro["candidato_processo"] = True
                candidatos.add(id_proc)
            entradas.append(registro)
        elem.clear()
    return entradas, candidatos


def carregar_cache_processos(caminho: Path) -> dict[str, dict]:
    if not caminho.exists():
        return {}
    try:
        with open(caminho, "r", encoding="utf-8") as fh:
            dados = json.load(fh)
        return dados if isinstance(dados, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def salvar_cache_processos(caminho: Path, cache: dict[str, dict]) -> None:
    try:
        caminho.parent.mkdir(parents=True, exist_ok=True)
        temporario = caminho.with_suffix(".tmp")
        with open(temporario, "w", encoding="utf-8") as fh:
            json.dump(cache, fh, ensure_ascii=False, indent=1, sort_keys=True)
        temporario.replace(caminho)
    except OSError as exc:
        print(f"  ! nao foi possivel gravar o cache de processos: {exc}")


def buscar_metadados_processos(
    ids: set[str], cache: dict[str, dict]
) -> dict[str, dict]:
    """Completa o cache com metadados da API do portal (uma vez por id)."""
    faltantes = sorted(i for i in ids if i and i not in cache)
    if not faltantes:
        return cache
    try:
        import requests
    except ImportError:  # pragma: no cover
        print("  ! requests ausente: processos nao serao resolvidos")
        return cache
    print(f"  Consultando API do portal para {len(faltantes)} processo(s)...")
    for id_proc in faltantes:
        try:
            resp = requests.get(
                API_PROCESSO.format(id=id_proc),
                headers={"User-Agent": UA_API},
                timeout=20,
            )
            if resp.status_code != 200:
                print(f"    ! {id_proc}: HTTP {resp.status_code}")
                continue
            dados = resp.json()
            cache[id_proc] = {
                "idTipoProcesso": dados.get("idTipoProcesso"),
                "flPropositura": bool(dados.get("flPropositura")),
                "tipoProcesso": dados.get("tipoProcesso") or "",
                "numeroProcesso": dados.get("numeroProcesso"),
                "anoProcesso": dados.get("anoProcesso"),
                "resumo": dados.get("resumo") or "",
            }
        except Exception as exc:  # rede/JSON: mantém o comportamento antigo
            print(f"    ! {id_proc}: {type(exc).__name__}")
    salvar_cache_processos(CACHE_PROCESSOS, cache)
    return cache


def resolver_processos(
    entradas: list[dict],
    proposituras: dict[str, tuple[str, str, str]],
    ementas: dict[str, str],
) -> tuple[list[dict], int]:
    """Resolve os candidatos a processo pela API e incorpora ao índice.

    Retorna as entradas válidas e quantas foram ignoradas (sem metadados).
    """
    candidatos = {
        e["id_documento"] for e in entradas if e.get("candidato_processo")
    }
    if not candidatos:
        for entrada in entradas:
            entrada.pop("candidato_processo", None)
        return entradas, 0

    cache = buscar_metadados_processos(
        candidatos, carregar_cache_processos(CACHE_PROCESSOS)
    )
    resolvidas: list[dict] = []
    ignoradas = 0
    for entrada in entradas:
        if not entrada.get("candidato_processo"):
            resolvidas.append(entrada)
            continue
        meta = cache.get(entrada["id_documento"])
        if not meta:
            ignoradas += 1
            continue
        tipo_processo = meta.get("tipoProcesso", "")
        if meta.get("flPropositura"):
            tipo = TIPOS_API.get(tipo_processo)
            if not tipo:
                ignoradas += 1
                continue
        else:
            tipo = "Processos"
        nro = str(meta.get("numeroProcesso") or "s/n")
        ano_proc = str(meta.get("anoProcesso") or "s/a")
        entrada["tipo"] = tipo
        entrada["numero_ano"] = f"{nro}/{ano_proc}"
        entrada["tipo_processo"] = tipo_processo
        entrada["candidato_processo"] = False
        proposituras[entrada["id_documento"]] = (tipo, nro, ano_proc)
        if meta.get("resumo"):
            ementas[entrada["id_documento"]] = meta["resumo"]
        resolvidas.append(entrada)
    for entrada in resolvidas:
        entrada.pop("candidato_processo", None)
    return resolvidas, ignoradas


def coletar_historico(caminho: Path, ids: set[str]) -> dict[str, list[dict]]:
    eventos: dict[str, list[dict]] = collections.defaultdict(list)
    for _, elem in ET.iterparse(caminho, events=("end",)):
        if elem.tag != "tramitacao":
            continue
        id_proc = elem.findtext("idProcesso")
        if id_proc in ids:
            descricao = re.sub(r"\s+", " ", (elem.findtext("descricao") or "")).strip()
            eventos[id_proc].append(
                {
                    "data": (elem.findtext("data") or "")[:10],
                    "id_tramitacao": elem.findtext("idTramitacao") or "",
                    "texto": descricao,
                    "low": normalizar(descricao),
                }
            )
        elem.clear()
    for lista in eventos.values():
        lista.sort(key=lambda ev: (ev["data"], ev["id_tramitacao"]))
    return eventos


def classificar(
    entradas: list[dict], historico: dict[str, list[dict]], sigla: str
) -> list[dict]:
    linhas: list[dict] = []
    comissao_redacao_final = sigla.strip().upper() == COMISSAO_REDACAO_FINAL
    for entrada in entradas:
        id_doc = entrada["id_documento"]
        chave_entrada = (entrada["data_iso"], entrada["id_tramitacao"])
        anteriores = [
            ev
            for ev in historico[id_doc]
            if (ev["data"], ev["id_tramitacao"]) < chave_entrada
        ]
        aprovacoes = [ev for ev in anteriores if "aprovad" in ev["low"]]
        ultima_aprovacao = aprovacoes[-1] if aprovacoes else None

        redacao_final = False
        if (
            comissao_redacao_final
            and ultima_aprovacao
            and aprovacao_com_emenda(ultima_aprovacao["low"])
        ):
            houve_veto = any(
                evento_de_veto(ev["low"])
                and (ultima_aprovacao["data"], ultima_aprovacao["id_tramitacao"])
                <= (ev["data"], ev["id_tramitacao"])
                <= chave_entrada
                for ev in historico[id_doc]
            )
            redacao_final = not houve_veto

        linhas.append(
            {
                **entrada,
                "classificacao": "Redação Final" if redacao_final else "Entrada",
                "aprovacao_data": ultima_aprovacao["data"] if redacao_final else "",
                "aprovacao_id_tramitacao": (
                    ultima_aprovacao["id_tramitacao"] if redacao_final else ""
                ),
                "aprovacao_texto": ultima_aprovacao["texto"] if redacao_final else "",
            }
        )
    return linhas


def ementa_denomina(ementa: str) -> bool:
    """True se a ementa começa com 'Denomina' ou variantes de denominação."""
    low = normalizar(ementa)
    primeiras = " ".join(low.split()[:5])
    return (
        low.startswith("denomina")
        or primeiras.startswith("da denominacao")
        or primeiras.startswith("dispoe sobre a denominacao")
        or primeiras.startswith("altera a denominacao")
    )


def ementa_consolida(ementa: str) -> bool:
    """True se a ementa inicia por 'Consolida' (projeto de consolidação de leis)."""
    return normalizar(ementa).startswith("consolida")


def analisar_despacho(descricao: str) -> tuple[list[tuple[str, str]], int | None]:
    """Extrai a lista ordenada de (sigla, nome) e o índice da comissão marcada.

    A marca '(deliberação conclusiva)' pode vir no mesmo segmento da
    comissão ou em um segmento seguinte; nesse caso, atribui-se a última
    comissão lida.
    """
    segs = [s.strip() for s in re.split(r"\.\s*", descricao) if s.strip()]
    comissoes: list[tuple[str, str]] = []
    marca_idx: int | None = None
    for seg in segs:
        low = normalizar(seg)
        seg_limpo = re.sub(r"^\s*distribu[ií]do\s*:\s*", "", seg, flags=re.I)
        m = re.match(r"^\s*([A-Z][A-Z0-9-]{1,})\s*-\s*(.*)$", seg_limpo)
        if m:
            sigla = m.group(1).upper()
            if sigla == "MESA":
                continue
            resto = m.group(2)
            nome = re.split(
                r",\s*\(|,\s*Nos termos|,\s*delibera", resto, maxsplit=1, flags=re.I
            )[0].strip()
            comissoes.append((sigla, nome))
            if "conclusiv" in low:
                marca_idx = len(comissoes) - 1
        elif "conclusiv" in low and comissoes:
            marca_idx = len(comissoes) - 1
    return comissoes, marca_idx


def carregar_palavras_chave(caminho: Path) -> dict[str, str]:
    """idPalavra -> palavra normalizada."""
    palavras: dict[str, str] = {}
    with open(caminho, "r", encoding="utf-8-sig") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "palavraChave":
                continue
            pid = elem.findtext("idPalavra")
            if pid:
                palavras[pid] = normalizar(elem.findtext("palavra") or "")
            elem.clear()
    return palavras


def carregar_palavras_por_processo(
    caminho: Path, ids: set[str]
) -> dict[str, set[str]]:
    """idProcesso -> conjunto de idPalavra, apenas para os ids de interesse."""
    por_processo: dict[str, set[str]] = collections.defaultdict(set)
    with open(caminho, "r", encoding="utf-8-sig") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "palavraChaveProcesso":
                continue
            idp = elem.findtext("idProcesso")
            if idp in ids:
                idpal = elem.findtext("idPalavra")
                if idpal:
                    por_processo[idp].add(idpal)
            elem.clear()
    return por_processo


def carregar_comissoes(caminho: Path) -> dict[str, str]:
    """siglaComissao -> nomeComissao (primeira ocorrência não vazia)."""
    comissoes: dict[str, str] = {}
    if not caminho.exists():
        return comissoes
    with open(caminho, "r", encoding="utf-8-sig") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "comissao":
                continue
            sigla = (elem.findtext("siglaComissao") or "").strip().upper()
            nome = (elem.findtext("nomeComissao") or "").strip()
            if sigla and nome and sigla not in comissoes:
                comissoes[sigla] = nome
            elem.clear()
    return comissoes


def descobrir_nome_comissao(
    sigla: str, comissoes_dict: dict[str, str], tramitacao_xml: Path
) -> str:
    """Nome completo da comissão: lista oficial, despachos ou XML."""
    sigla = sigla.upper()
    # 1) Lista oficial embutida.
    if COMISSOES_CONHECIDAS.get(sigla):
        return COMISSOES_CONHECIDAS[sigla]
    nome_despacho = ""
    # 2) Despachos (nome atual da legislatura).
    padrao = re.compile(rf"\b{re.escape(sigla.lower())}\b")
    with open(tramitacao_xml, "r", encoding="utf-8-sig") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "tramitacao":
                continue
            descricao = re.sub(
                r"\s+", " ", (elem.findtext("descricao") or "")
            ).strip()
            low = normalizar(descricao)
            if low.startswith("distribuido:") and padrao.search(low):
                comissoes, _ = analisar_despacho(descricao)
                for s, nome in comissoes:
                    if s == sigla and nome:
                        nome_despacho = nome
                        break
                if nome_despacho:
                    break
            elem.clear()
    nome_xml = comissoes_dict.get(sigla, "")
    # Prefere o nome do XML (grafia oficial) quando ele corresponde ao do despacho.
    if nome_xml and (
        not nome_despacho
        or chave_busca(nome_xml) == chave_busca(nome_despacho)
    ):
        return nome_xml
    return nome_despacho or nome_xml


def classificar_especie(
    tipo: str,
    categoria: str,
    ementa: str,
    siglas: list[str],
    idx_alvo: int | None,
    sigla_alvo: str,
) -> tuple[str, str, str] | None:
    """Regra de espécie; retorna None quando a espécie não decide."""
    if tipo == "PEC":
        return "NC", "PEC é sempre não conclusiva", ""
    if tipo == "Moções":
        return "C", "Moção é sempre conclusiva", sigla_alvo
    if tipo == "PL" and categoria == CATEGORIA_UTILIDADE_PUBLICA:
        if sigla_alvo == COMISSAO_UTILIDADE_PUBLICA:
            return (
                "C",
                f"PL de utilidade pública é conclusivo na {COMISSAO_UTILIDADE_PUBLICA}",
                COMISSAO_UTILIDADE_PUBLICA,
            )
        return (
            "NC",
            f"PL de utilidade pública só é conclusivo na {COMISSAO_UTILIDADE_PUBLICA}",
            "",
        )
    if tipo == "PL" and categoria in (
        CATEGORIA_DENOMINACAO,
        CATEGORIA_DATAS_COMEMORATIVAS,
    ):
        rotulo = (
            "denominação"
            if categoria == CATEGORIA_DENOMINACAO
            else "datas comemorativas"
        )
        if len(siglas) == 2 and idx_alvo == 1:
            return (
                "C",
                f"PL de {rotulo} é conclusivo na 2ª comissão ({sigla_alvo})",
                sigla_alvo,
            )
        if len(siglas) == 3:
            return (
                "NC",
                f"PL de {rotulo} com 3 comissões não é conclusivo",
                "",
            )
        return (
            "NC",
            f"PL de {rotulo} não é conclusivo nesta comissão",
            "",
        )
    if tipo == "PL" and ementa_consolida(ementa):
        return "NC", "Projeto de consolidação de leis não é conclusivo", ""
    return None


def classificar_conclusivo_proposicoes(
    historico: dict[str, list[dict]],
    comissoes_dict: dict[str, str],
    tipos_por_id: dict[str, str],
    categorias_por_id: dict[str, str],
    ementas: dict[str, str],
    sigla_alvo: str,
    nome_alvo: str,
) -> dict[str, dict]:
    """Classifica cada propositura como C/NC na comissão escolhida."""
    sigla_alvo = sigla_alvo.upper()
    nome_alvo_low = normalizar(nome_alvo)
    resultado: dict[str, dict] = {}
    for idp, eventos in historico.items():
        despacho = None
        comissoes: list[tuple[str, str]] = []
        marca_idx: int | None = None
        for ev in eventos:
            if not ev["low"].startswith("distribuido:"):
                continue
            parsed, marca = analisar_despacho(ev["texto"])
            siglas_ev = [s for s, _ in parsed]
            if sigla_alvo in siglas_ev or (
                nome_alvo_low and nome_alvo_low in ev["low"]
            ):
                despacho = ev
                comissoes = parsed
                marca_idx = marca
                break

        siglas = [s for s, _ in comissoes]
        idx_alvo = siglas.index(sigla_alvo) if sigla_alvo in siglas else None
        tipo = tipos_por_id.get(idp, "")
        categoria = categorias_por_id.get(idp, "")
        ementa = ementas.get(idp, "")

        decisao = classificar_especie(
            tipo, categoria, ementa, siglas, idx_alvo, sigla_alvo
        )
        if decisao is not None:
            cls, motivo, alvo = decisao
        elif despacho is None:
            cls, motivo, alvo = (
                "NC",
                "Despacho inicial de distribuição não encontrado",
                "",
            )
        elif idx_alvo is None:
            cls, motivo, alvo = (
                "NC",
                f"Comissão {sigla_alvo} não consta do despacho inicial",
                "",
            )
        elif marca_idx is not None and siglas[marca_idx] == sigla_alvo:
            cls, motivo, alvo = (
                "C",
                f"Despacho marca {sigla_alvo} como conclusiva",
                sigla_alvo,
            )
        else:
            cls, motivo, alvo = (
                "NC",
                "Despacho não marca a comissão como conclusiva",
                "",
            )

        marcada = siglas[marca_idx] if marca_idx is not None else ""
        resultado[idp] = {
            "conclusivo": cls,
            "motivo": motivo,
            "comissao_conclusiva": alvo or "",
            "despacho_data": despacho["data"] if despacho else "",
            "despacho_texto": despacho["texto"] if despacho else "",
            "comissoes": siglas,
            "comissoes_nomes": [
                f"{s} - {comissoes_dict.get(s) or nome}".strip(" -")
                for s, nome in comissoes
            ],
            "marcada": marcada,
        }
    return resultado


def mapear_categorias_pl(
    linhas: list[dict],
    ementas: dict[str, str],
    palavras_por_processo: dict[str, set[str]],
    ids_palavras: dict[str, set[str]],
) -> tuple[
    dict[str, set[str]],
    dict[str, set[str]],
    dict[str, list[tuple[str, str]]],
]:
    """Atribui cada PL a uma das 5 categorias (mutuamente exclusivas).

    Prioridade em caso de sobreposição: Denominação > Utilidade Pública >
    Datas Comemorativas > Turismo > Outros.

    Retorna (mapa categoria -> ids, conjuntos brutos de cada critério e
    explicações id -> [(categoria, critério que casou), ...]).
    """
    pl_ids = {l["id_documento"] for l in linhas if l["tipo"] == "PL"}

    def tem_palavra(idp: str, chave: str) -> bool:
        return bool(
            palavras_por_processo.get(idp, set()) & ids_palavras.get(chave, set())
        )

    denom: set[str] = set()
    calend: set[str] = set()
    util: set[str] = set()
    tur: set[str] = set()
    explicacoes: dict[str, list[tuple[str, str]]] = collections.defaultdict(list)

    for idp in pl_ids:
        ementa = normalizar(ementas.get(idp, ""))
        if tem_palavra(idp, "denominacao"):
            denom.add(idp)
            explicacoes[idp].append((CATEGORIA_DENOMINACAO, "indexador DENOMINAÇÃO"))
        if ementa_denomina(ementas.get(idp, "")):
            denom.add(idp)
            explicacoes[idp].append(
                (CATEGORIA_DENOMINACAO, 'ementa inicia por "Denomina"')
            )
        if tem_palavra(idp, "calendario_oficial"):
            calend.add(idp)
            explicacoes[idp].append(
                (CATEGORIA_DATAS_COMEMORATIVAS, "indexador CALENDÁRIO OFICIAL")
            )
        if tem_palavra(idp, "calendario_escolar"):
            calend.add(idp)
            explicacoes[idp].append(
                (CATEGORIA_DATAS_COMEMORATIVAS, "indexador CALENDÁRIO ESCOLAR")
            )
        if tem_palavra(idp, "utilidade_publica"):
            util.add(idp)
            explicacoes[idp].append(
                (CATEGORIA_UTILIDADE_PUBLICA, "indexador UTILIDADE PÚBLICA")
            )
        if EXPRESSAO_UTILIDADE_PUBLICA in ementa:
            util.add(idp)
            explicacoes[idp].append(
                (
                    CATEGORIA_UTILIDADE_PUBLICA,
                    'ementa contém "Declara de Utilidade Pública"',
                )
            )
        if tem_palavra(idp, "municipio_interesse_turistico"):
            tur.add(idp)
            explicacoes[idp].append(
                (
                    CATEGORIA_TURISMO,
                    "indexador MUNICÍPIO DE INTERESSE TURÍSTICO - MIT",
                )
            )
        if tem_palavra(idp, "estancia_turistica"):
            tur.add(idp)
            explicacoes[idp].append(
                (CATEGORIA_TURISMO, "indexador ESTÂNCIA TURÍSTICA")
            )
        for expr in EXPRESSOES_INTERESSE_TURISTICO:
            if expr in ementa:
                tur.add(idp)
                explicacoes[idp].append(
                    (CATEGORIA_TURISMO, f'ementa contém "{expr}"')
                )
                break

    grupos = [
        (CATEGORIA_DENOMINACAO, denom),
        (CATEGORIA_UTILIDADE_PUBLICA, util),
        (CATEGORIA_DATAS_COMEMORATIVAS, calend),
        (CATEGORIA_TURISMO, tur),
    ]
    atribuido: set[str] = set()
    mapa: dict[str, set[str]] = {}
    for nome, conjunto in grupos:
        ids_cat = conjunto - atribuido
        atribuido |= ids_cat
        mapa[nome] = ids_cat
    mapa[CATEGORIA_OUTROS] = pl_ids - atribuido
    conjuntos = {
        "denominacao": denom,
        "utilidade_publica": util,
        "datas_comemorativas": calend,
        "turismo": tur,
    }
    return mapa, conjuntos, dict(explicacoes)


def analisar_categorias_pl(
    linhas: list[dict],
    ementas: dict[str, str],
    mapa: dict[str, set[str]],
    conjuntos: dict[str, set[str]],
) -> tuple[list[dict], list[dict]]:
    """Detalha os PLs nas 5 categorias (mutuamente exclusivas no resumo)."""
    pl_linhas = [l for l in linhas if l["tipo"] == "PL"]
    por_id: dict[str, list[dict]] = collections.defaultdict(list)
    for linha in pl_linhas:
        por_id[linha["id_documento"]].append(linha)

    denom = conjuntos["denominacao"]
    util = conjuntos["utilidade_publica"]
    calend = conjuntos["datas_comemorativas"]
    tur = conjuntos["turismo"]

    ordem_exibicao = [
        CATEGORIA_OUTROS,
        CATEGORIA_DENOMINACAO,
        CATEGORIA_UTILIDADE_PUBLICA,
        CATEGORIA_DATAS_COMEMORATIVAS,
        CATEGORIA_TURISMO,
    ]

    contagem: list[dict] = []
    detalhe: list[dict] = []
    for nome in ordem_exibicao:
        ids_cat = mapa[nome]
        entradas = 0
        rf = 0
        c = 0
        nc = 0
        props_rf = 0
        for idp in sorted(ids_cat):
            regs = por_id[idp]
            normais = [r for r in regs if r["classificacao"] == "Entrada"]
            fins = [r for r in regs if r["classificacao"] == "Redação Final"]
            entradas += len(normais)
            rf += len(fins)
            if fins:
                props_rf += 1
            for r in normais:
                if r["conclusivo"] == "C":
                    c += 1
                else:
                    nc += 1
            conclusivo = normais[0]["conclusivo"] if normais else ""
            motivo = normais[0]["motivo_conclusivo"] if normais else ""
            comissao_conclusiva = normais[0]["comissao_conclusiva"] if normais else ""
            detalhe.append(
                {
                    "id_documento": idp,
                    "tipo": "PL",
                    "numero_ano": regs[0]["numero_ano"],
                    "categoria": nome,
                    "denominacao": "1" if idp in denom else "0",
                    "utilidade_publica": "1" if idp in util else "0",
                    "datas_comemorativas": "1" if idp in calend else "0",
                    "turismo": "1" if idp in tur else "0",
                    "ementa": ementas.get(idp, ""),
                    "entradas": len(normais),
                    "redacoes_finais": len(fins),
                    "total_entradas": len(regs),
                    "conclusivo": conclusivo,
                    "motivo_conclusivo": motivo,
                    "comissao_conclusiva": comissao_conclusiva,
                    "datas_entrada": "; ".join(
                        data_br(r["data_iso"])
                        for r in sorted(regs, key=lambda x: x["data_iso"])
                    ),
                }
            )
        contagem.append(
            {
                "categoria": nome,
                "proposicoes": len(ids_cat),
                "entradas": entradas,
                "redacoes_finais": rf,
                "total_entradas": entradas + rf,
                "proposicoes_com_entrada": len(ids_cat),
                "proposicoes_com_redacao_final": props_rf,
                "entradas_conclusivas": c,
                "entradas_nao_conclusivas": nc,
            }
        )

    detalhe.sort(key=lambda x: (ordem_exibicao.index(x["categoria"]), x["numero_ano"]))
    return contagem, detalhe


def analisar_pl_ementas(
    linhas: list[dict], ementas: dict[str, str]
) -> tuple[list[dict], list[dict]]:
    """Detalha os PLs por expressão na ementa (recortes antigos)."""
    pl_linhas = [l for l in linhas if l["tipo"] == "PL"]
    pl_ids = {l["id_documento"] for l in pl_linhas}

    recortes = [
        (
            RECORTE_UTILIDADE_PUBLICA,
            lambda low: EXPRESSAO_UTILIDADE_PUBLICA in low,
        ),
        (
            RECORTE_INTERESSE_TURISTICO,
            lambda low: any(expr in low for expr in EXPRESSOES_INTERESSE_TURISTICO),
        ),
    ]

    por_id: dict[str, list[dict]] = collections.defaultdict(list)
    for linha in pl_linhas:
        por_id[linha["id_documento"]].append(linha)

    contagem: list[dict] = []
    detalhe: list[dict] = []
    for nome, predicado in recortes:
        ids_recorte = sorted(
            idp for idp in pl_ids if predicado(normalizar(ementas.get(idp, "")))
        )
        entradas = 0
        rf = 0
        for idp in ids_recorte:
            regs = por_id[idp]
            normais = [r for r in regs if r["classificacao"] == "Entrada"]
            fins = [r for r in regs if r["classificacao"] == "Redação Final"]
            entradas += len(normais)
            rf += len(fins)
            detalhe.append(
                {
                    "id_documento": idp,
                    "tipo": "PL",
                    "numero_ano": regs[0]["numero_ano"],
                    "recorte": nome,
                    "ementa": ementas.get(idp, ""),
                    "entradas": len(normais),
                    "redacoes_finais": len(fins),
                    "total_entradas": len(regs),
                    "datas_entrada": "; ".join(
                        data_br(r["data_iso"])
                        for r in sorted(regs, key=lambda x: x["data_iso"])
                    ),
                }
            )
        contagem.append(
            {
                "recorte": nome,
                "proposicoes": len(ids_recorte),
                "entradas": entradas,
                "redacoes_finais": rf,
                "total_entradas": entradas + rf,
            }
        )

    detalhe.sort(key=lambda x: (x["recorte"], x["numero_ano"]))
    return contagem, detalhe


def gravar_csv(caminho: Path, campos: list[str], linhas: list[dict]) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    with open(caminho, "w", encoding="utf-8-sig", newline="") as fh:
        escritor = csv.DictWriter(
            fh, fieldnames=campos, delimiter=";", quoting=csv.QUOTE_MINIMAL
        )
        escritor.writeheader()
        escritor.writerows(linhas)


ESTILO_RELATORIO = """<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
       margin: 0; padding: 24px 32px 64px; color: #1f2328; background: #fff;
       line-height: 1.45; font-size: 14px; }
h1 { font-size: 24px; margin: 0 0 8px; }
h2 { font-size: 19px; margin: 40px 0 8px; padding-bottom: 4px;
     border-bottom: 2px solid #d0d7de; }
h3 { font-size: 16px; margin: 28px 0 6px; }
header p { margin: 4px 0; }
p.aviso { color: #57606a; font-size: 12px; }
p.contagem { margin: 6px 0; color: #24292f; }
p.vazio { color: #57606a; font-style: italic; margin: 4px 0 12px; }
nav { background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px;
      padding: 12px 18px; margin: 16px 0 8px; }
nav h2 { font-size: 15px; margin: 0 0 8px; border: 0; padding: 0; }
nav ul { margin: 0; padding-left: 18px; columns: 3; }
nav li { margin: 2px 0; }
a { color: #0969da; text-decoration: none; }
a:hover { text-decoration: underline; }
table { border-collapse: collapse; width: 100%; margin: 8px 0 16px;
        font-size: 13px; }
th, td { border: 1px solid #d0d7de; padding: 6px 8px; vertical-align: top;
         text-align: left; }
th { background: #f6f8fa; font-weight: 600; position: sticky; top: 0; }
tr.sub td:first-child { color: #57606a; }
td.data { white-space: nowrap; }
td.texto { min-width: 240px; }
td.motivo { min-width: 280px; }
span.id { color: #57606a; font-size: 11px; }
span.ementa { display: block; color: #57606a; font-size: 12px;
              margin-top: 4px; }
span.criterio { display: block; color: #6639ba; font-size: 12px;
                margin-top: 4px; }
span.meta { display: block; color: #57606a; font-size: 11px; margin-top: 4px; }
span.selo { display: inline-block; font-size: 11px; font-weight: 700;
            padding: 1px 6px; border-radius: 10px; margin-bottom: 4px; }
span.selo.c { background: #dafbe1; color: #116329; }
span.selo.nc { background: #fff1e5; color: #953800; }
span.selo.rf { background: #ddf4ff; color: #0550ae; }
details { border: 1px solid #d0d7de; border-radius: 6px; padding: 6px 12px;
          margin: 10px 0; }
details > summary { cursor: pointer; font-weight: 600; color: #24292f; }
details[open] > summary { margin-bottom: 6px; }
.nota { background: #f6f8fa; border-left: 4px solid #0969da;
        padding: 10px 14px; margin: 12px 0; }
</style>"""


def _truncar(texto: str, limite: int) -> str:
    texto = re.sub(r"\s+", " ", texto or "").strip()
    if len(texto) <= limite:
        return texto
    return texto[: limite - 1].rstrip() + "…"


def _slug_ancora(texto: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", normalizar(texto)).strip("-")
    return base or "secao"


def explicar_redacao_final(linha: dict) -> str:
    """Descreve o evento de aprovação que caracterizou a Redação Final."""
    low = normalizar(linha.get("aprovacao_texto", ""))
    termos: list[str] = []
    if "substitutivo" in low:
        termos.append("substitutivo")
    if re.search(r"\bsubemendas?\b", low):
        termos.append("subemenda")
    if re.search(r"\bemendas?\b", low):
        termos.append("emenda")
    if "plenario" in low and any(t.startswith("emenda") for t in termos):
        termos.append("de plenário")
    if not termos:
        termos.append("emenda")
    data = data_br(linha.get("aprovacao_data", ""))
    return (
        "Aprovação anterior com "
        + " ".join(termos)
        + (f" em {data}" if data else "")
        + "; sem veto registrado entre a aprovação e a entrada."
    )


def _texto_criterio(
    idp: str,
    categoria: str,
    explicacoes: dict[str, list[tuple[str, str]]],
) -> str:
    """Explica por que o PL caiu na categoria (indexador ou ementa)."""
    regras = explicacoes.get(idp, [])
    curto = categoria.replace("PL - ", "")
    decisiva = next((m for c, m in regras if c == categoria), "")
    if not decisiva:
        return f"Categoria {curto}: complemento, sem critério específico"
    outras = [
        f"{c.replace('PL - ', '')}: {m}" for c, m in regras if c != categoria
    ]
    texto = f"Categoria {curto}: {decisiva}"
    if outras:
        texto += " (também se aplicaria — " + "; ".join(outras) + ")"
    return texto


def _tabela_entradas(
    itens: list[dict],
    ementas: dict[str, str],
    rotulos: dict[str, str] | None = None,
) -> str:
    if not itens:
        return '<p class="vazio">Nenhuma entrada neste grupo.</p>'
    partes = [
        "<table><thead><tr><th>Data</th><th>Proposição</th>"
        "<th>Entrada registrada</th><th>Por que está neste número</th>"
        "</tr></thead><tbody>"
    ]
    for l in itens:
        if l["classificacao"] == "Redação Final":
            selo = '<span class="selo rf">Redação Final</span>'
        else:
            classe_selo = "c" if l["conclusivo"] == "C" else "nc"
            selo = (
                f'<span class="selo {classe_selo}">{escape(l["conclusivo"])}</span>'
            )

        extras = [
            f'<span class="id">id {link_proposicao_alesp(l["id_documento"], l["id_documento"])}</span>'
        ]
        if l.get("tipo_processo"):
            extras.append(f'<span class="id">{escape(l["tipo_processo"])}</span>')
        if l["tipo"] == "PL" and ementas.get(l["id_documento"]):
            extras.append(
                f'<span class="ementa">{escape(_truncar(ementas[l["id_documento"]], 260))}</span>'
            )
        if rotulos and rotulos.get(l["id_documento"]):
            extras.append(
                f'<span class="criterio">{escape(rotulos[l["id_documento"]])}</span>'
            )

        if l["classificacao"] == "Redação Final":
            motivo = explicar_redacao_final(l)
            detalhe = ""
            if l.get("aprovacao_texto"):
                detalhe = (
                    '<span class="meta">Aprovação: '
                    f'{escape(_truncar(l["aprovacao_texto"], 220))}</span>'
                )
        else:
            motivo = l.get("motivo_conclusivo") or "Sem motivo registrado"
            detalhe = ""
            if l.get("despacho_data"):
                detalhe = (
                    f'<span class="meta">Despacho de {data_br(l["despacho_data"])}'
                    + (
                        f": {escape(_truncar(l['despacho_texto'], 200))}"
                        if l.get("despacho_texto")
                        else ""
                    )
                    + "</span>"
                )

        titulo_proposicao = f"{l['tipo']} {l['numero_ano']}".strip()
        proposicao = (
            f"{selo}<br><strong>"
            + link_proposicao_alesp(l["id_documento"], titulo_proposicao)
            + "</strong><br>"
            + "<br>".join(extras)
        )
        partes.append(
            "<tr>"
            f'<td class="data">{data_br(l["data_iso"])}</td>'
            f"<td>{proposicao}</td>"
            f'<td class="texto">{escape(l["texto_tramitacao"])}</td>'
            f'<td class="motivo">{escape(motivo)}{detalhe}</td>'
            "</tr>"
        )
    partes.append("</tbody></table>")
    return "".join(partes)


def _grupo(
    titulo: str,
    itens: list[dict],
    ementas: dict[str, str],
    *,
    ancora: str = "",
    aberto: bool | None = None,
    rotulos: dict[str, str] | None = None,
) -> str:
    if aberto is None:
        aberto = len(itens) <= 50
    atributos = f' id="{ancora}"' if ancora else ""
    if aberto and itens:
        atributos += " open"
    return (
        f"<details{atributos}><summary>{escape(titulo)} ({mil(len(itens))})"
        "</summary>"
        + _tabela_entradas(itens, ementas, rotulos)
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
    contagem_pl_ementas: list[dict],
    alvos: set[str],
) -> None:
    """Gera o relatório navegável com o detalhe de cada número da tabela."""

    def resumo(itens: list[dict]) -> dict:
        normais = [l for l in itens if l["classificacao"] == "Entrada"]
        fins = [l for l in itens if l["classificacao"] == "Redação Final"]
        return {
            "entradas": len(normais),
            "redacoes_finais": len(fins),
            "total": len(itens),
            "proposicoes": len({l["id_documento"] for l in itens}),
            "c": sum(1 for l in normais if l["conclusivo"] == "C"),
            "nc": sum(1 for l in normais if l["conclusivo"] != "C"),
        }

    def ordenar(itens: list[dict]) -> list[dict]:
        return sorted(
            itens,
            key=lambda x: (
                ORDEM_TIPOS.index(x["tipo"]),
                x["data_iso"],
                x["id_documento"],
                x["id_tramitacao"],
            ),
        )

    por_tipo = {tipo: [l for l in linhas if l["tipo"] == tipo] for tipo in ORDEM_TIPOS}
    categoria_por_id = {
        idp: categoria
        for categoria, ids in mapa_categorias.items()
        for idp in ids
    }
    total = resumo(linhas)

    # Tabela-resumo (mesmos números do console/CSV, com links).
    resumo_linhas = []
    for tipo in ORDEM_TIPOS:
        r = resumo(por_tipo[tipo])
        ancora = f"tipo-{_slug_ancora(tipo)}"
        resumo_linhas.append(
            f'<tr><td><a href="#{ancora}">{escape(tipo)}</a></td>'
            f'<td>{mil(r["entradas"])}</td>'
            f'<td>{mil(r["redacoes_finais"])}</td>'
            f'<td>{mil(r["total"])}</td>'
            f'<td>{mil(r["proposicoes"])}</td>'
            f'<td>{mil(r["c"])}</td>'
            f'<td>{mil(r["nc"])}</td></tr>'
        )
        if tipo == "PL":
            for c in contagem_categorias:
                curto = c["categoria"].replace("PL - ", "")
                ancora_cat = f"cat-{_slug_ancora(curto)}"
                resumo_linhas.append(
                    f'<tr class="sub"><td>&nbsp;&nbsp;'
                    f'<a href="#{ancora_cat}">{escape(curto)}</a></td>'
                    f'<td>{mil(c["entradas"])}</td>'
                    f'<td>{mil(c["redacoes_finais"])}</td>'
                    f'<td>{mil(c["total_entradas"])}</td>'
                    f'<td>{mil(c["proposicoes_com_entrada"])}</td>'
                    f'<td>{mil(c["entradas_conclusivas"])}</td>'
                    f'<td>{mil(c["entradas_nao_conclusivas"])}</td></tr>'
                )
    resumo_linhas.append(
        '<tr class="total"><td><b>TOTAL</b></td>'
        f'<td><b>{mil(total["entradas"])}</b></td>'
        f'<td><b>{mil(total["redacoes_finais"])}</b></td>'
        f'<td><b>{mil(total["total"])}</b></td>'
        f'<td><b>{mil(total["proposicoes"])}</b></td>'
        f'<td><b>{mil(total["c"])}</b></td>'
        f'<td><b>{mil(total["nc"])}</b></td></tr>'
    )

    # Seções por tipo (e, no caso de PL, por categoria).
    secoes: list[str] = []
    for tipo in ORDEM_TIPOS:
        itens = por_tipo[tipo]
        r = resumo(itens)
        normais = [l for l in itens if l["classificacao"] == "Entrada"]
        c_itens = ordenar([l for l in normais if l["conclusivo"] == "C"])
        nc_itens = ordenar([l for l in normais if l["conclusivo"] != "C"])
        rf_itens = ordenar(
            [l for l in itens if l["classificacao"] == "Redação Final"]
        )
        ancora = f"tipo-{_slug_ancora(tipo)}"
        blocos = [
            f'<section id="{ancora}"><h2>{escape(tipo)}</h2>',
            '<p class="contagem">'
            f'{mil(r["entradas"])} entrada(s) normal(is) — '
            f'<b>{mil(r["c"])} C</b> / {mil(r["nc"])} NC; '
            f'{mil(r["redacoes_finais"])} Redação(ões) Final(is); '
            f'{mil(r["total"])} no total.</p>',
        ]
        if tipo == "PL":
            blocos.append(
                "<p>Os PLs estão detalhados por categoria nas subseções abaixo. "
                f"As {mil(r['redacoes_finais'])} Redações Finais de PL estão em "
                '<a href="#rf-pl">Redações finais de PL</a>.</p>'
            )
            for c in contagem_categorias:
                curto = c["categoria"].replace("PL - ", "")
                ainda = f"cat-{_slug_ancora(curto)}"
                ids_cat = mapa_categorias.get(c["categoria"], set())
                itens_cat = [l for l in itens if l["id_documento"] in ids_cat]
                cat_normais = [
                    l for l in itens_cat if l["classificacao"] == "Entrada"
                ]
                cat_c = ordenar(
                    [l for l in cat_normais if l["conclusivo"] == "C"]
                )
                cat_nc = ordenar(
                    [l for l in cat_normais if l["conclusivo"] != "C"]
                )
                cat_rf = [
                    l for l in itens_cat if l["classificacao"] == "Redação Final"
                ]
                rotulos = {
                    idp: _texto_criterio(
                        idp, c["categoria"], explicacoes_categorias
                    )
                    for idp in ids_cat
                }
                blocos.append(
                    f'<h3 id="{ainda}">{escape(curto)}</h3>'
                    '<p class="contagem">'
                    f'{mil(c["entradas"])} entrada(s) — '
                    f'<b>{mil(c["entradas_conclusivas"])} C</b> / '
                    f'{mil(c["entradas_nao_conclusivas"])} NC; '
                    f'{mil(c["redacoes_finais"])} Redação(ões) Final(is).</p>'
                )
                if cat_c:
                    blocos.append(
                        _grupo(
                            "Entradas conclusivas (C)",
                            cat_c,
                            ementas,
                            rotulos=rotulos,
                        )
                    )
                if cat_nc:
                    blocos.append(
                        _grupo(
                            "Entradas não conclusivas (NC)",
                            cat_nc,
                            ementas,
                            rotulos=rotulos,
                        )
                    )
                if cat_rf:
                    blocos.append(
                        f'<p>{mil(len(cat_rf))} Redação(ões) Final(is) nesta '
                        'categoria — ver a lista completa em '
                        '<a href="#rf-pl">Redações finais de PL</a>.</p>'
                    )
        else:
            if c_itens:
                blocos.append(
                    _grupo("Entradas conclusivas (C)", c_itens, ementas)
                )
            if nc_itens:
                blocos.append(
                    _grupo("Entradas não conclusivas (NC)", nc_itens, ementas)
                )
            if rf_itens:
                blocos.append(
                    f'<p>Redações Finais: {mil(len(rf_itens))} — '
                    f'<a href="#rf-{_slug_ancora(tipo)}">ver lista</a>.</p>'
                )
        blocos.append("</section>")
        secoes.append("".join(blocos))

    # Redações Finais (todas), com o motivo de cada uma.
    rf = ordenar(
        [l for l in linhas if l["classificacao"] == "Redação Final"]
    )
    blocos_rf = [
        '<section id="rf"><h2>Redações Finais</h2>',
        '<p class="contagem">'
        f'{mil(len(rf))} Redação(ões) Final(is) — sempre NC, não entram na '
        "contagem do tipo.</p>",
    ]
    for tipo in ORDEM_TIPOS:
        itens_rf = [l for l in rf if l["tipo"] == tipo]
        if not itens_rf:
            continue
        rotulos = None
        if tipo == "PL":
            rotulos = {
                l["id_documento"]: "Categoria: "
                + categoria_por_id.get(l["id_documento"], "").replace("PL - ", "")
                for l in itens_rf
            }
        blocos_rf.append(
            f'<h3 id="rf-{_slug_ancora(tipo)}">{escape(tipo)} '
            f"({mil(len(itens_rf))})</h3>"
        )
        blocos_rf.append(_tabela_entradas(itens_rf, ementas, rotulos))
    blocos_rf.append("</section>")

    # Recortes por ementa (tabela antiga), com as entradas correspondentes.
    recortes = [
        (
            RECORTE_UTILIDADE_PUBLICA,
            lambda low: EXPRESSAO_UTILIDADE_PUBLICA in low,
        ),
        (
            RECORTE_INTERESSE_TURISTICO,
            lambda low: any(
                expr in low for expr in EXPRESSOES_INTERESSE_TURISTICO
            ),
        ),
    ]
    blocos_rec = [
        '<section id="recortes"><h2>Recortes por ementa</h2>',
        '<p>Estes recortes usam apenas o texto da ementa e podem diferir '
        "levemente das categorias por indexador.</p>",
    ]
    for nome_rec, predicado in recortes:
        ids_rec = {
            idp
            for idp in {l["id_documento"] for l in linhas if l["tipo"] == "PL"}
            if predicado(normalizar(ementas.get(idp, "")))
        }
        itens_rec = ordenar(
            [l for l in linhas if l["id_documento"] in ids_rec]
        )
        stats = next(
            (c for c in contagem_pl_ementas if c["recorte"] == nome_rec), None
        )
        blocos_rec.append(
            f'<h3 id="rec-{_slug_ancora(nome_rec)}">{escape(nome_rec)}</h3>'
        )
        if stats:
            blocos_rec.append(
                '<p class="contagem">'
                f'{mil(stats["proposicoes"])} proposição(ões); '
                f'{mil(stats["entradas"])} entrada(s) + '
                f'{mil(stats["redacoes_finais"])} Redação(ões) Final(is) = '
                f'{mil(stats["total_entradas"])} no total.</p>'
            )
        if itens_rec:
            blocos_rec.append(
                _grupo("Entradas do recorte", itens_rec, ementas)
            )
    blocos_rec.append("</section>")

    # Notas metodológicas.
    textos = "; ".join(f'"{escape(a)}"' for a in sorted(alvos))
    notas = [
        '<section id="notas"><h2>Como ler este relatório</h2>',
        '<div class="nota"><ul>',
        "<li>Cada ocorrência de entrada/reentrada conta; a mesma proposição "
        "pode aparecer mais de uma vez no ano.</li>",
        "<li><b>Redação Final</b>: somente a CCJR realiza Redação Final. "
        "Na CCJR, a última aprovação anterior à entrada foi com emenda, "
        "subemenda, emenda de plenário ou substitutivo, sem veto entre a "
        "aprovação e a entrada. É sempre NC e não entra na contagem do "
        "tipo.</li>",
        "<li><b>Conclusividade (C/NC)</b>: regra de espécie (PEC, Moção, PL "
        "de utilidade pública, denominação, datas comemorativas, consolidação) "
        "e, nos demais casos, apenas a marca explícita "
        "<i>(deliberação conclusiva)</i> do despacho inicial.</li>",
        "<li><b>Categorias de PL</b>: critério por indexador ou texto da "
        "ementa, na prioridade Denominação &gt; Utilidade Pública &gt; Datas "
        "Comemorativas &gt; Turismo &gt; Outros. A linha roxa mostra o "
        "critério que colocou o PL na categoria.</li>",
        "<li><b>Processos</b>: ids que não estão em <code>proposituras.xml</code> "
        "são resolvidos pela API do portal e cacheados; se a API falhar, são "
        "ignorados.</li>",
        f"<li>Textos de entrada considerados: {textos}.</li>",
        "</ul></div></section>",
    ]

    navegacao = ['<nav><h2>Sumário</h2><ul>', '<li><a href="#resumo">Resumo</a></li>']
    for tipo in ORDEM_TIPOS:
        navegacao.append(
            f'<li><a href="#tipo-{_slug_ancora(tipo)}">{escape(tipo)}</a></li>'
        )
    navegacao.append('<li><a href="#rf">Redações Finais</a></li>')
    navegacao.append('<li><a href="#recortes">Recortes por ementa</a></li>')
    navegacao.append('<li><a href="#notas">Como ler</a></li>')
    navegacao.append("</ul></nav>")

    html_doc = "".join(
        [
            "<!doctype html>\n<html lang=\"pt-BR\">\n<head>\n",
            '<meta charset="utf-8">\n',
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n',
            f"<title>Entradas na {escape(sigla)} em {escape(ano)}</title>\n",
            ESTILO_RELATORIO,
            "\n</head>\n<body>\n<header>\n",
            f"<h1>Entradas na {escape(sigla)} em {escape(ano)}</h1>\n",
            f"<p><b>Comissão:</b> {escape(sigla)} — "
            f"{escape(nome or '(nome não encontrado)')}<br>\n",
            f"<b>Total geral:</b> {mil(total['total'])} "
            f"({mil(total['entradas'])} entradas normais + "
            f"{mil(total['redacoes_finais'])} Redações Finais)</p>\n",
            '<p class="aviso">Gerado por '
            "<code>scripts/conferir_entradas_comissao.py --relatorio</code>."
            "</p>\n</header>\n",
            "".join(navegacao),
            "\n<main>\n",
            '<section id="resumo"><h2>Resumo</h2>',
            "<p>Clique em um tipo ou categoria para ver as proposições que "
            "compõem o número e o motivo de cada classificação.</p>",
            '<table><thead><tr><th>Tipo / categoria</th><th>Entradas</th>'
            "<th>Red. Final</th><th>Total</th><th>Propos.</th>"
            "<th>Concl.</th><th>Não concl.</th></tr></thead><tbody>",
            "".join(resumo_linhas),
            "</tbody></table></section>\n",
            "".join(secoes),
            "\n",
            "".join(blocos_rf),
            "\n",
            "".join(blocos_rec),
            "\n",
            "".join(notas),
            "\n</main>\n</body>\n</html>\n",
        ]
    )
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(html_doc, encoding="utf-8")


def _iso_mtime(caminho: Path) -> str:
    return datetime.fromtimestamp(caminho.stat().st_mtime).astimezone().isoformat(
        timespec="seconds"
    )


def metadados_fonte() -> dict:
    """Quando as bases XML foram obtidas (data exibida na intranet)."""
    meta: dict = {}
    if META_DOWNLOAD.exists():
        try:
            meta = json.loads(META_DOWNLOAD.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            meta = {}
    if not isinstance(meta, dict):
        meta = {}
    arquivos: dict[str, dict] = {}
    for nome in ("tramitacao.xml", "proposituras.xml"):
        caminho = DADOS_DIR / nome
        if not caminho.exists():
            continue
        registro = meta.get(nome)
        if not isinstance(registro, dict):
            registro = {}
        arquivos[nome] = {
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
) -> Path:
    """Mantém o índice consumido pela intranet (um registro por comissão/ano)."""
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
    dados_obtidos = (fonte["arquivos"].get("tramitacao.xml") or {}).get(
        "obtido_em", ""
    )
    relatorio = {
        "sigla": sigla,
        "nome": nome,
        "ano": int(ano),
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "dados_obtidos_em": dados_obtidos,
        "totais": {
            "entradas": total.get("entradas", 0),
            "redacoes_finais": total.get("redacoes_finais", 0),
            "total_entradas": total.get("total_entradas", 0),
            "proposicoes_com_entrada": total.get("proposicoes_com_entrada", 0),
            "entradas_conclusivas": total.get("entradas_conclusivas", 0),
            "entradas_nao_conclusivas": total.get("entradas_nao_conclusivas", 0),
        },
        "tabela": resumo,
        "redacoes_finais_por_tipo": {
            tipo: int(rf_por_tipo.get(tipo, 0)) for tipo in ORDEM_TIPOS
        },
        "arquivos": arquivos,
    }
    relatorios = existentes + [relatorio]
    relatorios.sort(
        key=lambda r: (str(r.get("sigla", "")), int(r.get("ano", 0)))
    )
    comissoes: dict[str, str] = {}
    for r in relatorios:
        if r.get("nome"):
            comissoes.setdefault(str(r.get("sigla")), str(r.get("nome")))
    novo = {
        "versao": 1,
        "atualizado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "fonte": fonte,
        "comissoes": [
            {"sigla": s, "nome": n} for s, n in sorted(comissoes.items())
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


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Entradas/reentradas de uma comissão em um ano, com C/NC."
    )
    parser.add_argument(
        "--comissao",
        required=True,
        help="Sigla da comissão (ex.: CCJR, CAD, CFOP).",
    )
    parser.add_argument(
        "--ano",
        required=True,
        type=int,
        help="Ano das entradas (ex.: 2026).",
    )
    parser.add_argument(
        "--nome",
        default="",
        help="Nome completo da comissão (opcional; se omitido, é descoberto).",
    )
    parser.add_argument(
        "--relatorio",
        action="store_true",
        help="Gera também o relatório HTML com o detalhe de cada número.",
    )
    args = parser.parse_args()

    sigla = args.comissao.strip().upper()
    ano = str(args.ano)
    slug = f"{sigla.lower()}_{ano}"

    obrigatorios = [
        PROPOSITURAS_XML,
        TRAMITACOES_XML,
        PALAVRAS_CHAVE_XML,
        PALAVRAS_CHAVE_PROCESSO_XML,
    ]
    for caminho in obrigatorios:
        if not caminho.exists():
            print(f"Arquivo nao encontrado: {caminho}")
            print("Rode: python scripts/baixar_dados_abertos.py")
            return 1

    comissoes_dict = carregar_comissoes(COMISSOES_XML)
    nome = args.nome.strip() or descobrir_nome_comissao(
        sigla, comissoes_dict, TRAMITACOES_XML
    )
    if not nome:
        print(
            f"Aviso: nome completo da comissão {sigla} não encontrado. "
            "Use --nome para informá-lo."
        )
    alvos = montar_alvos(sigla, nome)

    print(f"Comissão: {sigla} - {nome or '(nome não encontrado)'}")
    print(f"Ano: {ano}")
    dados_obtidos = (
        metadados_fonte()["arquivos"].get("tramitacao.xml") or {}
    ).get("obtido_em", "")
    if dados_obtidos:
        print(
            "Dados obtidos em: "
            f"{data_br(dados_obtidos[:10])} ({dados_obtidos[11:16]})"
        )
    print(f"Textos de entrada: {sorted(alvos)}")

    print("\nIndexando proposituras...")
    proposituras, ementas, total_prop = indexar_proposituras(PROPOSITURAS_XML)
    print(f"  {mil(total_prop)} lidas; {mil(len(proposituras))} dos 7 grupos indexadas")

    print(f"Coletando entradas estritas de {ano} (streaming)...")
    entradas, candidatos = coletar_entradas(
        TRAMITACOES_XML, proposituras, ano, alvos
    )
    if candidatos:
        print(
            f"  {mil(len(candidatos))} id(s) fora de proposituras "
            "(processos); buscando metadados..."
        )
    entradas, ignoradas = resolver_processos(entradas, proposituras, ementas)
    if ignoradas:
        print(
            f"  ! {mil(ignoradas)} entrada(s) ignorada(s) por falta de "
            "metadados de processo"
        )
    print(f"  {mil(len(entradas))} entradas/reentradas encontradas")
    if not entradas:
        print(
            "Nenhuma entrada encontrada. Confira a sigla/nome da comissão "
            "e o ano."
        )

    print("Coletando historico das proposicoes com entrada (streaming)...")
    ids = {e["id_documento"] for e in entradas}
    historico = coletar_historico(TRAMITACOES_XML, ids)
    print(f"  historico carregado para {mil(len(historico))} proposicoes")

    linhas = classificar(entradas, historico, sigla)

    por_prop = collections.Counter(linha["id_documento"] for linha in linhas)
    for linha in linhas:
        linha["qtd_entradas_ano"] = por_prop[linha["id_documento"]]

    # Indexadores (categorias de PL) precisam vir antes da conclusividade.
    print("Carregando palavras-chave (indexadores)...")
    palavras = carregar_palavras_chave(PALAVRAS_CHAVE_XML)
    ids_palavras = {
        chave: {pid for pid, p in palavras.items() if p == normalizar(nome_pal)}
        for chave, nome_pal in NOMES_PALAVRAS.items()
    }
    for chave, ids_pal in ids_palavras.items():
        if not ids_pal:
            print(f"  ! indexador nao encontrado: {NOMES_PALAVRAS[chave]}")
    pl_ids = {l["id_documento"] for l in linhas if l["tipo"] == "PL"}
    print(f"  Carregando indexadores de {mil(len(pl_ids))} PLs...")
    palavras_por_processo = carregar_palavras_por_processo(
        PALAVRAS_CHAVE_PROCESSO_XML, pl_ids
    )
    (
        mapa_categorias,
        conjuntos_categorias,
        explicacoes_categorias,
    ) = mapear_categorias_pl(
        linhas, ementas, palavras_por_processo, ids_palavras
    )
    categorias_por_id = {
        idp: nome_cat
        for nome_cat, ids_cat in mapa_categorias.items()
        for idp in ids_cat
    }
    tipos_por_id = {idp: tipo for idp, (tipo, _, _) in proposituras.items()}

    # Conclusividade na comissão (espécie + marca do despacho; RF sempre NC).
    print(f"Classificando conclusividade na {sigla} (espécie + despacho)...")
    conclusivo_por_id = classificar_conclusivo_proposicoes(
        historico,
        comissoes_dict,
        tipos_por_id,
        categorias_por_id,
        ementas,
        sigla,
        nome,
    )
    for linha in linhas:
        info = conclusivo_por_id.get(linha["id_documento"], {})
        if linha["classificacao"] == "Redação Final":
            linha["conclusivo"] = "NC"
            linha["motivo_conclusivo"] = "Redação Final prevalece como NC (regra 4)"
            linha["comissao_conclusiva"] = ""
        else:
            linha["conclusivo"] = info.get("conclusivo", "NC")
            linha["motivo_conclusivo"] = info.get(
                "motivo", "Despacho inicial de distribuição não encontrado"
            )
            linha["comissao_conclusiva"] = info.get("comissao_conclusiva", "")
        linha["despacho_data"] = info.get("despacho_data", "")
        linha["despacho_texto"] = info.get("despacho_texto", "")
        linha["comissoes_despacho"] = "; ".join(info.get("comissoes", []))
        linha["comissoes_despacho_nomes"] = "; ".join(
            info.get("comissoes_nomes", [])
        )
        linha["comissao_marcada"] = info.get("marcada", "")

    contagem_categorias, detalhe_categorias = analisar_categorias_pl(
        linhas, ementas, mapa_categorias, conjuntos_categorias
    )

    rf = [l for l in linhas if l["classificacao"] == "Redação Final"]
    rf_por_tipo = collections.Counter(l["tipo"] for l in rf)

    def resumo_de(linhas_alvo: list[dict]) -> dict:
        normais_alvo = [l for l in linhas_alvo if l["classificacao"] == "Entrada"]
        rf_alvo = [l for l in linhas_alvo if l["classificacao"] == "Redação Final"]
        return {
            "entradas": len(normais_alvo),
            "redacoes_finais": len(rf_alvo),
            "total_entradas": len(linhas_alvo),
            "proposicoes_com_entrada": len({l["id_documento"] for l in linhas_alvo}),
            "proposicoes_com_redacao_final": len(
                {l["id_documento"] for l in rf_alvo}
            ),
            "entradas_conclusivas": sum(
                1 for l in normais_alvo if l["conclusivo"] == "C"
            ),
            "entradas_nao_conclusivas": sum(
                1 for l in normais_alvo if l["conclusivo"] == "NC"
            ),
        }

    print(f"\n=== ENTRADAS NA {sigla} EM {ano} ===")
    cabecalho = (
        f"{'Tipo':<62}{'Entradas':>9}{'Red. Final':>11}{'Total':>8}"
        f"{'Propos.':>9}{'Concl.':>8}{'Nao concl.':>11}"
    )
    print(cabecalho)
    print("-" * len(cabecalho))
    for tipo in ORDEM_TIPOS:
        r = resumo_de([l for l in linhas if l["tipo"] == tipo])
        print(
            f"{tipo:<62}{mil(r['entradas']):>9}{mil(r['redacoes_finais']):>11}"
            f"{mil(r['total_entradas']):>8}{mil(r['proposicoes_com_entrada']):>9}"
            f"{mil(r['entradas_conclusivas']):>8}"
            f"{mil(r['entradas_nao_conclusivas']):>11}"
        )
        if tipo == "PL":
            for c in contagem_categorias:
                print(
                    f"  {c['categoria']:<60}{mil(c['entradas']):>9}"
                    f"{mil(c['redacoes_finais']):>11}{mil(c['total_entradas']):>8}"
                    f"{mil(c['proposicoes_com_entrada']):>9}"
                    f"{mil(c['entradas_conclusivas']):>8}"
                    f"{mil(c['entradas_nao_conclusivas']):>11}"
                )
    print("-" * len(cabecalho))
    total = resumo_de(linhas)
    print(
        f"{'TOTAL':<62}{mil(total['entradas']):>9}{mil(total['redacoes_finais']):>11}"
        f"{mil(total['total_entradas']):>8}{mil(total['proposicoes_com_entrada']):>9}"
        f"{mil(total['entradas_conclusivas']):>8}"
        f"{mil(total['entradas_nao_conclusivas']):>11}"
    )
    print(
        "\nObs.: Redações Finais são sempre NC (regra 4) e estão na coluna "
        "'Red. Final'; 'Concl.'/'Nao concl.' contam apenas entradas normais."
    )

    print(f"\n=== REDAÇÕES FINAIS POR TIPO ({len(rf)}) ===")
    for tipo in ORDEM_TIPOS:
        print(f"{tipo:<12}{mil(rf_por_tipo[tipo]):>6}")

    print(f"\n=== DETALHE DAS REDAÇÕES FINAIS ({len(rf)}) ===")
    for l in sorted(
        rf,
        key=lambda x: (ORDEM_TIPOS.index(x["tipo"]), x["data_iso"], x["id_documento"]),
    ):
        print(
            f"{l['tipo']:<5} {l['numero_ano']:>10s} | {data_br(l['data_iso'])} | "
            f"id {l['id_documento']} | idTramitacao {l['id_tramitacao']}"
        )
        print(f"      entrada: {l['texto_tramitacao']}")
        print(
            f"      aprovacao anterior: {data_br(l['aprovacao_data'])} | "
            f"{l['aprovacao_texto'][:150]}"
        )

    contagem_pl_ementas, detalhe_pl_ementas = analisar_pl_ementas(linhas, ementas)

    print(f"\n=== DETALHAMENTO DOS PLs POR EMENTA ({ano}) ===")
    print(
        f"{'Recorte':<42}{'Propos.':>9}{'Entradas':>10}"
        f"{'Red. Final':>12}{'Total':>8}"
    )
    print("-" * 81)
    for c in contagem_pl_ementas:
        print(
            f"{c['recorte']:<42}{mil(c['proposicoes']):>9}{mil(c['entradas']):>10}"
            f"{mil(c['redacoes_finais']):>12}{mil(c['total_entradas']):>8}"
        )

    # Nomes dos arquivos de saída (slug = sigla_ano).
    csv_entradas = DADOS_DIR / f"entradas_{slug}_novos_criterios.csv"
    csv_rf = DADOS_DIR / f"redacoes_finais_{slug}.csv"
    csv_resumo = DADOS_DIR / f"contagem_entradas_{slug}_novos_criterios.csv"
    csv_pl_ementas = DADOS_DIR / f"pl_ementas_{slug}.csv"
    csv_contagem_pl_ementas = DADOS_DIR / f"contagem_pl_ementas_{slug}.csv"
    csv_conclusivo = DADOS_DIR / f"conclusivo_entradas_{slug}.csv"
    csv_pl_categorias = DADOS_DIR / f"pl_categorias_{slug}.csv"
    csv_contagem_pl_categorias = DADOS_DIR / f"contagem_pl_categorias_{slug}.csv"

    campos = [
        "id_documento",
        "tipo",
        "tipo_processo",
        "numero_ano",
        "data_entrada",
        "id_tramitacao",
        "texto_tramitacao",
        "classificacao",
        "qtd_entradas_ano",
        "aprovacao_data",
        "aprovacao_id_tramitacao",
        "aprovacao_texto",
        "conclusivo",
        "motivo_conclusivo",
        "comissao_conclusiva",
    ]
    linhas_csv = []
    for l in sorted(
        linhas,
        key=lambda x: (
            ORDEM_TIPOS.index(x["tipo"]),
            x["data_iso"],
            x["id_documento"],
            x["id_tramitacao"],
        ),
    ):
        linhas_csv.append(
            {
                "id_documento": l["id_documento"],
                "tipo": l["tipo"],
                "tipo_processo": l.get("tipo_processo", ""),
                "numero_ano": l["numero_ano"],
                "data_entrada": data_br(l["data_iso"]),
                "id_tramitacao": l["id_tramitacao"],
                "texto_tramitacao": l["texto_tramitacao"],
                "classificacao": l["classificacao"],
                "qtd_entradas_ano": l["qtd_entradas_ano"],
                "aprovacao_data": (
                    data_br(l["aprovacao_data"]) if l["aprovacao_data"] else ""
                ),
                "aprovacao_id_tramitacao": l["aprovacao_id_tramitacao"],
                "aprovacao_texto": l["aprovacao_texto"],
                "conclusivo": l["conclusivo"],
                "motivo_conclusivo": l["motivo_conclusivo"],
                "comissao_conclusiva": l["comissao_conclusiva"],
            }
        )
    gravar_csv(csv_entradas, campos, linhas_csv)
    gravar_csv(
        csv_rf,
        campos,
        [l for l in linhas_csv if l["classificacao"] == "Redação Final"],
    )

    resumo = []
    for tipo in ORDEM_TIPOS:
        r = resumo_de([l for l in linhas if l["tipo"] == tipo])
        resumo.append({"tipo": tipo, **r})
        if tipo == "PL":
            for c in contagem_categorias:
                resumo.append(
                    {
                        "tipo": c["categoria"],
                        "entradas": c["entradas"],
                        "redacoes_finais": c["redacoes_finais"],
                        "total_entradas": c["total_entradas"],
                        "proposicoes_com_entrada": c["proposicoes_com_entrada"],
                        "proposicoes_com_redacao_final": c[
                            "proposicoes_com_redacao_final"
                        ],
                        "entradas_conclusivas": c["entradas_conclusivas"],
                        "entradas_nao_conclusivas": c["entradas_nao_conclusivas"],
                    }
                )
    resumo.append({"tipo": "Total", **resumo_de(linhas)})
    gravar_csv(
        csv_resumo,
        [
            "tipo",
            "entradas",
            "redacoes_finais",
            "total_entradas",
            "proposicoes_com_entrada",
            "proposicoes_com_redacao_final",
            "entradas_conclusivas",
            "entradas_nao_conclusivas",
        ],
        resumo,
    )

    gravar_csv(
        csv_pl_ementas,
        [
            "id_documento",
            "tipo",
            "numero_ano",
            "recorte",
            "ementa",
            "entradas",
            "redacoes_finais",
            "total_entradas",
            "datas_entrada",
        ],
        detalhe_pl_ementas,
    )
    gravar_csv(
        csv_contagem_pl_ementas,
        ["recorte", "proposicoes", "entradas", "redacoes_finais", "total_entradas"],
        contagem_pl_ementas,
    )

    linhas_conclusivo = []
    for l in sorted(
        linhas,
        key=lambda x: (
            ORDEM_TIPOS.index(x["tipo"]),
            x["data_iso"],
            x["id_documento"],
            x["id_tramitacao"],
        ),
    ):
        linhas_conclusivo.append(
            {
                "id_documento": l["id_documento"],
                "tipo": l["tipo"],
                "tipo_processo": l.get("tipo_processo", ""),
                "numero_ano": l["numero_ano"],
                "data_entrada": data_br(l["data_iso"]),
                "id_tramitacao": l["id_tramitacao"],
                "classificacao": l["classificacao"],
                "conclusivo": l["conclusivo"],
                "motivo_conclusivo": l["motivo_conclusivo"],
                "comissao_conclusiva": l["comissao_conclusiva"],
                "despacho_data": (
                    data_br(l["despacho_data"]) if l["despacho_data"] else ""
                ),
                "despacho_texto": l["despacho_texto"],
                "comissoes_despacho": l["comissoes_despacho"],
                "comissoes_despacho_nomes": l["comissoes_despacho_nomes"],
                "comissao_marcada": l["comissao_marcada"],
            }
        )
    gravar_csv(
        csv_conclusivo,
        [
            "id_documento",
            "tipo",
            "tipo_processo",
            "numero_ano",
            "data_entrada",
            "id_tramitacao",
            "classificacao",
            "conclusivo",
            "motivo_conclusivo",
            "comissao_conclusiva",
            "despacho_data",
            "despacho_texto",
            "comissoes_despacho",
            "comissoes_despacho_nomes",
            "comissao_marcada",
        ],
        linhas_conclusivo,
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
            "entradas",
            "redacoes_finais",
            "total_entradas",
            "conclusivo",
            "motivo_conclusivo",
            "comissao_conclusiva",
            "datas_entrada",
        ],
        detalhe_categorias,
    )
    gravar_csv(
        csv_contagem_pl_categorias,
        [
            "categoria",
            "proposicoes",
            "entradas",
            "redacoes_finais",
            "total_entradas",
            "proposicoes_com_entrada",
            "proposicoes_com_redacao_final",
            "entradas_conclusivas",
            "entradas_nao_conclusivas",
        ],
        contagem_categorias,
    )

    html_relatorio = DADOS_DIR / f"{slug}_relatorio.html"
    if args.relatorio:
        print("\nGerando relatorio HTML com o detalhe de cada numero...")
        gerar_relatorio_html(
            html_relatorio,
            sigla=sigla,
            nome=nome,
            ano=ano,
            linhas=linhas,
            ementas=ementas,
            contagem_categorias=contagem_categorias,
            mapa_categorias=mapa_categorias,
            explicacoes_categorias=explicacoes_categorias,
            contagem_pl_ementas=contagem_pl_ementas,
            alvos=alvos,
        )
        print(f"Relatorio HTML: {html_relatorio}")

    arquivos_indice = {
        "relatorio_html": html_relatorio.name if html_relatorio.exists() else "",
        "csv_resumo": csv_resumo.name if csv_resumo.exists() else "",
        "csv_entradas": csv_entradas.name if csv_entradas.exists() else "",
        "csv_conclusivo": csv_conclusivo.name if csv_conclusivo.exists() else "",
        "csv_redacoes_finais": csv_rf.name if csv_rf.exists() else "",
        "csv_pl_categorias": (
            csv_pl_categorias.name if csv_pl_categorias.exists() else ""
        ),
    }
    indice = atualizar_indice_relatorios(
        sigla=sigla,
        nome=nome,
        ano=ano,
        resumo=resumo,
        rf_por_tipo={tipo: rf_por_tipo.get(tipo, 0) for tipo in ORDEM_TIPOS},
        arquivos=arquivos_indice,
    )
    print(f"\nIndice da intranet: {indice}")

    print(f"\nCSV completo: {csv_entradas}")
    print(f"CSV de redacoes finais: {csv_rf}")
    print(f"CSV-resumo: {csv_resumo}")
    print(f"CSV de PLs por ementa: {csv_pl_ementas}")
    print(f"CSV de contagem por ementa: {csv_contagem_pl_ementas}")
    print(f"CSV de conclusividade: {csv_conclusivo}")
    print(f"CSV de categorias de PL: {csv_pl_categorias}")
    print(f"CSV de contagem das categorias de PL: {csv_contagem_pl_categorias}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
