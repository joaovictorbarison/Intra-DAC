const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const jsSource = fs.readFileSync(path.join(root, 'para-julgamento.js'), 'utf8');

global.window = {};
require('../para-julgamento.js');
const calcula = global.window.calculaParaJulgamento;

test('Relatórios tem chip Na comissão para julgamento e painel com comissão e ano', () => {
  const pagina = html.match(/<section id="aba-relatorios"[\s\S]*?(?=<section id="aba-manuais")/)[0];
  assert.ok(pagina.includes('data-relatorio="para-julgamento"'));
  assert.ok(pagina.includes('>Na comissão para julgamento</button>'));
  assert.ok(pagina.includes('id="aba-para-julgamento"'));
  assert.ok(pagina.includes('id="para-julgamento-comissao"'));
  assert.ok(pagina.includes('id="para-julgamento-ano"'));
  assert.ok(pagina.includes('id="para-julgamento-corpo"'));
});

test('app registra rota e inicialização de Na comissão para julgamento', () => {
  assert.match(appSource, /RELATORIOS_VALIDOS = \[[^\]]*'para-julgamento'[^\]]*\]/);
  assert.ok(appSource.includes("relatorio === 'para-julgamento'"));
  assert.ok(appSource.includes('selecionaParaJulgamentoDaRota(ancoraRelatorio)'));
  assert.ok(appSource.includes('inicializaParaJulgamento()'));
  assert.ok(html.includes('<script src="para-julgamento.js?v=1" defer></script>'));
});

test('mostra a data de cada fonte e oferece detalhamento HTML', () => {
  assert.ok(jsSource.includes('dados_obtidos_em'));
  assert.ok(jsSource.includes('Todas as comissões'));
  assert.ok(jsSource.includes('agregaIndice'));
  assert.ok(jsSource.includes('fontesComData'));
  assert.ok(jsSource.includes('htmlDetalhado'));
  assert.ok(html.includes('id="para-julgamento-abrir-relatorio"'));
  assert.ok(jsSource.includes('para-julgamento-abrir-relatorio'));
});

test('conta: remanescentes + entradas - saídas - saídas sem parecer', () => {
  const conta = calcula({
    remanescentes: { totais: { remanescentes: 10 } },
    entradas: { totais: { total_entradas: 5, entradas: 4 } },
    saidas: { totais: { total_saidas: 3, saidas: 2 } },
    semParecer: { totais: { total: 2, total_5a: 1, total_5b: 1, total_6: 0 } }
  });
  assert.equal(conta.remanescentes, 10);
  assert.equal(conta.entradas, 5);
  assert.equal(conta.saidas, 3);
  assert.equal(conta.semParecer, 2);
  assert.equal(conta.resultado, 10);
});

test('usa os campos de fallback e calcula 5a+5b+6 quando não há total', () => {
  const conta = calcula({
    remanescentes: { totais: {} },
    entradas: { totais: { entradas: 7 } },
    saidas: { totais: { saidas: 4 } },
    semParecer: { totais: { total_5a: 2, total_5b: 3, total_6: 1 } }
  });
  assert.equal(conta.entradas, 7);
  assert.equal(conta.saidas, 4);
  assert.equal(conta.semParecer, 6);
  assert.equal(conta.resultado, -3);
});

test('reproduz cada linha dos outros relatórios por tipo e subtipo de PL', () => {
  const conta = calcula({
    remanescentes: {
      totais: { remanescentes: 10 },
      tabela: [
        { tipo: 'PL', subtipo_pl: '', total: 6 },
        { tipo: 'PL', subtipo_pl: 'PL - Outros', total: 4 },
        { tipo: 'PL', subtipo_pl: 'PL - Denominação', total: 2 },
        { tipo: 'PDL', subtipo_pl: '', total: 4 }
      ]
    },
    entradas: {
      totais: { total_entradas: 5 },
      tabela: [
        { tipo: 'PL', total_entradas: 3 },
        { tipo: 'PL - Outros', total_entradas: 2 },
        { tipo: 'PL - Denominação', total_entradas: 1 },
        { tipo: 'PDL', total_entradas: 2 }
      ]
    },
    saidas: {
      totais: { total_saidas: 3 },
      tabela: [
        { tipo: 'PL', total_saidas: 2 },
        { tipo: 'PL - Outros', total_saidas: 1 },
        { tipo: 'PL - Denominação', total_saidas: 1 },
        { tipo: 'PDL', total_saidas: 1 }
      ]
    },
    semParecer: {
      totais: { total: 2 },
      tabela: [
        { quadro: '5a', tipo: 'PL', subtipo_pl: '', total: 1 },
        { quadro: '5a', tipo: 'PL', subtipo_pl: 'PL - Outros', total: 1 },
        { quadro: '6', tipo: 'PDL', subtipo_pl: '', total: 1 }
      ]
    }
  });
  const rotulos = conta.linhas.map(l => l.rotulo);
  assert.equal(rotulos[0], 'PL');
  assert.equal(rotulos[1], 'Outros');
  assert.equal(rotulos[2], 'Denominação');
  const porRotulo = {};
  conta.linhas.filter(l => !l.sub).forEach(l => { porRotulo[l.rotulo] = l; });
  assert.equal(porRotulo.PL.resultado, 6 + 3 - 2 - 1);
  assert.equal(porRotulo.PDL.resultado, 4 + 2 - 1 - 1);
  const outros = conta.linhas.filter(l => l.rotulo === 'Outros')[0];
  assert.equal(outros.resultado, 4 + 2 - 1 - 1);
});

test('divide Na comissão em conclusivas (C) e não conclusivas (NC)', () => {
  const conta = calcula({
    remanescentes: {
      totais: {
        remanescentes: 3,
        remanescentes_conclusivas: 1,
        remanescentes_nao_conclusivas: 2
      },
      tabela: [{ tipo: 'PL', subtipo_pl: '', total: 3, nc: 2, c: 1 }]
    },
    entradas: {
      totais: { total_entradas: 2, entradas_conclusivas: 1, entradas_nao_conclusivas: 1 },
      tabela: [
        { tipo: 'PL', total_entradas: 2, entradas_conclusivas: 1, entradas_nao_conclusivas: 1 }
      ]
    },
    saidas: {
      totais: { total_saidas: 1, saidas_conclusivas: 0, saidas_nao_conclusivas: 1 },
      tabela: [
        { tipo: 'PL', total_saidas: 1, saidas_conclusivas: 0, saidas_nao_conclusivas: 1 }
      ]
    },
    semParecer: {
      totais: { total: 1, total_c: 0, total_nc: 1 },
      tabela: [{ tipo: 'PL', subtipo_pl: '', total: 1, nc: 1, c: 0 }]
    }
  });
  assert.equal(conta.resultado, 3);
  assert.equal(conta.nc, 2 + 1 - 1 - 1);
  assert.equal(conta.c, 1 + 1 - 0 - 0);
  const pl = conta.linhas.filter(l => !l.sub && l.rotulo === 'PL')[0];
  assert.equal(pl.nc, 1);
  assert.equal(pl.c, 2);
});

test('fonte ausente conta como zero sem quebrar', () => {
  const conta = calcula({
    remanescentes: { totais: { remanescentes: 4 } },
    entradas: null,
    saidas: null,
    semParecer: null
  });
  assert.equal(conta.resultado, 4);
});
