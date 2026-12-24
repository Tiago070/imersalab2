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
| `conta.js` | Os próprios dados: aceite do termo, cópia e exclusão da conta |
| `limites.js` | Espaço, tours e IA por pessoa, e os prazos de guarda |
| `ia.js` | Rascunho de textos com o Gemini, com a chave no servidor |
| `github.js` | Ponte restrita para os tours que moram no repositório |
| `repositorio.js` | Lista os tours do repositório e abre o PR que tira um deles do ar |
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

   Na primeira publicação, o Wrangler pede um nome para a conta em `workers.dev`. Esse nome aparece nos dois endereços e vale para todos os Workers da conta.

   O bucket `imersalab-tours` precisa continuar privado: não ative endereço público nele. No fim aparecem os endereços, no formato `https://imersalab.<conta>.workers.dev` e `https://imersalab-painel.<conta>.workers.dev`. O do painel ainda responde "O login do painel ainda não foi configurado", e é o esperado.

2. **Login**, no painel da Cloudflare, em Zero Trust (plano Free):
   - em *Integrations › Identity providers*, adicione *One-time PIN* se ele não estiver na lista (contas novas começam sem ele);
   - em *Access controls › Policies › Rule groups*, crie o grupo "ImersaLab: pessoas do painel" com o seu e-mail;
   - em *Access controls › Policies*, crie uma política reutilizável *Allow* que inclua esse grupo;
   - em *Access controls › Applications*, crie uma aplicação *Self-hosted* para o endereço do painel, sem caminho, com essa política. Em *Autenticação*, deixe só o *One-time PIN*;
   - copie o *Application Audience (AUD) Tag*, que fica nas configurações adicionais da aplicação, e o endereço da equipe (`https://<equipe>.cloudflareaccess.com`).

3. **Segredos.** Cada comando pede o valor, que não fica no histórico do terminal nem no repositório:

   ```bash
   npx wrangler secret put ACCESS_DOMINIO --config servidor/painel.wrangler.jsonc   # https://<equipe>.cloudflareaccess.com
   npx wrangler secret put ACCESS_AUD --config servidor/painel.wrangler.jsonc
   npx wrangler secret put ADMIN_EMAIL --config servidor/painel.wrangler.jsonc      # e-mail do administrador geral
   npx wrangler secret put GITHUB_TOKEN --config servidor/painel.wrangler.jsonc     # fine-grained, só este repositório: Contents e Pull requests
   npx wrangler secret put GEMINI_KEY --config servidor/painel.wrangler.jsonc       # opcional: liga a IA
   ```

   A chave do Gemini precisa ser de um projeto **sem faturamento** no AI Studio. Ela passa a valer para todas as pessoas, que dividem a cota gratuita do dia.

4. **Cadastro automático no Access** (sem isto, cada pessoa nova precisa ser incluída à mão no grupo). Crie um token da Cloudflare só com a permissão *Access: Organizations, Identity Providers, and Groups › Edit* e grave, com o mesmo comando do passo 3:

   - `CF_CONTA`: o Account ID;
   - `CF_GRUPO`: o ID do grupo criado no passo 2;
   - `CF_TOKEN`: o token.

5. **Conferir:** abra o endereço, entre com o código recebido por e-mail, aceite os termos e veja "Meus tours". Numa janela anônima, o endereço precisa pedir login.

6. **Limpar as chaves antigas:** no editor do site público, desconecte o GitHub e o R2, e apague esses dois tokens no GitHub e na Cloudflare.

## Limites

Mudam em `vars`, no `painel.wrangler.jsonc`:

| Variável | Padrão | O que limita |
|---|---|---|
| `LIMITE_PESSOA_GB` | 1 | Fotos e sons dos tours de cada pessoa |
| `LIMITE_TOTAL_GB` | 8 | Fotos e sons de todos. O R2 cobra acima de 10 GB, somando o Campus Ceres |
| `LIMITE_TOURS` | 20 | Tours por pessoa |
| `LIMITE_IA_DIA` | 60 | Cenas por pessoa e por dia com a IA |

Eles não substituem o aviso de cobrança: em *Notifications*, na Cloudflare, crie um alerta de *Faturamento baseado em uso* para *R2 Storage*. O limite é em bytes (8 GB = 8000000000).

## Termos e privacidade

Os textos estão em `termos/index.html` e `privacidade/index.html`. Ao mudar o sentido de algum, mude também a data nas duas páginas e em `src/shared/termo.js`: cada pessoa aceita de novo no próximo acesso.

Todo dia, uma limpeza automática apaga o registro de ações com mais de 12 meses, a contagem da IA com mais de 30 dias e os arquivos que nenhuma versão usa.

## Se algo der errado

1. **Conta suspeita:** bloqueie a pessoa em Administração › Pessoas. Vale no pedido seguinte.
2. **Conteúdo indevido:** Administração › Tours › Tirar do ar. Um tour feito no painel sai em até um minuto. Um publicado pelo GitHub sai quando você integra o PR que o painel abre e a publicação termina. O Campus Ceres não sai por ali, porque a página inicial depende dele.
3. **Problema maior:** no Zero Trust, troque a política da aplicação para só o seu e-mail, ou apague o segredo `ACCESS_AUD`; sem ele, o painel não abre para ninguém.
4. **Chave vazada:** revogue na origem (GitHub, Cloudflare ou AI Studio) e grave outra com `wrangler secret put`.
5. **Vazamento de dados pessoais com risco relevante:** guarde o registro de ações e comunique a ANPD e as pessoas afetadas no prazo da Resolução CD/ANPD nº 15/2024 (3 dias úteis; confira se o prazo em dobro para agentes de pequeno porte se aplica).

## Publicar mudanças

Cada merge na `main` publica no GitHub Pages e nos dois Workers, depois que os testes passam. O andamento e os erros aparecem na aba *Actions* do GitHub, no trabalho `cloudflare`. Se ele falhar, a versão anterior continua no ar.

Para ligar, uma vez só:

1. Na Cloudflare, crie um token de API com *Workers Scripts › Edit* e *D1 › Edit*, só na sua conta.
2. No GitHub, em *Settings › Environments*, crie o ambiente `cloudflare`, aceite publicações só da `main` e grave nele o segredo `CLOUDFLARE_API_TOKEN`.
3. Em *Settings › Secrets and variables › Actions › Variables*, crie a variável do repositório `CLOUDFLARE_ACCOUNT_ID` com o Account ID. Sem ela, o trabalho `cloudflare` não roda. Apagar a variável desliga a publicação automática.

À mão, no computador, `npm run painel:publicar` faz o mesmo: constrói, aplica as migrações novas e publica. Uma migração nunca apaga nem renomeia coluna na mesma versão em que o código deixa de usá-la.

## Testar

`npm run painel:build && npm run test:painel` sobe o Worker no computador, com banco e arquivos temporários, e com um Access e um GitHub de mentira. Nada toca as contas de verdade.
