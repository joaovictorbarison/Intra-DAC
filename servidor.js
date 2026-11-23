// ================================================================
// Servidor local da intranet DAC (só para conferir a página).
// Uso:  node servidor.js   →  http://localhost:4173/index.html
// Guarda tudo em servidor.log para diagnosticar qualquer queda.
// ================================================================

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORTA = 4173;
const raiz = __dirname;
const log = path.join(raiz, 'servidor.log');

function registra(texto) {
  const linha = `[${new Date().toISOString()}] ${texto}\n`;
  fs.appendFile(log, linha, () => {});
  process.stdout.write(linha);
}

const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const servidor = http.createServer((req, res) => {
  // Nunca derruba o processo por causa de uma requisição estranha.
  try {
    const bruto = (req.url || '/').split('?')[0];
    let caminho;
    try {
      caminho = decodeURIComponent(bruto);
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('URL inválida');
      return;
    }

    const arquivo = path.join(raiz, caminho === '/' ? 'index.html' : caminho);
    if (!arquivo.startsWith(raiz)) {
      res.writeHead(403);
      res.end();
      return;
    }

    fs.readFile(arquivo, (erro, dados) => {
      if (erro) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('não encontrado');
        return;
      }
      res.writeHead(200, { 'Content-Type': tipos[path.extname(arquivo).toLowerCase()] || 'application/octet-stream' });
      res.end(dados);
    });
  } catch (erro) {
    registra('erro ao atender ' + req.url + ': ' + erro.message);
    try { res.writeHead(500); res.end(); } catch (e) { /* já respondido */ }
  }
});

// Erros de socket (ex.: navegador fechou no meio) não podem matar o servidor.
servidor.on('clientError', (erro, socket) => {
  registra('clientError: ' + erro.message);
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});
servidor.on('error', erro => registra('erro do servidor: ' + erro.message));

process.on('uncaughtException', erro => registra('exceção não tratada: ' + erro.stack));
process.on('unhandledRejection', motivo => registra('rejeição não tratada: ' + motivo));

servidor.listen(PORTA, () => registra(`DAC em http://localhost:${PORTA}/index.html`));
