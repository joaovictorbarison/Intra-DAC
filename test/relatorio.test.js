// ================================================================
// Testes da lógica pura do Relatório anual das comissões.
// Rodar com: node --test test/relatorio.test.js
// ================================================================

const { test } = require('node:test');
const assert = require('node:assert');

const {
  relNormaliza,
  relDataISO,
  relFormataData,
  relEventoForaDataBase,
  relParseProposicao,
  relSiglaDoTipo,
  relChaveEspecie,
  relLinhaPorEspecie,
  relSubtipoProcesso,
  relClassificarPL,
  relLinhaParaItem,
  relDetectarEntradas,
  relDetectarExcecoes,
  relDetectarPareceres,
  relParecerDaDeliberacao,
  relExtrairEventosTramitacao,
  relCalcular,
  relGerarCSV,
  relGerarCSVExcecoes,
  relGerarCSVDetalhado,
  relNovoRelatorio,
  relChaveStorage
} = require('../relatorio.js');

const COMISSAO_CCJR = { id: 12444, sigla: 'CCJR', nome: 'Comissão de Constituição, Justiça e Redação' };

function evento(tipo, linhaId, data, extra) {
  return {
    id: `${tipo}-${linhaId}-${data}-${Math.random()}`,
    tipo,
    linhaId,
    data,
    aceito: true,
    ...extra
  };
}

function itemBase(extra) {
  return {
    id: 'item-1',
    sigla: 'PL',
    tipoProcesso: 'PL',
    idTipoProcesso: 1,
    numero: 407,
    ano: 2026,
    chave: 'PL 407/2026',
    ementa: 'Denomina praça pública.',
    linhaId: 'pl-conclusivo-denominacao',
    classificacaoConfirmada: true,
    eventos: [],
    ...extra
  };
}

/* ---------- Texto e datas ---------- */

test('relNormaliza ignora acentos, caixa e espaços repetidos', () => {
  assert.strictEqual(relNormaliza('  DENOMINAÇÃO  de Praça  '), 'denominacao de praca');
});

test('relDataISO aceita ISO e dd/mm/aaaa', () => {
  assert.strictEqual(relDataISO('2026-02-01'), '2026-02-01');
  assert.strictEqual(relDataISO('01/02/2026'), '2026-02-01');
  assert.strictEqual(relDataISO('2026-02-01T15:00'), '2026-02-01');
  assert.strictEqual(relDataISO('invalida'), '');
});

test('relFormataData devolve dd/mm/aaaa', () => {
  assert.strictEqual(relFormataData('2026-02-01'), '01/02/2026');
  assert.strictEqual(relFormataData(''), '');
});

test('relEventoForaDataBase marca eventos anteriores à data-base', () => {
  const rel = { dataBase: '2026-02-01' };
  assert.strictEqual(relEventoForaDataBase(rel, { data: '2026-01-31' }), true);
  assert.strictEqual(relEventoForaDataBase(rel, { data: '2026-02-01' }), false);
  assert.strictEqual(relEventoForaDataBase(rel, { data: '2026-03-01' }), false);
  assert.strictEqual(relEventoForaDataBase(rel, { data: '' }), false);
  assert.strictEqual(relEventoForaDataBase({}, { data: '2026-01-01' }), false);
});

/* ---------- Proposições e espécies ---------- */

test('relParseProposicao entende os formatos usados no dia a dia', () => {
  assert.deepStrictEqual(relParseProposicao('PL 407/2026'), { sigla: 'PL', numero: 407, ano: 2026, texto: 'PL 407/2026' });
  assert.deepStrictEqual(relParseProposicao('plc 1 / 2026'), { sigla: 'PLC', numero: 1, ano: 2026, texto: 'PLC 1/2026' });
  assert.deepStrictEqual(relParseProposicao('PEC 12-2025').sigla, 'PEC');
  assert.strictEqual(relParseProposicao('PL 407'), null);
  assert.strictEqual(relParseProposicao(''), null);
});

test('relSiglaDoTipo e relChaveEspecie reconhecem as espécies do relatório', () => {
  assert.strictEqual(relSiglaDoTipo('Projeto de Lei', 1), 'PL');
  assert.strictEqual(relSiglaDoTipo('Projeto de Lei Complementar', 2), 'PLC');
  assert.strictEqual(relSiglaDoTipo('Processo de Contrato', 134), 'CONTRATO');
  assert.strictEqual(relChaveEspecie('Moção'), 'MOCAO');
  assert.strictEqual(relChaveEspecie('Processo Legislativo (RGL)'), 'RGL');
  assert.strictEqual(relChaveEspecie('Redação Final'), 'REDACAO_FINAL');
});

test('relLinhaPorEspecie mapeia as linhas fixas', () => {
  assert.strictEqual(relLinhaPorEspecie('PLC'), 'plc');
  assert.strictEqual(relLinhaPorEspecie('PR'), 'pr');
  assert.strictEqual(relLinhaPorEspecie('PEC'), 'pec');
  assert.strictEqual(relLinhaPorEspecie('PDL'), 'pdl');
  assert.strictEqual(relLinhaPorEspecie('Moção'), 'mocoes');
  assert.strictEqual(relLinhaPorEspecie('Processo de Contas'), 'processos');
  assert.strictEqual(relLinhaPorEspecie('Redação Final'), 'redacao-final');
});

test('relSubtipoProcesso usa o id e, na falta dele, o nome', () => {
  assert.strictEqual(relSubtipoProcesso({ idTipoProcesso: 134, tipoProcesso: 'Processo de Contrato' }), 'contrato');
  assert.strictEqual(relSubtipoProcesso({ tipoProcesso: 'Processo de Contas' }), 'contas');
  assert.strictEqual(relSubtipoProcesso({ tipoProcesso: 'Processo Legislativo (RGL)' }), 'rgl');
  assert.strictEqual(relSubtipoProcesso({ tipoProcesso: 'Processo CFC' }), 'cfc');
  assert.strictEqual(relSubtipoProcesso({ tipoProcesso: 'Coisa estranha' }), '');
});

/* ---------- Classificação dos PLs ---------- */

test('PL normal vai para Demais PLs mesmo com ementa de denominação', () => {
  const r = relClassificarPL({ ementa: 'Denomina praça pública.', tramitacoes: [] });
  assert.strictEqual(r.regime, 'Normal');
  assert.strictEqual(r.categoria, 'denominacao');
  assert.strictEqual(r.linhaId, 'pl-normal-demais');
});

test('PL conclusivo por denominação vai para a linha de denominação', () => {
  const r = relClassificarPL({
    ementa: 'Denomina "Praça da Paz" o logradouro público.',
    tramitacoes: [{ descricao: 'Distribuído: CCJR - Comissão de Constituição, Justiça e Redação. (deliberação conclusiva).' }]
  });
  assert.strictEqual(r.regime, 'Conclusivo');
  assert.strictEqual(r.linhaId, 'pl-conclusivo-denominacao');
});

test('PL conclusivo por data comemorativa, utilidade pública e turismo', () => {
  const tram = [{ descricao: 'Distribuído: CCJR - ... (deliberação conclusiva).' }];
  assert.strictEqual(relClassificarPL({ ementa: 'Institui o Dia Estadual do Cerrado.', tramitacoes: tram }).linhaId, 'pl-conclusivo-data');
  assert.strictEqual(relClassificarPL({ ementa: 'Declara de utilidade pública a associação.', tramitacoes: tram }).linhaId, 'pl-conclusivo-utilidade');
  assert.strictEqual(relClassificarPL({ ementa: 'Declara município de interesse turístico.', tramitacoes: tram }).linhaId, 'pl-conclusivo-turismo');
});

test('PL conclusivo sem categoria vai para Outros conclusivos', () => {
  const r = relClassificarPL({
    ementa: 'Altera a estrutura administrativa.',
    tramitacoes: [{ descricao: 'Aprovado conclusivamente pela comissão.' }]
  });
  assert.strictEqual(r.linhaId, 'pl-conclusivo-outros');
});

test('relLinhaParaItem respeita a linha já sugerida', () => {
  assert.strictEqual(relLinhaParaItem(itemBase()), 'pl-conclusivo-denominacao');
  assert.strictEqual(relLinhaParaItem({ ...itemBase(), sigla: 'PLC', linhaId: 'plc' }), 'plc');
});

/* ---------- Detecção na tramitação ---------- */

test('relDetectarEntradas reconhece entrada, redistribuição e redação final', () => {
  const tram = [
    { data: '2026-02-10', descricao: 'Entrada na CCJR.' },
    { data: '2026-03-01', descricao: 'Distribuído: CCJR - Comissão de Constituição, Justiça e Redação.' },
    { data: '2026-04-01', descricao: 'Redação final.' }
  ];
  const eventos = relDetectarEntradas(tram, COMISSAO_CCJR);
  assert.strictEqual(eventos.length, 3);
  assert.strictEqual(eventos.filter(e => e.linhaId === 'redacao-final').length, 1);
});

test('relDetectarEntradas reconhece redistribuição', () => {
  const tram = [
    { data: '2026-02-10', descricao: 'Redistribuído: CCJR - Comissão de Constituição, Justiça e Redação.' },
    { data: '2026-02-11', descricao: 'CCJR: Redistribuído ao Deputado Fulano.' }
  ];
  const eventos = relDetectarEntradas(tram, COMISSAO_CCJR);
  assert.strictEqual(eventos.length, 1);
  assert.ok(eventos[0].evidencia.includes('Redistribuído: CCJR'));
});

test('relDetectarEntradas ignora outra comissão e distribuição ao relator', () => {
  const tram = [
    { data: '2026-02-10', descricao: 'Entrada na CTC.' },
    { data: '2026-02-11', descricao: 'Distribuído ao Relator Deputado Fulano.' }
  ];
  assert.strictEqual(relDetectarEntradas(tram, COMISSAO_CCJR).length, 0);
});

test('relDetectarEntradas não duplica a mesma tramitação', () => {
  const tram = [
    { data: '2026-02-10', descricao: 'Entrada na CCJR.' },
    { data: '2026-02-10', descricao: 'Entrada na CCJR.' }
  ];
  assert.strictEqual(relDetectarEntradas(tram, COMISSAO_CCJR).length, 1);
});

test('relDetectarExcecoes reconhece os tipos e ignora retirada de pauta', () => {
  const tram = [
    { data: '2026-03-01', descricao: 'Retirado a pedido do autor.' },
    { data: '2026-03-02', descricao: 'Arquivado nos termos do Regimento.' },
    { data: '2026-03-03', descricao: 'Vencimento de prazo constitucional.' },
    { data: '2026-03-04', descricao: 'Designado Relator Especial.' },
    { data: '2026-03-05', descricao: 'Retirada de pauta.' }
  ];
  const eventos = relDetectarExcecoes(tram);
  assert.deepStrictEqual(eventos.map(e => e.motivo).sort(), ['arquivamento', 'prazo', 'relator-especial', 'retirada'].sort());
});

test('relDetectarPareceres conta a decisão, não o recebimento do voto', () => {
  const tram = [
    { data: '2026-03-01', descricao: 'Recebido do Relator, pela CCJR, com voto favorável.' },
    { data: '2026-03-02', descricao: 'Aprovado como parecer da CCJR, o voto do Relator.' }
  ];
  assert.strictEqual(relDetectarPareceres(tram, COMISSAO_CCJR).length, 1);
});

test('relDetectarPareceres ignora publicação e decisão de outra comissão', () => {
  const tram = [
    { data: '2026-03-03', descricao: 'Publicado o parecer da CCJR no Diário da Assembleia.' },
    { data: '2026-03-04', descricao: 'Aprovado como parecer da CFOP, o voto do Relator.' },
    { data: '2026-03-05', descricao: 'Aprovado o parecer.' }
  ];
  assert.strictEqual(relDetectarPareceres(tram, COMISSAO_CCJR).length, 0);
});

test('relParecerDaDeliberacao distingue parecer de vista, adiamento e retirada', () => {
  assert.strictEqual(relParecerDaDeliberacao('Aprovado como parecer da CCJR, o voto de Fulano, favorável.'), true);
  assert.strictEqual(relParecerDaDeliberacao('Aprovado como parecer o voto do Deputado Fulano, favorável.'), true);
  assert.strictEqual(relParecerDaDeliberacao('Aprovada conclusivamente a propositura, na Comissão.'), true);
  assert.strictEqual(relParecerDaDeliberacao('Concedida vista conjunta ao Deputado Fulano.'), false);
  assert.strictEqual(relParecerDaDeliberacao('Adiado o item.'), false);
  assert.strictEqual(relParecerDaDeliberacao('Retirado de pauta.'), false);
  assert.strictEqual(relParecerDaDeliberacao(''), false);
});

test('relExtrairEventosTramitacao não transforma parecer de tramitação em sugestão', () => {
  const tram = [
    { data: '2026-05-13', descricao: 'Aprovado como parecer o voto do Deputado Fulano, favorável.' },
    { data: '2026-05-18', descricao: 'Entrada na Comissão de Turismo.' },
    { data: '2026-12-02', descricao: 'Aprovado como parecer da CT, CFOP, o voto de Sicrano, favorável.' }
  ];
  const eventos = relExtrairEventosTramitacao(tram, { sigla: 'CT', nome: 'Comissão de Turismo' }, {
    sigla: 'PLC',
    linhaId: 'plc',
    ementa: 'Altera a lei.',
    tramitacoes: tram
  });
  assert.strictEqual(eventos.filter(ev => ev.tipo === 'parecer').length, 0);
  assert.strictEqual(eventos.filter(ev => ev.tipo === 'entrada').length, 1);
});

/* ---------- Cálculo ---------- */

test('relCalcular fecha Q4 e separa exceções por tipo', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.remanescentes = { 'pl-conclusivo-denominacao': 10 };
  rel.itens = [itemBase({
    eventos: [
      evento('entrada', 'pl-conclusivo-denominacao', '2026-02-10'),
      evento('entrada', 'pl-conclusivo-denominacao', '2026-03-10'),
      evento('parecer', 'pl-conclusivo-denominacao', '2026-04-10'),
      evento('excecao', 'pl-conclusivo-denominacao', '2026-05-10', { motivo: 'retirada' })
    ]
  })];
  const calc = relCalcular(rel);
  const linha = calc.porId.get('pl-conclusivo-denominacao');
  assert.strictEqual(linha.remanescentes, 10);
  assert.strictEqual(linha.entradas, 2);
  assert.strictEqual(linha.pareceres, 1);
  assert.strictEqual(linha.excecoes, 1);
  assert.strictEqual(linha.naComissao, 10);
  assert.strictEqual(linha.excecoesPorTipo.retirada, 1);
  assert.strictEqual(calc.totais.naComissao, 10);
});

test('relCalcular ignora eventos anteriores à data-base', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.remanescentes = { 'pl-normal-demais': 4 };
  rel.itens = [itemBase({
    linhaId: 'pl-normal-demais',
    eventos: [
      evento('entrada', 'pl-normal-demais', '2026-01-20'),
      evento('entrada', 'pl-normal-demais', '2026-02-10'),
      evento('parecer', 'pl-normal-demais', '2026-03-10')
    ]
  })];
  const calc = relCalcular(rel);
  const linha = calc.porId.get('pl-normal-demais');
  assert.strictEqual(linha.entradas, 1);
  assert.strictEqual(linha.pareceres, 1);
  assert.strictEqual(linha.naComissao, 4);
  const fora = calc.eventos.find(ev => ev.data === '2026-01-20');
  assert.strictEqual(fora.foraDataBase, true);
  assert.ok(calc.alertas.some(a => a.texto.includes('anterior(es) à data-base')));
});

test('relCalcular soma lançamentos manuais e subtotais de Processos', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.lancamentos = [
    { id: 'l1', tipo: 'entrada', linhaId: 'processos', subtipoProcesso: 'contrato', data: '2026-02-10' },
    { id: 'l2', tipo: 'entrada', linhaId: 'processos', subtipoProcesso: 'rgl', data: '2026-02-11' },
    { id: 'l3', tipo: 'parecer', linhaId: 'processos', subtipoProcesso: 'contrato', data: '2026-03-01' }
  ];
  const calc = relCalcular(rel);
  const processos = calc.porId.get('processos');
  assert.strictEqual(processos.entradas, 2);
  assert.strictEqual(processos.pareceres, 1);
  assert.strictEqual(processos.naComissao, 1);
  assert.strictEqual(calc.processosSubtotais.find(s => s.id === 'contrato').naComissao, 0);
  assert.strictEqual(calc.processosSubtotais.find(s => s.id === 'rgl').naComissao, 1);
});

test('relCalcular agrupa os subtotais de PL e alerta Q4 negativo', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.itens = [itemBase({
    linhaId: 'pl-normal-demais',
    eventos: [
      evento('entrada', 'pl-normal-demais', '2026-02-10'),
      evento('parecer', 'pl-normal-demais', '2026-03-10'),
      evento('parecer', 'pl-normal-demais', '2026-04-10')
    ]
  })];
  const calc = relCalcular(rel);
  const grupo = calc.grupos['pl-normal'];
  assert.strictEqual(grupo.entradas, 1);
  assert.strictEqual(grupo.pareceres, 2);
  assert.strictEqual(grupo.naComissao, -1);
  assert.ok(calc.alertas.some(a => a.tipo === 'erro' && a.texto.includes('negativo')));
});

test('relCalcular alerta distribuições abertas em duplicidade', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.itens = [itemBase({
    eventos: [
      evento('entrada', 'pl-conclusivo-denominacao', '2026-02-10'),
      evento('entrada', 'pl-conclusivo-denominacao', '2026-03-10')
    ]
  })];
  const calc = relCalcular(rel);
  assert.ok(calc.alertas.some(a => a.texto.includes('distribuições abertas')));
});

/* ---------- CSV ---------- */

test('relGerarCSV usa ponto e vírgula, cabeçalho e total', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.remanescentes = { 'plc': 2 };
  rel.lancamentos = [{ id: 'l1', tipo: 'entrada', linhaId: 'plc', data: '2026-02-10' }];
  const calc = relCalcular(rel);
  const csv = relGerarCSV(rel, calc);
  assert.ok(csv.startsWith('Grupo;Linha;Remanescentes;Entradas;Pareceres;Exceções;Na comissão'));
  assert.ok(csv.includes('PLC;2;1;0;0;3'));
  assert.ok(csv.includes('TOTAL;2;1;0;0;3'));
});

test('relGerarCSVExcecoes tem uma coluna por tipo e total', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.lancamentos = [
    { id: 'l1', tipo: 'excecao', linhaId: 'plc', motivo: 'retirada', data: '2026-02-10' },
    { id: 'l2', tipo: 'excecao', linhaId: 'plc', motivo: 'arquivamento', data: '2026-02-11' }
  ];
  const calc = relCalcular(rel);
  const csv = relGerarCSVExcecoes(rel, calc);
  assert.ok(csv.startsWith('Grupo;Linha;Retirada;Arquivamento;Prazo constitucional;Relator especial;Outros;Total'));
  assert.ok(csv.includes('PLC;1;1;0;0;0;2'));
});

test('relGerarCSVDetalhado lista os eventos com evidência', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  rel.itens = [itemBase({
    eventos: [evento('entrada', 'pl-conclusivo-denominacao', '2026-02-10', { evidencia: 'Entrada na CCJR.' })]
  })];
  const calc = relCalcular(rel);
  const csv = relGerarCSVDetalhado(rel, calc);
  assert.ok(csv.startsWith('Data;Tipo;Linha;Proposição;Subtipo;Motivo;Evidência;Fonte;Contabilizado'));
  assert.ok(csv.includes('10/02/2026;Entrada;Denominação;PL 407/2026'));
  assert.ok(csv.includes('Entrada na CCJR.'));
  assert.ok(csv.includes(';Sim'));
});

/* ---------- Estrutura ---------- */

test('relNovoRelatorio cria a estrutura completa e relChaveStorage usa sigla/ano', () => {
  const rel = relNovoRelatorio({ id: 12444, sigla: 'CCJR', nome: 'CCJR' }, 2026, '2026-02-01');
  assert.strictEqual(rel.versao, 1);
  assert.deepStrictEqual(rel.itens, []);
  assert.deepStrictEqual(rel.lancamentos, []);
  assert.strictEqual(relChaveStorage(rel), 'intra-dac:relatorio:CCJR:2026');
});
