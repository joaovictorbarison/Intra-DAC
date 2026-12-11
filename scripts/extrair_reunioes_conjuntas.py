#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Reuniões Conjuntas: saídas aprovadas em reuniões com mais de uma comissão.

Fonte principal: dados_abertos/tramitacao.xml (Dados Abertos da ALESP).
Não usa deliberacoes-comissoes.xml; reuniões conjuntas antigas ou ainda não
publicadas no portal podem estar ausentes lá, mas permanecem em tramitacao.xml.
Fonte complementar, quando disponível:
    dados_abertos/comissoes-permanentes.xml
    dados_abertos/proposituras.xml

Uso:
    python scripts/extrair_reunioes_conjuntas.py --ano 2025

O único recorte necessário é o ano. Não há filtro por comissão: são listadas
todas as aprovações em tramitação no ano em que o registro menciona, no início
de uma aprovação, pelo menos duas comissões.

Comandos de aprovação reconhecidos:
    Aprovado como parecer ...
    Aprovado na reunião conjunta ...

Exemplos de lista de comissões aceitos (desde que haja duas comissões):
    Aprovado como parecer da CCJR, CEC, CFOP...
    Aprovado como parecer da CCJR e CFOP...
    Aprovado na reunião conjunta das Comissões de Constituição, Justiça e
        Redação, de Segurança Pública e Assuntos Penitenciários, e de
        Finanças, Orçamento e Planejamento, o voto do relator...

As comissões podem ser citadas por sigla ou nome. A comparação ignora caixa,
acentos e pontuação. Nomes como "Comissão de X" e a forma curta "X" são
aceitos. Aliases históricos reconhecidos incluem CCJ, CFO e CSP. Linhas com
apenas uma comissão, ou com outra comissão apenas citada depois de "o voto",
não entram.

Gera (ano = <ANO>):
    dados_abertos/reunioes_conjuntas.json
    dados_abertos/reunioes_conjuntas_<ano>.csv
    dados_abertos/reunioes_conjuntas_<ano>_relatorio.html
    dados_abertos/reunioes_conjuntas.json             (índice da intranet)
"""

from __future__ import annotations

import argparse
import collections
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

normalizar = entradas.normalizar
chave_busca = entradas.chave_busca
gravar_csv = entradas.gravar_csv
data_br = entradas.data_br
mil = entradas.mil
COMISSOES_CONHECIDAS = entradas.COMISSOES_CONHECIDAS
ESTILO_RELATORIO = entradas.ESTILO_RELATORIO
url_proposicao_alesp = entradas.url_proposicao_alesp

TRAMITACOES_XML = DADOS_DIR / "tramitacao.xml"
COMISSOES_XML = DADOS_DIR / "comissoes-permanentes.xml"
PROPOSITURAS_XML = DADOS_DIR / "proposituras.xml"
META_DOWNLOAD = DADOS_DIR / "download_meta.json"
INDICE_RELATORIOS = DADOS_DIR / "reunioes_conjuntas.json"
URL_DADOS_ABERTOS = entradas.URL_DADOS_ABERTOS
URL_TRAMITACAO_XML = (
    "https://www3.al.sp.gov.br/repositorio/dados-abertos/output/xml/tramitacao.xml"
)

# Prefixos históricos/alternativos encontrados em tramitações antigas.
ALIASES_SIGLA = {
    "CCJ": "CCJR",
    "CFO": "CFOP",
    "CSP": "CSPAP",
}

PREFIXOS_NOME_COMISSAO = (
    "comissao de ",
    "comissao da ",
    "comissao das ",
    "comissao dos ",
    "comissao do ",
    "comissao ",
)

RE_APROVADO = re.compile(
    r"\baprovad[oa]s?\s+(?:(como\s+parecer)|(na\s+reuniao\s+conjunta))\b"
)
RE_FIM_COMISSOES = re.compile(
    r"\b(?:"
    r"o\s+voto"
    r"|o\s+parecer"
    r"|voto\s+d[oa]"
    r"|parecer\s+d[oa]"
    r"|favoravel"
    r"|favoraveis"
    r"|contrario"
    r"|contrarios"
    r"|propondo"
    r"|proposto"
    r"|propositura"
    r"|projeto"
    r"|substitutivo"
    r"|emenda"
    r")\b"
)

CAMPOS_CSV = [
    "ano",
    "data",
    "data_iso",
    "id_processo",
    "id_tramitacao",
    "nr_ordem",
    "forma",
    "comissoes",
    "comissoes_nomes",
    "nr_comissoes",
    "trecho_comissoes",
    "tipo",
    "numero_ano",
    "ementa",
    "texto",
    "url_proposicao",
]


def texto_limpo(texto: str | None) -> str:
    return re.sub(r"\s+", " ", (texto or "").strip())


def nr_ordem_num(valor: object) -> int:
    try:
        return int(str(valor).strip())
    except (TypeError, ValueError):
        return 0


def variantes_nome_comissao(nome: str) -> set[str]:
    """Variantes normalizadas do nome, inclusive sem 'Comissão de'."""
    n = chave_busca(nome)
    if not n:
        return set()
    variantes = {n}
    for prefixo in PREFIXOS_NOME_COMISSAO:
        if n.startswith(prefixo):
            corpo = n[len(prefixo) :].strip()
            if corpo:
                variantes.add(corpo)
            break
    return variantes


def carregar_comissoes(caminho: Path = COMISSOES_XML) -> dict[str, str]:
    """sigla -> nome. A lista oficial embutida prevalece sobre duplicatas."""
    comissoes: dict[str, str] = {
        sigla.strip().upper(): nome.strip()
        for sigla, nome in COMISSOES_CONHECIDAS.items()
        if sigla.strip()
    }
    if not caminho.exists():
        return comissoes

    import xml.etree.ElementTree as ET

    with open(caminho, "rb") as fh:
        for _, elem in ET.iterparse(fh, events=("end",)):
            if elem.tag != "comissao":
                continue
            sigla = (elem.findtext("siglaComissao") or "").strip().upper()
            nome = (elem.findtext("nomeComissao") or "").strip()
            if sigla and nome:
                comissoes.setdefault(sigla, nome)
            elem.clear()
    return comissoes


def montar_matcher(comissoes: dict[str, str]) -> list[tuple[str, str, str]]:
    """Lista (trecho_normalizado, sigla, tipo_de_match), ordenada por tamanho."""
    comissoes_normalizadas = {
        sigla.strip().upper(): nome or ""
        for sigla, nome in comissoes.items()
        if sigla.strip()
    }
    padroes: list[tuple[str, str, str]] = []
    for sigla, nome in comissoes_normalizadas.items():
        sigla_limpa = sigla.strip().upper()
        canonical = ALIASES_SIGLA.get(sigla_limpa, sigla_limpa).strip().upper()
        if sigla_limpa not in ALIASES_SIGLA:
            padroes.append((chave_busca(sigla_limpa), canonical, "sigla"))
        for variante in variantes_nome_comissao(nome):
            if len(variante) >= 4:
                padroes.append((variante, canonical, "nome"))
    for alias, canonical in ALIASES_SIGLA.items():
        canonical = canonical.strip().upper()
        if canonical in comissoes_normalizadas:
            padroes.append((chave_busca(alias), canonical, "sigla_alias"))
    padroes.sort(key=lambda p: len(p[0]), reverse=True)
    return padroes


def comissoes_mencionadas(
    trecho: str,
    padroes: list[tuple[str, str, str]],
) -> list[str]:
    """Siglas canônicas distintas mencionadas, em ordem de primeira ocorrência."""
    candidatos: list[tuple[int, int, int, str, str]] = []
    for padrao, sigla, _tipo in padroes:
        if not padrao:
            continue
        regex = re.compile(r"(?<!\w)" + re.escape(padrao) + r"(?!\w)")
        for match in regex.finditer(trecho):
            inicio = match.start()
            fim = match.end()
            candidatos.append((fim - inicio, inicio, fim, sigla, padrao))

    # Quando houver sobreposição (ex.: um nome curto dentro de outro nome de
    # comissão), vence o casamento mais longo. Assim não se conta uma comissão
    # meramente por uma palavra contida no nome de outra.
    candidatos.sort(key=lambda c: (c[0], -c[1]), reverse=True)
    ocupados: list[tuple[int, int]] = []
    escolhidos: list[tuple[int, str]] = []
    siglas_vistas: set[str] = set()
    for tamanho, inicio, fim, sigla, _padrao in candidatos:
        if any(inicio < fim_o and fim > inicio_o for inicio_o, fim_o in ocupados):
            continue
        ocupados.append((inicio, fim))
        if sigla in siglas_vistas:
            continue
        siglas_vistas.add(sigla)
        escolhidos.append((inicio, sigla))

    escolhidos.sort(key=lambda c: c[0])
    return [sigla for _inicio, sigla in escolhidos]


def analisar_aprovado(
    descricao: str,
    padroes: list[tuple[str, str, str]],
) -> tuple[str, str, list[str]] | None:
    """Retorna (forma, trecho_de_comissões, comissões) se houver 2+ comissões."""
    norm = chave_busca(texto_limpo(descricao))
    match = RE_APROVADO.search(norm)
    if not match:
        return None

    forma = (
        "Aprovado como parecer"
        if match.group(1)
        else "Aprovado na reunião conjunta"
    )
    resto = norm[match.end() :]
    fim = RE_FIM_COMISSOES.search(resto)
    trecho_comissoes = resto[: fim.start()] if fim else resto
    comissoes = comissoes_mencionadas(trecho_comissoes, padroes)
    if len(comissoes) < 2:
        return None
    return forma, trecho_comissoes.strip(" ,;"), comissoes


def registros_reunioes_conjuntas(
    ano: int | str,
    caminho_tramitacao: Path = TRAMITACOES_XML,
    comissoes: dict[str, str] | None = None,
    proposituras: dict[str, tuple[str, str, str]] | None = None,
    ementas: dict[str, str] | None = None,
) -> list[dict]:
    """Extrai todas as saídas conjuntas do ano, em ordem cronológica."""
    import xml.etree.ElementTree as ET

    ano_txt = str(ano).strip()
    comissoes = comissoes if comissoes is not None else carregar_comissoes(COMISSOES_XML)
    padroes = montar_matcher(comissoes)
    proposituras = proposituras if proposituras is not None else {}
    ementas = ementas if ementas is not None else {}

    comissao_por_sigla = {
        sigla.strip().upper(): nome or ""
        for sigla, nome in comissoes.items()
    }
    registros: list[dict] = []

    def liberar(raiz, elem) -> None:
        elem.clear()
        if raiz is not None:
            try:
                raiz.remove(elem)
            except ValueError:
                pass

    with open(caminho_tramitacao, "rb") as fh:
        raiz = None
        for evento, elem in ET.iterparse(fh, events=("start", "end")):
            if evento == "start":
                if raiz is None:
                    raiz = elem
                continue
            if elem.tag != "tramitacao":
                continue

            data_registro = (elem.findtext("data") or "").strip()
            if not data_registro.startswith(f"{ano_txt}-"):
                liberar(raiz, elem)
                continue

            descricao_original = texto_limpo(elem.findtext("descricao") or "")
            resultado = analisar_aprovado(descricao_original, padroes)
            if resultado is None:
                liberar(raiz, elem)
                continue

            forma, trecho_comissoes, siglas = resultado
            id_processo = (elem.findtext("idProcesso") or "").strip()
            id_tramitacao = (elem.findtext("idTramitacao") or "").strip()
            nr_ordem = (elem.findtext("nrOrdem") or "").strip()
            data_iso = data_registro[:10]

            tipo = ""
            numero_ano = ""
            if id_processo in proposituras:
                tipo_prop, nro, ano_prop = proposituras[id_processo]
                tipo = tipo_prop or ""
                numero_ano = f"{nro or 's/n'}/{ano_prop or 's/a'}"

            registros.append(
                {
                    "ano": int(ano_txt),
                    "data": data_br(data_iso),
                    "data_iso": data_iso,
                    "data_registro": data_registro,
                    "id_processo": id_processo,
                    "id_documento": id_processo,
                    "id_tramitacao": id_tramitacao,
                    "nr_ordem": nr_ordem,
                    "nr_ordem_num": nr_ordem_num(nr_ordem),
                    "forma": forma,
                    "comissoes": siglas,
                    "comissoes_siglas": siglas,
                    "comissoes_nomes": [
                        comissao_por_sigla.get(sigla, sigla) for sigla in siglas
                    ],
                    "nr_comissoes": len(siglas),
                    "trecho_comissoes": trecho_comissoes,
                    "texto": descricao_original,
                    "tipo": tipo,
                    "numero_ano": numero_ano,
                    "ementa": ementas.get(id_processo, ""),
                    "url_proposicao": url_proposicao_alesp(id_processo),
                }
            )
            liberar(raiz, elem)

    registros.sort(
        key=lambda r: (
            r.get("data_iso", ""),
            r.get("id_processo", ""),
            r.get("nr_ordem_num", 0),
            r.get("id_tramitacao", ""),
        )
    )
    return registros


def registros_csv(registros: list[dict]) -> list[dict]:
    linhas: list[dict] = []
    for registro in registros:
        linha = dict(registro)
        linha["comissoes"] = ", ".join(registro.get("comissoes", []))
        linha["comissoes_nomes"] = " | ".join(registro.get("comissoes_nomes", []))
        linhas.append({campo: linha.get(campo, "") for campo in CAMPOS_CSV})
    return linhas


def _proposicao_html(registro: dict) -> str:
    numero_ano = registro.get("numero_ano") or ""
    tipo = registro.get("tipo") or ""
    rotulo = " ".join(p for p in [tipo, numero_ano] if p).strip()
    if not rotulo:
        rotulo = f"Processo {registro.get('id_processo') or 's/n'}"
    url = registro.get("url_proposicao") or ""
    if url:
        titulo = f'<a href="{escape(url, quote=True)}">{escape(rotulo)}</a>'
    else:
        titulo = escape(rotulo)
    ementa = registro.get("ementa") or ""
    if ementa:
        return titulo + f"<br><small>{escape(ementa)}</small>"
    return titulo


def renderizar_html(relatorio: dict) -> str:
    ano = relatorio["ano"]
    registros = relatorio.get("registros", [])
    titulo = f"Reuniões Conjuntas — {ano}"
    gerado_em = relatorio.get("gerado_em") or ""
    total = len(registros)
    comissoes = sorted(
        {sigla for r in registros for sigla in r.get("comissoes", [])}
    )
    proposicoes = {r.get("id_processo") or r.get("numero_ano") for r in registros}
    proposicoes.discard("")
    formas = collections.Counter(r.get("forma", "") for r in registros)
    arquivos = relatorio.get("arquivos", {})

    linhas_tabela = []
    for r in registros:
        comissoes_html = ", ".join(escape(s) for s in r.get("comissoes", []))
        linhas_tabela.append(
            "<tr>"
            f"<td>{escape(r.get('data', ''))}</td>"
            f"<td>{_proposicao_html(r)}</td>"
            f"<td>{comissoes_html}</td>"
            f"<td>{escape(r.get('forma', ''))}</td>"
            f"<td>{escape(r.get('texto', ''))}</td>"
            "</tr>"
        )

    lista_formas = "".join(
        f"<li>{escape(forma or '(sem forma)')}: {quantidade}</li>"
        for forma, quantidade in sorted(formas.items())
    )
    lista_comissoes = ", ".join(escape(c) for c in comissoes) or "nenhuma"
    links = []
    if arquivos.get("csv"):
        links.append(f'<a href="{escape(arquivos["csv"], quote=True)}">Baixar CSV</a>')
    if arquivos.get("relatorio_html"):
        links.append(
            f'<a href="{escape(arquivos["relatorio_html"], quote=True)}">Este relatório</a>'
        )

    vazio = (
        "<p>Nenhuma aprovação em reunião conjunta foi encontrada "
        f"em tramitacao.xml para {ano}.</p>"
    )
    tabela = (
        "<table><thead><tr>"
        "<th>Data</th><th>Propositura</th><th>Comissões</th>"
        "<th>Forma</th><th>Texto da tramitação</th>"
        "</tr></thead><tbody>" + "".join(linhas_tabela) + "</tbody></table>"
        if linhas_tabela
        else vazio
    )

    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(titulo)}</title>
{ESTILO_RELATORIO}
<style>
.reunioes-conjuntas td:last-child {{ min-width: 28rem; }}
.reunioes-conjuntas td {{ vertical-align: top; }}
.reunioes-conjuntas small {{ color: #57606a; }}
</style>
</head>
<body class="reunioes-conjuntas">
<h1>{escape(titulo)}</h1>
<p><strong>Fonte:</strong> <code>tramitacao.xml</code> (Dados Abertos da ALESP).
Aprovações registradas com <code>Aprovado como parecer</code> ou
<code>Aprovado na reunião conjunta</code> que listam mais de uma comissão.
Sem filtro por comissão.</p>
<p><strong>Ano:</strong> {ano}. <strong>Registros:</strong> {mil(total)}.
<strong>Proposituras:</strong> {mil(len(proposicoes))}.
<strong>Comissões:</strong> {lista_comissoes}.</p>
<p><strong>Formas:</strong></p><ul>{lista_formas}</ul>
<p>{' · '.join(links)}</p>
{tabela}
<p><small>Relatório experimental. Gerado em {escape(gerado_em)}.</small></p>
</body>
</html>
"""


def metadados_fonte() -> dict:
    meta: dict = {}
    if META_DOWNLOAD.exists():
        try:
            meta = json.loads(META_DOWNLOAD.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            meta = {}
    if not isinstance(meta, dict):
        meta = {}
    tramitacao = meta.get("tramitacao.xml") or {}
    if not isinstance(tramitacao, dict):
        tramitacao = {}
    return {
        "nome": "Dados Abertos da ALESP",
        "arquivo": "tramitacao.xml",
        "url": URL_DADOS_ABERTOS,
        "url_arquivo": URL_TRAMITACAO_XML,
        "obtido_em": tramitacao.get("obtido_em", ""),
        "last_modified": tramitacao.get("last_modified", ""),
    }


def atualizar_indice(caminho_indice: Path, relatorio: dict) -> Path:
    ano = int(relatorio["ano"])
    existente: dict = {}
    if caminho_indice.exists():
        carregado = json.loads(caminho_indice.read_text(encoding="utf-8"))
        if not isinstance(carregado, dict):
            raise ValueError(f"Índice JSON inválido: {caminho_indice}")
        existente = carregado

    relatorios_antigos = existente.get("relatorios", [])
    if not isinstance(relatorios_antigos, list):
        raise ValueError(f"Índice JSON sem lista 'relatorios': {caminho_indice}")
    relatorios = []
    for item in relatorios_antigos:
        if not isinstance(item, dict):
            continue
        try:
            item_ano = int(item.get("ano", -1))
        except (TypeError, ValueError):
            item_ano = -1
        if item_ano != ano:
            relatorios.append(item)
    relatorios.append(relatorio)
    relatorios.sort(key=lambda r: int(r.get("ano") or 0), reverse=True)

    novo = {
        "titulo": "Reuniões Conjuntas",
        "experimental": True,
        "fonte": metadados_fonte(),
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "relatorios": relatorios,
    }
    caminho_indice.parent.mkdir(parents=True, exist_ok=True)
    temporario = caminho_indice.with_suffix(".tmp")
    temporario.write_text(
        json.dumps(novo, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    temporario.replace(caminho_indice)
    return caminho_indice


def executar(ano: int, dados_dir: Path = DADOS_DIR) -> dict:
    ano_txt = str(ano)
    caminho_tramitacao = dados_dir / "tramitacao.xml"
    if not caminho_tramitacao.exists():
        raise FileNotFoundError(
            f"Arquivo nao encontrado: {caminho_tramitacao}. "
            "Rode: python scripts/baixar_dados_abertos.py --only tramitacao"
        )

    print(f"Ano: {ano}")
    print("Fonte: tramitacao.xml (reuniões conjuntas / pareceres com mais de uma comissão)")
    print("Sem filtro por comissão.")

    comissoes = carregar_comissoes(dados_dir / "comissoes-permanentes.xml")
    print(f"Comissões conhecidas: {mil(len(comissoes))}")

    print("Indexando proposituras...")
    proposituras_xml = dados_dir / "proposituras.xml"
    proposituras: dict[str, tuple[str, str, str]] = {}
    ementas: dict[str, str] = {}
    if proposituras_xml.exists():
        proposituras, ementas, total_prop = entradas.indexar_proposituras(proposituras_xml)
        print(f"  {mil(total_prop)} proposituras lidas; {mil(len(proposituras))} indexadas")
    else:
        print("  proposituras.xml ausente; relatório sairá sem tipo/número/ementa.")

    print(f"Coletando reuniões conjuntas de {ano_txt} (streaming)...")
    registros = registros_reunioes_conjuntas(
        ano=ano,
        caminho_tramitacao=caminho_tramitacao,
        comissoes=comissoes,
        proposituras=proposituras,
        ementas=ementas,
    )
    print(f"  {mil(len(registros))} reunião(ões) conjunta(s) encontrada(s)")

    slug = ano_txt
    nome_csv = f"reunioes_conjuntas_{slug}.csv"
    nome_html = f"reunioes_conjuntas_{slug}_relatorio.html"
    caminho_csv = dados_dir / nome_csv
    caminho_html = dados_dir / nome_html
    caminho_json = dados_dir / "reunioes_conjuntas.json"

    gravar_csv(caminho_csv, CAMPOS_CSV, registros_csv(registros))

    por_forma = collections.Counter(r.get("forma", "") for r in registros)
    comissoes_envolvidas = sorted(
        {sigla for r in registros for sigla in r.get("comissoes", [])}
    )
    relatorio = {
        "ano": ano,
        "titulo": f"Reuniões Conjuntas — {ano}",
        "gerado_em": datetime.now().astimezone().isoformat(timespec="seconds"),
        "fonte": metadados_fonte(),
        "criterios": {
            "comandos": ["Aprovado como parecer", "Aprovado na reunião conjunta"],
            "min_comissoes": 2,
            "comissao_obrigatoria": False,
            "fonte": "tramitacao.xml",
            "campo_data": "data",
            "campo_texto": "descricao",
        },
        "total": len(registros),
        "totais": {
            "registros": len(registros),
            "proposicoes": len(
                {r.get("id_processo") or r.get("numero_ano") for r in registros}
                - {""}
            ),
            "comissoes": len(comissoes_envolvidas),
            "comissoes_envolvidas": len(comissoes_envolvidas),
            "aprovado_como_parecer": por_forma.get("Aprovado como parecer", 0),
            "aprovado_na_reuniao_conjunta": por_forma.get(
                "Aprovado na reunião conjunta", 0
            ),
        },
        "comissoes_siglas": comissoes_envolvidas,
        "formas": dict(sorted(por_forma.items())),
        "registros": registros,
        "arquivos": {
            "csv": nome_csv,
            "relatorio_html": nome_html,
            "json": caminho_json.name,
        },
    }

    caminho_html.write_text(renderizar_html(relatorio), encoding="utf-8")
    atualizar_indice(caminho_json, relatorio)

    print(f"CSV: {caminho_csv}")
    print(f"HTML: {caminho_html}")
    print(f"JSON da intranet: {caminho_json}")
    if not registros:
        print("Nenhuma aprovação conjunta encontrada. Confira o ano.")
    return relatorio


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Reuniões Conjuntas: aprovações com mais de uma comissão no ano."
    )
    parser.add_argument(
        "--ano",
        required=True,
        type=int,
        help="Ano do relatório (ex.: 2025).",
    )
    args = parser.parse_args()
    try:
        executar(args.ano)
    except (OSError, ValueError) as exc:
        print(f"ERRO: {exc}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
