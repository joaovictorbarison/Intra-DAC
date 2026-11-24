// ================================================================
// DADOS DA INTRANET DAC
// Este é o ÚNICO arquivo que você precisa editar para trocar textos.
// Regras de ouro: não apague vírgulas, aspas, colchetes nem chaves.
// Cada item novo = copie um bloco existente e cole por perto.
// ================================================================

// ---------- MANUAIS E ROTINAS ----------
// Campos: titulo (nome), categoria (uma das: Secretariado, Processo
// legislativo, CPIs, Gestão da DAC, Atendimento), atualizado (mês/ano),
// passos (lista numerada de passos curtos).
const MANUAIS = [
  {
    titulo: 'Trabalho pós-reunião no Legis',
    categoria: 'Secretariado',
    atualizado: 'nov/2026',
    passos: [
      'Registrar as presenças dos membros da comissão.',
      'Lançar o resultado de cada item de pauta no sistema.',
      'Registrar os pedidos de vista feitos em reunião.',
      'Conferir o relatório de votação gerado pelo Legis.',
      'Atualizar o status da reunião no sistema.'
    ]
  },
  {
    titulo: 'Pedido de vista',
    categoria: 'Processo legislativo',
    atualizado: 'nov/2026',
    passos: [
      'Conferir se o pedido de vista é tempestivo (dentro do prazo).',
      'Registrar o pedido no Legis, vinculado ao item de pauta.',
      'Avisar a presidência da comissão sobre o pedido.',
      'Ajustar o prazo de vista no sistema.',
      'Comunicar o relator da proposição.'
    ]
  },
  {
    titulo: 'Parecer com assinatura eletrônica',
    categoria: 'Processo legislativo',
    atualizado: 'out/2026',
    passos: [
      'Receber o parecer do relator (texto e minuta).',
      'Conferir a identificação da proposição no documento.',
      'Anexar o parecer no Legis vinculado ao item.',
      'Encaminhar para assinatura eletrônica do relator.',
      'Conferir o retorno da assinatura e arquivar.'
    ]
  },
  {
    titulo: 'Secretariado de CPI: instalação e atas',
    categoria: 'CPIs',
    atualizado: 'out/2026',
    passos: [
      'Preparar o ato de instalação e a pauta da primeira sessão.',
      'Registrar os presentes na sessão de instalação.',
      'Lavrar e conferir a ata de cada sessão.',
      'Publicar a ata no Legis.',
      'Arquivar os documentos da CPI em ordem cronológica.'
    ]
  },
  {
    titulo: 'Secretário substituto em faltas e férias',
    categoria: 'Gestão da DAC',
    atualizado: 'set/2026',
    passos: [
      'Identificar o substituto na escala vigente.',
      'Transferir pendências e acessos (Legis, e-mail, Teams).',
      'Comunicar a presidência da comissão sobre a substituição.',
      'Acompanhar a volta e alinhar as pendências acumuladas.',
      'Registrar o período de substituição na escala.'
    ]
  },
  {
    titulo: 'Atendimento a Presidentes de Comissão e gabinetes',
    categoria: 'Atendimento',
    atualizado: 'set/2026',
    passos: [
      'Identificar o solicitante e a comissão de origem.',
      'Registrar a demanda (assunto, prazo, documentos).',
      'Resolver ou encaminhar ao setor correto.',
      'Dar retorno em até 1 dia útil, mesmo que parcial.',
      'Anotar temas recorrentes para levar à reunião da DAC.'
    ]
  }
];

// ---------- LINKS ÚTEIS ----------
// Campos: titulo, descricao (uma linha), url.
// Use url: 'endereço a definir' enquanto não houver endereço oficial.
// URL real abre em nova aba; "endereço a definir" aparece como texto.
let LINKS = [
  {
    titulo: 'Legis',
    descricao: 'Sistema de tramitação das proposições e reuniões das comissões.',
    url: 'endereço a definir' // sistema interno, acesso pela rede da Alesp
  },
  {
    titulo: 'Regimento Interno da Alesp',
    descricao: 'Normas de funcionamento e processo legislativo da Assembleia.',
    url: 'endereço a definir'
  },
  {
    titulo: 'Constituição do Estado de São Paulo',
    descricao: 'Texto constitucional estadual, referência para pareceres e questões.',
    url: 'endereço a definir'
  },
  {
    titulo: 'Ementário de CPIs',
    descricao: 'Relação das comissões parlamentares de inquérito e seus relatórios.',
    url: 'endereço a definir'
  },
  {
    titulo: 'Banco de Projetos (Resolução 862/2009)',
    descricao: 'Acervo de projetos de lei organizados por matéria, base da Resolução 862/2009.',
    url: 'endereço a definir'
  },
  {
    titulo: 'Equipe da DAC no Teams',
    descricao: 'Canal da divisão para avisos, arquivos e conversa do dia a dia.',
    url: 'endereço a definir' // acesso pelo aplicativo Teams
  },
  {
    titulo: 'Questões de ordem',
    descricao: 'Respostas e precedentes sobre questões de ordem em comissões.',
    url: 'endereço a definir'
  },
  {
    titulo: 'Portal da Alesp',
    descricao: 'Site oficial da Assembleia Legislativa do Estado de São Paulo.',
    url: 'https://www.al.sp.gov.br'
  }
];

// ---------- TELEFONES ÚTEIS ----------
// Campos: setor, finalidade, ramal.
// ATENÇÃO: ramais abaixo são FICTÍCIOS (0000–0007) e devem ser
// substituídos pelos ramais reais da Alesp.
let TELEFONES = [
  { setor: 'Gestão da DAC', finalidade: 'Assuntos administrativos da divisão e escala de secretários.', responsavel: 'A definir', ramal: '0000' },
  { setor: 'Diretoria do Departamento de Comissões', finalidade: 'Diretrizes e decisões do Departamento de Comissões.', responsavel: 'A definir', ramal: '0001' },
  { setor: 'Plantão do secretariado', finalidade: 'Apoio imediato durante reuniões de comissão em andamento.', responsavel: 'A definir', ramal: '0002' },
  { setor: 'Suporte do Legis (TI)', finalidade: 'Problemas de acesso, lentidão e erros no sistema Legis.', responsavel: 'A definir', ramal: '0003' },
  { setor: 'Protocolo', finalidade: 'Autuação, juntada e localização de documentos físicos.', responsavel: 'A definir', ramal: '0004' },
  { setor: 'Apoio ao Plenário', finalidade: 'Articulação com as votações e sessões do Plenário.', responsavel: 'A definir', ramal: '0005' },
  { setor: 'Gabinete da Presidência', finalidade: 'Agenda e demandas direcionadas à Presidência da Alesp.', responsavel: 'A definir', ramal: '0006' },
  { setor: 'Taquigrafia e transcrição', finalidade: 'Notas taquigráficas e transcrição de áudio das reuniões.', responsavel: 'A definir', ramal: '0007' }
];

// ---------- AGENDA DE REUNIÕES (API DO LEGIS) ----------
// A agenda do topo da página Início é consultada ao vivo na API oficial do
// portal Legis — não é preciso digitar nada aqui. Chamada usada pelo app.js:
//   GET https://legis-api-portal-prd.al.sp.gov.br/colegiado/reunioes
//     ?idsStatus=2 (2 = "Convocada") &dataInicio=aaaa-mm-dd &dataFim=aaaa-mm-dd
//     &size=N &sort=dtReuniao,asc
// Documentação completa: https://legis-api-portal-prd.al.sp.gov.br/v3/api-docs
// Cada reunião vira um card clicável que abre a página no portal:
//   https://www.al.sp.gov.br/comissao/reuniao/{idReuniao}
const CONFIG_REUNIOES = {
  apiUrl: 'https://legis-api-portal-prd.al.sp.gov.br/colegiado/reunioes',
  portalUrl: 'https://www.al.sp.gov.br/comissao/reuniao/',
  statusConvocada: 2,   // id do status "Convocada"
  diasAFrente: 45,      // janela de consulta: de hoje até hoje + 45 dias
  maxItens: 30          // máximo de reuniões exibidas
};

// ---------- REUNIÕES DE RESERVA (manual; só aparece se a API falhar) ----------
// Fica [] para depender apenas da API. Se um dia precisar forçar uma lista
// manual (API fora do ar, por exemplo), use este formato:
//   { data: '24/11/2026', dia: 'terça-feira', horario: '15:00', comissao: 'CCJR',
//     nomeComissao: 'Comissão de Constituição, Justiça e Redação',
//     local: 'Sala 12', portal: 'https://www.al.sp.gov.br/comissao/reuniao/123' }
const REUNIOES_RESERVA = [];

// ---------- AVISOS DA DIVISÃO ----------
// Campos: titulo, texto. Comece com "Exemplo:" enquanto for exemplo.
const AVISOS = [
  {
    titulo: 'Reunião quinzenal da DAC',
    texto: 'Exemplo: às terças-feiras, às 10h, na sala de reuniões da DAC. Pauta de praxe e pontos trazidos pelos secretários.'
  },
  {
    titulo: 'Capacitação em Legis e Teams',
    texto: 'Exemplo: turma de dezembro para revisão dos fluxos do Legis e do canal da divisão no Teams. Inscrições pelo Teams.'
  }
];
