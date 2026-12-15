const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const pagina = fs.readFileSync(path.join(root, 'saidas-sem-parecer.js'), 'utf8');

test('aba Saídas Sem Parecer existe, tem navegação e três quadros', () => {
  assert.match(html, /data-relatorio="saidas-sem-parecer"[^>]*>Saídas Sem Parecer</);
  assert.match(html, /<section id="aba-saidas-sem-parecer"/);
  assert.match(html, /<h2 id="titulo-saidas-sem-parecer">Saídas Sem Parecer<\/h2>/);
  assert.match(html, /id="saidas-sem-parecer-comissao"/);
  assert.match(html, /id="saidas-sem-parecer-ano"/);
  assert.match(html, /id="saidas-sem-parecer-corpo-5a"/);
  assert.match(html, /id="saidas-sem-parecer-corpo-5b"/);
  assert.match(html, /id="saidas-sem-parecer-corpo-6"/);
  assert.match(html, /Quadro 5a — Retiradas \/ Arquivadas/);
  assert.match(html, /Quadro 5b — Retiradas por Prazo Constitucional/);
  assert.match(html, /Quadro 6 — Não Apreciadas - Relator Especial/);
  assert.match(html, /<script src="saidas-sem-parecer\.js\?v=1" defer><\/script>/);
});

test('três tabelas têm colunas Propositura, NC, C e Total', () => {
  for (const quadro of ['5a', '5b', '6']) {
    const inicio = html.indexOf(`id="tabela-saidas-sem-parecer-${quadro}"`);
    assert.ok(inicio >= 0, quadro);
    const trecho = html.slice(inicio, inicio + 600);
    for (const coluna of ['Propositura', 'NC', 'C', 'Total']) {
      assert.ok(trecho.includes(`>${coluna}</th>`), `${quadro}: ${coluna}`);
    }
  }
});

test('app registra rota e inicialização de Saídas Sem Parecer', () => {
  assert.match(app, /ABAS_VALIDAS = \[[^\]]*'relatorios'[^\]]*\]/s);
  assert.match(app, /nome === 'relatorios'.*relatorio === 'saidas-sem-parecer'.*selecionaSaidasSemParecerDaRota/s);
  assert.match(app, /typeof inicializaSaidasSemParecer === 'function'/);
  assert.match(app, /inicializaSaidasSemParecer\(\)/);
});

test('JS lê índice próprio, totais e arquivos HTML/CSV', () => {
  assert.match(pagina, /CAMINHO_INDICE = 'dados_abertos\/saidas_sem_parecer_comissoes\.json'/);
  for (const campo of [
    'total_5a',
    'total_5b',
    'total_5',
    'tabela_por_quadro',
    'relatorio_html',
    'csv_auditoria'
  ]) {
    assert.ok(pagina.includes(campo), campo);
  }
  assert.match(pagina, /Total 5 = Total 5a \+ Total 5b/);
  assert.match(pagina, /#relatorios\/saidas-sem-parecer'\s*\+ \(sigla \? '\/' \+ sigla : ''\) \+ '\/' \+ ano/);
  assert.ok(pagina.includes('Todas as comissões'));
  assert.ok(pagina.includes('agregaRelatorios'));
  assert.match(pagina, /window\.selecionaSaidasSemParecerDaRota/);
  assert.match(pagina, /window\.inicializaSaidasSemParecer/);
});

test('índice real contém CCJR 2026 fechando totais por quadro', { skip: !fs.existsSync(path.join(root, 'dados_abertos/saidas_sem_parecer_comissoes.json')) }, () => {
  const dados = JSON.parse(fs.readFileSync(path.join(root, 'dados_abertos/saidas_sem_parecer_comissoes.json'), 'utf8'));
  const rel = dados.relatorios.find(r => r.sigla === 'CCJR' && Number(r.ano) === 2026);
  assert.ok(rel, 'CCJR 2026');
  const t = rel.totais;
  assert.equal(t.total_5, t.total_5a + t.total_5b);
  assert.equal(t.total, t.total_5 + t.total_6);
  assert.equal(t.total, t.total_nc + t.total_c);
  for (const quadro of ['5a', '5b', '6']) {
    const linhas = rel.tabela_por_quadro[quadro];
    assert.ok(Array.isArray(linhas), quadro);
    const total = linhas.find(l => l['propositura'] === 'TOTAL');
    assert.ok(total, `${quadro} TOTAL`);
    assert.equal(total.total, total.nc + total.c, `${quadro} NC/C`);
    for (const tipo of ['PL', 'PR', 'PLC', 'PEC', 'Processos', 'PDL', 'Moções', 'Redação Final', 'TOTAL']) {
      assert.ok(linhas.some(l => l['propositura'] === tipo || l.tipo === tipo || (tipo === 'TOTAL' && l['propositura'] === 'TOTAL')), `${quadro}: ${tipo}`);
    }
  }
});
