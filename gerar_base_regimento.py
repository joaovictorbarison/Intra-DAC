#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Gera base_conhecimento.js a partir do Regimento Interno da ALESP.

Uso:
    python gerar_base_regimento.py [URL_ou_ARQUIVO] [saida.js]

Padrao:
    URL = https://www.al.sp.gov.br/repositorio/legislacao/resolucao.alesp/1970/compilacao-resolucao.alesp-576-26.06.1970.html
    saida = base_conhecimento.js
"""
import sys
import re
import urllib.request
from html.parser import HTMLParser

DEFAULT_URL = "https://www.al.sp.gov.br/repositorio/legislacao/resolucao.alesp/1970/compilacao-resolucao.alesp-576-26.06.1970.html"

class BlocoParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocos = []   # list of (tipo, texto)
        self._atual = None
        self._tag = None

    def handle_starttag(self, tag, attrs):
        if tag in ("p", "h1", "h2", "h3", "h4", "h5", "li"):
            self._atual = []
            self._tag = tag
        # <br> vira espaço para não colar palavras
        if tag == "br" and self._atual is not None:
            self._atual.append(" ")
        # ignora script/style
        if tag in ("script", "style"):
            self._tag = None

    def handle_endtag(self, tag):
        if tag in ("p", "h1", "h2", "h3", "h4", "h5", "li") and self._atual is not None:
            texto = " ".join("".join(self._atual).split())
            if texto:
                tipo = "titulo" if tag.startswith("h") else "paragrafo"
                self.blocos.append((tipo, texto))
            self._atual = None
            self._tag = None

    def handle_data(self, data):
        if self._atual is not None and data:
            # garante espaço entre runs adjacentes para não colar palavras
            if self._atual and self._atual[-1] and not str(self._atual[-1]).endswith(" ") and not data.startswith(" "):
                self._atual.append(" ")
            self._atual.append(data)

def slug(s):
    import unicodedata
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")

def extrair_artigos(blocos):
    """Agrupa blocos em artigos, mantendo paragrafos/incisos juntos."""
    artigos = []
    titulo_atual = ""
    capitulo_atual = ""
    artigo_atual = None  # dict com referencia, paragrafos(list)

    def fechar_artigo():
        nonlocal artigo_atual
        if artigo_atual is not None and artigo_atual["paragrafos"]:
            texto = " ".join(artigo_atual["paragrafos"])
            texto = re.sub(r"\s+", " ", texto).strip()
            ref = artigo_atual["referencia"]
            if titulo_atual:
                ref = ref + " — " + titulo_atual
            if capitulo_atual:
                ref = ref + " (" + capitulo_atual + ")"
            artigos.append({
                "id": "ri-" + slug(artigo_atual["num"]),
                "fonte": "Regimento Interno",
                "referencia": ref,
                "texto": texto,
            })
        artigo_atual = None

    art_re = re.compile(r"^Artigo\s+(\d+(?:-[A-Z])?)\s*[º°]?\s*[-–—]?\s*(.*)$", re.IGNORECASE)
    par_re = re.compile(r"^§\s*(\d+(?:[º°])?)\s*[-–—]?\s*(.*)$", re.IGNORECASE)

    for tipo, texto in blocos:
        if tipo == "titulo":
            # h4 com "TÍTULO ... \n ..." ou "CAPÍTULO ..."
            t = texto.upper()
            if "TÍTULO" in t or "CAPÍTULO" in t or "TITULO" in t or "CAPITULO" in t:
                fechar_artigo()
                # mantem o titulo mais recente
                if "TÍTULO" in t or "TITULO" in t:
                    titulo_atual = texto
                else:
                    capitulo_atual = texto
            # outros h4 (secao) ignorados como contexto de titulo
            continue

        m = art_re.match(texto)
        if m:
            fechar_artigo()
            num = m.group(1)
            resto = m.group(2).strip()
            artigo_atual = {
                "num": num,
                "referencia": "Art. " + num + "º, RI",
                "paragrafos": [texto],
            }
            continue

        if artigo_atual is not None:
            # paragrafo/inciso/§ que pertence ao artigo atual
            artigo_atual["paragrafos"].append(texto)
        # texto fora de artigo (preambulo) ignorado

    fechar_artigo()
    return artigos

def js_escape(s):
    return s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n").replace("\r", "")

def main():
    fonte = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_URL
    saida = sys.argv[2] if len(sys.argv) > 2 else "base_conhecimento.js"

    if fonte.startswith("http://") or fonte.startswith("https://"):
        print("Baixando", fonte)
        with urllib.request.urlopen(fonte) as r:
            html = r.read().decode("utf-8", "replace")
    else:
        print("Lendo arquivo", fonte)
        with open(fonte, encoding="utf-8") as f:
            html = f.read()

    parser = BlocoParser()
    parser.feed(html)
    artigos = extrair_artigos(parser.blocos)
    print("Artigos extraidos:", len(artigos))

    linhas = []
    linhas.append("// ================================================================")
    linhas.append("// BASE DE CONHECIMENTO DA DAC — Regimento Interno da ALESP")
    linhas.append("// Gerado automaticamente por gerar_base_regimento.py a partir de:")
    linhas.append("//   " + fonte)
    linhas.append("// Formato: const BASE_CONHECIMENTO_DAC = [ { id, fonte, referencia, texto }, ... ];")
    linhas.append("// ================================================================")
    linhas.append("")
    linhas.append("const BASE_CONHECIMENTO_DAC = [")
    for i, a in enumerate(artigos):
        linhas.append("  {")
        linhas.append('    id: "%s",' % js_escape(a["id"]))
        linhas.append('    fonte: "%s",' % js_escape(a["fonte"]))
        linhas.append('    referencia: "%s",' % js_escape(a["referencia"]))
        linhas.append('    texto: "%s"' % js_escape(a["texto"]))
        linhas.append("  }" + ("," if i < len(artigos) - 1 else ""))
    linhas.append("];")
    linhas.append("")

    with open(saida, "w", encoding="utf-8") as f:
        f.write("\n".join(linhas))
    print("Arquivo gerado:", saida)

if __name__ == "__main__":
    main()