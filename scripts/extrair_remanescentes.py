#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Remanescentes de anos anteriores por comissão.

Lista proposituras que entraram (ou reentraram) em uma comissão em ano menor
que o ano selecionado e que, no início do ano selecionado, continuavam sem
registro de saída da comissão. É o "passivo" que a comissão carrega de anos
anteriores.

Uso:
    python scripts/extrair_remanescentes.py --comissao CCJR --ano 2026

Regra de permanência (snapshot no início do ano):
    - a propositura tem Entrada/Reentrada na comissão antes de 1º de janeiro
      do ano selecionado;
    - nenhuma saída reconhecida ocorreu entre a entrada e o início do ano.
      Saídas dentro do ano selecionado não removem a propositura: ela ainda
      era remanescente quando o ano começou.

Saída reconhecida = união das regras de conferir_saidas_comissao
(parecer/resultado da comissão em deliberacoes-comissoes.xml) com as de
extrair_saidas_sem_parecer (parecer, Quadro 5a, Quadro 5b e Quadro 6 em
tramitacao.xml). Nenhuma regra dos dois scripts é reimplementada aqui: as
funções e expressões são importadas deles.

Regras adicionais que valem SÓ neste relatório:
    - entrada em outra comissão depois da entrada nesta comissão (cobre
      falhas de registro de saída em sistemas antigos);
    - anexação/juntada da propositura (ex.: "Anexado ao projeto de lei ...",
      "Junte-se ESTE Projeto de Lei ao Projeto de Lei ..."): a propositura
      anexada não é remanescente;
    - inclusão/constância na Ordem do Dia depois da entrada
      ("Incluído na Ordem do Dia", "CONSTANDO NA ORDEM DO DIA"): a
      propositura saiu da comissão sem parecer;
    - "Aprovado no congresso de comissões ..." e
      "Aprovado na reunião conjunta ..." contam como saída com parecer.

Fontes:
    dados_abertos/tramitacao.xml
    dados_abertos/deliberacoes-comissoes.xml
    dados_abertos/reunioes-comissoes.xml
    dados_abertos/comissoes-permanentes.xml
    dados_abertos/proposituras.xml
    dados_abertos/palavras-chave.xml
    dados_abertos/palavras-chave-processo.xml

Gera:
    dados_abertos/remanescentes_<sigla>_<ano>.csv
    dados_abertos/<sigla>_<ano>_remanescentes_relatorio.html
    dados_abertos/remanescentes_comissoes.json   (índice da intranet)
"""

from __future__ import annotations

import argparse
import collections
import csv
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

import conferir_entradas_comissao as entradas  # noqa: E402
import conferir_saidas_comissao as saidas  # noqa: E402
import extrair_saidas_sem_parecer as sem_parecer  # noqa: E402

PROPOSITURAS_XML = DADOS_DIR / "proposituras.xml"
TRAMITACOES_XML = DADOS_DIR / "tramitacao.xml"
COMISSOES_XML = DADOS_DIR / "comissoes-permanentes.xml"
REUNIOES_XML = DADOS_DIR / "reunioes-comissoes.xml"
DELIBERACOES_XML = DADOS_DIR / "deliberacoes-comissoes.xml"
PALAVRAS_CHAVE_XML = DADOS_DIR / "palavras-chave.xml"
PALAVRAS_CHAVE_PROCESSO_XML = DADOS_DIR / "palavras-chave-processo.xml"
INDICE_RELATORIOS = DADOS_DIR / "remanescentes_comissoes.json"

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
ESTILO_RELATORIO = entradas.ESTILO_RELATORIO

normalizar = entradas.normalizar
chave_busca = entradas.chave_busca
mil = entradas.mil
data_br = entradas.data_br

# Ordem do Dia: além da forma usada em Saídas Sem Parecer, o ALESP registra
# "CONSTANDO NA ORDEM DO DIA" e "Nª Sessão Ordinária - incluído na Ordem do Dia".
RE_ORDEM_DIA = re.compile(
    r"\b(?:const[ãa]ndo|inclu[íi]d[oa]s?)\s+na\s+ordem\s+do\s+dia\b",
    re.IGNORECASE,
)

# Formas de aprovação/rejeição colegiada que a detecção de Saídas não cobre:
# "Aprovado no congresso de comissões ..." e "Aprovado na reunião conjunta das
# Comissões ... o voto do relator ..., favorável". São regras próprias deste
# relatório.
RE_CONGRESSO_COMISSOES = re.compile(
    r"\b(?:aprovad[oa]s?|rejeitad[oa]s?)\b.{0,120}\bcongresso\s+de\s+comiss[õo]es\b",
    re.IGNORECASE,
)
RE_REUNIAO_CONJUNTA = re.compile(
    r"\b(?:aprovad[oa]s?|rejeitad[oa]s?)\b.{0,120}\breuni[ãa]o\s+conjunta\b",
    re.IGNORECASE,
)

CAMPOS_CSV = [
    "id_documento",
    "numero_ano",
    "tipo",
    "subtipo_pl",
    "regime_nc_c",
    "motivo_conclusivo",
    "data_entrada_comissao",
    "texto_entrada",
    "anos_remanescentes",
    "ementa",
]


def limpar_texto(texto: str) -> str:
    return re.sub(r"\s+", " ", (texto or "").strip())


def evento_de_saida(texto: str) -> bool:
    """Saída pelas regras dos dois scripts ou pelas formas colegiadas extras."""
    if sem_parecer.classificar_evento_ciclo(texto):
        return True
    low = normalizar(texto)
    return bool(
        RE_CONGRESSO_COMISSOES.search(low) or RE_REUNIAO_CONJUNTA.search(low)
    )


def inicio_do_ano(ano: str) -> str:
    return f"{int(ano):04d}-01-01"


# ---------------------------------------------------------------------------
# Leitura de tramitacao.xml
# ---------------------------------------------------------------------------


def coletar_ids_com_entrada(
    caminho: Path, alvos: set[str], inicio_iso: str
) -> set[str]:
    """Primeira varredura: ids com Entrada/Reentrada na comissão antes do ano."""
    ids: set[str] = set()
    with open(caminho, "rb") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "tramitacao":
                continue
            try:
                data = (elem.findtext("data") or "").strip()[:10]
                if not data or data >= inicio_iso:
                    continue
                id_documento = (elem.findtext("idProcesso") or "").strip()
                if not id_documento:
                    continue
                texto = limpar_texto(elem.findtext("descricao") or "")
                if chave_busca(texto) in alvos:
                    ids.add(id_documento)
            finally:
                elem.clear()
    return ids


def coletar_eventos(
    caminho: Path,
    ids: set[str],
    comissoes: dict[str, dict[str, str]],
    inicio_iso: str,
) -> dict[str, list[tuple]]:
    """Segunda varredura: eventos relevantes antes do ano, por propositura.

    Cada evento é (data, id_tramitacao, tipo, sigla, texto), com tipo em
    entrada / saida / ordem_dia / veto.
    """
    eventos: dict[str, list[tuple]] = collections.defaultdict(list)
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
                data = (elem.findtext("data") or "").strip()[:10]
                if not data or data >= inicio_iso:
                    continue
                texto = limpar_texto(elem.findtext("descricao") or "")
                low = normalizar(texto)
                id_tramitacao = (elem.findtext("idTramitacao") or "").strip()
                sigla_entrada = saidas.evento_comissao_entrada(texto, comissoes)
                if sigla_entrada:
                    eventos[id_documento].append(
                        (data, id_tramitacao, "entrada", sigla_entrada, texto)
                    )
                if evento_de_saida(texto):
                    eventos[id_documento].append(
                        (data, id_tramitacao, "saida", "", texto)
                    )
                if RE_ORDEM_DIA.search(low):
                    eventos[id_documento].append(
                        (data, id_tramitacao, "ordem_dia", "", texto)
                    )
                if sem_parecer.RE_ANEXACAO.search(low):
                    eventos[id_documento].append(
                        (data, id_tramitacao, "anexacao", "", texto)
                    )
            finally:
                elem.clear()
    for lista in eventos.values():
        lista.sort(key=lambda ev: (ev[0], ev[1]))
    return dict(eventos)


def ultima_entrada_sigla(eventos: list[tuple], data_limite: str) -> str:
    sigla = ""
    for ev in eventos:
        if ev[0] >= data_limite:
            break
        if ev[2] == "entrada":
            sigla = ev[3]
    return sigla


def coletar_saidas_deliberacoes(
    caminho: Path,
    reunioes: dict[str, list[dict[str, str]]],
    id_comissao: str,
    sigla: str,
    ids: set[str],
    eventos: dict[str, list[tuple]],
    inicio_iso: str,
) -> dict[str, list[tuple]]:
    """Saídas de conferir_saidas_comissao atribuídas a esta comissão."""
    ids_reuniao = saidas.ids_reuniao_da_comissao(reunioes, id_comissao)
    if not ids_reuniao or not ids:
        return {}
    por_id: dict[str, list[tuple]] = collections.defaultdict(list)
    with open(caminho, "rb") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "reuniaoDeliberacao":
                continue
            try:
                id_reuniao = (elem.findtext("idReuniao") or "").strip()
                if id_reuniao not in ids_reuniao:
                    continue
                data = (elem.findtext("dtReuniao") or "").strip()[:10]
                if not data or data >= inicio_iso:
                    continue
                id_documento = (elem.findtext("idProcesso") or "").strip()
                if id_documento not in ids:
                    continue
                texto = limpar_texto(elem.findtext("deliberacao") or "")
                low = normalizar(texto)
                rejeitado_voto = saidas.registro_rejeitado_voto(
                    texto
                ) and not saidas.RE_CONCEDIDA_VISTA.search(low)
                if not (saidas.saida_de_parecer(texto) or rejeitado_voto):
                    continue
                conjunta = len(saidas.ids_comissao_da_reuniao(reunioes, id_reuniao)) > 1
                if conjunta:
                    dono = ultima_entrada_sigla(eventos.get(id_documento, []), data)
                    if dono != sigla:
                        continue
                por_id[id_documento].append((data, "", "saida", "", texto))
            finally:
                elem.clear()
    return dict(por_id)


# ---------------------------------------------------------------------------
# Avaliação do ciclo aberto no início do ano
# ---------------------------------------------------------------------------


def avaliar_abertos(
    eventos: dict[str, list[tuple]],
    sigla: str,
) -> dict[str, dict]:
    """Ciclos de entrada na comissão ainda abertos no início do ano."""
    abertos: dict[str, dict] = {}
    for id_documento, lista in eventos.items():
        aberto: dict | None = None
        for data, id_tramitacao, tipo, valor, texto in lista:
            if aberto is None:
                if tipo == "entrada" and valor == sigla:
                    aberto = {
                        "data_entrada": data,
                        "id_tramitacao": id_tramitacao,
                        "texto_entrada": texto,
                    }
                continue
            # Encerram o ciclo na comissão:
            # - saída reconhecida;
            # - anexação/juntada (regra própria deste relatório);
            # - entrada em OUTRA comissão (regra própria deste relatório,
            #   para cobrir falhas de registro em sistemas antigos);
            # - inclusão/constância na Ordem do Dia (regra própria deste
            #   relatório: a propositura saiu da comissão sem parecer).
            if tipo in {"saida", "anexacao", "ordem_dia"}:
                aberto = None
            elif tipo == "entrada" and valor != sigla:
                aberto = None
        if aberto is not None:
            abertos[id_documento] = aberto
    return abertos


# ---------------------------------------------------------------------------
# Tabela e totais
# ---------------------------------------------------------------------------


def construir_tabela(linhas: list[dict]) -> list[dict]:
    """Linhas por tipo (PL subdividido), com o ano de entrada mais antigo."""
    por_chave: dict[tuple[str, str], dict] = collections.defaultdict(
        lambda: {"total": 0, "nc": 0, "c": 0, "mais_antiga": ""}
    )
    for linha in linhas:
        tipo = linha.get("tipo") or "(sem tipo)"
        chaves = [(tipo, "")]
        if tipo == "PL":
            chaves.append((tipo, linha.get("subtipo_pl") or CATEGORIA_OUTROS))
        regime = "C" if linha.get("regime_nc_c") == "C" else "NC"
        for chave in chaves:
            item = por_chave[chave]
            item["total"] += 1
            item[regime.lower()] += 1
            ano = (linha.get("data_entrada_comissao") or "")[:4]
            if ano and (not item["mais_antiga"] or ano < item["mais_antiga"]):
                item["mais_antiga"] = ano

    extras = sorted(
        subtipo
        for tipo, subtipo in por_chave
        if tipo == "PL" and subtipo and subtipo not in CATEGORIAS_PL
    )

    def registro(rotulo: str, chave: tuple[str, str], *, sub: bool = False) -> dict:
        item = por_chave.get(chave, {"total": 0, "nc": 0, "c": 0, "mais_antiga": ""})
        return {
            "rotulo": rotulo,
            "tipo": chave[0],
            "subtipo_pl": chave[1],
            "sub": sub,
            "total": int(item["total"]),
            "nc": int(item["nc"]),
            "c": int(item["c"]),
            "mais_antiga": item["mais_antiga"],
        }

    tabela: list[dict] = []
    for tipo in ORDEM_TIPOS:
        tabela.append(registro(tipo, (tipo, "")))
        if tipo == "PL":
            for categoria in CATEGORIAS_PL + extras:
                tabela.append(
                    registro(categoria.replace("PL - ", ""), (tipo, categoria), sub=True)
                )
    total = len(linhas)
    mais_antiga = min(
        (linha.get("data_entrada_comissao") or "")[:4]
        for linha in linhas
        if linha.get("data_entrada_comissao")
    ) if linhas else ""
    tabela.append(
        {
            "rotulo": "TOTAL",
            "tipo": "Total",
            "subtipo_pl": "",
            "sub": False,
            "total": total,
            "nc": sum(1 for linha in linhas if linha.get("regime_nc_c") != "C"),
            "c": sum(1 for linha in linhas if linha.get("regime_nc_c") == "C"),
            "mais_antiga": mais_antiga,
        }
    )
    return tabela


def calcular_totais(linhas: list[dict]) -> dict:
    anos = collections.Counter(
        (linha.get("data_entrada_comissao") or "")[:4]
        for linha in linhas
        if linha.get("data_entrada_comissao")
    )
    return {
        "remanescentes": len(linhas),
        "proposicoes": len({linha["id_documento"] for linha in linhas}),
        "tipos": len({linha.get("tipo") for linha in linhas if linha.get("tipo")}),
        "remanescentes_conclusivas": sum(
            1 for linha in linhas if linha.get("regime_nc_c") == "C"
        ),
        "remanescentes_nao_conclusivas": sum(
            1 for linha in linhas if linha.get("regime_nc_c") != "C"
        ),
        "mais_antiga": min(anos) if anos else "",
        "por_ano_entrada": dict(sorted(anos.items())),
    }


# ---------------------------------------------------------------------------
# Saída: CSV, HTML e índice
# ---------------------------------------------------------------------------


def gravar_csv(caminho: Path, linhas: list[dict]) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    with open(caminho, "w", encoding="utf-8-sig", newline="") as fh:
        escritor = csv.DictWriter(fh, fieldnames=CAMPOS_CSV, delimiter=";")
        escritor.writeheader()
        for linha in linhas:
            escritor.writerow({campo: linha.get(campo, "") for campo in CAMPOS_CSV})


def _truncar_texto(texto: str, limite: int) -> str:
    limpo = limpar_texto(texto)
    if len(limpo) <= limite:
        return limpo
    return limpo[:limite].rstrip() + "…"


def _link_proposicao(linha: dict) -> str:
    """Tipo + número/ano (ex.: PL 1264/2009), com o subtipo do PL abaixo."""
    url = entradas.url_proposicao_alesp(linha.get("id_documento", ""))
    tipo = (linha.get("tipo") or "").strip()
    numero = (linha.get("numero_ano") or "").strip()
    rotulo = " ".join(parte for parte in (tipo, numero) if parte)
    if not rotulo:
        rotulo = linha.get("id_documento") or ""
    html = f'<a href="{escape(url, quote=True)}" target="_blank" rel="noopener">{escape(rotulo)}</a>'
    if tipo == "PL" and linha.get("subtipo_pl"):
        html += f"<br><small>{escape(linha['subtipo_pl'])}</small>"
    return html


def _tramitacoes_html(historico: dict[str, list[dict]], id_documento: str) -> str:
    """Última tramitação visível; ao expandir, todas, com 'Exibir menos'."""
    eventos = historico.get(id_documento) or []
    if not eventos:
        return "<small>Sem tramitação registrada.</small>"
    ultima = eventos[-1]
    resumo = (
        f"{escape(data_br(ultima.get('data', '')))} - "
        f"{escape(_truncar_texto(ultima.get('texto', ''), 300))}"
    )
    # Da tramitação mais recente para a mais antiga.
    itens = "".join(
        f"<li>{escape(data_br(ev.get('data', '')))} - "
        f"{escape(_truncar_texto(ev.get('texto', ''), 400))}</li>"
        for ev in reversed(eventos)
    )
    return (
        '<details class="tramitacoes">'
        f"<summary>{resumo}</summary>"
        f"<ol>{itens}</ol>"
        '<a href="#" class="exibir-menos" onclick="this.closest(\'details\')'
        '.removeAttribute(\'open\'); return false;">Exibir menos</a>'
        "</details>"
    )


def _tabela_resumo(tabela: list[dict]) -> str:
    corpo = []
    for linha in tabela:
        classe = ' class="sub"' if linha.get("sub") else ""
        corpo.append(
            f"<tr{classe}><td>{escape(linha['rotulo'])}</td>"
            f"<td class=\"num\">{mil(linha.get('nc', 0))}</td>"
            f"<td class=\"num\">{mil(linha.get('c', 0))}</td>"
            f"<td class=\"num\">{mil(linha['total'])}</td>"
            f"<td class=\"num\">{escape(linha['mais_antiga'] or '')}</td></tr>"
        )
    return (
        "<table><thead><tr><th>Tipo / categoria</th>"
        "<th class=\"num\">NC</th><th class=\"num\">C</th>"
        "<th class=\"num\">Remanescentes</th>"
        "<th class=\"num\">Entrada mais antiga</th></tr></thead>"
        "<tbody>" + "".join(corpo) + "</tbody></table>"
    )


def _tabela_detalhe(
    linhas: list[dict], historico: dict[str, list[dict]] | None = None
) -> str:
    historico = historico or {}
    corpo = []
    for linha in sorted(
        linhas,
        key=lambda l: (l.get("data_entrada_comissao") or "", l.get("numero_ano") or ""),
    ):
        anos = linha.get("anos_remanescentes")
        entrada = escape(data_br(linha.get("data_entrada_comissao", "")))
        if anos not in (None, ""):
            entrada += f" ({mil(anos)} {'ano' if int(anos) == 1 else 'anos'})"
        regime = "C" if linha.get("regime_nc_c") == "C" else "NC"
        motivo = linha.get("motivo_conclusivo") or ""
        regime_html = (
            f'<span class="pilula" title="{escape(motivo, quote=True)}">{regime}</span>'
        )
        corpo.append(
            "<tr>"
            f"<td>{_link_proposicao(linha)}</td>"
            f"<td>{escape(linha.get('ementa', ''))}</td>"
            f"<td>{entrada} {regime_html}</td>"
            f"<td>{_tramitacoes_html(historico, linha.get('id_documento', ''))}</td>"
            "</tr>"
        )
    return (
        "<table><thead><tr><th>Propositura</th><th>Ementa</th>"
        "<th>Entrada</th><th>Tramitações</th></tr></thead>"
        "<tbody>" + "".join(corpo) + "</tbody></table>"
    )


def renderizar_html(
    *,
    sigla: str,
    nome: str,
    ano: str,
    linhas: list[dict],
    tabela: list[dict],
    totais: dict,
    gerado_em: str,
    historico: dict[str, list[dict]] | None = None,
) -> str:
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Remanescentes de anos anteriores - {escape(sigla)} {escape(ano)}</title>
<style>{ESTILO_RELATORIO}</style>
<style>
details.tramitacoes summary {{ cursor: pointer; }}
details.tramitacoes ol {{ margin: 0.5rem 0 0.25rem 1.25rem; padding: 0; }}
details.tramitacoes li {{ margin-bottom: 0.35rem; }}
details.tramitacoes .exibir-menos {{ font-size: 0.9em; }}
</style>
</head>
<body>
<h1>Remanescentes de anos anteriores</h1>
<p><strong>{escape(sigla)}</strong> - {escape(nome)} - ano de referência <strong>{escape(ano)}</strong>.</p>
<p>Proposituras que já estavam na comissão em 1º de janeiro de {escape(ano)}, sem saída reconhecida até essa data.
Saídas durante {escape(ano)} não removem a propositura deste extrato. Critério = união das regras de
<code>conferir_saidas_comissao.py</code> e <code>extrair_saidas_sem_parecer.py</code>.</p>
<p><strong>Remanescentes:</strong> {mil(totais['remanescentes'])} &middot;
<strong>Conclusivas (C):</strong> {mil(totais.get('remanescentes_conclusivas', 0))} &middot;
<strong>Não conclusivas (NC):</strong> {mil(totais.get('remanescentes_nao_conclusivas', 0))} &middot;
<strong>Proposituras distintas:</strong> {mil(totais['proposicoes'])} &middot;
<strong>Entrada mais antiga:</strong> {escape(totais['mais_antiga'] or '-')} &middot;
<strong>Gerado em:</strong> {escape(gerado_em)}</p>
<h2>Quantitativos por tipo</h2>
{_tabela_resumo(tabela)}
<h2>Detalhamento</h2>
{_tabela_detalhe(linhas, historico)}
</body>
</html>
"""


def _slug(texto: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", (texto or "").lower()).strip("_")


def atualizar_indice(
    *,
    sigla: str,
    nome: str,
    ano: str,
    totais: dict,
    tabela: list[dict],
    arquivos: dict[str, str],
) -> Path:
    indice: dict = {}
    if INDICE_RELATORIOS.exists():
        try:
            indice = json.loads(INDICE_RELATORIOS.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            indice = {}
    if not isinstance(indice, dict):
        indice = {}
    fonte = entradas.metadados_fonte()
    dados_obtidos = (fonte["arquivos"].get("tramitacao.xml") or {}).get("obtido_em", "")
    relatorio = {
        "sigla": sigla,
        "nome": nome,
        "ano": int(ano),
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "dados_obtidos_em": dados_obtidos,
        "totais": totais,
        "tabela": tabela,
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


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Remanescentes de anos anteriores por comissão e ano."
    )
    parser.add_argument("--comissao", required=True, help="Sigla ou nome da comissão.")
    parser.add_argument("--ano", required=True, help="Ano de referência (ex.: 2026).")
    args = parser.parse_args()

    for caminho in (TRAMITACOES_XML, COMISSOES_XML, PROPOSITURAS_XML):
        if not caminho.exists():
            print(f"Arquivo não encontrado: {caminho}")
            print("Rode antes: python scripts/baixar_dados_abertos.py")
            return 1

    ano = str(int(args.ano))
    inicio_iso = inicio_do_ano(ano)
    comissoes = saidas.carregar_comissoes_por_id(COMISSOES_XML)
    registro = saidas.comissao_por_sigla_ou_nome(comissoes, args.comissao)
    sigla = registro["sigla"].upper()
    nome = registro["nome"]
    id_comissao = registro["id_comissao"]
    alvos = entradas.montar_alvos(sigla, nome)

    print(f"Comissão: {sigla} - {nome}")
    print(f"Ano de referência: {ano} (snapshot em {inicio_iso})")
    print("Lendo proposituras...")
    proposituras, ementas, _total = entradas.indexar_proposituras(PROPOSITURAS_XML)

    print("Localizando entradas na comissão antes do ano...")
    ids = coletar_ids_com_entrada(TRAMITACOES_XML, alvos, inicio_iso)
    print(f"  {mil(len(ids))} propositura(s) com entrada anterior")

    print("Lendo eventos relevantes da tramitação...")
    eventos = coletar_eventos(TRAMITACOES_XML, ids, comissoes, inicio_iso)

    if REUNIOES_XML.exists() and DELIBERACOES_XML.exists():
        print("Cruzando saídas das deliberações da comissão...")
        reunioes = saidas.carregar_reunioes(REUNIOES_XML)
        por_id = coletar_saidas_deliberacoes(
            DELIBERACOES_XML,
            reunioes,
            id_comissao,
            sigla,
            ids,
            eventos,
            inicio_iso,
        )
        for id_documento, lista in por_id.items():
            eventos.setdefault(id_documento, []).extend(lista)
        for lista in eventos.values():
            lista.sort(key=lambda ev: (ev[0], ev[1]))

    abertos = avaliar_abertos(eventos, sigla)

    print("Montando extrato...")
    linhas: list[dict] = []
    for id_documento, info in abertos.items():
        tipo, nro, ano_prop = proposituras.get(id_documento, ("", "", ""))
        if tipo not in ORDEM_TIPOS:
            tipo = "Processos"
        numero_ano = f"{nro}/{ano_prop}" if nro else ""
        data_entrada = info["data_entrada"]
        try:
            anos_remanescentes = int(ano) - int(data_entrada[:4])
        except ValueError:
            anos_remanescentes = 0
        linhas.append(
            {
                "id_documento": id_documento,
                "numero_ano": numero_ano,
                "tipo": tipo,
                "subtipo_pl": "",
                "data_entrada_comissao": data_entrada,
                "texto_entrada": info["texto_entrada"],
                "anos_remanescentes": anos_remanescentes,
                "ementa": ementas.get(id_documento, ""),
            }
        )

    ids_pl = {l["id_documento"] for l in linhas if l["tipo"] == "PL"}
    categorias: dict[str, str] = {}
    if ids_pl:
        print(f"Classificando {mil(len(ids_pl))} PL(s) por categoria...")
        categorias = sem_parecer.categorias_por_proposicao(ids_pl, ementas)
        for linha in linhas:
            if linha["tipo"] == "PL":
                linha["subtipo_pl"] = categorias.get(
                    linha["id_documento"], CATEGORIA_OUTROS
                )

    print("Carregando as tramitações completas para o detalhamento...")
    historico = sem_parecer.coletar_historico_streaming(
        TRAMITACOES_XML, {linha["id_documento"] for linha in linhas}
    )

    print("Classificando NC/C na comissão (regra de Entradas)...")
    comissoes_dict = {
        (registro.get("sigla") or "").upper(): registro.get("nome") or ""
        for registro in comissoes.values()
        if registro.get("sigla")
    }
    tipos_por_id = {idp: tipo for idp, (tipo, _nro, _ano) in proposituras.items()}
    conclusivo = entradas.classificar_conclusivo_proposicoes(
        historico,
        comissoes_dict,
        tipos_por_id,
        categorias,
        ementas,
        sigla,
        nome,
    )
    for linha in linhas:
        info = conclusivo.get(linha["id_documento"], {})
        linha["regime_nc_c"] = "C" if info.get("conclusivo") == "C" else "NC"
        linha["motivo_conclusivo"] = info.get(
            "motivo", "Despacho inicial de distribuição não encontrado"
        )

    linhas.sort(key=lambda l: (l["data_entrada_comissao"], l["numero_ano"]))
    tabela = construir_tabela(linhas)
    totais = calcular_totais(linhas)

    slug = f"{_slug(sigla)}_{ano}"
    csv_path = DADOS_DIR / f"remanescentes_{slug}.csv"
    html_path = DADOS_DIR / f"{slug}_remanescentes_relatorio.html"
    gravar_csv(csv_path, linhas)
    gerado_em = datetime.now().astimezone().isoformat(timespec="seconds")
    html_path.write_text(
        renderizar_html(
            sigla=sigla,
            nome=nome,
            ano=ano,
            linhas=linhas,
            tabela=tabela,
            totais=totais,
            gerado_em=gerado_em,
            historico=historico,
        ),
        encoding="utf-8",
    )
    arquivos = {
        "relatorio_html": html_path.name,
        "csv": csv_path.name,
    }
    indice = atualizar_indice(
        sigla=sigla,
        nome=nome,
        ano=ano,
        totais=totais,
        tabela=tabela,
        arquivos=arquivos,
    )

    print(f"  {mil(totais['remanescentes'])} remanescente(s) de anos anteriores")
    print(f"CSV: {csv_path}")
    print(f"HTML: {html_path}")
    print(f"Índice da intranet: {indice}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
