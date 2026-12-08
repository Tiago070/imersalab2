# 0001. Static-first, sem backend PHP

- Status: Aceita
- Data: 2026-12-08

## Contexto

A versão anterior (imersalab2 com PHP) tinha painel administrativo em PHP 8.2, MySQL e nginx em Docker. A análise do código encontrou problemas sérios: o nginx servia a raiz do repositório (expondo `.env`, configurações e o `seed.sql`), o `.env` estava versionado, a sessão não era regenerada no login e o site quebrava no GitHub Pages, que não executa PHP. Manter um servidor exige hospedagem paga, atualizações de segurança e alguém responsável por ele, o que um projeto acadêmico de uma pessoa não sustenta.

## Decisão

O site é gerado como arquivos estáticos (Vite) e publicado no GitHub Pages. Os dados de cada tour ficam num arquivo `tour.json` versionado no repositório; a mídia fica num bucket de objetos (ADR 0005). Não há servidor de aplicação nem banco de dados nesta fase.

## Alternativas consideradas

- **Corrigir o PHP:** resolveria as falhas, mas manteria o custo e o risco de operar um servidor.
- **Backend serverless desde já (Supabase, Workers):** útil quando houver várias instituições com contas próprias, mas é complexidade sem uso real hoje.

## Consequências

- Hospedagem gratuita, sem servidor para invadir ou atualizar, e o histórico do Git funciona como registro de toda mudança de conteúdo.
- Não há contas, comentários ou formulários com banco próprio. O contato usa um serviço externo de formulário.
- Quando o modelo multi-instituição (SaaS) chegar, será preciso um backend. O formato aberto (ADR 0002) permite adicioná-lo sem reescrever o player.
