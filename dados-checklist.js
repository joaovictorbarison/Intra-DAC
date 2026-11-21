// ================================================================
// CHECKLIST PARA CONFERÊNCIA DE PARECERES — conteúdo
// Transcrito do PDF “Checklist para Conferência de Pareceres”,
// com apoio do Manual do Secretário (2ª Etapa, item 4 — Registrar
// Voto do Relator), que detalha cada item de conferência.
//
// Para editar um item, mexa apenas nos textos entre aspas.
// Campos:
//   id       — identificador usado no link (#checklist/item-1)
//   numero   — número original do checklist (1 a 15)
//   titulo   — o item como aparece no PDF
//   conferir — o que deve ser verificado no voto (explicação prática)
//   corrigir — o que fazer quando o item está errado ou faltando
//   critico  — true quando o erro costuma travar a deliberação
//   nota     — observação de atualização (ex.: SPL → Legis)
// ================================================================

const CHECKLIST_PARECERES = {
  titulo: 'Checklist para conferência de pareceres',
  fonte: 'Checklist para Conferência de Pareceres (PDF da DAC)',
  revisao: 'Conteúdo original mantido; navegação e busca revisadas em nov/2026',
  intro: 'Use este checklist a cada voto de relator recebido. Confira o que deve estar correto e veja o que fazer quando algum item estiver errado ou faltando, antes de devolver o parecer ao gabinete ou ao assessor.',
  grupos: [
    {
      id: 'identificacao',
      titulo: 'Identificação do parecer',
      descricao: 'O voto precisa deixar claro de qual comissão, propositura e autoria se trata.',
      itens: [
        {
          id: 'item-1',
          numero: 1,
          titulo: 'Nome da Comissão',
          conferir: 'O voto identifica, no cabeçalho e no corpo, a comissão que está emitindo o parecer.',
          corrigir: 'Inserir o nome da comissão no cabeçalho e no corpo do voto.'
        },
        {
          id: 'item-2',
          numero: 2,
          titulo: 'Tipo e número do projeto e ano',
          conferir: 'O tipo (PL, PDL, PR, PEC etc.), o número e o ano batem com a propositura que está no sistema.',
          corrigir: 'Corrigir a identificação e repetir a conferência em todos os trechos: relatório, conclusão e assinatura.',
          critico: true
        },
        {
          id: 'item-3',
          numero: 3,
          titulo: 'Nome do autor e de todos os coautores',
          conferir: 'O autor está indicado e, quando houver coautoria, todos os coautores aparecem com a grafia correta.',
          corrigir: 'Completar a autoria e conferir a grafia dos nomes no sistema.'
        },
        {
          id: 'item-4',
          numero: 4,
          titulo: 'Ementa do projeto',
          conferir: 'A ementa transcrita no voto é a ementa oficial da propositura, sem resumo livre nem trecho faltando.',
          corrigir: 'Substituir pela ementa oficial constante do sistema e do Portal da Alesp.'
        }
      ]
    },
    {
      id: 'tramitacao',
      titulo: 'Base regimental, tramitação e emendas',
      descricao: 'Aqui estão os erros mais frequentes: tramitação desatualizada, emenda não mencionada e fundamentação regimental incompleta.',
      itens: [
        {
          id: 'item-5',
          numero: 5,
          titulo: 'Tramitação até o momento e existência de emendas ou substitutivos',
          conferir: 'O voto informa a tramitação até o momento (“em pauta nas sessões xx a yy”) e menciona eventuais emendas ou substitutivos.',
          corrigir: 'Atualizar a tramitação e listar as emendas e os substitutivos existentes.',
          critico: true
        },
        {
          id: 'item-6',
          numero: 6,
          titulo: 'Parágrafo do artigo 31 do Regimento correspondente à comissão',
          conferir: 'A fundamentação cita o parágrafo do artigo 31 do Regimento Interno que corresponde à competência da comissão.',
          corrigir: 'Ajustar a fundamentação regimental para o parágrafo correto da comissão.'
        },
        {
          id: 'item-7',
          numero: 7,
          titulo: 'Emenda ou substitutivo de pauta mencionado no relatório e na conclusão',
          conferir: 'Emenda ou substitutivo apresentado na fase de pauta aparece mencionado nos dois lugares: no relatório e na conclusão do voto.',
          corrigir: 'Incluir a menção à emenda ou ao substitutivo de pauta no relatório e na conclusão.',
          critico: true
        },
        {
          id: 'item-8',
          numero: 8,
          titulo: 'Emenda ou substitutivo de comissão anterior',
          conferir: 'Se o projeto recebeu emenda ou substitutivo em comissão anterior, o relator se manifesta expressamente sobre isso. Conferir o andamento no Portal e no sistema.',
          corrigir: 'Incluir a manifestação sobre a emenda ou o substitutivo da comissão anterior, no relatório e na conclusão.',
          critico: true,
          nota: 'O checklist original manda conferir o andamento no Portal/SPL. Como o SPL foi substituído pelo Legis, confira também o andamento no Legis.'
        },
        {
          id: 'item-15',
          numero: 15,
          titulo: 'Emenda ao artigo correto do projeto original',
          conferir: 'No caso de emenda, ela efetivamente se refere ao artigo correto do projeto original.',
          corrigir: 'Conferir a numeração do artigo no projeto original e corrigir a remissão feita pela emenda.'
        }
      ]
    },
    {
      id: 'merito',
      titulo: 'Mérito e documentação',
      descricao: 'Itens que dependem do tipo de comissão e da matéria. Use os quadros de referência no fim da página para saber quando a CCJR e a CFOP analisam o mérito.',
      itens: [
        {
          id: 'item-9',
          numero: 9,
          titulo: 'Falta de manifestação sobre o mérito',
          conferir: 'Nas comissões de mérito — e nas demais quando demandadas — o relator se manifesta expressamente sobre o mérito da propositura.',
          corrigir: 'Solicitar ao relator manifestação expressa sobre o mérito, sem substituir a análise por considerações apenas formais.'
        },
        {
          id: 'item-10',
          numero: 10,
          titulo: 'Documentação incompleta, recomendando substitutivo ou contrária',
          conferir: 'A matéria exige documentação externa? A documentação sugere substitutivo (comum em projetos de denominação)? A documentação técnica é contrária (principalmente nos Municípios de Interesse Turístico — MIT)?',
          corrigir: 'Apontar a pendência documental e aguardar a resposta antes de levar o voto à deliberação.'
        }
      ]
    },
    {
      id: 'conclusao',
      titulo: 'Conclusão, anexos e assinatura',
      descricao: 'O fechamento do voto é onde costumam faltar informações e onde o relator esquece de assinar.',
      itens: [
        {
          id: 'item-11',
          numero: 11,
          titulo: 'Conclusão do voto faltando informação',
          conferir: 'A conclusão menciona a emenda de pauta e a emenda de comissão anterior, usa o número correto do projeto e está clara o suficiente para orientar a votação.',
          corrigir: 'Reescrever a conclusão de forma completa, com o número correto e todas as emendas mencionadas.',
          critico: true
        },
        {
          id: 'item-12',
          numero: 12,
          titulo: 'Deliberação conclusiva não mencionada',
          conferir: 'Quando a deliberação é conclusiva, o relator menciona essa circunstância no relatório e no voto, com o dispositivo regimental correspondente.',
          corrigir: 'Incluir a deliberação conclusiva e o dispositivo regimental no relatório e na conclusão.'
        },
        {
          id: 'item-13',
          numero: 13,
          titulo: 'Mais de um projeto anexado',
          conferir: 'Havendo um ou mais projetos anexados ao principal, o relator se manifesta sobre todos — escolhendo um para aprovação e rejeitando os demais, ou rejeitando todos.',
          corrigir: 'Exigir manifestação sobre cada projeto anexado, com o resultado de cada um.',
          critico: true
        },
        {
          id: 'item-14',
          numero: 14,
          titulo: 'Ausência do nome do relator ao final',
          conferir: 'O nome do relator aparece ao final do voto.',
          corrigir: 'Incluir o nome do relator ao final, conforme o modelo do parecer.'
        }
      ]
    }
  ],
  referencias: [
    {
      id: 'ref-anexados',
      tipo: 'regra',
      titulo: 'Projetos anexados',
      texto: 'A comissão de mérito deve se manifestar sobre todos os projetos, escolhendo um para aprovação e rejeitando os demais (ou rejeitando todos). A medida visa cumprir o objetivo de orientar a votação do plenário, conforme orientação da SGP.'
    },
    {
      id: 'ref-ccjr',
      tipo: 'lista',
      titulo: 'CCJR fala quanto ao mérito nos casos de',
      itens: [
        'Reforma da Constituição.',
        'Licença ao Governador para interromper o exercício das suas funções ou ausentar-se do Estado.',
        'Poder Judiciário.',
        'Ministério Público.',
        'Defensoria Pública.',
        'Declaração de utilidade pública de associações civis.',
        'Consolidação de leis e revogação expressa de proposições legislativas não recepcionadas por normas constitucionais.'
      ]
    },
    {
      id: 'ref-cfop',
      tipo: 'lista',
      titulo: 'CFOP analisa o mérito quando a matéria trata de',
      itens: [
        'Proposições e assuntos que concorram para aumentar ou diminuir a despesa e a receita pública.',
        'Atividade financeira do Estado.',
        'Fixação de subsídios e ajuda de custo dos Deputados, do Governador e do Vice-Governador.',
        'Projeto de lei orçamentária, PPA, LDO e LOA.',
        'Projetos referentes à abertura de crédito.',
        'Parecer sobre comunicação do Tribunal de Contas referente à ilegalidade de despesas decorrentes de contrato.',
        'Organização ou reorganização de repartições da administração direta ou indireta aplicadas a esses fins.'
      ]
    }
  ]
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CHECKLIST_PARECERES };
}
