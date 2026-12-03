// ================================================================
// RELATÓRIO ANUAL DAS COMISSÕES — lógica e interface
// A parte pura (classificação, detecção, cálculo e CSV) fica no
// começo e é exportada para os testes. A parte de DOM começa depois.
// ================================================================

const REL_DADOS = (typeof module !== 'undefined' && module.exports)
  ? require('./dados-relatorio.js')
  : {
      RELATORIO_LEGIS_BASE,
      RELATORIO_LINHAS,
      RELATORIO_LINHAS_POR_ID,
      RELATORIO_SUBTIPOS_PROCESSO,
      RELATORIO_EXCECOES,
      RELATORIO_EXCECOES_POR_ID,
      RELATORIO_CATEGORIAS_PL,
      RELATORIO_ESPECIES,
      RELATORIO_TIPOS_LEGIS,
      RELATORIO_COMISSOES_RESERVA,
      RELATORIO_ANO_PADRAO,
      RELATORIO_DATA_BASE_PADRAO,
      RELATORIO_VERSAO_ESQUEMA
    };

const REL_LINHAS = REL_DADOS.RELATORIO_LINHAS;
const REL_LINHAS_POR_ID = REL_DADOS.RELATORIO_LINHAS_POR_ID;
const REL_SUBTIPOS_PROCESSO = REL_DADOS.RELATORIO_SUBTIPOS_PROCESSO;
const REL_EXCECOES = REL_DADOS.RELATORIO_EXCECOES;
const REL_EXCECOES_POR_ID = REL_DADOS.RELATORIO_EXCECOES_POR_ID;
const REL_CATEGORIAS_PL = REL_DADOS.RELATORIO_CATEGORIAS_PL;
const REL_TIPOS_LEGIS = REL_DADOS.RELATORIO_TIPOS_LEGIS;

/* ---------- Utilidades de texto e data ---------- */

function relNormaliza(txt) {
  return String(txt == null ? '' : txt)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function relEscapaHtml(txt) {
  return String(txt == null ? '' : txt).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function relDataISO(valor) {
  if (valor instanceof Date && !isNaN(valor)) {
    const ano = valor.getFullYear();
    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }
  const texto = String(valor == null ? '' : valor).trim();
  if (!texto) return '';
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = texto.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  return '';
}

function relFormataData(valor) {
  const iso = relDataISO(valor);
  if (!iso) return '';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

function relHojeISO() {
  return relDataISO(new Date());
}

// Um evento anterior à data-base já está refletido nos remanescentes.
// Ele continua visível no detalhe, mas não entra nos quadros.
function relEventoForaDataBase(rel, evento) {
  const data = relDataISO(evento && evento.data);
  const dataBase = relDataISO(rel && rel.dataBase);
  return Boolean(data && dataBase && data < dataBase);
}

function relUid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function relChaveItem(item) {
  if (!item) return '';
  if (item.chave) return item.chave;
  return `${item.sigla || ''} ${item.numero || ''}/${item.ano || ''}`.trim();
}

function relParseProposicao(texto) {
  const bruto = String(texto == null ? '' : texto).trim();
  const m = bruto.match(/^([A-Za-zÀ-ÿ\.]+)\s*(\d+)\s*[\/\-]\s*(\d{4})$/);
  if (!m) return null;
  let sigla = m[1].toUpperCase().replace(/\./g, '').trim();
  if (sigla === 'MOCAO' || sigla === 'MOC') sigla = 'MOÇÃO';
  return { sigla, numero: Number(m[2]), ano: Number(m[3]), texto: `${sigla} ${Number(m[2])}/${m[3]}` };
}

function relSiglaDoTipo(tipo, idTipoProcesso) {
  if (idTipoProcesso && REL_TIPOS_LEGIS[idTipoProcesso]) return REL_TIPOS_LEGIS[idTipoProcesso].sigla;
  const n = relNormaliza(tipo);
  if (!n) return '';
  if (n === 'projeto de lei') return 'PL';
  if (n === 'projeto de lei complementar') return 'PLC';
  if (n === 'projeto de resolucao') return 'PR';
  if (n === 'proposta de emenda a constituicao') return 'PEC';
  if (n === 'projeto de decreto legislativo') return 'PDL';
  if (n === 'mocao' || n === 'moção') return 'MOÇÃO';
  if (n === 'processo de contrato' || n === 'contrato') return 'CONTRATO';
  if (n === 'processo de contas' || n === 'contas') return 'CONTAS';
  if (n === 'processo legislativo (rgl)' || n === 'processo legislativo' || n === 'rgl' || n === 'processo') return 'RGL';
  if (n === 'processo cfc' || n === 'cfc') return 'CFC';
  if (n === 'redacao final') return 'REDACAO_FINAL';
  return tipo ? String(tipo).toUpperCase() : '';
}

function relChaveEspecie(sigla) {
  const n = relNormaliza(sigla).replace(/[^a-z0-9]+/g, '');
  if (!n) return '';
  if (n === 'pl' || n === 'projetodelei') return 'PL';
  if (n === 'plc' || n === 'projetodeleicomplementar') return 'PLC';
  if (n === 'pr' || n === 'projetoderesolucao') return 'PR';
  if (n === 'pec' || n === 'propostadeemendaaconstituicao') return 'PEC';
  if (n === 'pdl' || n === 'projetodedecretolegislativo') return 'PDL';
  if (n === 'mocao' || n === 'moc') return 'MOCAO';
  if (n === 'processo') return 'PROCESSO';
  if (n === 'contrato' || n === 'processodecontrato') return 'CONTRATO';
  if (n === 'contas' || n === 'processodecontas') return 'CONTAS';
  if (n === 'rgl' || n === 'processolegislativorgl' || n === 'processolegislativo') return 'RGL';
  if (n === 'cfc' || n === 'processocfc') return 'CFC';
  if (n === 'redacaofinal') return 'REDACAO_FINAL';
  return n.toUpperCase();
}

function relLinhaPorEspecie(sigla) {
  const chave = relChaveEspecie(sigla);
  const especie = REL_DADOS.RELATORIO_ESPECIES[chave];
  if (!especie) return '';
  return especie.linhaBase || especie.linha || '';
}

function relSubtipoProcesso(item) {
  if (!item) return '';
  const id = Number(item.idTipoProcesso || 0);
  if (id) {
    const porId = REL_SUBTIPOS_PROCESSO.find(s => s.idTipoProcesso === id);
    if (porId) return porId.id;
  }
  const textos = [item.subtipoProcesso, item.tipoProcesso, item.sigla, item.chave]
    .map(relNormaliza)
    .filter(Boolean);
  for (const sub of REL_SUBTIPOS_PROCESSO) {
    if (textos.some(t => sub.nomes.some(nome => t === nome))) return sub.id;
  }
  for (const sub of REL_SUBTIPOS_PROCESSO) {
    if (textos.some(t => sub.nomes.some(nome => nome.length > 8 && t.includes(nome)))) return sub.id;
  }
  return '';
}

/* ---------- Classificação dos PLs ---------- */

function relClassificarPL(entrada) {
  const ementa = relNormaliza(entrada && entrada.ementa);
  const tramitacoes = (entrada && entrada.tramitacoes) || [];
  const textoTramitacoes = tramitacoes.map(t => relNormaliza(t.descricao)).join(' ');
  const conclusivo = /deliberacao conclusiva|conclusivamente|conclusiv[oa]/.test(textoTramitacoes);

  let categoria = 'demais';
  let motivoCategoria = 'Nenhuma palavra-chave de categoria encontrada na ementa.';
  for (const cat of REL_CATEGORIAS_PL) {
    if (cat.padroes.some(p => p.test(ementa))) {
      categoria = cat.id;
      motivoCategoria = `Ementa contém sinal de ${cat.rotulo}.`;
      break;
    }
  }

  const regime = conclusivo ? 'Conclusivo' : 'Normal';
  let linhaId;
  if (regime === 'Conclusivo') {
    linhaId = categoria === 'demais' ? 'pl-conclusivo-outros' : `pl-conclusivo-${categoria}`;
  } else {
    linhaId = 'pl-normal-demais';
  }

  return {
    regime,
    categoria,
    conclusivo,
    linhaId,
    motivos: [
      conclusivo
        ? 'Tramitação indica deliberação conclusiva.'
        : 'Tramitação não indica deliberação conclusiva; PL tratado como normal.',
      motivoCategoria
    ]
  };
}

function relLinhaParaItem(item, tramitacoes) {
  if (!item) return '';
  if (item.redacaoFinal) return 'redacao-final';
  if (item.linhaManual && REL_LINHAS_POR_ID[item.linhaManual]) return item.linhaManual;
  if (item.linhaId && REL_LINHAS_POR_ID[item.linhaId]) return item.linhaId;

  const sigla = item.sigla || item.tipoProcesso;
  const chave = relChaveEspecie(sigla);
  if (chave === 'PL') {
    const classificacao = relClassificarPL({ ementa: item.ementa, tramitacoes: tramitacoes || item.tramitacoes || [] });
    return classificacao.linhaId;
  }
  return relLinhaPorEspecie(sigla);
}

/* ---------- Detecção de eventos na tramitação ---------- */

function relComissaoCombina(descricaoNormalizada, comissao) {
  if (!comissao) return false;
  const sigla = relNormaliza(comissao.sigla).replace(/[^a-z0-9]/g, '');
  const nome = relNormaliza(comissao.nome);
  if (sigla && new RegExp(`\\b${sigla}\\b`).test(descricaoNormalizada)) return true;
  if (nome && descricaoNormalizada.includes(nome)) return true;
  return false;
}

const REL_COMISSOES_CONHECIDAS = REL_DADOS.RELATORIO_COMISSOES_RESERVA.concat([
  { sigla: 'CCJ', nome: 'Comissão de Constituição e Justiça' }
]);

function relMencionaAlgumaComissao(descricaoNormalizada) {
  return REL_COMISSOES_CONHECIDAS.some(c => {
    const sigla = relNormaliza(c.sigla).replace(/[^a-z0-9]/g, '');
    if (sigla && new RegExp(`\\b${sigla}\\b`).test(descricaoNormalizada)) return true;
    const nome = relNormaliza(c.nome);
    return Boolean(nome && descricaoNormalizada.includes(nome));
  });
}

function relParecerDeOutraComissao(descricaoNormalizada, comissao) {
  if (relComissaoCombina(descricaoNormalizada, comissao)) return false;
  return relMencionaAlgumaComissao(descricaoNormalizada);
}

function relDetectarEntradas(tramitacoes, comissao) {
  const eventos = [];
  for (const t of tramitacoes || []) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const n = relNormaliza(desc);
    if (!n) continue;
    const data = relDataISO(t.data);

    // Redação final é uma linha própria, qualquer que seja a espécie.
    if (/\bredacao final\b/.test(n) && !/recebido|aprovado|publicado/.test(n)) {
      eventos.push({
        tipo: 'entrada',
        linhaId: 'redacao-final',
        data,
        evidencia: desc,
        descricao: desc,
        chave: `redacao-final|${data}|${n}`
      });
      continue;
    }

    if (!relComissaoCombina(n, comissao)) continue;

    const entrada = /\bentrada na\b/.test(n) || /\breentrada na\b/.test(n) ||
      /\bdistribuido\s*:/.test(n) || /\bredistribuido\s*:/.test(n) ||
      /\bdistribuido a\b/.test(n) || /\bencaminhado a\b/.test(n);
    if (!entrada) continue;

    // "Distribuído ao Relator" não é entrada da comissão.
    if (/distribuido ao (relator|deputado|deputada)/.test(n)) continue;

    eventos.push({
      tipo: 'entrada',
      linhaId: '',
      data,
      evidencia: desc,
      descricao: desc,
      chave: `entrada|${data}|${n}`
    });
  }
  return eventos.filter((ev, idx, arr) => arr.findIndex(x => x.chave === ev.chave) === idx);
}

function relDetectarExcecoes(tramitacoes) {
  const eventos = [];
  for (const t of tramitacoes || []) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const n = relNormaliza(desc);
    if (!n) continue;
    const data = relDataISO(t.data);
    for (const tipo of REL_EXCECOES) {
      if (!tipo.padroes.length) continue;
      if (tipo.id === 'retirada' && /retirada de pauta|retirado de pauta/.test(n)) continue;
      if (tipo.padroes.some(p => p.test(n))) {
        eventos.push({
          tipo: 'excecao',
          motivo: tipo.id,
          data,
          evidencia: desc,
          descricao: desc,
          chave: `excecao|${tipo.id}|${data}|${n}`
        });
        break;
      }
    }
  }
  return eventos.filter((ev, idx, arr) => arr.findIndex(x => x.chave === ev.chave) === idx);
}

function relParecerDaDeliberacao(texto) {
  const n = relNormaliza(texto);
  if (!n) return false;
  if (/concedida vista|vista conjunta|adiad|retirad|prejudicad|sobrestad|nao apreciad/.test(n)) return false;
  return /aprovad[oa] como parecer/.test(n) ||
    /aprovad[oa] o parecer/.test(n) ||
    /aprovada conclusivamente a propositura/.test(n);
}

function relDetectarPareceres(tramitacoes, comissao) {
  const eventos = [];
  for (const t of tramitacoes || []) {
    const desc = String(t.descricao || '').replace(/<[^>]+>/g, '');
    const n = relNormaliza(desc);
    if (!n) continue;
    const data = relDataISO(t.data);
    // Só a decisão da comissão conta. Publicação do parecer e aprovação
    // em plenário não são uma nova decisão da comissão.
    const decisao = /aprovad[oa] como parecer/.test(n) ||
      /aprovada conclusivamente a propositura/.test(n) ||
      (/aprovad[oa] o parecer/.test(n) && relComissaoCombina(n, comissao));
    if (!decisao) continue;
    if (relParecerDeOutraComissao(n, comissao)) continue;
    eventos.push({
      tipo: 'parecer',
      data,
      evidencia: desc,
      descricao: desc,
      chave: `parecer|${data}|${n}`
    });
  }
  return eventos.filter((ev, idx, arr) => arr.findIndex(x => x.chave === ev.chave) === idx);
}

function relExtrairEventosTramitacao(tramitacoes, comissao, item) {
  const linhaItem = item ? relLinhaParaItem(item, tramitacoes) : '';
  const entradas = relDetectarEntradas(tramitacoes, comissao).map(ev => ({
    ...ev,
    linhaId: ev.linhaId || linhaItem
  }));
  const excecoes = relDetectarExcecoes(tramitacoes);
  // Pareceres vêm da pauta das reuniões (fonte oficial da decisão).
  // A tramitação serve para entradas, reentradas, redação final e exceções.
  return [...entradas, ...excecoes];
}

/* ---------- Cálculo dos quadros ---------- */

function relEventosDoRelatorio(rel) {
  const eventos = [];
  for (const item of rel.itens || []) {
    const linhaItem = relLinhaParaItem(item);
    for (const ev of item.eventos || []) {
      if (ev.aceito === false) continue;
      eventos.push({
        ...ev,
        itemId: item.id,
        item,
        linhaId: ev.linhaId && REL_LINHAS_POR_ID[ev.linhaId] ? ev.linhaId : linhaItem,
        subtipoProcesso: ev.subtipoProcesso || (linhaItem === 'processos' ? relSubtipoProcesso(item) : '')
      });
    }
  }
  for (const lancamento of rel.lancamentos || []) {
    eventos.push({
      ...lancamento,
      manual: true,
      linhaId: lancamento.linhaId
    });
  }
  return eventos;
}

function relCalcular(rel) {
  const linhas = REL_LINHAS.map(base => ({
    ...base,
    remanescentes: Number((rel.remanescentes || {})[base.id] || 0),
    entradas: 0,
    pareceres: 0,
    excecoes: 0,
    naComissao: 0,
    excecoesPorTipo: REL_EXCECOES.reduce((mapa, tipo) => { mapa[tipo.id] = 0; return mapa; }, {})
  }));
  const porId = new Map(linhas.map(l => [l.id, l]));
  const eventos = relEventosDoRelatorio(rel).map(ev => ({
    ...ev,
    data: relDataISO(ev.data),
    foraDataBase: relEventoForaDataBase(rel, ev)
  }));

  for (const ev of eventos) {
    if (ev.foraDataBase) continue;
    const linha = porId.get(ev.linhaId);
    if (!linha) continue;
    if (ev.tipo === 'entrada') linha.entradas += 1;
    else if (ev.tipo === 'parecer') linha.pareceres += 1;
    else if (ev.tipo === 'excecao') {
      linha.excecoes += 1;
      const motivo = ev.motivo && linha.excecoesPorTipo[ev.motivo] !== undefined ? ev.motivo : 'outros';
      linha.excecoesPorTipo[motivo] += 1;
    }
  }

  for (const linha of linhas) {
    linha.naComissao = linha.remanescentes + linha.entradas - linha.pareceres - linha.excecoes;
  }

  const grupos = {};
  for (const linha of linhas) {
    if (!linha.grupo) continue;
    if (!grupos[linha.grupo]) {
      grupos[linha.grupo] = {
        id: linha.grupo,
        rotulo: linha.grupoRotulo,
        remanescentes: 0,
        entradas: 0,
        pareceres: 0,
        excecoes: 0,
        naComissao: 0
      };
    }
    const grupo = grupos[linha.grupo];
    grupo.remanescentes += linha.remanescentes;
    grupo.entradas += linha.entradas;
    grupo.pareceres += linha.pareceres;
    grupo.excecoes += linha.excecoes;
    grupo.naComissao += linha.naComissao;
  }

  const processosSubtotais = REL_SUBTIPOS_PROCESSO.map(sub => ({
    ...sub,
    entradas: 0,
    pareceres: 0,
    excecoes: 0,
    naComissao: 0
  }));
  const subtotalPorId = new Map(processosSubtotais.map(s => [s.id, s]));
  for (const ev of eventos) {
    if (ev.foraDataBase) continue;
    if (ev.linhaId !== 'processos') continue;
    const sub = subtotalPorId.get(ev.subtipoProcesso);
    if (!sub) continue;
    if (ev.tipo === 'entrada') sub.entradas += 1;
    else if (ev.tipo === 'parecer') sub.pareceres += 1;
    else if (ev.tipo === 'excecao') sub.excecoes += 1;
  }
  for (const sub of processosSubtotais) {
    sub.naComissao = sub.entradas - sub.pareceres - sub.excecoes;
  }

  const totais = linhas.reduce((acc, linha) => {
    acc.remanescentes += linha.remanescentes;
    acc.entradas += linha.entradas;
    acc.pareceres += linha.pareceres;
    acc.excecoes += linha.excecoes;
    acc.naComissao += linha.naComissao;
    return acc;
  }, { remanescentes: 0, entradas: 0, pareceres: 0, excecoes: 0, naComissao: 0 });

  const excecoesPorTipo = REL_EXCECOES.reduce((acc, tipo) => {
    acc[tipo.id] = linhas.reduce((soma, linha) => soma + (linha.excecoesPorTipo[tipo.id] || 0), 0);
    return acc;
  }, {});

  const alertas = [];
  for (const linha of linhas) {
    if (linha.naComissao < 0) {
      alertas.push({ tipo: 'erro', texto: `${linha.rotulo}: “Na comissão” ficou negativo (${linha.naComissao}). Confira pareceres e exceções.` });
    }
  }
  for (const item of rel.itens || []) {
    const linhaId = relLinhaParaItem(item);
    const eventosItem = (item.eventos || [])
      .filter(ev => ev.aceito !== false)
      .map(ev => ({ ...ev, data: relDataISO(ev.data), foraDataBase: relEventoForaDataBase(rel, ev) }));
    const eventosContados = eventosItem.filter(ev => !ev.foraDataBase);
    const entradas = eventosContados.filter(ev => ev.tipo === 'entrada').length;
    const pareceres = eventosContados.filter(ev => ev.tipo === 'parecer').length;
    const excecoes = eventosContados.filter(ev => ev.tipo === 'excecao').length;
    const abertas = entradas - pareceres - excecoes;
    if (abertas > 1) {
      alertas.push({ tipo: 'aviso', texto: `${relChaveItem(item)}: ${abertas} distribuições abertas ao mesmo tempo. Verifique se há reentrada legítima ou duplicidade.` });
    }
    if (pareceres > entradas && !item.remanescente) {
      alertas.push({ tipo: 'aviso', texto: `${relChaveItem(item)}: há parecer sem entrada correspondente no relatório.` });
    }
    if (!linhaId) {
      alertas.push({ tipo: 'aviso', texto: `${relChaveItem(item)}: espécie não reconhecida; classifique a linha manualmente.` });
    }
    if (item.classificacaoConfirmada === false) {
      alertas.push({ tipo: 'info', texto: `${relChaveItem(item)}: classificação sugerida pelo Legis aguardando confirmação.` });
    }
    const fora = eventosItem.filter(ev => ev.foraDataBase);
    if (fora.length) {
      alertas.push({ tipo: 'info', texto: `${relChaveItem(item)}: ${fora.length} evento(s) anterior(es) à data-base não entram nos quadros; confira os remanescentes.` });
    }
  }

  return { linhas, porId, grupos, totais, excecoesPorTipo, processosSubtotais, eventos, alertas };
}

/* ---------- CSV ---------- */

function relCsvCampo(valor) {
  const texto = String(valor == null ? '' : valor);
  if (/[;"\n\r]/.test(texto)) return `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

function relCsvLinha(campos) {
  return campos.map(relCsvCampo).join(';');
}

function relGerarCSV(rel, calc) {
  const linhas = [];
  linhas.push(relCsvLinha(['Grupo', 'Linha', 'Remanescentes', 'Entradas', 'Pareceres', 'Exceções', 'Na comissão']));
  for (const linha of calc.linhas) {
    linhas.push(relCsvLinha([
      linha.grupoRotulo || '',
      linha.rotulo,
      linha.remanescentes,
      linha.entradas,
      linha.pareceres,
      linha.excecoes,
      linha.naComissao
    ]));
  }
  linhas.push(relCsvLinha([
    '',
    'TOTAL',
    calc.totais.remanescentes,
    calc.totais.entradas,
    calc.totais.pareceres,
    calc.totais.excecoes,
    calc.totais.naComissao
  ]));
  return linhas.join('\r\n');
}

function relGerarCSVExcecoes(rel, calc) {
  const linhas = [];
  linhas.push(relCsvLinha(['Grupo', 'Linha', ...REL_EXCECOES.map(t => t.rotulo), 'Total']));
  for (const linha of calc.linhas) {
    linhas.push(relCsvLinha([
      linha.grupoRotulo || '',
      linha.rotulo,
      ...REL_EXCECOES.map(t => linha.excecoesPorTipo[t.id] || 0),
      linha.excecoes
    ]));
  }
  linhas.push(relCsvLinha([
    '',
    'TOTAL',
    ...REL_EXCECOES.map(t => calc.excecoesPorTipo[t.id] || 0),
    calc.totais.excecoes
  ]));
  return linhas.join('\r\n');
}

function relGerarCSVDetalhado(rel, calc) {
  const linhas = [];
  linhas.push(relCsvLinha(['Data', 'Tipo', 'Linha', 'Proposição', 'Subtipo', 'Motivo', 'Evidência', 'Fonte', 'Contabilizado']));
  for (const ev of calc.eventos) {
    const linha = REL_LINHAS_POR_ID[ev.linhaId];
    const item = ev.item || {};
    linhas.push(relCsvLinha([
      relFormataData(ev.data),
      ev.tipo === 'entrada' ? 'Entrada' : ev.tipo === 'parecer' ? 'Parecer' : 'Exceção',
      linha ? linha.rotulo : '',
      ev.manual ? 'Lançamento manual' : relChaveItem(item),
      ev.subtipoProcesso || '',
      ev.motivo ? (REL_EXCECOES_POR_ID[ev.motivo] || {}).rotulo || ev.motivo : '',
      ev.evidencia || ev.observacao || '',
      ev.fonte || (ev.manual ? 'Manual' : 'Legis'),
      ev.foraDataBase ? 'Não' : 'Sim'
    ]));
  }
  return linhas.join('\r\n');
}

/* ================================================================
   A PARTIR DAQUI: DOM, LEGIS E PERSISTÊNCIA
   ================================================================ */

let relEstado = null;
let relComissoes = REL_DADOS.RELATORIO_COMISSOES_RESERVA.slice();
let relDetalheFiltro = null;
let relSyncRodando = false;

function relEl(id) { return document.getElementById(id); }

function relComissaoSelecionada() {
  const select = relEl('rel-comissao');
  const id = select ? Number(select.value) : 0;
  return relComissoes.find(c => Number(c.id) === id) || relComissoes[0] || null;
}

function relAnoSelecionado() {
  const input = relEl('rel-ano');
  const ano = input ? Number(input.value) : REL_DADOS.RELATORIO_ANO_PADRAO;
  return Number.isFinite(ano) && ano > 1900 ? ano : REL_DADOS.RELATORIO_ANO_PADRAO;
}

function relDataBaseSelecionada() {
  const input = relEl('rel-data-base');
  return relDataISO(input && input.value) || REL_DADOS.RELATORIO_DATA_BASE_PADRAO;
}

function relChaveStorage(rel) {
  const sigla = rel && rel.comissao && rel.comissao.sigla ? rel.comissao.sigla : 'sem-comissao';
  return `intra-dac:relatorio:${sigla}:${rel && rel.ano ? rel.ano : 'sem-ano'}`;
}

function relNovoRelatorio(comissao, ano, dataBase) {
  return {
    versao: REL_DADOS.RELATORIO_VERSAO_ESQUEMA,
    comissao: comissao ? { id: comissao.id, sigla: comissao.sigla, nome: comissao.nome } : null,
    ano,
    dataBase,
    remanescentes: {},
    itens: [],
    lancamentos: [],
    sugestoes: [],
    conferencia: null,
    atualizadoEm: null
  };
}

function relCarregarDoStorage(sigla, ano) {
  try {
    const bruto = localStorage.getItem(`intra-dac:relatorio:${sigla}:${ano}`);
    if (!bruto) return null;
    const dados = JSON.parse(bruto);
    if (!dados || typeof dados !== 'object') return null;
    return {
      ...relNovoRelatorio(null, ano, REL_DADOS.RELATORIO_DATA_BASE_PADRAO),
      ...dados,
      remanescentes: dados.remanescentes || {},
      itens: Array.isArray(dados.itens) ? dados.itens : [],
      lancamentos: Array.isArray(dados.lancamentos) ? dados.lancamentos : [],
      sugestoes: Array.isArray(dados.sugestoes) ? dados.sugestoes : []
    };
  } catch (erro) {
    console.warn('Relatório: falha ao ler o localStorage.', erro);
    return null;
  }
}

function relSalvar(silencioso) {
  if (!relEstado) return;
  relEstado.atualizadoEm = new Date().toISOString();
  try {
    localStorage.setItem(relChaveStorage(relEstado), JSON.stringify(relEstado));
    if (!silencioso) relStatus(`Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`, 'ok');
  } catch (erro) {
    console.error('Relatório: falha ao salvar.', erro);
    relStatus('Não foi possível salvar no navegador. Exporte o JSON para não perder os dados.', 'erro');
  }
}

function relStatus(texto, tipo) {
  const alvo = relEl('rel-status');
  if (!alvo) return;
  alvo.textContent = texto || '';
  alvo.className = `relatorio-status${tipo ? ` relatorio-status-${tipo}` : ''}`;
}

function relBaixarArquivo(nome, conteudo, tipoMime) {
  const blob = new Blob([conteudo], { type: tipoMime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ---------- Legis ---------- */

async function relFetchJSON(url) {
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`Legis respondeu HTTP ${resp.status}.`);
  return resp.json();
}

async function relFetchPaginado(urlBase, tamanho) {
  const size = tamanho || 100;
  let page = 0;
  const saida = [];
  while (page < 60) {
    const separador = urlBase.includes('?') ? '&' : '?';
    const dados = await relFetchJSON(`${urlBase}${separador}page=${page}&size=${size}`);
    const itens = Array.isArray(dados) ? dados : (dados.content || []);
    saida.push(...itens);
    if (Array.isArray(dados) || dados.last === true || itens.length < size) break;
    page += 1;
  }
  return saida;
}

async function relCarregarComissoes() {
  try {
    const lista = await relFetchJSON(`${REL_DADOS.RELATORIO_LEGIS_BASE}/colegiado`);
    const ativos = (Array.isArray(lista) ? lista : [])
      .filter(c => c && c.flAtivo === 'S' && c.sigla)
      .map(c => ({ id: c.id, sigla: c.sigla, nome: c.nome }))
      .sort((a, b) => String(a.sigla).localeCompare(String(b.sigla), 'pt-BR'));
    if (ativos.length) {
      relComissoes = ativos;
      relPreencherSelectComissoes();
    }
  } catch (erro) {
    console.warn('Relatório: não foi possível carregar as comissões do Legis.', erro);
  }
}

async function relBuscarProcesso(sigla, ano, numero) {
  const base = REL_DADOS.RELATORIO_LEGIS_BASE;
  const siglaUrl = encodeURIComponent(sigla);
  const detalhes = await relFetchJSON(`${base}/processo/detalhes/${siglaUrl}/${ano}/${numero}`);
  let tramitacoes = [];
  try {
    tramitacoes = await relFetchPaginado(`${base}/processo/tramitacoes/${siglaUrl}/${ano}/${numero}`, 100);
  } catch (erro) {
    console.warn(`Relatório: sem tramitações para ${sigla} ${numero}/${ano}.`, erro);
  }
  return { detalhes, tramitacoes };
}

async function relBuscarReunioes(idColegiado, ano) {
  const base = REL_DADOS.RELATORIO_LEGIS_BASE;
  const url = `${base}/colegiado/reunioes?idsColegiado=${encodeURIComponent(idColegiado)}&ano=${encodeURIComponent(ano)}&sort=dtReuniao,asc`;
  return relFetchPaginado(url, 100);
}

async function relBuscarPautaReuniao(idReuniao) {
  const base = REL_DADOS.RELATORIO_LEGIS_BASE;
  return relFetchPaginado(`${base}/colegiado/reuniao/${encodeURIComponent(idReuniao)}/pauta`, 100);
}

async function relBuscarFacetasPendentes(idColegiado) {
  const base = REL_DADOS.RELATORIO_LEGIS_BASE;
  const url = `${base}/processo/facetas?listaIdColegiadoAtual=${encodeURIComponent(idColegiado)}`;
  const [proposituras, genericos] = await Promise.all([
    relFetchJSON(`${url}&flPropositura=true`),
    relFetchJSON(`${url}&flPropositura=false`)
  ]);
  return { proposituras, genericos, data: relHojeISO() };
}

/* ---------- Itens e sugestões ---------- */

function relCriarItemDeDetalhes(detalhes, tramitacoes) {
  const idTipoProcesso = Number(detalhes.idTipoProcesso || 0);
  const sigla = relSiglaDoTipo(detalhes.tipoProcesso, idTipoProcesso);
  const numero = Number(detalhes.numeroProcesso || 0);
  const ano = Number(detalhes.anoProcesso || 0);
  const item = {
    id: relUid(),
    idProcesso: detalhes.idProcesso || null,
    idTipoProcesso,
    sigla,
    tipoProcesso: detalhes.tipoProcesso || sigla,
    subtipoProcesso: detalhes.subtipoProcesso || '',
    numero,
    ano,
    chave: detalhes.descricao || `${sigla} ${numero}/${ano}`,
    ementa: detalhes.resumo || '',
    autores: Array.isArray(detalhes.autores)
      ? detalhes.autores.map(a => a && a.nome).filter(Boolean).join(', ')
      : '',
    link: detalhes.idProcesso ? `https://www.al.sp.gov.br/propositura/${detalhes.idProcesso}` : '',
    linhaId: '',
    linhaManual: '',
    classificacaoConfirmada: false,
    remanescente: false,
    eventos: [],
    observacoes: ''
  };
  const classificacao = sigla === 'PL'
    ? relClassificarPL({ ementa: item.ementa, tramitacoes })
    : null;
  item.linhaId = classificacao ? classificacao.linhaId : relLinhaPorEspecie(sigla);
  item.categoria = classificacao ? classificacao.categoria : '';
  item.regime = classificacao ? classificacao.regime : '';
  item.classificacaoConfirmada = sigla !== 'PL';
  return item;
}

function relEncontrarItem(rel, chaveOuId) {
  if (!rel || !chaveOuId) return null;
  return (rel.itens || []).find(item => item.id === chaveOuId || item.chave === chaveOuId || String(item.idProcesso) === String(chaveOuId)) || null;
}

function relMesclarItem(rel, item) {
  const existente = relEncontrarItem(rel, item.idProcesso) || relEncontrarItem(rel, item.chave);
  if (existente) {
    if (!existente.ementa && item.ementa) existente.ementa = item.ementa;
    if (!existente.autores && item.autores) existente.autores = item.autores;
    if (!existente.link && item.link) existente.link = item.link;
    if (!existente.linhaId && item.linhaId) existente.linhaId = item.linhaId;
    if (existente.classificacaoConfirmada === false && existente.sigla && existente.sigla !== 'PL') {
      existente.classificacaoConfirmada = true;
    }
    return existente;
  }
  rel.itens.push(item);
  return item;
}

function relSugestaoExiste(rel, sugestao) {
  return (rel.sugestoes || []).some(s =>
    s.itemId === sugestao.itemId &&
    s.tipo === sugestao.tipo &&
    s.data === sugestao.data &&
    (s.motivo || '') === (sugestao.motivo || '') &&
    (s.linhaId || '') === (sugestao.linhaId || '')
  );
}

function relEventoExiste(item, evento) {
  return (item.eventos || []).some(ev =>
    ev.tipo === evento.tipo &&
    ev.data === evento.data &&
    (ev.linhaId || '') === (evento.linhaId || '') &&
    (ev.motivo || '') === (evento.motivo || '')
  );
}

function relAdicionarSugestao(rel, item, evento, origem) {
  const sugestao = {
    id: relUid(),
    itemId: item.id,
    chave: relChaveItem(item),
    tipo: evento.tipo,
    linhaId: evento.linhaId || item.linhaId || '',
    data: evento.data || '',
    motivo: evento.motivo || '',
    subtipoProcesso: evento.subtipoProcesso || '',
    evidencia: evento.evidencia || evento.observacao || '',
    fonte: origem || 'Legis'
  };
  if (relEventoForaDataBase(rel, sugestao)) return false;
  if (relEventoExiste(item, sugestao)) return false;
  if (relSugestaoExiste(rel, sugestao)) return false;
  rel.sugestoes.push(sugestao);
  return true;
}

function relAceitarSugestao(sugestao) {
  if (!relEstado) return;
  const item = relEncontrarItem(relEstado, sugestao.itemId);
  if (!item) return;
  if (relEventoExiste(item, sugestao)) {
    relEstado.sugestoes = relEstado.sugestoes.filter(s => s.id !== sugestao.id);
    return;
  }
  item.eventos.push({
    id: relUid(),
    tipo: sugestao.tipo,
    linhaId: sugestao.linhaId || item.linhaId,
    data: sugestao.data,
    motivo: sugestao.motivo || '',
    subtipoProcesso: sugestao.subtipoProcesso || '',
    evidencia: sugestao.evidencia || '',
    fonte: sugestao.fonte || 'Legis',
    aceito: true
  });
  relEstado.sugestoes = relEstado.sugestoes.filter(s => s.id !== sugestao.id);
  relSalvar(true);
  relRenderTudo();
}

function relRejeitarSugestao(sugestao) {
  if (!relEstado) return;
  relEstado.sugestoes = relEstado.sugestoes.filter(s => s.id !== sugestao.id);
  relSalvar(true);
  relRenderSugestoes();
}

/* ---------- Sincronização ---------- */

async function relSincronizarPareceres() {
  if (!relEstado || !relEstado.comissao) return;
  const comissao = relEstado.comissao;
  relStatus('Buscando reuniões da comissão no Legis...', 'info');
  const reunioes = await relBuscarReunioes(comissao.id, relEstado.ano);
  const realizadas = reunioes.filter(r => r && r.status && Number(r.status.idStatus) === 3);
  let total = 0;
  let itensNovos = 0;
  let reunioesIgnoradas = 0;
  for (let i = 0; i < realizadas.length; i += 1) {
    const reuniao = realizadas[i];
    const data = relDataISO(reuniao.dtReuniao);
    if (relEstado.dataBase && data && data < relEstado.dataBase) {
      reunioesIgnoradas += 1;
      continue;
    }
    relStatus(`Lendo a pauta da reunião ${i + 1} de ${realizadas.length}...`, 'info');
    let pauta = [];
    try {
      pauta = await relBuscarPautaReuniao(reuniao.idReuniao);
    } catch (erro) {
      console.warn('Relatório: falha ao ler a pauta da reunião.', reuniao.idReuniao, erro);
      continue;
    }
    for (const entrada of pauta) {
      const processo = entrada.processoDadosView;
      if (!processo) continue;
      const status = entrada.status && entrada.status.txNome;
      const statusId = entrada.status && Number(entrada.status.idStatus);
      const deliberacao = entrada.reuniaoItemDeliberacao && entrada.reuniaoItemDeliberacao.txDeliberacao;
      // Só item efetivamente deliberado e com decisão de parecer entra.
      // "Vista", "Adiado" e "Retirado" não são parecer.
      if (statusId !== 2 && relNormaliza(status) !== 'deliberado') continue;
      if (!relParecerDaDeliberacao(deliberacao)) continue;
      const sigla = relSiglaDoTipo(processo.txDescricao, processo.idTipoProcesso);
      if (!relLinhaPorEspecie(sigla)) continue;
      const chave = processo.txDescricao || `${sigla} ${processo.nuTipo}/${processo.nuTipoAno}`;
      const existente = relEncontrarItem(relEstado, processo.idProcesso) || relEncontrarItem(relEstado, chave);
      const item = relMesclarItem(relEstado, {
        id: relUid(),
        idProcesso: processo.idProcesso || null,
        idTipoProcesso: Number(processo.idTipoProcesso || 0),
        sigla,
        tipoProcesso: sigla,
        numero: Number(processo.nuTipo || 0),
        ano: Number(processo.nuTipoAno || 0),
        chave,
        ementa: processo.txEmenta || '',
        autores: processo.txNomeAutores || '',
        link: processo.idProcesso ? `https://www.al.sp.gov.br/propositura/${processo.idProcesso}` : '',
        linhaId: relLinhaPorEspecie(sigla),
        linhaManual: '',
        classificacaoConfirmada: sigla !== 'PL',
        remanescente: false,
        eventos: [],
        observacoes: ''
      });
      if (!existente) itensNovos += 1;
      if (sigla === 'PL' && !item.classificacaoConfirmada) {
        const classificacao = relClassificarPL({ ementa: item.ementa, tramitacoes: [] });
        item.linhaId = classificacao.linhaId;
        item.categoria = classificacao.categoria;
        item.regime = classificacao.regime;
      }
      const evidencia = deliberacao || `Item deliberado na reunião de ${relFormataData(data)}.`;
      if (relAdicionarSugestao(relEstado, item, {
        tipo: 'parecer',
        linhaId: item.linhaId,
        data,
        evidencia
      }, `Reunião de ${relFormataData(data)}`)) total += 1;
    }
  }
  relSalvar(true);
  relRenderTudo();
  const partes = [`${total} sugestão(ões) para revisar`];
  if (itensNovos) partes.push(`${itensNovos} proposição(ões) incluída(s)`);
  if (reunioesIgnoradas) partes.push(`${reunioesIgnoradas} reunião(ões) anterior(es) à data-base ignorada(s)`);
  relStatus(`Sincronização de pareceres concluída: ${partes.join('; ')}.`, total || itensNovos ? 'ok' : 'info');
}

async function relSincronizarItens() {
  if (!relEstado || !relEstado.comissao) return;
  const itens = (relEstado.itens || []).filter(item => item.idProcesso);
  let total = 0;
  for (let i = 0; i < itens.length; i += 1) {
    const item = itens[i];
    relStatus(`Conferindo tramitações de ${relChaveItem(item)} (${i + 1} de ${itens.length})...`, 'info');
    try {
      const sigla = item.sigla || relSiglaDoTipo(item.tipoProcesso, item.idTipoProcesso);
      const { detalhes, tramitacoes } = await relBuscarProcesso(sigla, item.ano, item.numero);
      if (detalhes && detalhes.resumo && !item.ementa) item.ementa = detalhes.resumo;
      const eventos = relExtrairEventosTramitacao(tramitacoes, relEstado.comissao, item);
      for (const evento of eventos) {
        if (relAdicionarSugestao(relEstado, item, evento, 'Tramitação do Legis')) total += 1;
      }
    } catch (erro) {
      console.warn('Relatório: falha ao conferir tramitações.', relChaveItem(item), erro);
    }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  relSalvar(true);
  relRenderTudo();
  relStatus(`Conferência de tramitações concluída: ${total} sugestão(ões) para revisar.`, total ? 'ok' : 'info');
}

async function relSincronizarPendentes() {
  if (!relEstado || !relEstado.comissao) return;
  relStatus('Conferindo processos em análise no Legis...', 'info');
  const facetas = await relBuscarFacetasPendentes(relEstado.comissao.id);
  relEstado.conferencia = facetas;
  relSalvar(true);
  relRenderTudo();
  relStatus('Conferência de pendentes atualizada. Compare com o quadro “Na comissão”.', 'ok');
}

async function relVarrerTramitacoes(inicio, fim) {
  if (!relEstado || !relEstado.comissao) return;
  const comissao = relEstado.comissao;
  const dataInicio = relDataISO(inicio);
  const dataFim = relDataISO(fim);
  if (!dataInicio || !dataFim || dataInicio > dataFim) {
    relStatus('Informe um período válido para a varredura.', 'erro');
    return;
  }
  let dia = dataInicio;
  let totalDias = 0;
  let totalSugestoes = 0;
  const base = REL_DADOS.RELATORIO_LEGIS_BASE;
  while (dia <= dataFim) {
    const dataObj = new Date(`${dia}T12:00:00`);
    const diaSemana = dataObj.getDay();
    if (diaSemana !== 0 && diaSemana !== 6) {
      totalDias += 1;
      relStatus(`Varrendo tramitações de ${relFormataData(dia)}...`, 'info');
      try {
        const notificacoes = await relFetchJSON(`${base}/notificacao/tramitacoes/${dia}`);
        for (const notificacao of (Array.isArray(notificacoes) ? notificacoes : [])) {
          const conteudo = notificacao.conteudo;
          const evento = notificacao.evento;
          if (!conteudo || !evento) continue;
          const sigla = relSiglaDoTipo(conteudo.sigla || conteudo.tipo, null);
          if (!relLinhaPorEspecie(sigla)) continue;
          const descricao = evento.descricao || '';
          const eventos = [
            ...relDetectarEntradas([{ data: dia, descricao }], comissao),
            ...relDetectarExcecoes([{ data: dia, descricao }])
          ];
          if (!eventos.length) continue;
          const item = relMesclarItem(relEstado, {
            id: relUid(),
            idProcesso: notificacao.idProcesso || null,
            idTipoProcesso: 0,
            sigla,
            tipoProcesso: conteudo.tipo || sigla,
            numero: Number(conteudo.numero || 0),
            ano: Number(conteudo.ano || 0),
            chave: conteudo.nome || `${sigla} ${conteudo.numero}/${conteudo.ano}`,
            ementa: conteudo.ementa || '',
            autores: '',
            link: notificacao.idProcesso ? `https://www.al.sp.gov.br/propositura/${notificacao.idProcesso}` : '',
            linhaId: relLinhaPorEspecie(sigla),
            linhaManual: '',
            classificacaoConfirmada: sigla !== 'PL',
            remanescente: false,
            eventos: [],
            observacoes: ''
          });
          for (const ev of eventos) {
            if (relAdicionarSugestao(relEstado, item, ev, `Tramitação de ${relFormataData(dia)}`)) totalSugestoes += 1;
          }
        }
      } catch (erro) {
        console.warn('Relatório: falha na varredura de', dia, erro);
      }
    }
    const proximo = new Date(`${dia}T12:00:00`);
    proximo.setDate(proximo.getDate() + 1);
    dia = relDataISO(proximo);
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  relSalvar(true);
  relRenderTudo();
  relStatus(`Varredura concluída em ${totalDias} dia(s): ${totalSugestoes} sugestão(ões) para revisar.`, totalSugestoes ? 'ok' : 'info');
}

/* ---------- Renderização ---------- */

function relPreencherSelectComissoes() {
  const select = relEl('rel-comissao');
  if (!select) return;
  const atual = select.value;
  select.innerHTML = relComissoes
    .map(c => `<option value="${relEscapaHtml(c.id)}">${relEscapaHtml(c.sigla)} — ${relEscapaHtml(c.nome)}</option>`)
    .join('');
  if (atual && relComissoes.some(c => String(c.id) === String(atual))) select.value = atual;
}

function relPreencherSelectLinhas(select) {
  if (!select) return;
  select.innerHTML = REL_LINHAS
    .map(l => `<option value="${relEscapaHtml(l.id)}">${l.grupoRotulo ? relEscapaHtml(l.grupoRotulo) + ' · ' : ''}${relEscapaHtml(l.rotulo)}</option>`)
    .join('');
}

function relPreencherSelectExcecoes(select) {
  if (!select) return;
  select.innerHTML = REL_EXCECOES
    .map(t => `<option value="${relEscapaHtml(t.id)}">${relEscapaHtml(t.rotulo)}</option>`)
    .join('');
}

function relNumeroBotao(linhaId, campo, valor) {
  const numero = Number(valor || 0);
  return `<button type="button" class="rel-numero${numero < 0 ? ' rel-numero-negativo' : ''}" data-acao="detalhar-numero" data-linha="${relEscapaHtml(linhaId)}" data-campo="${relEscapaHtml(campo)}" title="Ver lançamentos">${numero}</button>`;
}

function relRenderResumo(calc) {
  const alvo = relEl('rel-resumo');
  if (!alvo) return;
  const cartoes = [
    { rotulo: 'Remanescentes', valor: calc.totais.remanescentes, campo: 'remanescentes' },
    { rotulo: 'Entradas', valor: calc.totais.entradas, campo: 'entradas' },
    { rotulo: 'Pareceres', valor: calc.totais.pareceres, campo: 'pareceres' },
    { rotulo: 'Exceções', valor: calc.totais.excecoes, campo: 'excecoes' },
    { rotulo: 'Na comissão', valor: calc.totais.naComissao, campo: 'naComissao', destaque: true }
  ];
  alvo.innerHTML = cartoes.map(c => `
    <div class="rel-cartao${c.destaque ? ' rel-cartao-destaque' : ''}">
      <span class="rel-cartao-rotulo">${relEscapaHtml(c.rotulo)}</span>
      <button type="button" class="rel-cartao-valor rel-numero" data-acao="detalhar-total" data-campo="${c.campo}">${c.valor}</button>
    </div>
  `).join('');
}

function relRenderTabela(calc) {
  const corpo = relEl('rel-corpo');
  if (!corpo) return;
  let html = '';
  let grupoAtual = null;
  for (const linha of calc.linhas) {
    if (linha.grupo && linha.grupo !== grupoAtual) {
      grupoAtual = linha.grupo;
      const grupo = calc.grupos[linha.grupo];
      html += `<tr class="rel-linha-grupo"><th colspan="7">${relEscapaHtml(linha.grupoRotulo)}
        <span>Reman. ${grupo.remanescentes} · Entradas ${grupo.entradas} · Pareceres ${grupo.pareceres} · Exceções ${grupo.excecoes} · Na comissão ${grupo.naComissao}</span></th></tr>`;
    }
    if (!linha.grupo) grupoAtual = null;
    const classe = linha.grupo ? 'rel-linha-filha' : '';
    html += `<tr class="${classe}">
      <th scope="row">${relEscapaHtml(linha.rotulo)}</th>
      <td><input type="number" class="rel-input-remanescente" data-linha="${relEscapaHtml(linha.id)}" value="${linha.remanescentes}" min="0" step="1" aria-label="Remanescentes de ${relEscapaHtml(linha.rotulo)}"></td>
      <td>${relNumeroBotao(linha.id, 'entradas', linha.entradas)}</td>
      <td>${relNumeroBotao(linha.id, 'pareceres', linha.pareceres)}</td>
      <td>${relNumeroBotao(linha.id, 'excecoes', linha.excecoes)}</td>
      <td class="rel-na-comissao">${relNumeroBotao(linha.id, 'naComissao', linha.naComissao)}</td>
      <td><button type="button" class="botao-compacto" data-acao="detalhar-linha" data-linha="${relEscapaHtml(linha.id)}">ver</button></td>
    </tr>`;
    if (linha.id === 'processos') {
      for (const sub of calc.processosSubtotais) {
        html += `<tr class="rel-linha-subtotal">
          <td>↳ ${relEscapaHtml(sub.rotulo)}</td>
          <td></td>
          <td>${sub.entradas}</td>
          <td>${sub.pareceres}</td>
          <td>${sub.excecoes}</td>
          <td>${sub.naComissao}</td>
          <td></td>
        </tr>`;
      }
    }
  }
  html += `<tr class="rel-linha-total">
    <th scope="row">TOTAL</th>
    <td>${calc.totais.remanescentes}</td>
    <td>${calc.totais.entradas}</td>
    <td>${calc.totais.pareceres}</td>
    <td>${calc.totais.excecoes}</td>
    <td>${calc.totais.naComissao}</td>
    <td></td>
  </tr>`;
  corpo.innerHTML = html;
}

function relRenderExcecoes(calc) {
  const corpo = relEl('rel-excecoes-corpo');
  if (!corpo) return;
  let html = '';
  let grupoAtual = null;
  for (const linha of calc.linhas) {
    if (linha.grupo && linha.grupo !== grupoAtual) {
      grupoAtual = linha.grupo;
      const grupo = calc.grupos[linha.grupo];
      html += `<tr class="rel-linha-grupo"><th colspan="${REL_EXCECOES.length + 2}">${relEscapaHtml(linha.grupoRotulo)}
        <span>Total de exceções: ${grupo.excecoes}</span></th></tr>`;
    }
    if (!linha.grupo) grupoAtual = null;
    html += `<tr class="${linha.grupo ? 'rel-linha-filha' : ''}">
      <th scope="row">${relEscapaHtml(linha.rotulo)}</th>
      ${REL_EXCECOES.map(tipo => `<td>${relNumeroBotao(linha.id, `excecao:${tipo.id}`, linha.excecoesPorTipo[tipo.id] || 0)}</td>`).join('')}
      <td class="rel-na-comissao">${relNumeroBotao(linha.id, 'excecoes', linha.excecoes)}</td>
    </tr>`;
  }
  html += `<tr class="rel-linha-total">
    <th scope="row">TOTAL</th>
    ${REL_EXCECOES.map(tipo => `<td>${calc.excecoesPorTipo[tipo.id] || 0}</td>`).join('')}
    <td>${calc.totais.excecoes}</td>
  </tr>`;
  corpo.innerHTML = html;
  relRenderListaExcecoes(calc);
}

function relRenderListaExcecoes(calc) {
  const alvo = relEl('rel-excecoes-lista');
  if (!alvo) return;
  const excecoes = calc.eventos.filter(ev => ev.tipo === 'excecao' && !ev.foraDataBase);
  if (!excecoes.length) {
    alvo.innerHTML = '<p class="rel-vazio">Nenhuma exceção registrada.</p>';
    return;
  }
  alvo.innerHTML = `<h4>Casos registrados</h4><ul class="rel-lista-casos">${excecoes.map(ev => {
    const linha = REL_LINHAS_POR_ID[ev.linhaId];
    const tipo = REL_EXCECOES_POR_ID[ev.motivo] || { rotulo: ev.motivo || 'Outros' };
    return `<li><strong>${relEscapaHtml(ev.manual ? 'Lançamento manual' : relChaveItem(ev.item))}</strong>
      <span>${relEscapaHtml(tipo.rotulo)} · ${relFormataData(ev.data)} · ${relEscapaHtml(linha ? linha.rotulo : '')}</span>
      ${ev.evidencia ? `<small>${relEscapaHtml(ev.evidencia)}</small>` : ''}</li>`;
  }).join('')}</ul>`;
}

function relRenderItens() {
  const alvo = relEl('rel-itens');
  if (!alvo || !relEstado) return;
  const itens = relEstado.itens || [];
  if (!itens.length) {
    alvo.innerHTML = '<p class="rel-vazio">Nenhuma proposição adicionada. Use “Adicionar proposição” ou sincronize com o Legis.</p>';
    return;
  }
  alvo.innerHTML = itens.map(item => {
    const linhaId = relLinhaParaItem(item);
    const eventos = (item.eventos || [])
      .filter(ev => ev.aceito !== false)
      .map(ev => ({ ...ev, foraDataBase: relEventoForaDataBase(relEstado, ev) }));
    const eventosContados = eventos.filter(ev => !ev.foraDataBase);
    const entradas = eventosContados.filter(ev => ev.tipo === 'entrada').length;
    const pareceres = eventosContados.filter(ev => ev.tipo === 'parecer').length;
    const excecoes = eventosContados.filter(ev => ev.tipo === 'excecao').length;
    const foraDataBase = eventos.length - eventosContados.length;
    const status = item.classificacaoConfirmada ? 'Confirmada' : 'Sugerida';
    return `<div class="rel-item" data-item="${relEscapaHtml(item.id)}">
      <div class="rel-item-topo">
        <strong>${relEscapaHtml(relChaveItem(item))}</strong>
        <span class="rel-etiqueta ${item.classificacaoConfirmada ? 'rel-etiqueta-ok' : 'rel-etiqueta-aviso'}">${status}</span>
      </div>
      <p class="rel-item-ementa">${relEscapaHtml(item.ementa || 'Sem ementa carregada.')}</p>
      ${item.autores ? `<p class="rel-item-autores">${relEscapaHtml(item.autores)}</p>` : ''}
      <div class="rel-item-linha">
        <label>Linha do relatório
          <select data-acao="reclassificar" data-item="${relEscapaHtml(item.id)}">
            ${REL_LINHAS.map(l => `<option value="${relEscapaHtml(l.id)}"${l.id === linhaId ? ' selected' : ''}>${l.grupoRotulo ? relEscapaHtml(l.grupoRotulo) + ' · ' : ''}${relEscapaHtml(l.rotulo)}</option>`).join('')}
          </select>
        </label>
        <span class="rel-item-contagem">Entradas ${entradas} · Pareceres ${pareceres} · Exceções ${excecoes}${foraDataBase ? ` · ${foraDataBase} fora da data-base` : ''}</span>
        <span class="rel-item-acoes">
          ${item.link ? `<a class="botao-compacto" href="${relEscapaHtml(item.link)}" target="_blank" rel="noopener">Legis</a>` : ''}
          <button type="button" class="botao-compacto" data-acao="analisar-item" data-item="${relEscapaHtml(item.id)}">Analisar tramitações</button>
          <button type="button" class="botao-compacto rel-perigo" data-acao="remover-item" data-item="${relEscapaHtml(item.id)}">Remover</button>
        </span>
      </div>
    </div>`;
  }).join('');
}

function relRenderSugestoes() {
  const painel = relEl('rel-painel-sugestoes');
  const lista = relEl('rel-sugestoes');
  if (!painel || !lista || !relEstado) return;
  const sugestoes = relEstado.sugestoes || [];
  painel.hidden = !sugestoes.length;
  if (!sugestoes.length) {
    lista.innerHTML = '';
    return;
  }
  lista.innerHTML = sugestoes.map(s => {
    const linha = REL_LINHAS_POR_ID[s.linhaId];
    const tipo = s.tipo === 'entrada' ? 'Entrada' : s.tipo === 'parecer' ? 'Parecer' : 'Exceção';
    const motivo = s.motivo ? (REL_EXCECOES_POR_ID[s.motivo] || {}).rotulo || s.motivo : '';
    return `<li class="rel-sugestao" data-sugestao="${relEscapaHtml(s.id)}">
      <label class="rel-sugestao-check"><input type="checkbox" data-acao="marcar-sugestao" data-sugestao="${relEscapaHtml(s.id)}"></label>
      <div class="rel-sugestao-corpo">
        <div class="rel-sugestao-topo">
          <strong>${relEscapaHtml(tipo)}</strong>
          <span>${relEscapaHtml(s.chave)}</span>
          <span>${relEscapaHtml(linha ? linha.rotulo : 'Sem linha')}</span>
          <span>${relFormataData(s.data)}</span>
          ${motivo ? `<span>${relEscapaHtml(motivo)}</span>` : ''}
        </div>
        ${s.evidencia ? `<p class="rel-sugestao-evidencia">${relEscapaHtml(s.evidencia)}</p>` : ''}
        <p class="rel-sugestao-fonte">${relEscapaHtml(s.fonte || 'Legis')}</p>
      </div>
      <div class="rel-sugestao-acoes">
        <button type="button" class="botao-compacto" data-acao="aceitar-sugestao" data-sugestao="${relEscapaHtml(s.id)}">Aceitar</button>
        <button type="button" class="botao-compacto rel-perigo" data-acao="rejeitar-sugestao" data-sugestao="${relEscapaHtml(s.id)}">Rejeitar</button>
      </div>
    </li>`;
  }).join('');
}

function relRenderConferencia() {
  const alvo = relEl('rel-conferencia');
  if (!alvo || !relEstado) return;
  const conf = relEstado.conferencia;
  if (!conf) {
    alvo.innerHTML = '<p class="rel-vazio">Nenhuma conferência com o Legis realizada. Use “Sincronizar com o Legis”.</p>';
    return;
  }
  const calc = relCalcular(relEstado);
  const tipos = (conf.proposituras && conf.proposituras.tipos) || [];
  const genericos = (conf.genericos && conf.genericos.tipos) || [];
  const mapa = new Map();
  for (const t of tipos) {
    const info = REL_TIPOS_LEGIS[t.id];
    if (info) mapa.set(info.sigla, (mapa.get(info.sigla) || 0) + Number(t.quantidade || 0));
  }
  for (const t of genericos) {
    const info = REL_TIPOS_LEGIS[t.id];
    if (info) mapa.set(info.sigla, (mapa.get(info.sigla) || 0) + Number(t.quantidade || 0));
  }
  const pl = calc.linhas.filter(l => l.sigla === 'PL').reduce((s, l) => s + l.naComissao, 0);
  const linhas = [
    { rotulo: 'PL', relatorio: pl, legis: mapa.get('PL') || 0 },
    { rotulo: 'PLC', relatorio: (calc.porId.get('plc') || {}).naComissao || 0, legis: mapa.get('PLC') || 0 },
    { rotulo: 'PR', relatorio: (calc.porId.get('pr') || {}).naComissao || 0, legis: mapa.get('PR') || 0 },
    { rotulo: 'PEC', relatorio: (calc.porId.get('pec') || {}).naComissao || 0, legis: mapa.get('PEC') || 0 },
    { rotulo: 'PDL', relatorio: (calc.porId.get('pdl') || {}).naComissao || 0, legis: mapa.get('PDL') || 0 },
    { rotulo: 'Moções', relatorio: (calc.porId.get('mocoes') || {}).naComissao || 0, legis: mapa.get('MOÇÃO') || 0 },
    { rotulo: 'Processos', relatorio: (calc.porId.get('processos') || {}).naComissao || 0, legis: (mapa.get('RGL') || 0) + (mapa.get('CONTRATO') || 0) + (mapa.get('CONTAS') || 0) + (mapa.get('CFC') || 0) }
  ];
  alvo.innerHTML = `<p class="rel-conferencia-data">Conferência de ${relFormataData(conf.data)}. O Legis mostra os processos com análise em curso na comissão.</p>
    <table class="rel-tabela-conferencia">
      <thead><tr><th>Tipo</th><th>No relatório</th><th>No Legis</th><th>Diferença</th></tr></thead>
      <tbody>${linhas.map(l => {
        const dif = l.relatorio - l.legis;
        return `<tr><td>${l.rotulo}</td><td>${l.relatorio}</td><td>${l.legis}</td><td class="${dif ? 'rel-diferenca' : ''}">${dif > 0 ? '+' : ''}${dif}</td></tr>`;
      }).join('')}</tbody>
    </table>`;
}

function relRenderAlertas(calc) {
  const alvo = relEl('rel-alertas');
  if (!alvo) return;
  if (!calc.alertas.length) {
    alvo.innerHTML = '';
    alvo.hidden = true;
    return;
  }
  alvo.hidden = false;
  alvo.innerHTML = calc.alertas.map(a => `<p class="rel-alerta rel-alerta-${a.tipo}">${relEscapaHtml(a.texto)}</p>`).join('');
}

function relRenderTudo() {
  if (!relEstado) return;
  const calc = relCalcular(relEstado);
  relRenderResumo(calc);
  relRenderTabela(calc);
  relRenderExcecoes(calc);
  relRenderItens();
  relRenderSugestoes();
  relRenderConferencia();
  relRenderAlertas(calc);
  relAtualizarCabecalhoImpressao();
}

function relAtualizarCabecalhoImpressao() {
  const alvo = relEl('rel-impressao-cabecalho');
  if (!alvo || !relEstado) return;
  const comissao = relEstado.comissao || {};
  alvo.textContent = `${comissao.sigla || ''} — ${comissao.nome || ''} · ${relEstado.ano} · data-base ${relFormataData(relEstado.dataBase)}`;
}

/* ---------- Detalhe dos lançamentos ---------- */

function relAbrirDetalhe(filtro) {
  if (!relEstado) return;
  const calc = relCalcular(relEstado);
  relDetalheFiltro = filtro;
  const painel = relEl('rel-detalhe');
  const titulo = relEl('rel-detalhe-titulo');
  const corpo = relEl('rel-detalhe-corpo');
  if (!painel || !titulo || !corpo) return;

  const linha = filtro.linhaId ? REL_LINHAS_POR_ID[filtro.linhaId] : null;
  const campo = filtro.campo || '';
  const rotuloCampo = campo === 'entradas' ? 'Entradas'
    : campo === 'pareceres' ? 'Pareceres'
    : campo === 'excecoes' ? 'Exceções'
    : campo === 'remanescentes' ? 'Remanescentes'
    : campo === 'naComissao' ? 'Na comissão'
    : 'Lançamentos';
  titulo.textContent = `${linha ? linha.rotulo : 'Todos os tipos'} — ${rotuloCampo}`;

  if (campo === 'remanescentes') {
    corpo.innerHTML = `<p class="rel-detalhe-nota">O quadro de remanescentes é congelado. Ele pode ser editado diretamente na coluna “Remanescentes” da tabela ou copiado do fechamento do ano anterior.</p>
      <p><strong>Valor atual:</strong> ${linha ? linha.remanescentes : calc.totais.remanescentes}</p>`;
    painel.hidden = false;
    painel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  let eventos = calc.eventos;
  if (filtro.linhaId) eventos = eventos.filter(ev => ev.linhaId === filtro.linhaId);
  if (campo === 'entradas' || campo === 'pareceres' || campo === 'excecoes') {
    const tipo = campo === 'entradas' ? 'entrada' : campo === 'pareceres' ? 'parecer' : 'excecao';
    eventos = eventos.filter(ev => ev.tipo === tipo);
  }
  if (campo.startsWith('excecao:')) {
    const motivo = campo.split(':')[1];
    eventos = eventos.filter(ev => ev.tipo === 'excecao' && (ev.motivo || 'outros') === motivo);
  }
  eventos = eventos.slice().sort((a, b) => String(b.data).localeCompare(String(a.data)));

  if (!eventos.length) {
    corpo.innerHTML = '<p class="rel-vazio">Nenhum lançamento encontrado para este recorte.</p>';
  } else {
    corpo.innerHTML = `<ul class="rel-detalhe-lista">${eventos.map(ev => {
      const linhaEv = REL_LINHAS_POR_ID[ev.linhaId];
      const tipo = ev.tipo === 'entrada' ? 'Entrada' : ev.tipo === 'parecer' ? 'Parecer' : 'Exceção';
      const motivo = ev.motivo ? (REL_EXCECOES_POR_ID[ev.motivo] || {}).rotulo || ev.motivo : '';
      return `<li>
        <div class="rel-detalhe-topo">
          <strong>${relEscapaHtml(ev.manual ? 'Lançamento manual' : relChaveItem(ev.item))}</strong>
          <span>${relEscapaHtml(tipo)}${motivo ? ` · ${relEscapaHtml(motivo)}` : ''} · ${relFormataData(ev.data)}</span>
          <span>${relEscapaHtml(linhaEv ? linhaEv.rotulo : '')}</span>
          ${ev.foraDataBase ? '<span class="rel-etiqueta rel-etiqueta-aviso">Fora da data-base</span>' : ''}
        </div>
        ${ev.evidencia ? `<p class="rel-detalhe-evidencia">${relEscapaHtml(ev.evidencia)}</p>` : ''}
        <p class="rel-detalhe-fonte">${relEscapaHtml(ev.fonte || (ev.manual ? 'Manual' : 'Legis'))}</p>
        ${ev.manual
          ? `<button type="button" class="botao-compacto rel-perigo" data-acao="remover-lancamento" data-lancamento="${relEscapaHtml(ev.id)}">Remover lançamento</button>`
          : `<button type="button" class="botao-compacto rel-perigo" data-acao="remover-evento" data-item="${relEscapaHtml(ev.itemId)}" data-evento="${relEscapaHtml(ev.id)}">Remover evento</button>`}
      </li>`;
    }).join('')}</ul>`;
  }
  painel.hidden = false;
  painel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function relFecharDetalhe() {
  const painel = relEl('rel-detalhe');
  if (painel) painel.hidden = true;
  relDetalheFiltro = null;
}

/* ---------- Ações do formulário ---------- */

function relAdicionarLancamentoManual(evento) {
  evento.preventDefault();
  if (!relEstado) return;
  const tipo = (relEl('rel-manual-tipo') || {}).value || 'entrada';
  const linhaId = (relEl('rel-manual-linha') || {}).value || '';
  const data = relDataISO((relEl('rel-manual-data') || {}).value) || relHojeISO();
  const motivo = (relEl('rel-manual-motivo') || {}).value || 'outros';
  const subtipo = (relEl('rel-manual-subtipo') || {}).value || '';
  const observacao = ((relEl('rel-manual-obs') || {}).value || '').trim();
  if (!linhaId) {
    relStatus('Escolha a linha do relatório.', 'erro');
    return;
  }
  relEstado.lancamentos.push({
    id: relUid(),
    tipo,
    linhaId,
    data,
    motivo: tipo === 'excecao' ? motivo : '',
    subtipoProcesso: linhaId === 'processos' ? subtipo : '',
    observacao,
    evidencia: observacao,
    fonte: 'Manual'
  });
  const obs = relEl('rel-manual-obs');
  if (obs) obs.value = '';
  relSalvar(true);
  relRenderTudo();
  relStatus('Lançamento manual registrado.', 'ok');
}

async function relAdicionarProposicao(texto) {
  if (!relEstado) return;
  const parsed = relParseProposicao(texto);
  if (!parsed) {
    relStatus('Informe a proposição no formato “PL 407/2026”.', 'erro');
    return;
  }
  const input = relEl('rel-add-proposicao');
  const botao = relEl('rel-add-btn');
  if (botao) { botao.disabled = true; botao.textContent = 'Buscando...'; }
  try {
    relStatus(`Buscando ${parsed.texto} no Legis...`, 'info');
    const { detalhes, tramitacoes } = await relBuscarProcesso(parsed.sigla, parsed.ano, parsed.numero);
    const item = relCriarItemDeDetalhes(detalhes, tramitacoes);
    const existente = relEncontrarItem(relEstado, item.idProcesso) || relEncontrarItem(relEstado, item.chave);
    if (existente) {
      relStatus(`${item.chave} já está no relatório.`, 'aviso');
      if (input) input.value = '';
      return;
    }
    relEstado.itens.push(item);
    let sugestoes = 0;
    for (const ev of relExtrairEventosTramitacao(tramitacoes, relEstado.comissao, item)) {
      if (relAdicionarSugestao(relEstado, item, ev, 'Tramitação do Legis')) sugestoes += 1;
    }
    relSalvar(true);
    relRenderTudo();
    if (input) input.value = '';
    relStatus(`${item.chave} adicionado. ${sugestoes} sugestão(ões) de evento para revisar.`, 'ok');
  } catch (erro) {
    console.error(erro);
    relStatus(`Não foi possível buscar ${parsed.texto} no Legis. Confira a sigla, o ano e o número.`, 'erro');
  } finally {
    if (botao) { botao.disabled = false; botao.textContent = 'Adicionar proposição'; }
  }
}

async function relAdicionarLista() {
  if (!relEstado) return;
  const texto = prompt('Cole uma proposição por linha (ex.: PL 407/2026).');
  if (!texto) return;
  const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let ok = 0;
  let falhas = 0;
  for (let i = 0; i < linhas.length; i += 1) {
    const parsed = relParseProposicao(linhas[i]);
    if (!parsed) { falhas += 1; continue; }
    relStatus(`Buscando ${parsed.texto} (${i + 1} de ${linhas.length})...`, 'info');
    try {
      const { detalhes, tramitacoes } = await relBuscarProcesso(parsed.sigla, parsed.ano, parsed.numero);
      const item = relCriarItemDeDetalhes(detalhes, tramitacoes);
      if (relEncontrarItem(relEstado, item.idProcesso) || relEncontrarItem(relEstado, item.chave)) { ok += 1; continue; }
      relEstado.itens.push(item);
      for (const ev of relExtrairEventosTramitacao(tramitacoes, relEstado.comissao, item)) {
        relAdicionarSugestao(relEstado, item, ev, 'Tramitação do Legis');
      }
      ok += 1;
    } catch (erro) {
      falhas += 1;
      console.warn('Relatório: falha ao importar', parsed.texto, erro);
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  relSalvar(true);
  relRenderTudo();
  relStatus(`Lista processada: ${ok} proposição(ões) adicionada(s), ${falhas} falha(s).`, falhas ? 'aviso' : 'ok');
}

async function relAnalisarItem(itemId) {
  if (!relEstado) return;
  const item = relEncontrarItem(relEstado, itemId);
  if (!item || !item.idProcesso) {
    relStatus('Este item não tem vínculo com o Legis para analisar.', 'erro');
    return;
  }
  try {
    relStatus(`Analisando tramitações de ${relChaveItem(item)}...`, 'info');
    const sigla = item.sigla || relSiglaDoTipo(item.tipoProcesso, item.idTipoProcesso);
    const { detalhes, tramitacoes } = await relBuscarProcesso(sigla, item.ano, item.numero);
    if (detalhes && detalhes.resumo) item.ementa = detalhes.resumo;
    if (sigla === 'PL') {
      const classificacao = relClassificarPL({ ementa: item.ementa, tramitacoes });
      if (!item.classificacaoConfirmada) {
        item.linhaId = classificacao.linhaId;
        item.categoria = classificacao.categoria;
        item.regime = classificacao.regime;
      }
    }
    let total = 0;
    for (const ev of relExtrairEventosTramitacao(tramitacoes, relEstado.comissao, item)) {
      if (relAdicionarSugestao(relEstado, item, ev, 'Tramitação do Legis')) total += 1;
    }
    relSalvar(true);
    relRenderTudo();
    relStatus(`${relChaveItem(item)} analisado: ${total} sugestão(ões).`, 'ok');
  } catch (erro) {
    console.error(erro);
    relStatus(`Não foi possível analisar ${relChaveItem(item)}.`, 'erro');
  }
}

/* ---------- Importar/exportar ---------- */

function relExportarJSON() {
  if (!relEstado) return;
  const nome = `relatorio-${relEstado.comissao ? relEstado.comissao.sigla : 'comissao'}-${relEstado.ano}.json`;
  relBaixarArquivo(nome, JSON.stringify(relEstado, null, 2), 'application/json;charset=utf-8');
  relStatus('JSON exportado.', 'ok');
}

function relImportarJSON(arquivo) {
  if (!arquivo) return;
  const leitor = new FileReader();
  leitor.onload = () => {
    try {
      const dados = JSON.parse(String(leitor.result || ''));
      if (!dados || typeof dados !== 'object' || !Array.isArray(dados.itens)) {
        throw new Error('Formato inválido.');
      }
      relEstado = {
        ...relNovoRelatorio(null, relAnoSelecionado(), relDataBaseSelecionada()),
        ...dados,
        remanescentes: dados.remanescentes || {},
        itens: dados.itens,
        lancamentos: Array.isArray(dados.lancamentos) ? dados.lancamentos : [],
        sugestoes: Array.isArray(dados.sugestoes) ? dados.sugestoes : []
      };
      if (!relEstado.comissao) relEstado.comissao = relComissaoSelecionada();
      relSalvar(true);
      relAtualizarCabecalho();
      relRenderTudo();
      relStatus('Relatório importado.', 'ok');
    } catch (erro) {
      console.error(erro);
      relStatus('Arquivo JSON inválido. Confira se é um relatório exportado por esta página.', 'erro');
    }
  };
  leitor.readAsText(arquivo, 'utf-8');
}

function relExportarCSV() {
  if (!relEstado) return;
  const calc = relCalcular(relEstado);
  const nome = `relatorio-${relEstado.comissao ? relEstado.comissao.sigla : 'comissao'}-${relEstado.ano}`;
  relBaixarArquivo(`${nome}.csv`, '\uFEFF' + relGerarCSV(relEstado, calc), 'text/csv;charset=utf-8');
  relStatus('CSV resumido exportado.', 'ok');
}

function relExportarCSVExcecoes() {
  if (!relEstado) return;
  const calc = relCalcular(relEstado);
  const nome = `relatorio-excecoes-${relEstado.comissao ? relEstado.comissao.sigla : 'comissao'}-${relEstado.ano}`;
  relBaixarArquivo(`${nome}.csv`, '\uFEFF' + relGerarCSVExcecoes(relEstado, calc), 'text/csv;charset=utf-8');
  relStatus('CSV de exceções exportado.', 'ok');
}

function relExportarCSVDetalhado() {
  if (!relEstado) return;
  const calc = relCalcular(relEstado);
  const nome = `relatorio-detalhado-${relEstado.comissao ? relEstado.comissao.sigla : 'comissao'}-${relEstado.ano}`;
  relBaixarArquivo(`${nome}.csv`, '\uFEFF' + relGerarCSVDetalhado(relEstado, calc), 'text/csv;charset=utf-8');
  relStatus('CSV detalhado exportado.', 'ok');
}

/* ---------- Remanescentes e virada de ano ---------- */

function relCopiarRemanescentesAnoAnterior() {
  if (!relEstado || !relEstado.comissao) return;
  const anterior = relCarregarDoStorage(relEstado.comissao.sigla, relEstado.ano - 1);
  if (!anterior) {
    relStatus(`Não há relatório salvo de ${relEstado.ano - 1} para ${relEstado.comissao.sigla}.`, 'aviso');
    return;
  }
  const calcAnterior = relCalcular(anterior);
  for (const linha of calcAnterior.linhas) {
    relEstado.remanescentes[linha.id] = Math.max(0, linha.naComissao);
  }
  relSalvar(true);
  relRenderTudo();
  relStatus(`Remanescentes copiados do fechamento de ${relEstado.ano - 1}.`, 'ok');
}

function relFecharAnoCriarProximo() {
  if (!relEstado || !relEstado.comissao) return;
  const calc = relCalcular(relEstado);
  const proximo = relNovoRelatorio(relEstado.comissao, relEstado.ano + 1, `${relEstado.ano + 1}-02-01`);
  for (const linha of calc.linhas) {
    proximo.remanescentes[linha.id] = Math.max(0, linha.naComissao);
  }
  const chave = relChaveStorage(proximo);
  let existente = null;
  try {
    existente = localStorage.getItem(chave);
  } catch (erro) {
    existente = null;
  }
  const mensagem = existente
    ? `Já existe um relatório de ${proximo.ano} para ${relEstado.comissao.sigla}. Substituir pelo fechamento de ${relEstado.ano}?`
    : `Fechar ${relEstado.ano} e criar ${proximo.ano} com o quadro 4 como remanescente?`;
  if (!confirm(mensagem)) return;
  try {
    localStorage.setItem(chave, JSON.stringify(proximo));
  } catch (erro) {
    relStatus('Não foi possível salvar o próximo ano no navegador.', 'erro');
    return;
  }
  relEstado = proximo;
  relAtualizarCabecalho();
  relSalvar(true);
  relRenderTudo();
  relStatus(`Relatório de ${proximo.ano} criado com os remanescentes de ${proximo.ano - 1}.`, 'ok');
}

/* ---------- Cabeçalho ---------- */

function relAtualizarCabecalho() {
  if (!relEstado) return;
  const select = relEl('rel-comissao');
  const ano = relEl('rel-ano');
  const dataBase = relEl('rel-data-base');
  if (select && relEstado.comissao) select.value = String(relEstado.comissao.id);
  if (ano) ano.value = relEstado.ano;
  if (dataBase) dataBase.value = relEstado.dataBase;
}

function relCarregarRelatorioAtual() {
  const comissao = relComissaoSelecionada();
  const ano = relAnoSelecionado();
  const dataBase = relDataBaseSelecionada();
  if (!comissao) return;
  const salvo = relCarregarDoStorage(comissao.sigla, ano);
  relEstado = salvo || relNovoRelatorio(comissao, ano, dataBase);
  if (!relEstado.comissao) relEstado.comissao = { id: comissao.id, sigla: comissao.sigla, nome: comissao.nome };
  if (!relEstado.dataBase) relEstado.dataBase = dataBase;
  relAtualizarCabecalho();
  relRenderTudo();
  relStatus(salvo ? `Relatório de ${comissao.sigla} / ${ano} carregado.` : `Novo relatório de ${comissao.sigla} / ${ano}.`, 'info');
}

/* ---------- Inicialização ---------- */

function relAplicarAcaoBotao(acao, botao) {
  if (!relEstado) return;
  if (acao === 'detalhar-numero') {
    relAbrirDetalhe({ linhaId: botao.dataset.linha, campo: botao.dataset.campo });
  } else if (acao === 'detalhar-total') {
    relAbrirDetalhe({ linhaId: '', campo: botao.dataset.campo });
  } else if (acao === 'detalhar-linha') {
    relAbrirDetalhe({ linhaId: botao.dataset.linha, campo: 'naComissao' });
  } else if (acao === 'remover-evento') {
    const item = relEncontrarItem(relEstado, botao.dataset.item);
    if (item) {
      item.eventos = (item.eventos || []).filter(ev => ev.id !== botao.dataset.evento);
      relSalvar(true);
      relRenderTudo();
      relAbrirDetalhe(relDetalheFiltro || {});
    }
  } else if (acao === 'remover-lancamento') {
    relEstado.lancamentos = (relEstado.lancamentos || []).filter(l => l.id !== botao.dataset.lancamento);
    relSalvar(true);
    relRenderTudo();
    relAbrirDetalhe(relDetalheFiltro || {});
  } else if (acao === 'aceitar-sugestao') {
    const sugestao = (relEstado.sugestoes || []).find(s => s.id === botao.dataset.sugestao);
    if (sugestao) relAceitarSugestao(sugestao);
  } else if (acao === 'rejeitar-sugestao') {
    const sugestao = (relEstado.sugestoes || []).find(s => s.id === botao.dataset.sugestao);
    if (sugestao) relRejeitarSugestao(sugestao);
  } else if (acao === 'remover-item') {
    const item = relEncontrarItem(relEstado, botao.dataset.item);
    if (item && confirm(`Remover ${relChaveItem(item)} do relatório?`)) {
      relEstado.itens = relEstado.itens.filter(i => i.id !== item.id);
      relEstado.sugestoes = (relEstado.sugestoes || []).filter(s => s.itemId !== item.id);
      relSalvar(true);
      relRenderTudo();
    }
  } else if (acao === 'analisar-item') {
    relAnalisarItem(botao.dataset.item);
  }
}

function inicializaRelatorio() {
  const secao = relEl('aba-relatorio');
  if (!secao) return;

  relPreencherSelectComissoes();
  relPreencherSelectLinhas(relEl('rel-manual-linha'));
  relPreencherSelectExcecoes(relEl('rel-manual-motivo'));

  relCarregarRelatorioAtual();
  relCarregarComissoes();

  const selectComissao = relEl('rel-comissao');
  if (selectComissao) selectComissao.addEventListener('change', () => {
    relSalvar(true);
    relCarregarRelatorioAtual();
  });
  const inputAno = relEl('rel-ano');
  if (inputAno) inputAno.addEventListener('change', () => {
    relSalvar(true);
    relCarregarRelatorioAtual();
  });
  const inputDataBase = relEl('rel-data-base');
  if (inputDataBase) inputDataBase.addEventListener('change', () => {
    if (!relEstado) return;
    relEstado.dataBase = relDataBaseSelecionada();
    relSalvar(true);
    relRenderTudo();
  });

  const btnSalvar = relEl('rel-salvar');
  if (btnSalvar) btnSalvar.addEventListener('click', () => relSalvar(false));
  const btnExportar = relEl('rel-exportar');
  if (btnExportar) btnExportar.addEventListener('click', relExportarJSON);
  const btnImportar = relEl('rel-importar');
  const inputImportar = relEl('rel-importar-arquivo');
  if (btnImportar && inputImportar) {
    btnImportar.addEventListener('click', () => inputImportar.click());
    inputImportar.addEventListener('change', e => {
      const arquivo = e.target.files && e.target.files[0];
      if (arquivo) relImportarJSON(arquivo);
      e.target.value = '';
    });
  }
  const btnImprimir = relEl('rel-imprimir');
  if (btnImprimir) btnImprimir.addEventListener('click', () => window.print());
  const btnCsv = relEl('rel-csv');
  if (btnCsv) btnCsv.addEventListener('click', relExportarCSV);
  const btnCsvExcecoes = relEl('rel-csv-excecoes');
  if (btnCsvExcecoes) btnCsvExcecoes.addEventListener('click', relExportarCSVExcecoes);
  const btnCsvDetalhado = relEl('rel-csv-detalhado');
  if (btnCsvDetalhado) btnCsvDetalhado.addEventListener('click', relExportarCSVDetalhado);
  const btnRemanescentes = relEl('rel-importar-remanescentes');
  if (btnRemanescentes) btnRemanescentes.addEventListener('click', relCopiarRemanescentesAnoAnterior);
  const btnFecharAno = relEl('rel-fechar-ano');
  if (btnFecharAno) btnFecharAno.addEventListener('click', relFecharAnoCriarProximo);

  const btnSync = relEl('rel-sincronizar');
  const painelSync = relEl('rel-sync-opcoes');
  if (btnSync && painelSync) btnSync.addEventListener('click', () => { painelSync.hidden = !painelSync.hidden; });

  const btnSyncPareceres = relEl('rel-sync-pareceres');
  if (btnSyncPareceres) btnSyncPareceres.addEventListener('click', async () => {
    if (relSyncRodando) return;
    relSyncRodando = true;
    try { await relSincronizarPareceres(); } catch (erro) { console.error(erro); relStatus('Falha ao sincronizar pareceres.', 'erro'); } finally { relSyncRodando = false; }
  });
  const btnSyncItens = relEl('rel-sync-itens');
  if (btnSyncItens) btnSyncItens.addEventListener('click', async () => {
    if (relSyncRodando) return;
    relSyncRodando = true;
    try { await relSincronizarItens(); } catch (erro) { console.error(erro); relStatus('Falha ao conferir tramitações.', 'erro'); } finally { relSyncRodando = false; }
  });
  const btnSyncPendentes = relEl('rel-sync-pendentes');
  if (btnSyncPendentes) btnSyncPendentes.addEventListener('click', async () => {
    if (relSyncRodando) return;
    relSyncRodando = true;
    try { await relSincronizarPendentes(); } catch (erro) { console.error(erro); relStatus('Falha ao conferir pendentes.', 'erro'); } finally { relSyncRodando = false; }
  });
  const btnVarrer = relEl('rel-sync-varrer');
  if (btnVarrer) btnVarrer.addEventListener('click', async () => {
    if (relSyncRodando) return;
    const inicio = relEl('rel-sync-inicio');
    const fim = relEl('rel-sync-fim');
    relSyncRodando = true;
    try { await relVarrerTramitacoes(inicio && inicio.value, fim && fim.value); } catch (erro) { console.error(erro); relStatus('Falha na varredura de tramitações.', 'erro'); } finally { relSyncRodando = false; }
  });

  const corpo = relEl('rel-corpo');
  if (corpo) {
    corpo.addEventListener('click', e => {
      const botao = e.target.closest('button[data-acao]');
      if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
    });
    corpo.addEventListener('change', e => {
      const input = e.target.closest('.rel-input-remanescente');
      if (!input || !relEstado) return;
      const valor = Math.max(0, Number(input.value) || 0);
      relEstado.remanescentes[input.dataset.linha] = valor;
      relSalvar(true);
      relRenderTudo();
    });
  }
  const corpoExcecoes = relEl('rel-excecoes-corpo');
  if (corpoExcecoes) corpoExcecoes.addEventListener('click', e => {
    const botao = e.target.closest('button[data-acao]');
    if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
  });
  const resumo = relEl('rel-resumo');
  if (resumo) resumo.addEventListener('click', e => {
    const botao = e.target.closest('button[data-acao]');
    if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
  });
  const itens = relEl('rel-itens');
  if (itens) {
    itens.addEventListener('click', e => {
      const botao = e.target.closest('button[data-acao]');
      if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
    });
    itens.addEventListener('change', e => {
      const select = e.target.closest('select[data-acao="reclassificar"]');
      if (!select || !relEstado) return;
      const item = relEncontrarItem(relEstado, select.dataset.item);
      if (!item) return;
      const anterior = item.linhaId;
      item.linhaId = select.value;
      item.linhaManual = select.value;
      item.classificacaoConfirmada = true;
      for (const ev of item.eventos || []) {
        if (!ev.linhaId || ev.linhaId === anterior) ev.linhaId = select.value;
      }
      relSalvar(true);
      relRenderTudo();
      relStatus(`${relChaveItem(item)} reclassificado para ${REL_LINHAS_POR_ID[select.value].rotulo}.`, 'ok');
    });
  }
  const sugestoes = relEl('rel-sugestoes');
  if (sugestoes) sugestoes.addEventListener('click', e => {
    const botao = e.target.closest('button[data-acao]');
    if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
  });
  const detalhe = relEl('rel-detalhe');
  if (detalhe) detalhe.addEventListener('click', e => {
    const botao = e.target.closest('button[data-acao]');
    if (botao) relAplicarAcaoBotao(botao.dataset.acao, botao);
  });
  const btnFecharDetalhe = relEl('rel-detalhe-fechar');
  if (btnFecharDetalhe) btnFecharDetalhe.addEventListener('click', relFecharDetalhe);

  const formManual = relEl('rel-form-manual');
  if (formManual) formManual.addEventListener('submit', relAdicionarLancamentoManual);
  const tipoManual = relEl('rel-manual-tipo');
  if (tipoManual) tipoManual.addEventListener('change', () => {
    const ehExcecao = tipoManual.value === 'excecao';
    const motivo = relEl('rel-manual-motivo-campo');
    if (motivo) motivo.hidden = !ehExcecao;
  });
  const linhaManual = relEl('rel-manual-linha');
  if (linhaManual) linhaManual.addEventListener('change', () => {
    const subtipo = relEl('rel-manual-subtipo-campo');
    if (subtipo) subtipo.hidden = linhaManual.value !== 'processos';
  });

  const btnAdd = relEl('rel-add-btn');
  const inputAdd = relEl('rel-add-proposicao');
  if (btnAdd) btnAdd.addEventListener('click', () => relAdicionarProposicao(inputAdd ? inputAdd.value : ''));
  if (inputAdd) inputAdd.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); relAdicionarProposicao(inputAdd.value); }
  });
  const btnAddLista = relEl('rel-add-lista');
  if (btnAddLista) btnAddLista.addEventListener('click', relAdicionarLista);
}

// Exporta a lógica pura para os testes; no navegador, ignora.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    relNormaliza,
    relDataISO,
    relFormataData,
    relEventoForaDataBase,
    relParseProposicao,
    relSiglaDoTipo,
    relChaveEspecie,
    relLinhaPorEspecie,
    relSubtipoProcesso,
    relClassificarPL,
    relLinhaParaItem,
    relDetectarEntradas,
    relDetectarExcecoes,
    relDetectarPareceres,
    relParecerDaDeliberacao,
    relExtrairEventosTramitacao,
    relEventosDoRelatorio,
    relCalcular,
    relGerarCSV,
    relGerarCSVExcecoes,
    relGerarCSVDetalhado,
    relNovoRelatorio,
    relChaveStorage
  };
}
