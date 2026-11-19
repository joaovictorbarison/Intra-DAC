# Intra-DAC — Intranet da DAC (design curto)

Data: 2026-11-19
Status: aprovado em conversa com o usuário ("Pode criar.")

## Intenção e porquê
Protótipo funcional da intranet da DAC (Divisão de Apoio às Comissões Permanentes), Alesp.
Página inicial para todo secretário de Comissão: concentrar manuais, rotinas, orientações,
links, telefones e ferramentas num só lugar. O usuário aprende vendo na prática; o objetivo
real é virar ferramenta de uso, aprimorada aos poucos. Depois conectará à API do Legis.

## Objetivos e não-objetivos
- Objetivo: site estático que abre por duplo clique no `index.html`, fácil de editar por quem não programa.
- Não-objetivo: backend, banco de dados, login, integração com API nesta etapa (apenas preparação).

## Restrições
- HTML, CSS e JS puros; sem build, sem npm, sem frameworks; única dependência externa: Google Fonts (Space Grotesk, Inter).
- Tudo em português do Brasil; comentários curtos também em português.
- Funciona sem servidor (file://). Largura máx. do conteúdo 1040px. Responsivo (~400px), sem rolagem horizontal. Tabelas largas rolam em contêiner próprio.
- Acessibilidade: foco visível no teclado, contraste, rótulos nos campos, `prefers-reduced-motion`.
- Tema claro/escuro por `prefers-color-scheme`; todas as cores em variáveis CSS na raiz.
- Cores, claro: fundo #f3f5f7; superfície #ffffff; texto #14202b; secundário #5a6b7a; linhas #d8e0e6; destaque #0f6b6b; sobre destaque #ffffff; destaque suave #dff1ef; aviso fundo #fbefd5; aviso texto #6b4700.
- Cores, escuro: fundo #0e1519; superfície #162026; texto #e6edf1; secundário #93a4b1; linhas #263640; destaque #4fc3bd; sobre destaque #06201f; destaque suave #14393a; aviso fundo #3a2e12; aviso texto #e8c46b.
- Estilo institucional sóbrio: raios de 8–10px, bordas finas, sem sombras pesadas, sem gradientes, sem emojis.

## Abordagens consideradas
1. **Estático puro com `dados.js` como fonte única de conteúdo (escolhida).**
   Tudo que muda no dia a dia (textos, manuais, links, ramais, avisos) vive em `dados.js`,
   em listas de objetos comentadas; `app.js` só renderiza e interage. Sem dependências.
   Por que as outras não: 2) CMS/gerador estático — exigiria build e contraria "simples de editar";
   3) framework SPA — mesmo problema, e não abre por duplo clique sem servidor.

## Decisões (minhas chamadas)
- Pasta do projeto: `/Users/joaobarison/Intra-DAC` (não é repositório git; sem commits).
- `app.js` organizado em funções pequenas nomeadas por seção (renderizaInicio, renderizaManuais,
  renderizaLinks, renderizaTelefones, renderizaFerramentas, executaBusca, etc.) para facilitar novas abas.
- Busca no cabeçalho filtra manuais, links e telefones em tempo real, ignorando maiúsculas e acentos
  (normalização via `String.prototype.normalize('NFD')` + remoção de diacríticos); resultados
  agrupados por tipo com contagem, substituindo o conteúdo da aba ativa; limpar o campo restaura a aba.
- Navegação por hash: `#inicio`, `#manuais`, `#links`, `#telefones`, `#ferramentas`; aba atual destacada com sublinhado.
- Conteúdo de exemplo claramente ilustrativo (ramais 0000–0007, endereços "endereço a definir", etiqueta "Exemplo" nos avisos, etiqueta "Ideia" nas ferramentas). Nunca inventar telefones reais.
- Copiar ramal/despacho usa `navigator.clipboard`; se falhar, mostra o número/texto no próprio botão como fallback.
- Despachator gera o texto em tempo real a partir do formulário, incluindo "São Paulo, <data de hoje por extenso>" e "Secretaria da Comissão."
- Pesquisa de questões de ordem: apenas cartão descritivo; comentário no código marcando onde ligar a IA no futuro.
- README em português: como abrir, como editar conteúdo, como adicionar manual/link/telefone,
  seção "Ideias para a próxima etapa" (escala de substitutos, calendário de reuniões,
  integração por link/iframe, caminho para SharePoint) e seção para quem quiser mexer na estrutura (HTML/CSS/JS).

## O que fica para depois
API do Legis, autenticação, hospedagem, conteúdo real, SharePoint, IA na pesquisa de questões de ordem.
