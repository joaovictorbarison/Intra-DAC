# Intranet DAC — Divisão de Apoio às Comissões Permanentes

Protótipo funcional da intranet da DAC (Alesp): um só lugar para o checklist de pareceres, o manual do secretário passo a passo, links de referência, telefones úteis — e páginas editáveis de telefones úteis, links úteis e despachos prontos.

> **Aviso:** é um protótipo para visualização. Todos os textos, endereços e ramais são exemplos fictícios e devem ser substituídos pelos dados reais da DAC.

---

## Como abrir

Dê um **duplo clique no arquivo `index.html`** na pasta do projeto. A página abre no seu navegador padrão — não precisa de servidor, senha nem instalação. Funciona quase tudo, **menos três coisas**:

- a **agenda de reuniões convocadas** (API do Legis) não carrega: aberta em `file://`, o navegador bloqueia a chamada, porque a API só libera origens `http`;
- as **listas editáveis** (Telefones, Links, Despachos) não têm efeito, porque a página não consegue ler nem gravar `dados-editaveis.json`;
- a aba **Relatórios → Entradas** não carrega a tabela, porque o navegador bloqueia a leitura de `dados_abertos/entradas_comissoes.json` em `file://`.

Para ter tudo funcionando, rode um dos servidores do projeto (porta **8123**):

```bash
node server.js       # Node: serve a página e a API das listas editáveis
python3 server.py    # Python: a mesma coisa, para quem prefere Python
```

Depois acesse <http://localhost:8123/index.html>.

Há ainda o `servidor.js` (`node servidor.js` → <http://localhost:4173/index.html>), um servidor estático simples com log em `servidor.log`, útil só para conferir a página — ele **não** tem a API de edição. Para encerrar qualquer um deles, use Ctrl+C no terminal onde está rodando.

Única observação: as fontes (Space Grotesk e Inter) vêm do Google Fonts, então a primeira abertura precisa de internet. Sem internet, a página continua funcionando, só com a fonte padrão do sistema.

## Como editar o conteúdo (sem mexer em código)

**Quase tudo está no arquivo `dados.js`.** Para trocar um texto:

1. Abra o `dados.js` no Bloco de Notas, TextEdit ou VS Code.
2. Encontre o texto que quer mudar e edite **somente o que está entre aspas**.
3. Salve o arquivo (Cmd+S ou Ctrl+S).
4. Volte ao navegador e aperte **F5** (ou Cmd+R).

**Regras de ouro** (quebrá-las quebra a página):

- Não apague vírgulas, aspas, colchetes `[ ]` nem chaves `{ }`.
- Todo texto fica entre aspas: `"assim"` ou `'assim'`.
- Cada item da lista termina com vírgula.
- Se estragar, use Desfazer (Cmd+Z) até voltar, ou `git diff dados.js` para ver o que mudou.

## Como adicionar um manual

Abra o `dados.js`, encontre a lista `MANUAIS` e cole um bloco novo **antes do `]`** que fecha a lista:

```js
{
  titulo: 'Nome do manual',
  categoria: 'Secretariado',   // Secretariado | Processo legislativo | CPIs | Gestão da DAC | Atendimento
  atualizado: 'dez/2026',
  passos: [
    'Primeiro passo.',
    'Segundo passo.',
    'Terceiro passo.'
  ]
},
```

Salve e aperte F5. O filtro por categoria já funciona sozinho.

## Como adicionar um link

Na lista `LINKS`, cole antes do `]`:

```js
{
  titulo: 'Nome do sistema',
  descricao: 'Uma linha explicando para que serve.',
  url: 'endereço a definir'   // ou uma URL real, como 'https://www.al.sp.gov.br'
},
```

Enquanto não houver endereço oficial, deixe `'endereço a definir'` — ele aparece como texto simples. Com uma URL `https://...`, o link abre em nova aba.

## Como adicionar um telefone

Na lista `TELEFONES`, cole antes do `]` (lembre-se: ramais atuais são fictícios):

```js
{
  setor: 'Nome do setor',
  finalidade: 'Para que ligar para este setor.',
  ramal: '0000'
},
```

A tabela tem busca e botão **Copiar** em cada linha automaticamente.

## O checklist de pareceres

A aba **Checklist** transforma o PDF “Checklist para Conferência de Pareceres” em uma lista de consulta com 15 itens em 4 grupos. Cada item mostra:

- **o que conferir** no voto do relator;
- **o que fazer se estiver errado**;
- **observações de atualização**, quando o manual original as traz.

A busca local encontra itens por palavra (com ou sem acento) e o filtro **Pontos de atenção** mostra só os itens marcados como críticos. O botão **Imprimir** gera uma versão limpa, sem menus e sem as referências.

Para editar os itens, abra `dados-checklist.js`. Cada item tem `titulo`, `conferir`, `corrigir` e, quando necessário, `nota`:

```js
{
  id: 'item-16',
  titulo: 'Título curto do item',
  conferir: 'O que deve ser conferido.',
  corrigir: 'O que fazer se estiver errado.',
  nota: 'Observação opcional.'
}
```

Mantenha o `id` único e no formato `item-N`. Os grupos e as referências (projetos anexados, CCJR, CFOP) ficam no mesmo arquivo.

## O manual passo a passo

A aba **Passo a passo** reproduz o “Manual do Secretário de Comissões — Procedimentos Passo a Passo” em 7 partes, 34 procedimentos e 451 passos. Os procedimentos ficam agrupados por sistema (Legis, Alesp Sem Papel, e-mail, etc.) e têm:

- **índice lateral** com títulos curtos por parte do manual;
- **busca local** sem acento, com destaque do termo;
- **blocos marcados como “Descontinuado”** para o que era feito no SPL, com opção de ocultá-los;
- **26 modelos de despacho** prontos, com campos a preencher e botão de copiar.

Para editar, abra `dados-manual.js`. Cada passo é um item de `blocos[].passos`; cada procedimento tem `id`, `titulo`, `quando`, `blocos` e, quando houver, `lacuna`. O campo `rotulo` de cada parte é o título curto que aparece no índice lateral.

### Cuidados com o conteúdo do manual

- **O SPL foi substituído pelo Legis.** Os trechos que só existiam no SPL estão marcados como descontinuados e **não** foram reescritos com caminhos inventados no Legis: onde o procedimento ainda não foi documentado, aparece uma nota **“Lacuna a preencher”**.
- **Alesp Sem Papel e e-mail continuam válidos** e foram mantidos como estavam no manual.
- **A senha do e-mail não foi reproduzida** no protótipo. O manual original a menciona; aqui há apenas a indicação de onde consultá-la com a chefia.
- Ao validar o Legis, substitua as lacunas no `dados-manual.js` e remova a marcação de descontinuado dos blocos que voltarem a valer.

## Links diretos para itens

O endereço aceita âncoras para abrir um item específico:

- `index.html#checklist/item-5` — abre o checklist no item 5;
- `index.html#passo-a-passo/registrar-cota` — abre o manual no procedimento “Registrar a cota”;
- `index.html#passo-a-passo/modelos-despacho` — leva direto aos modelos de despacho.

A busca global também gera esses links: ao clicar em um resultado do checklist ou do manual, a aba certa abre já no item.

## Estrutura dos arquivos

| Arquivo | O que é | Quando mexer |
|---|---|---|
| `index.html` | Estrutura da página (as 8 abas, cabeçalho, rodapé) | Raramente — só para criar abas ou seções |
| `server.js` | Servidor completo (`node server.js` → localhost:8123): páginas + API `/api/dados-editaveis` | Para rodar a intranet com as listas editáveis |
| `server.py` | O mesmo servidor, em Python (`python3 server.py`) | Alternativa a quem prefere Python |
| `servidor.js` | Servidor estático simples (`node servidor.js` → localhost:4173), com log em `servidor.log`; sem a API de edição | Só para conferir a página |
| `style.css` | Visual: cores (no topo, em variáveis), espaçamentos, temas claro/escuro | Para mudar a aparência |
| `guia.css` | Estilos específicos do checklist e do passo a passo | Para ajustar só as duas abas novas |
| `app.js` | Comportamento: navegação, busca, botões de copiar, despachator | Para mudar o funcionamento |
| `guia.js` | Comportamento do checklist e do manual: busca, filtros, índice e âncoras | Para mudar o funcionamento das duas abas novas |
| `dados.js` | Conteúdo geral: manuais, links, telefones, avisos e configuração da agenda do Legis | Sempre que trocar um texto |
| `dados-checklist.js` | Itens do checklist e referências | Para editar o checklist |
| `dados-manual.js` | Partes, procedimentos, passos e modelos de despacho | Para editar o manual |
| `dados-regimento.js` | Texto do Manual Regimental (aba Regimento) | Para editar o Manual Regimental |
| `regimento.js` | Comportamento da aba Regimento | Para mudar o funcionamento dela |
| `test/app.test.js` | Testes da lógica geral | Se você programa e muda o `app.js` |
| `test/guia.test.js` | Testes da lógica do checklist e do manual | Se você programa e muda o `guia.js` |

### Agenda de reuniões convocadas (API do Legis)

O bloco **"Reuniões convocadas"** no topo da aba *Início* é preenchido sozinho, consultando a API oficial do portal Legis a cada carregamento da página:

- Endpoint: `GET https://legis-api-portal-prd.al.sp.gov.br/colegiado/reunioes?idsStatus=2&dataInicio=...&dataFim=...&sort=dtReuniao,asc` (status `2` = *Convocada*).
- Documentação: <https://legis-api-portal-prd.al.sp.gov.br/v3/api-docs>.
- Cada card mostra **dia da semana, data (dd/mm/aaaa), horário (hh:mm), comissão e local**, e leva à página da reunião no portal (`https://www.al.sp.gov.br/comissao/reuniao/{idReuniao}`) ao ser clicado.
- Se a API não responder ou não houver reunião na janela, o bloco continua no topo e mostra a mensagem de "sem reuniões convocadas".
- Ajustes (janela de dias, máximo de itens, URLs) ficam em `CONFIG_REUNIOES`, no `dados.js`. `REUNIOES_RESERVA` é uma lista manual que só aparece se a API falhar — deixe `[]` para depender só da API.

### Relatórios

A aba **Relatórios** reúne relatórios selecionáveis por chips: **Entradas**, **Saídas**, **Saídas Sem Parecer**, **Reuniões Conjuntas** (experimental), **Remanescentes de anos anteriores** e **Na comissão para julgamento**. Rotas:

- `#relatorios` / `#relatorios/entradas` — **Entradas**;
- `#relatorios/saidas` — **Saídas**;
- `#relatorios/saidas-sem-parecer` — **Saídas Sem Parecer**;
- `#relatorios/reunioes-conjuntas` — **Reuniões Conjuntas**;
- `#relatorios/remanescentes` — **Remanescentes de anos anteriores**;
- `#relatorios/para-julgamento` — **Na comissão para julgamento**.

As rotas profundas `#relatorios/entradas/SIGLA/ANO`, `#relatorios/saidas/SIGLA/ANO`, `#relatorios/saidas-sem-parecer/SIGLA/ANO`, `#relatorios/reunioes-conjuntas/ANO`, `#relatorios/remanescentes/SIGLA/ANO` e `#relatorios/para-julgamento/SIGLA/ANO` abrem o relatório já selecionado. **Aliases legados** `#entradas...`, `#saidas...` e `#saidas-sem-parecer...` continuam funcionando, inclusive com `SIGLA/ANO`.

### Relatórios: Entradas nas comissões (dados abertos)

A aba **Relatórios**, no chip **Entradas**, mostra os quantitativos de entradas e reentradas por comissão e ano, a partir dos dados abertos da ALESP: tabela consolidada por tipo, Redação Final separada, C/NC e PLs por categoria. Há link para o **relatório HTML de detalhamento**, com cada proposição e o motivo da classificação. No HTML detalhado, onde aparecer uma proposição ou reunião, há link para a página correspondente no Portal da ALESP.

Os arquivos ficam em `dados_abertos/` e são gerados por:

```bash
# 1. Baixa os XMLs do Portal de Dados Abertos
python scripts/baixar_dados_abertos.py

# 2. Consolida uma comissão/ano; --relatorio gera o HTML de detalhamento
python scripts/conferir_entradas_comissao.py --comissao CCJR --ano 2025 --relatorio
```

Cada execução do passo 2 atualiza `dados_abertos/entradas_comissoes.json`, lido pela aba. Para publicar outra comissão/ano, basta repetir o comando com `--comissao SIGLA --ano ANO`. Qualquer uma das 21 comissões permanentes e qualquer ano podem ser processados; a página mostra somente o que já foi gerado.

As categorias de PL são **Outros, Denominação, Utilidade Pública, Datas Comemorativas e Municípios de Interesse Turístico ou Estância Turística**, por indexador ou ementa.

Redação Final só é contada na **CCJR**: a última aprovação anterior foi com emenda, subemenda, emenda de plenário ou substitutivo, sem veto entre aprovação e entrada. É sempre NC e não entra na contagem do tipo.

- **Data dos dados:** exibida a partir de `download_meta.json`, com fallback para `tramitacao.xml`.
- **Deploy:** os XMLs e CSVs grandes ficam fora do Git, mas o índice, `download_meta.json`, HTMLs `*_relatorio.html` e `entradas_*_novos_criterios.csv` são liberados.
- **Sem `--relatorio`:** a tabela aparece, mas o botão de detalhamento fica desabilitado.

### Relatórios: Saídas nas comissões (dados abertos)

No chip **Saídas**, no mesmo formato das **Entradas**. A intranet lê `dados_abertos/saidas_comissoes.json`, renderiza tabela consolidada por comissão/ano, cartões, PLs por categoria e demais tipos, metadados e links. Roteamento: `#relatorios/saidas/SIGLA/ANO`; exemplo `#relatorios/saidas/CCJR/2026` (alias legado `#saidas/...`). **Detalhamento:** relatório HTML `*_saidas_relatorio.html`, incluindo `Registros descartados`, CSV completo `saidas_*`, CSV-resumo `contagem_saidas_*`.

A fonte principal é `deliberacoes-comissoes.xml` dos Dados Abertos da ALESP. Conta-se registro que emite parecer da comissão — favorável, contrário ou outro —, resultado conclusivo de aprovação/rejeição, **Aprovado o projeto**, **Aprovado o substitutivo**, **Aprovado o PDL**, **Rejeitado o voto** ou equivalente reconhecido; a mesma proposição pode aparecer mais de uma vez no ano. Registros não contados são listados no relatório HTML em **Registros descartados**, com `idReuniao`, `nrOrdem`, `idProcesso`, data, `deliberacao`, tipo e motivo; **`Concedida vista` (inclusive conjunta) é omitida**.

**Rejeitado o voto** conta como emissão/rejeição de parecer. **Ciência do vencedor**, **Ciência do voto vencedor**, **Ciência do voto vencido**, **Ciência do vencido**, **Aprovado o voto vencedor**, **Aprovado o voto vencido**, **Aprovado o vencedor**, **Aprovado o vencido** e equivalentes **não contam como saída**; aparecem em **Registros descartados** informando que a ciência não conta porque **Rejeitado o voto** já contou. No HTML detalhado, onde aparecer uma proposição ou reunião, há link para a página correspondente no Portal da ALESP.

```bash
# 1. Baixa as bases XML necessárias do Portal de Dados Abertos
python scripts/baixar_dados_abertos.py --only \
  proposituras,comissoes,reunioes,deliberacoes,palavras_chave,palavras_chave_processo

# 2. Consolida uma comissão/ano; --relatorio gera HTML de detalhamento
python scripts/conferir_saidas_comissao.py --comissao CCJR --ano 2026 --relatorio
```

Cada execução atualiza `dados_abertos/saidas_comissoes.json`, por comissão/ano. Gera também CSVs `saidas_*`, `contagem_saidas_*`, `saidas_conclusivo_*`, `saidas_pl_categorias_*`, `saidas_pl_categorias_contagem_*`, `redacoes_finais_*` e, com `--relatorio`, `*_saidas_relatorio.html`.

A comissão vem de `reunioes-comissoes.xml` + `comissoes-permanentes.xml`; tipo/número/ementa vêm de `proposituras.xml`. O ano usado é o de `dtReuniao`. `Processos` fora de `proposituras.xml` são resolvidos pela API pública quando possível. **Redação Final** fica em coluna própria quando `deliberacao` contém `redação final`. **Conclusivo (C)** / **não conclusivo (NC)** são inferidos por `conclusiv` no texto de `deliberacao`; C/NC conta apenas saídas normais, não Redação Final. As categorias de PL reutilizam as regras de Entradas: Outros, Denominação, Utilidade Pública, Datas Comemorativas e Municípios de Interesse Turístico ou Estância Turística. Tipos incluídos: PL, PR, PLC, PEC, PDL, Processos e Moções.

**Reuniões conjuntas / atribuição exclusiva:** `reunioes-comissoes.xml` pode ter várias `reuniaoComissao` com o mesmo `idReuniao`, diferentes `idComissao`. A chave lógica da reunião é `idReuniao + idComissao`. `idReuniao + idProcesso` é único na fonte; `idReuniao + idComissao + idProcesso` identifica a saída por comissão (`id_saida`); `id_saida_origem` preserva `idReuniao + idProcesso`. A saída conta **somente em uma comissão**: `comissao_atual`, inferida pela última `Entrada`/`Reentrada` corrente da proposição em `tramitacao.xml`, restrita às comissões vinculadas ao `idReuniao`. Comissões meramente citadas (`comissoes_deliberacao`, por exemplo `Aprovado como parecer da CS, CFOP`) não geram contagem extra; `comissoes_reuniao` lista comissões vinculadas. Em reunião não conjunta, `comissao_atual` é a comissão da reunião. Casos conjuntos sem `comissao_atual` verificável não são atribuídos arbitrariamente. **Exemplo verificado:** PL 50/2024, `idReuniao=1100000081`, reunião `CS + CFOP`, `Entrada na Comissão de Saúde`, `Aprovado como parecer da CS, CFOP...`; saída conta somente em **CS**, não em CFOP.

Registros em `deliberacoes-comissoes.xml` cujo `idReuniao` não tem correspondente em `reunioes-comissoes.xml` **não são contados** por comissão/ano; quando correspondem a saídas reconhecidas, são listados em `saidas_comissoes.json` em `inconsistencias.registros_sem_reuniao`, com `idReuniao`, `idProcesso`, data, `nrOrdem`, `deliberacao` e motivo. No snapshot atual, há **123 registros históricos órfãos** no XML completo em **23 reuniões**; **121** correspondem a saídas reconhecidas e são listados; os outros dois são `Ciência do vencido` e `Concedida vista`, que não contariam mesmo com reunião. São em 2004, 2005, 2007, 2008 e um registro em 2017; **nenhum pertence ao recorte CCJR 2026 verificado**.

### Relatórios: Reuniões Conjuntas (experimental)

O chip **Reuniões Conjuntas** lista, por ano, todas as saídas registradas em **tramitacao.xml** com `Aprovado como parecer` ou `Aprovado na reunião conjunta`, quando a tramitação lista **mais de uma comissão**. As comissões podem aparecer por sigla ou nome; formas vistas incluem `CCJR, CEC, CFOP`, `CCJR e CFOP`, e listas nomeadas como `Comissões de Constituição, Justiça e Redação, de Segurança Pública e Assuntos Penitenciários, e de Finanças, Orçamento e Planejamento`. **Não há filtro por comissão**; só se escolhe `--ano` / o ano na intranet.

```bash
python scripts/baixar_dados_abertos.py --only tramitacao,comissoes,proposituras
python scripts/extrair_reunioes_conjuntas.py --ano 2025
```

O script lê `tramitacao.xml` em streaming; `comissoes-permanentes.xml` ajuda a reconhecer nomes/siglas e `proposituras.xml`, quando presente, acrescenta tipo, número e ementa. A fonte principal não é `deliberacoes-comissoes.xml`, porque reuniões conjuntas antigas ou ainda não publicadas podem faltar lá.

Gera `dados_abertos/reunioes_conjuntas_<ANO>.csv`, `dados_abertos/reunioes_conjuntas_<ANO>_relatorio.html` e atualiza `dados_abertos/reunioes_conjuntas.json`, mantendo outros anos já gerados. Reexecutar o mesmo ano substitui apenas esse ano. Roteamento: `#relatorios/reunioes-conjuntas/ANO`.

### Relatórios: Remanescentes de anos anteriores

O chip **Remanescentes de anos anteriores** mostra, por comissão e ano, o extrato de quantitativos por tipo de proposição do que já estava na comissão em **1º de janeiro do ano** e não tinha saída reconhecida até essa data. A intranet lê `dados_abertos/remanescentes_comissoes.json`, renderiza cartões, a tabela por tipo (PL subdividido), metadados e links para o **relatório HTML** e o **CSV**. Roteamento: `#relatorios/remanescentes/SIGLA/ANO`; exemplo `#relatorios/remanescentes/CCJR/2026`.

```bash
python scripts/baixar_dados_abertos.py --only proposituras,comissoes,reunioes,deliberacoes,tramitacao,palavras_chave,palavras_chave_processo
python scripts/extrair_remanescentes.py --comissao CCJR --ano 2026
```

Regra: a propositura tem Entrada/Reentrada na comissão antes do ano e nenhuma saída reconhecida entre a entrada e o início do ano. **Saídas dentro do ano não removem a propositura**: ela ainda era remanescente quando o ano começou. Saída reconhecida é a união das regras de **Saídas** (deliberações da comissão atribuídas a ela) com as de **Saídas Sem Parecer** (parecer, Quadro 5a, Quadro 5b e Quadro 6 em `tramitacao.xml`); as funções são importadas dos dois scripts, sem reimplementar regra. A tabela conta o ciclo de entrada/reentrada aberto no snapshot.

Cinco regras adicionais valem **só** neste relatório: (1) entrada em **outra comissão** depois da entrada nesta comissão também encerra o ciclo (cobre falhas de registro de saída em sistemas antigos); (2) **anexação/juntada** da propositura (`Anexado ao projeto de lei ...`, `Junte-se ESTE Projeto de Lei ao Projeto de Lei ...`) exclui a propositura dos remanescentes; (3) **inclusão/constância na Ordem do Dia** depois da entrada (`Incluído na Ordem do Dia`, `CONSTANDO NA ORDEM DO DIA`) também encerra o ciclo, indicando saída sem parecer; (4) **`Aprovado no congresso de comissões ...`** conta como saída com parecer; (5) **`Aprovado na reunião conjunta ...`** também conta como saída com parecer.

Gera `dados_abertos/remanescentes_<SIGLA>_<ANO>.csv`, `dados_abertos/<SIGLA>_<ANO>_remanescentes_relatorio.html` e atualiza `dados_abertos/remanescentes_comissoes.json`, mantendo outros pares comissão/ano. Reexecutar o mesmo par substitui apenas ele.

No HTML detalhado, a tabela tem **Propositura** (tipo + número/ano, com subtipo do PL abaixo), **Ementa**, **Entrada** (data + anos remanescentes entre parênteses + selo **C/NC**) e **Tramitações**: a última tramitação fica visível e, ao expandir, aparecem todas as tramitações da propositura, com o link **Exibir menos** para recolher.

Cada remanescente é classificado como **conclusivo (C)** ou **não conclusivo (NC)** pelas mesmas regras de Entradas (`classificar_conclusivo_proposicoes`); o resumo por tipo traz as colunas **NC / C / Remanescentes**, o índice guarda `nc`/`c` por linha e o CSV inclui `regime_nc_c` e `motivo_conclusivo`.

### Relatórios: Na comissão para julgamento

O chip **Na comissão para julgamento** não tem script Python próprio: é uma conta feita na intranet a partir dos índices já publicados, por comissão e ano:

> **remanescentes de anos anteriores** + **entradas** no ano − **saídas** no ano − **saídas sem parecer** no ano

As saídas sem parecer somam os Quadros **5a** (retiradas/arquivadas), **5b** (vencimento do prazo constitucional) e **6** (relator especial). A tabela repete as linhas dos outros relatórios - **PL** subdividido em Outros, Denominação, Utilidade Pública, Datas Comemorativas e Municípios de Interesse Turístico ou Estância Turística, depois **PR, PLC, PEC, Processos, PDL e Moções** - com as colunas **Remanescentes**, **Entradas**, **Saídas**, **Sem parecer**, **Na comissão**, **Concl. (C)** e **Não concl. (NC)**. A divisão C/NC aplica a mesma conta às parcelas conclusivas e não conclusivas de cada fonte; a diferença entre o total e C + NC vem das Redações Finais, que não têm regime. Há cartões e a origem de cada parcela; se faltar algum relatório para a comissão/ano, a conta é sinalizada como incompleta. Roteamento: `#relatorios/para-julgamento/SIGLA/ANO`.

Campos usados: `remanescentes` (Remanescentes), `total_entradas` (Entradas), `total_saidas` (Saídas) e `total` (Saídas Sem Parecer).

### Relatórios: Saídas Sem Parecer (quadros 5a, 5b e 6)

O chip **Saídas Sem Parecer**, na aba **Relatórios**, concentra, por comissão e ano, ciclos encerrados sem emissão de parecer pela comissão. A intranet lê `dados_abertos/saidas_sem_parecer_comissoes.json`, renderiza os três quadros separados — **Quadro 5a Retiradas / Arquivadas**, **Quadro 5b Retiradas por Prazo Constitucional** e **Quadro 6 Não Apreciadas - Relator Especial** — com `Propositura | NC | C | Total`, PL subdividido, os demais tipos, cartões, metadados e links. Roteamento: `#relatorios/saidas-sem-parecer/SIGLA/ANO`; exemplo `#relatorios/saidas-sem-parecer/CCJR/2026` (alias legado `#saidas-sem-parecer/...`). **Total 5 = Total 5a + Total 5b**; **Total 6** é separado. **Redação Final** não integra estes quadros.

```bash
python scripts/extrair_saidas_sem_parecer.py --comissao SIGLA --ano ANO
```

Cada execução atualiza `saidas_sem_parecer_comissoes.json`, `dados_abertos/<sigla_ano>_saidas_sem_parecer_relatorio.html` e `dados_abertos/auditoria/saidas_sem_parecer_<SIGLA>_<ANO>.csv`. Qualquer comissão cadastrada e qualquer ano disponível podem ser processados.

O HTML traz uma seção de **conferência de anexações/juntadas** do ano (`Anexado ao projeto de lei ...`, `Junte-se ...`, etc.) com a primeira saída reconhecida depois de cada uma e os próximos eventos. Ela serve para o secretário verificar se a anexação resultou em saída; **a anexação não é contada** nos Quadros 5a, 5b e 6.

Regras: reconstrução cronológica; mesma regra de entrada/reentrada de Entradas; um ciclo só conta se nenhuma saída anterior — incluindo **Parecer Aprovado** na própria comissão — o tiver encerrado; a primeira saída válida vence. **5a:** retirada/arquivamento. **5b:** proposição de autoria do Governador **ou** com veto + `Incluído na Ordem do Dia`, sem emissão de parecer ou outra saída após a última entrada/reentrada; `Comunicado Vencimento do Prazo` não é exigido. **6:** sem emissão de parecer após a última entrada/reentrada e `Designado Relator Especial`, `Designado como Relator Especial`, `Designado novo Relator Especial`, `Designada Relatora Especial`, `Relator Especial designado`, `Relatora Especial designada`, `Designado(a) Relator(a) Especial`, `Designado(a) como Relator(a) Especial`, ou variações `Designado`/`Designada`, `Relator`/`Relatora`, `novo`/`nova`, `como`. `C`/`NC` seguem as regras de conclusividade de Entradas. CSV de auditoria: `quadro`, `numero_ano`, `tipo`, `subtipo_pl`, `regime_nc_c`, `data_entrada_comissao`, `data_saida`, `texto_tramitacao_saida`, `ementa`.

### O que fica salvo no navegador

O protótipo usa o `localStorage` do navegador — nada é enviado para servidor:

| Chave | Guarda |
|---|---|
| `dac.manual.v1` | procedimentos abertos e preferência de ocultar o SPL |
| `dac.despachos.v1` | modelo escolhido e valores preenchidos nos despachos |

Para começar do zero, limpe os dados do site no navegador (F12 → Application → Local Storage) ou rode `localStorage.clear()` no console.

## Ideias para a próxima etapa

1. **Página de escala de secretários substitutos** — quem cobre quem, por comissão e por período.
2. **Calendário de reuniões** — reuniões das comissões e da DAC, com avisos automáticos.
3. **Integração com ferramentas externas** — embutir o Legis, o Teams ou o e-mail por link ou `<iframe>` (quando o acesso permitir).
4. **Levar o conteúdo para o SharePoint** — transformar as listas de manuais/links/telefones em listas do SharePoint (ou na intranet oficial da Alesp), para a DAC editar sem mexer em arquivo nenhum.
5. **Pauta das reuniões no card** — mostrar os itens da pauta (`/colegiado/reuniao/{idReuniao}/pauta`) direto na página inicial, sem abrir o portal.

## Para quem quiser mexer na estrutura (HTML/CSS/JS)

- **Temas claro/escuro:** todas as cores são variáveis CSS em `style.css`, no topo (`:root` = claro; o bloco `@media (prefers-color-scheme: dark)` = escuro). Para mudar uma cor, mude a variável — nunca escreva uma cor solta no meio do arquivo.
- **Criar uma aba nova:** (1) adicione um botão em `nav.abas` no `index.html` com `data-aba="minha-aba"`; (2) crie uma `<section id="aba-minha-aba" hidden>`; (3) no `app.js`, some `'minha-aba'` em `ABAS_VALIDAS` e escreva uma função `renderizaMinhaAba()`; (4) chame-a em `inicializa()`.
- **Busca:** a função `buscarTudo` em `app.js` define onde a busca olha (título, categoria, passos, descrição, ramal...). Para incluir um campo novo, adicione-o na lista de campos do tipo correspondente.
- **Listas editáveis (Telefones úteis, Links úteis, Despachos Prontos):** nas respectivas abas há botões de edição que levam às páginas `telefones-editar.html`, `links-editar.html` e `despachos-editar.html`. Ao salvar, as listas são gravadas em `dados-editaveis.json` pela API `/api/dados-editaveis` (`node server.js`, ou `python3 server.py`) e ficam visíveis para todos os usuários.


## Assistente Regimental da DAC (protótipo IA)

A aba **Ferramentas** contém o “Assistente Regimental da DAC”, um chatbot que responde perguntas regimentais com base nos textos cadastrados localmente e na API do Google Gemini.

### Como configurar a chave (administrador)
1. Acesse o Google AI Studio (https://aistudio.google.com/app/apikey) e crie uma chave de API (gratuita).
2. Abra o arquivo `config.js` (na raiz do projeto) e substitua `"COLE_SUA_CHAVE_AQUI"` pela sua chave:
   `const CONFIG_DAC = { GEMINI_API_KEY: "SUA_CHAVE_AQUI" };`
3. Salve o arquivo. O `config.js` está no `.gitignore` e não deve ser enviado ao repositório, para evitar expor a chave.

### Como alimentar a base de conhecimento
Edite o arquivo `base_conhecimento.js` e acrescente objetos ao array `BASE_CONHECIMENTO_DAC` no formato `{ id, fonte, referencia, texto }`, onde `fonte` pode ser `"Regimento Interno"`, `"Constituição Estadual"` ou `"Manual do Secretário"`. No futuro, adicione também itens com fonte `"Questão de Ordem"` para cobrir entendimentos da Presidência.

## Verificação rápida (depois de qualquer mudança)

1. Duplo clique no `index.html` — a página abre sem erro no console (F12 no navegador → aba "Console" deve estar limpa).
2. As abas abrem e a URL mostra `#inicio`, `#checklist`, `#passo-a-passo`, `#manuais`, `#despachos`, `#links`, `#telefones` e `#relatorios`. Dentro de **Relatórios**, use `#relatorios/entradas`, `#relatorios/saidas` e `#relatorios/saidas-sem-parecer`.
3. O botão **voltar** do navegador volta para a aba anterior.
4. A busca funciona com e sem acento (`vista` e `vísta` encontram o mesmo).
5. O botão **Copiar** da tabela copia o ramal (ou mostra o número no próprio botão, se o navegador bloquear).
6. Um procedimento aberto continua aberto depois de recarregar a página.
7. `index.html#passo-a-passo/registrar-cota` abre o manual já no procedimento certo.
8. A página fica boa em janela estreita (~400px) e no tema escuro do sistema.
