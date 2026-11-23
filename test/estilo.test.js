// Testes de regressão de cor do visual.
// Rodar com: node --test test/estilo.test.js
// A prova comportamental (geometria e contraste) é feita no navegador; aqui
// só impedimos que a paleta e a diagramação originais regridam.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');
const cssGuia = fs.readFileSync(path.join(__dirname, '..', 'guia.css'), 'utf8');
const inicioDark = css.indexOf('@media (prefers-color-scheme: dark)');
const claro = css.slice(0, inicioDark);
const escuro = css.slice(inicioDark);

const paleta = {
  fundo: '#EFE7D8',
  superficie: '#FBF6EC',
  texto: '#3B251D',
  'texto-2': '#6E5A50',
  linha: '#D8CBB6',
  destaque: '#6E9DB5',
  'sobre-destaque': '#10313F',
  'destaque-suave': '#E4EFF5',
  'destaque-texto': '#2C5D75',
  'aviso-fundo': '#EAD8B8',
  'aviso-texto': '#3B251D',
  ok: '#0B6E2E',
  'ok-suave': '#E4F7EB',
  perigo: '#8B3A2F',
  'perigo-suave': '#F3DDD5',
};

const tokensDe = (bloco) => Object.fromEntries(
  [...bloco.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])
);

test('os dois blocos de tema usam a mesma paleta creme/marrom/azul', () => {
  const tokensClaro = tokensDe(claro);
  const tokensEscuro = tokensDe(escuro);
  for (const [nome, valor] of Object.entries(paleta)) {
    assert.equal(tokensClaro[nome], valor, `claro: --${nome}`);
    assert.equal(tokensEscuro[nome], valor, `escuro: --${nome}`);
  }
});

test('o tema claro é forçado mesmo com o sistema em escuro', () => {
  assert.match(css, /color-scheme:\s*light;/);
});

test('a diagramação original do main voltou', () => {
  assert.match(css, /--raio:\s*10px;/);
  assert.doesNotMatch(css, /#aba-inicio/);
  assert.match(css, /\.aviso-prototipo\s*\{[^}]*padding-block:\s*8px;/);
  assert.match(css, /\.cabecalho\s*\{[^}]*padding-block:\s*20px 12px;/);
  assert.match(css, /\.abas button\s*\{[^}]*padding:\s*10px 14px;/);
  assert.match(css, /\.rodape\s*\{[^}]*margin-top:\s*32px;[^}]*padding-block:\s*16px 28px;/);
});

test('as cores antigas saíram de vez', () => {
  assert.doesNotMatch(css, /#0f6b6b|#21566b|#1FD15A|#4fc3bd|#8bc8d8/i);
});

test('nenhum texto usa o azul claro de decoração', () => {
  assert.doesNotMatch(css, /(?<![-\w])color:\s*var\(--destaque\)/);
  assert.doesNotMatch(cssGuia, /(?<![-\w])color:\s*var\(--destaque\)/);
});

test('foco, arraste e checkbox usam o azul legível', () => {
  assert.doesNotMatch(css, /outline:[^;]*var\(--destaque\)/);
  assert.match(cssGuia, /accent-color:\s*var\(--destaque-texto\);/);
});

test('a pílula ativa mantém texto próprio sobre o fundo azul', () => {
  assert.match(css, /\.pilula\.ativo\s*\{[^}]*color:\s*var\(--sobre-destaque\);/);
});

test('a página experimental saiu do projeto', () => {
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'experimento-cores.html')));
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'experimento-cores.css')));
});

test('o foco dos campos de edição usa o azul legível', () => {
  assert.equal((css.match(/outline:\s*2px solid var\(--destaque-texto\)/g) || []).length, 2);
  assert.match(css, /\.linha-campo \.campo-item:focus-visible\s*\{\s*outline:\s*none;\s*border-color:\s*var\(--destaque-texto\);\s*\}/);
});