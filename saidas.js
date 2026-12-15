// ================================================================
// Aba Saídas nas comissões.
// Lê dados_abertos/saidas_comissoes.json, gerado por
// scripts/conferir_saidas_comissao.py, e monta tabela, cartões,
// metadados e links de detalhamento/CSV.
// ================================================================

(function () {
  'use strict';

  var CAMINHO_INDICE = 'dados_abertos/saidas_comissoes.json';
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
        var chave = linha.tipo || '';
        var alvo = linhas[chave] || (linhas[chave] = { tipo: chave });
        Object.keys(linha).forEach(function (campo) {
          if (typeof linha[campo] === 'number') {
            alvo[campo] = (alvo[campo] || 0) + linha[campo];
          }
        });
      });
      if ((rel.dados_obtidos_em || '') > dadosObtidos) dadosObtidos = rel.dados_obtidos_em;
      if ((rel.gerado_em || '') > gerado) gerado = rel.gerado_em;
    });
    return {
      sigla: '',
      nome: 'Todas as comissões',
      ano: Number(el('saidas-ano').value),
      gerado_em: gerado,
      dados_obtidos_em: dadosObtidos,
      totais: totais,
      tabela: Object.keys(linhas).map(function (chave) { return linhas[chave]; }),
      arquivos: {}
    };
  }

  function relatorioAtual() {
    var sigla = el('saidas-comissao').value;
    var ano = Number(el('saidas-ano').value);
    if (!sigla) return agregaRelatorios(relatoriosDoAno(ano));
    return relatorios().filter(function (r) {
      return r.sigla === sigla && Number(r.ano) === ano;
    })[0] || null;
  }

  function status(texto, erro) {
    var alvo = el('saidas-status');
    if (!alvo) return;
    alvo.textContent = texto || '';
    alvo.classList.toggle('erro', !!erro);
  }

  function mostraVazio(html) {
    var vazio = el('saidas-vazio');
    if (!vazio) return;
    vazio.innerHTML = html;
    vazio.hidden = !html;
  }

  function preencheComissoes() {
    var sel = el('saidas-comissao');
    if (!sel) return;
    var atual = sel.value;
    var comissoes = listaComissoes();
    sel.innerHTML = '<option value="">Todas as comissões</option>'
      + comissoes.map(function (c) {
        var rotulo = c.nome ? c.sigla + ' — ' + c.nome : c.sigla;
        return '<option value="' + escapeHtml(c.sigla) + '">' + escapeHtml(rotulo) + '</option>';
      }).join('');
    if (!atual || comissoes.some(function (c) { return c.sigla === atual; })) sel.value = atual;
  }

  function preencheAnos() {
    var selAno = el('saidas-ano');
    if (!selAno) return;
    var sigla = el('saidas-comissao').value;
    var atual = Number(selAno.value);
    var anos = anosDa(sigla);
    selAno.innerHTML = anos.map(function (a) {
      return '<option value="' + a + '">' + a + '</option>';
    }).join('');
    if (anos.indexOf(atual) >= 0) selAno.value = String(atual);
    else if (anos.length) selAno.value = String(anos[0]);
  }

  function renderizaTabela(rel) {
    var corpo = el('saidas-corpo');
    if (!corpo) return;
    var linhas = Array.isArray(rel.tabela) ? rel.tabela : [];
    corpo.innerHTML = linhas.map(function (linha) {
      var tipo = String(linha.tipo || '');
      var classe = tipo === 'Total' ? 'total' : (tipo.indexOf('PL - ') === 0 ? 'sub' : '');
      var rotulo = tipo === 'Total' ? 'TOTAL' : tipo.replace(/^PL - /, '');
      return '<tr' + (classe ? ' class="' + classe + '"' : '') + '>'
        + '<td>' + escapeHtml(rotulo) + '</td>'
        + '<td class="num">' + numero(linha.saidas) + '</td>'
        + '<td class="num">' + numero(linha.redacoes_finais) + '</td>'
        + '<td class="num">' + numero(linha.total_saidas) + '</td>'
        + '<td class="num">' + numero(linha.proposicoes_com_saida) + '</td>'
        + '<td class="num">' + numero(linha.saidas_conclusivas) + '</td>'
        + '<td class="num">' + numero(linha.saidas_nao_conclusivas) + '</td>'
        + '</tr>';
    }).join('');
  }

  function renderizaMeta(rel) {
    var alvo = el('saidas-meta');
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
    var base = 'Base: <code>deliberacoes-comissoes.xml</code>, '
      + '<code>reunioes-comissoes.xml</code>, <code>proposituras.xml</code>, '
      + '<code>palavras-chave.xml</code>, <code>palavras-chave-processo.xml</code>';
    if (fonte.url) {
      base += ' — <a href="' + escapeHtml(fonte.url) + '" target="_blank" rel="noopener">'
        + escapeHtml(fonte.nome || 'Dados Abertos da ALESP') + '</a>';
    }
    if (gerado) base += '. Relatório gerado em ' + escapeHtml(gerado.data) + '.';
    partes.push('<p class="entradas-meta-fonte">' + base + '</p>');

    var inconsistencias = (estado.indice && estado.indice.inconsistencias) || {};
    if (inconsistencias.registros_sem_reuniao_total) {
      partes.push('<p class="entradas-meta-fonte"><strong>Inconsistências registradas:</strong> '
        + numero(inconsistencias.registros_sem_reuniao_total)
        + ' registro(s) com <code>idReuniao</code> sem correspondente em <code>reunioes-comissoes.xml</code>; não contados.</p>');
    }
    alvo.innerHTML = partes.join('');
    alvo.hidden = false;
  }

  function arquivo(nome) {
    return nome ? PASTA_DADOS + encodeURIComponent(nome) : '';
  }

  function acao(id, nomeArquivo, tituloHabilitado, tituloDesabilitado) {
    var botao = el(id);
    if (!botao) return;
    if (nomeArquivo) {
      botao.href = arquivo(nomeArquivo);
      botao.setAttribute('aria-disabled', 'false');
      botao.title = tituloHabilitado;
      if (id === 'saidas-baixar-csv' || id === 'saidas-baixar-resumo') {
        botao.setAttribute('download', '');
      }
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
      'saidas-abrir-relatorio',
      arquivos.relatorio_html,
      'Abre o relatório com o detalhe de cada saída e registros descartados',
      'Detalhamento não publicado. Gere com a opção --relatorio.'
    );
    acao(
      'saidas-baixar-csv',
      arquivos.csv_saidas,
      'Baixa o CSV completo de saídas',
      'CSV completo não publicado.'
    );
    acao(
      'saidas-baixar-resumo',
      arquivos.csv_resumo,
      'Baixa o CSV-resumo consolidado',
      'CSV-resumo não publicado.'
    );
  }

  function renderiza() {
    var rel = relatorioAtual();
    var quadro = el('saidas-quadro');
    if (!rel) {
      if (quadro) quadro.hidden = true;
      ['saidas-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraVazio('<p>Não há relatório consolidado para esta comissão e ano.</p>'
        + '<p>Gere os dados com <code>python scripts/conferir_saidas_comissao.py'
        + ' --comissao SIGLA --ano ANO --relatorio</code>.</p>');
      status('');
      return;
    }
    mostraVazio('');
    var agregado = !rel.sigla;
    var titulo = el('saidas-titulo-tabela');
    if (titulo) titulo.textContent = 'Tabela consolidada — ' + (agregado ? 'Todas as comissões' : rel.sigla) + ' · ' + rel.ano;
    var sub = el('saidas-subtitulo');
    if (sub) sub.textContent = agregado
      ? 'Soma das comissões permanentes com relatório publicado para o ano'
      : (rel.nome || '');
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
    if (!rotaAtivaDoRelatorio('saidas')) return;
    var sigla = el('saidas-comissao').value;
    var ano = el('saidas-ano').value;
    if (!ano) return;
    try {
      history.replaceState(null, '', '#relatorios/saidas'
        + (sigla ? '/' + sigla : '') + '/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var sel = el('saidas-comissao');
    var sigla = rota.sigla || '';
    var existe = !sigla || listaComissoes().some(function (c) { return c.sigla === sigla; });
    if (!existe) return false;
    sel.value = sigla;
    preencheAnos();
    if (rota.ano && anosDa(sigla).indexOf(rota.ano) >= 0) {
      el('saidas-ano').value = String(rota.ano);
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
          + '<p>Rode o script Python com <code>--relatorio</code> para gerar o primeiro.</p>');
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
      var quadro = el('saidas-quadro');
      if (quadro) quadro.hidden = true;
      var meta = el('saidas-meta');
      if (meta) meta.hidden = true;
      mostraVazio('<p>O arquivo <code>dados_abertos/saidas_comissoes.json</code> não'
        + ' foi encontrado ou está inválido.</p>'
        + '<p>Confirme que a página está sendo aberta pelo servidor'
        + ' (<code>node server.js</code>) e gere o índice com:</p>'
        + '<pre>python scripts/conferir_saidas_comissao.py --comissao CCJR --ano 2026 --relatorio</pre>'
        + '<p class="entradas-meta-fonte">Detalhe técnico: ' + escapeHtml(erro && erro.message ? erro.message : erro) + '</p>');
    } finally {
      estado.carregando = false;
    }
  }

  function parseRota(ancora) {
    var partes = String(ancora || '').split('/').filter(Boolean);
    if (!partes.length) return null;
    // #relatorios/saidas/ANO = total; #relatorios/saidas/SIGLA/ANO = comissão.
    if (/^\d{4}$/.test(partes[0])) {
      return { sigla: '', ano: parseInt(partes[0], 10) };
    }
    return {
      sigla: partes[0].toUpperCase(),
      ano: partes[1] ? parseInt(partes[1], 10) : null
    };
  }

  // Chamada pelo app.js ao aplicar o hash (#relatorios/saidas/CCJR/2026; legado #saidas/...).
  window.selecionaSaidasDaRota = function (ancora) {
    var rota = parseRota(ancora);
    if (!rota) return;
    estado.rota = rota;
    if (estado.indice) aplicaRota();
  };

  window.inicializaSaidas = function () {
    var selComissao = el('saidas-comissao');
    if (!selComissao) return;
    selComissao.addEventListener('change', function () {
      preencheAnos();
      renderiza();
      sincronizaHash();
    });
    var selAno = el('saidas-ano');
    if (selAno) selAno.addEventListener('change', function () {
      renderiza();
      sincronizaHash();
    });
    var atualizar = el('saidas-atualizar');
    if (atualizar) atualizar.addEventListener('click', function () { carregaIndice(true); });
    carregaIndice(false);
  };
})();
