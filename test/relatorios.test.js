const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'entradas.css'), 'utf8');
const app = require('../app.js');

const RELATORIOS = [
  { rota: 'remanescentes', rotulo: 'Remanescentes de anos anteriores', painel: 'aba-remanescentes' },
  { rota: 'entradas', rotulo: 'Entradas', painel: 'aba-entradas' },
  { rota: 'saidas', rotulo: 'Saídas', painel: 'aba-saidas' },
  { rota: 'saidas-sem-parecer', rotulo: 'Saídas Sem Parecer', painel: 'aba-saidas-sem-parecer' },
  { rota: 'para-julgamento', rotulo: 'Na comissão para julgamento', painel: 'aba-para-julgamento' },
  { rota: 'reunioes-conjuntas', rotulo: 'Reuniões Conjuntas', painel: 'aba-reunioes-conjuntas' }
];

test('menu principal tem Relatórios no lugar das três páginas separadas', () => {
  const nav = html.match(/<nav class="abas"[\s\S]*?<\/nav>/)[0]
    .replace(/<!--[\s\S]*?-->/g, '');
  const botoes = [...nav.matchAll(/<button\b[^>]*\bdata-aba="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)]
    .map(m => [m[1], m[2].trim()]);

  assert.deepStrictEqual(botoes, [
    ['inicio', 'Início'],
    ['relatorios', 'Relatórios'],
    ['congresso', 'Pauta de Congresso'],
    ['despachos', 'Despachos Prontos'],
    ['links', 'Links úteis'],
    ['telefones', 'Telefones']
  ]);
  assert.doesNotMatch(nav, /data-aba="(?:entradas|saidas|saidas-sem-parecer)"/);
});

test('Relatórios tem exatamente seis chips e preserva os seis painéis internos', () => {
  const pagina = html.match(/<section id="aba-relatorios"[\s\S]*?(?=<section id="aba-manuais")/)[0];
  const blocoChips = pagina.match(/<div class="relatorios-chips"[\s\S]*?<\/div>/)[0];
  const chips = [...blocoChips.matchAll(/<button\b[^>]*\bdata-relatorio="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];

  assert.equal(chips.length, 6);
  assert.deepStrictEqual(
    chips.map(m => [m[1], m[2].trim()]),
    RELATORIOS.map(r => [r.rota, r.rotulo])
  );
  for (const chip of chips) assert.match(chip[0], /aria-pressed="(?:true|false)"/);

  for (const relatorio of RELATORIOS) {
    assert.ok(pagina.includes(`id="${relatorio.painel}"`), relatorio.painel);
  }
  assert.ok(!pagina.includes('id="titulo-relatorios"'));
  assert.ok(!pagina.includes('Consulte os relatórios'));
  const conteudoPagina = pagina.slice(pagina.indexOf('>') + 1).trimStart();
  assert.ok(conteudoPagina.startsWith('<div class="relatorios-chips"'));
  assert.match(css, /\.relatorios-chips\s*\{/);
});

test('app registra só Relatórios, seleção interna e rotas canônicas + aliases legados', () => {
  const abas = appSource.match(/const ABAS_VALIDAS = \[[^\]]*\]/)[0];
  assert.match(abas, /'relatorios'/);
  for (const antigo of ['entradas', 'saidas', 'saidas-sem-parecer']) {
    assert.doesNotMatch(abas, new RegExp(`'${antigo}'`));
  }
  assert.match(appSource, /function mostraRelatorio\(/);
  assert.match(appSource, /function selecionaRelatorio\(/);
  assert.match(appSource, /const RELATORIO_PADRAO = 'entradas'/);
  assert.match(appSource, /let relatorioAtivo = RELATORIO_PADRAO/);

  // Rotas novas.
  assert.match(appSource, /nomeOriginal === 'relatorios'/);
  assert.match(appSource, /RELATORIOS_VALIDOS\.includes\(partes\[1\]\)/);
  for (const relatorio of RELATORIOS) {
    assert.ok(appSource.includes(`relatorio === '${relatorio.rota}'`), relatorio.rota);
  }
  // Aliases antigos entram pelo mesmo despacho, sem duplicar renderizadores.
  assert.match(appSource, /RELATORIOS_VALIDOS\.includes\(nomeOriginal\)/);
  assert.match(appSource, /nome = 'relatorios';\s*relatorio = nomeOriginal;\s*ancoraRelatorio = ancora;/s);
  assert.match(appSource, /history|location\.hash/); // compatibilidade de navegação segue pelo hash
  assert.match(appSource, /mostraRelatorio\(relatorioAtivo\)/);
});

test('mostraRelatorio alterna um painel e chip por vez; Entradas é padrão; selecionaRelatorio monta rotas', () => {
  const originalDocument = global.document;
  const originalLocation = global.location;
  try {
    const paineis = Object.fromEntries(RELATORIOS.map(r => [r.rota, { id: r.painel, hidden: false }]));
    const chips = RELATORIOS.map(r => ({
      dataset: { relatorio: r.rota },
      atributos: {},
      classList: { toggle() {} },
      setAttribute(nome, valor) { this.atributos[nome] = valor; }
    }));
    global.document = {
      getElementById(id) {
        const achado = Object.values(paineis).find(p => p.id === id);
        return achado || null;
      },
      querySelectorAll(seletor) {
        return seletor === '.relatorios-chips [data-relatorio]' ? chips : [];
      }
    };

    app.mostraRelatorio('nome-invalido');
    assert.equal(Object.values(paineis).filter(p => !p.hidden).length, 1);
    assert.ok(!paineis.entradas.hidden);
    assert.equal(chips.filter(c => c.atributos['aria-pressed'] === 'true').length, 1);
    const chipEntradas = chips.find(c => c.dataset.relatorio === 'entradas');
    assert.equal(chipEntradas.atributos['aria-pressed'], 'true');

    for (const relatorio of RELATORIOS) {
      app.mostraRelatorio(relatorio.rota);
      for (const r of RELATORIOS) assert.equal(paineis[r.rota].hidden, r.rota !== relatorio.rota);
      for (const chip of chips) {
        const ativo = chip.dataset.relatorio === relatorio.rota;
        assert.equal(chip.atributos['aria-pressed'], ativo ? 'true' : 'false');
      }
    }

    global.location = { hash: '#inicio' };
    app.selecionaRelatorio('saidas');
    assert.equal(global.location.hash, '#relatorios/saidas');
    app.selecionaRelatorio('saidas-sem-parecer', 'CCJR/2026');
    assert.equal(global.location.hash, '#relatorios/saidas-sem-parecer/CCJR/2026');
    app.selecionaRelatorio('entradas');
    assert.equal(global.location.hash, '#relatorios/entradas');
  } finally {
    global.document = originalDocument;
    global.location = originalLocation;
  }
});
