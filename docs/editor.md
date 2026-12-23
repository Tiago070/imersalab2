# Editor de tours (uso interno)

O ImersaLab tem um editor de tours feito em Svelte 5 (`src/editor/`). Ele ainda não é divulgado publicamente: o endereço é passado diretamente às pessoas que vão editar. As razões estão no [ADR 0009](adr/0009-sem-login-falso-e-publicacao-por-pull-request.md).

## O que ele faz

- **Meus tours:** a tela inicial lista os tours publicados e os rascunhos deste navegador. Cada tour tem o próprio rascunho, salvo sozinho com as fotos novas (IndexedDB). Abrir um tour publicado só cria rascunho depois da primeira mudança.
- **Novo tour:** três passos (nome, fotos, marca); só o nome e a instituição são obrigatórios. O endereço da página fica fixo depois de publicar.
- **Tutorial:** na primeira vez em cada tela, a página escurece e destaca uma parte por vez (uma parada em "Meus tours", cinco no editor). "Pular" dispensa tudo; "Mais › Ver o tutorial" mostra de novo.
- **Próximos passos:** o que falta para o tour ficar pronto. Clicar num item abre a tarefa: escolher fotos, criar o ponto até a cena sem caminho (já com o destino), rascunhar descrições, revisar, publicar.
- **Rascunho com IA:** o Gemini (versão gratuita) escreve resumo, texto alternativo e audiodescrição das cenas em branco. Veja "Rascunho com IA", abaixo.
- **Fila de revisão:** "Revisar textos" mostra a foto 360° ao lado dos textos, uma cena por vez, com filtro por área. "Aprovar e ir para a próxima" (ou Ctrl+Enter) marca a audiodescrição como revisada por uma pessoa; mudar o texto depois desfaz a marca.
- **Modo escuro:** segue o sistema até a pessoa trocar pelo botão no alto da tela; o mesmo botão existe nas páginas do site (`src/shared/tema.js`). Em CSS novo, use as variáveis de `src/styles/base.css` (`--superficie`, `--tinta`, `--azul-texto`…), nunca cor fixa; `npm run test:tema` confere o contraste.
- **Botões:** toda ação é botão; link sublinhado só para endereço que abre outra página. Em tela nova, escolha pela função: `btn btn--primario` (a ação principal da tela, uma só), `btn` (ação comum), `btn btn--suave` (apoio: ajuda, atalho, campo opcional) e `btn btn--perigo` (remover ou excluir). Dentro dos painéis, some `btn--pequeno`. Item de lista clicável (cena, parada, problema) é linha inteira, não botão arredondado.
- **Importar:** um `tour.json` ou o pacote `.zip` do próprio editor, com as fotos. É o jeito de levar um rascunho para outro computador.
- **Cenas:** "Cenas a partir de fotos" cria uma cena por foto 360° (JPEG 2:1). Título, categoria, ícone, resumo, vista inicial, texto alternativo, audiodescrição (com origem e revisão humana) e som ambiente.
- **Sons:** o som ambiente pode ser gerado pelo navegador ou uma gravação (MP3, M4A, AAC, OGG ou WAV, até 20 MB). A audiodescrição aceita uma gravação no lugar da voz do aparelho, e o ponto do tipo "Som" abre um cartão com áudio. Mudar o título ou a audiodescrição de uma cena do Campus Ceres retira a voz gerada dela, que leria o texto antigo; para regravar, veja `scripts/voz/`.
- **Pontos:** "+ Ponto de navegação" ou "+ Ponto de informação" e um clique na foto cria o ponto; arrastar move; clicar seleciona. Ctrl+Z desfaz.
- **Roteiros:** criar, ordenar as paradas, testar no player e excluir.
- **Página:** frase de abertura, logo, duas cores, imagem de abertura (inclusive a partir do que está na tela), texto "Sobre" e site. "Ver a página" mostra o rascunho como ele vai ao ar. A página é gerada no build ([ADR 0011](adr/0011-pagina-do-tour-gerada-no-build.md)); a do Campus Ceres é feita à mão e não usa estes campos.
- **Validação ao vivo** com o mesmo schema e as mesmas regras do `npm run validate`, com link para o campo com problema e o índice de acessibilidade.
- **Pré-visualizar** abre o rascunho no player de verdade (`player/?rascunho=<chave>`), sem contar visita nas métricas.
- **Exportar** (menu Mais): só o `tour.json`, ou um `.zip` com `public/tours/<id>/tour.json` e as fotos novas em `midia/<id>/cenas/<cena>/`. Fotos novas ficam marcadas como `local:...` até o envio ao R2:

```bash
# extraia o .zip na pasta do projeto, depois:
node scripts/migrar-r2.mjs <id>            # gera versão leve e capa das fotos novas
node scripts/migrar-r2.mjs <id> --enviar   # envia ao R2 e troca "local:" pelas URLs públicas
npm run validate                           # falha enquanto houver "local:" no tour
```

Ainda não edita perguntas de roteiro, linha do tempo nem vídeo 360°. Esses campos são preservados ao importar e exportar.

## Rascunho com IA

Cada pessoa usa a própria chave do Gemini, criada em [aistudio.google.com/apikey](https://aistudio.google.com/apikey) num projeto sem faturamento. A chave fica no `localStorage` daquele navegador e nunca vai para o tour nem para o repositório. As razões e os riscos estão no [ADR 0013](adr/0013-rascunho-com-gemini-gratuito.md).

- **O que é enviado:** quatro vistas de 768 px de cada foto (frente, direita, atrás e esquerda), o nome do local, a categoria, o título do tour, a instituição e o que a pessoa escrever em "O que a foto não mostra". O arquivo original, com data e localização, não sai do computador.
- **Antes de enviar**, a pessoa vê o aviso de que o Google pode usar o conteúdo e que pessoas podem revisá-lo, e confirma que o local autorizou.
- **O que volta** só preenche campos em branco e entra como "Rascunho de IA, falta revisar". Alertas (pessoas, telas, placas) e dúvidas da IA aparecem na fila de revisão.
- **Cota:** um pedido a cada 4 segundos. Quando a cota do dia de um modelo acaba, o editor passa ao seguinte da lista em `src/shared/gemini.js`; quando todas acabam, para e guarda o que já foi escrito. O Google não publica os limites da versão gratuita: os da sua conta aparecem no AI Studio.

## Publicar pelo GitHub

Quem tem acesso ao repositório clica em "Conectar ao GitHub" e cola um token *fine-grained* restrito a este repositório (Contents e Pull requests em Read and write). O token fica só no `localStorage` daquele navegador. Com ele:

- abrir um tour publicado lê o `tour.json` direto da `main`, e "Meus tours" mostra os PRs do editor ainda abertos;
- "Publicar" cria a branch `editor/<tour>-<data>` (ou reaproveita a do PR do editor que estiver aberto), grava o `tour.json` e abre o PR, com um resumo das mudanças na descrição. O site muda quando o PR é integrado, depois que o check `build` passa;
- se a `main` mudou depois que o rascunho foi aberto, o editor junta as duas versões e só pergunta quando os dois lados mudaram o mesmo campo.

## Fotos novas direto ao R2

No menu Mais, "Fotos e sons: conectar ao R2" pede o Account ID e a chave de um token R2 com *Object Read & Write* só no bucket `imersalab-midia` (criado em *R2 › Manage API tokens*). O editor testa a chave (grava e apaga um arquivo em `_editor/`) e a guarda só no navegador. Ao publicar, os arquivos `local:` são enviados antes do PR; as fotos, com as mesmas versões do `migrar-r2.mjs`, geradas no navegador: original, 4096 px e capa 640x400, sempre com nome novo (`360-<código>.jpg`). O bucket precisa deste CORS (*R2 › imersalab-midia › Settings › CORS policy*):

```json
[
  {
    "AllowedOrigins": ["https://tiago070.github.io", "http://localhost:5173", "http://localhost:4173"],
    "AllowedMethods": ["GET", "HEAD", "PUT", "DELETE"],
    "AllowedHeaders": ["authorization", "content-type", "cache-control", "x-amz-date", "x-amz-content-sha256"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Em computador compartilhado, desconecte os tokens ao terminar e revogue-os no GitHub e na Cloudflare se houver dúvida.
