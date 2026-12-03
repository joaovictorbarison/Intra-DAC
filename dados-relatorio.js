// ================================================================
// RELATÓRIO ANUAL DAS COMISSÕES — configuração e dados fixos
// Este arquivo não toca no DOM. Ele descreve as linhas dos quatro
// quadros, as espécies do Legis, as regras de classificação dos PLs
// e os tipos de exceção. A lógica fica em relatorio.js.
// ================================================================

const RELATORIO_LEGIS_BASE = 'https://legis-api-portal-prd.al.sp.gov.br';

// Linhas dos quatro quadros, na ordem em que aparecem no relatório.
// "grupo" agrupa as linhas de PL; as demais aparecem soltas.
const RELATORIO_LINHAS = [
  { id: 'pl-normal-demais', grupo: 'pl-normal', grupoRotulo: 'PL — Normais', rotulo: 'Demais PLs', sigla: 'PL', regime: 'Normal', categoria: 'demais' },
  { id: 'pl-conclusivo-denominacao', grupo: 'pl-conclusivo', grupoRotulo: 'PL — Conclusivos', rotulo: 'Denominação', sigla: 'PL', regime: 'Conclusivo', categoria: 'denominacao' },
  { id: 'pl-conclusivo-data', grupo: 'pl-conclusivo', grupoRotulo: 'PL — Conclusivos', rotulo: 'Data Comemorativa', sigla: 'PL', regime: 'Conclusivo', categoria: 'data' },
  { id: 'pl-conclusivo-utilidade', grupo: 'pl-conclusivo', grupoRotulo: 'PL — Conclusivos', rotulo: 'Utilidade Pública', sigla: 'PL', regime: 'Conclusivo', categoria: 'utilidade' },
  { id: 'pl-conclusivo-turismo', grupo: 'pl-conclusivo', grupoRotulo: 'PL — Conclusivos', rotulo: 'Turismo', sigla: 'PL', regime: 'Conclusivo', categoria: 'turismo' },
  { id: 'pl-conclusivo-outros', grupo: 'pl-conclusivo', grupoRotulo: 'PL — Conclusivos', rotulo: 'Outros conclusivos', sigla: 'PL', regime: 'Conclusivo', categoria: 'outros' },
  { id: 'pr', grupo: null, grupoRotulo: null, rotulo: 'PR', sigla: 'PR' },
  { id: 'plc', grupo: null, grupoRotulo: null, rotulo: 'PLC', sigla: 'PLC' },
  { id: 'pec', grupo: null, grupoRotulo: null, rotulo: 'PEC', sigla: 'PEC' },
  { id: 'processos', grupo: null, grupoRotulo: null, rotulo: 'Processos', sigla: 'PROCESSO' },
  { id: 'pdl', grupo: null, grupoRotulo: null, rotulo: 'PDL', sigla: 'PDL' },
  { id: 'mocoes', grupo: null, grupoRotulo: null, rotulo: 'Moções', sigla: 'MOÇÃO' },
  { id: 'redacao-final', grupo: null, grupoRotulo: null, rotulo: 'Redação Final', sigla: 'REDACAO_FINAL' }
];

const RELATORIO_LINHAS_POR_ID = RELATORIO_LINHAS.reduce((mapa, linha) => {
  mapa[linha.id] = linha;
  return mapa;
}, {});

// Subtotais da linha "Processos". O Legis usa nomes e ids diferentes
// para o mesmo tipo, por isso cada subtotal aceita vários nomes.
const RELATORIO_SUBTIPOS_PROCESSO = [
  { id: 'contrato', rotulo: 'Contrato', idTipoProcesso: 134, nomes: ['processo de contrato', 'contrato'] },
  { id: 'contas', rotulo: 'Contas', idTipoProcesso: 132, nomes: ['processo de contas', 'contas'] },
  { id: 'rgl', rotulo: 'RGL', idTipoProcesso: 81, nomes: ['processo legislativo (rgl)', 'processo legislativo', 'rgl', 'processo'] },
  { id: 'cfc', rotulo: 'CFC', idTipoProcesso: 133, nomes: ['processo cfc', 'cfc'] }
];

// Tipos de exceção que saem do quadro "Na comissão".
const RELATORIO_EXCECOES = [
  { id: 'retirada', rotulo: 'Retirada', padroes: [/retirad/] },
  { id: 'arquivamento', rotulo: 'Arquivamento', padroes: [/arquiv/] },
  { id: 'prazo', rotulo: 'Prazo constitucional', padroes: [/prazo constitucional/, /vencimento de prazo/, /prejudicad/] },
  { id: 'relator-especial', rotulo: 'Relator especial', padroes: [/relator especial/, /nao apreciad/] },
  { id: 'outros', rotulo: 'Outros', padroes: [] }
];

const RELATORIO_EXCECOES_POR_ID = RELATORIO_EXCECOES.reduce((mapa, tipo) => {
  mapa[tipo.id] = tipo;
  return mapa;
}, {});

// Categorias de PL identificadas pela ementa. A ordem importa:
// a primeira que casar define a categoria sugerida.
const RELATORIO_CATEGORIAS_PL = [
  { id: 'denominacao', rotulo: 'Denominação', padroes: [/\bdenomina/, /passa a denominar/, /denominacao/] },
  { id: 'data', rotulo: 'Data Comemorativa', padroes: [/institui (o |a )?(dia|semana|mes)/, /dia (nacional|estadual|municipal)/, /data comemorativa/, /semana (nacional|estadual|municipal)/] },
  { id: 'utilidade', rotulo: 'Utilidade Pública', padroes: [/declara de utilidade publica/] },
  { id: 'turismo', rotulo: 'Turismo', padroes: [/interesse turistico/, /estancia turistica/] }
];

// Espécies do Legis que entram no relatório. A chave é a sigla
// normalizada (sem acento e em maiúsculas).
const RELATORIO_ESPECIES = {
  PL: { linhaBase: 'pl-normal-demais', nome: 'Projeto de Lei' },
  PLC: { linha: 'plc', nome: 'Projeto de Lei Complementar' },
  PR: { linha: 'pr', nome: 'Projeto de Resolução' },
  PEC: { linha: 'pec', nome: 'Proposta de Emenda à Constituição' },
  PDL: { linha: 'pdl', nome: 'Projeto de Decreto Legislativo' },
  MOCAO: { linha: 'mocoes', nome: 'Moção' },
  MOC: { linha: 'mocoes', nome: 'Moção' },
  PROCESSO: { linha: 'processos', nome: 'Processo' },
  CONTRATO: { linha: 'processos', nome: 'Processo de Contrato' },
  CONTAS: { linha: 'processos', nome: 'Processo de Contas' },
  RGL: { linha: 'processos', nome: 'Processo Legislativo (RGL)' },
  CFC: { linha: 'processos', nome: 'Processo CFC' },
  REDACAO_FINAL: { linha: 'redacao-final', nome: 'Redação Final' }
};

// Tipos de processo do Legis usados na conferência de pendentes.
const RELATORIO_TIPOS_LEGIS = {
  1: { sigla: 'PL', nome: 'Projeto de Lei' },
  2: { sigla: 'PLC', nome: 'Projeto de Lei Complementar' },
  3: { sigla: 'PR', nome: 'Projeto de Resolução' },
  4: { sigla: 'PDL', nome: 'Projeto de Decreto Legislativo' },
  5: { sigla: 'PEC', nome: 'Proposta de Emenda à Constituição' },
  6: { sigla: 'MOÇÃO', nome: 'Moção' },
  81: { sigla: 'RGL', nome: 'Processo Legislativo (RGL)' },
  132: { sigla: 'CONTAS', nome: 'Processo de Contas' },
  133: { sigla: 'CFC', nome: 'Processo CFC' },
  134: { sigla: 'CONTRATO', nome: 'Processo de Contrato' }
};

// Lista de reserva para quando a consulta ao Legis falhar. Os ids são
// os mesmos do endpoint /colegiado; a página tenta atualizar sozinha.
const RELATORIO_COMISSOES_RESERVA = [
  { id: 12444, sigla: 'CCJR', nome: 'Comissão de Constituição, Justiça e Redação' },
  { id: 12445, sigla: 'CFOP', nome: 'Comissão de Finanças, Orçamento e Planejamento' },
  { id: 8509, sigla: 'CFC', nome: 'Comissão de Fiscalização e Controle' },
  { id: 8520, sigla: 'CTC', nome: 'Comissão de Transportes e Comunicações' },
  { id: 12446, sigla: 'CS', nome: 'Comissão de Saúde' },
  { id: 12447, sigla: 'CEC', nome: 'Comissão de Educação e Cultura' },
  { id: 12448, sigla: 'CAD', nome: 'Comissão de Assuntos Desportivos' },
  { id: 12449, sigla: 'CAMM', nome: 'Comissão de Assuntos Metropolitanos e Municipais' },
  { id: 12450, sigla: 'CI', nome: 'Comissão de Infraestrutura' },
  { id: 12451, sigla: 'CSPAP', nome: 'Comissão de Segurança Pública e Assuntos Penitenciários' },
  { id: 12452, sigla: 'CAPRT', nome: 'Comissão de Administração Pública e Relações do Trabalho' },
  { id: 12453, sigla: 'CMADS', nome: 'Comissão de Meio Ambiente e Desenvolvimento Sustentável' },
  { id: 12454, sigla: 'CAE', nome: 'Comissão de Atividades Econômicas' },
  { id: 12455, sigla: 'CDD', nome: 'Comissão de Defesa dos Direitos da Pessoa Humana, da Cidadania, da Participação e das Questões Sociais' },
  { id: 12456, sigla: 'CCTI', nome: 'Comissão de Ciência, Tecnologia, Inovação e Informação' },
  { id: 1000000128, sigla: 'CDDC', nome: 'Comissão de Defesa dos Direitos do Consumidor' },
  { id: 1000000297, sigla: 'CDDM', nome: 'Comissão de Defesa e dos Direitos das Mulheres' },
  { id: 1000001015, sigla: 'CDDPD', nome: 'Comissão de Defesa dos Direitos das Pessoas com Deficiência' },
  { id: 1000001021, sigla: 'CHDRU', nome: 'Comissão de Habitação, Desenvolvimento e Reforma Urbana' },
  { id: 1000000596, sigla: 'CRI', nome: 'Comissão de Relações Internacionais' },
  { id: 1000001016, sigla: 'CT', nome: 'Comissão de Turismo' },
  { id: 9696, sigla: 'CP', nome: 'Corregedoria Parlamentar' }
];

// Rótulos usados nos avisos e na conferência.
const RELATORIO_ANO_PADRAO = 2026;
const RELATORIO_DATA_BASE_PADRAO = '2026-02-01';
const RELATORIO_VERSAO_ESQUEMA = 1;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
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
}
