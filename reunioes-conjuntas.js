// ================================================================
// Relatório experimental: Reuniões Conjuntas.
// Lê dados_abertos/reunioes_conjuntas.json, gerado por
// scripts/extrair_reunioes_conjuntas.py, e lista aprovações com
// mais de uma comissão. Sem filtro por comissão; só escolhe o ano.
// ================================================================

(function () {
  'use strict';

  var CAMINHO_INDICE = 'dados_abertos/reunioes_conjuntas.json';
  var PASTA_DADOS = 'dados_abertos/';

  var estado = {
    indice: null,
    carregando: false,
    rota: null
  };

  function el(id) { return document.getElementById(id); }

  function escapeHtml(txt) {
    return String(txt == null ? '' : txt).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function numero(valor) {
    return new Intl.NumberFormat('pt-BR').format(Number(valor) || 0);
  }

  function relatorios() {
    return (estado.indice && Array.isArray(estado.indice.relatorios))
      ? estado.indice.relatorios : [];
  }

  function anosDisponiveis() {
    var anos = relatorios()
      .map(function (r) { return Number(r.ano); })
      .filter(function (a) { return !isNaN(a); });
    return Array.from(new Set(anos)).sort(function (a, b) { return b - a; });
  }

  function relatorioAtual() {
    var ano = Number(el('reunioes-conjuntas-ano').value);
    return relatorios().filter(function (r) { return Number(r.ano) === ano; })[0] || null;
  }

  function registros(rel) {
    return rel && Array.isArray(rel.registros) ? rel.registros : [];
  }

  function comissaoSelecionada() {
    var sel = el('reunioes-conjuntas-comissao');
    return sel ? String(sel.value || '').trim().toUpperCase() : '';
  }

  function registrosFiltrados(rel) {
    var linhas = registros(rel);
    var sigla = comissaoSelecionada();
    if (!sigla) return linhas;
    return linhas.filter(function (r) {
      var comissoes = Array.isArray(r.comissoes) ? r.comissoes : [];
      return comissoes.some(function (c) { return String(c || '').trim().toUpperCase() === sigla; });
    });
  }

  function preencheComissoes() {
    var sel = el('reunioes-conjuntas-comissao');
    if (!sel) return;
    var atual = comissaoSelecionada();
    var permanentes = (typeof window !== 'undefined' && window.COMISSOES_PERMANENTES) || [];
    sel.innerHTML = '<option value="">Todas as comissões</option>'
      + permanentes.map(function (sigla) {
        return '<option value="' + escapeHtml(sigla) + '">' + escapeHtml(sigla) + '</option>';
      }).join('');
    if (atual && permanentes.indexOf(atual) >= 0) sel.value = atual;
  }

  function status(texto, erro) {
    var alvo = el('reunioes-conjuntas-status');
    if (!alvo) return;
    alvo.textContent = texto || '';
    alvo.classList.toggle('erro', !!erro);
  }

  function mostraVazio(html) {
    var vazio = el('reunioes-conjuntas-vazio');
    if (!vazio) return;
    vazio.innerHTML = html;
    vazio.hidden = !html;
  }

  function preencheAnos() {
    var selAno = el('reunioes-conjuntas-ano');
    if (!selAno) return;
    var atual = Number(selAno.value);
    var anos = anosDisponiveis();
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

  function totaisDeLinhas(linhas) {
    var proposicoes = {};
    var comissoes = {};
    var reunioes = {};
    var tipos = { PL: 0, PLC: 0, PR: 0 };
    linhas.forEach(function (r) {
      if (r.id_processo != null && r.id_processo !== '') proposicoes[String(r.id_processo)] = true;
      var siglas = (Array.isArray(r.comissoes) ? r.comissoes : [])
        .map(function (c) { return String(c || '').toUpperCase(); })
        .filter(Boolean)
        .sort();
      siglas.forEach(function (c) { comissoes[c] = true; });
      var data = String(r.data_iso || r.data || '').slice(0, 10);
      // Reunião = mesma data + mesmo conjunto de comissões (aproximação).
      if (data) reunioes[data + '|' + siglas.join(',')] = true;
      var tipo = String(r.tipo || '').toUpperCase();
      if (tipos[tipo] != null) tipos[tipo] += 1;
    });
    return {
      registros: linhas.length,
      proposicoes: Object.keys(proposicoes).length,
      comissoes: Object.keys(comissoes).length,
      reunioes: Object.keys(reunioes).length,
      PL: tipos.PL,
      PLC: tipos.PLC,
      PR: tipos.PR
    };
  }

  window.totaisDeLinhasReunioes = totaisDeLinhas;

  function renderizaCartoes(rel, linhas) {
    var alvo = el('reunioes-conjuntas-cartoes');
    if (!alvo) return;
    var t = totaisDeLinhas(linhas);
    alvo.innerHTML = [
      cartao('Aprovações em Reuniões Conjuntas', t.registros),
      cartao('Projetos de Lei', t.PL),
      cartao('Projetos de Lei Complementar', t.PLC),
      cartao('Projetos de Resolução', t.PR),
      cartao('Comissões envolvidas', t.comissoes),
      cartao('Quantidade de Reuniões*', t.reunioes)
    ].join('');
    alvo.hidden = false;
  }

  function proposituraHtml(r) {
    var numeroAno = r.numero_ano || ('Processo ' + (r.id_processo || 's/n'));
    var tipo = r.tipo || '';
    var rotulo = [tipo, numeroAno].filter(Boolean).join(' ');
    var html;
    if (r.url_proposicao) {
      html = '<a href="' + escapeHtml(r.url_proposicao) + '" target="_blank" rel="noopener">'
        + escapeHtml(rotulo) + '</a>';
    } else {
      html = escapeHtml(rotulo);
    }
    if (r.ementa) html += '<br><small>' + escapeHtml(r.ementa) + '</small>';
    return html;
  }

  function renderizaTabela(rel, linhas) {
    var corpo = el('reunioes-conjuntas-corpo');
    if (!corpo) return;
    corpo.innerHTML = linhas.map(function (r) {
      var comissoes = Array.isArray(r.comissoes) ? r.comissoes : [];
      var comissoesNomes = Array.isArray(r.comissoes_nomes) ? r.comissoes_nomes : [];
      var comissoesHtml = comissoes.map(function (sigla, i) {
        var nome = comissoesNomes[i] || '';
        var title = nome ? ' title="' + escapeHtml(nome) + '"' : '';
        return '<span class="pilula"' + title + '>' + escapeHtml(sigla) + '</span>';
      }).join(' ');
      return '<tr>'
        + '<td>' + escapeHtml(r.data || r.data_iso || '') + '</td>'
        + '<td>' + proposituraHtml(r) + '</td>'
        + '<td>' + (comissoesHtml || escapeHtml(comissoes.join(', '))) + '</td>'
        + '<td>' + escapeHtml(r.forma || '') + '</td>'
        + '<td>' + escapeHtml(r.texto || '') + '</td>'
        + '</tr>';
    }).join('');
  }

  function renderizaMeta(rel, linhas) {
    var alvo = el('reunioes-conjuntas-meta');
    if (!alvo) return;
    var fonte = (estado.indice && estado.indice.fonte) || {};
    var sigla = comissaoSelecionada();
    var total = rel.total != null ? rel.total : registros(rel).length;
    var contagem = '<strong>Registros:</strong> ' + numero(linhas.length);
    if (sigla) contagem += ' (de ' + numero(total) + ' no ano; filtro: ' + escapeHtml(sigla) + ')';
    else contagem += ' (ano completo)';
    contagem += '.';
    var partes = [
      '<p><strong>Ano:</strong> ' + escapeHtml(rel.ano) + '. ' + contagem + '</p>',
      '<p class="entradas-meta-fonte"><strong>Fonte:</strong> <code>tramitacao.xml</code>'
        + (fonte.url ? ' — <a href="' + escapeHtml(fonte.url) + '" target="_blank" rel="noopener">'
          + escapeHtml(fonte.nome || 'Dados Abertos da ALESP') + '</a>' : '')
        + '.</p>',
      '<p class="entradas-meta-fonte"><strong>Critério:</strong> '
        + '<code>Aprovado como parecer</code> ou <code>Aprovado na reunião conjunta</code>, '
        + 'com duas ou mais comissões (siglas ou nomes).' 
        + (sigla ? ' Exibindo apenas reuniões em que <strong>' + escapeHtml(sigla) + '</strong> participou.' : ' Todas as comissões.') + '</p>'
    ];
    if (rel.gerado_em) partes.push('<p class="entradas-meta-fonte">Relatório gerado em ' + escapeHtml(rel.gerado_em) + '.</p>');
    alvo.innerHTML = partes.join('');
    alvo.hidden = false;
  }

  function arquivo(nome) {
    return nome ? PASTA_DADOS + encodeURIComponent(nome) : '';
  }

  function acao(id, nomeArquivo, tituloHabilitado, tituloDesabilitado, download) {
    var botao = el(id);
    if (!botao) return;
    if (nomeArquivo) {
      botao.href = arquivo(nomeArquivo);
      botao.setAttribute('aria-disabled', 'false');
      botao.title = tituloHabilitado;
      if (download) botao.setAttribute('download', '');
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
      'reunioes-conjuntas-abrir-relatorio',
      arquivos.relatorio_html,
      'Abre o relatório HTML detalhado',
      'Detalhamento não publicado.'
    );
    acao(
      'reunioes-conjuntas-baixar-csv',
      arquivos.csv,
      'Baixa o CSV completo',
      'CSV não publicado.',
      true
    );
  }

  function renderiza() {
    var rel = relatorioAtual();
    var quadro = el('reunioes-conjuntas-quadro');
    if (!rel) {
      if (quadro) quadro.hidden = true;
      ['reunioes-conjuntas-cartoes', 'reunioes-conjuntas-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraVazio('<p>Não há relatório consolidado para este ano.</p>'
        + '<p>Gere os dados com <code>python scripts/extrair_reunioes_conjuntas.py --ano ANO</code>.</p>');
      status('');
      return;
    }

    mostraVazio('');
    var linhas = registrosFiltrados(rel);
    var sigla = comissaoSelecionada();
    var titulo = el('reunioes-conjuntas-titulo-tabela');
    if (titulo) titulo.textContent = 'Reuniões Conjuntas — ' + rel.ano + (sigla ? ' — ' + sigla : '');
    var sub = el('reunioes-conjuntas-subtitulo');
    if (sub) sub.textContent = sigla
      ? 'Aprovações em reunião conjunta com participação da ' + sigla
      : 'Aprovações com mais de uma comissão — todas as comissões';
    renderizaMeta(rel, linhas);
    renderizaCartoes(rel, linhas);
    renderizaTabela(rel, linhas);
    renderizaAcoes(rel);
    if (quadro) quadro.hidden = false;
    status(linhas.length ? '' : (sigla ? 'Nenhum registro encontrado para ' + sigla + ' em ' + rel.ano + '.' : ''));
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
    if (!rotaAtivaDoRelatorio('reunioes-conjuntas')) return;
    var ano = el('reunioes-conjuntas-ano').value;
    if (!ano) return;
    try {
      history.replaceState(null, '', '#relatorios/reunioes-conjuntas/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var anos = anosDisponiveis();
    if (!anos.length) return false;
    if (rota.ano && anos.indexOf(rota.ano) >= 0) {
      el('reunioes-conjuntas-ano').value = String(rota.ano);
    }
    renderiza();
    return true;
  }

  async function carregaIndice(forcar) {
    if (estado.carregando) return;
    estado.carregando = true;
    status('Carregando reuniões conjuntas...');
    var url = CAMINHO_INDICE + (forcar ? '?t=' + Date.now() : '');
    try {
      var resposta = await fetch(url, { cache: 'no-store' });
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      var dados = await resposta.json();
      if (!dados || !Array.isArray(dados.relatorios)) throw new Error('índice sem a lista de relatórios');
      estado.indice = dados;
      preencheAnos();
      if (!anosDisponiveis().length) {
        status('');
        mostraVazio('<p>Nenhum relatório de Reuniões Conjuntas foi publicado ainda.</p>'
          + '<p>Rode <code>python scripts/extrair_reunioes_conjuntas.py --ano ANO</code>.</p>');
        return;
      }
      if (!aplicaRota()) renderiza();
      sincronizaHash();
    } catch (erro) {
      estado.indice = null;
      status('Não foi possível carregar os relatórios de Reuniões Conjuntas.', true);
      ocultaQuadro();
      mostraVazio('<p>O arquivo <code>dados_abertos/reunioes_conjuntas.json</code> não'
        + ' foi encontrado ou está inválido.</p>'
        + '<p>Gere o índice com <code>python scripts/extrair_reunioes_conjuntas.py --ano ANO</code>.</p>'
        + '<p class="entradas-meta-fonte">Detalhe técnico: ' + escapeHtml(erro && erro.message ? erro.message : erro) + '</p>');
    } finally {
      estado.carregando = false;
    }
  }

  function ocultaQuadro() {
    var quadro = el('reunioes-conjuntas-quadro');
    if (quadro) quadro.hidden = true;
    var cartoes = el('reunioes-conjuntas-cartoes');
    if (cartoes) cartoes.hidden = true;
    var meta = el('reunioes-conjuntas-meta');
    if (meta) meta.hidden = true;
    return true;
  }

  function parseRota(ancora) {
    var partes = String(ancora || '').split('/').filter(Boolean);
    if (!partes.length) return { ano: null };
    return { ano: parseInt(partes[0], 10) || null };
  }

  // Chamada pelo app.js ao aplicar #relatorios/reunioes-conjuntas/ANO.
  window.selecionaReunioesConjuntasDaRota = function (ancora) {
    estado.rota = parseRota(ancora);
    if (estado.indice) aplicaRota();
  };

  window.inicializaReunioesConjuntas = function () {
    var selAno = el('reunioes-conjuntas-ano');
    if (!selAno) return;
    preencheComissoes();
    selAno.addEventListener('change', function () {
      renderiza();
      sincronizaHash();
    });
    var selComissao = el('reunioes-conjuntas-comissao');
    if (selComissao) selComissao.addEventListener('change', function () {
      renderiza();
    });
    var atualizar = el('reunioes-conjuntas-atualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregaIndice(true); });
    carregaIndice(false);
  };
})();
