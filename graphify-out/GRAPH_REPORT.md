# Graph Report - Intra-DAC  (2026-11-23)

## Corpus Check
- Corpus is ~25,810 words - fits in a single context window. You may not need a graph.

## Summary
- 209 nodes · 408 edges · 9 communities (7 shown, 2 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 50 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- GUI Navigation Helpers
- Intranet UI Tabs
- App Routing Core
- Editable Data API
- Test Utilities
- Static Server & Data API
- Checklist & Manual Data
- Intranet Content Data
- Intra-DAC Design Docs

## God Nodes (most connected - your core abstractions)
1. `inicializa()` - 13 edges
2. `index.html — página principal da Intranet DAC` - 13 edges
3. `el()` - 12 edges
4. `escHtml()` - 12 edges
5. `elGuia()` - 12 edges
6. `inicializaGuias()` - 12 edges
7. `Intranet DAC — Divisão de Apoio às Comissões Permanentes (Alesp)` - 12 edges
8. `renderizaManual()` - 10 edges
9. `Editor da lista de Despachos Prontos` - 10 edges
10. `Editor da lista de Links úteis` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Faixa de aviso de protótipo na página` --semantically_similar_to--> `Protótipo para visualização com dados fictícios`  [INFERRED] [semantically similar]
  index.html → README.md
- `Fonte citada: Checklist para Conferência de Pareceres` --semantically_similar_to--> `Checklist para Conferência de Pareceres — 15 itens em 4 grupos`  [INFERRED] [semantically similar]
  index.html → README.md
- `Fonte citada: Manual do Secretário de Comissões — Procedimentos Passo a Passo (31/07/2024)` --semantically_similar_to--> `Manual do Secretário de Comissões — 7 partes, 34 procedimentos, 451 passos`  [INFERRED] [semantically similar]
  index.html → README.md
- `Editor da lista de Despachos Prontos` --semantically_similar_to--> `Editor da lista de Links úteis`  [INFERRED] [semantically similar]
  despachos-editar.html → links-editar.html
- `Editor da lista de Despachos Prontos` --semantically_similar_to--> `Editor da lista de Telefones úteis`  [INFERRED] [semantically similar]
  despachos-editar.html → telefones-editar.html

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Editores de listas gravando no JSON editável compartilhado** — despachos_editar_pagina, links_editar_pagina, telefones_editar_pagina, readme_dados_editaveis_json, readme_server_py [INFERRED 0.85]
- **Dois guias de consulta do piloto: checklist e manual passo a passo** — index_aba_checklist, index_aba_passo_a_passo, readme_checklist_pareceres, readme_manual_secretario [INFERRED 0.75]

## Communities (9 total, 2 thin omitted)

### Community 0 - "GUI Navigation Helpers"
Cohesion: 0.12
Nodes (44): abreProcedimento(), achataProcedimentos(), aoMudarDespacho(), aoMudarManual(), atualizaDespachos(), carregaEstado(), copiaTextoGuia(), destacaTexto() (+36 more)

### Community 1 - "Intranet UI Tabs"
Cohesion: 0.07
Nodes (36): Aba Checklist para conferência de pareceres, Aba Início — agenda, cartões, consultados e avisos, Aba Manuais e rotinas com filtro por categoria, Aba Passo a passo — Manual do Secretário de Comissões, Busca global e seção Resultados da busca, Cartões de acesso rápido com contagem preenchida pelo app.js, Formulário de despacho: modelo, comissão, deputado, data e observação, Fonte citada: Checklist para Conferência de Pareceres (+28 more)

### Community 2 - "App Routing Core"
Cohesion: 0.12
Nodes (36): ABAS_VALIDAS, aplicarRota(), atualizaReunioesConvocadas(), buscarTudo(), carregaDadosEditaveis(), copiaTexto(), dataCurta(), DIAS_SEMANA (+28 more)

### Community 3 - "Editable Data API"
Cohesion: 0.11
Nodes (38): Endpoint /api/dados-editaveis (GET e POST) usado pelo editor, camposTexto() — junta o array campos com vírgulas, carrega() do editor de despachos, CHAVE = 'despachos' — chave da lista no JSON editável, esc() — escape de HTML no editor de despachos, linhaParaSalvar() — normaliza id, titulo, quando, campos e texto, MODELOS_DESPACHO — base inicial dos modelos de despacho, Editor da lista de Despachos Prontos (+30 more)

### Community 4 - "Test Utilities"
Cohesion: 0.14
Nodes (10): assert, claro, css, cssGuia, escuro, fs, inicioDark, paleta (+2 more)

### Community 6 - "Checklist & Manual Data"
Cohesion: 0.33
Nodes (6): CHECKLIST_PARECERES, MANUAL_SECRETARIO, MODELOS_DESPACHO, SISTEMAS_MANUAL, assert, { test }

### Community 7 - "Intranet Content Data"
Cohesion: 0.29
Nodes (6): AVISOS, CONFIG_REUNIOES, LINKS, MANUAIS, REUNIOES_RESERVA, TELEFONES

## Knowledge Gaps
- **16 isolated node(s):** `Intra-DAC — Intranet da DAC Implementation Plan`, `Intra-DAC — Intranet da DAC (design curto)`, `MANUAIS — lista de manuais e rotinas`, `LINKS — lista de links úteis`, `TELEFONES — lista de telefones e ramais úteis` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 59 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Navegação principal controlada pelo hash da URL` connect `Intranet UI Tabs` to `Editable Data API`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `inicializa()` (e.g. with `aplicarRota()` and `executaBusca()`) actually correct?**
  _`inicializa()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Intra-DAC — Intranet da DAC Implementation Plan`, `Intra-DAC — Intranet da DAC (design curto)`, `MANUAIS — lista de manuais e rotinas` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `GUI Navigation Helpers` be split into smaller, more focused modules?**
  _Cohesion score 0.1191919191919192 - nodes in this community are weakly interconnected._
- **Should `Intranet UI Tabs` be split into smaller, more focused modules?**
  _Cohesion score 0.06829268292682927 - nodes in this community are weakly interconnected._
- **Should `App Routing Core` be split into smaller, more focused modules?**
  _Cohesion score 0.12179487179487179 - nodes in this community are weakly interconnected._
- **Should `Editable Data API` be split into smaller, more focused modules?**
  _Cohesion score 0.10953058321479374 - nodes in this community are weakly interconnected._