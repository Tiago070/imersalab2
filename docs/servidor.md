# Servidor do painel

São dois Cloudflare Workers, na pasta `servidor/`:

- **imersalab-painel**: editor, administração e API, atrás de login;
- **imersalab**: o site com os tours feitos no painel, público e só leitura.

Os porquês estão nos ADRs [0014](adr/0014-painel-com-servidor-na-cloudflare.md) e [0015](adr/0015-tours-de-terceiros-fora-do-repositorio.md). O site no GitHub Pages não depende deles.

| Arquivo | O que faz |
|---|---|
| `painel.js` | Entrada do painel: confere login, cadastro e permissão, e só então atende |
| `publico.js` | Entrada do site público |
| `tours.js` | Rascunho, publicação, aprovação e versões dos tours |
| `visita.js` | Página, player e mídia de um tour, para o visitante e para a prévia |
| `acesso.js` | Verifica a assinatura do login do Cloudflare Access |
| `pessoas.js` | Cadastro, papéis, registro de ações e a lista de quem pode entrar no Access |
| `github.js` | Ponte restrita para os tours que moram no repositório |
| `midia.js` | Envio de fotos e sons, com o tipo conferido pelo conteúdo |
| `migracoes/` | Estrutura do banco, em ordem |

## Ativar pela primeira vez

Antes de tudo, ligue a verificação em duas etapas nas contas da Cloudflare e do GitHub: quem entra nelas controla o painel.

1. **Banco e primeira publicação**, na pasta do projeto:

   ```bash
   npx wrangler login
   npx wrangler d1 create imersalab
   npx wrangler r2 bucket create imersalab-tours
   npm run painel:publicar
   ```

   O bucket `imersalab-tours` precisa continuar privado: não ative endereço público nele. No fim aparecem os endereços, no formato `https://imersalab.<conta>.workers.dev` e `https://imersalab-painel.<conta>.workers.dev`. O do painel ainda responde "O login do painel ainda não foi configurado", e é o esperado.

2. **Login**, no painel da Cloudflare, em Zero Trust (plano Free):
   - em *Integrations › Identity providers*, confirme que *One-time PIN* está ativo;
   - em *Access controls › Policies › Rule groups*, crie o grupo "ImersaLab: pessoas do painel" com o seu e-mail;
   - em *Access controls › Applications*, crie uma aplicação *Self-hosted* para o endereço do painel, sem caminho, com uma política *Allow* que inclua esse grupo;
   - copie o *Application Audience (AUD) Tag* da aplicação e o endereço da equipe (`https://<equipe>.cloudflareaccess.com`).

3. **Segredos.** Cada comando pede o valor, que não fica no histórico do terminal nem no repositório:

   ```bash
   npx wrangler secret put ACCESS_DOMINIO --config servidor/painel.wrangler.jsonc   # https://<equipe>.cloudflareaccess.com
   npx wrangler secret put ACCESS_AUD --config servidor/painel.wrangler.jsonc
   npx wrangler secret put ADMIN_EMAIL --config servidor/painel.wrangler.jsonc      # e-mail do administrador geral
   npx wrangler secret put GITHUB_TOKEN --config servidor/painel.wrangler.jsonc     # fine-grained, só este repositório: Contents e Pull requests
   ```

4. **Cadastro automático no Access** (sem isto, cada pessoa nova precisa ser incluída à mão no grupo). Crie um token da Cloudflare só com a permissão *Access: Organizations, Identity Providers, and Groups › Edit* e grave, com o mesmo comando do passo 3:

   - `CF_CONTA`: o Account ID;
   - `CF_GRUPO`: o ID do grupo criado no passo 2;
   - `CF_TOKEN`: o token.

5. **Conferir:** abra o endereço, entre com o código recebido por e-mail e veja "Meus tours". Numa janela anônima, o endereço precisa pedir login.

6. **Limpar as chaves antigas:** no editor do site público, desconecte o GitHub e o R2, e apague esses dois tokens no GitHub e na Cloudflare.

## Publicar mudanças

`npm run painel:publicar` constrói, aplica as migrações novas e publica. Uma migração nunca apaga nem renomeia coluna na mesma versão em que o código deixa de usá-la.

## Testar

`npm run painel:build && npm run test:painel` sobe o Worker no computador, com banco e arquivos temporários, e com um Access e um GitHub de mentira. Nada toca as contas de verdade.
