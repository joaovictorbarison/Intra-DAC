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
const LINKS = [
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
const TELEFONES = [
  { setor: 'Gestão da DAC', finalidade: 'Assuntos administrativos da divisão e escala de secretários.', ramal: '0000' },
  { setor: 'Diretoria do Departamento de Comissões', finalidade: 'Diretrizes e decisões do Departamento de Comissões.', ramal: '0001' },
  { setor: 'Plantão do secretariado', finalidade: 'Apoio imediato durante reuniões de comissão em andamento.', ramal: '0002' },
  { setor: 'Suporte do Legis (TI)', finalidade: 'Problemas de acesso, lentidão e erros no sistema Legis.', ramal: '0003' },
  { setor: 'Protocolo', finalidade: 'Autuação, juntada e localização de documentos físicos.', ramal: '0004' },
  { setor: 'Apoio ao Plenário', finalidade: 'Articulação com as votações e sessões do Plenário.', ramal: '0005' },
  { setor: 'Gabinete da Presidência', finalidade: 'Agenda e demandas direcionadas à Presidência da Alesp.', ramal: '0006' },
  { setor: 'Taquigrafia e transcrição', finalidade: 'Notas taquigráficas e transcrição de áudio das reuniões.', ramal: '0007' }
];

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
