# Servidor do painel

O painel é um Cloudflare Worker (`servidor/`). O porquê está no [ADR 0014](adr/0014-painel-com-servidor-na-cloudflare.md). O site público não depende dele.

| Arquivo | O que faz |
|---|---|
| `painel.js` | Entrada: confere login, cadastro e permissão, e só então atende |
| `acesso.js` | Verifica a assinatura do login do Cloudflare Access |
| `pessoas.js` | Cadastro, papéis e registro de ações |
| `github.js` | Ponte restrita para os tours que moram no repositório |
| `midia.js` | Envio de fotos e sons, com o tipo conferido pelo conteúdo |
| `migracoes/` | Estrutura do banco, em ordem |

## Ativar pela primeira vez

Antes de tudo, ligue a verificação em duas etapas nas contas da Cloudflare e do GitHub: quem entra nelas controla o painel.

1. **Banco e primeira publicação**, na pasta do projeto:

   ```bash
   npx wrangler login
   npx wrangler d1 create imersalab
   npm run painel:publicar
   ```

   No fim aparece o endereço, no formato `https://imersalab-painel.<conta>.workers.dev`. Ele ainda responde "O login do painel ainda não foi configurado", e é o esperado.

2. **Login**, no painel da Cloudflare, em Zero Trust (plano Free):
   - em *Integrations › Identity providers*, confirme que *One-time PIN* está ativo;
   - em *Access controls › Applications*, crie uma aplicação *Self-hosted* para o endereço acima, sem caminho, com uma política *Allow* que inclua o seu e-mail;
   - copie o *Application Audience (AUD) Tag* da aplicação e o endereço da equipe (`https://<equipe>.cloudflareaccess.com`).

3. **Segredos.** Cada comando pede o valor, que não fica no histórico do terminal nem no repositório:

   ```bash
   npx wrangler secret put ACCESS_DOMINIO --config servidor/painel.wrangler.jsonc   # https://<equipe>.cloudflareaccess.com
   npx wrangler secret put ACCESS_AUD --config servidor/painel.wrangler.jsonc
   npx wrangler secret put ADMIN_EMAIL --config servidor/painel.wrangler.jsonc      # e-mail do administrador geral
   npx wrangler secret put GITHUB_TOKEN --config servidor/painel.wrangler.jsonc     # fine-grained, só este repositório: Contents e Pull requests
   ```

4. **Conferir:** abra o endereço, entre com o código recebido por e-mail e veja "Meus tours". Numa janela anônima, o endereço precisa pedir login.

5. **Limpar as chaves antigas:** no editor do site público, desconecte o GitHub e o R2, e apague esses dois tokens no GitHub e na Cloudflare.

## Publicar mudanças

`npm run painel:publicar` constrói, aplica as migrações novas e publica. Uma migração nunca apaga nem renomeia coluna na mesma versão em que o código deixa de usá-la.

## Testar

`npm run painel:build && npm run test:painel` sobe o Worker no computador, com banco e arquivos temporários, e com um Access e um GitHub de mentira. Nada toca as contas de verdade.
