// ================================================================
// Aba "Na comissão para julgamento".
// Não tem script Python próprio: é uma conta a partir dos índices já
// publicados dos outros relatórios:
//   remanescentes de anos anteriores
//   + entradas no ano
//   - saídas no ano
//   - saídas sem parecer no ano (5a + 5b + 6)
// ================================================================

(function () {
  'use strict';

  var FONTES = {
    remanescentes: {
      caminho: 'dados_abertos/remanescentes_comissoes.json',
      rotulo: 'Remanescentes de anos anteriores'
    },
    entradas: {
      caminho: 'dados_abertos/entradas_comissoes.json',
      rotulo: 'Entradas'
    },
    saidas: {
      caminho: 'dados_abertos/saidas_comissoes.json',
      rotulo: 'Saídas'
    },
    semParecer: {
      caminho: 'dados_abertos/saidas_sem_parecer_comissoes.json',
      rotulo: 'Saídas Sem Parecer'
    }
  };

  var ORDEM_TIPOS = ['PL', 'PR', 'PLC', 'PEC', 'Processos', 'PDL', 'Moções'];
  var CATEGORIAS_PL = [
    'PL - Outros',
    'PL - Denominação',
    'PL - Utilidade Pública',
    'PL - Datas Comemorativas',
    'PL - Municípios de Interesse Turístico ou Estância Turística'
  ];

  var estado = {
    indices: null,
    carregando: false,
    rota: null
  };

  function permitida(sigla) {
    var lista = (typeof window !== 'undefined' && window.COMISSOES_PERMANENTES) || null;
    return !lista || lista.indexOf(String(sigla || '').toUpperCase()) >= 0;
  }

  function el(id) { return document.getElementById(id); }

  function escapeHtml(txt) {
    return String(txt == null ? '' : txt).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function numero(valor) {
    return new Intl.NumberFormat('pt-BR').format(Number(valor) || 0);
  }

  function num(valor) {
    var n = Number(valor);
    return isNaN(n) ? 0 : n;
  }

  function relatorios(indice) {
    return (indice && Array.isArray(indice.relatorios)) ? indice.relatorios : [];
  }

  function relatorioDe(indice, sigla, ano) {
    return relatorios(indice).filter(function (r) {
      return r && r.sigla === sigla && Number(r.ano) === ano;
    })[0] || null;
  }

  // ---- Conta (funções puras, também usadas nos testes) -------------------

  function remanescentesDe(rel) {
    return rel ? num((rel.totais || {}).remanescentes) : 0;
  }

  function entradasDe(rel) {
    if (!rel) return 0;
    var t = rel.totais || {};
    return t.total_entradas != null ? num(t.total_entradas) : num(t.entradas);
  }

  function saidasDe(rel) {
    if (!rel) return 0;
    var t = rel.totais || {};
    return t.total_saidas != null ? num(t.total_saidas) : num(t.saidas);
  }

  function semParecerDe(rel) {
    if (!rel) return 0;
    var t = rel.totais || {};
    if (t.total != null) return num(t.total);
    var cinco = t.total_5 != null
      ? num(t.total_5)
      : num(t.total_5a) + num(t.total_5b);
    return cinco + num(t.total_6);
  }

  function calcula(rels) {
    var remanescentes = remanescentesDe(rels.remanescentes);
    var entradas = entradasDe(rels.entradas);
    var saidas = saidasDe(rels.saidas);
    var semParecer = semParecerDe(rels.semParecer);
    var t = (rels.semParecer && rels.semParecer.totais) || {};
    var tr = (rels.remanescentes && rels.remanescentes.totais) || {};
    var te = (rels.entradas && rels.entradas.totais) || {};
    var ts = (rels.saidas && rels.saidas.totais) || {};
    return {
      remanescentes: remanescentes,
      entradas: entradas,
      saidas: saidas,
      semParecer: semParecer,
      semParecer5a: num(t.total_5a),
      semParecer5b: num(t.total_5b),
      semParecer6: num(t.total_6),
      total5: t.total_5 != null ? num(t.total_5) : num(t.total_5a) + num(t.total_5b),
      resultado: remanescentes + entradas - saidas - semParecer,
      nc: num(tr.remanescentes_nao_conclusivas)
        + num(te.entradas_nao_conclusivas)
        - num(ts.saidas_nao_conclusivas)
        - num(t.total_nc),
      c: num(tr.remanescentes_conclusivas)
        + num(te.entradas_conclusivas)
        - num(ts.saidas_conclusivas)
        - num(t.total_c),
      linhas: linhasPorTipo(rels)
    };
  }

  // ---- Linhas por tipo / categoria (as mesmas dos outros relatórios) -----

  // Normaliza a chave de uma linha das tabelas dos outros índices.
  // Entradas/Saídas usam `tipo` = "PL - Outros"; os demais usam
  // `tipo` = "PL" + `subtipo_pl` = "PL - Outros".
  function chaveDaLinha(linha) {
    var tipo = String(linha.tipo || '');
    var subtipo = String(linha.subtipo_pl || '');
    if (!subtipo && tipo.indexOf('PL - ') === 0) {
      subtipo = tipo;
      tipo = 'PL';
    }
    return tipo + '|' + subtipo;
  }

  function mapaPorTipo(rel, campo, alternativa) {
    var mapa = {};
    var tabela = (rel && Array.isArray(rel.tabela)) ? rel.tabela : [];
    tabela.forEach(function (linha) {
      if (!linha || linha.tipo === 'Total') return;
      var chave = chaveDaLinha(linha);
      if (chave.indexOf('Total|') === 0) return;
      var valor = campo && linha[campo] != null
        ? num(linha[campo])
        : (alternativa ? num(linha[alternativa]) : num(linha.total));
      mapa[chave] = (mapa[chave] || 0) + valor;
    });
    return mapa;
  }

  function mapaCampo(rel, campo) {
    var mapa = {};
    var tabela = (rel && Array.isArray(rel.tabela)) ? rel.tabela : [];
    tabela.forEach(function (linha) {
      if (!linha || linha.tipo === 'Total') return;
      var chave = chaveDaLinha(linha);
      if (chave.indexOf('Total|') === 0) return;
      mapa[chave] = (mapa[chave] || 0) + num(linha[campo]);
    });
    return mapa;
  }

  function chavesDeTabela(mapas) {
    var subtipos = new Set();
    mapas.forEach(function (mapa) {
      Object.keys(mapa).forEach(function (chave) {
        var partes = chave.split('|');
        if (partes[0] === 'PL' && partes[1]) subtipos.add(partes[1]);
      });
    });
    var ordenados = [];
    CATEGORIAS_PL.forEach(function (categoria) {
      if (subtipos.has(categoria)) {
        ordenados.push(categoria);
        subtipos.delete(categoria);
      }
    });
    Array.from(subtipos).sort().forEach(function (categoria) { ordenados.push(categoria); });

    var chaves = [];
    ORDEM_TIPOS.forEach(function (tipo) {
      chaves.push({ chave: tipo + '|', rotulo: tipo, tipo: tipo, subtipo: '', sub: false });
      if (tipo === 'PL') {
        ordenados.forEach(function (subtipo) {
          chaves.push({
            chave: 'PL|' + subtipo,
            rotulo: subtipo.replace(/^PL - /, ''),
            tipo: 'PL',
            subtipo: subtipo,
            sub: true
          });
        });
      }
    });
    return chaves;
  }

  function linhasPorTipo(rels) {
    var mapaRem = mapaPorTipo(rels.remanescentes, 'total');
    var mapaEnt = mapaPorTipo(rels.entradas, 'total_entradas', 'entradas');
    var mapaSai = mapaPorTipo(rels.saidas, 'total_saidas', 'saidas');
    var mapaSem = mapaPorTipo(rels.semParecer, 'total');
    // Parcelas NC/C de cada fonte, para a divisão final.
    var ncC = {
      remNc: mapaCampo(rels.remanescentes, 'nc'),
      remC: mapaCampo(rels.remanescentes, 'c'),
      entNc: mapaCampo(rels.entradas, 'entradas_nao_conclusivas'),
      entC: mapaCampo(rels.entradas, 'entradas_conclusivas'),
      saiNc: mapaCampo(rels.saidas, 'saidas_nao_conclusivas'),
      saiC: mapaCampo(rels.saidas, 'saidas_conclusivas'),
      semNc: mapaCampo(rels.semParecer, 'nc'),
      semC: mapaCampo(rels.semParecer, 'c')
    };
    return chavesDeTabela([mapaRem, mapaEnt, mapaSai, mapaSem]).map(function (chave) {
      var valor = function (mapa) { return mapa[chave.chave] || 0; };
      var rem = valor(mapaRem);
      var ent = valor(mapaEnt);
      var sai = valor(mapaSai);
      var sem = valor(mapaSem);
      return {
        rotulo: chave.rotulo,
        tipo: chave.tipo,
        subtipo_pl: chave.subtipo,
        sub: chave.sub,
        remanescentes: rem,
        entradas: ent,
        saidas: sai,
        semParecer: sem,
        resultado: rem + ent - sai - sem,
        nc: valor(ncC.remNc) + valor(ncC.entNc) - valor(ncC.saiNc) - valor(ncC.semNc),
        c: valor(ncC.remC) + valor(ncC.entC) - valor(ncC.saiC) - valor(ncC.semC)
      };
    });
  }

  window.calculaParaJulgamento = calcula;

  // ---- Listas de comissões e anos ---------------------------------------

  function listaComissoes() {
    var mapa = new Map();
    if (!estado.indices) return [];
    Object.keys(FONTES).forEach(function (chave) {
      var indice = estado.indices[chave];
      if (!indice) return;
      (indice.comissoes || []).forEach(function (c) {
        if (c && c.sigla && permitida(c.sigla) && !mapa.has(c.sigla)) mapa.set(c.sigla, c.nome || '');
      });
      relatorios(indice).forEach(function (r) {
        if (r && r.sigla && permitida(r.sigla) && !mapa.has(r.sigla)) mapa.set(r.sigla, r.nome || '');
      });
    });
    return Array.from(mapa.entries())
      .map(function (par) { return { sigla: par[0], nome: par[1] }; })
      .sort(function (a, b) { return a.sigla.localeCompare(b.sigla); });
  }

  function anosDa(sigla) {
    var anos = [];
    if (!estado.indices) return anos;
    Object.keys(FONTES).forEach(function (chave) {
      relatorios(estado.indices[chave]).forEach(function (r) {
        if (r && (!sigla || r.sigla === sigla) && !isNaN(Number(r.ano))) anos.push(Number(r.ano));
      });
    });
    return Array.from(new Set(anos)).sort(function (a, b) { return b - a; });
  }

  function preencheComissoes() {
    var sel = el('para-julgamento-comissao');
    if (!sel) return;
    var atual = sel.value;
    var comissoes = listaComissoes();
    sel.innerHTML = '<option value="">Todas as comissões</option>'
      + comissoes.map(function (c) {
        var rotulo = c.nome ? c.sigla + ' - ' + c.nome : c.sigla;
        return '<option value="' + escapeHtml(c.sigla) + '">' + escapeHtml(rotulo) + '</option>';
      }).join('');
    if (!atual || comissoes.some(function (c) { return c.sigla === atual; })) sel.value = atual;
  }

  function preencheAnos() {
    var selAno = el('para-julgamento-ano');
    if (!selAno) return;
    var sigla = el('para-julgamento-comissao').value;
    var atual = Number(selAno.value);
    var anos = anosDa(sigla);
    selAno.innerHTML = anos.map(function (a) {
      return '<option value="' + a + '">' + a + '</option>';
    }).join('');
    if (anos.indexOf(atual) >= 0) selAno.value = String(atual);
    else if (anos.length) selAno.value = String(anos[0]);
  }

  // ---- Render -----------------------------------------------------------

  function relatoriosDoAno(indice, ano) {
    var porSigla = {};
    relatorios(indice).forEach(function (r) {
      if (r && permitida(r.sigla) && Number(r.ano) === Number(ano)) porSigla[r.sigla] = r;
    });
    return Object.keys(porSigla).map(function (sigla) { return porSigla[sigla]; });
  }

  // Soma o índice inteiro do ano em um "total" de todas as comissões.
  function agregaIndice(indice, ano) {
    var lista = relatoriosDoAno(indice, ano);
    if (!lista.length) return null;
    var totais = {};
    var linhas = {};
    var dadosObtidos = '';
    var gerado = '';
    lista.forEach(function (rel) {
      Object.keys(rel.totais || {}).forEach(function (chave) {
        if (typeof rel.totais[chave] === 'number') {
          totais[chave] = (totais[chave] || 0) + rel.totais[chave];
        }
      });
      (Array.isArray(rel.tabela) ? rel.tabela : []).forEach(function (linha) {
        var chave = chaveDaLinha(linha);
        var alvo = linhas[chave];
        if (!alvo) {
          alvo = linhas[chave] = {};
          Object.keys(linha).forEach(function (campo) {
            if (typeof linha[campo] !== 'number') alvo[campo] = linha[campo];
          });
        }
        Object.keys(linha).forEach(function (campo) {
          if (typeof linha[campo] === 'number') {
            alvo[campo] = (alvo[campo] || 0) + linha[campo];
          }
        });
        if (linha.mais_antiga && (!alvo.mais_antiga || linha.mais_antiga < alvo.mais_antiga)) {
          alvo.mais_antiga = linha.mais_antiga;
        }
      });
      if ((rel.dados_obtidos_em || '') > dadosObtidos) dadosObtidos = rel.dados_obtidos_em;
      if ((rel.gerado_em || '') > gerado) gerado = rel.gerado_em;
    });
    return {
      sigla: '',
      nome: 'Todas as comissões',
      ano: Number(ano),
      gerado_em: gerado,
      dados_obtidos_em: dadosObtidos,
      totais: totais,
      tabela: Object.keys(linhas).map(function (chave) { return linhas[chave]; })
    };
  }

  function relsAtuais() {
    var sigla = el('para-julgamento-comissao').value;
    var ano = Number(el('para-julgamento-ano').value);
    var rels = {};
    Object.keys(FONTES).forEach(function (chave) {
      var indice = estado.indices && estado.indices[chave];
      rels[chave] = sigla
        ? relatorioDe(indice, sigla, ano)
        : agregaIndice(indice, ano);
    });
    return { sigla: sigla, ano: ano, rels: rels };
  }

  function fontesAusentes(rels) {
    return Object.keys(FONTES).filter(function (chave) { return !rels[chave]; });
  }

  function status(texto, erro) {
    var alvo = el('para-julgamento-status');
    if (!alvo) return;
    alvo.textContent = texto || '';
    alvo.classList.toggle('erro', !!erro);
  }

  function mostraAviso(html) {
    var alvo = el('para-julgamento-vazio');
    if (!alvo) return;
    alvo.innerHTML = html;
    alvo.hidden = !html;
  }

  function renderizaTabela(conta) {
    var corpo = el('para-julgamento-corpo');
    if (!corpo) return;
    function celulas(valores) {
      return valores.map(function (valor) {
        return '<td class="num">' + numero(valor) + '</td>';
      }).join('');
    }
    var linhas = (conta.linhas || []).map(function (l) {
      return '<tr' + (l.sub ? ' class="sub"' : '') + '>'
        + '<td>' + escapeHtml(l.rotulo) + '</td>'
        + celulas([l.remanescentes, l.entradas, l.saidas, l.semParecer, l.resultado, l.c, l.nc])
        + '</tr>';
    });
    linhas.push(
      '<tr class="total"><td>TOTAL</td>'
      + celulas([conta.remanescentes, conta.entradas, conta.saidas, conta.semParecer, conta.resultado, conta.c, conta.nc])
      + '</tr>'
    );
    corpo.innerHTML = linhas.join('');
  }

  function rotuloComissao(item) {
    return item.sigla || 'Todas as comissões';
  }

  function dataCurta(iso) {
    var texto = String(iso || '');
    var m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return texto;
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  function dataDaFonte(chave, rel) {
    var indice = estado.indices && estado.indices[chave];
    return (rel && (rel.dados_obtidos_em || rel.gerado_em))
      || (indice && indice.atualizado_em) || '';
  }

  function fontesComData(item) {
    var rels = item.rels || {};
    return Object.keys(FONTES).map(function (chave) {
      var rel = rels[chave];
      if (!rel) return FONTES[chave].rotulo + ' (sem dados)';
      var data = dataCurta(dataDaFonte(chave, rel));
      return FONTES[chave].rotulo + (data ? ' (fonte de ' + data + ')' : '');
    });
  }

  function renderizaMeta(item, conta) {
    var alvo = el('para-julgamento-meta');
    if (!alvo) return;
    var ausentes = fontesAusentes(item.rels);
    var partes = [
      '<p><strong>Comissão:</strong> ' + escapeHtml(rotuloComissao(item))
        + '. <strong>Ano:</strong> ' + escapeHtml(item.ano) + '.</p>',
      '<p class="entradas-meta-fonte"><strong>Conta:</strong> remanescentes + entradas '
        + '- saídas - saídas sem parecer = <strong>' + numero(conta.resultado) + '</strong>. '
        + 'Saídas sem parecer: ' + numero(conta.semParecer) + ' (5a '
        + numero(conta.semParecer5a) + ' · 5b ' + numero(conta.semParecer5b)
        + ' · 6 ' + numero(conta.semParecer6) + ').</p>'
    ];
    partes.push('<p class="entradas-meta-fonte"><strong>Fontes:</strong> '
      + escapeHtml(fontesComData(item).join(' · ')) + '.</p>');
    if (ausentes.length) {
      partes.push('<p class="entradas-meta-fonte"><strong>Atenção:</strong> sem dados de '
        + escapeHtml(ausentes.map(function (c) { return FONTES[c].rotulo; }).join(', '))
        + ' para esta comissão/ano; a conta fica incompleta até gerar esses relatórios.</p>');
    }
    alvo.innerHTML = partes.join('');
    alvo.hidden = false;
  }

  function htmlDetalhado(item, conta) {
    var cabecalho = [
      ['Tipo / categoria', false],
      ['Remanescentes', true], ['Entradas', true], ['Saídas', true],
      ['Sem parecer', true], ['Na comissão', true],
      ['Concl. (C)', true], ['Não concl. (NC)', true]
    ].map(function (par) {
      return '<th' + (par[1] ? ' class="num"' : '') + '>' + escapeHtml(par[0]) + '</th>';
    }).join('');
    var corpo = (conta.linhas || []).map(function (l) {
      return '<tr' + (l.sub ? ' class="sub"' : '') + '>'
        + '<td>' + escapeHtml(l.rotulo) + '</td>'
        + [l.remanescentes, l.entradas, l.saidas, l.semParecer, l.resultado, l.c, l.nc]
          .map(function (v) { return '<td class="num">' + numero(v) + '</td>'; }).join('')
        + '</tr>';
    }).join('');
    var total = '<tr class="total"><td>TOTAL</td>'
      + [conta.remanescentes, conta.entradas, conta.saidas, conta.semParecer,
        conta.resultado, conta.c, conta.nc]
        .map(function (v) { return '<td class="num">' + numero(v) + '</td>'; }).join('')
      + '</tr>';
    var fontes = fontesComData(item).map(function (t) {
      return '<li>' + escapeHtml(t) + '</li>';
    }).join('');
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width, initial-scale=1">'
      + '<title>Na comissão para julgamento - ' + escapeHtml(item.sigla) + ' ' + escapeHtml(item.ano) + '</title>'
      + '<style>'
      + 'body{font-family:system-ui,Segoe UI,Arial,sans-serif;margin:2rem auto;max-width:1200px;padding:0 1rem;color:#1f2933}'
      + 'h1{font-size:1.4rem} h2{font-size:1.1rem;margin-top:2rem}'
      + 'table{border-collapse:collapse;width:100%;font-size:.9rem}'
      + 'th,td{border:1px solid #cfd6dd;padding:.35rem .5rem;text-align:left;vertical-align:top}'
      + 'th{background:#eef2f5} .num{text-align:right;white-space:nowrap}'
      + 'tr.sub td:first-child{padding-left:1.6rem;color:#52606d}'
      + 'tr.total td{font-weight:700;background:#f5f7fa}'
      + '.nota{color:#52606d;font-size:.85rem} code{background:#eef2f5;padding:0 .2rem}'
      + '</style></head><body>'
      + '<h1>Na comissão para julgamento</h1>'
      + '<p><strong>Comissão:</strong> ' + escapeHtml(rotuloComissao(item))
      + ' &middot; <strong>Ano:</strong> ' + escapeHtml(item.ano) + '</p>'
      + '<p><strong>Conta:</strong> remanescentes + entradas - saídas - saídas sem parecer = '
      + '<strong>' + numero(conta.resultado) + '</strong></p>'
      + '<h2>Fontes</h2><ul>' + fontes + '</ul>'
      + '<h2>Quantitativos por tipo</h2>'
      + '<table><thead><tr>' + cabecalho + '</tr></thead><tbody>' + corpo + total + '</tbody></table>'
      + '<p class="nota">C e NC aplicam a mesma conta às parcelas conclusivas e não conclusivas; '
      + 'a diferença entre o total e C + NC vem das Redações Finais, que não têm regime. '
      + 'Este relatório é derivado dos índices de Remanescentes, Entradas, Saídas e Saídas Sem Parecer.</p>'
      + '</body></html>';
  }

  window.geraHtmlParaJulgamento = htmlDetalhado;

  function abreDetalhamento() {
    var item = relsAtuais();
    if (!item.ano) return;
    var html = htmlDetalhado(item, calcula(item.rels));
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    var janela = window.open(url, '_blank');
    if (!janela) {
      var a = document.createElement('a');
      a.href = url;
      a.download = 'para_julgamento_' + (item.sigla || 'todas') + '_' + item.ano + '.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function renderiza() {
    var quadro = el('para-julgamento-quadro');
    var item = relsAtuais();
    if (!estado.indices || !item.ano) {
      if (quadro) quadro.hidden = true;
      mostraAviso('<p>Nenhum relatório publicado ainda.</p>');
      status('');
      return;
    }
    var conta = calcula(item.rels);
    var ausentes = fontesAusentes(item.rels);
    if (ausentes.length === Object.keys(FONTES).length) {
      if (quadro) quadro.hidden = true;
      ['para-julgamento-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraAviso('<p>Não há dados publicados para esta comissão/ano.</p>');
      status('');
      return;
    }
    mostraAviso('');
    var titulo = el('para-julgamento-titulo-tabela');
    if (titulo) titulo.textContent = 'Na comissão para julgamento — ' + rotuloComissao(item) + ' · ' + item.ano;
    var sub = el('para-julgamento-subtitulo');
    if (sub) sub.textContent = 'Remanescentes + entradas - saídas - saídas sem parecer';
    renderizaMeta(item, conta);
    renderizaTabela(conta);
    if (quadro) quadro.hidden = false;
    status(ausentes.length ? 'Conta incompleta: faltam fontes para esta comissão/ano.' : '', ausentes.length > 0);
  }

  // ---- Rota e carga ------------------------------------------------------

  function rotaAtivaDoRelatorio(relatorio) {
    var hash = location.hash || '';
    var raiz = '#relatorios/' + relatorio;
    var legado = '#' + relatorio;
    return hash === raiz
      || hash.indexOf(raiz + '/') === 0
      || hash === legado
      || hash.indexOf(legado + '/') === 0;
  }

  function sincronizaHash() {
    if (!rotaAtivaDoRelatorio('para-julgamento')) return;
    var sigla = el('para-julgamento-comissao').value;
    var ano = el('para-julgamento-ano').value;
    if (!ano) return;
    try {
      history.replaceState(null, '', '#relatorios/para-julgamento'
        + (sigla ? '/' + sigla : '') + '/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function parseRota(ancora) {
    var partes = String(ancora || '').split('/').filter(Boolean);
    if (!partes.length) return null;
    // #relatorios/para-julgamento/ANO = total; .../SIGLA/ANO = comissão.
    if (/^\d{4}$/.test(partes[0])) {
      return { sigla: '', ano: parseInt(partes[0], 10) };
    }
    return {
      sigla: partes[0].toUpperCase(),
      ano: partes[1] ? parseInt(partes[1], 10) : null
    };
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var sel = el('para-julgamento-comissao');
    var sigla = rota.sigla || '';
    var existe = !sigla || listaComissoes().some(function (c) { return c.sigla === sigla; });
    if (!existe) return false;
    sel.value = sigla;
    preencheAnos();
    if (rota.ano && anosDa(sigla).indexOf(rota.ano) >= 0) {
      el('para-julgamento-ano').value = String(rota.ano);
    }
    renderiza();
    return true;
  }

  async function carregaIndices(forcar) {
    if (estado.carregando) return;
    estado.carregando = true;
    status('Carregando relatórios...');
    var sufixo = forcar ? '?t=' + Date.now() : '';
    var chaves = Object.keys(FONTES);
    try {
      var respostas = await Promise.all(chaves.map(function (chave) {
        return fetch(FONTES[chave].caminho + sufixo, { cache: 'no-store' })
          .then(function (resposta) {
            if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
            return resposta.json();
          })
          .then(function (dados) {
            if (!dados || !Array.isArray(dados.relatorios)) {
              throw new Error('Índice sem a lista de relatórios');
            }
            return dados;
          })
          .catch(function () { return null; });
      }));
      estado.indices = {};
      chaves.forEach(function (chave, i) { estado.indices[chave] = respostas[i]; });
      preencheComissoes();
      if (!listaComissoes().length) {
        status('');
        mostraAviso('<p>Nenhum relatório publicado ainda. Gere primeiro os relatórios de Entradas, Saídas, Saídas Sem Parecer e Remanescentes.</p>');
        return;
      }
      if (!aplicaRota()) {
        preencheAnos();
        renderiza();
      }
      sincronizaHash();
    } finally {
      estado.carregando = false;
    }
  }

  // Chamada pelo app.js ao aplicar #relatorios/para-julgamento/SIGLA/ANO.
  window.selecionaParaJulgamentoDaRota = function (ancora) {
    var rota = parseRota(ancora);
    if (!rota) return;
    estado.rota = rota;
    if (estado.indices) aplicaRota();
  };

  window.inicializaParaJulgamento = function () {
    var selComissao = el('para-julgamento-comissao');
    if (!selComissao) return;
    selComissao.addEventListener('change', function () {
      preencheAnos();
      renderiza();
      sincronizaHash();
    });
    var selAno = el('para-julgamento-ano');
    if (selAno) selAno.addEventListener('change', function () {
      renderiza();
      sincronizaHash();
    });
    var atualizar = el('para-julgamento-atualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregaIndices(true); });
    var abrir = el('para-julgamento-abrir-relatorio');
    if (abrir) abrir.addEventListener('click', abreDetalhamento);
    carregaIndices(false);
  };
})();
