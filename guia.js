// ================================================================
// GUIAS DE CONSULTA - checklist de pareceres e manual do secretário
// Este arquivo cuida só das duas páginas novas. O app.js continua
// cuidando das abas, da busca global, dos links e dos telefones.
//
// Lógica pura no topo (testável com node --test); DOM daqui para baixo.
// ================================================================

/* ---------- Utilidades de texto (sem DOM) ---------- */

function escHtml(txt) {
  return String(txt == null ? '' : txt).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function normalizaGuia(txt) {
  return String(txt == null ? '' : txt)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

// Mapa entre o texto normalizado (sem acento) e o texto original.
// Permite destacar o termo buscado sem perder a grafia original.
function mapaNormalizado(texto) {
  let norm = '';
  const mapa = [];
  for (let i = 0; i < texto.length; i++) {
    const base = texto[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (let j = 0; j < base.length; j++) {
      norm += base[j];
      mapa.push(i);
    }
  }
  return { norm, mapa };
}

// Devolve HTML escapado com <mark> no termo encontrado (ignora acento e caixa).
function destacaTexto(texto, termo) {
  const original = String(texto == null ? '' : texto);
  const alvo = normalizaGuia(termo);
  if (!alvo) return escHtml(original);
  const { norm, mapa } = mapaNormalizado(original);
  let saida = '';
  let pos = 0;
  let achado = norm.indexOf(alvo, pos);
  if (achado === -1) return escHtml(original);
  while (achado !== -1) {
    const iniOriginal = mapa[achado];
    const fimOriginal = mapa[achado + alvo.length - 1] + 1;
    saida += escHtml(original.slice(pos, iniOriginal));
    saida += '<mark>' + escHtml(original.slice(iniOriginal, fimOriginal)) + '</mark>';
    pos = fimOriginal;
    achado = norm.indexOf(alvo, pos);
  }
  saida += escHtml(original.slice(pos));
  return saida;
}

function formataDataHoje(hoje) {
  return (hoje || new Date()).toLocaleDateString('pt-BR');
}

/* ---------- Checklist: filtros ---------- */

// Lista achatada: todos os itens com o nome do grupo.
function itensChecklist() {
  return CHECKLIST_PARECERES.grupos.flatMap(grupo =>
    grupo.itens.map(item => Object.assign({}, item, { grupo: grupo.titulo }))
  );
}

function filtraItensChecklist(itens, filtro, termo) {
  let lista = itens;
  if (filtro === 'criticos') lista = lista.filter(i => i.critico);
  const t = normalizaGuia(termo);
  if (t) {
    lista = lista.filter(i =>
      normalizaGuia([i.titulo, i.conferir, i.corrigir, i.nota || '', i.grupo].join(' ')).includes(t)
    );
  }
  return lista;
}

/* ---------- Manual: busca ---------- */

function achataProcedimentos(partes) {
  return partes.flatMap(parte =>
    parte.procedimentos.map(proc => Object.assign({}, proc, {
      parteId: parte.id,
      parteRotulo: parte.rotulo,
      parteTitulo: parte.titulo
    }))
  );
}

function textoProcedimento(proc, mostrarSpl) {
  const blocos = proc.blocos.filter(b => mostrarSpl || b.sistema !== 'spl');
  const partes = [
    proc.titulo,
    proc.resumo,
    proc.quando || '',
    (proc.alertas || []).join(' '),
    (proc.notasGerais || []).join(' '),
    proc.lacuna || ''
  ];
  blocos.forEach(b => {
    partes.push(b.titulo || '');
    partes.push((b.passos || []).join(' '));
    partes.push((b.notas || []).join(' '));
  });
  (proc.modelos || []).forEach(m => partes.push(m.titulo, m.texto));
  return partes.join(' ');
}

// Devolve as partes com os procedimentos que casam com o termo.
function filtraProcedimentos(partes, termo, mostrarSpl) {
  const t = normalizaGuia(termo);
  if (!t) return partes;
  return partes
    .map(parte => Object.assign({}, parte, {
      procedimentos: parte.procedimentos.filter(proc =>
        normalizaGuia(textoProcedimento(proc, mostrarSpl)).includes(t)
      )
    }))
    .filter(parte => parte.procedimentos.length > 0);
}

/* ---------- Modelos de despacho ---------- */

const ROTULOS_CAMPOS = {
  comissao: 'comissão',
  deputado: 'deputado(a)',
  data: 'data',
  complemento: 'complemento',
  observacao: 'observação'
};

// Troca {{campo}} pelo valor; campo vazio vira [rótulo] para orientar o preenchimento.
function preencheModelo(texto, valores) {
  return String(texto || '').replace(/\{\{(\w+)\}\}/g, (marca, chave) => {
    const valor = valores && valores[chave] ? String(valores[chave]).trim() : '';
    return valor || `[${ROTULOS_CAMPOS[chave] || chave}]`;
  });
}

/* ---------- Daqui para baixo: DOM ---------- */

const CHAVE_MANUAL = 'dac.manual.v1';
const CHAVE_DESPACHOS = 'dac.despachos.v1';

let estadoChecklist = { filtro: 'todos', termo: '' };
let estadoManual = { mostrarSpl: true, termo: '', abertos: {} };
let estadoDespachos = { modelo: 'entrada', valores: {} };
let modelosEmail = {};
let observadorManual = null;

function elGuia(id) { return document.getElementById(id); }

function carregaEstado(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return padrao;
    return Object.assign({}, padrao, JSON.parse(bruto));
  } catch (e) {
    return padrao;
  }
}

function salvaEstado(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* modo privado */ }
}

// Guardamos só o que é útil entre visitas: a preferência do SPL e os
// procedimentos que ficaram abertos.
function salvaManual() {
  salvaEstado(CHAVE_MANUAL, {
    mostrarSpl: estadoManual.mostrarSpl,
    abertos: estadoManual.abertos
  });
}

async function copiaTextoGuia(texto, botao, rotuloOriginal) {
  const original = rotuloOriginal || botao.textContent;
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('clipboard indisponível');
    await navigator.clipboard.writeText(texto);
    botao.textContent = 'Copiado!';
  } catch (e) {
    botao.textContent = 'Selecione e copie o texto';
  }
  setTimeout(() => { botao.textContent = original; }, 2500);
}

/* ---------- Checklist: renderização ---------- */

function renderizaChecklist() {
  const visiveis = filtraItensChecklist(itensChecklist(), estadoChecklist.filtro, estadoChecklist.termo);
  const grupos = CHECKLIST_PARECERES.grupos
    .map(grupo => ({ grupo, itens: visiveis.filter(i => i.grupo === grupo.titulo) }))
    .filter(g => g.itens.length);

  if (!grupos.length) {
    elGuia('checklist-grupos').innerHTML =
      '<p class="sem-resultados">Nenhum item corresponde ao filtro ou à busca. Tente “todos” ou outra palavra.</p>';
    return;
  }

  elGuia('checklist-grupos').innerHTML = grupos.map(({ grupo, itens }) => `
    <section class="grupo-checklist" aria-labelledby="grupo-${grupo.id}">
      <div class="grupo-cabecalho">
        <h3 id="grupo-${grupo.id}">${escHtml(grupo.titulo)}</h3>
        <p>${escHtml(grupo.descricao)}</p>
      </div>
      ${itens.map(item => renderizaItemChecklist(item)).join('')}
    </section>
  `).join('');
}

function renderizaItemChecklist(item) {
  const termo = estadoChecklist.termo;
  return `
    <article class="item-checklist" id="${escHtml(item.id)}" data-item="${escHtml(item.id)}">
      <div class="item-cabecalho">
        <div class="item-titulo-linha">
          <span class="item-numero" aria-hidden="true">${item.numero}</span>
          <h4 class="item-titulo">${destacaTexto(item.titulo, termo)}</h4>
        </div>
        <span class="item-selos">
          ${item.critico ? '<span class="selo selo-critico">Atenção</span>' : ''}
        </span>
      </div>
      <div class="item-corpo">
        <p><strong>O que conferir:</strong> ${destacaTexto(item.conferir, termo)}</p>
        <p><strong>Se estiver errado:</strong> ${destacaTexto(item.corrigir, termo)}</p>
        ${item.nota ? `<p class="item-atualizacao"><strong>Atualização:</strong> ${destacaTexto(item.nota, termo)}</p>` : ''}
      </div>
    </article>`;
}

function renderizaReferenciasChecklist() {
  const alvo = elGuia('checklist-referencias');
  if (!alvo) return;
  alvo.innerHTML = `
    <h3>Referências rápidas</h3>
    <div class="grade-referencias">
      ${CHECKLIST_PARECERES.referencias.map(ref => `
        <article class="referencia" id="${escHtml(ref.id)}">
          <h4>${escHtml(ref.titulo)}</h4>
          ${ref.texto ? `<p>${escHtml(ref.texto)}</p>` : ''}
          ${ref.itens ? `<ol>${ref.itens.map(i => `<li>${escHtml(i)}</li>`).join('')}</ol>` : ''}
        </article>`).join('')}
    </div>`;
}

/* ---------- Manual: renderização ---------- */

function renderizaManual() {
  // A página do manual pode não existir em versões enxutas do site.
  if (!elGuia('manual-partes')) return;
  const partes = filtraProcedimentos(MANUAL_SECRETARIO.partes, estadoManual.termo, estadoManual.mostrarSpl);
  const total = partes.reduce((n, p) => n + p.procedimentos.length, 0);
  const resultado = elGuia('manual-resultado-busca');
  if (resultado) {
    resultado.textContent = estadoManual.termo
      ? `${total} ${total === 1 ? 'procedimento encontrado' : 'procedimentos encontrados'} para “${estadoManual.termo}”.`
      : '';
  }

  if (!partes.length) {
    elGuia('manual-partes').innerHTML =
      '<p class="sem-resultados">Nada encontrado. Tente “vista”, “cota”, “ata”, “quórum” ou outro termo.</p>';
    renderizaIndiceManual([]);
    return;
  }

  elGuia('manual-partes').innerHTML = partes.map(parte => `
    <section class="manual-parte" id="parte-${escHtml(parte.id)}" aria-labelledby="titulo-${escHtml(parte.id)}">
      <div class="parte-cabecalho">
        <h3 id="titulo-${escHtml(parte.id)}">${escHtml(parte.titulo)}</h3>
        <p class="parte-resumo">${escHtml(parte.resumo)}</p>
      </div>
      ${parte.procedimentos.map(proc => renderizaProcedimento(proc)).join('')}
    </section>`).join('');

  renderizaIndiceManual(partes);
  observaProcedimentos();
}

function renderizaProcedimento(proc) {
  const termo = estadoManual.termo;
  const aberto = !!estadoManual.abertos[proc.id] || !!termo;
  const sistemas = [...new Set(proc.blocos.map(b => b.sistema))];

  return `
    <details class="procedimento" id="${escHtml(proc.id)}" data-proc="${escHtml(proc.id)}" ${aberto ? 'open' : ''}>
      <summary>
        <span class="proc-numero">${escHtml(proc.numero)}</span>
        <span class="proc-titulo">${destacaTexto(proc.titulo, termo)}</span>
        <span class="proc-selos">
          ${sistemas.map(s => {
            const info = SISTEMAS_MANUAL[s] || { nome: s, estado: 'atual' };
            return `<span class="selo selo-sistema ${info.estado === 'descontinuado' ? 'selo-descontinuado' : ''}">${escHtml(info.nome)}</span>`;
          }).join('')}
        </span>
      </summary>
      <div class="proc-corpo">
        <p class="proc-resumo">${destacaTexto(proc.resumo, termo)}</p>
        ${proc.quando ? `<p class="proc-quando"><strong>Quando usar:</strong> ${destacaTexto(proc.quando, termo)}</p>` : ''}
        ${proc.alertas && proc.alertas.length ? `<div class="alerta-procedimento"><strong>Atenção</strong><ul>${proc.alertas.map(a => `<li>${destacaTexto(a, termo)}</li>`).join('')}</ul></div>` : ''}
        ${proc.lacuna ? `<p class="lacuna-legis"><span class="selo selo-lacuna">Lacuna a preencher</span> ${destacaTexto(proc.lacuna, termo)}</p>` : ''}
        ${proc.blocos.filter(b => estadoManual.mostrarSpl || b.sistema !== 'spl')
          .slice()
          .sort((a, b) => (a.sistema === 'spl' ? 1 : 0) - (b.sistema === 'spl' ? 1 : 0))
          .map(bloco => renderizaBlocoSistema(bloco, termo)).join('')}
        ${proc.notasGerais && proc.notasGerais.length ? `<div class="notas-gerais"><h4>Observações</h4><ul>${proc.notasGerais.map(n => `<li>${destacaTexto(n, termo)}</li>`).join('')}</ul></div>` : ''}
        ${proc.modelos && proc.modelos.length ? `<div class="modelos-procedimento"><h4>Modelos prontos</h4>${proc.modelos.map(m => renderizaModeloEmail(proc, m)).join('')}</div>` : ''}
      </div>
    </details>`;
}

function renderizaBlocoSistema(bloco, termo) {
  const info = SISTEMAS_MANUAL[bloco.sistema] || { nome: bloco.sistema, estado: 'atual' };
  const descontinuado = info.estado === 'descontinuado';
  return `
    <div class="bloco-sistema${descontinuado ? ' bloco-descontinuado' : ''}">
      <div class="bloco-cabecalho">
        <h4>
          <span class="selo ${descontinuado ? 'selo-descontinuado' : 'selo-atual'}">${escHtml(info.nome)}</span>
          ${bloco.titulo ? `<span class="bloco-titulo">${destacaTexto(bloco.titulo, termo)}</span>` : ''}
        </h4>
        ${descontinuado ? '<span class="aviso-descontinuado">Substituído pelo Legis</span>' : ''}
      </div>
      <ol class="passos">
        ${bloco.passos.map(passo => `<li>${destacaTexto(passo, termo)}</li>`).join('')}
      </ol>
      ${bloco.notas && bloco.notas.length ? `<ul class="notas-sistema">${bloco.notas.map(n => `<li>${destacaTexto(n, termo)}</li>`).join('')}</ul>` : ''}
    </div>`;
}

function renderizaModeloEmail(proc, modelo) {
  modelosEmail[`${proc.id}/${modelo.id}`] = modelo.texto;
  return `
    <div class="modelo-email">
      <div class="modelo-cabecalho">
        <strong>${escHtml(modelo.titulo)}</strong>
        <button type="button" class="botao" data-copiar-modelo="${escHtml(proc.id)}/${escHtml(modelo.id)}">Copiar modelo</button>
      </div>
      <pre>${escHtml(modelo.texto)}</pre>
    </div>`;
}

function renderizaIndiceManual(partes) {
  const alvo = elGuia('manual-indice-lista');
  if (!alvo) return;
  alvo.innerHTML = partes.map(parte => `
    <div class="indice-grupo">
      <p class="indice-rotulo">${escHtml(parte.rotulo)}</p>
      ${parte.procedimentos.map(proc => `
        <a href="#passo-a-passo/${escHtml(proc.id)}" data-proc="${escHtml(proc.id)}">
          ${escHtml(proc.numero)}. ${escHtml(proc.titulo)}
        </a>`).join('')}
    </div>`).join('');
}

function observaProcedimentos() {
  if (typeof IntersectionObserver === 'undefined') return;
  if (observadorManual) observadorManual.disconnect();
  observadorManual = new IntersectionObserver(entradas => {
    entradas.forEach(entrada => {
      if (!entrada.isIntersecting) return;
      const id = entrada.target.dataset.proc;
      document.querySelectorAll('#manual-indice-lista a').forEach(a =>
        a.classList.toggle('ativo', a.dataset.proc === id));
    });
  }, { rootMargin: '-15% 0px -75% 0px', threshold: 0 });
  document.querySelectorAll('#manual-partes .procedimento').forEach(p => observadorManual.observe(p));
}

function aoMudarManual(evento) {
  const alvo = evento.target;
  if (alvo.matches('[data-copiar-modelo]')) {
    const texto = modelosEmail[alvo.dataset.copiarModelo] || '';
    copiaTextoGuia(texto, alvo);
  }
}

// O navegador rola para o fragmento só depois do hashchange e, quando o alvo
// acabou de ser renderizado, essa rolagem pode voltar ao topo. Repetimos a
// rolagem no próximo quadro e após 80 ms para o alvo ficar no lugar certo.
function rolaParaElemento(el, bloco) {
  if (!el) return;
  const opcoes = { behavior: 'auto', block: bloco || 'start' };
  el.scrollIntoView(opcoes);
  requestAnimationFrame(() => el.scrollIntoView(opcoes));
  setTimeout(() => el.scrollIntoView(opcoes), 80);
}

function abreProcedimento(id, suave) {
  const proc = document.getElementById(id);
  if (!proc) return;
  proc.open = true;
  estadoManual.abertos[id] = true;
  if (suave === false) rolaParaElemento(proc, 'start');
  else proc.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelectorAll('#manual-indice-lista a').forEach(a =>
    a.classList.toggle('ativo', a.dataset.proc === id));
}

/* ---------- Modelos de despacho ---------- */

// A lista de modelos de despacho pode ter uma cópia gravada em
// dados-editaveis.json (página “Despachos Prontos” > Editar despachos prontos);
// nesse caso `listaDespachos()` devolve essa cópia. Sem cópia gravada, devolve
// os modelos base de dados-manual.js.
let EDITAVEIS_DESPACHOS = null;

function listaDespachos() {
  return EDITAVEIS_DESPACHOS || MODELOS_DESPACHO;
}

function renderizaDespachos() {
  const select = elGuia('despacho-modelo');
  if (!select) return;
  const modeloAnterior = select.value;
  select.innerHTML = listaDespachos().map(m =>
    `<option value="${escHtml(m.id)}" ${m.id === estadoDespachos.modelo ? 'selected' : ''}>${escHtml(m.titulo)}</option>`
  ).join('');
  // Ao voltar para a aba, preserva o texto que o usuário editou à mão.
  const preview = elGuia('despacho-preview-texto');
  if (!preview || !preview.value || modeloAnterior !== estadoDespachos.modelo) atualizaDespachos();
}

function modeloAtual() {
  const lista = listaDespachos();
  return lista.find(m => m.id === estadoDespachos.modelo) || lista[0];
}

function atualizaDespachos() {
  const modelo = modeloAtual();
  if (!modelo) return; // lista editável vazia: nada para atualizar
  const campos = modelo.campos || [];
  document.querySelectorAll('.campo[data-despacho-campo]').forEach(div => {
    div.hidden = !campos.includes(div.dataset.despachoCampo);
  });
  const quando = elGuia('despacho-quando');
  if (quando) quando.textContent = modelo.quando || '';
  const texto = preencheModelo(modelo.texto, estadoDespachos.valores);
  const preview = elGuia('despacho-preview-texto');
  if (preview) preview.value = texto;
  salvaEstado(CHAVE_DESPACHOS, estadoDespachos);
}

function aoMudarDespacho(evento) {
  const alvo = evento.target;
  if (alvo.id === 'despacho-modelo') {
    estadoDespachos.modelo = alvo.value;
    atualizaDespachos();
    return;
  }
  if (alvo.matches('[data-despacho-campo]')) {
    estadoDespachos.valores[alvo.dataset.despachoCampo] = alvo.value;
    atualizaDespachos();
  }
}

/* ---------- Ligações de eventos ---------- */

function ligaEventosChecklist() {
  document.querySelectorAll('.filtros-checklist .pilula').forEach(botao => {
    botao.addEventListener('click', () => {
      document.querySelectorAll('.filtros-checklist .pilula').forEach(b => {
        b.classList.toggle('ativo', b === botao);
        b.setAttribute('aria-pressed', b === botao ? 'true' : 'false');
      });
      estadoChecklist.filtro = botao.dataset.filtroChecklist;
      renderizaChecklist();
    });
  });

  const busca = elGuia('checklist-busca');
  if (busca) busca.addEventListener('input', () => {
    estadoChecklist.termo = busca.value;
    renderizaChecklist();
  });

  const imprimir = elGuia('checklist-imprimir');
  if (imprimir) imprimir.addEventListener('click', () => window.print());
}

function ligaEventosManual() {
  const area = elGuia('manual-partes');
  if (area) {
    area.addEventListener('click', aoMudarManual);
    area.addEventListener('toggle', evento => {
      const detalhe = evento.target;
      if (detalhe.classList && detalhe.classList.contains('procedimento')) {
        estadoManual.abertos[detalhe.id] = detalhe.open;
        salvaManual();
      }
    }, true);
  }

  const busca = elGuia('manual-busca');
  if (busca) busca.addEventListener('input', () => {
    estadoManual.termo = busca.value;
    renderizaManual();
  });

  const mostrarSpl = elGuia('manual-mostrar-spl');
  if (mostrarSpl) {
    mostrarSpl.checked = estadoManual.mostrarSpl;
    mostrarSpl.addEventListener('change', () => {
      estadoManual.mostrarSpl = mostrarSpl.checked;
      salvaManual();
      renderizaManual();
    });
  }

  const expandir = elGuia('manual-expandir');
  if (expandir) expandir.addEventListener('click', () => {
    const detalhes = [...document.querySelectorAll('#manual-partes .procedimento')];
    const todosAbertos = detalhes.every(d => d.open);
    detalhes.forEach(d => { d.open = !todosAbertos; estadoManual.abertos[d.id] = !todosAbertos; });
    salvaManual();
    expandir.textContent = todosAbertos ? 'Expandir tudo' : 'Recolher tudo';
  });

  const indice = elGuia('manual-indice-lista');
  if (indice) indice.addEventListener('click', evento => {
    const link = evento.target.closest('a[data-proc]');
    if (link) abreProcedimento(link.dataset.proc);
  });
}

function ligaEventosDespachos() {
  const select = elGuia('despacho-modelo');
  if (select) select.addEventListener('change', aoMudarDespacho);
  const form = document.querySelector('.despacho-form');
  if (form) form.addEventListener('input', aoMudarDespacho);
  const copiar = elGuia('despacho-copiar');
  if (copiar) copiar.addEventListener('click', () => {
    const preview = elGuia('despacho-preview-texto');
    copiaTextoGuia(preview ? preview.value : '', copiar);
  });
  const limpar = elGuia('despacho-limpar');
  if (limpar) limpar.addEventListener('click', () => {
    estadoDespachos.valores = {};
    document.querySelectorAll('[data-despacho-campo]').forEach(c => { c.value = ''; });
    const data = document.querySelector('[data-despacho-campo="data"]');
    if (data) data.value = formataDataHoje();
    estadoDespachos.valores.data = data ? data.value : '';
    atualizaDespachos();
  });
}

/* ---------- Integração com a busca global e com o hash ---------- */

function obtemDadosBuscaGuias() {
  return {
    CHECKLIST_BUSCA: itensChecklist().map(i => ({
      id: i.id,
      titulo: i.titulo,
      grupo: i.grupo,
      texto: [i.titulo, i.conferir, i.corrigir, i.nota || '', i.grupo].join(' ')
    })),
    MANUAL_BUSCA: achataProcedimentos(MANUAL_SECRETARIO.partes).map(p => ({
      id: p.id,
      titulo: p.titulo,
      grupo: p.parteTitulo,
      texto: textoProcedimento(p, true)
    }))
  };
}

// Chamado pelo app.js quando o hash tem uma âncora: #checklist/item-5
function irParaAncoraGuia(aba, ancora) {
  if (!ancora) return;
  if (aba === 'checklist') {
    estadoChecklist.filtro = 'todos';
    estadoChecklist.termo = '';
    const busca = elGuia('checklist-busca');
    if (busca) busca.value = '';
    document.querySelectorAll('.filtros-checklist .pilula').forEach(b => {
      b.classList.toggle('ativo', b.dataset.filtroChecklist === 'todos');
      b.setAttribute('aria-pressed', b.dataset.filtroChecklist === 'todos' ? 'true' : 'false');
    });
    renderizaChecklist();
    const item = document.getElementById(ancora);
    if (!item) return;
    rolaParaElemento(item, 'center');
    item.classList.add('ancora-destacada');
    setTimeout(() => item.classList.remove('ancora-destacada'), 2400);
    return;
  }
  if (aba === 'passo-a-passo') {
    if (ancora === 'modelos-despacho') {
      rolaParaElemento(elGuia('manual-despachos'), 'start');
      return;
    }
    estadoManual.termo = '';
    const busca = elGuia('manual-busca');
    if (busca) busca.value = '';
    renderizaManual();
    abreProcedimento(ancora, false);
  }
}

function inicializaGuias() {
  if (typeof document === 'undefined') return;

  // Com âncora no endereço, controlamos a rolagem para o item abrir no lugar certo.
  if (location.hash.includes('/') && window.history && 'scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }

  estadoManual = carregaEstado(CHAVE_MANUAL, estadoManual);
  estadoDespachos = carregaEstado(CHAVE_DESPACHOS, estadoDespachos);

  // A busca do manual começa vazia: um termo salvo esconderia procedimentos
  // ao voltar para a página, inclusive ao abrir um link direto.
  estadoManual.termo = '';
  const buscaManual = elGuia('manual-busca');
  if (buscaManual) buscaManual.value = '';

  renderizaChecklist();
  renderizaReferenciasChecklist();
  renderizaManual();
  renderizaDespachos();
  ligaEventosChecklist();
  ligaEventosManual();
  ligaEventosDespachos();

  // Data de hoje como padrão dos despachos, se ainda não houver.
  const data = document.querySelector('[data-despacho-campo="data"]');
  if (data && !data.value) {
    data.value = formataDataHoje();
    estadoDespachos.valores.data = data.value;
    atualizaDespachos();
  }
  document.querySelectorAll('[data-despacho-campo]').forEach(campo => {
    if (estadoDespachos.valores[campo.dataset.despachoCampo] != null) {
      campo.value = estadoDespachos.valores[campo.dataset.despachoCampo];
    }
  });
  atualizaDespachos();
}

/* ---------- Exporta a lógica pura para os testes ---------- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    escHtml,
    normalizaGuia,
    destacaTexto,
    formataDataHoje,
    itensChecklist,
    filtraItensChecklist,
    achataProcedimentos,
    filtraProcedimentos,
    preencheModelo
  };
}
