const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const saidas = fs.readFileSync(path.join(root, 'saidas.js'), 'utf8');

test('aba Saídas existe, tem tabela completa e navegação', () => {
  assert.match(html, /data-relatorio="saidas"[^>]*>Saídas</);
  assert.match(html, /<section id="aba-saidas"/);
  assert.match(html, /id="saidas-comissao"/);
  assert.match(html, /id="saidas-ano"/);
  assert.match(html, /id="saidas-corpo"/);
  assert.match(html, /id="saidas-meta"/);
  assert.match(html, /id="saidas-abrir-relatorio"/);
  assert.match(html, /id="saidas-baixar-csv"/);
  assert.match(html, /id="saidas-baixar-resumo"/);
  for (const coluna of ['Saídas', 'Red. Final', 'Total', 'Propos.', 'Concl.', 'Não concl.']) {
    assert.ok(html.includes(`>${coluna}</th>`), coluna);
  }
  assert.match(html, /<script src="saidas\.js\?v=1" defer><\/script>/);
});

test('app inclui saidas em rotas e inicialização', () => {
  assert.match(app, /ABAS_VALIDAS = \[[^\]]*'relatorios'[^\]]*\]/s);
  assert.match(app, /nome === 'relatorios'.*relatorio === 'saidas'.*selecionaSaidasDaRota/s);
  assert.match(app, /typeof inicializaSaidas === 'function'/);
  assert.match(app, /inicializaSaidas\(\)/);
});

test('saidas.js lê o índice correto e campos de Saídas', () => {
  assert.match(saidas, /CAMINHO_INDICE = 'dados_abertos\/saidas_comissoes\.json'/);
  for (const campo of [
    'total_saidas',
    'saidas',
    'redacoes_finais',
    'proposicoes_com_saida',
    'saidas_conclusivas',
    'saidas_nao_conclusivas'
  ]) {
    assert.ok(saidas.includes(campo), campo);
  }
  assert.match(saidas, /csv_saidas/);
  assert.match(saidas, /csv_resumo/);
  assert.match(saidas, /relatorio_html/);
  assert.match(saidas, /#relatorios\/saidas'\s*\+ \(sigla \? '\/' \+ sigla : ''\) \+ '\/' \+ ano/);
  assert.ok(saidas.includes('Todas as comissões'));
  assert.ok(saidas.includes('agregaRelatorios'));
  assert.match(saidas, /window\.selecionaSaidasDaRota/);
  assert.match(saidas, /window\.inicializaSaidas/);
});

test('relatório HTML detalhado inclui registros descartados e Concedida vista omitida', () => {
  assert.match(html, /Registros descartados/);
  assert.match(html, /Concedida vista.*omitida/s);
  assert.match(html, /Aprovada cota/);
  assert.match(html, /Aprovada a juntada/);
  assert.match(html, /Aprovado o voto vencido/);
  assert.match(html, /Ciência do vencedor/);
  assert.match(html, /Aprovado o projeto/);
  assert.match(html, /Aprovado o substitutivo/);
  assert.match(html, /Aprovado o PDL/);
});

test('índice CCJR 2026 renderizável fecha totais e lista categorias/tipos', { skip: !fs.existsSync(path.join(root, 'dados_abertos/saidas_comissoes.json')) }, () => {
  const dados = JSON.parse(fs.readFileSync(path.join(root, 'dados_abertos/saidas_comissoes.json'), 'utf8'));
  const rel = dados.relatorios.find(r => r.sigla === 'CCJR' && Number(r.ano) === 2026);
  assert.ok(rel, 'CCJR 2026');
  assert.equal(rel.totais.total_saidas, 724);
  assert.equal(rel.totais.saidas, 690);
  assert.equal(rel.totais.redacoes_finais, 34);
  assert.equal(rel.totais.proposicoes_com_saida, 720);
  assert.equal(rel.totais.saidas_conclusivas, 54);
  assert.equal(rel.totais.saidas_nao_conclusivas, 636);
  const tipos = new Set(rel.tabela.map(l => l.tipo));
  for (const tipo of ['PL', 'PR', 'PLC', 'PEC', 'PDL', 'Processos', 'Moções', 'Total']) {
    assert.ok(tipos.has(tipo), tipo);
  }
  for (const categoria of [
    'PL - Outros',
    'PL - Denominação',
    'PL - Utilidade Pública',
    'PL - Datas Comemorativas',
    'PL - Municípios de Interesse Turístico ou Estância Turística'
  ]) {
    assert.ok(tipos.has(categoria), categoria);
  }
  assert.equal(rel.arquivos.relatorio_html, 'ccjr_2026_saidas_relatorio.html');
  assert.equal(rel.arquivos.csv_saidas, 'saidas_ccjr_2026.csv');
  assert.equal(rel.arquivos.csv_resumo, 'contagem_saidas_ccjr_2026.csv');
});
