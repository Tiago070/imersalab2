# 0009. Sem login falso; publicação de tours por pull request

- Status: Aceita
- Data: 2026-12-08

## Contexto

O editor de tours precisa de algum controle sobre quem altera o site. Num site estático não há servidor para checar senha: qualquer senha escrita no JavaScript pode ser lida por quem abrir o código da página. Um "login" assim daria falsa sensação de segurança.

## Decisão

- Não há tela de login no site estático.
- O editor funciona para qualquer pessoa como ferramenta local: o rascunho fica só no navegador (IndexedDB) e pode ser exportado, sem alterar o site.
- Para publicar, a pessoa autorizada conecta um token *fine-grained* do GitHub, restrito a este repositório e guardado só no `localStorage` do navegador dela. O editor cria uma branch e abre um pull request; o site só muda depois que o PR passa no check `build` e é integrado.
- Fotos novas vão direto ao R2 com um token restrito ao bucket, também guardado só no navegador.
- O editor não tem link nas páginas públicas e não é indexado. Isso reduz curiosidade, mas não é proteção: a proteção é o token.

## Alternativas consideradas

- **Senha no JavaScript:** insegura por definição.
- **Login real (Supabase Auth ou similar):** correto, mas exige backend; fica para a fase com várias instituições.

## Consequências

- Toda publicação é revisável, reversível e registrada no histórico do Git.
- Quem publica precisa de acesso ao repositório e de criar os tokens.
- Tokens no `localStorage` ficam expostos a um eventual ataque de script no próprio site, por isso têm escopo mínimo e devem ser revogados se o computador for compartilhado.
