// ================================================================
// Aba Saídas Sem Parecer.
// Lê dados_abertos/saidas_sem_parecer_comissoes.json, gerado por
// scripts/extrair_saidas_sem_parecer.py, e consolida Quadros 5a/5b/6.
// ================================================================

(function () {
  'use strict';

  var CAMINHO_INDICE = 'dados_abertos/saidas_sem_parecer_comissoes.json';
  var PASTA_DADOS = 'dados_abertos/';

  function permitida(sigla) {
    var lista = (typeof window !== 'undefined' && window.COMISSOES_PERMANENTES) || null;
    return !lista || lista.indexOf(String(sigla || '').toUpperCase()) >= 0;
  }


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
    var porQuadro = {};
    var dadosObtidos = '';
    var gerado = '';
    lista.forEach(function (rel) {
      Object.keys(rel.totais || {}).forEach(function (chave) {
        if (typeof rel.totais[chave] === 'number') {
          totais[chave] = (totais[chave] || 0) + rel.totais[chave];
        }
      });
      var quadros = rel.tabela_por_quadro || {};
      Object.keys(quadros).forEach(function (quadro) {
        if (!porQuadro[quadro]) porQuadro[quadro] = {};
        (quadros[quadro] || []).forEach(function (linha) {
          var chave = String(linha.propositura || linha.tipo || '');
          var alvo = porQuadro[quadro][chave] || (porQuadro[quadro][chave] = {
            propositura: linha.propositura,
            tipo: linha.tipo,
            subtipo_pl: linha.subtipo_pl || '',
            sub: !!linha.sub,
            nc: 0,
            c: 0,
            total: 0
          });
          alvo.nc += Number(linha.nc) || 0;
          alvo.c += Number(linha.c) || 0;
          alvo.total += Number(linha.total) || 0;
        });
      });
      if ((rel.dados_obtidos_em || '') > dadosObtidos) dadosObtidos = rel.dados_obtidos_em;
      if ((rel.gerado_em || '') > gerado) gerado = rel.gerado_em;
    });
    var tabelaPorQuadro = {};
    var tabela = [];
    Object.keys(porQuadro).forEach(function (quadro) {
      tabelaPorQuadro[quadro] = Object.keys(porQuadro[quadro]).map(function (chave) {
        return porQuadro[quadro][chave];
      });
      tabelaPorQuadro[quadro].forEach(function (linha) {
        tabela.push(Object.assign({ quadro: quadro }, linha));
      });
    });
    return {
      sigla: '',
      nome: 'Todas as comissões',
      ano: Number(el('saidas-sem-parecer-ano').value),
      gerado_em: gerado,
      dados_obtidos_em: dadosObtidos,
      totais: totais,
      tabela_por_quadro: tabelaPorQuadro,
      tabela: tabela,
      arquivos: {}
    };
  }

  function relatorioAtual() {
    var sigla = el('saidas-sem-parecer-comissao').value;
    var ano = Number(el('saidas-sem-parecer-ano').value);
    if (!sigla) return agregaRelatorios(relatoriosDoAno(ano));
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
    sel.innerHTML = '<option value="">Todas as comissões</option>'
      + comissoes.map(function (c) {
        var rotulo = c.nome ? c.sigla + ' — ' + c.nome : c.sigla;
        return '<option value="' + escapeHtml(c.sigla) + '">' + escapeHtml(rotulo) + '</option>';
      }).join('');
    if (!atual || comissoes.some(function (c) { return c.sigla === atual; })) sel.value = atual;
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
      ['saidas-sem-parecer-meta'].forEach(function (id) {
        var no = el(id); if (no) no.hidden = true;
      });
      mostraVazio('<p>Não há relatório consolidado para esta comissão e ano.</p>'
        + '<p>Gere os dados com <code>python scripts/extrair_saidas_sem_parecer.py'
        + ' --comissao SIGLA --ano ANO</code>.</p>');
      status('');
      return;
    }
    mostraVazio('');
    var agregado = !rel.sigla;
    var titulo = el('saidas-sem-parecer-titulo-tabela');
    if (titulo) titulo.textContent = 'Saídas sem parecer — '
      + (agregado ? 'Todas as comissões' : rel.sigla) + ' · ' + rel.ano;
    var sub = el('saidas-sem-parecer-subtitulo');
    if (sub) sub.textContent = agregado
      ? 'Soma das comissões permanentes com relatório publicado para o ano'
      : (rel.nome || '');
    renderizaMeta(rel);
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
    if (!ano) return;
    try {
      history.replaceState(null, '', '#relatorios/saidas-sem-parecer'
        + (sigla ? '/' + sigla : '') + '/' + ano);
    } catch (erro) { /* ambiente sem history: ignora */ }
  }

  function aplicaRota() {
    var rota = estado.rota;
    if (!rota) return false;
    estado.rota = null;
    var sel = el('saidas-sem-parecer-comissao');
    var sigla = rota.sigla || '';
    var existe = !sigla || listaComissoes().some(function (c) { return c.sigla === sigla; });
    if (!existe) return false;
    sel.value = sigla;
    preencheAnos();
    if (rota.ano && anosDa(sigla).indexOf(rota.ano) >= 0) {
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
    // #relatorios/saidas-sem-parecer/ANO = total; .../SIGLA/ANO = comissão.
    if (/^\d{4}$/.test(partes[0])) {
      return { sigla: '', ano: parseInt(partes[0], 10) };
    }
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
