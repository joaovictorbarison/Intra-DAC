# Intra-DAC — Intranet da DAC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Protótipo navegável da intranet da DAC (Alesp), abrindo por duplo clique no `index.html`, com conteúdo todo editável em `dados.js`.

**Architecture:** Site estático de 5 arquivos (`index.html`, `style.css`, `app.js`, `dados.js`, `README.md`). `dados.js` é a única fonte de conteúdo; `app.js` renderiza e interage, organizado em funções pequenas nomeadas por seção. Sem build, sem dependências além de Google Fonts.

**Tech Stack:** HTML5, CSS3 (variáveis na raiz, `prefers-color-scheme`), JavaScript puro (ES2020), Google Fonts (Space Grotesk, Inter).

**Spec:** `docs/superpowers/specs/2026-11-19-intra-dac-design.md` (leia antes de começar; as restrições de lá são globais).

**Nota de método:** não há framework de testes nem npm (regra do projeto). As "verificações" de cada tarefa são manuais: abrir o `index.html` no navegador e checar o console (Cmd+Opt+J no Chrome/Safari ou Cmd+Opt+C). Cada tarefa termina verificável por conta própria.

## Global Constraints

- HTML, CSS e JS puros; sem build, npm ou frameworks; única dependência externa: Google Fonts (Space Grotesk 500–700, Inter 400–600).
- Funciona via `file://` (duplo clique), sem servidor.
- Tudo em português do Brasil; comentários curtos também em português.
- Largura máx. do conteúdo 1040px, centralizado; margem lateral mínima de 16px em telas pequenas; sem rolagem horizontal da página; tabelas largas rolam em contêiner próprio (`overflow-x: auto`).
- Tema claro/escuro por `prefers-color-scheme`; TODAS as cores como variáveis CSS na raiz (valores exatos no spec).
- Raios 8–10px, bordas finas, sem sombras pesadas, sem gradientes, sem emojis.
- Acessibilidade: `:focus-visible` visível, contraste, `label`/`aria-label` em campos e botões, `prefers-reduced-motion` respeitado.
- Estrutura de arquivos exata: `index.html`, `style.css`, `app.js`, `dados.js`, `README.md` (+ `docs/` de design).
- Conteúdo de exemplo claramente ilustrativo: ramais 0000–0007; URLs "endereço a definir" quando não houver URL real; links reais com `target="_blank" rel="noopener"`; etiqueta "Exemplo" nos avisos; etiqueta "Ideia" nas ferramentas. NUNCA inventar telefones reais.
- Busca: ignora maiúsculas e acentos; filtra manuais (título, categoria, passos), links (título, descrição) e telefones (setor, finalidade, ramal); enquanto houver texto, mostra resultados agrupados por tipo com contagem; sem resultados → mensagem sugerindo outra palavra; limpar o campo volta à aba atual.
- Navegação por hash da URL (`#inicio`, `#manuais`, `#links`, `#telefones`, `#ferramentas`), com o botão voltar funcionando; aba atual destacada com sublinhado na cor de destaque.

## Review Focus

1. **Busca com acentos/maiúsculas misturados** ("vísta", "PROTOCOLO") — esperado: mesmo resultado que a forma normalizada. → teste manual na Task 4 e Task 6.
2. **`navigator.clipboard` em `file://` ou com permissão negada** — esperado: botão mostra o próprio número/texto como fallback, sem erro no console. → teste manual na Task 4 (telefones e despacho).
3. **Links `target="_blank"` sem `rel="noopener"`** — esperado: todo link externo novo leva `rel="noopener"`; endereços "a definir" não são `<a>` clicável quebrando, ou são texto claramente não-navegável. → teste manual na Task 4 e verificação final Task 6.
4. **Layout em ~400px e rolagem horizontal indesejada** (tabela de telefones, grade de links/cartões) — esperado: sem scroll da página; tabela rola no contêiner. → teste manual na Task 3 e Task 6.
5. **Variável CSS faltando no tema escuro** (cor hardcoded escapou) — esperado: nenhuma cor literal fora das variáveis; alternar o SO para escuro não deixa elemento ilegível. → teste na Task 3 e Task 6.

---

### Task 1: `dados.js` — fonte única de conteúdo

**Files:**
- Create: `dados.js`

**Interfaces:**
- Produces: globais `MANUAIS` (array de `{ titulo, categoria, atualizado, passos: string[] }`), `LINKS` (array de `{ titulo, descricao, url }`), `TELEFONES` (array de `{ setor, finalidade, ramal }`), `AVISOS` (array de `{ titulo, texto }`). `url` pode ser o texto literal `"endereço a definir"` (sem link) ou uma URL real `https://...`.

- [ ] **Step 1: Criar `dados.js`** com comentário de cabeçalho explicando que é o único arquivo a editar para trocar textos. Conteúdo mínimo (exatamente estes itens):
  - `MANUAIS` — 6 itens das categorias Secretariado, Processo legislativo (2), CPIs, Gestão da DAC, Atendimento:
    1. "Trabalho pós-reunião no Legis" (Secretariado, atualizado "nov/2026"): passos — registrar presenças dos membros; lançar o resultado de cada item de pauta; registrar pedidos de vista; conferir o relatório de votação; atualizar o status da reunião.
    2. "Pedido de vista" (Processo legislativo): passos — conferir se o pedido é tempestivo; registrar no Legis vinculado ao item; avisar a presidência da comissão; ajustar o prazo de vista no sistema; comunicar ao relator.
    3. "Parecer com assinatura eletrônica" (Processo legislativo): passos — receber o parecer do relator; conferir identificação da proposição; anexar no Legis; encaminhar para assinatura eletrônica; conferir retorno e arquivar.
    4. "Secretariado de CPI: instalação e atas" (CPIs): passos — preparar o ato de instalação; registrar presentes na sessão de instalação; lavrar e conferir a ata; publicar no Legis; arquivar documentos da CPI.
    5. "Secretário substituto em faltas e férias" (Gestão da DAC): passos — identificar o substituto na escala; transferir pendências e acessos; comunicar a presidência da comissão; acompanhar na volta; registrar o período na escala.
    6. "Atendimento a Presidentes de Comissão e gabinetes" (Atendimento): passos — identificar o solicitante e a comissão; registrar a demanda; resolver ou encaminhar ao setor certo; dar retorno em até 1 dia útil; anotar o que for recorrente.
  - `LINKS` — 8 itens: Legis; Regimento Interno da Alesp; Constituição do Estado de São Paulo; Ementário de CPIs; Banco de Projetos (Resolução 862/2009); Equipe da DAC no Teams; Questões de ordem; Portal da Alesp. Use `url: "endereço a definir"` onde não houver certeza de URL real; use URL real apenas se tiver certeza (ex.: `https://www.al.sp.gov.br`). Descrições curtas, uma linha cada.
  - `TELEFONES` — 8 itens, ramais `0000`–`0007`, claramente fictícios: Gestão da DAC; Diretoria do Departamento de Comissões; Plantão do secretariado; Suporte do Legis (TI); Protocolo; Apoio ao Plenário; Gabinete da Presidência; Taquigrafia e transcrição. `finalidade` uma linha por item.
  - `AVISOS` — 2 itens: (a) reunião quinzenal da DAC (às terças, 10h, sala de reuniões da DAC — exemplo); (b) capacitação em Legis e Teams (turma de dezembro — exemplo). Começar o texto com "Exemplo:" para deixar claro.
- [ ] **Step 2: Verificar sintaxe** — abrir o arquivo num navegador ou rodar mentalmente um parse; melhor: `node --check dados.js` se node existir (`which node`); esperado: sem erros. Se node não existir, prossiga (a Task 6 confere via navegador).

### Task 2: `index.html` — estrutura da página

**Files:**
- Create: `index.html`

**Interfaces:**
- Produces (IDs/classes que o CSS e o JS usam — manter exatamente): `#aviso-prototipo` (faixa no topo), `header.cabecalho` com `.marca` (nome "Intranet DAC" + subtítulo) e `#busca` (input de busca, placeholder "Buscar manual, link ou ramal"), `nav.abas` com botões `data-aba="inicio|manuais|links|telefones|ferramentas"`, `main` com `section#aba-inicio`, `#aba-manuais`, `#aba-links`, `#aba-telefones`, `#aba-ferramentas`, `#resultados-busca` (área de resultados, oculta por padrão), `footer`. Fontes via `<link>` do Google Fonts; `dados.js` e `app.js` via `<script src="..." defer>` ao final do `<body>` (dados antes do app).

- [ ] **Step 1: Criar `index.html`** seguindo esta ordem (comentários curtos em português em cada bloco):
  1. `<head>`: charset, viewport, título "Intranet DAC — Divisão de Apoio às Comissões Permanentes", links Google Fonts (Space Grotesk 500,600,700; Inter 400,500,600), `style.css`.
  2. Faixa de aviso: "Protótipo para visualização. Textos, endereços e ramais são exemplos e devem ser substituídos pelos dados reais da DAC." (classe `aviso-prototipo`, papel `status` ou apenas texto visível).
  3. Cabeçalho: `div.marca` com `h1` "Intranet DAC" + `p.subtitulo` "Divisão de Apoio às Comissões Permanentes"; `label` (pode ser `.sr-only`) "Buscar na intranet" + `input#busca[type=search, placeholder="Buscar manual, link ou ramal", autocomplete=off]`.
  4. `nav.abas` (`aria-label="Navegação principal"`): 5 botões conforme Interfaces.
  5. `main`:
     - `#aba-inicio`: `h2` "Tudo o que a divisão precisa, num só lugar" + parágrafo curto; grade `.cartoes-rapidos` com 4 cartões-botão (Manuais, Links úteis, Telefones, Ferramentas), cada um com `.contagem` (preenchida via JS), título e uma frase; duas colunas `.duas-colunas`: "Mais consultados" (`ol#mais-consultados`, preenchida via JS com os 3 primeiros manuais) e "Avisos da divisão" (`#avisos-lista`, via JS, cartões com etiqueta "Exemplo").
     - `#aba-manuais`: `h2` "Manuais e rotinas"; filtros `.filtros` com botões-pílula `data-filtro="todos|secretariado|processo-legislativo|cpis|gestao-dac|atendimento"` ("Todos, Secretariado, Processo legislativo, CPIs, Gestão da DAC, Atendimento"); contêiner `#lista-manuais`.
     - `#aba-links`: `h2` "Links úteis"; grade `#grade-links`.
     - `#aba-telefones`: `h2` "Telefones úteis"; contêiner `.tabela-rolante` > `table#tabela-telefones` (thead: Setor | Para quê | Ramal | `<span class="sr-only">Ações</span>`); tbody via JS.
     - `#aba-ferramentas`: `h2` "Ferramentas"; duas demonstrações:
       (a) cartão "Despachator da DAC" com etiqueta `.etiqueta-ideia` "Ideia": form `#form-despacho` com select `#despacho-tipo` (opções exatas: "Encaminhamento ao relator", "Juntada de documento", "Registro de pedido de vista", "Inclusão em pauta"), input `#despacho-comissao` ("Comissão"), input `#despacho-proposicao` ("Proposição", ex.: "PL 123/2026"), textarea `#despacho-obs` ("Observação", opcional); caixa `pre#texto-despacho` com o despacho gerado em tempo real; botão `#btn-copiar-despacho` "Copiar despacho".
       (b) cartão "Pesquisa de questões de ordem" com etiqueta "Ideia": apenas texto descritivo informando que a busca terá resumo sugerido por IA e revisão humana; incluir comentário HTML `<!-- Futuro: ligar aqui a busca de questões de ordem com resumo por IA e revisão humana. -->`.
     - `#resultados-busca[hidden]`: área onde a busca renderiza os resultados agrupados (título "Resultados para: …", blocos por tipo com contagem, mensagem de vazio).
  6. `footer`: linha simples — "Intranet DAC — protótipo para visualização · Divisão de Apoio às Comissões Permanentes · Alesp" + link "#inicio" "Voltar ao início".
- [ ] **Step 2: Verificar** — abrir `index.html` no navegador; esperado: página renderiza a estrutura (vazia de conteúdo, que vem depois), sem erros no console (dados.js/app.js ainda podem faltar — criar placeholders vazios se quiser zero erros; caso contrário aceite 404s apenas até Task 4).

### Task 3: `style.css` — visual completo

**Files:**
- Create: `style.css`

**Interfaces:**
- Consumes: classes/IDs da Task 2.
- Produces: tema via variáveis na `:root` e `@media (prefers-color-scheme: dark)` redefinindo as MESMAS variáveis. Nomes de variável (exatos): `--fundo`, `--superficie`, `--texto`, `--texto-2`, `--linha`, `--destaque`, `--sobre-destaque`, `--destaque-suave`, `--aviso-fundo`, `--aviso-texto`, `--fonte-titulo`, `--fonte-texto`, `--raio`, `--largura-max`.

- [ ] **Step 1: Criar `style.css`** com:
  1. `:root` com as variáveis claras do spec (fundo #f3f5f7, superfície #ffffff, texto #14202b, texto-2 #5a6b7a, linha #d8e0e6, destaque #0f6b6b, sobre-destaque #ffffff, destaque-suave #dff1ef, aviso-fundo #fbefd5, aviso-texto #6b4700) + `--fonte-titulo: 'Space Grotesk', sans-serif`, `--fonte-texto: 'Inter', sans-serif`, `--raio: 10px`, `--largura-max: 1040px`.
  2. Bloco `@media (prefers-color-scheme: dark)` redefinindo: #0e1519, #162026, #e6edf1, #93a4b1, #263640, #4fc3bd, #06201f, #14393a, aviso #3a2e12/#e8c46b.
  3. `* { box-sizing: border-box }`; body: fonte Inter, fundo, cor, margem 0; `main`/cabeçalho/rodapé com `max-width: var(--largura-max); margin-inline: auto; padding-inline: 16px` (margem lateral mínima de 16px).
  4. Faixa de aviso: fundo `--aviso-fundo`, texto `--aviso-texto`, texto centralizado, fonte pequena, sem borda pesada.
  5. Cabeçalho: flex (marca à esquerda, busca à direita); empilha em coluna abaixo de ~640px. `h1` Space Grotesk 700; subtítulo `--texto-2`. Input de busca: superfície, borda `--linha`, raio, padding, `width: min(340px, 100%)`.
  6. Abas: flex com gap; botões sem fundo, padding inferior, `border-bottom: 2px solid transparent`; `[aria-current="page"]` (ou `.aba-ativa`) recebe `border-color: var(--destaque)` + cor `--destaque`; hover suave; `:focus-visible` com outline de 2–3px `--destaque` com offset.
  7. Cartões (`.cartao`, cartões rápidos, avisos, links, manuais em `<details>`): superfície, borda 1px `--linha`, raio `var(--raio)`, padding, SEM sombras pesadas (no máx. sombra mínima e sutil, ou nenhuma). Cartões rápidos: `.contagem` grande (Space Grotesk 700) na cor `--destaque`.
  8. Grade de cartões rápidos e de links: `display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap`. Duas colunas do início empilham abaixo de ~800px.
  9. Manuais: pílulas de filtro (`border-radius: 999px`, borda `--linha`; pílula ativa: fundo `--destaque`, texto `--sobre-destaque`); `<details>` com `summary` como título clicável (cursor pointer; seta/girar via `details[open] summary`), meta (categoria · atualizado) em `--texto-2` pequena; lista `ol` dos passos.
  10. Tabela de telefones: `th,td` com padding, borda inferior `--linha`; `.tabela-rolante { overflow-x: auto }`; botão "Copiar" pequeno (borda `--linha`, raio).
  11. Etiquetas (`.etiqueta-exemplo`, `.etiqueta-ideia`): fundo `--destaque-suave`, texto `--destaque`, raio 999px, fonte pequena maiúscula com letter-spacing.
  12. `pre#texto-despacho`: superfície suave (`--destaque-suave` ou superfície), borda `--linha`, raio, padding, `white-space: pre-wrap` (quebra em telas pequenas).
  13. `:focus-visible { outline: 2px solid var(--destaque); outline-offset: 2px; }` global; `@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }`.
  14. `.sr-only` (visualmente oculto, acessível a leitores de tela).
- [ ] **Step 2: Verificar em ~400px e tema escuro** — DevTools com largura 400px: sem rolagem horizontal da página, tabelas rolam só no contêiner; alternar SO para escuro (ou forçar via DevTools → Rendering → prefers-color-scheme): todas as cores vêm de variáveis (nenhum texto ilegível, aviso legível). Nenhum valor de cor literal fora das variáveis (grep `#` em style.css fora dos blocos `:root`/dark — exceto `transparent`).

### Task 4: `app.js` — navegação, renderização, busca e ferramentas

**Files:**
- Create: `app.js`

**Interfaces:**
- Consumes: globais `MANUAIS`, `LINKS`, `TELEFONES`, `AVISOS` (Task 1); IDs/classes da Task 2; variáveis da Task 3.
- Produces: funções pequenas e nomeadas, uma por responsabilidade — `normalizaTexto(txt)`, `trocaAba(nomeAba)`, `renderizaContadores()`, `renderizaMaisConsultados()`, `renderizaAvisos()`, `renderizaManuais(filtro)`, `renderizaLinks()`, `renderizaTelefones()`, `copiaTexto(texto, botao)`, `montaDespacho()`, `executaBusca()`, `inicializa()`. Sem listeners soltos fora de `inicializa()`.

- [ ] **Step 1: Criar `app.js`** com as funções acima (comentários curtos em português). Comportamentos exatos:
  - `normalizaTexto`: `String(txt).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')` (remover diacríticos).
  - Hash routing: abas com `data-aba`; `trocaAba(nome)` alterna `hidden` nas sections, define `aria-current="page"` no botão ativo (remove dos outros) e atualiza `location.hash`; no carregamento e em `hashchange`, lê `location.hash.slice(1)` e valida contra lista conhecida, com `inicio` como padrão. Botão voltar do navegador funciona (hashchange).
  - `renderizaContadores`: preenche `.contagem` dos 4 cartões rápidos com `MANUAIS.length`, `LINKS.length`, `TELEFONES.length` e o número de ferramentas (2).
  - `renderizaMaisConsultados`: `ol#mais-consultados` com os 3 primeiros `MANUAIS` (título + categoria pequena).
  - `renderizaAvisos`: `#avisos-lista` a partir de `AVISOS`, cada cartão com etiqueta "Exemplo".
  - `renderizaManuais(filtro)`: filtra por categoria normalizada (`'todos'` mostra tudo); para cada manual, um `<details>` com `<summary>` título + meta "Categoria · Atualizado: <atualizado>" + `<ol>` com os passos.
  - Filtros: clique numa pílula define filtro ativo (classe `.ativo`, `aria-pressed`) e re-renderiza; busca vazia restaura.
  - `renderizaLinks`: grade de cartões; `url === "endereço a definir"` → endereço em `<code>` como texto (sem link); senão `<a href target="_blank" rel="noopener">`. Endereço exibido em fonte monoespaçada pequena.
  - `renderizaTelefones`: linhas da tabela com botão "Copiar" por linha; clique → `copiaTexto(ramal, botao)`.
  - `copiaTexto`: `navigator.clipboard.writeText`; em sucesso, botão vira "Copiado!" por ~2s; em falha (exceção ou API ausente), botão mostra o próprio texto copiado (ex.: "Ramal: 0003" ou o número em si) até nova tentativa/blur — nunca quebrar com erro no console.
  - Busca (`#busca`, evento `input`): se vazio após `trim` → esconde `#resultados-busca` e restaura a aba atual; senão esconde as sections? NÃO — spec: "enquanto houver texto no campo, a página mostra os resultados agrupados por tipo, com a contagem". Implementar: esconder a `<section>` da aba atual e mostrar `#resultados-busca` com até 3 grupos (Manuais, Links, Telefones), cada um com título + contagem; item de manual mostra título + categoria; link mostra título + descrição (com link se houver); telefone mostra setor + ramal. Filtro por inclusão da normalização em qualquer um dos campos do tipo (manual: título, categoria, passos unidos; link: título, descrição; telefone: setor, finalidade, ramal). Nada encontrado → `#resultados-busca` com mensagem tipo: "Nada encontrado para '<termo>'. Tente outra palavra, como 'vista', 'legis' ou 'protocolo'." Limpar o campo → restaura aba atual (sem mudar hash).
  - Despachator: em qualquer `input`/`change` nos 4 campos, `montaDespacho()` regenera `pre#texto-despacho` no formato:
    `Despacho — <tipo>\n\nProposição: <proposicao>\nComissão: <comissao>\n<observacao ? 'Observação: ' + observacao + '\n' : ''>São Paulo, <data de hoje por extenso em pt-BR>.\nSecretaria da Comissão.`
    Data: `new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })`. Campos vazios viram `____` no texto (placeholder para preencher à mão). Botão `#btn-copiar-despacho` usa `copiaTexto` com o `textContent` do `pre`.
  - `inicializa()`: chama renderizações, define aba inicial pelo hash, registra listeners (hashchange, busca, filtros, abas, formulário). `document.addEventListener('DOMContentLoaded', inicializa)` ou script com `defer` (preferir `defer` + chamada direta no fim).
- [ ] **Step 2: Verificar** (abrir `index.html`): abas trocam e hash atualiza; voltar/avançar do navegador funciona; contadores mostram 6/8/8/2; filtros funcionam; `<details>` abrem/fecham; "Copiar" troca o texto do botão (e com clipboard bloqueado — DevTools → permissões — mostra o ramal no botão, sem erro no console); busca por "vísta" e "PROTOCOLO" encontra resultados; busca sem match mostra a mensagem; limpar a busca restaura a aba; despacho se atualiza em tempo real e "Copiar despacho" funciona.

### Task 5: `README.md` — guia em português

**Files:**
- Create: `README.md`

**Interfaces:** nenhuma (documentação).

- [ ] **Step 1: Criar `README.md`** com estas seções, em português claro, sem jargão:
  1. O que é (1 parágrafo) + aviso de que é um protótipo com dados de exemplo.
  2. "Como abrir" — duplo clique em `index.html`; funciona sem internet? NÃO (Google Fonts precisa de internet; se faltar, a página funciona com fonte padrão do sistema). Mencionar isso.
  3. "Como editar o conteúdo" — quase tudo está em `dados.js`: abrir, editar o texto entre aspas, salvar, F5. Regras de ouro: não apagar vírgulas nem colchetes/chaves; textos sempre entre aspas duplas ou simples; se estragar, Ctrl+Z.
  4. "Como adicionar um manual" — bloco de exemplo de objeto `manual` para copiar/colar dentro de `MANUAIS`.
  5. "Como adicionar um link" — idem; explicar `"endereço a definir"` vs URL real com `https://`.
  6. "Como adicionar um telefone" — idem; lembrar que ramais de exemplo são fictícios e devem ser substituídos.
  7. "Estrutura dos arquivos" — tabela curta: `index.html` (estrutura), `style.css` (visual/cores nas variáveis no topo), `app.js` (comportamento), `dados.js` (conteúdo).
  8. "Ideias para a próxima etapa" — escala de secretários substitutos; calendário de reuniões; integração com ferramentas externas por link ou iframe; levar o conteúdo para o SharePoint (ex.: lista do SharePoint como fonte dos manuais/links, ou intranet existente da Alesp).
  9. "Para quem quiser mexer na estrutura" — avisos: onde ficam as variáveis CSS de tema claro/escuro; como criar uma nova aba (seção no HTML + botão na `nav.abas` + função `renderizaX()` no app.js + `data-aba`); não editar `<details>`/template gerado salvo em `app.js`.
  10. "Verificação rápida" — checklist de 6 itens (abrir, console limpo, busca, abas, copiar, 400px/tema escuro).

- [ ] **Step 2: Verificar** — ler o README como se fosse um colega não-programador: cada passo executável, nenhum termo sem explicação.

### Task 6: Verificação final ponta a ponta

**Files:** nenhum (só verificação).

- [ ] **Step 1: Rodar o checklist completo** abrindo `index.html`: (1) console sem erros; (2) as 5 abas abrem e o hash muda; (3) voltar do navegador funciona; (4) busca: "vista", "vísta", "PROTOCOLO", "Legis", termo sem match, limpar campo; (5) filtros de manuais + `<details>`; (6) copiar ramal e copiar despacho, com e sem permissão de área de transferência; (7) links: externos abrem em nova aba com `noopener`, "endereço a definir" não é clicável; (8) ~400px sem scroll horizontal, tabela rola no contêiner; (9) tema escuro legível, nenhuma cor fora das variáveis; (10) README confere com a realidade (nomes de arquivos, IDs).
- [ ] **Step 2: Relatar** ao usuário, em poucas linhas: o que foi criado, como abrir, o que é exemplo e deve ser substituído, e o que ficou para a API do Legis.
