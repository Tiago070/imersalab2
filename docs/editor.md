# Editor de tours (uso interno)

O ImersaLab tem um editor de tours feito em Svelte 5 (`src/editor/`). Ele ainda não é divulgado publicamente: o endereço é passado diretamente às pessoas que vão editar. As razões estão no [ADR 0009](adr/0009-sem-login-falso-e-publicacao-por-pull-request.md).

## O que ele faz

- **Abrir:** o tour publicado, um `tour.json` do computador ou um tour em branco. O rascunho, com as fotos novas, é salvo sozinho no navegador (IndexedDB).
- **Cenas:** "Cenas a partir de fotos" cria uma cena por foto 360° (JPEG 2:1). Título, categoria, ícone, resumo, vista inicial, texto alternativo, audiodescrição (com origem e revisão humana) e som ambiente.
- **Pontos:** "+ Ponto de navegação" ou "+ Ponto de informação" e um clique na foto cria o ponto; arrastar move; clicar seleciona. Ctrl+Z desfaz.
- **Validação ao vivo** com o mesmo schema e as mesmas regras do `npm run validate`, com link para o campo com problema e o índice de acessibilidade.
- **Pré-visualizar** abre o rascunho no player de verdade (`player/?rascunho=1`), sem contar visita nas métricas.
- **Exportar:** só o `tour.json`, ou um `.zip` com `public/tours/<id>/tour.json` e as fotos novas em `midia/<id>/cenas/<cena>/`. Fotos novas ficam marcadas como `local:...` até o envio ao R2:

```bash
# extraia o .zip na pasta do projeto, depois:
node scripts/migrar-r2.mjs <id>            # gera versão leve e capa das fotos novas
node scripts/migrar-r2.mjs <id> --enviar   # envia ao R2 e troca "local:" pelas URLs públicas
npm run validate                           # falha enquanto houver "local:" no tour
```

Ainda não edita roteiros, linha do tempo, vídeo 360° nem gera rascunho de audiodescrição por IA. Esses campos são preservados ao importar e exportar.

## Publicar pelo GitHub

Quem tem acesso ao repositório clica em "Conectar ao GitHub" e cola um token *fine-grained* restrito a este repositório (Contents e Pull requests em Read and write). O token fica só no `localStorage` daquele navegador. Com ele:

- "Abrir … publicado" lê o `tour.json` direto da `main`;
- "Publicar" cria a branch `editor/<tour>-<data>` (ou reaproveita a do PR do editor que estiver aberto), grava o `tour.json` e abre o PR, com um resumo das mudanças na descrição. O site muda quando o PR é integrado, depois que o check `build` passa;
- se a `main` mudou depois que o rascunho foi aberto, o editor avisa antes de publicar.

## Fotos novas direto ao R2

No menu GitHub, "Fotos: conectar ao R2" pede o Account ID e a chave de um token R2 com *Object Read & Write* só no bucket `imersalab-midia` (criado em *R2 › Manage API tokens*). O editor testa a chave (grava e apaga um arquivo em `_editor/`) e a guarda só no navegador. Ao publicar, as fotos `local:` são enviadas antes do PR, com as mesmas versões do `migrar-r2.mjs` geradas no navegador: original, 4096 px e capa 640x400, sempre com nome novo (`360-<código>.jpg`). O bucket precisa deste CORS (*R2 › imersalab-midia › Settings › CORS policy*):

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
