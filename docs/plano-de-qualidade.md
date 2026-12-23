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
| 11 | A pessoa ficar presa: tela de erro sem saída, botão pequeno demais, texto coberto | Quem não consegue seguir vai embora sem avisar | `test:ux`; roteiro de tarefas da seção Experiência de uso |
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
| `npm run test:ux` | Todas as telas públicas e as do editor em três tamanhos (celular, tablet, computador): rolagem lateral, texto e alvo de toque mínimos; telas de erro e nova tentativa | isolada |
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

## Experiência de uso

### O que cada tela precisa cumprir

| Tela | A pessoa veio para | Está boa quando |
|---|---|---|
| Página inicial | Entender o que é e entrar num tour | O botão "Entrar no tour" aparece sem rolar, em qualquer tamanho |
| Página do tour | Escolher por onde começar | Áreas e roteiros abrem o tour já no lugar certo |
| Player | Olhar em volta e ir de um lugar a outro | A primeira troca de ambiente acontece sem abrir a Ajuda |
| Painel de pontos e roteiro | Saber onde está e seguir | "Próxima parada" fica à vista sem rolar |
| Meus tours | Continuar ou criar um tour | A ação principal é uma só e é laranja |
| Editor | Ligar cenas e escrever textos | Os próximos passos dizem o que falta e abrem a tarefa |
| Fila de revisão | Conferir texto contra foto | Foto e texto aparecem juntos; aprovar é um toque |
| Painel e Minha conta | Cadastrar, aprovar, sair | Ação sem volta pede confirmação e diz o que será perdido |

### Regras para toda tela nova

1. Uma ação principal por tela. Ação tem cara de botão; link leva a outra página.
2. Texto a partir de 11 px e alvo de toque a partir de 24 px (44 px nos botões do player). O `test:ux` confere os mínimos.
3. Erro diz o que houve em palavras comuns e oferece uma saída. Nada de código ou mensagem do navegador.
4. Nada cobre o que a pessoa precisa ver ou tocar.
5. A mesma coisa tem o mesmo nome em todas as telas, e a quantidade concorda com a palavra ("1 cena", "2 cenas").
6. Funciona em claro e escuro, só com o teclado e em 360 px de largura.

### Teste com pessoas

Os testes automáticos dizem se a tela cabe, não se ela é entendida. Antes do piloto, cinco pessoas que não conhecem o projeto fazem as tarefas abaixo, sem ajuda, pensando em voz alta. Anote quem terminou, o tempo e onde parou.

| # | Tarefa | Onde | Meta |
|---|---|---|---|
| 1 | Encontre a Biblioteca e veja o que há dentro dela | Celular | 4 de 5 terminam em até 1 minuto |
| 2 | Faça as três primeiras paradas de um roteiro | Celular | 4 de 5 sem abrir a Ajuda |
| 3 | Ouça a descrição do lugar e depois faça parar | Celular | 4 de 5 acham o botão sozinhas |
| 4 | Ligue o som do ambiente (e não a voz) | Celular | 4 de 5 acertam na primeira tentativa |
| 5 | Crie um tour com três fotos e ligue as cenas | Computador | 3 de 5 terminam em até 15 minutos |

A tarefa 4 testa uma dúvida em aberto: "Áudio" e "Som" lado a lado podem ser confundidos. Se for pesquisa acadêmica, o teste segue a aprovação do comitê de ética; o registro não guarda nome nem gravação sem autorização.

### Quando repetir

- **Em cada PR que muda tela:** testes automáticos e uma olhada em claro, escuro, celular e computador.
- **Antes de divulgar ou entregar um tour:** a verificação manual acima.
- **Antes do piloto e depois de mudança grande:** o teste com pessoas.

### Pontos em aberto

Achados na revisão de 23/12/2026 que pedem decisão ou material, não só código:

- O menu se chama "Cenas" no player, mas a página e a aba dizem "ambientes".
- "Sentir", na página inicial, hoje só fala de óculos e modo conforto.
- Na aba Tour do editor, "Identificador" e o nome do ícone em inglês ("landmark") não dizem nada para quem não programa.
- Os pontos de informação sem texto nem imagem abrem um cartão vazio: `alojamentos-fem` (dois), `bloco-d` (banheiros), `biblioteca-acervo` e `vila-dos-servidores`.
- No celular, a lista de cenas do editor fica depois de todo o formulário. O editor é feito para o computador.

## Pronto para o piloto

- [ ] Um tour de 5 a 10 cenas criado e publicado só pelo editor, sem mexer em código
- [ ] Nenhum defeito aberto dos riscos 1 a 4
- [ ] Itens 1 a 5 da verificação manual feitos nesse tour
- [ ] Metas do teste com pessoas alcançadas

## Defeitos

Cada defeito vira uma issue com passos, resultado esperado e resultado obtido. A correção começa por um teste que falha. Perda de trabalho, publicação errada e falha de segurança param o resto; os demais entram na ordem do impacto para o visitante.
