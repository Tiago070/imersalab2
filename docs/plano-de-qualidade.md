# Plano de qualidade

O que precisa ser verdade para uma versão ir ao ar, como cada item é verificado e o que ainda depende de uma pessoa. O plano é curto de propósito: um item só entra se alguém for de fato verificá-lo.

## O que não pode quebrar

| # | Risco | Por que importa | Como é verificado |
|---|---|---|---|
| 1 | Perder o trabalho de quem edita | O rascunho só existe no navegador | `test:editor`, `test:tour-novo`: recarregar, trocar de tour, sair logo depois de editar, exportar e reimportar |
| 2 | Publicar um tour quebrado | O visitante encontra cena sem foto ou ponto sem destino | Schema e integridade no editor e no build (`npm run validate`) |
| 3 | Um tour estragar outro | Todos moram no mesmo site | `test:tour-novo`: arquivos enviados só na pasta do tour, PR só com o `tour.json` dele |
| 4 | Desfazer mudança de outra pessoa ao publicar | Já aconteceu com a licença do Campus Ceres | Mescla de três vias: `npm test` e `test:tour-novo` |
| 5 | Barreira de acesso | Acessibilidade é o diferencial do projeto | axe-core (WCAG A e AA) no site, no player, no editor e na página do tour; contraste calculado para qualquer cor de marca |
| 6 | Visitante preso numa versão antiga, ou tour baixado que não abre sem sinal | O service worker fica entre o site e a pessoa | `test:offline`, com os servidores desligados de verdade |
| 7 | Texto de um tour virar código na página | O conteúdo vem de quem edita | `tests/pagina.test.mjs`; CSP conferida em `test:painel` |
| 8 | Uma pessoa ver ou mudar o tour de outra | O painel tem várias pessoas | `test:painel`: cada rota chamada por quem não pode |
| 10 | Pedido de exclusão que não apaga tudo, ou conta de nuvem inesperada | LGPD e serviço gratuito | `test:painel`: exclusão da conta, cópia dos dados, limites com envios simultâneos |
| 9 | Foto ou texto ir para a IA sem a pessoa saber, ou rascunho de IA passar por revisado | Privacidade do local e confiança na audiodescrição | `test:guia`: nada é enviado sem o aviso confirmado; `npm test`: todo texto de IA entra como não revisado |

## Verificação automática

Roda em todo pull request; sem ela verde, a `main` não aceita o PR.

| Comando | O que cobre | Rede |
|---|---|---|
| `npm test` | Regras puras: schema, mescla, roteiros, cores, página, som, voz | nenhuma |
| `npm run validate` | Todos os `tour.json` do repositório | nenhuma |
| `npm run test:e2e` | Site e player do Campus Ceres, no computador e no celular | isolada |
| `npm run test:editor` | Edição, exportação e publicação de um tour existente | GitHub e R2 simulados |
| `npm run test:tema` | Modo claro e escuro: escolha, sistema, contraste no site e no editor | isolada |
| `npm run test:tour-novo` | Criar um tour do zero, publicar, construir o site com ele, visitar e reabrir | GitHub e R2 simulados |
| `npm run test:guia` | Tutorial, próximos passos, rascunho com IA e fila de revisão | Gemini simulado |
| `npm run painel:build && npm run test:painel` | Login, permissões, aprovação e site público, com os servidores rodando no computador | Access, GitHub e Cloudflare simulados |
| `npm run test:offline` | Baixar um tour, interromper, retomar, visitar sem internet, atualizar e apagar | dois servidores locais |

Os testes de publicação nunca tocam o GitHub nem o R2 de verdade, e os de IA nunca chamam o Gemini. Por isso, a primeira publicação real de cada mudança no fluxo precisa ser acompanhada (item 4 abaixo).

## Verificação manual

Antes de entregar um tour a uma instituição:

1. **Celular Android e iPhone reais:** abrir a página e o tour, mover com o celular, ligar o som, sair do navegador (o som precisa parar) e voltar.
2. **Óculos (Meta Quest):** entrar em VR, trocar de cena, abrir o menu. No óculos e no celular, baixar o tour e repetir em modo avião.
3. **Leitor de tela (NVDA ou TalkBack):** percorrer um roteiro inteiro sem olhar para a tela.
4. **Publicação:** acompanhar o PR até o site atualizar e conferir a página no ar.
5. **Conteúdo:** audiodescrições revisadas por uma pessoa; autorização por escrito do local; nenhuma tela, documento ou pessoa identificável nas fotos.

Registre data, aparelho e resultado no PR ou numa issue. Um item não verificado é anotado como "não verificado", nunca como "ok".

## Pronto para o piloto

- [ ] Um tour de 5 a 10 cenas criado e publicado só pelo editor, sem mexer em código
- [ ] Nenhum defeito aberto dos riscos 1 a 4
- [ ] Itens 1 a 5 da verificação manual feitos nesse tour
- [ ] Uma pessoa que não conhece o projeto termina um roteiro sem ajuda

## Defeitos

Cada defeito vira uma issue com passos, resultado esperado e resultado obtido. A correção começa por um teste que falha. Perda de trabalho, publicação errada e falha de segurança param o resto; os demais entram na ordem do impacto para o visitante.
