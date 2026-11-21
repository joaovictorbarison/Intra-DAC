// ================================================================
// MANUAL DO SECRETÁRIO DE COMISSÕES — conteúdo
// Transcrito do PDF “Manual do Secretário de Comissões —
// Procedimentos Passo a Passo” (versão de 31/07/2024).
//
// IMPORTANTE: o manual original foi escrito para o SPL. O SPL foi
// substituído pelo Legis. Por isso todo bloco de SPL aparece com o
// selo “Descontinuado” e pode ser ocultado na tela. As rotinas de
// Alesp Sem Papel, e-mail e processo físico continuam válidas.
// Onde o caminho no Legis ainda não foi documentado, o procedimento
// traz o aviso “Lacuna a preencher”.
//
// Estrutura:
//   SISTEMAS_MANUAL   — nome e situação de cada sistema
//   MANUAL_SECRETARIO — partes > procedimentos > blocos por sistema
//   MODELOS_DESPACHO  — textos prontos com campos {{...}}
// ================================================================

const SISTEMAS_MANUAL = {
  'sem-papel': { nome: 'Alesp Sem Papel', estado: 'atual', descricao: 'Processo digital.' },
  'email': { nome: 'E-mail', estado: 'atual', descricao: 'Comunicações oficiais da comissão.' },
  'fisico': { nome: 'Processo físico', estado: 'atual', descricao: 'Carimbos, juntadas e assinaturas no papel.' },
  'pasta': { nome: 'Pastas da rede', estado: 'atual', descricao: 'Modelos e documentos compartilhados.' },
  'portal': { nome: 'Portal da Alesp', estado: 'atual', descricao: 'Consulta pública.' },
  'spl': { nome: 'SPL', estado: 'descontinuado', descricao: 'Substituído pelo Legis.' }
};

const MANUAL_SECRETARIO = {
  titulo: 'Manual do Secretário de Comissões',
  subtitulo: 'Procedimentos passo a passo — das rotinas iniciais à reunião',
  fonte: 'Manual do Secretário de Comissões — Procedimentos Passo a Passo (PDF, versão 31/07/2024)',
  intro: 'O manual completo, organizado por etapa e por sistema. Use a busca para chegar direto ao procedimento, marque os passos já executados e copie os modelos de despacho e de e-mail.',
  avisoSpl: 'Este manual foi escrito para o SPL. Como o SPL foi substituído pelo Legis, os trechos de SPL aparecem com o selo “Descontinuado” e podem ser ocultados na barra de ferramentas. As rotinas de Alesp Sem Papel, e-mail e processo físico continuam valendo.',
  partes: [
    {
      id: 'etapa-1',
      rotulo: 'Entrada da propositura',
      titulo: 'Entrada da propositura na comissão',
      resumo: 'Receber, dar entrada e avisar o Presidente para que designe os relatores.',
      procedimentos: [
        {
          id: 'receber-propositura',
          numero: '1',
          titulo: 'Receber a propositura',
          resumo: 'Receber a propositura no Alesp Sem Papel e conferir o processo físico com o número da remessa.',
          quando: 'Assim que a propositura chega à comissão, antes de dar entrada.',
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Clique em “Eventos de Gestão”.',
                'Clique em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão da qual você faz parte.',
                'Localize a propositura no campo “Entrada”.',
                'Clique em “Receber”.'
              ],
              notas: [
                'Recebimento em lote: marque “Habilitar recebimento em lote”, selecione as proposituras e clique em “Receber”.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Guia de Trânsito > Recebimento.',
                'Selecione a comissão.',
                'Digite a data de recebimento da propositura.',
                'Clique em “Consultar Guias a Receber”.',
                'Confira o processo físico com o número da remessa.',
                'Selecione a remessa correspondente.',
                'Clique em “Receber”.'
              ],
              notas: [
                'É possível alterar a data para o momento anterior em que a propositura foi recebida fisicamente.'
              ]
            }
          ]
        },
        {
          id: 'dar-entrada',
          numero: '2',
          titulo: 'Dar entrada à propositura na comissão',
          resumo: 'Registrar a entrada no processo físico e no processo digital, com o despacho padrão.',
          quando: 'Depois de receber a propositura, ao iniciar o trabalho na comissão.',
          blocos: [
            {
              sistema: 'fisico',
              passos: [
                'Usar o carimbo de entrada.',
                'Registrar a data de entrada.',
                'Assinar ou colher a assinatura da Secretária ou do Secretário da Comissão.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Clique em “Eventos de Gestão”.',
                'Clique em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão da qual você faz parte.',
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão da qual você faz parte.',
                'Digite o despacho: “Entrada na [sigla da Comissão] em dia/mês/ano”.',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ],
              notas: [
                'Cautela: é possível clicar apenas em “Tramitar”, antes de assinar, para revisar. A propositura fica na “Saída” do sistema até a assinatura.',
                'Lote: em “Mesa de Trabalho”, selecione o tipo de propositura, o “Setor Atual” e a “Atividade Atual” (Andamento na Comissão), clique em “Pesquisar”, selecione as proposituras, clique em “Enviar em lote” e repita ação, setor destino e despacho.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Selecione a propositura correspondente.',
                'Registre a data de entrada.',
                'Clique em “Gravar”.'
              ],
              notas: [
                'É possível alterar a data para o momento anterior em que o processo foi recebido fisicamente.',
                'É possível registrar a entrada de várias proposituras de uma só vez, selecionando cada uma pelas caixinhas.'
              ]
            }
          ]
        },
        {
          id: 'informar-presidente',
          numero: '3',
          titulo: 'Informar o Presidente da comissão da entrada',
          resumo: 'Avisar o Presidente por e-mail para que ele designe os relatores, e registrar o encaminhamento no processo digital.',
          quando: 'Depois de dar entrada às proposituras.',
          alertas: [
            'Verifique se o relator designado é membro efetivo da comissão.'
          ],
          blocos: [
            {
              sistema: 'email',
              passos: [
                'Faça login com a sigla da comissão em minúsculas e a senha institucional da comissão.',
                'Em “Para”, informe o e-mail do Presidente.',
                'Em “Com Cópia (CC)”, informe o e-mail do assessor.',
                'Em “Assunto”, escreva “Distribuição de Proposituras”.',
                'Monte o corpo do e-mail conforme o modelo abaixo.',
                'Anexe a lista de proposituras, se necessário.',
                'Coloque aviso de recebimento.'
              ],
              notas: [
                'O PDF original trazia a senha do e-mail em texto aberto. A senha foi omitida desta página de propósito; use a credencial institucional vigente.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão da qual você faz parte.',
                'Digite o despacho: “Encaminhado à Presidência da [sigla da Comissão] em dia/mês/ano”.',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ]
            }
          ],
          modelos: [
            {
              id: 'email-distribuicao',
              titulo: 'Modelo de e-mail ao Presidente — distribuição',
              texto: 'Senhor Presidente,\n\nValemo-nos deste e-mail para informar que esta Secretaria deu entrada à(s) propositura(s) abaixo relacionada(s). Diante disso, cabe a Vossa Excelência designar o Relator dentre os membros efetivos desta Comissão, conforme inciso V do artigo 38 do Regimento Interno.\n\nProposituras:\n[enumerar número, autoria e ementa]\n\nSem mais, aguardamos a resposta a este e-mail indicando o(a) Deputado(a) designado(a) como Relator(a), a fim de que possamos dar andamento ao trâmite legislativo.\n\nAtenciosamente,\n[assinatura]'
            }
          ]
        }
      ]
    },
    {
      id: 'etapa-2',
      rotulo: 'Distribuição e voto do relator',
      titulo: 'Distribuição da propositura ao relator',
      resumo: 'Designar, informar e registrar o voto do relator, o voto em separado, a cota, a devolução sem voto e o voto vencedor.',
      procedimentos: [
        {
          id: 'distribuir-relator',
          numero: '1',
          titulo: 'Distribuir a propositura ao relator',
          resumo: 'Depois da resposta do Presidente com os relatores designados, distribuir cada propositura ao relator correspondente.',
          quando: 'Ao receber o e-mail do Presidente com os relatores designados.',
          alertas: [
            'Confira se o relator designado é membro efetivo da comissão.',
            'O prazo para elaborar o voto é, em regra, de 10 dias.'
          ],
          blocos: [
            {
              sistema: 'fisico',
              passos: [
                'Usar o carimbo de distribuição.',
                'Registrar o nome da Deputada ou do Deputado.',
                'Registrar o prazo, geralmente de 10 dias, para elaborar o voto.',
                'Registrar a data de distribuição.',
                'Colher a assinatura do Presidente ou juntar o e-mail de designação.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Clique em “Eventos de Gestão” e depois em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão.',
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Distribuído a(o) Deputada(o) [nome] em dia/mês/ano”.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Cautela: é possível clicar apenas em “Tramitar” antes de assinar, revisar na “Saída” e assinar depois.',
                'Lote: use “Mesa de Trabalho” > filtros > “Enviar em lote” com o mesmo despacho.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura correspondente ao processo físico.',
                'Registre o prazo para o relator elaborar o voto (em regra, 10 dias).',
                'Selecione o nome do relator.',
                'Clique em “Designar”.'
              ]
            }
          ]
        },
        {
          id: 'redistribuir-relator',
          numero: '2',
          titulo: 'Redistribuir a propositura ao relator',
          resumo: 'Trocar o relator quando houver devolução sem voto, substituição de membros ou mudança na Presidência da comissão.',
          quando: 'Quando o deputado devolve sem voto, quando há substituição de membros ou quando muda a Presidência da comissão.',
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite um dos despachos de redistribuição conforme o motivo.',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ],
              notas: [
                'Há três despachos possíveis: substituição de membros, devolução sem voto e alteração da Presidência. Use os modelos de despacho no fim da página.'
              ]
            },
            {
              sistema: 'email',
              passos: [
                'Faça login com a sigla da comissão e a senha institucional.',
                'Em “Para”, informe o e-mail do Presidente.',
                'Em “Com Cópia (CC)”, informe o e-mail do assessor.',
                'Em “Assunto”, escreva “Distribuição de Proposituras”.',
                'Monte o corpo conforme o modelo abaixo.',
                'Coloque aviso de recebimento.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Usar o carimbo de redistribuição.',
                'Registrar o nome da Deputada ou do Deputado.',
                'Registrar o prazo, geralmente de 10 dias, para elaborar o voto.',
                'Registrar a data de distribuição.',
                'Colher a assinatura do Presidente ou juntar o e-mail de designação.'
              ]
            },
            {
              sistema: 'sem-papel',
              titulo: 'Registrar a nova distribuição no processo digital',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Redistribuído a(o) Deputada(o) [nome] em dia/mês/ano”.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Vale a mesma observação de cautela: é possível tramitar sem assinar, revisar na “Saída” e assinar depois.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Registre o prazo para o relator elaborar o voto (em regra, 10 dias).',
                'Selecione o nome do novo relator.',
                'Clique em “Designar”.'
              ]
            }
          ],
          modelos: [
            {
              id: 'email-redistribuicao',
              titulo: 'Modelo de e-mail ao Presidente — redistribuição',
              texto: 'Senhor Presidente,\n\nValemo-nos deste e-mail para informar que nesta Secretaria tramita(m) a(s) propositura(s) abaixo relacionada(s) sem Voto. Diante disso, cabe a Vossa Excelência designar o Relator dentre os membros efetivos desta Comissão, conforme inciso V do artigo 38 do Regimento Interno.\n\nProposituras:\n[enumerar número, autoria e ementa]\n\nSem mais, aguardamos a resposta a este e-mail indicando o(a) Deputado(a) designado(a) como Relator(a), a fim de que possamos dar andamento ao trâmite legislativo.\n\nAtenciosamente,\n[assinatura]'
            }
          ]
        },
        {
          id: 'informar-relator',
          numero: '3',
          titulo: 'Informar o relator sobre a proposição',
          resumo: 'Avisar o deputado designado por e-mail, com a lista de proposituras e o prazo de 10 dias.',
          quando: 'Quando o Presidente designar o relator para emissão do voto.',
          blocos: [
            {
              sistema: 'email',
              passos: [
                'Faça login com a sigla da comissão e a senha institucional.',
                'Em “Para”, informe o e-mail do deputado relator.',
                'Em “Com Cópia (CC)”, informe o e-mail do assessor.',
                'Em “Assunto”, escreva “Distribuição de Proposituras ao Relator”.',
                'Monte o corpo conforme o modelo abaixo.',
                'Anexe a lista de proposituras gerada pelo sistema.',
                'Coloque aviso de recebimento.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Gere a lista de proposituras no SPL para anexar ao e-mail.',
                'Confira se o nome do relator e o prazo estão corretos antes do envio.'
              ],
              notas: [
                'A geração da lista era feita no SPL. No Legis, confirme com a DAC/TI o relatório equivalente.'
              ]
            }
          ],
          modelos: [
            {
              id: 'email-relator',
              titulo: 'Modelo de e-mail ao relator',
              texto: 'Senhor Deputado(a),\n\nCom o objetivo de viabilizar o regular trâmite legislativo, esta Secretaria distribui as proposituras abaixo relacionadas, para as quais Vossa Excelência foi designado(a) Relator(a) pelo(a) Presidente desta Comissão, a fim de exarar seu Voto, no prazo de 10 dias.\n\n[Lista de proposituras]\n\nAtenciosamente,\n[assinatura]'
            }
          ]
        },
        {
          id: 'registrar-voto-relator',
          numero: '4',
          titulo: 'Registrar o voto do relator',
          resumo: 'Conferir o voto com o checklist e registrá-lo no processo digital, no físico e no sistema.',
          quando: 'Quando o relator profere o voto sobre a propositura.',
          alertas: [
            'A conferência do voto é feita com o Checklist para Conferência de Pareceres. Abra o checklist na aba própria e marque item por item.'
          ],
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Recebido do(a) Relator(a), Deputado(a) [nome], pela [nome da Comissão], com voto em dia/mês/ano.”',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Lote: use a “Mesa de Trabalho” com os filtros e “Enviar em lote”.',
                'Cautela: é possível tramitar sem assinar e revisar na “Saída”.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Carimbar o verso da folha anterior com o carimbo “JUNTADA” de voto.',
                'Juntar o voto do relator ao processo.',
                'Juntar o e-mail do voto ao processo, se o voto não estiver assinado.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — primeiro modo (Conferência de Pareceres)',
              passos: [
                'Acesse SPL > Documentação > Conferência Pareceres.',
                'Selecione a propositura e digite número e ano.',
                'Clique em “Pesquisar” e depois em “Nova Manifestação”.',
                'Em “Tipo de Parecer”, selecione “Voto do Relator”.',
                'Preencha sempre quatro campos: data do parecer; classificação (resultado do voto, com breve resumo da conclusão se necessário); relator; comissão.',
                'Clique em “Escolher arquivo” e anexe o voto, geralmente recebido por e-mail do gabinete.',
                'Clique em “Salvar”.'
              ],
              notas: [
                'O arquivo deve ser anexado apenas no formato Word 2003/1997.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — segundo modo (Comissões > Propositura)',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Com Voto” e clique em “Devolvido”.',
                'Selecione o relator e clique em “Inserir nova Manifestação”.',
                'Clique em “Editar” sobre o Voto do Relator.',
                'Selecione “Manifestação” e, no campo classificação, a posição do relator.',
                'Redija, se necessário, um breve resumo da conclusão.',
                'Clique em “Salvar”.',
                'Acesse SPL > Documentação > Conferência Pareceres, pesquise a propositura, clique em “Nova Manifestação” e não preencha os quatro campos.',
                'Anexe o arquivo do voto e clique em “Salvar”.'
              ]
            }
          ]
        },
        {
          id: 'registrar-voto-separado',
          numero: '5',
          titulo: 'Registrar o voto em separado',
          resumo: 'Registrar a manifestação do deputado que discorda do voto do relator, após a mesma conferência do voto principal.',
          quando: 'Quando um deputado discorda do voto do relator e apresenta voto em separado.',
          alertas: [
            'Faça a mesma conferência do voto do relator antes de registrar.'
          ],
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Recebido Voto em Separado do(a) Deputado(a) [nome], pela [nome da Comissão], com voto em dia/mês/ano.”',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Lote e cautela seguem o mesmo padrão do voto do relator.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Carimbar o verso da folha anterior com “JUNTADA” de voto em separado.',
                'Juntar o voto em separado ao processo.',
                'Juntar o e-mail do voto ao processo, se não estiver assinado.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — primeiro modo (Conferência de Pareceres)',
              passos: [
                'Acesse SPL > Documentação > Conferência Pareceres.',
                'Selecione a propositura, digite número e ano e clique em “Pesquisar”.',
                'Clique em “Nova Manifestação” e selecione o tipo “Voto em Separado”.',
                'Preencha data do parecer, classificação (resultado do voto), relator e comissão.',
                'Anexe o arquivo do voto e clique em “Salvar”.'
              ],
              notas: [
                'O arquivo deve ser anexado apenas no formato Word 2003/1997.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — segundo modo (Comissões > Propositura)',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Com Voto” e clique em “Devolvido”.',
                'Selecione o relator e clique em “Inserir nova Manifestação”.',
                'Clique em “Editar” sobre o voto e selecione “Voto em Separado”.',
                'No campo classificação, selecione a posição do deputado e redija um breve resumo, se necessário.',
                'Clique em “Salvar”.',
                'Acesse SPL > Documentação > Conferência Pareceres, pesquise a propositura, clique em “Nova Manifestação”, não preencha os quatro campos, anexe o arquivo e clique em “Salvar”.'
              ]
            }
          ]
        },
        {
          id: 'registrar-cota',
          numero: '6',
          titulo: 'Registrar a cota',
          resumo: 'Formalizar o pedido de documento ou de anexação feito pelo relator, com o despacho e o documento no processo digital.',
          quando: 'Quando a propositura depende de documento oficial ou de anexação de outra propositura.',
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Devolvido com cota em dia/mês/ano, solicitando [pedido feito pelo relator].”',
                'Clique em “Novo Documento”.',
                'Em “Tipo”, selecione “Cota”; em “Setor”, a comissão; digite a data e o assunto.',
                'Anexe o documento da cota em PDF e clique em “Inserir”.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Cautela: é possível tramitar sem assinar e revisar na “Saída”.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Carimbar o verso da folha anterior com “JUNTADA” de cota.',
                'Juntar a cota ao processo.',
                'Juntar o e-mail da cota ao processo, se a cota não estiver assinada.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — primeiro modo (Conferência de Pareceres)',
              passos: [
                'Acesse SPL > Documentação > Conferência Pareceres.',
                'Selecione a propositura, digite número e ano e clique em “Pesquisar”.',
                'Clique em “Nova Manifestação” e selecione o tipo “Cota”.',
                'Preencha data do parecer, classificação (resultado da cota), relator e comissão.',
                'Anexe o arquivo da cota e clique em “Salvar”.'
              ],
              notas: [
                'O arquivo deve ser anexado apenas no formato Word 2003/1997.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — segundo modo (Comissões > Propositura)',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Com Voto” e clique em “Devolvido”.',
                'Selecione o relator e clique em “Inserir nova Manifestação”.',
                'Clique em “Editar” sobre o voto e selecione “Cota”.',
                'No campo classificação, escolha a opção correspondente ao resultado da cota e redija um breve resumo, se necessário.',
                'Clique em “Salvar”.',
                'Acesse SPL > Documentação > Conferência Pareceres, pesquise a propositura, clique em “Nova Manifestação”, não preencha os quatro campos, anexe o arquivo e clique em “Salvar”.'
              ]
            }
          ],
          notasGerais: [
            'Quando a cota pede documentação ao autor: avise o autor por e-mail, junte a resposta ao processo e avise o relator de que a cota foi respondida, para que ele providencie nova manifestação.',
            'Quando a cota pede a anexação de uma propositura a outra: junte a cota ao processo e leve o tema à pauta da reunião para deliberação.'
          ]
        },
        {
          id: 'registrar-devolucao-sem-voto',
          numero: '7',
          titulo: 'Registrar devolução de proposição sem voto',
          resumo: 'Registrar a devolução sem voto e encaminhar à Presidência para nova indicação de relator.',
          quando: 'Quando o relator decide não proferir o voto e devolve a propositura.',
          alertas: [
            'Depois deste registro, siga novamente o item 3 da Primeira Etapa (informar o Presidente) para que um novo relator seja designado.'
          ],
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite os dois despachos: “1. Devolvido sem voto pelo relator Deputado(a) [nome] em dia/mês/ano” e “2. Encaminhado à Presidência da [nome da Comissão] para nova indicação de relator”.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Lote e cautela seguem o padrão dos demais despachos.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Carimbar o verso da folha anterior com o carimbo “DEVOLVIDO SEM VOTO”.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Sem Voto”.',
                'Clique em “Devolvido”.'
              ]
            }
          ]
        },
        {
          id: 'registrar-voto-vencedor',
          numero: '8',
          titulo: 'Registrar o voto vencedor',
          resumo: 'Registrar o voto do novo relator designado depois que o voto do relator foi derrotado em votação nominal.',
          quando: 'Quando o voto do relator é derrotado sem que exista voto em separado e o Presidente designa novo relator para redigir o voto vencedor.',
          alertas: [
            'Depois de registrar o voto vencedor, retire a propositura da pauta anterior e inclua-a para “Ciência do Vencedor” na próxima pauta.'
          ],
          blocos: [
            {
              sistema: 'spl',
              titulo: 'SPL — primeiro modo (Conferência de Pareceres)',
              passos: [
                'Acesse SPL > Documentação > Conferência Pareceres.',
                'Selecione a propositura, digite número e ano e clique em “Pesquisar”.',
                'Clique em “Nova Manifestação” e selecione o tipo “Voto Vencedor”.',
                'Preencha data do parecer, classificação (resultado do voto), relator e comissão.',
                'Anexe o arquivo do voto e clique em “Salvar”.'
              ],
              notas: [
                'O arquivo deve ser anexado apenas no formato Word 2003/1997.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — segundo modo (Comissões > Propositura)',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Com Voto” e clique em “Devolvido”.',
                'Selecione o relator e clique em “Inserir nova Manifestação”.',
                'Clique em “Editar” sobre o voto e selecione “Voto Vencedor”.',
                'No campo classificação, selecione a posição do relator e redija um breve resumo, se necessário.',
                'Clique em “Salvar”.',
                'Acesse SPL > Documentação > Conferência Pareceres, pesquise a propositura, clique em “Nova Manifestação”, não preencha os quatro campos, anexe o arquivo e clique em “Salvar”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — retirar da pauta anterior',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione o item objeto do voto vencedor.',
                'Clique em “Retirar”.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Recebido do Relator designado para redigir o Voto Vencedor, Deputado [nome], pela [nome da Comissão], com voto em dia/mês/ano.”',
                'Clique em “Tramitar e assinar”.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Carimbar o verso da folha anterior com “JUNTADA” de voto.',
                'Juntar o voto do relator ao processo.',
                'Juntar o e-mail do voto ao processo, se não estiver assinado.'
              ]
            }
          ]
        },
        {
          id: 'anexar-documentos',
          numero: '9',
          titulo: 'Anexar documentos acessórios à propositura',
          resumo: 'Receber e vincular requerimentos externos, como coautoria ou juntada de documentos, à propositura correspondente.',
          quando: 'Quando chega um requerimento externo ao processo legislativo que precisa ser juntado à propositura.',
          blocos: [
            {
              sistema: 'sem-papel',
              titulo: 'Receber e dar entrada ao requerimento',
              passos: [
                'Clique em “Eventos de Gestão” e depois em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão.',
                'Localize a propositura na “Entrada” e clique em “Receber”.',
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Entrada na [sigla da Comissão] em dia/mês/ano”.',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ]
            },
            {
              sistema: 'sem-papel',
              titulo: 'Juntar o requerimento à propositura',
              passos: [
                'Anote o número e o ano do Processo Legislativo vinculado à propositura, na terceira coluna do Alesp Sem Papel.',
                'Marque a caixinha do requerimento.',
                'Clique em “Juntar/Relacionar processos”.',
                'Em “Tipo”, selecione “Anexação”.',
                'Digite o número e o ano e clique em “Confirmar”.',
                'Digite o despacho: “Segue juntada de Requerimento de [assunto, por exemplo Coautoria]”.',
                'Clique em “Confirmar”.'
              ]
            },
            {
              sistema: 'sem-papel',
              titulo: 'Devolver o processo à mesa de trabalho',
              passos: [
                'Confira se o requerimento foi vinculado à propositura.',
                'Clique em “Eventos de Gestão” e depois em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão.',
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho: “Segue o processo para providências.”',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'etapa-3',
      rotulo: 'Criação da reunião',
      titulo: 'Criação de reuniões',
      resumo: 'Agendar, cadastrar, montar a pauta, publicar o comunicado e informar os deputados.',
      procedimentos: [
        {
          id: 'agendar-reuniao',
          numero: '1',
          titulo: 'Agendar a reunião',
          resumo: 'Verificar a disponibilidade dos plenarinhos e reservar a sala com a assessoria do DECO.',
          quando: 'Quando houver proposituras em quantidade razoável para deliberação, ou por solicitação do Presidente.',
          alertas: [
            'O comunicado ou a convocação deve ser publicado no Diário Oficial pelo menos dois dias antes da reunião. Exemplo: reunião na quarta-feira exige publicação até a segunda-feira.'
          ],
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Verifique a disponibilidade dos “Plenarinhos” na sala do Departamento de Comissões (DECO).',
                'Combine a reserva com a assessoria que detém a agenda física.',
                'Agende a reunião e anote data, horário e local.',
                'Calcule a data-limite de publicação do comunicado ou da convocação.'
              ]
            }
          ]
        },
        {
          id: 'criar-reuniao',
          numero: '2',
          titulo: 'Criar a reunião',
          resumo: 'Cadastrar número, tipo de convocação, data, hora, Presidente, local e assunto da reunião.',
          quando: 'Depois de agendar a sala e antes de montar a pauta.',
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente e registre aqui quando estiver validado.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Cadastro de Reunião.',
                'Clique em “Nova”.',
                'Registre o número da reunião (ordinal e por ano).',
                'Selecione o “Tipo de Convocação”: Ordinária, Especial (eleição de Presidente e Vice) ou Extraordinária (fora do período normal).',
                'Não selecione nada no campo “Período”.',
                'Registre a data e a hora da reunião.',
                'Selecione o Presidente da comissão.',
                'Selecione o local interno escolhido.',
                'Registre o assunto da reunião, começando com letra minúscula e usando verbo no infinitivo.',
                'Clique em “Salvar”.',
                'Não libere “Data” nem “Comunicado” ainda.'
              ],
              notas: [
                'Texto padrão de assunto: “apreciar a pauta anexa e tratar de outros assuntos de interesse da Comissão”.',
                'Se não houver quórum na realização, mantenha o mesmo número da reunião.'
              ]
            }
          ]
        },
        {
          id: 'criar-pauta',
          numero: '3',
          titulo: 'Criar a pauta da reunião',
          resumo: 'Enviar as proposituras para a pauta, inserir requerimentos e itens de ciência, visualizar e baixar o PDF.',
          quando: 'Depois de criar a reunião.',
          alertas: [
            'É possível selecionar no máximo 10 proposituras por vez.'
          ],
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Selecione os projetos pelas caixinhas.',
                'Em “Reuniões Disponíveis”, selecione a reunião.',
                'Clique em “Enviar para Pauta”.',
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião em “Reuniões Disponíveis”.',
                'Verifique se todos os itens exigidos pelo Presidente constam da pauta.',
                'Clique em “Inserir Texto” e registre a sequência de requerimentos e itens para ciência.',
                'Clique em “Visualizar” para gerar a pauta em PDF.',
                'Baixe a pauta na pasta da comissão.'
              ]
            }
          ]
        },
        {
          id: 'criar-comunicado',
          numero: '4',
          titulo: 'Criar o comunicado ou a convocação da reunião',
          resumo: 'Gerar o comunicado, editar no Word, subir o arquivo e publicar.',
          quando: 'Depois de montar a pauta.',
          alertas: [
            'Em reunião especial, selecione apenas os efetivos, não os substitutos.'
          ],
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Comunicado/Convocação.',
                'Selecione a reunião criada.',
                'Registre no campo “Publicar dia(s)” os dias de publicação no Diário Oficial.',
                'Clique em “Selecionar todos Efetivos”.',
                'Clique em “Selecionar todos Substitutos” (exceto em reunião especial).',
                'Clique em “Gerar Comunicado”.',
                'Edite o arquivo no Word.',
                'Escolha o arquivo editado e faça o upload.',
                'Publique.',
                'Aceite as mensagens relativas à pauta, quando aplicável.'
              ]
            }
          ]
        },
        {
          id: 'liberar-publicacao',
          numero: '5',
          titulo: 'Liberar a reunião para publicação',
          resumo: 'Conferir reunião, agenda, pauta e comunicado e liberar os documentos no Portal.',
          quando: 'Depois de criar a reunião, a pauta e o comunicado.',
          alertas: [
            'Avise o Gestor da DAC de que a reunião foi agendada, para que ele a registre na agenda do Portal.'
          ],
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Cadastro de Reunião.',
                'Selecione a reunião criada.',
                'Marque “Liberar data da reunião para o Portal”.',
                'Marque “Liberar Comu./Conv./Pauta/Manifestação para o Portal”.',
                'Clique em “Salvar”.'
              ]
            },
            {
              sistema: 'portal',
              passos: [
                'Acesse o Portal da Alesp em https://www.al.sp.gov.br/comissao/comissoes-permanentes/.',
                'Clique na comissão correspondente.',
                'Confira se a reunião aparece agendada.',
                'Avise o Gestor da DAC para registrar a reunião na agenda do Portal.'
              ]
            },
            {
              sistema: 'pasta',
              passos: [
                'Coloque para publicação o comunicado ou a convocação e a pauta, conforme a rotina de publicação de documentos.'
              ]
            }
          ]
        },
        {
          id: 'informar-deputados',
          numero: '6',
          titulo: 'Informar os deputados da realização da reunião',
          resumo: 'Enviar e-mail aos membros efetivos e substitutos, com comunicado e pauta anexos, em alta prioridade.',
          quando: 'Ao finalizar a criação da reunião.',
          blocos: [
            {
              sistema: 'email',
              passos: [
                'Faça login com a sigla da comissão e a senha institucional.',
                'Em “Para”, informe os e-mails dos membros efetivos e substitutos.',
                'Em “Com Cópia (CC)”, inclua Assessores, _Líderes AL, Comissões – Outros Setores a Informar, DAC – Divisão de Apoio às Comissões e Divisão de Apoio às Comissões – Gestão.',
                'Em “Assunto”, escreva o número da reunião, a data, o horário e o local.',
                'Monte o corpo conforme o modelo abaixo.',
                'Anexe o comunicado ou a convocação e a pauta.',
                'Marque o e-mail como “Alta Prioridade” e coloque aviso de recebimento.'
              ],
              notas: [
                'O WhatsApp do assessor pode ser usado como reforço, em modo livre e informal.',
                'Para criar grupos no e-mail: aba “Pessoas” > “Contatos de Correio” > “Novo”, registre nome, finalidade, e-mails e clique em “Salvar”.'
              ]
            }
          ],
          modelos: [
            {
              id: 'email-reuniao',
              titulo: 'Modelo de e-mail aos deputados — reunião',
              texto: 'Senhoras Deputadas e Senhores Deputados,\n\nEm atenção à solicitação do Presidente da Comissão, comunicamos que a [número ordinal] Reunião [Ordinária/Extraordinária/Especial] da Comissão de [nome da Comissão] ocorrerá na próxima [dia da semana], [dia] de [mês], às [hora], conforme [comunicado/convocação] e pauta anexos(as).\n\nAtenciosamente,\n[assinatura]'
            }
          ]
        },
        {
          id: 'roteiro-reunioes-comuns',
          numero: '7',
          titulo: 'Elaborar o roteiro de reuniões comuns',
          resumo: 'Preparar, a partir do modelo, o roteiro que orienta o Presidente durante a reunião.',
          quando: 'Depois de agendar e informar a reunião.',
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Acesse no Windows Explorer: Este Computador > DAC > COMISSÕES ATUAIS > “Sigla da Comissão” > Ano > Roteiros.',
                'Abra o modelo de roteiro da comissão.',
                'Confira e ajuste o nome da comissão, o tipo da reunião, a data, a hora e o local.',
                'Na abertura, confira a sessão legislativa, a legislatura e o registro de presença.',
                'Inclua a leitura da ata anterior.',
                'No objeto, confira a pauta e a passagem da Presidência ao Vice quando a autoria do projeto for do Presidente.',
                'Na pauta de deliberação, coloque primeiro as votações não conclusivas e depois as conclusivas.',
                'Inclua requerimentos, itens para ciência e encerramento.'
              ]
            }
          ]
        },
        {
          id: 'roteiro-eleicao',
          numero: '8',
          titulo: 'Elaborar o roteiro de reunião para eleição',
          resumo: 'Preparar o roteiro da reunião especial que elege Presidente e Vice-Presidente da comissão.',
          quando: 'Na reunião especial de eleição, convocada pelo deputado mais idoso.',
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Acesse no Windows Explorer: Este Computador > DAC > COMISSÕES ATUAIS > “Sigla da Comissão” > 2019 > Roteiros > 19ª Legislatura > Reunião Especial.',
                'Confira o nome da comissão, o tipo da reunião, a data, a hora e o local.',
                'Na abertura, confira sessão legislativa, legislatura e registro de presença somente de membros efetivos.',
                'Coloque a lista de membros, com atenção aos membros atuais da comissão.',
                'Na deliberação, registre que a votação é simbólica se houver apenas um indicado e nominal se houver mais de um.',
                'Após o resultado, convoque o eleito para presidir e conduzir a votação do Vice.',
                'Defina o dia e a hora das reuniões ordinárias.',
                'Encerre o roteiro.'
              ]
            }
          ],
          notasGerais: [
            'Depois da reunião de eleição, faça um ofício à Mesa Diretora informando o Presidente, o Vice-Presidente e o horário da reunião ordinária acordado entre os membros.'
          ]
        }
      ]
    },
    {
      id: 'etapa-4',
      rotulo: 'Realização e registro',
      titulo: 'Realização e registro da reunião',
      resumo: 'Acompanhar a reunião e registrar presença, vista, deliberação, votação e ata.',
      procedimentos: [
        {
          id: 'mudar-status',
          numero: '1',
          titulo: 'Mudar o status da reunião',
          resumo: 'Alterar o status da reunião depois de realizada.',
          quando: 'Ao finalizar a reunião.',
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Cadastro de Reunião.',
                'Selecione a reunião realizada.',
                'Altere o status da reunião.',
                'Clique em “Salvar”.'
              ]
            }
          ]
        },
        {
          id: 'registro-presenca',
          numero: '2',
          titulo: 'Registrar a presença',
          resumo: 'Registrar os deputados presentes na reunião.',
          quando: 'Ao finalizar a reunião.',
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Registro de Presença.',
                'Selecione a reunião realizada.',
                'Adicione os deputados presentes.',
                'Clique em “Salvar Presença”.'
              ]
            }
          ]
        },
        {
          id: 'registro-vista',
          numero: '3',
          titulo: 'Registrar o pedido de vista',
          resumo: 'Registrar vista individual ou conjunta, a devolução e a correção de erro, no sistema e no processo digital.',
          quando: 'Durante ou logo depois da reunião, quando houver pedido de vista.',
          alertas: [
            'O mesmo deputado não pode pedir vista novamente sobre a mesma propositura.',
            'Para cada vaga do partido, é possível pedir duas vistas, nunca repetindo o deputado.'
          ],
          blocos: [
            {
              sistema: 'spl',
              titulo: 'SPL — pedido de vista individual',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião realizada.',
                'Clique na propositura e selecione o parecer.',
                'Selecione o deputado.',
                'Clique em “Vista”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — pedido de vista conjunta',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião realizada.',
                'Clique na propositura e selecione o parecer.',
                'Selecione os deputados segurando a tecla Ctrl.',
                'Clique em “Vista”.'
              ],
              notas: [
                'Na vista conjunta, as proposituras físicas não são enviadas aos gabinetes e ficam na Secretaria da Comissão.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — devolução da vista',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura.',
                'Clique na ementa da propositura.',
                'Em “Andamento”, selecione “Vista”.',
                'Digite a data da devolução.',
                'Clique em “Devolvido”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — correção de erro no pedido de vista',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Propositura, clique na ementa e, em “Andamento”, selecione “Vista”; clique em “Devolvido”.',
                'Selecione a propositura pela caixinha, escolha a reunião em “Reuniões Disponíveis” e clique em “Enviar para Pauta”.',
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta, selecione a reunião, clique na propositura e no parecer.',
                'Selecione os deputados com Ctrl, se for vista conjunta, e clique em “Vista”.',
                'Acesse SPL > Documentação > Andamento > Propositura.',
                'Selecione a natureza da propositura, digite número e ano e clique em “Pesquisar”.',
                'Marque o andamento errado e clique em “Excluir Andamentos”.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite um dos despachos conforme a situação: concessão de vista, devolução da vista ou devolução com voto em separado.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'O SPL gerava as iniciais dos deputados que já haviam pedido vista. Atenção às iniciais homônimas.',
                'Use os modelos de despacho de vista no fim da página.'
              ]
            }
          ]
        },
        {
          id: 'registro-deliberacao',
          numero: '4',
          titulo: 'Registrar a deliberação sobre a propositura',
          resumo: 'Registrar o resultado da deliberação, inclusive em bloco e nas deliberações conclusivas.',
          quando: 'Depois da votação de cada propositura.',
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              titulo: 'SPL — deliberação não conclusiva',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião realizada.',
                'Clique no projeto e selecione o parecer.',
                'Coloque o resultado da deliberação.',
                'Clique em “Gravar”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — deliberação em bloco',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione as proposituras na caixa de seleção (no máximo 10 por vez).',
                'Clique em “Aprovados”.'
              ],
              notas: [
                'O registro em bloco não funciona para proposituras com mais de um voto (voto em separado).'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — deliberação conclusiva',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião realizada.',
                'Clique no projeto e selecione o parecer.',
                'Selecione a opção “Conclusiva”.',
                'Selecione “Aprovada” ou “Rejeitada”.',
                'No campo “Deliberação”, redija o resultado.',
                'Clique em “Gravar”.'
              ],
              notas: [
                'Se o substitutivo foi aprovado, troque “propositura” por “substitutivo” e use “na forma apresentada pela CCJR” ou “na forma ora apresentada”.',
                'Se o projeto de lei foi aprovado, pode manter “propositura”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — projetos com voto vencedor',
              passos: [
                'Não registre a deliberação até que o relator encaminhe o voto vencedor por e-mail.',
                'Depois de juntar o voto vencedor no sistema, acesse SPL > Comissões > SIGLA DA COMISSÃO > Pauta.',
                'Selecione a reunião realizada e o projeto.',
                'Clique em “Retirar”.'
              ]
            }
          ]
        },
        {
          id: 'registro-votacao',
          numero: '5',
          titulo: 'Registrar a votação',
          resumo: 'Registrar os votos, liberar para o Portal, imprimir o relatório e encaminhar ao Presidente e ao Protocolo.',
          quando: 'Depois da deliberação de cada propositura.',
          blocos: [
            {
              sistema: 'spl',
              titulo: 'SPL — registrar e liberar a votação',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Registro de Votação.',
                'Selecione os deputados.',
                'Selecione o tipo de voto e o complemento, se houver.',
                'Clique em “Registrar Voto”.',
                'Clique em “Liberar para o Portal”.',
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Cadastro de Reunião.',
                'Marque “Liberar Votação para o Portal (Somente para Reuniões Realizadas)”.',
                'Clique em “Salvar”.'
              ]
            },
            {
              sistema: 'spl',
              titulo: 'SPL — imprimir e conferir o relatório',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Registro de Votação.',
                'Selecione a reunião realizada.',
                'Confira o relatório de votação (corrija erros, ajuste o Presidente, entre outras situações).',
                'Clique em “Imprimir Voto”.',
                'Junte o relatório ao processo físico, quando aplicável.'
              ]
            },
            {
              sistema: 'email',
              titulo: 'E-mail — “de acordo” do Presidente',
              passos: [
                'Envie os relatórios das proposituras deliberadas para o e-mail do Presidente da Comissão.',
                'Aguarde a resposta “de acordo” com a deliberação.',
                'Junte o relatório e o e-mail em cada propositura aprovada.'
              ]
            },
            {
              sistema: 'email',
              titulo: 'E-mail — envio ao Protocolo Legislativo',
              passos: [
                'Envie os relatórios de votação para protocololegislativo@al.sp.gov.br, responsável pela publicação do parecer.',
                'Leve as proposituras físicas à Divisão de Apoio à Mesa Diretora (DAMD).',
                'Para as proposituras digitais, siga o procedimento no Alesp Sem Papel.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Para instrução da SGP” ou “Andamento na Comissão”, conforme o caso.',
                'Digite o despacho correspondente ao resultado da deliberação.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Há despachos próprios para voto do relator aprovado, voto em separado, voto vencedor, cota, deliberação conclusiva, deliberação conclusiva com substitutivo e ciência do voto vencedor. Use os modelos no fim da página.'
              ]
            }
          ]
        },
        {
          id: 'elaboracao-ata',
          numero: '6',
          titulo: 'Elaborar a ata da reunião',
          resumo: 'Gerar a ata no sistema, completar as informações importantes e enviar para publicação com a assinatura do Presidente.',
          quando: 'Depois de todos os registros da reunião.',
          alertas: [
            'Antes de enviar para publicação, colha a assinatura do Presidente na ata, no papel ou por e-mail com “de acordo”.'
          ],
          lacuna: 'Esta rotina está descrita apenas para o SPL. No Legis, confirme com a DAC/TI o caminho equivalente.',
          blocos: [
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > SIGLA DA COMISSÃO > Ata de Reunião.',
                'Selecione a reunião realizada.',
                'Registre o nome do Presidente e o nome da Secretária ou do Secretário.',
                'Selecione os deputados presentes e marque ausência justificada para quem apresentou justificativa até o momento da reunião.',
                'Clique em “Gerar Ata da Reunião Selecionada”.',
                'Edite a ata com as informações mais importantes da reunião.',
                'Clique em “Inserir Documento para Publicação”.',
                'Copie e cole o conteúdo da ata.',
                'Clique em “Gravar” e depois em “Enviar para Publicação”.'
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'transversais',
      rotulo: 'Rotinas de apoio',
      titulo: 'Rotinas de apoio',
      resumo: 'Atividades que atravessam todas as etapas: relatório diário, publicação de documentos e correção de despachos.',
      procedimentos: [
        {
          id: 'relatorio-diario',
          numero: '1',
          titulo: 'Preencher o Relatório Diário das Comissões',
          resumo: 'Controlar o volume de trabalho da comissão na planilha compartilhada.',
          quando: 'Diariamente, conforme o movimento da comissão.',
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Acesse a pasta: Este Computador > DECO (\\\\ALSRV006\\VOL1\\DEPTOS) (H:) > Departamento > RELATÓRIO DIÁRIO DAS COMISSÕES – atual.',
                'Abra a pasta da comissão da qual você faz parte.',
                'Abra a planilha.',
                'Preencha o número de proposituras que deram entrada na comissão.',
                'Preencha o número de proposituras que tiveram pareceres emitidos.'
              ]
            }
          ]
        },
        {
          id: 'publicacao-documentos',
          numero: '2',
          titulo: 'Publicar documentos no Diário Oficial',
          resumo: 'Publicar o comunicado ou a convocação, a pauta, a ata e o termo de comparecimento.',
          quando: 'Sempre que houver documento da reunião para publicar.',
          alertas: [
            'São quatro documentos: comunicado ou convocação, pauta, ata e termo de comparecimento.'
          ],
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Copie e cole o documento para a pasta DECO > Divisão de Apoio às Comissões > PUBLICAÇÕES COMISSÕES.',
                'Avise no grupo do WhatsApp para publicação dos atos.'
              ]
            }
          ]
        },
        {
          id: 'correcao-despachos',
          numero: '3',
          titulo: 'Corrigir ou anular despachos no Alesp Sem Papel',
          resumo: 'Retificar um item de despacho ou cancelar um item lançado por engano.',
          quando: 'Quando um despacho no processo digital precisa ser corrigido ou anulado.',
          blocos: [
            {
              sistema: 'sem-papel',
              passos: [
                'Clique em “Eventos de Gestão” e depois em “Tramitar Processos”.',
                'Em “Setor Atual”, selecione a comissão.',
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Andamento na comissão”.',
                'Em “Setor destino”, selecione a comissão.',
                'Digite o despacho de correção ou de anulação, conforme o caso.',
                'Clique em “Tramitar e assinar”.',
                'Localize a propositura na “Entrada” e clique em “Receber”.'
              ],
              notas: [
                'Correção: “Retifique-se o item [número] do Processo: [colar o texto correto].”',
                'Anulação: “CANCELADO o item [número] do Processo.”'
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'congresso',
      rotulo: 'Congresso de Comissões',
      titulo: 'Reunião conjunta das comissões',
      resumo: 'Preparar, secretariar e registrar a reunião conjunta convocada pelo Presidente da Alesp.',
      procedimentos: [
        {
          id: 'pre-congresso',
          numero: '1',
          titulo: 'Etapa pré-congresso',
          resumo: 'Gerar a relação de membros, montar o roteiro e gerar o relatório de votação do congresso.',
          quando: 'Antes da reunião conjunta.',
          blocos: [
            {
              sistema: 'portal',
              passos: [
                'Acesse o Portal da Alesp em https://www.al.sp.gov.br/.',
                'Siga o caminho: Comissões > Comissões Permanentes > Reunião conjunta (relação de membros).',
                'Selecione as comissões que farão parte do congresso.',
                'Clique em “Enviar” e imprima a listagem.'
              ],
              notas: [
                'Coloque as comissões na ordem de tramitação: CCJR, Comissão de Mérito e CFOP.'
              ]
            },
            {
              sistema: 'pasta',
              passos: [
                'Elabore o roteiro com os projetos da pauta.',
                'Separe a lista de inscritos para usar a palavra.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Comissões > Comissões Reuniões Conjuntas > Relatório de Votação.',
                'Filtre as proposições da pauta: selecione a proposição, digite número legislativo e ano e clique em “Filtrar”.',
                'Selecione as comissões que farão parte do congresso.',
                'Clique em “Gerar Relatório de Votação”.'
              ]
            }
          ],
          notasGerais: [
            'Leve ao congresso: relação de membros das comissões (para quórum), relatório de votação, lista de inscritos e roteiro.',
            'O voto do relator geralmente é levado pela liderança ou pela Divisão de Redação Legislativa (DRL).'
          ]
        },
        {
          id: 'no-congresso',
          numero: '2',
          titulo: 'Etapa no congresso',
          resumo: 'Conferir quórum, controlar oradores e registrar os votos.',
          quando: 'Durante a reunião conjunta.',
          blocos: [
            {
              sistema: 'fisico',
              passos: [
                'Verifique o quórum de cada comissão. Substitutos eventuais precisam de permissão do Presidente da Alesp e indicação do líder do partido; são do partido ou federação, não do deputado.',
                'Anote os oradores inscritos, a passagem de presidência, as suspensões e outras atividades que devam constar da ata.',
                'Controle o tempo: 10 minutos para membro efetivo e 5 minutos para substitutos e demais deputados não membros.',
                'Tenha acesso aos votos do relator e em separado, geralmente enviados no grupo de WhatsApp do congresso.',
                'Anote os votos dos deputados: havendo só o voto do relator, há favoráveis e contrários; havendo mais de um voto, considere o conjunto (voto do relator, voto em separado da bancada, voto em separado do deputado).',
                'Controle a soma e passe o número ao Presidente.'
              ],
              notas: [
                'O direito à palavra é garantido por comissão: um membro de duas comissões pode falar nas duas.',
                'Se o substituto falar pelo efetivo por 10 minutos, o efetivo fica com 5 minutos.'
              ]
            }
          ]
        },
        {
          id: 'pos-congresso',
          numero: '3',
          titulo: 'Etapa pós-congresso',
          resumo: 'Colher assinaturas, enviar ao Protocolo, elaborar a ata e registrar a manifestação no sistema.',
          quando: 'Imediatamente depois da reunião conjunta.',
          alertas: [
            'O envio ao Protocolo Legislativo deve ser feito o quanto antes.'
          ],
          blocos: [
            {
              sistema: 'fisico',
              passos: [
                'Colha a assinatura do Presidente do Congresso no relatório de votação, na primeira e na última página.',
                'Preencha o relatório com as informações pertinentes: voto vencedor, data, votos dos deputados etc.'
              ]
            },
            {
              sistema: 'email',
              passos: [
                'Envie o relatório assinado, o voto do relator aprovado e, se houver, o voto em separado para protocololegislativo@al.sp.gov.br.',
                'Elabore a ata. Exemplos de atas anteriores estão em https://www.al.sp.gov.br/comissao/?idComissao=99983.',
                'Antes de publicar a ata, solicite ao Presidente o “DE ACORDO” por e-mail.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Acesse SPL > Documentação > Conferência Pareceres.',
                'Selecione a propositura, digite número e ano e clique em “Pesquisar”.',
                'Clique em “Nova Manifestação” e preencha data, classificação, relator e comissões.',
                'Anexe o arquivo do voto e clique em “Salvar”.',
                'Acesse SPL > Comissões > “Sigla da Comissão” (geralmente CCJR, a comissão em que tramita a propositura) > Propositura.',
                'Selecione a propositura e clique em “Enviar para Distribuição”.'
              ],
              notas: [
                'Anexe o arquivo apenas no formato Word 2003.',
                'Se só houver o voto assinado em papel, digitalize-o para o upload. O mesmo vale para voto em separado de bancada com assinaturas.'
              ]
            },
            {
              sistema: 'sem-papel',
              passos: [
                'Localize a propositura na “Mesa de Trabalho”.',
                'Clique em “Tramitar”.',
                'Em “Ação”, selecione “Para instrução da SGP”.',
                'Digite o despacho com o resultado da deliberação e os detalhes dos votos.',
                'Clique em “Tramitar e assinar”.'
              ],
              notas: [
                'Cautela: antes de assinar, é possível clicar apenas em “Tramitar” e revisar na “Saída”.'
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'redacao-final',
      rotulo: 'Redação final',
      titulo: 'Redação final da propositura',
      resumo: 'Quando a propositura sofre alterações por emenda ou substitutivo aprovado, há dois caminhos: o comum, pelo Presidente da CCJR, e o extraordinário, pelo Presidente da Alesp.',
      procedimentos: [
        {
          id: 'redacao-final-comum',
          numero: '1',
          titulo: 'Procedimento comum — Presidente da CCJR',
          resumo: 'Segue as etapas ordinárias do manual; a diferença é que a DRL elabora a minuta da redação final.',
          quando: 'Quando a redação final é apreciada pelo procedimento comum.',
          blocos: [
            {
              sistema: 'email',
              passos: [
                'Aguarde o envio da minuta da Redação Final pela Divisão de Redação Legislativa (DRL) ao relator.',
                'Confirme o “DE ACORDO” do relator por e-mail.',
                'Inclua a redação final na pauta normalmente.',
                'Siga as demais etapas do manual para a reunião.'
              ]
            }
          ]
        },
        {
          id: 'redacao-final-extraordinaria',
          numero: '2',
          titulo: 'Procedimento extraordinário — Presidente da Alesp',
          resumo: 'Por causa da urgência, a reunião ocorre primeiro e o cadastro no sistema vem depois.',
          quando: 'Quando a redação final é apreciada em reunião extraordinária por urgência.',
          alertas: [
            'A ordem é inversa: primeiro a reunião extraordinária, depois o cadastro e os registros no sistema.'
          ],
          blocos: [
            {
              sistema: 'pasta',
              passos: [
                'Antes da reunião, elabore e leve os documentos que não são gerados no SPL: relatório de votação, roteiro e redação final (parecer elaborado pela DRL).',
                'Use os modelos previamente prontos e altere apenas o número do RGL.'
              ]
            },
            {
              sistema: 'fisico',
              passos: [
                'Na reunião extraordinária, colha a assinatura do Presidente da CCJR.',
                'Preencha os dados do relatório de votação.'
              ]
            },
            {
              sistema: 'spl',
              passos: [
                'Depois da reunião, registre o voto do relator conforme o item 4 da Segunda Etapa.',
                'Cadastre a reunião conforme os itens 1 e 3 da Terceira Etapa (os demais itens são dispensáveis).',
                'Realize os procedimentos dos itens 1, 2, 4 e 5 da Quarta Etapa.',
                'Elabore a ata da reunião para apreciação na próxima reunião da CCJR.'
              ]
            }
          ]
        }
      ]
    }
  ]
};

// ------------------------------------------------------------------
// MODELOS DE DESPACHO
// Campos possíveis: comissao, deputado, data, complemento, observacao.
// Use {{campo}} no texto; a página troca pelos valores preenchidos.
// ------------------------------------------------------------------
const MODELOS_DESPACHO = [
  {
    id: 'entrada',
    titulo: 'Entrada na comissão',
    quando: 'Ao dar entrada à propositura.',
    campos: ['comissao', 'data'],
    texto: 'Entrada na {{comissao}} em {{data}}'
  },
  {
    id: 'distribuicao',
    titulo: 'Distribuição ao relator',
    quando: 'Ao distribuir a propositura ao relator.',
    campos: ['deputado', 'data'],
    texto: 'Distribuído a(o) Deputada(o) {{deputado}} em {{data}}'
  },
  {
    id: 'redistribuicao-substituicao',
    titulo: 'Redistribuição — substituição de membros',
    quando: 'Quando há substituição de membros na comissão.',
    campos: ['comissao', 'complemento'],
    texto: 'Por força da substituição de membros na {{comissao}} (Ato {{complemento}} do Presidente da ALESP), a propositura foi encaminhada à Presidência da {{comissao}} para nova indicação de Relator.'
  },
  {
    id: 'redistribuicao-devolucao',
    titulo: 'Redistribuição — devolução sem voto',
    quando: 'Quando o relator devolve a propositura sem voto.',
    campos: ['comissao'],
    texto: 'Em razão da devolução sem voto, a propositura foi encaminhada à Presidência da {{comissao}} para nova indicação de Relator.'
  },
  {
    id: 'redistribuicao-presidencia',
    titulo: 'Redistribuição — novo Presidente',
    quando: 'Quando há eleição de novo Presidente na comissão.',
    campos: ['comissao'],
    texto: 'Por força da eleição de novo Presidente na {{comissao}}, a propositura foi encaminhada à Presidência da {{comissao}} para nova indicação de Relator.'
  },
  {
    id: 'redistribuicao',
    titulo: 'Nova distribuição ao relator',
    quando: 'Ao registrar a nova distribuição.',
    campos: ['deputado', 'data'],
    texto: 'Redistribuído a(o) Deputada(o) {{deputado}} em {{data}}'
  },
  {
    id: 'voto-recebido',
    titulo: 'Recebimento do voto do relator',
    quando: 'Ao receber o voto do relator.',
    campos: ['deputado', 'comissao', 'data'],
    texto: 'Recebido do(a) Relator(a), Deputado(a) {{deputado}}, pela {{comissao}}, com voto em {{data}}.'
  },
  {
    id: 'voto-separado-recebido',
    titulo: 'Recebimento de voto em separado',
    quando: 'Ao receber voto em separado.',
    campos: ['deputado', 'comissao', 'data'],
    texto: 'Recebido Voto em Separado do(a) Deputado(a) {{deputado}}, pela {{comissao}}, com voto em {{data}}.'
  },
  {
    id: 'cota-devolvido',
    titulo: 'Devolução com cota',
    quando: 'Ao devolver a propositura com cota.',
    campos: ['data', 'complemento'],
    texto: 'Devolvido com cota em {{data}}, solicitando {{complemento}}.'
  },
  {
    id: 'devolvido-sem-voto',
    titulo: 'Devolução sem voto',
    quando: 'Ao registrar a devolução sem voto.',
    campos: ['deputado', 'comissao', 'data'],
    texto: '1. Devolvido sem voto pelo relator Deputado(a) {{deputado}} em {{data}}.\n2. Encaminhado à Presidência da {{comissao}} para nova indicação de relator.'
  },
  {
    id: 'vista-concedida',
    titulo: 'Concessão de vista',
    quando: 'Ao registrar o pedido de vista.',
    campos: ['deputado', 'data'],
    texto: 'Concedida vista ao(s) Deputado(a)(s) {{deputado}} pelo prazo de 03 dias em {{data}}.'
  },
  {
    id: 'vista-devolvida',
    titulo: 'Devolução da vista',
    quando: 'Ao registrar a devolução da vista.',
    campos: ['data'],
    texto: 'Devolvido da vista em {{data}}.'
  },
  {
    id: 'vista-devolvida-voto-separado',
    titulo: 'Devolução da vista com voto em separado',
    quando: 'Ao receber voto em separado na devolução da vista.',
    campos: ['deputado', 'comissao', 'data'],
    texto: '1. Devolvido da vista.\n2. Recebido Voto em Separado do(a) Deputado(a) {{deputado}}, pela {{comissao}}, em {{data}}.'
  },
  {
    id: 'correcao-despacho',
    titulo: 'Correção de despacho',
    quando: 'Ao retificar um item de despacho.',
    campos: ['complemento', 'observacao'],
    texto: 'Retifique-se o item {{complemento}} do Processo: {{observacao}}'
  },
  {
    id: 'anulacao-despacho',
    titulo: 'Anulação de despacho',
    quando: 'Ao cancelar um item lançado por engano.',
    campos: ['complemento'],
    texto: 'CANCELADO o item {{complemento}} do Processo.'
  },
  {
    id: 'aprovado-voto-relator',
    titulo: 'Deliberação — voto do relator aprovado',
    quando: 'Ao registrar a aprovação do voto do relator.',
    campos: ['comissao', 'data'],
    texto: 'Aprovado o Voto do Relator na {{comissao}} em {{data}}. Segue para providências.'
  },
  {
    id: 'aprovado-voto-separado',
    titulo: 'Deliberação — voto em separado aprovado',
    quando: 'Ao registrar a aprovação de voto em separado.',
    campos: ['deputado', 'comissao', 'data'],
    texto: 'Aprovado o Voto em Separado apresentado pelo Deputado(a) {{deputado}} na {{comissao}} em {{data}}. Segue para providências.'
  },
  {
    id: 'voto-vencedor',
    titulo: 'Deliberação — designação para voto vencedor',
    quando: 'Quando o voto do relator é rejeitado e um novo relator é designado.',
    campos: ['comissao', 'data', 'deputado', 'complemento'],
    texto: 'Rejeitado o voto do Relator, na {{comissao}} em {{data}}, e designado o Deputado {{deputado}} para redigir o voto vencedor {{complemento}}.'
  },
  {
    id: 'aprovada-cota',
    titulo: 'Deliberação — cota aprovada',
    quando: 'Ao registrar a aprovação da cota.',
    campos: ['comissao', 'data'],
    texto: 'Aprovada a cota do Relator na {{comissao}} em {{data}}. Segue para providências.'
  },
  {
    id: 'conclusiva-aprovada',
    titulo: 'Deliberação conclusiva — aprovada',
    quando: 'Ao registrar deliberação conclusiva favorável.',
    campos: ['comissao', 'data'],
    texto: 'Aprovada conclusivamente a propositura, na {{comissao}}, conforme voto favorável do relator, em {{data}}. Segue para providências.'
  },
  {
    id: 'conclusiva-rejeitada',
    titulo: 'Deliberação conclusiva — rejeitada',
    quando: 'Ao registrar deliberação conclusiva contrária.',
    campos: ['comissao', 'data'],
    texto: 'Rejeitada conclusivamente a propositura, na {{comissao}}, conforme voto contrário do relator, em {{data}}. Segue para providências.'
  },
  {
    id: 'conclusiva-substitutivo',
    titulo: 'Deliberação conclusiva com substitutivo',
    quando: 'Ao aprovar conclusivamente na forma de substitutivo.',
    campos: ['comissao', 'data', 'complemento'],
    texto: 'Aprovada conclusivamente a propositura na forma do substitutivo {{complemento}}, na {{comissao}}, conforme voto do relator, em {{data}}. Segue para providências.'
  },
  {
    id: 'ciencia-voto-vencedor',
    titulo: 'Ciência do voto vencedor',
    quando: 'Ao registrar a ciência do voto vencedor em reunião.',
    campos: ['comissao', 'data'],
    texto: 'Ciência do voto vencedor na reunião da {{comissao}} em {{data}}. Segue para providências.'
  },
  {
    id: 'juntada-requerimento',
    titulo: 'Juntada de requerimento',
    quando: 'Ao juntar requerimento de coautoria ou de documentos.',
    campos: ['complemento'],
    texto: 'Segue juntada de Requerimento de {{complemento}}.'
  },
  {
    id: 'segue-providencias',
    titulo: 'Segue o processo para providências',
    quando: 'Ao devolver o processo à mesa de trabalho.',
    campos: [],
    texto: 'Segue o processo para providências.'
  },
  {
    id: 'congresso-resultado',
    titulo: 'Congresso — resultado da deliberação',
    quando: 'Ao registrar o resultado na reunião conjunta.',
    campos: ['deputado', 'complemento'],
    texto: '{{complemento}} na Reunião Conjunta das Comissões de Constituição, Justiça e Redação, de [comissão de mérito], e de Finanças, Orçamento e Planejamento, o voto do Relator, {{deputado}}, favorável ao [projeto], às emendas de nº [números, se houver], na forma das subemendas apresentadas, e contrário às demais emendas [se houver].'
  }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SISTEMAS_MANUAL, MANUAL_SECRETARIO, MODELOS_DESPACHO };
}
