// ================================================================
// Aba Saídas Sem Parecer.
// Lê dados_abertos/saidas_sem_parecer_comissoes.json, gerado por
// scripts/extrair_saidas_sem_parecer.py, e consolida Quadros 5a/5b/6.
// ================================================================

(function () {
  'use strict';

  var CAMINHO_INDICE = 'dados_abertos/saidas_sem_parecer_comissoes.json';
  var PASTA_DADOS = 'dados_abertos/';

  var QUADROS = [
    { chave: '5a', titulo: 'Quadro 5a — Retiradas / Arquivadas', id: 'saidas-sem-parecer-corpo-5a' },
    { chave: '5b', titulo: 'Quadro 5b — Retiradas por Prazo Constitucional', id: 'saidas-sem-parecer-corpo-5b' },
    { chave: '6', titulo: 'Quadro 6 — Não Apreciadas - Relator Especial', id: 'saidas-sem-parecer-corpo-6' }
  ];

  var estado = {
    indice: null,
    carregando: false,
    rota: null
  };

  var FORMATO_DATA = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric'
  });
  var FORMATO_HORA = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit', minute: '2-digit'
  });

  function el(id) { return document.getElementById(id); }

  function escapeHtml(txt) {
    return String(txt == null ? '' : txt).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function numero(valor) {
    return new Intl.NumberFormat('pt-BR').format(Number(valor) || 0);
  }

  function dataHora(iso) {
    if (!iso) return null;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return { data: FORMATO_DATA.format(d), hora: FORMATO_HORA.format(d) };
  }

  function relatorios() {
    return (estado.indice && Array.isArray(estado.indice.relatorios))
      ? estado.indice.relatorios : [];
  }

  function listaComissoes() {
    var mapa = new Map();
    var cadastradas = (estado.indice && estado.indice.comissoes) || [];
    cadastradas.forEach(function (c) { if (c && c.sigla) mapa.set(c.sigla, c.nome || ''); });
    relatorios().forEach(function (r) { if (r && r.sigla && !mapa.has(r.sigla)) mapa.set(r.sigla, r.nome || ''); });
    return Array.from(mapa.entries())
      .map(function (par) { return { sigla: par[0], nome: par[1] }; })
      .sort(function (a, b) { return a.sigla.localeCompare(b.sigla); });
  }

  function anosDa(sigla) {
    var anos = relatorios()
      .filter(function (r) { return r.sigla === sigla; })
      .map(function (r) { return Number(r.ano); })
      .filter(function (a) { return !isNaN(a); });
    return Array.from(new Set(anos)).sort(function (a, b) { return b - a; });
  }

  function relatorioAtual() {
    var sigla = el('saidas-sem-parecer-comissao').value;
    var ano = Number(el('saidas-sem-parecer-ano').value);
    return relatorios().filter(function (r) {
      return r.sigla === sigla && Number(r.ano) === ano;
    })[0] || null;
  }

  function status(texto, erro) {
    var alvo = el('saidas-sem-parecer-status');
    if (!alvo) return;
    alvo.textContent = texto || '';
    alvo.classList.toggle('erro', !!erro);
  }

  function mostraVazio(html) {
    var vazio = el('saidas-sem-parecer-vazio');
    if (!vazio) return;
    vazio.innerHTML = html;
    vazio.hidden = !html;
  }

  function preencheComissoes() {
    var sel = el('saidas-sem-parecer-comissao');
    if (!sel) return;
    var atual = sel.value;
    var comissoes = listaComissoes();
    sel.innerHTML = comissoes.map(function (c) {
      var rotulo = c.nome ? c.sigla + ' — ' + c.nome : c.sigla;
      return '<option value="' + escapeHtml(c.sigla) + '">' + escapeHtml(rotulo) + '</option>';
    }).join('');
    if (comissoes.some(function (c) { return c.sigla === atual; })) sel.value = atual;
    else if (comissoes.length) sel.value = comissoes[0].sigla;
  }

  function preencheAnos() {
    var selAno = el('saidas-sem-parecer-ano');
    if (!selAno) return;
    var sigla = el('saidas-sem-parecer-comissao').value;
    var atual = Number(selAno.value);
    var anos = anosDa(sigla);
    selAno.innerHTML = anos.map(function (a) {
      return '<option value="' + a + '">' + a + '</option>';
    }).join('');
    if (anos.indexOf(atual) >= 0) selAno.value = String(atual);
    else if (anos.length) selAno.value = String(anos[0]);
  }

  function cartao(rotulo, valor, classe) {
    return '<div class="entradas-cartao ' + (classe || '') + '">'
      + '<span class="rotulo">' + escapeHtml(rotulo) + '</span>'
      + '<span class="valor">' + numero(valor) + '</span>'
      + '</div>';
  }

  function renderizaCartoes(rel) {
    var alvo = el('saidas-sem-parecer-cartoes');
    if (!alvo) return;
    var t = rel.totais || {};
    alvo.innerHTML = [
      cartao('Total sem parecer', t.total, 'cartao-rf'),
      cartao('Quadro 5a', t.total_5a),
      cartao('Quadro 5b', t.total_5b),
      cartao('Total 5', t.total_5),
      cartao('Quadro 6', t.total_6, 'cartao-rf'),
      cartao('Conclusivas (C)', t.total_c, 'cartao-c'),
      cartao('Não conclusivas (NC)', t.total_nc, 'cartao-nc'),
      cartao('Proposições', t.proposicoes_com_saida)
    ].join('');
    alvo.hidden = false;
  }

  function linhasDoQuadro(rel, quadro) {
    if (rel.tabela_por_quadro && Array.isArray(rel.tabela_por_quadro[quadro])) {
      return rel.tabela_por_quadro[quadro];
    }
    return (Array.isArray(rel.tabela) ? rel.tabela : [])
      .filter(function (l) { return l.quadro === quadro; });
  }

  function renderizaTabela(rel, quadro, idCorpo) {
    var corpo = el(idCorpo);
    if (!corpo) return;
    var linhas = linhasDoQuadro(rel, quadro);
    corpo.innerHTML = linhas.map(function (linha) {
      var nome = String(linha['propositura'] || linha.tipo || '');
      var total = linha.total != null ? linha.total : linha.total_saidas;
      var nc = linha.nc != null ? linha.nc : linha.saidas_nao_conclusivas;
      var c = linha.c != null ? linha.c : linha.saidas_conclusivas;
      var classe = nome === 'TOTAL' || nome === 'Total' ? 'total' : (linha.sub ? 'sub' : '');
      var rotulo = nome === 'TOTAL' || nome === 'Total' ? 'TOTAL' : nome.replace(/^PL - /, '');
      return '<tr' + (classe ? ' class="' + classe + '"' : '') + '>'
        + '<td>' + escapeHtml(rotulo) + '</td>'
        + '<td class="num">' + numero(nc) + '</td>'
        + '<td class="num">' + numero(c) + '</td>'
        + '<td class="num">' + numero(total) + '</td>'
        + '</tr>';
    }).join('');
  }

  function renderizaMeta(rel) {
    var alvo = el('saidas-sem-parecer-meta');
    if (!alvo) return;
    var d = dataHora(rel.dados_obtidos_em);
    var gerado = dataHora(rel.gerado_em);
    var partes = [];
    if (d) {
      partes.push('<p><strong>Dados obtidos em:</strong> ' + escapeHtml(d.data)
        + (d.hora ? ', às ' + escapeHtml(d.hora) : '') + '.</p>');
    } else {
      partes.push('<p><strong>Dados obtidos em:</strong> data não informada.</p>');
    }
    var fonte = (estado.indice && estado.indice.fonte) || {};
    var base = 'Base: <code>tramitacao.xml</code>, <code>proposituras.xml</code>, '
      + 'palavras-chave e API pública do portal quando disponível';
    if (fonte.url) {
      base += ' — <a href="' + escapeHtml(fonte.url) + '" target="_blank" rel="noopener">'
        + escapeHtml(fonte.nome || 'Dados Abertos da ALESP') + '</a>';
    }
    if (gerado) base += '. Relatório gerado em ' + escapeHtml(gerado.data) + '.';
    partes.push('<p class="entradas-meta-fonte">' + base + '</p>');
    alvo.innerHTML = partes.join('');
    alvo.hidden = false;
  }

  function arquivo(nome) {
    if (!nome) return '';
    var caminho = String(nome).split('/').map(function (parte) {
      return encodeURIComponent(parte);
    }).join('/');
    return PASTA_DADOS + caminho;
  }

  function acao(id, nomeArquivo, tituloHabilitado, tituloDesabilitado) {
    var botao = el(id);
    if (!botao) return;
    if (nomeArquivo) {
      botao.href = arquivo(nomeArquivo);
      botao.setAttribute('aria-disabled', 'false');
      botao.title = tituloHabilitado;
      botao.setAttribute('download', '');
    } else {
      botao.removeAttribute('href');
      botao.setAttribute('aria-disabled', 'true');
      botao.title = tituloDesabilitado;
      botao.removeAttribute('download');
    }
  }

  function renderizaAcoes(rel) {
    var arquivos = rel.arquivos || {};
    acao(
      'saidas-sem-parecer-abrir-relatorio',
      arquivos.relatorio_html,
      'Abre o relatório com o detalhamento de cada saída sem parecer',
      'Detalhamento não publicado.'
    );
    // Relatório HTML não precisa `download`; abrir no navegador.
    var abrir = el('saidas-sem-parecer-abrir-relatorio');
    if (abrir) abrir.removeAttribute('download');
    acao(
      'saidas-sem-parecer-baixar-csv',
      arquivos.csv_auditoria,
      'Baixa o CSV de auditoria (quadro, tipo, NC/C, datas, texto e ementa)',
      'CSV de auditoria não publicado.'
    );
  }

  function renderiza() {
    var rel = relatorioAtual();
    var quadro = el('saidas-sem-parecer-quadro');
    if (!rel) {
      if (quadro) quadro.hidden = true;
      ['saidas-sem-parecer-cartoes', 'saidas-sem-parecer-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraVazio('<p>Não há relatório consolidado para esta comissão e ano.</p>'
        + '<p>Gere os dados com <code>python scripts/extrair_saidas_sem_parecer.py'
        + ' --comissao SIGLA --ano ANO</code>.</p>');
      status('');
      return;
    }
    mostraVazio('');
    var titulo = el('saidas-sem-parecer-titulo-tabela');
    if (titulo) titulo.textContent = 'Saídas sem parecer — ' + rel.sigla + ' · ' + rel.ano;
    var sub = el('saidas-sem-parecer-subtitulo');
    if (sub) sub.textContent = rel.nome || '';
    renderizaMeta(rel);
    renderizaCartoes(rel);
    QUADROS.forEach(function (q) { renderizaTabela(rel, q.chave, q.id); });
    renderizaAcoes(rel);
    var total5 = el('saidas-sem-parecer-total5');
    if (total5) {
      var t = rel.totais || {};
      var a = Number(t.total_5a) || 0;
      var b = Number(t.total_5b) || 0;
      var total = Number(t.total_5) || (a + b);
      total5.textContent = 'Total 5 = Total 5a + Total 5b: '
        + numero(a) + ' + ' + numero(b) + ' = ' + numero(total);
    }
    if (quadro) quadro.hidden = false;
    status('');
  }

  function rotaAtivaDoRelatorio(relatorio) {
    var hash = location.hash || '';
    var raizRelatorio = '#relatorios/' + relatorio;
    var raizLegado = '#' + relatorio;
    return hash === raizRelatorio
      || hash.indexOf(raizRelatorio + '/') === 0
      || hash === raizLegado
      || hash.indexOf(raizLegado + '/') === 0;
  }

  function sincronizaHash() {
    if (!rotaAtivaDoRelatorio('saidas-sem-parecer')) return;
    var sigla = el('saidas-sem-parecer-comissao').value;
    var ano = el('saidas-sem-parecer-ano').value;
    if (!sigla || !ano) return;
    try {
      history.replaceState(null, '', '#relatorios/saidas-sem-parecer/' + sigla + '/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var sel = el('saidas-sem-parecer-comissao');
    var existe = listaComissoes().some(function (c) { return c.sigla === rota.sigla; });
    if (!existe) return false;
    sel.value = rota.sigla;
    preencheAnos();
    if (rota.ano && anosDa(rota.sigla).indexOf(rota.ano) >= 0) {
      el('saidas-sem-parecer-ano').value = String(rota.ano);
    }
    renderiza();
    return true;
  }

  async function carregaIndice(forcar) {
    if (estado.carregando) return;
    estado.carregando = true;
    status('Carregando relatórios consolidados...');
    var url = CAMINHO_INDICE + (forcar ? '?t=' + Date.now() : '');
    try {
      var resposta = await fetch(url, { cache: 'no-store' });
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      var dados = await resposta.json();
      if (!dados || !Array.isArray(dados.relatorios)) {
        throw new Error('índice sem a lista de relatórios');
      }
      estado.indice = dados;
      preencheComissoes();
      if (!listaComissoes().length) {
        status('');
        mostraVazio('<p>Nenhum relatório consolidado foi publicado ainda.</p>'
          + '<p>Rode <code>python scripts/extrair_saidas_sem_parecer.py --comissao SIGLA --ano ANO</code>.</p>');
        return;
      }
      if (!aplicaRota()) {
        preencheAnos();
        renderiza();
      }
      sincronizaHash();
    } catch (erro) {
      estado.indice = null;
      status('Não foi possível carregar os relatórios consolidados.', true);
      var quadro = el('saidas-sem-parecer-quadro');
      if (quadro) quadro.hidden = true;
      var cartoes = el('saidas-sem-parecer-cartoes');
      if (cartoes) cartoes.hidden = true;
      var meta = el('saidas-sem-parecer-meta');
      if (meta) meta.hidden = true;
      mostraVazio('<p>O arquivo <code>dados_abertos/saidas_sem_parecer_comissoes.json</code> não'
        + ' foi encontrado ou está inválido.</p>'
        + '<p>Confirme que a página está sendo aberta pelo servidor'
        + ' (<code>node server.js</code>) e gere o índice com:</p>'
        + '<pre>python scripts/extrair_saidas_sem_parecer.py --comissao CCJR --ano 2026</pre>'
        + '<p class="entradas-meta-fonte">Detalhe técnico: ' + escapeHtml(erro && erro.message ? erro.message : erro) + '</p>');
    } finally {
      estado.carregando = false;
    }
  }

  function parseRota(ancora) {
    var partes = String(ancora || '').split('/').filter(Boolean);
    if (!partes.length) return null;
    return {
      sigla: partes[0].toUpperCase(),
      ano: partes[1] ? parseInt(partes[1], 10) : null
    };
  }

  // Chamada pelo app.js ao aplicar o hash (#relatorios/saidas-sem-parecer/CCJR/2026; legado #saidas-sem-parecer/...).
  window.selecionaSaidasSemParecerDaRota = function (ancora) {
    var rota = parseRota(ancora);
    if (!rota) return;
    estado.rota = rota;
    if (estado.indice) aplicaRota();
  };

  window.inicializaSaidasSemParecer = function () {
    var selComissao = el('saidas-sem-parecer-comissao');
    if (!selComissao) return;
    selComissao.addEventListener('change', function () {
      preencheAnos();
      renderiza();
      sincronizaHash();
    });
    var selAno = el('saidas-sem-parecer-ano');
    if (selAno) selAno.addEventListener('change', function () {
      renderiza();
      sincronizaHash();
    });
    var atualizar = el('saidas-sem-parecer-atualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregaIndice(true); });
    carregaIndice(false);
  };
})();
