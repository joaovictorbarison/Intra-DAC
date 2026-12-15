const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const jsSource = fs.readFileSync(path.join(root, 'reunioes-conjuntas.js'), 'utf8');

test('Relatórios tem chip Reuniões Conjuntas e painel com ano e comissão', () => {
  const pagina = html.match(/<section id="aba-relatorios"[\s\S]*?(?=<section id="aba-manuais")/)[0];
  assert.ok(pagina.includes('data-relatorio="reunioes-conjuntas"'));
  assert.ok(pagina.includes('>Reuniões Conjuntas</button>'));
  assert.ok(pagina.includes('id="aba-reunioes-conjuntas"'));
  assert.ok(pagina.includes('id="reunioes-conjuntas-ano"'));
  assert.ok(pagina.includes('id="reunioes-conjuntas-comissao"'));
  assert.ok(pagina.includes('Todas as comissões'));
  assert.ok(pagina.includes('<code>tramitacao.xml</code>'));
  assert.ok(pagina.includes('<code>Aprovado como parecer</code>'));
  assert.ok(pagina.includes('<code>Aprovado na reunião conjunta</code>'));
});

test('app registra rota e inicialização de Reuniões Conjuntas', () => {
  assert.match(appSource, /RELATORIOS_VALIDOS = \[[^\]]*'reunioes-conjuntas'[^\]]*\]/);
  assert.ok(appSource.includes("relatorio === 'reunioes-conjuntas'"));
  assert.ok(appSource.includes('selecionaReunioesConjuntasDaRota(ancoraRelatorio)'));
  assert.ok(appSource.includes('inicializaReunioesConjuntas()'));
  assert.ok(html.includes('<script src="reunioes-conjuntas.js?v=1" defer></script>'));
});

test('JS lê índice próprio, lista comissões, forma e links; filtra por comissão', () => {
  assert.ok(jsSource.includes("CAMINHO_INDICE = 'dados_abertos/reunioes_conjuntas.json'"));
  assert.ok(jsSource.includes('r.comissoes'));
  assert.ok(jsSource.includes('r.forma'));
  assert.ok(jsSource.includes('r.texto'));
  assert.ok(jsSource.includes('r.url_proposicao'));
  assert.ok(jsSource.includes('reunioes-conjuntas-ano'));
  assert.ok(jsSource.includes('reunioes-conjuntas-comissao'));
  assert.ok(jsSource.includes('python scripts/extrair_reunioes_conjuntas.py --ano'));
});

test('relatório HTML detalhado lista fonte, comissões e registros', () => {
  assert.ok(jsSource.includes('Abre o relatório HTML detalhado'));
  assert.ok(jsSource.includes('arquivos.relatorio_html'));
  assert.ok(jsSource.includes('arquivos.csv'));
});

test('conta reuniões por data + conjunto de comissões e tipos de projeto', () => {
  global.window = {};
  require('../reunioes-conjuntas.js');
  const totais = global.window.totaisDeLinhasReunioes;
  const resultado = totais([
    { data_iso: '2026-01-01', comissoes: ['CFOP', 'CCJR'], tipo: 'PL', id_processo: '1' },
    { data_iso: '2026-01-01', comissoes: ['CCJR', 'CFOP'], tipo: 'PLC', id_processo: '2' },
    { data_iso: '2026-01-01', comissoes: ['CS'], tipo: 'PR', id_processo: '3' },
    { data_iso: '2026-01-02', comissoes: ['CFOP', 'CCJR'], tipo: 'PL', id_processo: '4' }
  ]);
  assert.equal(resultado.reunioes, 3);
  assert.equal(resultado.PL, 2);
  assert.equal(resultado.PLC, 1);
  assert.equal(resultado.PR, 1);
});
