# 0004. Vite multi-page; Svelte 5 só no editor

- Status: Aceita
- Data: 2026-12-08

## Contexto

O site tem páginas simples (inicial, página do tour, player) e uma ferramenta interna de edição com muito estado (cenas, pontos, validação ao vivo, desfazer). A disciplina de desenvolvimento baseado em framework do próximo semestre também pede um framework aplicado de forma justificada.

## Decisão

O Vite gera um site com várias páginas, cada uma com seu próprio código. Site e player ficam em JavaScript puro. O editor usa Svelte 5 dentro do mesmo projeto Vite, sem SvelteKit por enquanto.

## Alternativas consideradas

- **SvelteKit, React ou Vue para tudo:** traria roteamento e hidratação que as páginas simples não precisam e aumentaria o código enviado ao visitante.
- **Editor em JavaScript puro:** possível, mas o estado reativo do editor ficaria mais difícil de manter.

## Consequências

- Visitantes não baixam o framework; só o editor o usa.
- Um único build e um único pipeline de testes.
- Se o editor virar um produto com login (fase SaaS), migrar para SvelteKit é o caminho natural.
