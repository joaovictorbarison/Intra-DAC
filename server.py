#!/usr/bin/env python3
"""Servidor estático da Intranet DAC com API de dados editáveis.

Uso:
    python3 server.py [porta]     (padrão: 8123)

Serve os arquivos do diretório atual, além de duas rotas de API:

  GET  /api/dados-editaveis
        Devolve {"telefones": [...] | null, "links": [...] | null,
                 "despachos": [...] | null} — null quando ainda não foi salvo.

  POST /api/dados-editaveis
        Corpo: {"telefones": [...]} e/ou {"links": [...]} e/ou
               {"despachos": [...]} — grava cada lista não-nula em
               dados-editaveis.json (incorporado para sempre, para todo
               usuário que acessar o site).

A lista editável salva substitui a lista de dados.js/dados-manual.js nas
páginas Telefones úteis, Links úteis e Despachos Prontos (ver app.js e
guia.js: `carregaDadosEditaveis()` / `listaDespachos()`).
"""
import json
import os
import sys
from http.server import HTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
ARQ_DADOS = os.path.join(ROOT, 'dados-editaveis.json')
CHAVE_VALIDA = ('telefones', 'links', 'despachos')


class Servidor(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):
        pass  # silencioso: o terminal não fica cheio de pedidos de página

    def _responde_json(self, obj, status=200):
        corpo = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_GET(self):
        if self.path == '/api/dados-editaveis':
            dados = {}
            if os.path.exists(ARQ_DADOS):
                with open(ARQ_DADOS, encoding='utf-8') as f:
                    try:
                        dados = json.load(f)
                    except json.JSONDecodeError:
                        dados = {}
            self._responde_json({chave: dados.get(chave) for chave in CHAVE_VALIDA})
            return
        super().do_GET()

    def do_POST(self):
        if self.path != '/api/dados-editaveis':
            self.send_error(404)
            return
        try:
            tamanho = int(self.headers.get('Content-Length', 0) or 0)
        except ValueError:
            tamanho = 0
        bruto = self.rfile.read(tamanho) if tamanho else b''
        try:
            novos = json.loads(bruto or b'{}')
        except json.JSONDecodeError:
            self._responde_json({'erro': 'JSON inválido'}, 400)
            return
        if not isinstance(novos, dict):
            self._responde_json({'erro': 'Esperado um objeto JSON'}, 400)
            return

        atuais = {}
        if os.path.exists(ARQ_DADOS):
            with open(ARQ_DADOS, encoding='utf-8') as f:
                try:
                    atuais = json.load(f)
                except json.JSONDecodeError:
                    atuais = {}
        for chave in CHAVE_VALIDA:
            if chave in novos and novos[chave] is not None:
                atuais[chave] = novos[chave]

        with open(ARQ_DADOS, 'w', encoding='utf-8') as f:
            json.dump(atuais, f, ensure_ascii=False, indent=2)
            f.write('\n')
        self._responde_json({'salvo': True, 'dados': atuais})


if __name__ == '__main__':
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    servidor = HTTPServer(('0.0.0.0', porta), Servidor)
    print(f'Intranet DAC: http://localhost:{porta}/  (dados editáveis: {ARQ_DADOS})')
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
