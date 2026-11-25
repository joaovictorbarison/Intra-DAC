// ================================================================
// BASE DE CONHECIMENTO DA DAC — fontes para o Assistente Regimental
// Cada item: { id, fonte, referencia, texto }
//   fonte: "Regimento Interno" | "Constituição Estadual" | "Manual do Secretário"
//   referencia: artigo/seção (ex.: "Art. 57, §1º, RI")
//   texto: trecho literal ou resumo fiel do dispositivo.
//
// Como adicionar novos itens:
//   1. Acrescente um novo objeto ao array BASE_CONHECIMENTO_DAC.
//   2. Use um id único (ex.: "ri-57-vista", "ce-13-convocacao").
//   3. Prefira trechos curtos e literais, citando a fonte e a referência.
//   4. No futuro, adicione itens com fonte "Questão de Ordem" (ex.:
//      { id: "qo-263-2008", fonte: "Questão de Ordem", referencia: "QO 263/2008",
//        texto: "..." }) para cobrir entendimentos da Presidência.
// ================================================================

const BASE_CONHECIMENTO_DAC = [
  {
    id: "ri-57-vista-prazos",
    fonte: "Regimento Interno",
    referencia: "Art. 57, §1º, RI",
    texto: "Vista: prazos de 2 dias em regime de prioridade e 3 dias em regime de tramitação ordinária. Não se concederá nova vista a quem já a tenha obtido (Art. 57, §3º)."
  },
  {
    id: "ri-49-quorum",
    fonte: "Regimento Interno",
    referencia: "Art. 49, RI",
    texto: "Quórum de abertura e deliberação das comissões: maioria absoluta de seus membros (6 ou 7 membros nas comissões de 11 membros)."
  },
  {
    id: "ri-54-relator-prazo",
    fonte: "Regimento Interno",
    referencia: "Art. 54, §1º, RI",
    texto: "Prazo para emissão de parecer pelo relator: 2 dias em regime de urgência, 10 dias em regime de prioridade, 30 dias em regime de tramitação ordinária, contados da entrada do projeto na comissão."
  },
  {
    id: "ri-45-convocacao",
    fonte: "Regimento Interno",
    referencia: "Art. 45, RI",
    texto: "Convocação de reunião extraordinária: pelo Presidente da Comissão de ofício ou por requerimento de 1/3 dos membros, com publicação no Diário Oficial com 24 horas de antecedência."
  },
  {
    id: "ri-46-pauta",
    fonte: "Regimento Interno",
    referencia: "Art. 46, RI",
    texto: "Pauta: é necessário dar publicidade à pauta a ser discutida com 24 horas de antecedência. É o Presidente da Comissão quem decide a pauta."
  },
  {
    id: "ce-13-convocacao-secretario",
    fonte: "Constituição Estadual",
    referencia: "Art. 13, §1º, II, CE-SP",
    texto: "Convocação de Secretário de Estado: as comissões podem convocar Secretário de Estado para prestar pessoalmente, no prazo de 30 dias, informações sobre assunto previamente determinado; a ausência sem justificativa importa crime de responsabilidade."
  },
  {
    id: "manual-secretario-checklist",
    fonte: "Manual do Secretário",
    referencia: "Manual do Secretário de Comissões — Checklist",
    texto: "Checklist para conferência de pareceres: verificar nome da comissão, tipo e número do projeto, autor, ementa, tramitação, conclusão do voto e presença do nome do relator ao final."
  },
  {
    id: "ri-74-voto-separado",
    fonte: "Regimento Interno",
    referencia: "Art. 74, §2º, RI",
    texto: "Voto em separado: quando o voto for fundamentado ou determinar conclusão diversa da do parecer, toma a denominação de voto em separado; pode ser apresentado por membro da comissão a qualquer momento."
  }
];
