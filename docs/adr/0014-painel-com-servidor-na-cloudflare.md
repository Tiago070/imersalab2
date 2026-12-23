# 0014. Painel com servidor na Cloudflare e login pelo Access

- Status: Aceita
- Data: 2026-12-23
- Substitui em parte o [0009](0009-sem-login-falso-e-publicacao-por-pull-request.md): o editor aberto continua sem login; o painel tem login de verdade.

## Contexto

Outras pessoas vão criar tours no ImersaLab, cada uma só os seus, com contas criadas pelo administrador. Isso exige conferir permissões num servidor. Além disso, o token do GitHub e a chave do R2 ficavam no navegador de quem edita, expostos a qualquer falha de script no site.

## Decisão

- O site público e o player continuam estáticos no GitHub Pages.
- O painel (editor, administração e API) é um Cloudflare Worker em `servidor/`, com D1 para o cadastro e R2 para os arquivos. É JavaScript, como o resto do projeto.
- O login é do Cloudflare Access, com código enviado por e-mail. O ImersaLab não guarda senha.
- O Worker confere a assinatura do login em **todo** pedido, inclusive de arquivo estático, e depois se a pessoa está cadastrada e ativa. Se o Access for desligado por engano, o painel fecha em vez de abrir.
- Cada rota declara quem pode usá-la; uma rota sem essa declaração impede o servidor de subir.
- As chaves ficam nos segredos do Worker. A ponte do GitHub só aceita as poucas chamadas que o editor usa, em ramos `editor/`.
- O painel usa o mesmo código do editor, construído com `VITE_PAINEL=1`.

## Alternativas consideradas

- **PHP com MySQL:** exigiria manter um servidor, e senha, recuperação de conta e bloqueio de tentativas ficariam por nossa conta.
- **Supabase:** o plano gratuito pausa o projeto com pouca atividade.
- **Login próprio no Worker:** mais código de segurança para escrever e manter.

## Consequências

- Sem mensalidade até 50 pessoas (Access) e dentro dos limites gratuitos do Workers, D1 e R2.
- Dependência maior da Cloudflare: sair dela exige refazer o login e trocar D1 e R2.
- Quem controla a conta da Cloudflare controla o painel. Essa conta e a do GitHub precisam de verificação em duas etapas.
