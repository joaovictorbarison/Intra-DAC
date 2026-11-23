const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const ROOT = __dirname;
const ARQ_DADOS = path.join(ROOT, 'dados-editaveis.json');
const CHAVES = ['telefones', 'links', 'despachos'];
const PORT = process.argv[2] ? parseInt(process.argv[2], 10) : 8123;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function lerDados() {
  if (!fs.existsSync(ARQ_DADOS)) return {};
  try { return JSON.parse(fs.readFileSync(ARQ_DADOS, 'utf-8')); } catch { return {}; }
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = decodeURIComponent(parsed.pathname);

  if (pathname === '/api/dados-editaveis') {
    if (req.method === 'GET') {
      const dados = lerDados();
      const out = {};
      for (const k of CHAVES) out[k] = dados[k] ?? null;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out, null, 2));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', c => body += c);
      req.on('end', () => {
        let novos = {};
        try { novos = body ? JSON.parse(body) : {}; } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ erro: 'JSON inválido' }));
          return;
        }
        if (typeof novos !== 'object' || novos === null || Array.isArray(novos)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ erro: 'Esperado um objeto JSON' }));
          return;
        }
        const atuais = lerDados();
        for (const k of CHAVES) {
          if (k in novos && novos[k] !== null) atuais[k] = novos[k];
        }
        fs.writeFileSync(ARQ_DADOS, JSON.stringify(atuais, null, 2) + '\n', 'utf-8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ salvo: true, dados: atuais }));
      });
      return;
    }
    res.writeHead(405); res.end(); return;
  }

  let filePath = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
  // prevent traversal
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // try index.html in dir
      const idx = path.join(filePath, 'index.html');
      fs.stat(idx, (e2, s2) => {
        if (e2 || !s2.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        servir(idx, res);
      });
      return;
    }
    servir(filePath, res);
  });
});

function servir(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(500); res.end('Server error'); return; }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Intranet DAC: http://localhost:${PORT}/`);
});