// ================================================================
// Testes da lógica pura dos guias de consulta.
// Rodar com: node --test test/guia.test.js
// ================================================================

const { test } = require('node:test');
const assert = require('node:assert');

// Os dados precisam existir como globais antes de carregar o guia.js.
const { CHECKLIST_PARECERES } = require('../dados-checklist.js');
const { SISTEMAS_MANUAL, MANUAL_SECRETARIO, MODELOS_DESPACHO } = require('../dados-manual.js');
global.CHECKLIST_PARECERES = CHECKLIST_PARECERES;
global.MANUAL_SECRETARIO = MANUAL_SECRETARIO;
global.SISTEMAS_MANUAL = SISTEMAS_MANUAL;
global.MODELOS_DESPACHO = MODELOS_DESPACHO;

const {
  escHtml,
  normalizaGuia,
  destacaTexto,
  itensChecklist,
  filtraItensChecklist,
  achataProcedimentos,
  filtraProcedimentos,
  preencheModelo
} = require('../guia.js');

/* ---------- Integridade dos dados transcritos ---------- */

test('checklist: 15 itens, números de 1 a 15 e ids únicos', () => {
  const itens = itensChecklist();
  assert.strictEqual(itens.length, 15);
  assert.deepStrictEqual(itens.map(i => i.numero).sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.strictEqual(new Set(itens.map(i => i.id)).size, 15);
});

test('manual: ids de procedimentos únicos e sistemas conhecidos', () => {
  const procedimentos = achataProcedimentos(MANUAL_SECRETARIO.partes);
  assert.ok(procedimentos.length >= 30);
  assert.strictEqual(new Set(procedimentos.map(p => p.id)).size, procedimentos.length);
  procedimentos.forEach(p => {
    assert.ok(p.blocos.length > 0, `procedimento ${p.id} sem blocos`);
    p.blocos.forEach(b => {
      assert.ok(SISTEMAS_MANUAL[b.sistema], `sistema desconhecido em ${p.id}: ${b.sistema}`);
      assert.ok(b.passos.length > 0, `bloco ${b.sistema} de ${p.id} sem passos`);
    });
  });
});

test('manual: cada parte tem título curto no índice e nenhum rótulo genérico', () => {
  const rotulos = MANUAL_SECRETARIO.partes.map(p => p.rotulo);
  assert.strictEqual(new Set(rotulos).size, rotulos.length);
  rotulos.forEach(rotulo => {
    assert.ok(rotulo && rotulo.trim().length > 4, 'rótulo vazio ou curto demais');
    assert.doesNotMatch(rotulo, /^(primeira|segunda|terceira|quarta|quinta)\s+etapa$/i);
  });
});

test('modelos de despacho: ids únicos e placeholders declarados nos campos', () => {
  assert.strictEqual(new Set(MODELOS_DESPACHO.map(m => m.id)).size, MODELOS_DESPACHO.length);
  MODELOS_DESPACHO.forEach(modelo => {
    const chaves = [...modelo.texto.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]);
    chaves.forEach(chave => {
      assert.ok(modelo.campos.includes(chave),
        `modelo ${modelo.id} usa {{${chave}}} mas não declara o campo`);
    });
  });
});

/* ---------- Normalização e destaque ---------- */

test('normalizaGuia ignora caixa e acento', () => {
  assert.strictEqual(normalizaGuia('Vísta!'), 'vista!');
  assert.strictEqual(normalizaGuia('MÉRITO'), 'merito');
});

test('destacaTexto encontra o termo sem acento e escapa HTML', () => {
  assert.strictEqual(destacaTexto('Pedido de Vísta', 'vista'), 'Pedido de <mark>Vísta</mark>');
  assert.strictEqual(destacaTexto('<b>emenda</b>', 'emenda'), '&lt;b&gt;<mark>emenda</mark>&lt;/b&gt;');
  assert.strictEqual(destacaTexto('sem termo', ''), 'sem termo');
  assert.strictEqual(destacaTexto('<script>', 'nada'), '&lt;script&gt;');
});

test('escHtml protege os caracteres usados em HTML', () => {
  assert.strictEqual(escHtml('<a href="x">&\'</a>'),
    '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

/* ---------- Checklist: filtros ---------- */

test('filtraItensChecklist busca sem acento e filtra pontos de atenção', () => {
  const itens = itensChecklist();
  const merito = filtraItensChecklist(itens, 'todos', 'merito');
  assert.ok(merito.some(i => i.id === 'item-9'));
  const criticos = filtraItensChecklist(itens, 'criticos', '');
  assert.ok(criticos.length > 0);
  assert.ok(criticos.every(i => i.critico));
  assert.strictEqual(filtraItensChecklist(itens, 'todos', 'xyzzy').length, 0);
});

/* ---------- Manual: busca ---------- */

test('filtraProcedimentos encontra por termo e respeita a ocultação do SPL', () => {
  const comSpl = filtraProcedimentos(MANUAL_SECRETARIO.partes, 'Guia de Trânsito', true);
  const semSpl = filtraProcedimentos(MANUAL_SECRETARIO.partes, 'Guia de Trânsito', false);
  const contar = partes => partes.reduce((n, p) => n + p.procedimentos.length, 0);
  assert.strictEqual(contar(comSpl), 1);
  assert.strictEqual(contar(semSpl), 0);
  assert.ok(contar(filtraProcedimentos(MANUAL_SECRETARIO.partes, 'cota', false)) > 0);
  assert.strictEqual(contar(filtraProcedimentos(MANUAL_SECRETARIO.partes, 'xyzzy', true)), 0);
});

/* ---------- Modelos de despacho ---------- */

test('preencheModelo troca campos e deixa [rótulo] quando vazio', () => {
  const texto = 'Entrada na {{comissao}} em {{data}}.';
  assert.strictEqual(
    preencheModelo(texto, { comissao: 'CCJR', data: '19/11/2026' }),
    'Entrada na CCJR em 19/11/2026.'
  );
  assert.strictEqual(
    preencheModelo(texto, { comissao: '  ', data: '' }),
    'Entrada na [comissão] em [data].'
  );
  assert.strictEqual(
    preencheModelo('Recebido de {{deputado}}.', {}),
    'Recebido de [deputado(a)].'
  );
});
