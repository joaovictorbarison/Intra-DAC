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

// Busca em manuais, links e telefones; devolve os três grupos com contagem.
function buscarTudo(termo, dados) {
  const manuais = filtrarPorTexto(dados.MANUAIS, ['titulo', 'categoria', 'passos'], termo);
  const links = filtrarPorTexto(dados.LINKS, ['titulo', 'descricao'], termo);
  const telefones = filtrarPorTexto(dados.TELEFONES, ['setor', 'finalidade', 'ramal'], termo);
  return {
    manuais: { titulo: 'Manuais', itens: manuais },
    links: { titulo: 'Links úteis', itens: links },
    telefones: { titulo: 'Telefones', itens: telefones }
  };
}

/* ---------- Daqui para baixo: DOM e navegação ---------- */

const ABAS_VALIDAS = ['inicio', 'manuais', 'links', 'telefones', 'ferramentas'];
let abaAtual = 'inicio';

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

// Lê o hash da URL e aplica a aba. O botão voltar do navegador usa isto.
function aplicarHash() {
  const nome = (location.hash || '#inicio').slice(1);
  trocaAba(nome);
}

function renderizaContadores() {
  const mapa = { manuais: MANUAIS.length, links: LINKS.length, telefones: TELEFONES.length, ferramentas: document.querySelectorAll('.ferramenta').length };
  document.querySelectorAll('[data-contagem]').forEach(span => {
    span.textContent = mapa[span.dataset.contagem] ?? 0;
  });
}

function renderizaMaisConsultados() {
  el('mais-consultados').innerHTML = MANUAIS.slice(0, 3).map(m =>
    `<li>${escapeHtml(m.titulo)}<span class="meta">${escapeHtml(m.categoria)} · atualizado: ${escapeHtml(m.atualizado)}</span></li>`
  ).join('');
}

function renderizaAvisos() {
  el('avisos-lista').innerHTML = AVISOS.map(a =>
    `<div class="aviso-cartao"><span class="etiqueta">Exemplo</span><strong>${escapeHtml(a.titulo)}</strong><p>${escapeHtml(a.texto)}</p></div>`
  ).join('');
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
    const ehUrl = l.url && l.url !== 'endereço a definir';
    const endereco = ehUrl
      ? `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.url)}</a>`
      : `<code>${escapeHtml(l.url)}</code>`;
    return `<div class="cartao link-cartao"><h3>${escapeHtml(l.titulo)}</h3><p>${escapeHtml(l.descricao)}</p>${endereco}</div>`;
  }).join('');
}

function renderizaTelefones() {
  el('tabela-telefones').querySelector('tbody').innerHTML = TELEFONES.map(t => `
    <tr>
      <td>${escapeHtml(t.setor)}</td>
      <td>${escapeHtml(t.finalidade)}</td>
      <td class="ramal">${escapeHtml(t.ramal)}</td>
      <td><button type="button" class="botao-copiar" data-copiar="${escapeHtml(t.ramal)}">Copiar</button></td>
    </tr>`).join('');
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

// Regenera o despacho em tempo real a partir do formulário.
function montaDespacho() {
  const texto = montaDespachoTexto({
    tipo: el('despacho-tipo').value,
    proposicao: el('despacho-proposicao').value,
    comissao: el('despacho-comissao').value,
    obs: el('despacho-obs').value
  }, new Date());
  el('texto-despacho').textContent = texto;
}

// Enquanto houver texto no campo, mostra resultados agrupados e esconde as abas.
function executaBusca() {
  const campo = el('busca');
  const termo = campo.value.trim();
  const area = el('resultados-busca');
  if (!termo) { aplicarHash(); return; }

  for (const aba of ABAS_VALIDAS) seccionar(aba).hidden = true;
  area.hidden = false;

  const r = buscarTudo(termo, { MANUAIS, LINKS, TELEFONES });
  const total = r.manuais.itens.length + r.links.itens.length + r.telefones.itens.length;

  if (total === 0) {
    el('grupos-resultados').innerHTML =
      `<p class="sem-resultados">Nada encontrado para “${escapeHtml(termo)}”. Tente outra palavra, como “vista”, “Legis” ou “Protocolo”.</p>`;
    return;
  }

  const bloco = (grupo, renderItem) => {
    if (!grupo.itens.length) return '';
    return `<div class="grupo-resultados"><h3>${escapeHtml(grupo.titulo)} (${grupo.itens.length})</h3>${grupo.itens.map(renderItem).join('')}</div>`;
  };

  el('grupos-resultados').innerHTML =
    bloco(r.manuais, m => `<div class="item-resultado">${escapeHtml(m.titulo)}<span class="meta">${escapeHtml(m.categoria)} · ${escapeHtml(m.atualizado)}</span></div>`) +
    bloco(r.links, l => {
      const ehUrl = l.url && l.url !== 'endereço a definir';
      return ehUrl
        ? `<a class="item-resultado" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.titulo)}<span class="meta">${escapeHtml(l.descricao)}</span></a>`
        : `<div class="item-resultado">${escapeHtml(l.titulo)}<span class="meta">${escapeHtml(l.descricao)}</span></div>`;
    }) +
    bloco(r.telefones, t => `<div class="item-resultado">${escapeHtml(t.setor)}<span class="meta">${escapeHtml(t.finalidade)} · Ramal ${escapeHtml(t.ramal)}</span></div>`);
}

// Liga todos os eventos e renderiza o conteúdo inicial.
function inicializa() {
  renderizaContadores();
  renderizaMaisConsultados();
  renderizaAvisos();
  renderizaManuais('todos');
  renderizaLinks();
  renderizaTelefones();
  montaDespacho();

  // Navegação por hash (botão voltar funciona via hashchange).
  window.addEventListener('hashchange', aplicarHash);
  document.querySelectorAll('.abas button[data-aba]').forEach(b =>
    b.addEventListener('click', () => { location.hash = b.dataset.aba; }));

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

  // Despachator: atualiza a cada tecla/alteração e copia sob demanda.
  ['despacho-tipo', 'despacho-comissao', 'despacho-proposicao', 'despacho-obs']
    .forEach(id => el(id).addEventListener('input', montaDespacho));
  el('despacho-tipo').addEventListener('change', montaDespacho);
  el('btn-copiar-despacho').addEventListener('click', e => copiaTexto(el('texto-despacho').textContent, e.currentTarget));

  aplicarHash();
}

// Exporta a lógica pura para os testes (node --test); no navegador, ignora.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { normalizaTexto, slugCategoria, filtrarManuais, filtrarPorTexto, montaDespachoTexto, buscarTudo };
}
if (typeof document !== 'undefined') inicializa();
