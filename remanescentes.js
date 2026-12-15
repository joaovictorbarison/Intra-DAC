// ================================================================
// Aba Remanescentes de anos anteriores.
// Lê dados_abertos/remanescentes_comissoes.json, gerado por
// scripts/extrair_remanescentes.py: proposituras que já estavam na
// comissão no início do ano, sem saída reconhecida até essa data.
// ================================================================

(function () {
  'use strict';

  var CAMINHO_INDICE = 'dados_abertos/remanescentes_comissoes.json';
  var PASTA_DADOS = 'dados_abertos/';

  function permitida(sigla) {
    var lista = (typeof window !== 'undefined' && window.COMISSOES_PERMANENTES) || null;
    return !lista || lista.indexOf(String(sigla || '').toUpperCase()) >= 0;
  }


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

  function listaComissoes() {
    var mapa = new Map();
    var cadastradas = (estado.indice && estado.indice.comissoes) || [];
    cadastradas.forEach(function (c) { if (c && c.sigla && permitida(c.sigla)) mapa.set(c.sigla, c.nome || ''); });
    relatorios().forEach(function (r) { if (r && r.sigla && permitida(r.sigla) && !mapa.has(r.sigla)) mapa.set(r.sigla, r.nome || ''); });
    return Array.from(mapa.entries())
      .map(function (par) { return { sigla: par[0], nome: par[1] }; })
      .sort(function (a, b) { return a.sigla.localeCompare(b.sigla); });
  }

  function anosDa(sigla) {
    var anos = relatorios()
      .filter(function (r) { return !sigla || r.sigla === sigla; })
      .map(function (r) { return Number(r.ano); })
      .filter(function (a) { return !isNaN(a); });
    return Array.from(new Set(anos)).sort(function (a, b) { return b - a; });
  }

  function relatoriosDoAno(ano) {
    var porSigla = {};
    relatorios().forEach(function (r) {
      if (r && permitida(r.sigla) && Number(r.ano) === Number(ano)) porSigla[r.sigla] = r;
    });
    return Object.keys(porSigla).map(function (sigla) { return porSigla[sigla]; });
  }

  // Soma todos os relatórios do ano em um "total" de todas as comissões.
  function agregaRelatorios(lista) {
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
        var chave = (linha.tipo || '') + '|' + (linha.subtipo_pl || '');
        var alvo = linhas[chave] || (linhas[chave] = {
          rotulo: linha.rotulo,
          tipo: linha.tipo,
          subtipo_pl: linha.subtipo_pl || '',
          sub: !!linha.sub
        });
        ['total', 'nc', 'c'].forEach(function (campo) {
          alvo[campo] = (alvo[campo] || 0) + (Number(linha[campo]) || 0);
        });
        var antiga = linha.mais_antiga || '';
        if (antiga && (!alvo.mais_antiga || antiga < alvo.mais_antiga)) {
          alvo.mais_antiga = antiga;
        }
      });
      if ((rel.dados_obtidos_em || '') > dadosObtidos) dadosObtidos = rel.dados_obtidos_em;
      if ((rel.gerado_em || '') > gerado) gerado = rel.gerado_em;
    });
    return {
      sigla: '',
      nome: 'Todas as comissões',
      ano: Number(el('remanescentes-ano').value),
      gerado_em: gerado,
      dados_obtidos_em: dadosObtidos,
      totais: totais,
      tabela: Object.keys(linhas).map(function (chave) { return linhas[chave]; }),
      arquivos: {}
    };
  }

  function relatorioAtual() {
    var sigla = el('remanescentes-comissao').value;
    var ano = Number(el('remanescentes-ano').value);
    if (!sigla) return agregaRelatorios(relatoriosDoAno(ano));
    return relatorios().filter(function (r) {
      return r.sigla === sigla && Number(r.ano) === ano;
    })[0] || null;
  }

  function status(texto, erro) {
    var alvo = el('remanescentes-status');
    if (!alvo) return;
    alvo.textContent = texto || '';
    alvo.classList.toggle('erro', !!erro);
  }

  function mostraVazio(html) {
    var vazio = el('remanescentes-vazio');
    if (!vazio) return;
    vazio.innerHTML = html;
    vazio.hidden = !html;
  }

  function preencheComissoes() {
    var sel = el('remanescentes-comissao');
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
    var selAno = el('remanescentes-ano');
    if (!selAno) return;
    var sigla = el('remanescentes-comissao').value;
    var atual = Number(selAno.value);
    var anos = anosDa(sigla);
    selAno.innerHTML = anos.map(function (a) {
      return '<option value="' + a + '">' + a + '</option>';
    }).join('');
    if (anos.indexOf(atual) >= 0) selAno.value = String(atual);
    else if (anos.length) selAno.value = String(anos[0]);
  }

  function renderizaTabela(rel) {
    var corpo = el('remanescentes-corpo');
    if (!corpo) return;
    var linhas = Array.isArray(rel.tabela) ? rel.tabela : [];
    corpo.innerHTML = linhas.map(function (linha) {
      var rotulo = String(linha.rotulo || linha.tipo || '');
      var classe = linha.tipo === 'Total' ? 'total' : (linha.sub ? 'sub' : '');
      return '<tr' + (classe ? ' class="' + classe + '"' : '') + '>'
        + '<td>' + escapeHtml(rotulo) + '</td>'
        + '<td class="num">' + numero(linha.total) + '</td>'
        + '<td class="num">' + escapeHtml(linha.mais_antiga || '') + '</td>'
        + '</tr>';
    }).join('');
  }

  function renderizaMeta(rel) {
    var alvo = el('remanescentes-meta');
    if (!alvo) return;
    var fonte = (estado.indice && estado.indice.fonte) || {};
    var partes = [
      '<p><strong>Comissão:</strong> ' + escapeHtml(rel.sigla)
        + (rel.nome ? ' - ' + escapeHtml(rel.nome) : '')
        + '. <strong>Ano:</strong> ' + escapeHtml(rel.ano) + '.</p>',
      '<p class="entradas-meta-fonte"><strong>Fonte:</strong> '
        + '<code>tramitacao.xml</code> e <code>deliberacoes-comissoes.xml</code>'
        + (fonte.url ? ' - <a href="' + escapeHtml(fonte.url) + '" target="_blank" rel="noopener">'
          + escapeHtml(fonte.nome || 'Dados Abertos da ALESP') + '</a>' : '')
        + '.</p>',
      '<p class="entradas-meta-fonte"><strong>Critério:</strong> entrada/reentrada na comissão antes do ano, '
        + 'sem saída reconhecida até 1º de janeiro do ano (união das regras de Saídas e de Saídas Sem Parecer). '
        + 'Saídas dentro do ano não removem a propositura.</p>'
    ];
    if (rel.gerado_em) partes.push('<p class="entradas-meta-fonte">Relatório gerado em ' + escapeHtml(rel.gerado_em) + '.</p>');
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
    } else {
      botao.removeAttribute('href');
      botao.setAttribute('aria-disabled', 'true');
      botao.title = tituloDesabilitado;
    }
  }

  function renderizaAcoes(rel) {
    var arquivos = rel.arquivos || {};
    acao(
      'remanescentes-abrir-relatorio',
      arquivos.relatorio_html,
      'Abre o relatório HTML detalhado',
      'Detalhamento não publicado.'
    );
    var abrir = el('remanescentes-abrir-relatorio');
    if (abrir) abrir.removeAttribute('download');
    acao(
      'remanescentes-baixar-csv',
      arquivos.csv,
      'Baixa o CSV com uma linha por remanescente',
      'CSV não publicado.'
    );
  }

  function renderiza() {
    var rel = relatorioAtual();
    var quadro = el('remanescentes-quadro');
    if (!rel) {
      if (quadro) quadro.hidden = true;
      ['remanescentes-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraVazio('<p>Não há relatório consolidado para esta comissão e ano.</p>'
        + '<p>Gere os dados com <code>python scripts/extrair_remanescentes.py'
        + ' --comissao SIGLA --ano ANO</code>.</p>');
      status('');
      return;
    }
    mostraVazio('');
    var titulo = el('remanescentes-titulo-tabela');
    var agregado = !rel.sigla;
    if (titulo) titulo.textContent = 'Remanescentes de anos anteriores — '
      + (agregado ? 'Todas as comissões' : rel.sigla) + ' · ' + rel.ano;
    var sub = el('remanescentes-subtitulo');
    if (sub) sub.textContent = agregado
      ? 'Soma das comissões permanentes com relatório publicado para o ano'
      : 'Quantitativos por tipo de proposição (ocorrências em aberto no início do ano)';
    renderizaMeta(rel);
    renderizaTabela(rel);
    renderizaAcoes(rel);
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
    if (!rotaAtivaDoRelatorio('remanescentes')) return;
    var sigla = el('remanescentes-comissao').value;
    var ano = el('remanescentes-ano').value;
    if (!ano) return;
    try {
      history.replaceState(null, '', '#relatorios/remanescentes'
        + (sigla ? '/' + sigla : '') + '/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var sel = el('remanescentes-comissao');
    var sigla = rota.sigla || '';
    var existe = !sigla || listaComissoes().some(function (c) { return c.sigla === sigla; });
    if (!existe) return false;
    sel.value = sigla;
    preencheAnos();
    if (rota.ano && anosDa(sigla).indexOf(rota.ano) >= 0) {
      el('remanescentes-ano').value = String(rota.ano);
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
        throw new Error('Índice sem a lista de relatórios');
      }
      estado.indice = dados;
      preencheComissoes();
      if (!listaComissoes().length) {
        status('');
        mostraVazio('<p>Nenhum relatório consolidado foi publicado ainda.</p>'
          + '<p>Rode <code>python scripts/extrair_remanescentes.py --comissao SIGLA --ano ANO</code>.</p>');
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
      var quadro = el('remanescentes-quadro');
      if (quadro) quadro.hidden = true;
      var meta = el('remanescentes-meta');
      if (meta) meta.hidden = true;
      mostraVazio('<p>O arquivo <code>dados_abertos/remanescentes_comissoes.json</code> não'
        + ' foi encontrado ou está inválido.</p>'
        + '<p>Confirme que a página está sendo aberta pelo servidor'
        + ' (<code>node server.js</code>) e gere o índice com:</p>'
        + '<pre>python scripts/extrair_remanescentes.py --comissao CCJR --ano 2026</pre>'
        + '<p class="entradas-meta-fonte">Detalhe técnico: ' + escapeHtml(erro && erro.message ? erro.message : erro) + '</p>');
    } finally {
      estado.carregando = false;
    }
  }

  function parseRota(ancora) {
    var partes = String(ancora || '').split('/').filter(Boolean);
    if (!partes.length) return null;
    // #relatorios/remanescentes/ANO = total; #relatorios/remanescentes/SIGLA/ANO = comissão.
    if (/^\d{4}$/.test(partes[0])) {
      return { sigla: '', ano: parseInt(partes[0], 10) };
    }
    return {
      sigla: partes[0].toUpperCase(),
      ano: partes[1] ? parseInt(partes[1], 10) : null
    };
  }

  // Chamada pelo app.js ao aplicar #relatorios/remanescentes/SIGLA/ANO.
  window.selecionaRemanescentesDaRota = function (ancora) {
    var rota = parseRota(ancora);
    if (!rota) return;
    estado.rota = rota;
    if (estado.indice) aplicaRota();
  };

  window.inicializaRemanescentes = function () {
    var selComissao = el('remanescentes-comissao');
    if (!selComissao) return;
    selComissao.addEventListener('change', function () {
      preencheAnos();
      renderiza();
      sincronizaHash();
    });
    var selAno = el('remanescentes-ano');
    if (selAno) selAno.addEventListener('change', function () {
      renderiza();
      sincronizaHash();
    });
    var atualizar = el('remanescentes-atualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregaIndice(true); });
    carregaIndice(false);
  };
})();
