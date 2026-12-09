// ================================================================
// Testes da lógica pura do app.js (sem DOM, sem dependências).
// Rodar com: node --test test/app.test.js
// (TDD adaptado: a parte visual é conferida no navegador;
//  a lógica de texto/filtro/busca é conferida aqui.)
// ================================================================

const { test } = require('node:test');
const assert = require('node:assert');

// Antes de existir, o app.js não exporta nada: tudo falha. Esperado (RED).
const {
  normalizaTexto,
  slugCategoria,
  filtrarManuais,
  filtrarPorTexto,
  montaDespachoTexto,
  buscarTudo,
  extrairPareceresPauta
} = require('../app.js');

/* ---------- normalizaTexto: ignora maiúsculas e acentos ---------- */
test('normalizaTexto: "Vísta" e "vista" ficam iguais; acento some', () => {
  assert.strictEqual(normalizaTexto('Pedido de Vísta!'), normalizaTexto('pedido de vista!'));
  assert.strictEqual(normalizaTexto('PROTOCOLO'), 'protocolo');
  assert.strictEqual(normalizaTexto('Assinatura eletrônica'), 'assinatura eletronica');
});

/* ---------- slugCategoria: "Processo legislativo" -> "processo-legislativo" ---------- */
test('slugCategoria gera slug minúsculo com hífen', () => {
  assert.strictEqual(slugCategoria('Processo legislativo'), 'processo-legislativo');
  assert.strictEqual(slugCategoria('Gestão da DAC'), 'gestao-da-dac');
  assert.strictEqual(slugCategoria('CPIs'), 'cpis');
});

/* ---------- filtrarManuais ---------- */
const MANUAIS_TESTE = [
  { titulo: 'Pedido de vista', categoria: 'Processo legislativo', atualizado: 'nov/2026', passos: ['Conferir tempestividade'] },
  { titulo: 'Secretariado de CPI', categoria: 'CPIs', atualizado: 'out/2026', passos: ['Lavrar ata'] },
  { titulo: 'Trabalho pós-reunião', categoria: 'Secretariado', atualizado: 'nov/2026', passos: ['Registrar presença'] }
];
test('filtrarManuais: "todos" devolve tudo; filtro por categoria devolve só ela', () => {
  assert.strictEqual(filtrarManuais(MANUAIS_TESTE, 'todos').length, 3);
  assert.strictEqual(filtrarManuais(MANUAIS_TESTE, 'cpis').length, 1);
  assert.strictEqual(filtrarManuais(MANUAIS_TESTE, 'processo-legislativo')[0].titulo, 'Pedido de vista');
  assert.strictEqual(filtrarManuais(MANUAIS_TESTE, 'inexistente').length, 0);
});

/* ---------- filtrarPorTexto ---------- */
test('filtrarPorTexto ignora acento e caixa', () => {
  const itens = [{ n: 'vísta' }, { n: 'pauta' }];
  const r = filtrarPorTexto(itens, ['n'], 'VISTA');
  assert.deepStrictEqual(r, [{ n: 'vísta' }]);
});
test('filtrarPorTexto combina campos (ex.: passo dentro do manual)', () => {
  const itens = [{ titulo: 'Pedido de vista', passos: ['Avisar a presidência'] }];
  assert.strictEqual(filtrarPorTexto(itens, ['titulo', 'passos'], 'presidência').length, 1);
  assert.strictEqual(filtrarPorTexto(itens, ['titulo', 'passos'], 'xyzzy').length, 0);
});

/* ---------- montaDespachoTexto ---------- */
const DATA = new Date('2026-11-19T12:00:00');
test('montaDespachoTexto inclui tipo, proposição, comissão e assinatura', () => {
  const t = montaDespachoTexto(
    { tipo: 'Juntada de documento', proposicao: 'PL 123/2026', comissao: 'Comissão de Constituição e Justiça', obs: 'devolver ao relator' },
    DATA
  );
  assert.match(t, /Juntada de documento/);
  assert.match(t, /PL 123\/2026/);
  assert.match(t, /Comissão de Constituição e Justiça/);
  assert.match(t, /devolver ao relator/);
  assert.match(t, /São Paulo, 19 de novembro de 2026\./);
  assert.match(t, /Secretaria da Comissão\./);
});
test('montaDespachoTexto: campos vazios viram ____ e observação some quando vazia', () => {
  const t = montaDespachoTexto({ tipo: 'Inclusão em pauta', proposicao: '', comissao: '', obs: '' }, DATA);
  assert.match(t, /____/);
  assert.doesNotMatch(t, /Observação:/);
});

/* ---------- buscarTudo: agrupa por tipo com contagem ---------- */
const DADOS_TESTE = {
  MANUAIS: [{ titulo: 'Pedido de vista', categoria: 'Processo legislativo', atualizado: 'nov/2026', passos: ['Registrar no Legis'] }],
  LINKS: [{ titulo: 'Legis', descricao: 'Sistema de tramitação', url: 'endereço a definir' }],
  TELEFONES: [{ setor: 'Protocolo', finalidade: 'Autuação', ramal: '0004' }]
};
test('buscarTudo agrupa por tipo com contagem; vazio devolve três grupos vazios', () => {
  const r = buscarTudo('vista', DADOS_TESTE);
  assert.strictEqual(r.manuais.itens.length, 1);
  assert.strictEqual(r.links.itens.length, 0);
  assert.strictEqual(r.telefones.itens.length, 0);
  const r2 = buscarTudo('nada-que-existe', DADOS_TESTE);
  assert.strictEqual(r2.manuais.itens.length + r2.links.itens.length + r2.telefones.itens.length, 0);
});
test('buscarTudo encontra por ramal e por descrição de link', () => {
  assert.strictEqual(buscarTudo('0004', DADOS_TESTE).telefones.itens.length, 1);
  assert.strictEqual(buscarTudo('tramitação', DADOS_TESTE).links.itens.length, 1);
});

/* ---------- Pauta de Congresso: emenda citada no parecer ---------- */
function tramitacoesParecerCCJR(textoParecer) {
  return [
    { descricao: 'Distribuído: CCJR - Comissão de Constituição, Justiça e Redação.' },
    { descricao: textoParecer }
  ];
}

test('extrairPareceresPauta preserva emenda no parecer da CCJR (PL 914/2025)', () => {
  const pareceres = extrairPareceresPauta(tramitacoesParecerCCJR(
    'Publicado o Parecer nº 1752, de 2025, da Comissão de Constituição, Justiça e Redação, favorável à propositura com emenda. (D.A., pág. 25)'
  ));
  assert.deepStrictEqual(
    pareceres.find(p => p.comissao === 'CCJR'),
    { comissao: 'CCJR', resultado: 'favorável com emenda' }
  );
});

test('extrairPareceresPauta reconhece emendas no parecer sem confundi-las com substitutivo', () => {
  const comEmendas = extrairPareceresPauta(tramitacoesParecerCCJR(
    'Publicado o Parecer da Comissão de Constituição, Justiça e Redação, favorável ao projeto com emendas.'
  ));
  assert.match(comEmendas[0].resultado, /\bcom emenda$/);
  assert.doesNotMatch(comEmendas[0].resultado, /substitutivo/);

  const comSubstitutivo = extrairPareceresPauta(tramitacoesParecerCCJR(
    'Publicado o Parecer da Comissão de Constituição, Justiça e Redação, favorável ao projeto com emenda e substitutivo.'
  ));
  assert.match(comSubstitutivo[0].resultado, /com substitutivo/);
  assert.match(comSubstitutivo[0].resultado, /com emenda/);
});

test('extrairPareceresPauta não inventa emenda em parecer meramente favorável', () => {
  const pareceres = extrairPareceresPauta(tramitacoesParecerCCJR(
    'Publicado o Parecer da Comissão de Constituição, Justiça e Redação, favorável à propositura.'
  ));
  assert.strictEqual(pareceres[0].resultado, 'favorável');
  assert.doesNotMatch(pareceres[0].resultado, /emenda/);
});

test('extrairPareceresPauta respeita parecer explicitamente sem emenda', () => {
  for (const detalhe of [
    'favorável à propositura sem emenda',
    'favorável à propositura sem emendas',
    'favorável ao projeto, não há emenda',
    'favorável ao projeto, não há emendas',
    'favorável ao projeto, não houve emenda',
    'favorável ao projeto, não houve emendas',
    'favorável ao projeto, nenhuma emenda'
  ]) {
    const pareceres = extrairPareceresPauta(tramitacoesParecerCCJR(
      'Publicado o Parecer da Comissão de Constituição, Justiça e Redação, ' + detalhe + '.'
    ));
    assert.strictEqual(pareceres[0].resultado, 'favorável', detalhe);
  }
});
