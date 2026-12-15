// ================================================================
// INTRANET DAC — comportamento
// Organizado em funções pequenas, uma por responsabilidade.
// Para criar uma aba nova: seção no index.html + botão em nav.abas
// + uma função renderizaX() aqui + chamada em inicializa().
// ================================================================

/* ---------- Lógica pura (sem DOM; testável com node --test) ---------- */

// Ignora maiúsculas/minúsculas, acentos e espaços das pontas.
function normalizaTexto(txt) {
  return String(txt)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

// "Processo legislativo" -> "processo-legislativo"; "Gestão da DAC" -> "gestao-dac".
function slugCategoria(categoria) {
  return normalizaTexto(categoria).replace(/\s+/g, '-');
}

// Filtra manuais pela categoria ('todos' devolve todos).
function filtrarManuais(lista, filtro) {
  if (!filtro || filtro === 'todos') return lista;
  return lista.filter(m => slugCategoria(m.categoria) === filtro);
}

// Verifica se o termo aparece em algum dos campos (string ou lista de strings).
function filtrarPorTexto(itens, campos, termo) {
  const t = normalizaTexto(termo);
  if (!t) return itens;
  return itens.filter(item => campos.some(campo => {
    const valor = item[campo];
    const texto = Array.isArray(valor) ? valor.join(' ') : String(valor == null ? '' : valor);
    return normalizaTexto(texto).includes(t);
  }));
}

// Monta o texto do despacho: tipo, proposição, comissão, observação e assinatura.
function montaDespachoTexto({ tipo, proposicao, comissao, obs }, hoje) {
  const campo = v => (v && String(v).trim()) ? String(v).trim() : '____';
  const data = (hoje || new Date()).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const linhas = [
    `Despacho — ${tipo || '____'}`,
    '',
    `Proposição: ${campo(proposicao)}`,
    `Comissão: ${campo(comissao)}`
  ];
  if (obs && String(obs).trim()) linhas.push(`Observação: ${String(obs).trim()}`);
  linhas.push('', `São Paulo, ${data}.`, 'Secretaria da Comissão.');
  return linhas.join('\n');
}

// Busca em manuais, links, telefones e nos dois guias; devolve os grupos com contagem.
function buscarTudo(termo, dados) {
  const manuais = filtrarPorTexto(dados.MANUAIS, ['titulo', 'categoria', 'passos'], termo);
  const links = filtrarPorTexto(dados.LINKS, ['titulo', 'descricao'], termo);
  const telefones = filtrarPorTexto(dados.TELEFONES, ['setor', 'responsavel', 'finalidade', 'ramal'], termo);
  const resultado = {
    manuais: { titulo: 'Manuais', itens: manuais },
    links: { titulo: 'Links úteis', itens: links },
    telefones: { titulo: 'Telefones', itens: telefones }
  };
  if (Array.isArray(dados.CHECKLIST_BUSCA)) {
    resultado.checklist = {
      titulo: 'Checklist de pareceres',
      itens: filtrarPorTexto(dados.CHECKLIST_BUSCA, ['titulo', 'grupo', 'texto'], termo)
    };
  }
  if (Array.isArray(dados.MANUAL_BUSCA)) {
    resultado.manual = {
      titulo: 'Manual do secretário',
      itens: filtrarPorTexto(dados.MANUAL_BUSCA, ['titulo', 'grupo', 'texto'], termo)
    };
  }
  return resultado;
}

/* ---------- Daqui para baixo: DOM e navegação ---------- */

const ABAS_VALIDAS = ['inicio', 'checklist', 'manuais', 'despachos', 'links', 'telefones', 'congresso', 'relatorios'];

// Histórico da conversa do Assistente Regimental (sessão atual)
const historicoChat = [];

// Links de PDF/Sem Papel capturados na Conferência
let confLinksPdf = [];
let confPdfsCarregados = [];

// Pauta de Congresso de Comissões
const PAUTA_ITENS = [];
let pautaSeq = 0;

// Critérios de conferência de pareceres (editável)
const CRITERIOS_CHECKLIST_PARECER = [
  'Epígrafe e Identificação da Proposição',
  'Autoria e Fidelidade da Ementa',
  'Comissão e Relatoria',
  'Fundamentação Regimental (Art. 31)',
  'Manifestação sobre o Mérito',
  'Documentação e Mérito (CCJR/CFOP)',
  'Emendas, Substitutivos e Apensados',
  'Remissão de Emendas ao Artigo Correto',
  'Coerência entre Relatório, Voto e Conclusão',
  'Deliberação Conclusiva',
  'Projetos Anexados',
  'Assinatura do Relator',
  'Completude Formal e Erros Materiais'
];

// Ícones copiados do portal da Alesp (reunião-view): comunicado e pauta.
const ICONE_COMUNICADO = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
const ICONE_PAUTA = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>';
let abaAtual = 'inicio';

// Relatórios: uma aba externa, relatórios internos escolhidos por chips.
const RELATORIO_PADRAO = 'entradas';
const RELATORIOS_VALIDOS = ['entradas', 'saidas', 'saidas-sem-parecer', 'reunioes-conjuntas', 'remanescentes', 'para-julgamento'];

// Única lista de comissões exibida nos seletores dos relatórios. Os índices de
// dados podem conter órgãos históricos (CCJ, MESA, CERLOM...); a intranet
// mostra apenas as comissões permanentes.
const COMISSOES_PERMANENTES = [
  'CAD', 'CAE', 'CAMM', 'CAPRT', 'CCJR', 'CCTI', 'CDD', 'CDDC', 'CDDM', 'CDDPD',
  'CEC', 'CFC', 'CFOP', 'CHDRU', 'CI', 'CMADS', 'CRI', 'CS', 'CSPAP', 'CT', 'CTC'
];
if (typeof window !== 'undefined') window.COMISSOES_PERMANENTES = COMISSOES_PERMANENTES;

let relatorioAtivo = RELATORIO_PADRAO;

// Escapa HTML para inserir dados (editados por humanos) com segurança.
function escapeHtml(txt) {
  return String(txt).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function el(id) { return document.getElementById(id); }
function seccionar(nome) { return el('aba-' + nome); }

// Mostra a aba escolhida e esconde as demais (sem mexer no hash).
function trocaAba(nome) {
  if (!ABAS_VALIDAS.includes(nome)) nome = 'inicio';
  abaAtual = nome;
  for (const aba of ABAS_VALIDAS) seccionar(aba).hidden = aba !== nome;
  el('resultados-busca').hidden = true;
  document.querySelectorAll('.abas button[data-aba]').forEach(b => {
    if (b.dataset.aba === nome) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

// Mostra só um relatório interno e sincroniza chips + painéis.
function mostraRelatorio(relatorio) {
  if (!RELATORIOS_VALIDOS.includes(relatorio)) relatorio = RELATORIO_PADRAO;
  relatorioAtivo = relatorio;

  for (const nome of RELATORIOS_VALIDOS) {
    const secao = seccionar(nome);
    if (secao) secao.hidden = nome !== relatorio;
  }

  document.querySelectorAll('.relatorios-chips [data-relatorio]').forEach(chip => {
    const ativo = chip.dataset.relatorio === relatorio;
    chip.classList.toggle('ativo', ativo);
    chip.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
}

// Seleciona um relatório interno pela chip, preservando rotas profundas opcionais.
function selecionaRelatorio(relatorio, ancora) {
  if (!RELATORIOS_VALIDOS.includes(relatorio)) relatorio = RELATORIO_PADRAO;
  const partes = ['relatorios', relatorio];
  if (ancora) partes.push(...String(ancora).split('/').filter(Boolean));
  const novoHash = '#' + partes.join('/');

  mostraRelatorio(relatorio);
  if (location.hash === novoHash) aplicarRota();
  else location.hash = novoHash;
}

// Lê o hash da URL e aplica a aba, inclusive âncoras (#checklist/item-1).
function aplicarRota() {
  const bruto = decodeURIComponent((location.hash || '#inicio').slice(1));
  const partes = bruto.split('/');
  const nomeOriginal = partes[0] || 'inicio';
  let nome = nomeOriginal;
  const ancora = partes.slice(1).join('/');
  let relatorio = RELATORIO_PADRAO;
  let ancoraRelatorio = '';

  // Rotas antigas Entradas/Saídas/Saídas Sem Parecer continuam funcionando.
  if (RELATORIOS_VALIDOS.includes(nomeOriginal)) {
    nome = 'relatorios';
    relatorio = nomeOriginal;
    ancoraRelatorio = ancora;
  } else if (nomeOriginal === 'relatorios') {
    nome = 'relatorios';
    if (RELATORIOS_VALIDOS.includes(partes[1])) {
      relatorio = partes[1];
      ancoraRelatorio = partes.slice(2).join('/');
    }
  }

  const campoBusca = el('busca');
  if (campoBusca) campoBusca.value = '';
  trocaAba(nome);
  if (ancora && typeof irParaAncoraGuia === 'function') irParaAncoraGuia(nome, ancora);
  if (nome === 'despachos' && typeof renderizaDespachos === 'function') renderizaDespachos();

  if (nome === 'relatorios') {
    if (relatorio === 'entradas' && typeof selecionaEntradasDaRota === 'function') {
      selecionaEntradasDaRota(ancoraRelatorio);
    }
    if (relatorio === 'saidas' && typeof selecionaSaidasDaRota === 'function') {
      selecionaSaidasDaRota(ancoraRelatorio);
    }
    if (relatorio === 'saidas-sem-parecer' && typeof selecionaSaidasSemParecerDaRota === 'function') {
      selecionaSaidasSemParecerDaRota(ancoraRelatorio);
    }
    if (relatorio === 'reunioes-conjuntas' && typeof selecionaReunioesConjuntasDaRota === 'function') {
      selecionaReunioesConjuntasDaRota(ancoraRelatorio);
    }
    if (relatorio === 'remanescentes' && typeof selecionaRemanescentesDaRota === 'function') {
      selecionaRemanescentesDaRota(ancoraRelatorio);
    }
    if (relatorio === 'para-julgamento' && typeof selecionaParaJulgamentoDaRota === 'function') {
      selecionaParaJulgamentoDaRota(ancoraRelatorio);
    }
    mostraRelatorio(relatorio);
  }
}

function renderizaContadores() {
  const totalChecklist = (typeof CHECKLIST_PARECERES !== 'undefined')
    ? CHECKLIST_PARECERES.grupos.reduce((n, g) => n + g.itens.length, 0) : 0;
  const totalManual = (typeof MANUAL_SECRETARIO !== 'undefined')
    ? MANUAL_SECRETARIO.partes.reduce((n, p) => n + p.procedimentos.length, 0) : 0;
  const mapa = {
    checklist: totalChecklist,
    'passo-a-passo': totalManual,
    manuais: MANUAIS.length,
    links: LINKS.length,
    telefones: TELEFONES.length
  };
  document.querySelectorAll('[data-contagem]').forEach(span => {
    span.textContent = mapa[span.dataset.contagem] ?? 0;
  });
}

function renderizaMaisConsultados() {
  const alvo = el('mais-consultados');
  if (!alvo) return;
  alvo.innerHTML = MANUAIS.slice(0, 3).map(m =>
    `<li>${escapeHtml(m.titulo)}<span class="meta">${escapeHtml(m.categoria)} · atualizado: ${escapeHtml(m.atualizado)}</span></li>`
  ).join('');
}

function renderizaAvisos() {
  const alvo = el('avisos-lista');
  if (!alvo) return;
  alvo.innerHTML = AVISOS.map(a =>
    `<div class="aviso-cartao"><span class="etiqueta">Exemplo</span><strong>${escapeHtml(a.titulo)}</strong><p>${escapeHtml(a.texto)}</p></div>`
  ).join('');
}

/* ---------- Reuniões convocadas — agenda vinda da API do Legis ---------- */

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
  'quinta-feira', 'sexta-feira', 'sábado'];

function doisDigitos(n) { return String(n).padStart(2, '0'); }

// Converte "2026-11-24T15:00" (ou um Date) em Date; null se não der para ler.
function paraData(iso) {
  const d = iso instanceof Date ? iso : new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

function dataCurta(iso) {
  const d = paraData(iso);
  return d ? `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}` : '';
}

function diaSemana(iso) {
  const d = paraData(iso);
  return d ? DIAS_SEMANA[d.getDay()] : '';
}

function horaCurta(iso) {
  const d = paraData(iso);
  return d ? `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}` : '';
}

// Normaliza uma reunião vinda da API do Legis ou de REUNIOES_RESERVA (manual)
// para o formato do card: dia, data (dd/mm/aaaa), horário, comissão, local e portal.
function normalizaReuniao(r) {
  const portalBase = (typeof CONFIG_REUNIOES !== 'undefined' && CONFIG_REUNIOES.portalUrl)
    ? CONFIG_REUNIOES.portalUrl
    : 'https://www.al.sp.gov.br/comissao/reuniao/';

  if (r.dtReuniao) {
    const colegiado = (Array.isArray(r.colegiadosRelacionados) && r.colegiadosRelacionados[0]) || {};
    const docs = Array.isArray(r.documentosReuniao) ? r.documentosReuniao : [];
    const docPauta = docs.find(d => d.idTipoDocumento === 20011);
    const docComunicado = docs.find(d => d.idTipoDocumento === 20012);
    return {
      id: r.idReuniao,
      dia: diaSemana(r.dtReuniao),
      data: dataCurta(r.dtReuniao),
      horario: horaCurta(r.dtReuniao),
      comissao: colegiado.sigla || '',
      nomeComissao: colegiado.nome || '',
      titulo: r.tituloReuniao || '',
      local: (r.local && r.local.txNome) || 'Local não informado',
      portal: portalBase + r.idReuniao,
      pautaUrl: docPauta ? (docPauta.linkArquivo || docPauta.linkArquivoPDF) : '',
      comunicadoUrl: docComunicado ? (docComunicado.linkArquivo || docComunicado.linkArquivoPDF) : ''
    };
  }

  // Formato manual: "Terça-feira, 24/11/2026" vira dia + data separados.
  let dia = r.dia || '';
  let data = r.data || '';
  if (!dia && data.includes(',')) {
    dia = data.split(',')[0].trim();
    data = data.split(',').slice(1).join(',').trim();
  }
  return {
    id: r.id || null,
    dia,
    data,
    horario: r.horario || '',
    comissao: r.comissao || '',
    nomeComissao: r.nomeComissao || r.titulo || '',
    titulo: r.titulo || '',
    local: r.local || 'Local não informado',
    portal: r.portal || '',
     pautaUrl: r.pautaUrl || '',
     comunicadoUrl: r.comunicadoUrl || ''
  };
}

function dataMidnightReuniao(r) {
  if (!r.data) return Number.POSITIVE_INFINITY;
  const parts = String(r.data).split('/');
  if (parts.length < 3) return Number.POSITIVE_INFINITY;
  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);
  if (!d || !m || !y) return Number.POSITIVE_INFINITY;
  return new Date(y, m - 1, d).getTime();
}

function horarioMinutosReuniao(r) {
  if (!r.horario) return 0;
  const t = String(r.horario).split(':');
  return (parseInt(t[0], 10) || 0) * 60 + (parseInt(t[1], 10) || 0);
}

function sortReunioesConvocadas(lista) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const hojeMs = hoje.getTime();
  return (lista || []).slice().sort((a, b) => {
    const da = dataMidnightReuniao(a);
    const db = dataMidnightReuniao(b);
    const distA = Math.abs(da - hojeMs);
    const distB = Math.abs(db - hojeMs);
    if (distA !== distB) return distA - distB;
    return horarioMinutosReuniao(a) - horarioMinutosReuniao(b);
  });
}

// Desenha o bloco: 'carregando', 'erro', lista vazia (sem reuniões) ou os cards.
function renderizaReunioesConvocadas(lista, estado) {
  const alvo = el('reunioes-convocadas');
  if (!alvo) return;

  if (estado === 'carregando') {
    alvo.innerHTML = '<p class="sem-reunioes">Consultando a agenda de reuniões no Legis…</p>';
    return;
  }
  if (estado === 'erro') {
    alvo.innerHTML = '<p class="sem-reunioes">Não foi possível consultar a agenda do Legis agora. Recarregue a página para tentar novamente.</p>';
    return;
  }
  if (!lista.length) {
    alvo.innerHTML = '<p class="sem-reunioes">Não há reuniões convocadas no momento. Assim que novas reuniões forem publicadas, elas aparecem aqui.</p>';
    return;
  }

  alvo.innerHTML = sortReunioesConvocadas(lista).map(r => {
    const partes = [];
    if (r.dia || r.data) partes.push(`${r.dia ? r.dia + ', ' : ''}${r.data}`.trim());
    if (r.horario) partes.push(`às ${r.horario}`);
    const quando = partes.join(' ');
    const comissao = [r.comissao, r.nomeComissao]
      .filter((v, i, a) => v && a.indexOf(v) === i).join(' — ');

    const corpo = `
      <span class="reuniao-info">
        <span class="reuniao-quando">${escapeHtml(quando)}</span>
        <span class="reuniao-comissao">${escapeHtml(comissao)}</span>
        <span class="reuniao-local">${escapeHtml(r.local)}</span>
      </span>`;

    const linkComunicado = r.comunicadoUrl
      ? `<a class="reuniao-icone" title="Comunicado/convocação" href="${escapeHtml(r.comunicadoUrl)}" target="_blank" rel="noopener">${ICONE_COMUNICADO}</a>`
      : `<span class="reuniao-icone" title="Comunicado/convocação">${ICONE_COMUNICADO}</span>`;
    const linkPauta = r.pautaUrl
      ? `<a class="reuniao-icone" title="Pauta da reunião" href="${escapeHtml(r.pautaUrl)}" target="_blank" rel="noopener">${ICONE_PAUTA}</a>`
      : `<span class="reuniao-icone" title="Pauta da reunião">${ICONE_PAUTA}</span>`;
    const icones = `<span class="reuniao-icones">${linkComunicado}${linkPauta}</span>`;
    const principal = r.portal
      ? `<a class="reuniao-principal" href="${escapeHtml(r.portal)}" target="_blank" rel="noopener">${corpo}</a>`
      : `<div class="reuniao-principal">${corpo}</div>`;
    return `<div class="reuniao-cartao${r.portal ? '' : ' sem-portal'}">${principal}${icones}</div>`;
  }).join('');
}

// Consulta a API do Legis (reuniões "Convocadas" nos próximos dias) e
// atualiza o bloco do topo da aba Início. Falhou? Usa REUNIOES_RESERVA.
async function atualizaReunioesConvocadas() {
  if (typeof CONFIG_REUNIOES === 'undefined') return;
  renderizaReunioesConvocadas([], 'carregando');

  try {
    const hoje = new Date();
    const fim = new Date(hoje.getTime() + (CONFIG_REUNIOES.diasAFrente || 45) * 86400000);
    const iso = d => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
    const url = `${CONFIG_REUNIOES.apiUrl}?idsStatus=${CONFIG_REUNIOES.statusConvocada}`
      + `&dataInicio=${iso(hoje)}&dataFim=${iso(fim)}`
      + `&size=${CONFIG_REUNIOES.maxItens}&sort=dtReuniao,asc`;

    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);

    const dados = await resp.json();
    const itens = Array.isArray(dados) ? dados : (dados.content || []);
    renderizaReunioesConvocadas(itens.map(normalizaReuniao));
  } catch (erro) {
    const reserva = (typeof REUNIOES_RESERVA !== 'undefined' && Array.isArray(REUNIOES_RESERVA))
      ? REUNIOES_RESERVA : [];
    if (reserva.length) renderizaReunioesConvocadas(reserva.map(normalizaReuniao));
    else renderizaReunioesConvocadas([], 'erro');
  }
}

function renderizaManuais(filtro) {
  const itens = filtrarManuais(MANUAIS, filtro);
  el('lista-manuais').innerHTML = itens.length
    ? itens.map(m => `
      <details class="manual">
        <summary>${escapeHtml(m.titulo)}</summary>
        <p class="manual-meta">${escapeHtml(m.categoria)} · Atualizado: ${escapeHtml(m.atualizado)}</p>
        <ol>${m.passos.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ol>
      </details>`).join('')
    : '<p class="sem-resultados">Nenhum manual nesta categoria ainda.</p>';
}

function renderizaLinks() {
  el('grade-links').innerHTML = LINKS.map(l => {
    // O card inteiro é o link: o endereço não é escrito; acessar o card
    // abre o link (acessibilidade + não estoura o layout com URLs longas).
    const temEndereco = l.url && l.url !== 'endereço a definir';
    const tag = temEndereco ? 'a' : 'div';
    const atribs = temEndereco
      ? ` href="${escapeHtml(l.url)}" target="_blank" rel="noopener"`
      : '';
    const observa = l.url === 'endereço a definir' ? '<code>endereço a definir</code>' : '';
    const classeExtra = temEndereco ? ' link-cartao-com-link' : '';
    return `<${tag} class="cartao link-cartao${classeExtra}"${atribs}>` +
      `<h3>${escapeHtml(l.titulo)}</h3><p>${escapeHtml(l.descricao)}</p>${observa}` +
      `</${tag}>`;
  }).join('');
}

function renderizaTelefones() {
  el('tabela-telefones').querySelector('tbody').innerHTML = TELEFONES.map(t => `
    <tr>
      <td>${escapeHtml(t.setor)}</td>
      <td>${escapeHtml(t.responsavel || '')}</td>
      <td>${escapeHtml(t.finalidade)}</td>
      <td class="ramal">${escapeHtml(t.ramal)}</td>
    </tr>`).join('');
}

/* ---------- Despachator da DAC (aba Ferramentas) ---------- */
function atualizaDespachator() {
  const tipo = document.getElementById('despacho-tipo');
  const comissao = document.getElementById('despacho-comissao');
  const proposicao = document.getElementById('despacho-proposicao');
  const obs = document.getElementById('despacho-obs');
  const saida = document.getElementById('texto-despacho');
  if (!saida) return;
  const texto = montaDespachoTexto({
    tipo: tipo ? tipo.value : '',
    comissao: comissao ? comissao.value : '',
    proposicao: proposicao ? proposicao.value : '',
    obs: obs ? obs.value : ''
  });
  saida.textContent = texto;
}

/* ---------- Assistente Regimental da DAC (chatbot) ---------- */
const CHAVE_GEMINI = 'dac_gemini_api_key';

function normalizaBuscaDAC(txt) {
  return String(txt == null ? '' : txt)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

// Reúne todas as bases de conhecimento disponíveis (arquivos opcionais podem não existir).
// Futuros arquivos: base_constituicao.js, base_manual.js, base_questoes_ordem.js (importar no index.html).
function obterBaseUnificadaDAC() {
  const itens = [];
  if (typeof BASE_CONHECIMENTO_DAC !== 'undefined' && Array.isArray(BASE_CONHECIMENTO_DAC)) {
    itens.push(...BASE_CONHECIMENTO_DAC);
  }
  // base opcional: Constituição Estadual (base_constituicao.js)
  if (typeof BASE_CONSTITUICAO_DAC !== 'undefined' && Array.isArray(BASE_CONSTITUICAO_DAC)) {
    itens.push(...BASE_CONSTITUICAO_DAC);
  }
  // base opcional: Manual do Secretário (base_manual.js)
  if (typeof BASE_MANUAL_DAC !== 'undefined' && Array.isArray(BASE_MANUAL_DAC)) {
    itens.push(...BASE_MANUAL_DAC);
  }
  // base opcional: Questões de Ordem (base_questoes_ordem.js)
  if (typeof BASE_QO_DAC !== 'undefined' && Array.isArray(BASE_QO_DAC)) {
    itens.push(...BASE_QO_DAC);
  }
  // inclui os manuais do dados.js como fonte adicional
  if (typeof MANUAIS !== 'undefined' && Array.isArray(MANUAIS)) {
    itens.push(...MANUAIS.map(m => ({
      id: 'manual-' + m.titulo,
      fonte: 'Manual do Secretário',
      referencia: m.titulo,
      texto: [m.titulo, m.categoria, (m.passos || []).join(' ')].join(' ')
    })));
  }
  return itens;
}

const STOPWORDS_DAC = new Set(['qual','quais','quantos','quantas','como','onde','quando','sobre','para','pelo','pela','pelos','pelas','dos','das','nos','nas','artigo','regimento','comissao','comissoes','alesp','assembleia','legislativa','deputado','deputados','deputada','deputadas','deputados','deputado','deputada','uma','umas','uns','que','qual','quem','onde','quando','porque','por','com','sem','mais','menos','entre','sobre','este','esta','esse','essa','isso','isto','aquele','aquela','ser','estar','ter','haver','fazer','deve','dever','pode','podem','sao','sao','nao','sim','muito','muita','muitos','muitas','todo','toda','todos','todas','cada','qualquer','algum','alguma','alguns','algumas','nenhum','nenhuma','outro','outra','outros','outras','mesmo','mesma','mesmos','mesmas','ja','ainda','tambem','tambem','apenas','so','só','pois','porque','embora','enquanto','quando','onde','como','qual','quais']);

function recortarTrechoRelevante(texto, palavrasChave, limiteChars) {
  if (typeof limiteChars !== 'number') limiteChars = 3500;
  const t = String(texto == null ? '' : texto);
  if (t.length <= limiteChars) return t;
  // cabeçalho inicial: até 220 chars (Artigo X° - ...)
  const cabecalhoLen = 220;
  const cabecalho = t.slice(0, cabecalhoLen);
  const corpo = t.slice(cabecalhoLen);
  const palavrasNorm = (palavrasChave || []).map(w => String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  // encontra a palavra-chave mais específica (menor df na base)
  const itens = (typeof obterBaseUnificadaDAC === 'function') ? obterBaseUnificadaDAC() : [];
  const N = itens.length || 1;
  let maisEspecifica = null;
  let menorDf = Infinity;
  for (const w of palavrasNorm) {
    let df = 0;
    for (const it of itens) {
      if (normalizaBuscaDAC((it.texto || '') + ' ' + (it.referencia || '')).includes(w)) df++;
    }
    if (df > 0 && df < menorDf) { menorDf = df; maisEspecifica = w; }
  }
  const alvo = maisEspecifica || palavrasNorm[0];
  const corpoNorm = corpo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let idx = -1;
  if (alvo) {
    idx = corpoNorm.indexOf(alvo);
    // prefixo de 5 letras
    if (idx === -1 && alvo.length >= 5) {
      const pref = alvo.slice(0, 5);
      const palavrasCorpo = corpoNorm.split(/\s+/);
      let pos = 0;
      for (const pc of palavrasCorpo) {
        if (pc.startsWith(pref)) { idx = corpoNorm.indexOf(pc); break; }
        pos += pc.length + 1;
      }
    }
  }
  if (idx === -1) {
    return cabecalho + corpo.slice(0, Math.max(0, limiteChars - cabecalhoLen));
  }
  const janela = limiteChars - cabecalhoLen;
  const inicio = Math.max(0, idx - 200);
  const fim = Math.min(corpo.length, inicio + janela);
  return cabecalho + corpo.slice(inicio, fim);
}

// Correspondência por prefixo (radical) de pelo menos 5 letras, tolerando plurais/conjugações.
function termoCorresponde(textoNorm, termoNorm) {
  if (!termoNorm || termoNorm.length < 3) return false;
  if (textoNorm.includes(termoNorm)) return true;
  if (termoNorm.length >= 5) {
    const prefixo = termoNorm.slice(0, 5);
    // procura uma palavra no texto que comece com o mesmo prefixo
    const palavrasTexto = textoNorm.split(/\s+/);
    for (const pt of palavrasTexto) {
      if (pt.startsWith(prefixo)) return true;
    }
  }
  return false;
}

const SINONIMOS_DAC = {
  'deputados': ['membros'],
  'deputado': ['membro'],
  'composicao': ['membros', 'quantos'],
  'quantos': ['membros', 'composicao'],
  'educacao': ['educacao', 'cultura'],
  'vista': ['pedido', 'vista'],
  'quorum': ['quorum', 'maioria', 'membros'],
  'prazo': ['dias', 'prazo'],
  'parecer': ['relator', 'voto'],
  'relator': ['parecer', 'voto']
};

function palavrasChaveDAC(pergunta) {
  const norm = normalizaBuscaDAC(pergunta);
  let palavrasBase = norm.split(/\s+/).filter(w => w.length >= 3 && !STOPWORDS_DAC.has(w));
  // fallback: se nada sobrou, usa os termos originais >3 letras
  if (!palavrasBase.length) {
    palavrasBase = norm.split(/\s+/).filter(w => w.length >= 3);
  }
  const palavrasSet = new Set(palavrasBase);
  if (/deputad/.test(norm)) palavrasSet.add('membros');
  for (const w of palavrasBase) {
    if (SINONIMOS_DAC[w]) for (const s of SINONIMOS_DAC[w]) if (s.length >= 3) palavrasSet.add(s);
  }
  const palavrasFiltradas = [...palavrasSet].filter(w => {
    const wn = normalizaBuscaDAC(w);
    return obterBaseUnificadaDAC().some(it => {
      const txt = normalizaBuscaDAC((it.texto || '') + ' ' + (it.referencia || ''));
      if (txt.includes(wn)) return true;
      if (wn.length >= 5) {
        const pref = wn.slice(0, 5);
        return txt.split(/\s+/).some(p => p.startsWith(pref));
      }
      return false;
    });
  });
  return palavrasFiltradas.length ? palavrasFiltradas : [...palavrasSet];
}

function buscarTrechosRelevantes(pergunta, limite) {
  if (typeof limite !== 'number') limite = 12;
  const itens = obterBaseUnificadaDAC();
  // detecta número de artigo explícito
  const mArt = String(pergunta || '').match(/art(?:igo)?\.?\s*(\d+(?:-[A-Z])?)/i);
  const artNum = mArt ? mArt[1] : null;

  const palavras = palavrasChaveDAC(pergunta);

  // IDF: palavras raras (ex.: "educação") pesam mais que comuns ("membros").
  const N = itens.length || 1;
  const idf = {};
  for (const w of palavras) {
    let df = 0;
    const wn = normalizaBuscaDAC(w);
    for (const it of itens) {
      if (normalizaBuscaDAC((it.texto || '') + ' ' + (it.referencia || '')).includes(wn)) df++;
    }
    idf[w] = (df === 0) ? 1 : (Math.log((N + 1) / (df + 1)) + 1);
  }

  const pontuados = itens.map(item => {
    // referencia: pontua apenas a parte do número do artigo (antes do "—"), evitando falsos positivos do título do capítulo
    const refRaw = item.referencia || '';
    const refNorm = normalizaBuscaDAC(refRaw.split('—')[0] || refRaw);
    const texto = item.texto || '';
    // caput: primeiros 220 chars ou até primeiro §/inciso "I -"
    let caput = texto.slice(0, 220);
    const idxPar = texto.search(/§\s*\d|I\s*-\s/);
    if (idxPar > 0 && idxPar < 220) caput = texto.slice(0, idxPar);
    const resto = texto.slice(caput.length);
    const caputNorm = normalizaBuscaDAC(caput);
    const restoNorm = normalizaBuscaDAC(resto);

    let pontos = 0;
    // bônus por artigo explícito
    if (artNum) {
      const refMatch = (item.referencia || '').match(/Art\.?\s*(\d+(?:-[A-Z])?)/i);
      if (refMatch && refMatch[1] === artNum) pontos += 15;
    }
    for (const w of palavras) {
      const peso = idf[w] || 1;
      // df exato (aparicoes reais) para decidir se é termo raro
      let dfExato = 0;
      const wn = normalizaBuscaDAC(w);
      for (const it of itens) {
        if (normalizaBuscaDAC((it.texto || '') + ' ' + (it.referencia || '')).includes(wn)) dfExato++;
      }
      const raro = dfExato >= 1 && (idf[w] || 1) >= 4;
      const bonusRaro = raro ? 4 : 0;
      const bonusTitulo = raro ? 6 : 0;
      if (termoCorresponde(refNorm, w)) pontos += 5 * peso + bonusTitulo;
      if (termoCorresponde(caputNorm, w)) pontos += 3 * peso + (raro ? 2 : 0);
      if (termoCorresponde(restoNorm, w)) pontos += 1 * peso + bonusRaro;
    }
    // bônus para Questão de Ordem com >= 2 palavras-chave
    if (item.fonte === 'Questão de Ordem') {
      let coincidencias = 0;
      for (const w of palavras) {
        if (normalizaBuscaDAC((item.texto || '') + ' ' + (item.referencia || '')).includes(w)) coincidencias++;
      }
      if (coincidencias >= 2) pontos += 2;
    }
    // bônus para composição de comissão: se a pergunta cita uma comissão específica,
    // prioriza artigos que listam membros/composição dessa comissão (ex.: Art. 30)
    const comissoesChave = ['educacao','financas','saude','infraestrutura','transportes','desportivos','metropolitanos','cultura'];
    const comissaoCitada = comissoesChave.find(c => normalizaBuscaDAC(pergunta).includes(c));
    if (comissaoCitada) {
      const txtNorm = normalizaBuscaDAC((item.texto || '') + ' ' + (item.referencia || ''));
      if (txtNorm.includes(comissaoCitada) && /com \d+ membros/.test(txtNorm)) pontos += 15;
    }
    // bônus temático: artigos do capítulo "Das Comissões" / "Comissões Permanentes" (+4)
    const refNormCompleta = normalizaBuscaDAC(item.referencia || '');
    if (refNormCompleta.includes('das comissoes') || refNormCompleta.includes('comissoes permanentes')) pontos += 4;
    return { item, pontos };
  }).filter(x => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos);
  // dedup por id/referência
  const vistos = new Set();
  const unicos = [];
  for (const x of pontuados) {
    const chave = x.item.id || x.item.referencia;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    unicos.push(x.item);
    if (unicos.length >= limite) break;
  }
  const pontuadosFinal = unicos.length ? unicos : pontuados.slice(0, limite).map(x => x.item);
  // se nada pontuou, devolve os primeiros do limite
  if (!pontuadosFinal.length) {
    return itens.slice(0, limite);
  }
  return pontuadosFinal;
}

function obtemChaveGemini() {
  if (typeof CONFIG_DAC !== 'undefined' && CONFIG_DAC && CONFIG_DAC.GEMINI_API_KEY) {
    const v = String(CONFIG_DAC.GEMINI_API_KEY).trim();
    if (v && v !== 'COLE_SUA_CHAVE_AQUI') return v;
  }
  return '';
}

async function consultarGeminiDAC(pergunta, trechos) {
  const chave = obtemChaveGemini();
  if (!chave) throw new Error('Chave da API não configurada. O administrador deve preencher GEMINI_API_KEY em config.js.');
  const palavrasChave = normalizaBuscaDAC(pergunta).split(/\s+/).filter(w => w.length >= 3);
  const fontes = trechos.map(t => {
    const textoRecortado = recortarTrechoRelevante(t.texto, palavrasChave, 3500);
    return `- [${t.fonte}] ${t.referencia}: ${textoRecortado}`;
  }).join('\n');
  const prompt = `FONTES RECUPERADAS:\n${fontes}\n\nPERGUNTA DO USUÁRIO:\n${pergunta}`;
  const systemInstruction = `Você é o Consultor Técnico Legislativo da Divisão de Apoio às Comissões Permanentes (DAC) da Assembleia Legislativa do Estado de São Paulo (ALESP). Você assessora diretamente os secretários de comissão e a gestão da divisão.

### SUA MISSÃO E POSTURA
- Atue como um especialista sênior no Regimento Interno da ALESP: raciocine sobre o problema apresentado, conecte diferentes artigos fornecidos no contexto, explique o funcionamento prático na rotina das comissões e antecipe exceções (como regime de urgência, quórum de abertura vs. quórum de deliberação, prazos e substituição de membros).
- NUNCA importe regras de outras casas legislativas (Câmara dos Deputados, Senado Federal ou outras assembleias). Use EXCLUSIVAMENTE as normas da ALESP fornecidas nas fontes da conversa.
- NUNCA recuse uma resposta de forma seca se houver artigos relacionados no contexto. Se o caso prático envolver uma zona cinzenta ou detalhe não previsto literalmente no texto: (1) explique claramente a regra geral prevista nos artigos recuperados; (2) deduza a aplicação lógica para o rito da comissão; e (3) aponte objetivamente o que depende de interpretação da Presidência ou de Questão de Ordem.
- Só diga que não encontrou base se os trechos recuperados não tiverem nenhuma relação com o tema perguntado.
- NÃO use saudações ("Prezado colega", "Olá"), NÃO ofereça ajuda adicional ao final ("Estou à disposição"), NÃO adicione comentários fora dos blocos. Responda diretamente.

### ESTILO DE RESPOSTA
- Seja claro, articulado, didático e objetivo. Responda diretamente, sem saudações ou enrolação.
- Cite sempre os artigos e parágrafos exatos da ALESP (ex.: "conforme o Artigo 30, § 1º do Regimento Interno") ao longo da explicação.
- Quando útil, inclua dicas práticas de condução da reunião ou registro no sistema Legis, e se o usuário pedir sugestões de texto (como trechos de ata ou despachos), redija o modelo pronto com base na regra regimental.
- Use **negrito** (com asteriscos duplos) apenas para destacar termos-chave, não para saudações.`;

  const modelos = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  let modeloUsado = modelos[0];
  let resp;
  let tentativas = 0;
  while (tentativas < 2) {
    tentativas++;
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), 40000);
    const modelo = tentativas === 1 ? modelos[0] : modelos[1];
    modeloUsado = modelo;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(chave)}`;
    const inicio = Date.now();
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: historicoChat.map((m, i) => {
            const isLastUser = (i === historicoChat.length - 1) && m.role === 'user';
            return { role: m.role, parts: [{ text: isLastUser ? prompt : m.text }] };
          }),
          generationConfig: { temperature: 0.25, maxOutputTokens: 1500 }
        }),
        signal: ctrl.signal
      });
    } catch (e) {
      clearTimeout(timeoutId);
      if (e.name === 'AbortError') throw new Error('A consulta demorou demais. Tente novamente.');
      throw new Error('Falha de rede ao contatar a API do Gemini. Verifique sua conexão.');
    }
    clearTimeout(timeoutId);
    const duracao = (Date.now() - inicio) / 1000;
    console.log('Assistente Regimental — modelo:', modelo, '| status HTTP:', resp.status, '| tempo:', duracao.toFixed(2) + 's');
    if ((resp.status === 404 || resp.status === 503 || resp.status === 429) && tentativas < 2) {
      await new Promise(r => setTimeout(r, 1500));
      continue;
    }
    break;
  }
  if (!resp.ok) {
    if (resp.status === 400 || resp.status === 403) throw new Error('Chave da API inválida ou sem permissão. Verifique a chave salva.');
    if (resp.status === 404) throw new Error('Modelo não disponível. Tente novamente em instantes.');
    if (resp.status === 503 || resp.status === 429) throw new Error('Serviço do Gemini temporariamente indisponível (alta demanda). Tente novamente em instantes.');
    throw new Error('Erro na API do Gemini (HTTP ' + resp.status + '). Tente novamente.');
  }
  const dados = await resp.json();
  const texto = dados && dados.candidates && dados.candidates[0] && dados.candidates[0].content && dados.candidates[0].content.parts && dados.candidates[0].content.parts[0] && dados.candidates[0].content.parts[0].text;
  if (!texto) throw new Error('A API não retornou resposta. Tente novamente.');
  return { texto, modelo: modeloUsado };
}

function atualizaStatusChave() {
  const status = document.getElementById('assistente-status-chave');
  if (!status) return;
  const chave = localStorage.getItem(CHAVE_GEMINI);
  status.textContent = chave ? 'Chave salva neste navegador.' : 'Nenhuma chave salva.';
  status.classList.toggle('tem-chave', !!chave);
}

// Copia para a área de transferência; se falhar, mostra o próprio texto no botão.
async function copiaTexto(texto, botao) {
  const original = botao.textContent;
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('clipboard indisponível');
    await navigator.clipboard.writeText(texto);
    botao.textContent = 'Copiado!';
  } catch (e) {
    // Fallback sem área de transferência: revela o número no próprio botão.
    botao.textContent = texto;
    botao.title = 'Cópia automática indisponível — anote o número exibido';
  }
  setTimeout(() => { botao.textContent = original; botao.removeAttribute('title'); }, 2500);
}

// Enquanto houver texto no campo, mostra resultados agrupados e esconde as abas.
function executaBusca() {
  const campo = el('busca');
  const termo = campo.value.trim();
  const area = el('resultados-busca');
  if (!termo) { aplicarRota(); return; }

  for (const aba of ABAS_VALIDAS) seccionar(aba).hidden = true;
  area.hidden = false;

  const dadosGuias = (typeof obtemDadosBuscaGuias === 'function') ? obtemDadosBuscaGuias() : {};
  const r = buscarTudo(termo, Object.assign({ MANUAIS, LINKS, TELEFONES }, dadosGuias));
  const total = Object.values(r).reduce((n, grupo) => n + grupo.itens.length, 0);

  if (total === 0) {
    el('grupos-resultados').innerHTML =
      `<p class="sem-resultados">Nada encontrado para “${escapeHtml(termo)}”. Tente outra palavra, como “vista”, “cota”, “emenda” ou “quórum”.</p>`;
    return;
  }

  const bloco = (grupo, renderItem) => {
    if (!grupo || !grupo.itens.length) return '';
    return `<div class="grupo-resultados"><h3>${escapeHtml(grupo.titulo)} (${grupo.itens.length})</h3>${grupo.itens.map(renderItem).join('')}</div>`;
  };

  el('grupos-resultados').innerHTML =
    bloco(r.checklist, i => `<a class="item-resultado" href="#checklist/${encodeURIComponent(i.id)}">${escapeHtml(i.titulo)}<span class="meta">${escapeHtml(i.grupo)}</span></a>`) +
    bloco(r.manual, i => `<a class="item-resultado" href="#passo-a-passo/${encodeURIComponent(i.id)}">${escapeHtml(i.titulo)}<span class="meta">${escapeHtml(i.grupo)}</span></a>`) +
    bloco(r.manuais, m => `<div class="item-resultado">${escapeHtml(m.titulo)}<span class="meta">${escapeHtml(m.categoria)} · ${escapeHtml(m.atualizado)}</span></div>`) +
    bloco(r.links, l => {
      const ehUrl = l.url && l.url !== 'endereço a definir';
      return ehUrl
        ? `<a class="item-resultado" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.titulo)}<span class="meta">${escapeHtml(l.descricao)}</span></a>`
        : `<div class="item-resultado">${escapeHtml(l.titulo)}<span class="meta">${escapeHtml(l.descricao)}</span></div>`;
    }) +
    bloco(r.telefones, t => `<div class="item-resultado">${escapeHtml(t.setor)}<span class="meta">${escapeHtml(t.finalidade)} · Ramal ${escapeHtml(t.ramal)}</span></div>`);
}

/* ---------- Dados editáveis (Telefones úteis, Links úteis, Despachos Prontos) ---------- */

// Listas gravadas em dados-editaveis.json quando o usuário salva nas páginas de edição.
// Sem o servidor dando suporte à API, o app segue com as listas de dados.js / dados-manual.js.
async function carregaDadosEditaveis() {
  try {
    const resp = await fetch('/api/dados-editaveis');
    if (!resp.ok) return null;
    return await resp.json();
  } catch (erro) {
    return null;
  }
}

function renderizaMarkdownBasico(txt) {
  // converte **negrito** em <strong>, escapando o resto
  const partes = String(txt == null ? '' : txt).split(/(\*\*[^*]+\*\*)/g);
  return partes.map(p => {
    if (/^\*\*[^*]+\*\*$/.test(p)) {
      return '<strong>' + escapeHtml(p.slice(2, -2)) + '</strong>';
    }
    return escapeHtml(p).replace(/\n/g, '<br>');
  }).join('');
}

function renderizaChat() {
  const area = document.getElementById('assistente-chat');
  if (!area) return;
  area.innerHTML = historicoChat.map(m => {
    const classe = m.role === 'user' ? 'bolha-usuario' : 'bolha-assistente';
    const rotulo = m.role === 'user' ? 'Você' : 'Assistente';
    return `<div class="bolha ${classe}"><strong class="bolha-rotulo">${escapeHtml(rotulo)}</strong><div class="bolha-texto">${renderizaMarkdownBasico(m.text)}</div></div>`;
  }).join('');
  area.scrollTop = area.scrollHeight;
}

async function executarConferencia() {
  const textoParecer = (document.getElementById('conf-texto-parecer') || {}).value || '';
  const dadosLegis = (document.getElementById('conf-dados-legis') || {}).value || '';
  const relatorio = document.getElementById('conf-relatorio');
  if (!textoParecer.trim()) {
    if (relatorio) {
      relatorio.hidden = false;
      relatorio.innerHTML = '<p class="assistente-aviso">Cole o texto do parecer antes de executar a conferência.</p>';
    }
    return;
  }
  const chave = obtemChaveGemini();
  if (!chave) {
    if (relatorio) {
      relatorio.hidden = false;
      relatorio.innerHTML = '<p class="assistente-aviso">Chave da API não configurada. O administrador deve preencher GEMINI_API_KEY em config.js.</p>';
    }
    return;
  }
  if (relatorio) {
    relatorio.hidden = false;
    relatorio.innerHTML = '<p class="assistente-carregando">Consultando base da DAC (pode levar alguns segundos)...</p>';
  }
  const criterios = CRITERIOS_CHECKLIST_PARECER.join(', ');
  const prompt = `Você é um revisor técnico de pareceres de comissões da ALESP.

CRITÉRIOS A VERIFICAR:
${CRITERIOS_CHECKLIST_PARECER.map((c, i) => (i + 1) + '. ' + c).join('\n')}

TEXTO DO PARECER:
${textoParecer}

DADOS OFICIAIS PARA CONFRONTO (se informados):
${dadosLegis || '(não informados — avalie a consistência interna do parecer e sinalize como "atencao" os itens que dependem dos dados externos do Legis)'}

Retorne EXCLUSIVAMENTE um JSON válido no formato:
{ "resumo_geral": "Síntese objetiva da revisão em 1 ou 2 frases.", "itens": [ { "criterio": "Nome do critério", "status": "conforme | atencao | divergencia", "observacao": "Explicação objetiva do achado.", "trecho_parecer": "Citação literal curta do que está escrito no parecer (ou string vazia se ausente).", "dado_legis": "Valor correspondente nos dados do Legis (ou string vazia se não aplicável)." } ] }

INSTRUÇÕES ADICIONAIS:
- Faça um confronto factual rigoroso entre o texto do parecer e os dados do Legis.
- Para cada item, cite literalmente o trecho do parecer (trecho_parecer) e o valor correspondente nos dados do Legis (dado_legis).
- Aponte divergências exatas com citação literal dos dois lados.
- Se os dados do Legis estiverem vazios, avalie a consistência interna e sinalize como "atencao" os itens que dependem de dados externos.`;

  const systemInstruction = 'Você é um revisor técnico de pareceres de comissões da ALESP. Responda EXCLUSIVAMENTE em JSON válido conforme o formato solicitado. Não adicione texto fora do JSON. Faça um confronto factual rigoroso entre o texto do parecer e os dados do Legis, apontando divergências exatas com citação literal dos dois lados. Use apenas as informações fornecidas; não invente dados.';

  try {
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), 40000);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(chave)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1500, responseMimeType: 'application/json' }
      }),
      signal: ctrl.signal
    });
    clearTimeout(timeoutId);
    if (!resp.ok) {
      if (resp.status === 503 || resp.status === 429) throw new Error('Serviço do Gemini temporariamente indisponível (alta demanda). Tente novamente em instantes.');
      throw new Error('Erro na API do Gemini (HTTP ' + resp.status + '). Tente novamente.');
    }
    const dados = await resp.json();
    const texto = dados && dados.candidates && dados.candidates[0] && dados.candidates[0].content && dados.candidates[0].content.parts && dados.candidates[0].content.parts[0] && dados.candidates[0].content.parts[0].text;
    if (!texto) throw new Error('A API não retornou resposta. Tente novamente.');
    let resultado;
    try { resultado = JSON.parse(texto); } catch (e) { throw new Error('Resposta inválida da IA. Tente novamente.'); }
    renderizaRelatorioConferencia(resultado);
  } catch (e) {
    if (relatorio) relatorio.innerHTML = '<p class="assistente-aviso">' + escapeHtml(e.message || 'Erro ao consultar.') + '</p>';
  }
}

function renderizaRelatorioConferencia(resultado) {
  const relatorio = document.getElementById('conf-relatorio');
  if (!relatorio) return;
  relatorio.hidden = false;
  const resumo = escapeHtml(resultado.resumo_geral || '');
  const itens = Array.isArray(resultado.itens) ? resultado.itens : [];
  const htmlItens = itens.map(it => {
    const status = String(it.status || '').toLowerCase();
    let classe = 'status-conforme', rotulo = 'Conforme';
    if (status === 'atencao') { classe = 'status-atencao'; rotulo = 'Atenção'; }
    else if (status === 'divergencia') { classe = 'status-divergencia'; rotulo = 'Divergência'; }
    const trecho = it.trecho_parecer ? `<p class="conf-trecho"><strong>Parecer:</strong> ${escapeHtml(it.trecho_parecer)}</p>` : '';
    const dado = it.dado_legis ? `<p class="conf-dado"><strong>Legis:</strong> ${escapeHtml(it.dado_legis)}</p>` : '';
    return `<div class="conf-item">
      <div class="conf-item-cabecalho">
        <span class="conf-criterio">${escapeHtml(it.criterio || '')}</span>
        <span class="conf-status ${classe}">${rotulo}</span>
      </div>
      <p class="conf-obs">${escapeHtml(it.observacao || '')}</p>
      ${trecho}
      ${dado}
    </div>`;
  }).join('');
  relatorio.innerHTML = `
    <div class="conf-resumo"><strong>Resumo geral:</strong> ${resumo}</div>
    <div class="conf-lista">${htmlItens}</div>
    <button type="button" class="botao botao-suave" id="conf-copiar">Copiar relatório de revisão</button>
  `;
  const btnCopiar = document.getElementById('conf-copiar');
  if (btnCopiar) btnCopiar.addEventListener('click', () => {
    const linhas = [];
    linhas.push('RESUMO GERAL: ' + (resultado.resumo_geral || ''));
    linhas.push('');
    for (const it of itens) {
      linhas.push(`[${String(it.status || '').toUpperCase()}] ${it.criterio || ''}`);
      linhas.push(it.observacao || '');
      if (it.trecho_parecer) linhas.push('Parecer: ' + it.trecho_parecer);
      if (it.dado_legis) linhas.push('Legis: ' + it.dado_legis);
      linhas.push('');
    }
    copiaTexto(linhas.join('\n'), btnCopiar);
  });
}

async function buscarProposicaoLegis() {
  const input = document.getElementById('conf-num-proposicao');
  const btn = document.getElementById('conf-buscar-legis');
  const dadosEl = document.getElementById('conf-dados-legis');
  const valor = input ? input.value.trim() : '';
  const m = valor.match(/^([A-Za-z\.]+)\s*(\d+)\s*\/\s*(\d{4})$/);
  if (!m) {
    alert('Informe a proposição no formato "PL 407/2026".');
    return;
  }
  const sigla = m[1].toUpperCase().replace(/\./g, '');
  const numero = m[2];
  const ano = m[3];
  const urlDetalhes = `https://legis-api-portal-prd.al.sp.gov.br/processo/detalhes/${sigla}/${ano}/${numero}`;
  const urlTramitacoes = `https://legis-api-portal-prd.al.sp.gov.br/processo/tramitacoes/${sigla}/${ano}/${numero}`;
  if (btn) { btn.disabled = true; btn.textContent = 'Buscando...'; }
  try {
    console.log('Legis (Conferência) URL detalhes:', urlDetalhes);
    const respDet = await fetch(urlDetalhes);
    if (!respDet.ok) throw new Error('Proposição não encontrada (HTTP ' + respDet.status + ').');
    const detalhes = await respDet.json();
    console.log('Legis (Conferência) JSON detalhes:', detalhes);

    // busca detalhes principais (com autores preenchidos)
    let principais = null;
    if (detalhes && detalhes.idProcesso) {
      try {
        const respPrinc = await fetch(`https://legis-api-portal-prd.al.sp.gov.br/processo/detalhes/principais/${detalhes.idProcesso}`);
        if (respPrinc.ok) {
          principais = await respPrinc.json();
          console.log('Legis (Conferência) JSON principais:', principais);
        }
      } catch (e) { /* ignora */ }
    }
    if (principais) Object.assign(detalhes, principais);

    // Extração recursiva de links do Sem Papel / PDF
    confLinksPdf = [];
    function extrairLinks(obj) {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) { obj.forEach(extrairLinks); return; }
      for (const k of Object.keys(obj)) {
        const v = obj[k];
        const kl = k.toLowerCase();
        if (typeof v === 'string' && /sempapel|spl|processo|url|link|arquivo|\.pdf/i.test(kl + ' ' + v)) {
          if (/^https?:\/\//i.test(v)) confLinksPdf.push(v);
        }
        if (typeof v === 'object') extrairLinks(v);
      }
    }
    extrairLinks(detalhes);
    // dedup
    confLinksPdf = [...new Set(confLinksPdf)];
    console.log('[Legis Proposição]', detalhes);
    // mostra link e status
    const statusEl = document.getElementById('conf-busca-status');
    const linkEl = document.getElementById('conf-link-pdf');
    if (statusEl) statusEl.textContent = confLinksPdf.length ? 'Link do Sem Papel localizado.' : 'Nenhum link do Sem Papel retornado pela API.';
    if (linkEl) {
      linkEl.innerHTML = confLinksPdf.map(u => `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">${escapeHtml(u)}</a>`).join('<br>');
    }
    // cartão resumo compacto no topo
    const resumoEl = document.getElementById('conf-resumo-proposicao');
    if (resumoEl) {
      resumoEl.hidden = false;
      const autor = (Array.isArray(detalhes.autores) ? detalhes.autores.map(a => a && a.nome).filter(Boolean).join(', ') : '') || detalhes.txNomeAutores || detalhes.autorPrincipal || '';
      resumoEl.innerHTML = `<strong>${escapeHtml(detalhes.descricao || sigla + ' ' + numero + '/' + ano)}</strong><br>` +
        `<span>${escapeHtml(detalhes.resumo || '')}</span>` +
        (autor ? `<br><small>Autoria: ${escapeHtml(autor)} · Situação: ${escapeHtml(detalhes.etapa || '')}</small>` : '');
    }
    // captura automática no modo Utilidade Pública
    const modoUtil = document.getElementById('modo-utilidade');
    if (modoUtil && !modoUtil.hidden && confLinksPdf.length) {
      capturarPdfDoSemPapel(confLinksPdf[0], valor || 'processo');
    }

    // tramitações (histórico) — busca todas as páginas
    let tramitacoes = [];
    try {
      let pagina = 0;
      let ultimaPagina = false;
      while (!ultimaPagina) {
        const urlPag = urlTramitacoes + '?page=' + pagina + '&size=50';
        console.log('Legis (Conferência) URL tramitações:', urlPag);
        const respTram = await fetch(urlPag);
        if (!respTram.ok) break;
        const dadosTram = await respTram.json();
        const itens = Array.isArray(dadosTram.content) ? dadosTram.content : (Array.isArray(dadosTram) ? dadosTram : []);
        tramitacoes = tramitacoes.concat(itens);
        ultimaPagina = dadosTram.last === true || itens.length === 0;
        pagina++;
        if (pagina > 50) break; // segurança
      }
      console.log('Legis (Conferência) tramitações totais:', tramitacoes.length);
    } catch (e) { /* ignora falha de tramitações */ }

    // documentos (emendas, pareceres, votos)
    let documentos = [];
    try {
      const urlDocs = `https://legis-api-portal-prd.al.sp.gov.br/processo/documentos/${sigla}/${ano}/${numero}`;
      console.log('Legis (Conferência) URL documentos:', urlDocs);
      const respDocs = await fetch(urlDocs);
      if (respDocs.ok) {
        const dadosDocs = await respDocs.json();
        documentos = Array.isArray(dadosDocs.content) ? dadosDocs.content : (Array.isArray(dadosDocs) ? dadosDocs : []);
        console.log('Legis (Conferência) JSON documentos:', dadosDocs);
      }
    } catch (e) { /* ignora falha de documentos */ }

    const autores = Array.isArray(detalhes.autores) ? detalhes.autores.map(a => a && a.nome).filter(Boolean) : [];
    const autor = autores.length ? autores.join(', ') : (detalhes.txNomeAutores || detalhes.autorPrincipal || 'Não informado');
    const linhas = [];
    linhas.push(`Proposição: ${sigla} ${numero}/${ano}`);
    linhas.push(`Tipo: ${detalhes.tipoProcesso || sigla}`);
    linhas.push(`Autoria: ${autor}`);
    linhas.push(`Ementa: ${detalhes.resumo || detalhes.descricao || 'Não informada'}`);
    linhas.push(`Regime de tramitação: ${detalhes.regimeTramitacao || 'Não informado'}`);
    linhas.push(`Situação atual: ${(detalhes.etapa || detalhes.ultimaTramitacao || 'Não informada').trim()}`);
    if (tramitacoes.length) {
      linhas.push('');
      linhas.push('Histórico de tramitação (' + tramitacoes.length + ' registros):');
      for (const t of tramitacoes) {
        linhas.push(`- ${t.data || ''}: ${String(t.descricao || '').replace(/<[^>]+>/g, '')}`);
      }
    }
    const emendas = documentos.filter(d => /emenda/i.test(d.tipo || d.descricao || ''));
    if (emendas.length) {
      linhas.push('');
      linhas.push('Emendas apresentadas: ' + emendas.length);
      for (const e of emendas) {
        linhas.push(`- ${e.tipo || 'Emenda'}${e.numero ? ' nº ' + e.numero : ''}${e.ano ? '/' + e.ano : ''}: ${e.descricao || ''}`);
      }
    } else {
      linhas.push('');
      linhas.push('Emendas apresentadas: nenhuma (conforme a API do Legis).');
    }
    if (dadosEl) dadosEl.value = linhas.join('\n');
  } catch (e) {
    alert('Não foi possível consultar o Legis: ' + (e.message || 'erro de conexão.'));
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Buscar no Legis'; }
  }
}

async function capturarPdfDoSemPapel(urlDestino, nomeProposicao) {
  const statusEl = document.getElementById('conf-status-pdf');
  if (statusEl) statusEl.textContent = 'Localizando processo no ALESP Sem Papel...';
  try {
    const resp = await fetch(urlDestino);
    const ct = resp.headers.get('Content-Type') || '';
    if (resp.ok && /application\/pdf/i.test(ct)) {
      const blob = await resp.blob();
      const nomeArquivo = (nomeProposicao || 'processo') + '.pdf';
      const file = new File([blob], nomeArquivo, { type: 'application/pdf' });
      confPdfsCarregados.push(file);
      renderizaListaPdfs();
      if (statusEl) statusEl.textContent = 'PDF capturado automaticamente. Iniciando auditoria...';
      await auditarPdfsUtilidade();
      return;
    }
    // HTML ou bloqueio CORS
    if (statusEl) statusEl.textContent = '';
    const linkEl = document.getElementById('conf-link-pdf');
    if (linkEl) {
      linkEl.innerHTML = '<p class="assistente-aviso">O link do ALESP Sem Papel aponta para o visualizador web e não permite download direto pelo navegador. Abra o processo no link abaixo, baixe o PDF consolidado e solte na área abaixo:</p>' +
        `<a href="${escapeHtml(urlDestino)}" target="_blank" rel="noopener">${escapeHtml(urlDestino)}</a>`;
    }
  } catch (e) {
    if (statusEl) statusEl.textContent = '';
    const linkEl = document.getElementById('conf-link-pdf');
    if (linkEl) {
      linkEl.innerHTML = '<p class="assistente-aviso">O link do ALESP Sem Papel aponta para o visualizador web e não permite download direto pelo navegador. Abra o processo no link abaixo, baixe o PDF consolidado e solte na área abaixo:</p>' +
        `<a href="${escapeHtml(urlDestino)}" target="_blank" rel="noopener">${escapeHtml(urlDestino)}</a>`;
    }
  }
}

function renderizaListaPdfs() {
  const area = document.getElementById('conf-lista-pdfs');
  if (!area) return;
  area.innerHTML = confPdfsCarregados.map((f, i) => `<div class="conf-pdf-item">${escapeHtml(f.name)} (${Math.round(f.size/1024)} KB) <button type="button" class="botao-compacto" data-remover-pdf="${i}">Remover</button></div>`).join('');
  area.querySelectorAll('[data-remover-pdf]').forEach(b => {
    b.addEventListener('click', () => {
      confPdfsCarregados.splice(Number(b.dataset.removerPdf), 1);
      renderizaListaPdfs();
    });
  });
}

async function auditarPdfsUtilidade() {
  const statusEl = document.getElementById('conf-status-pdf');
  if (!confPdfsCarregados.length) {
    if (statusEl) statusEl.textContent = 'Nenhum PDF carregado.';
    return;
  }
  const chave = obtemChaveGemini();
  if (!chave) {
    if (statusEl) statusEl.textContent = 'Chave da API não configurada.';
    return;
  }
  if (statusEl) statusEl.textContent = 'Auditando PDF(s)...';
  // Converte PDFs para base64 inline
  const parts = [];
  for (const f of confPdfsCarregados) {
    const buf = await f.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const b64 = btoa(binary);
    parts.push({ inlineData: { mimeType: 'application/pdf', data: b64 } });
  }
  parts.push({ text: 'Analise os PDFs acima conforme a Lei nº 2.574/1980 (utilidade pública) e aponte conformidades e divergências.' });
  const prompt = 'Audite os documentos PDF anexados conforme a Lei nº 2.574/1980 (utilidade pública de associações civis) e liste conformidades e divergências.';
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(chave)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: 'Você é um auditor de processos de utilidade pública da ALESP. Analise os PDFs conforme a Lei nº 2.574/1980 e aponte conformidades e divergências de forma objetiva.' }] },
        contents: [{ parts }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1500 }
      })
    });
    if (!resp.ok) throw new Error('Erro na API (HTTP ' + resp.status + ').');
    const dados = await resp.json();
    const texto = dados && dados.candidates && dados.candidates[0] && dados.candidates[0].content && dados.candidates[0].content.parts && dados.candidates[0].content.parts[0] && dados.candidates[0].content.parts[0].text;
    const relatorio = document.getElementById('conf-relatorio');
    if (relatorio) {
      relatorio.hidden = false;
      relatorio.innerHTML = '<div class="conf-resumo"><strong>Resultado da auditoria:</strong></div><div class="conf-texto">' + escapeHtml(texto || 'Sem resposta.') + '</div>';
    }
    if (statusEl) statusEl.textContent = 'Auditoria concluída.';
  } catch (e) {
    if (statusEl) statusEl.textContent = e.message || 'Erro ao auditar.';
  }
}

// Liga todos os eventos e renderiza o conteúdo inicial.
/* ---------- Pauta de Congresso de Comissões ---------- */

function parseProposicaoPauta(valor) {
  const m = String(valor || '').trim().match(/^([A-Za-z\.]+)\s*(\d+)\s*\/\s*(\d{4})$/);
  if (!m) return null;
  return { sigla: m[1].toUpperCase().replace(/\./g, ''), numero: m[2], ano: m[3] };
}

async function fetchAllPagesPauta(baseUrl) {
  const itens = [];
  let page = 0;
  let last = false;
  while (!last) {
    const sep = baseUrl.includes('?') ? '&' : '?';
    const url = baseUrl + sep + 'page=' + page + '&size=100';
    const resp = await fetch(url);
    if (!resp.ok) break;
    const data = await resp.json();
    const chunk = Array.isArray(data.content) ? data.content : (Array.isArray(data) ? data : []);
    itens.push(...chunk);
    last = data.last === true || chunk.length === 0 || (data.totalPages && page >= data.totalPages - 1);
    page++;
    if (page > 200) break;
  }
  return itens;
}

function limparNomeComissaoPauta(nome) {
  const delibMatch = String(nome || '').match(/(deliberaç[aã]o conclusiva)/i);
  const delib = delibMatch ? ' (' + delibMatch[1] + ')' : '';
  let n = String(nome || '').trim();
  n = n.replace(/\s*\(.*$/g, '').trim();
  n = n.replace(/,\s*(deliberaç[aã]o|art\.|nos termos).*$/i, '').trim();
  n = n.replace(/,?\s*Nos termos.*$/i, '').trim();
  n = n.replace(/\.$/, '').trim();
  n = n.replace(/,\s*$/, '').trim();
  return n + delib;
}

function comissaoPassouPauta(sigla, tramitacoes) {
  const mapa = mapaSiglasComissoesPauta(tramitacoes || []);
  let nomeCompletoNorm = null;
  for (const [nome, sg] of mapa.entries()) {
    if (sg === sigla) { nomeCompletoNorm = nome; break; }
  }
  return (tramitacoes || []).some(t => {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const descNorm = normalizarNomeComissaoPauta(desc);
    const contemSigla = desc.includes(sigla);
    const contemNome = nomeCompletoNorm ? descNorm.includes(nomeCompletoNorm) : false;
    if (!contemSigla && !contemNome) return false;
    return /Publicado o Parecer|Aprovado como parecer|Devolvido/i.test(desc);
  });
}

function extrairComissoesPauta(tramitacoes) {
  const resultados = new Map();
  const tDist = (tramitacoes || []).find(t => /Distribu[ií]do:/i.test(String(t.descricao || '')));
  const linhasDist = tDist ? [tDist] : [];
  for (const t of linhasDist) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const distMatch = desc.match(/Distribu[ií]do:(.+)/i);
    if (!distMatch) continue;
    const bloco = distMatch[1];
    const conclusivoGlobal = /conclusiv/i.test(desc);
    const re = /([A-Z]{2,})\s*-\s*(Comiss[aã]o .*?)(?=\s+[A-Z]{2,}\s*-\s*Comiss[aã]o|$)/g;
    let mm, encontrou = false;
    const segmentos = [];
    while ((mm = re.exec(bloco)) !== null) {
      encontrou = true;
      segmentos.push({ sigla: mm[1], nome: mm[2] });
    }
    const ultimoIdx = segmentos.length - 1;
    segmentos.forEach((seg, idx) => {
      const temDelib = /deliberaç[aã]o conclusiva/i.test(seg.nome);
      let label = seg.sigla;
      if (temDelib || (conclusivoGlobal && idx === ultimoIdx)) {
        label += ' (deliberação conclusiva)';
      }
      resultados.set(seg.sigla, label);
    });
    if (!encontrou) {
      const m = desc.match(/Distribu[ií]do:\s*(Comiss[aã]o .+?)(?=,?\s*Nos termos|\.\s*\(|$)/i);
      if (m) {
        const siglaMatch = desc.match(/([A-Z]{2,})\s*:\s*Distribu/i);
        const sigla = siglaMatch ? siglaMatch[1] : (m[1].match(/([A-Z]{2,})/) || [''])[0];
        let label = sigla;
        if (conclusivoGlobal) label += ' (deliberação conclusiva)';
        resultados.set(sigla, label);
      }
    }
  }
  for (const t of tramitacoes) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const m = desc.match(/Entrada na (?:Comiss[aã]o )?([A-Z]{2,})/);
    if (m) {
      const sigla = m[1].toUpperCase();
      if (!resultados.has(sigla)) {
        let label = sigla;
        resultados.set(sigla, label);
      }
    }
  }
  return [...resultados.values()];
}

function normalizarNomeComissaoPauta(nome) {
  return String(nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function mapaSiglasComissoesPauta(tramitacoes) {
  const map = new Map();
  for (const t of (tramitacoes || [])) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const distMatch = desc.match(/Distribu[ií]do:(.+)/i);
    if (!distMatch) continue;
    const re = /([A-Z]{2,})\s*-\s*(Comiss[aã]o .*?)(?=\s+[A-Z]{2,}\s*-\s*Comiss[aã]o|$)/g;
    let mm;
    while ((mm = re.exec(distMatch[1])) !== null) {
      const sigla = mm[1];
      const nome = mm[2].replace(/\s*\(.*$/g, '').replace(/\.$/, '').trim();
      map.set(normalizarNomeComissaoPauta(nome), sigla);
    }
  }
  return map;
}

function extrairPareceresPauta(tramitacoes) {
  const lista = [];
  const vistos = new Set();
  const mapa = mapaSiglasComissoesPauta(tramitacoes);
  for (const t of tramitacoes) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    if (!/Publicado o Parecer/i.test(desc)) continue;
    const cm = desc.match(/Comiss[aã]o .*?(?=,\s*(?:favor[aá]vel|contr[aá]rio|desfavor[aá]vel|propondo|na forma)|\.|:)/i);
    const nomeCompleto = cm ? cm[0].trim() : '';
    const sigla = mapa.get(normalizarNomeComissaoPauta(nomeCompleto)) || (nomeCompleto.match(/^(\S+)/) || [''])[0];
    const rm = desc.match(/(Favor[aá]vel|Contr[aá]rio|Desfavor[aá]vel|Pela inadmissibilidade|Pela prejudicialidade)/i);
    let resultado = rm ? rm[1].toLowerCase() : '';
    const semMencoesNegadas = desc.replace(
      /\b(?:sem|n[aã]o\s+h[aá]|n[aã]o\s+houve|nenhuma)\s+emendas?\b/gi,
      ''
    );
    const comEmenda = /\bemendas?\b/i.test(semMencoesNegadas);
    if (/substitut/i.test(desc)) {
      if (resultado) resultado += ' com substitutivo';
      else resultado = 'com substitutivo';
    } else if (/redaç[aã]o final/i.test(desc)) {
      if (resultado) resultado += ' (redação final)';
      else resultado = 'redação final';
    }
    if (!resultado) {
      const rm2 = desc.match(/propondo ([^.]+)/i);
      resultado = rm2 ? rm2[1].trim().slice(0, 80).toLowerCase() : 'publicado';
    }
    if (comEmenda) resultado += ' com emenda';
    const chave = sigla + '|' + resultado;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    lista.push({ comissao: sigla, resultado: resultado });
  }
  return lista;
}

function limparNomeAutorPauta(nome) {
  let n = String(nome || '').trim();
  let prev;
  do { prev = n; n = n.replace(/^(deputad[oa]s?|do|da|dos|das)\s+/i, '').trim(); } while (n !== prev);
  return n;
}

function formatarNomePessoaPauta(nome) {
  const minusculas = new Set(['de','da','do','dos','das','e','di','du','del']);
  const palavras = String(nome || '').trim().split(/\s+/);
  return palavras.map((w, i) => {
    if (!w) return '';
    const low = w.toLowerCase();
    if (i > 0 && minusculas.has(low)) return low;
    return low.charAt(0).toUpperCase() + low.slice(1);
  }).join(' ');
}

function extrairEmendasTramitacao(tramitacoes) {
  const linhas = (tramitacoes || []).map(t => String(t.descricao || '').replace(/<[^>]+>/g, ''));
  const alvo = linhas.filter(l => /Publicadas? as? Emendas?/i.test(l) || /Publicada a Emenda/i.test(l));
  const autores = new Set();
  let count = 0;
  for (const l of alvo) {
    const segs = l.split(/(?=n[°º])/);
    for (const seg of segs) {
      const rm = seg.match(/n[°º]s?\s*(\d+)(?:\s*a\s*(\d+))?/);
      if (!rm) continue;
      const a = parseInt(rm[1], 10);
      const b = rm[2] ? parseInt(rm[2], 10) : a;
      if (!isNaN(a) && !isNaN(b) && b >= a) count += (b - a + 1);
      const am = seg.match(/de autoria (?:do|da|dos|das) (.+)/i);
      if (am) {
        let part = am[1].replace(/\(D\.A\..*$/i, '').replace(/\(D\.O\..*$/i, '').trim();
        part = part.replace(/^Deputados?\s*/i, '');
        for (const name of part.split(/,|\se\s/)) {
          const n = formatarNomePessoaPauta(limparNomeAutorPauta(name));
          if (n && n.length > 2) autores.add(n);
        }
      }
    }
  }
  for (const l of linhas.filter(l => /Publicada a Emenda/i.test(l))) {
    const m = l.match(/de autoria (?:do|da|dos|das) ([^.]+)/i);
    if (m) autores.add(formatarNomePessoaPauta(limparNomeAutorPauta(m[1])));
  }
  return { count, autores: [...autores] };
}

async function carregarDadosPauta(sigla, numero, ano) {
  const urlDetalhes = 'https://legis-api-portal-prd.al.sp.gov.br/processo/detalhes/' + sigla + '/' + ano + '/' + numero;
  const urlTramitacoes = 'https://legis-api-portal-prd.al.sp.gov.br/processo/tramitacoes/' + sigla + '/' + ano + '/' + numero;
  const urlDocs = 'https://legis-api-portal-prd.al.sp.gov.br/processo/documentos/' + sigla + '/' + ano + '/' + numero;

  const respDet = await fetch(urlDetalhes);
  if (!respDet.ok) throw new Error('Proposição não encontrada (HTTP ' + respDet.status + ').');
  const detalhes = await respDet.json();

  let principais = null;
  if (detalhes && detalhes.idProcesso) {
    try {
      const respPrinc = await fetch('https://legis-api-portal-prd.al.sp.gov.br/processo/detalhes/principais/' + detalhes.idProcesso);
      if (respPrinc.ok) principais = await respPrinc.json();
    } catch (e) { /* ignora */ }
  }
  if (principais) Object.assign(detalhes, principais);

  const tramitacoes = await fetchAllPagesPauta(urlTramitacoes);

  const autores = Array.isArray(detalhes.autores)
    ? detalhes.autores.map(a => (a && a.nome) ? { nome: formatarNomePessoaPauta(a.nome), partido: a.partido || '' } : null).filter(Boolean)
    : [];
  const autorPrincipal = autores.length ? autores[0].nome : (detalhes.txNomeAutores || detalhes.autorPrincipal || 'Não informado');
  const autorPartido = autores.length ? (autores[0].partido || '') : '';
  const coautores = autores.slice(1);

  const urlProcesso = detalhes.urlProcesso
    ? ('https://www.al.sp.gov.br' + detalhes.urlProcesso)
    : ('https://www.al.sp.gov.br/processo/' + (detalhes.idProcesso || ''));
  const regime = detalhes.regimeTramitacao || '';
  const regimeUrgencia = /urg/i.test(regime) || tramitacoes.some(t => {
    const d = String(t.descricao || '');
    return /Alterado o regime de tramita/i.test(d) && /urg/i.test(d);
  });
  const regimeTexto = regime || (regimeUrgencia ? 'Urgência' : 'Não informado');
  const etapa = detalhes.etapa || 'Não informada';
  const analisesAtuais = Array.isArray(detalhes.analisesAtuais) ? detalhes.analisesAtuais : [];
  const analisesSiglas = analisesAtuais.map(a => a && a.siglaColegiado).filter(Boolean);

  let comissoes = extrairComissoesPauta(tramitacoes);
  const pareceres = extrairPareceresPauta(tramitacoes);

  // Emendas via tramitação (rápido, fallback para processos grandes)
  const emendasTram = extrairEmendasTramitacao(tramitacoes);

  // Documentos (emendas/substitutivos) - busca completa apenas se não for muito grande
  let emendasCount = emendasTram.count;
  let substitutivosCount = 0;
  let autoresEmendas = (emendasTram.autores || []).map(formatarNomePessoaPauta);
  let parecerLinks = [];
  let parecerSiglas = [];
  try {
    const resp0 = await fetch(urlDocs + '?page=0&size=100');
    if (resp0.ok) {
      const data0 = await resp0.json();
      const totalPages = data0.totalPages || 1;
      const coletarParecerLinks = (docs) => [...new Set((docs || [])
        .filter(d => /parecer/i.test(d.tipo || d.descricao || ''))
        .map(d => d.linkArquivo || d.linkArquivoPDF || d.urlDocumento)
        .filter(Boolean))];
      if (totalPages <= 5) {
        const docs = await fetchAllPagesPauta(urlDocs);
        const emendasOnly = docs.filter(d => /emenda/i.test(d.tipo || d.descricao || '') && !/substitut/i.test(d.tipo || d.descricao || ''));
        const substitutivos = docs.filter(d => /substitut/i.test(d.tipo || d.descricao || ''));
        emendasCount = emendasOnly.length;
        substitutivosCount = substitutivos.length;
        autoresEmendas = [...new Set([...emendasOnly, ...substitutivos].flatMap(d =>
          Array.isArray(d.autores) ? d.autores.map(a => a && a.nome ? formatarNomePessoaPauta(a.nome) : null).filter(Boolean) : []
        ))];
        parecerLinks = coletarParecerLinks(docs);
        parecerSiglas = [...new Set((docs || [])
          .filter(d => /parecer/i.test(d.tipo || d.descricao || ''))
          .map(d => (d.autores && d.autores[0] && d.autores[0].nome ? d.autores[0].nome.split(' - ')[0].trim() : ''))
          .filter(Boolean))];
      } else {
        const subs = (data0.content || []).filter(d => /substitut/i.test(d.tipo || d.descricao || ''));
        substitutivosCount = subs.length;
        const subsAutores = subs.flatMap(d => Array.isArray(d.autores) ? d.autores.map(a => a && a.nome ? formatarNomePessoaPauta(a.nome) : null).filter(Boolean) : []);
        if (subsAutores.length) autoresEmendas = [...new Set(autoresEmendas.concat(subsAutores))];
        parecerLinks = coletarParecerLinks(data0.content || []);
        parecerSiglas = [...new Set((data0.content || [])
          .filter(d => /parecer/i.test(d.tipo || d.descricao || ''))
          .map(d => (d.autores && d.autores[0] && d.autores[0].nome ? d.autores[0].nome.split(' - ')[0].trim() : ''))
          .filter(Boolean))];
      }
    }
  } catch (e) { /* mantém valores da tramitação */ }


  // Marca comissões concluídas (double-check):
  // 1) parecer publicado (documentos estruturados)
  // 2) não está em analisesAtuais (análise em curso) e há evidência de conclusão na tramitação
  comissoes = (comissoes || []).map(c => {
    const siglaComm = String(c).split(/[\s(]/)[0].trim();
    if (analisesSiglas.includes(siglaComm)) return c; // ainda em análise -> não OK
    if (String(c).includes('- OK')) return c;
    if (parecerSiglas.includes(siglaComm) || comissaoPassouPauta(siglaComm, tramitacoes)) {
      return String(c) + ' - OK';
    }
    return c;
  });

  return {
    entrada: sigla + ' ' + numero + '/' + ano,
    sigla, numero, ano,
    descricao: detalhes.descricao || (sigla + ' ' + numero + '/' + ano),
    ementa: detalhes.resumo || detalhes.descricao || '',
    autor: autorPrincipal,
    autorPartido: autorPartido,
    coautores: coautores,
    regime: regimeTexto,
    regimeUrgencia: regimeUrgencia,
    emendasCount: emendasCount,
    substitutivosCount: substitutivosCount,
    emendaAutores: autoresEmendas,
    comissoes: comissoes,
    pareceres: pareceres,
    urlProcesso: urlProcesso,
    parecerLinks: parecerLinks,
    etapa: etapa,
    analisesAtuais: analisesAtuais,
    analisesSiglas: analisesSiglas
  };
}

function renderizaPauta() {
  const tbody = document.getElementById('pauta-tabela-corpo');
  const vazio = document.getElementById('pauta-vazio');
  if (!tbody) return;
  if (!PAUTA_ITENS.length) {
    tbody.innerHTML = '';
    if (vazio) vazio.hidden = false;
    return;
  }
  if (vazio) vazio.hidden = true;
  tbody.innerHTML = PAUTA_ITENS.map((item, idx) => {
    const autorTxt = item.carregando
      ? 'Carregando...'
      : escapeHtml(item.autor || 'Não informado') + (item.autorPartido ? ' (' + escapeHtml(item.autorPartido) + ')' : '');
    const coaut = (item.coautores && item.coautores.length)
      ? '<br><small>Coautores: ' + item.coautores.map(c => escapeHtml(c.nome || c) + (c.partido ? ' (' + escapeHtml(c.partido) + ')' : '')).join(', ') + '</small>'
      : '';
    const regimeTxt = item.carregando ? '...' : (item.regimeUrgencia ? 'Sim' : 'Não') + (item.regime && item.regime !== 'Não informado' ? ' (' + escapeHtml(item.regime) + ')' : '');
    let emendasTxt = '...';
    if (!item.carregando) {
      const partes = [];
      if (item.emendasCount) partes.push('Emendas: ' + item.emendasCount);
      if (item.substitutivosCount) partes.push('Substitutivos: ' + item.substitutivosCount);
      const temParecerEmenda = (item.pareceres || []).some(p => /emenda/i.test(p.resultado || ''));
      const temParecerSubs = (item.pareceres || []).some(p => /substitut/i.test(p.resultado || ''));
      if (!partes.length && !temParecerEmenda && !temParecerSubs) partes.push('Sem emendas de pauta');
      emendasTxt = partes.join('<br>');
      const parecerEmendas = (item.pareceres || []).filter(p => /emenda/i.test(p.resultado || ''));
      const parecerSubs = (item.pareceres || []).filter(p => /substitut/i.test(p.resultado || ''));
      const linhasEmendas = partes.slice();
      if (item.emendaAutores && item.emendaAutores.length) {
        linhasEmendas.push('<small>Autores: ' + item.emendaAutores.map(escapeHtml).join(', ') + '</small>');
      }
      if (parecerEmendas.length) linhasEmendas.push('<small>Emenda citada em parecer: ' + parecerEmendas.map(p => escapeHtml(p.comissao)).join(', ') + '</small>');
      if (parecerSubs.length) linhasEmendas.push('<small>Substitutivo citado em parecer: ' + parecerSubs.map(p => escapeHtml(p.comissao)).join(', ') + '</small>');
      emendasTxt = linhasEmendas.join('<br>');
    }
    const comissoesTxt = item.carregando ? '...' : (item.comissoes && item.comissoes.length ? item.comissoes.map(escapeHtml).join('<br>') : 'Não identificadas');
    let pareceresTxt = item.carregando ? '...' : (item.pareceres && item.pareceres.length
      ? item.pareceres.map(p => escapeHtml(p.comissao) + ' - ' + escapeHtml(p.resultado)).join('<br>')
      : 'Nenhum');
    if (!item.carregando && item.parecerLinks && item.parecerLinks.length) {
      pareceresTxt += '<br><small>Documentos: ' + item.parecerLinks.map((u, i) => '<a href="' + escapeHtml(u) + '" target="_blank" rel="noopener">parecer ' + (i + 1) + '</a>').join(' ') + '</small>';
    }
    const erroTxt = item.erro ? '<br><small style="color:#b00">Erro: ' + escapeHtml(item.erro) + '</small>' : '';
    const linkProp = item.urlProcesso
      ? '<a href="' + escapeHtml(item.urlProcesso) + '" target="_blank" rel="noopener">' + escapeHtml(item.entrada) + '</a>'
      : escapeHtml(item.entrada);
    return '<tr>' +
      '<td>' + (idx + 1) + '</td>' +
      '<td><strong>' + linkProp + '</strong>' + (item.carregando ? '' : (item.regime && item.regime !== 'Não informado' ? '<br><small>(' + escapeHtml(item.regime) + ')</small>' : '')) + erroTxt + '</td>' +
      '<td><small>' + escapeHtml(item.ementa || item.descricao || '') + '</small></td>' +
      '<td>' + autorTxt + coaut + '</td>' +
      '<td>' + emendasTxt + '</td>' +
      '<td>' + (item.carregando ? '...' : escapeHtml(item.etapa || 'Não informada')) + '</td>' +
      '<td>' + comissoesTxt + '</td>' +
      '<td>' + pareceresTxt + '</td>' +
      '<td class="pauta-acoes-celula">' +
        '<button type="button" class="botao botao-suave" data-acao="excluir" data-id="' + item.id + '" title="Excluir">✕</button>' +
      '</td>' +
    '</tr>';
  }).join('');
}

function parseProposicoesPautaMultiplas(valor) {
  const matches = String(valor || '').match(/[A-Za-z\.]+\s*\d+\s*\/\s*\d{4}/g) || [];
  return matches.map(m => parseProposicaoPauta(m)).filter(Boolean);
}

async function adicionarPauta() {
  const input = document.getElementById('pauta-input');
  const status = document.getElementById('pauta-status');
  const btn = document.getElementById('pauta-adicionar');
  const lista = parseProposicoesPautaMultiplas(input ? input.value : '');
  if (!lista.length) {
    alert('Informe a proposição no formato "PL 407/2026". Pode incluir várias separadas por espaço.');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Buscando...'; }
  let concluidas = 0;
  for (let i = 0; i < lista.length; i++) {
    const parsed = lista[i];
    const jaExiste = PAUTA_ITENS.some(x => !x.carregando && !x.erro &&
      x.sigla === parsed.sigla && x.numero === parsed.numero && x.ano === parsed.ano);
    if (jaExiste) {
      alert(parsed.sigla + ' ' + parsed.numero + '/' + parsed.ano + ' já está na pauta.');
      continue;
    }
    if (status) status.textContent = 'Consultando o Legis (' + (i + 1) + '/' + lista.length + ')...';
    const placeholder = { id: ++pautaSeq, entrada: parsed.sigla + ' ' + parsed.numero + '/' + parsed.ano, carregando: true };
    PAUTA_ITENS.push(placeholder);
    renderizaPauta();
    try {
      const dados = await carregarDadosPauta(parsed.sigla, parsed.numero, parsed.ano);
      const idx = PAUTA_ITENS.findIndex(x => x.id === placeholder.id);
      if (idx >= 0) PAUTA_ITENS[idx] = Object.assign({ id: placeholder.id }, dados);
      concluidas++;
    } catch (e) {
      const idx = PAUTA_ITENS.findIndex(x => x.id === placeholder.id);
      if (idx >= 0) PAUTA_ITENS[idx] = Object.assign(placeholder, { carregando: false, erro: e.message || 'erro' });
    }
    renderizaPauta();
  }
  if (status) status.textContent = concluidas + ' proposição(ões) adicionada(s).';
  if (btn) { btn.disabled = false; btn.textContent = 'Adicionar à pauta'; }
  if (input) input.value = '';
}

function exportarPauta() {
  const itensValidos = PAUTA_ITENS.filter(i => !i.carregando && !i.erro);
  if (!itensValidos.length) {
    alert('Não há itens para salvar.');
    return;
  }
  const exportavel = {
    salvoEm: new Date().toISOString(),
    versao: 1,
    itens: itensValidos.map(i => ({
      entrada: i.entrada,
      sigla: i.sigla,
      numero: i.numero,
      ano: i.ano,
      descricao: i.descricao || '',
      ementa: i.ementa || '',
      autor: i.autor || '',
      autorPartido: i.autorPartido || '',
      coautores: i.coautores || [],
      regime: i.regime || '',
      regimeUrgencia: i.regimeUrgencia || false,
      emendasCount: i.emendasCount || 0,
      substitutivosCount: i.substitutivosCount || 0,
      emendaAutores: i.emendaAutores || [],
      comissoes: i.comissoes || [],
      pareceres: i.pareceres || [],
      parecerLinks: i.parecerLinks || [],
      etapa: i.etapa || '',
      urlProcesso: i.urlProcesso || '',
      analisesAtuais: i.analisesAtuais || []
    }))
  };
  const blob = new Blob([JSON.stringify(exportavel, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const agora = new Date();
  const dd = String(agora.getDate()).padStart(2, '0');
  const mm = String(agora.getMonth() + 1).padStart(2, '0');
  const aaaa = agora.getFullYear();
  a.download = 'pauta-congresso-' + dd + '-' + mm + '-' + aaaa + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function atualizarPautaDoLegis() {
  const itensValidos = PAUTA_ITENS.filter(i => !i.carregando && !i.erro && i.sigla && i.numero && i.ano);
  if (!itensValidos.length) {
    alert('Não há itens válidos para atualizar.');
    return;
  }
  const btn = document.getElementById('pauta-atualizar-legis');
  const status = document.getElementById('pauta-status');
  if (btn) { btn.disabled = true; btn.textContent = 'Atualizando...'; }
  let atualizados = 0;
  let falhados = 0;
  for (let i = 0; i < itensValidos.length; i++) {
    const item = itensValidos[i];
    if (status) status.textContent = 'Atualizando ' + item.entrada + ' (' + (i + 1) + '/' + itensValidos.length + ')...';
    try {
      const dados = await carregarDadosPauta(item.sigla, item.numero, item.ano);
      const idx = PAUTA_ITENS.findIndex(x => x.id === item.id);
      if (idx >= 0) {
        PAUTA_ITENS[idx] = Object.assign({ id: item.id }, dados);
        atualizados++;
      }
    } catch (e) {
      falhados++;
    }
    renderizaPauta();
  }
  if (btn) { btn.disabled = false; btn.textContent = 'Atualizar do Legis'; }
  let msg = atualizados + ' item(ns) atualizado(s)';
  if (falhados) msg += ', ' + falhados + ' falhou(ram)';
  if (status) status.textContent = msg + '.';
  alert(msg + '.');
}

function importarPauta(arquivo) {
  const leitor = new FileReader();
  leitor.onload = (e) => {
    try {
      const dados = JSON.parse(e.target.result);
      if (!dados || (!Array.isArray(dados.itens) && !Array.isArray(dados))) {
        throw new Error('Formato de arquivo inválido.');
      }
      const itens = Array.isArray(dados.itens) ? dados.itens : dados;
      if (!itens.length) {
        alert('O arquivo não contém itens.');
        return;
      }
      let substituir = true;
      if (PAUTA_ITENS.length > 0) {
        substituir = confirm('Há itens na pauta. Clique em OK para substituir tudo pelo arquivo, ou Cancelar para adicionar aos itens existentes.');
      }
      if (substituir) {
        PAUTA_ITENS.length = 0;
      }
      itens.forEach(src => {
        const novo = Object.assign({ id: ++pautaSeq, carregando: false }, src);
        PAUTA_ITENS.push(novo);
      });
      renderizaPauta();
    } catch (err) {
      alert('Falha ao importar: ' + (err.message || 'arquivo inválido'));
    }
  };
  leitor.onerror = () => alert('Não foi possível ler o arquivo.');
  leitor.readAsText(arquivo);
}

function imprimirPauta() {
  const win = window.open('', '_blank');
  if (!win) return;

  function ordenarComissoesPauta(lista) {
    const sigla = c => String(c).split(/[\s(]/)[0].trim();
    return (lista || []).slice().sort((a, b) => {
      const sa = sigla(a), sb = sigla(b);
      const rank = x => x === 'CCJR' ? 0 : x === 'CFOP' ? 2 : 1;
      const ra = rank(sa), rb = rank(sb);
      if (ra !== rb) return ra - rb;
      return sa.localeCompare(sb);
    });
  }

  // Determina as comissões pendentes (sem "- OK") de um item
  function pendentes(item) {
    const lista = [];
    for (const c of (item.comissoes || [])) {
      const sigla = String(c).split(/[\s(]/)[0].trim();
      if (!sigla) continue;
      if (!/\bOK\b/.test(c)) lista.push(sigla);
    }
    return lista;
  }

  function ordenarProposicoesPauta(itens) {
    return (itens || []).slice().sort((a, b) => {
      const sa = String(a.sigla || '').toUpperCase();
      const sb = String(b.sigla || '').toUpperCase();
      if (sa !== sb) return sa.localeCompare(sb);
      const aa = parseInt(a.ano, 10) || 0;
      const ab = parseInt(b.ano, 10) || 0;
      if (aa !== ab) return aa - ab;
      const na = parseInt(a.numero, 10) || 0;
      const nb = parseInt(b.numero, 10) || 0;
      return na - nb;
    });
  }

  // Monta o texto de emendas de um item
  function textoEmendas(item) {
    const partes = [];
    if (item.emendasCount) partes.push('Emendas: ' + item.emendasCount);
    if (item.substitutivosCount) partes.push('Substitutivos: ' + item.substitutivosCount);
    const temParecerEmenda = (item.pareceres || []).some(p => /emenda/i.test(p.resultado || ''));
    const temParecerSubs = (item.pareceres || []).some(p => /substitut/i.test(p.resultado || ''));
    if (!partes.length && !temParecerEmenda && !temParecerSubs) partes.push('Sem emendas de pauta');
    const linhas = partes.slice();
    if (item.emendaAutores && item.emendaAutores.length) {
      linhas.push('Autores: ' + item.emendaAutores.join(', '));
    }
    const parecerEmendas = (item.pareceres || []).filter(p => /emenda/i.test(p.resultado || ''));
    const parecerSubs = (item.pareceres || []).filter(p => /substitut/i.test(p.resultado || ''));
    if (parecerEmendas.length) linhas.push('Emenda citada em parecer: ' + parecerEmendas.map(p => p.comissao).join(', '));
    if (parecerSubs.length) linhas.push('Substitutivo citado em parecer: ' + parecerSubs.map(p => p.comissao).join(', '));
    return linhas.join('; ');
  }

  // Agrupa itens por conjunto de comissões pendentes
  const grupos = new Map();
  for (const item of PAUTA_ITENS) {
    const pens = ordenarComissoesPauta(pendentes(item));
    const chave = pens.length ? pens.join(', ') : 'Itens já analisados por todas as comissões';
    if (!grupos.has(chave)) grupos.set(chave, { comissoes: pens.slice(), itens: [] });
    grupos.get(chave).itens.push(item);
  }

  let corpo = '';
  const gruposOrdenados = [...grupos.values()].sort((a, b) => {
    const na = a.comissoes.length, nb = b.comissoes.length;
    if (na !== nb) return nb - na; // 4, 3, 2, 1
    if (na === 0) return 0;
    const merito = g => (g.comissoes.find(s => s !== 'CCJR' && s !== 'CFOP') || g.comissoes[0] || '').toLowerCase();
    return merito(a).localeCompare(merito(b));
  });
  for (const grupo of gruposOrdenados) {
    const cabecalhoComissoes = grupo.comissoes.length ? grupo.comissoes.join(', ') : '—';
    const tituloReuniao = grupo.comissoes.length <= 1 ? 'Reunião extraordinária: ' : 'Reunião conjunta: ';
    corpo += '<div class="reuniao-bloco"><h2>' + tituloReuniao + escapeHtml(cabecalhoComissoes) + '</h2>';
    corpo += '<table><colgroup><col style="width:4%"><col style="width:10%"><col style="width:12%"><col style="width:25%"><col style="width:12%"><col style="width:13%"><col style="width:8%"><col style="width:8%"><col style="width:8%"></colgroup><thead><tr><th>Item</th><th>Proposição</th><th>Autor(es)</th><th>Ementa</th><th>Emendas</th><th>Pareceres</th><th>Relator</th><th>Voto</th><th>Decisão</th></tr></thead><tbody>';
    ordenarProposicoesPauta(grupo.itens).forEach((item, idx) => {
      const autor = escapeHtml(item.autor || '') + (item.autorPartido ? ' (' + escapeHtml(item.autorPartido) + ')' : '') +
        (item.coautores && item.coautores.length ? '<br><small>Coautores: ' + item.coautores.map(c => escapeHtml(c.nome || c) + (c.partido ? ' (' + escapeHtml(c.partido) + ')' : '')).join(', ') + '</small>' : '');
      const pareceres = (item.pareceres || []).map(p => p.comissao + ' - ' + p.resultado).join('; ') || 'Nenhum';
      corpo += '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td>' + escapeHtml(item.entrada) + (item.regime && item.regime !== 'Não informado' ? '<br><small>(' + escapeHtml(item.regime) + ')</small>' : '') + ((item.comissoes || []).some(c => /deliberaç[aã]o conclusiva/i.test(c)) ? '<br><small>(deliberação conclusiva)</small>' : '') + '</td>' +
        '<td>' + autor + '</td>' +
        '<td>' + escapeHtml(item.ementa || '') + '</td>' +
        '<td>' + escapeHtml(textoEmendas(item)) + '</td>' +
        '<td>' + escapeHtml(pareceres) + '</td>' +
        '<td></td><td></td><td></td>' +
      '</tr>';
    });
    corpo += '</tbody></table></div>';
  }

  win.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Pauta de Congresso de Comissões</title><style>@page{size:landscape;margin:12mm}body{font-family:Arial,sans-serif;margin:0}h1{font-size:16px;margin:0 0 8px}h2{font-size:13px;margin:12px 0 6px}table{width:100%;border-collapse:collapse;table-layout:fixed}tr{page-break-inside:avoid}th,td{border:1px solid #999;padding:4px;font-size:9px;vertical-align:top;word-wrap:break-word;overflow-wrap:break-word}th{background:#eee}.reuniao-bloco{page-break-inside:avoid}@media print{button{display:none}}</style></head><body>');
  win.document.write('<h1>Pauta de Congresso de Comissões</h1>');
  win.document.write(corpo);
  win.document.write('</body></html>');
  win.document.close();
  setTimeout(() => win.print(), 300);
}

function inicializa() {
  renderizaContadores();
  renderizaMaisConsultados();
  renderizaAvisos();
  atualizaReunioesConvocadas();
  renderizaManuais('todos');
  if (typeof inicializaRegimento === 'function') inicializaRegimento();
  renderizaLinks();
  renderizaTelefones();
  // Os guias são opcionais: uma falha neles não pode derrubar a navegação.
  if (typeof inicializaGuias === 'function') {
    try {
      inicializaGuias();
    } catch (erro) {
      console.error('Falha ao inicializar os guias:', erro);
    }
  }

  // Entradas nas comissões (dados consolidados pelo script Python).
  if (typeof inicializaEntradas === 'function') {
    try {
      inicializaEntradas();
    } catch (erro) {
      console.error('Falha ao inicializar Entradas:', erro);
    }
  }

  // Saídas nas comissões (dados consolidados pelo script Python).
  if (typeof inicializaSaidas === 'function') {
    try {
      inicializaSaidas();
    } catch (erro) {
      console.error('Falha ao inicializar Saídas:', erro);
    }
  }

  // Saídas Sem Parecer (quadros 5a, 5b e 6; dados consolidados pelo script Python).
  if (typeof inicializaSaidasSemParecer === 'function') {
    try {
      inicializaSaidasSemParecer();
    } catch (erro) {
      console.error('Falha ao inicializar Saídas Sem Parecer:', erro);
    }
  }

  // Reuniões Conjuntas (experimental; dados consolidados pelo script Python).
  if (typeof inicializaReunioesConjuntas === 'function') {
    try {
      inicializaReunioesConjuntas();
    } catch (erro) {
      console.error('Falha ao inicializar Reuniões Conjuntas:', erro);
    }
  }

  // Remanescentes de anos anteriores (dados consolidados pelo script Python).
  if (typeof inicializaRemanescentes === 'function') {
    try {
      inicializaRemanescentes();
    } catch (erro) {
      console.error('Falha ao inicializar Remanescentes:', erro);
    }
  }

  // Na comissão para julgamento (conta feita na intranet a partir dos índices).
  if (typeof inicializaParaJulgamento === 'function') {
    try {
      inicializaParaJulgamento();
    } catch (erro) {
      console.error('Falha ao inicializar Na comissão para julgamento:', erro);
    }
  }

  // Conferência de Pareceres
  const confTexto = document.getElementById('conf-texto-parecer');
  const confContador = document.getElementById('conf-contador');
  if (confTexto && confContador) {
    confTexto.addEventListener('input', () => { confContador.textContent = confTexto.value.length; });
  }
  const btnLimparTexto = document.getElementById('conf-limpar-texto');
  if (btnLimparTexto && confTexto && confContador) {
    btnLimparTexto.addEventListener('click', () => { confTexto.value = ''; confContador.textContent = '0'; });
  }
  const btnLimparTudo = document.getElementById('conf-limpar-tudo');
  if (btnLimparTudo) btnLimparTudo.addEventListener('click', () => {
    const t = document.getElementById('conf-texto-parecer');
    const d = document.getElementById('conf-dados-legis');
    const n = document.getElementById('conf-num-proposicao');
    if (t) t.value = '';
    if (d) d.value = '';
    if (n) n.value = '';
    if (confContador) confContador.textContent = '0';
    const rel = document.getElementById('conf-relatorio');
    if (rel) { rel.hidden = true; rel.innerHTML = ''; }
  });
  const btnExecutar = document.getElementById('conf-executar');
  if (btnExecutar) btnExecutar.addEventListener('click', executarConferencia);

  // Modo Utilidade Pública: seletor
  document.querySelectorAll('.conferencia-modos button[data-modo]').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.conferencia-modos button[data-modo]').forEach(x => x.classList.remove('modo-ativo'));
      b.classList.add('modo-ativo');
      const modo = b.dataset.modo;
      const p = document.getElementById('modo-parecer');
      const u = document.getElementById('modo-utilidade');
      if (p) p.hidden = (modo !== 'parecer');
      if (u) u.hidden = (modo !== 'utilidade');
    });
  });
  // Dropzone
  const dropzone = document.getElementById('conf-dropzone');
  const fileInput = document.getElementById('conf-file-pdf');
  if (dropzone && fileInput) {
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length) {
        for (const f of fileInput.files) if (f.type === 'application/pdf') confPdfsCarregados.push(f);
        renderizaListaPdfs();
      }
    });
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('arrastando-sobre'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('arrastando-sobre'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('arrastando-sobre');
      if (e.dataTransfer && e.dataTransfer.files) {
        for (const f of e.dataTransfer.files) if (f.type === 'application/pdf') confPdfsCarregados.push(f);
        renderizaListaPdfs();
      }
    });
  }
  const btnAuditar = document.getElementById('conf-auditar-pdf');
  if (btnAuditar) btnAuditar.addEventListener('click', auditarPdfsUtilidade);



  // Buscar no Legis (Conferência)
  const btnBuscarLegis = document.getElementById('conf-buscar-legis');
  const inputNumProp = document.getElementById('conf-num-proposicao');
  if (btnBuscarLegis) btnBuscarLegis.addEventListener('click', buscarProposicaoLegis);
  if (inputNumProp) inputNumProp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); buscarProposicaoLegis(); }
  });

  // Assistente Regimental da DAC
  // Aviso discreto se a chave não estiver configurada
  const area = document.getElementById('assistente-resposta');
  if (!obtemChaveGemini()) {
    const textoEl = document.getElementById('assistente-texto');
    if (textoEl) textoEl.textContent = 'Chave da API não configurada. O administrador deve preencher GEMINI_API_KEY em config.js.';
    if (area) area.hidden = false;
  }
  const btnConsultar = document.getElementById('assistente-consultar');
  if (btnConsultar) btnConsultar.addEventListener('click', async () => {
    const perguntaEl = document.getElementById('assistente-pergunta');
    const pergunta = perguntaEl ? perguntaEl.value.trim() : '';
    const area = document.getElementById('assistente-resposta');
    const carregando = document.getElementById('assistente-carregando');
    const fontesEl = document.getElementById('assistente-fontes');
    if (!pergunta) return;
    if (area) area.hidden = false;
    if (carregando) carregando.hidden = false;
    if (fontesEl) fontesEl.innerHTML = '';
    historicoChat.push({ role: 'user', text: pergunta });
    renderizaChat();
    const trechos = buscarTrechosRelevantes(pergunta);
    if (fontesEl) fontesEl.innerHTML = '';
    try {
      const resultado = await consultarGeminiDAC(pergunta, trechos);
      if (carregando) carregando.hidden = true;
      historicoChat.push({ role: 'model', text: resultado.texto });
      renderizaChat();
    } catch (e) {
      if (carregando) carregando.hidden = true;
      historicoChat.push({ role: 'model', text: e.message || 'Erro ao consultar.' });
      renderizaChat();
    }
  });

  const btnNovaConversa = document.getElementById('assistente-nova-conversa');
  if (btnNovaConversa) btnNovaConversa.addEventListener('click', () => {
    historicoChat.length = 0;
    renderizaChat();
    const fontesEl = document.getElementById('assistente-fontes');
    if (fontesEl) fontesEl.innerHTML = '';
  });

  // Botões de edição das listas (Telefones úteis, Links úteis, Despachos Prontos) levam às páginas de edição.
  document.querySelectorAll('[data-editavel]').forEach(botao => {
    botao.addEventListener('click', () => { location.assign(botao.dataset.editavel); });
  });

  // Dados editáveis gravados: mescla nas listas visíveis. As páginas de edição
  // gravam novas listas no servidor (dados-editaveis.json).
  carregaDadosEditaveis().then(dados => {
    if (!dados) return;
    if (dados.telefones) { TELEFONES = dados.telefones; renderizaTelefones(); renderizaContadores(); }
    if (dados.links) { LINKS = dados.links; renderizaLinks(); }
    if (dados.despachos) { EDITAVEIS_DESPACHOS = dados.despachos; if (typeof renderizaDespachos === 'function') renderizaDespachos(); }
  });

  // Navegação por hash (botão voltar funciona via hashchange).
  window.addEventListener('hashchange', aplicarRota);
  document.querySelectorAll('.abas button[data-aba]').forEach(b =>
    b.addEventListener('click', () => { location.hash = b.dataset.aba; }));

  // Chips da aba Relatórios: escolhe o relatório interno sem duplicar renderização.
  document.querySelectorAll('.relatorios-chips [data-relatorio]').forEach(chip =>
    chip.addEventListener('click', () => selecionaRelatorio(chip.dataset.relatorio)));

  // Cartões de acesso rápido levam à aba correspondente.
  document.querySelectorAll('[data-ir-para]').forEach(b =>
    b.addEventListener('click', () => { location.hash = b.dataset.irPara; }));

  // Filtros de manuais (pílulas).
  document.querySelectorAll('.filtros .pilula').forEach(p =>
    p.addEventListener('click', () => {
      document.querySelectorAll('.filtros .pilula').forEach(x => {
        x.classList.toggle('ativo', x === p);
        x.setAttribute('aria-pressed', x === p ? 'true' : 'false');
      });
      renderizaManuais(p.dataset.filtro);
    }));

  // Botões "Copiar" da tabela de telefones (delegação).
  el('tabela-telefones').addEventListener('click', e => {
    const b = e.target.closest('[data-copiar]');
    if (b) copiaTexto(b.dataset.copiar, b);
  });

  // Busca em tempo real.
  el('busca').addEventListener('input', executaBusca);

  // Ao abrir um resultado da busca, limpa o campo para a aba de destino aparecer limpa.
  el('grupos-resultados').addEventListener('click', e => {
    if (e.target.closest('a[href^="#"]')) el('busca').value = '';
  });

  // Pauta de Congresso de Comissões
  const btnAddPauta = document.getElementById('pauta-adicionar');
  if (btnAddPauta) btnAddPauta.addEventListener('click', adicionarPauta);
  const inputPauta = document.getElementById('pauta-input');
  if (inputPauta) inputPauta.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); adicionarPauta(); }
  });
  const btnImprimirPauta = document.getElementById('pauta-imprimir');
  if (btnImprimirPauta) btnImprimirPauta.addEventListener('click', imprimirPauta);
  const btnLimparPauta = document.getElementById('pauta-limpar');
  if (btnLimparPauta) btnLimparPauta.addEventListener('click', () => {
    if (confirm('Limpar toda a pauta?')) { PAUTA_ITENS.length = 0; renderizaPauta(); }
  });
  const btnSalvarPauta = document.getElementById('pauta-salvar');
  if (btnSalvarPauta) btnSalvarPauta.addEventListener('click', exportarPauta);
  const btnAtualizarLegis = document.getElementById('pauta-atualizar-legis');
  if (btnAtualizarLegis) btnAtualizarLegis.addEventListener('click', atualizarPautaDoLegis);
  const btnImportarPauta = document.getElementById('pauta-importar');
  const inputImportarPauta = document.getElementById('pauta-importar-arquivo');
  if (btnImportarPauta && inputImportarPauta) {
    btnImportarPauta.addEventListener('click', () => inputImportarPauta.click());
    inputImportarPauta.addEventListener('change', (e) => {
      const arquivo = e.target.files && e.target.files[0];
      if (arquivo) importarPauta(arquivo);
      e.target.value = '';
    });
  }
  const corpoPauta = document.getElementById('pauta-tabela-corpo');
  if (corpoPauta) corpoPauta.addEventListener('click', e => {
    const btn = e.target.closest('button[data-acao]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const acao = btn.dataset.acao;
    const idx = PAUTA_ITENS.findIndex(x => x.id === id);
    if (idx < 0) return;
    if (acao === 'excluir') { PAUTA_ITENS.splice(idx, 1); renderizaPauta(); }
    if (acao === 'cima' && idx > 0) { [PAUTA_ITENS[idx - 1], PAUTA_ITENS[idx]] = [PAUTA_ITENS[idx], PAUTA_ITENS[idx - 1]]; renderizaPauta(); }
    if (acao === 'baixo' && idx < PAUTA_ITENS.length - 1) { [PAUTA_ITENS[idx], PAUTA_ITENS[idx + 1]] = [PAUTA_ITENS[idx + 1], PAUTA_ITENS[idx]]; renderizaPauta(); }
  });

  aplicarRota();
  mostraRelatorio(relatorioAtivo); // sincroniza chips/painéis após inicialização
}

// Exporta a lógica pura para os testes (node --test); no navegador, ignora.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { normalizaTexto, slugCategoria, filtrarManuais, filtrarPorTexto, montaDespachoTexto, buscarTudo, mostraRelatorio, selecionaRelatorio, extrairPareceresPauta };
}
if (typeof document !== 'undefined') inicializa();
