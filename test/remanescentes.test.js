const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const jsSource = fs.readFileSync(path.join(root, 'remanescentes.js'), 'utf8');

test('Relatórios tem chip Remanescentes e painel com comissão e ano', () => {
  const pagina = html.match(/<section id="aba-relatorios"[\s\S]*?(?=<section id="aba-manuais")/)[0];
  assert.ok(pagina.includes('data-relatorio="remanescentes"'));
  assert.ok(pagina.includes('>Remanescentes de anos anteriores</button>'));
  assert.ok(pagina.includes('id="aba-remanescentes"'));
  assert.ok(pagina.includes('id="remanescentes-comissao"'));
  assert.ok(pagina.includes('id="remanescentes-ano"'));
  assert.ok(pagina.includes('id="remanescentes-corpo"'));
  assert.ok(pagina.includes('<code>tramitacao.xml</code>'));
  assert.ok(pagina.includes('<code>deliberacoes-comissoes.xml</code>'));
});

test('app registra rota e inicialização de Remanescentes', () => {
  assert.match(appSource, /RELATORIOS_VALIDOS = \[[^\]]*'remanescentes'[^\]]*\]/);
  assert.ok(appSource.includes("relatorio === 'remanescentes'"));
  assert.ok(appSource.includes('selecionaRemanescentesDaRota(ancoraRelatorio)'));
  assert.ok(appSource.includes('inicializaRemanescentes()'));
  assert.ok(html.includes('<script src="remanescentes.js?v=1" defer></script>'));
});

test('JS lê o índice próprio e usa comissão/ano', () => {
  assert.ok(jsSource.includes("CAMINHO_INDICE = 'dados_abertos/remanescentes_comissoes.json'"));
  assert.ok(jsSource.includes('remanescentes-comissao'));
  assert.ok(jsSource.includes('remanescentes-ano'));
  assert.ok(jsSource.includes('Todas as comissões'));
  assert.ok(jsSource.includes('agregaRelatorios'));
  assert.ok(jsSource.includes('tabela'));
  assert.ok(jsSource.includes('arquivos.relatorio_html'));
  assert.ok(jsSource.includes('arquivos.csv'));
});
