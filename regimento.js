// ================================================================
// MANUAL REGIMENTAL — renderização (analítico)
// ================================================================

function escR(txt) { return String(txt == null ? '' : txt).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

let estadoRegimento = { termo: '', abertos: {} };

function renderizaRegimento() {
  if (typeof REGIMENTO === 'undefined') return;
  const indice = document.getElementById('regimento-indice-lista');
  const area = document.getElementById('regimento-capitulos');
  if (!indice || !area) return;

  const termo = estadoRegimento.termo.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const capitulos = REGIMENTO.capitulos.map(cap => {
    const secoes = cap.secoes.filter(sec => {
      if (!termo) return true;
      const texto = [sec.titulo, ...sec.paragrafos].join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return texto.includes(termo);
    });
    return { cap, secoes };
  }).filter(c => c.secoes.length > 0);

  // índice
  indice.innerHTML = capitulos.map(({ cap }) => `
    <div class="indice-grupo">
      <p class="indice-rotulo">${escR(cap.titulo)}</p>
      ${cap.secoes.map(sec => `
        <a href="#regimento/${escR(sec.id)}" data-sec="${escR(sec.id)}">${escR(sec.titulo || '(seção)')}</a>
      `).join('')}
    </div>`).join('');

  // conteúdo
  area.innerHTML = capitulos.map(({ cap, secoes }) => `
    <section class="manual-parte" id="cap-${escR(cap.id)}">
      <div class="parte-cabecalho">
        <h3>${escR(cap.titulo)}</h3>
      </div>
      ${secoes.map(sec => `
        <details class="procedimento" id="${escR(sec.id)}" ${estadoRegimento.abertos[sec.id] ? 'open' : ''}>
          <summary><span class="proc-titulo">${escR(sec.titulo || cap.titulo)}</span></summary>
          <div class="proc-corpo">
            ${sec.paragrafos.map(p => `<p>${escR(p)}</p>`).join('')}
          </div>
        </details>
      `).join('')}
    </section>`).join('');

  // resultado busca
  const res = document.getElementById('regimento-resultado-busca');
  if (res) {
    const total = capitulos.reduce((n, c) => n + c.secoes.length, 0);
    res.textContent = termo ? `${total} seção(ões) encontrada(s) para “${estadoRegimento.termo}”.` : '';
  }
}

function inicializaRegimento() {
  if (typeof document === 'undefined' || typeof REGIMENTO === 'undefined') return;
  const busca = document.getElementById('regimento-busca');
  if (busca) busca.addEventListener('input', () => {
    estadoRegimento.termo = busca.value;
    renderizaRegimento();
  });
  const expandir = document.getElementById('regimento-expandir');
  if (expandir) expandir.addEventListener('click', () => {
    const detalhes = [...document.querySelectorAll('#regimento-capitulos details')];
    const todosAbertos = detalhes.every(d => d.open);
    detalhes.forEach(d => { d.open = !todosAbertos; });
    expandir.textContent = todosAbertos ? 'Expandir tudo' : 'Recolher tudo';
  });
  const indice = document.getElementById('regimento-indice-lista');
  if (indice) indice.addEventListener('click', e => {
    const link = e.target.closest('a[data-sec]');
    if (link) {
      const el = document.getElementById(link.dataset.sec);
      if (el) { el.open = true; estadoRegimento.abertos[link.dataset.sec] = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
  });
  renderizaRegimento();
}

if (typeof module !== 'undefined' && module.exports) { module.exports = { renderizaRegimento }; }
if (typeof document !== 'undefined') { /* init via app.js */ }
