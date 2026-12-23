# 0015. Tours de outras pessoas ficam na Cloudflare, não no repositório

- Status: Aceita
- Data: 2026-12-23

## Contexto

O Campus Ceres é publicado por pull request ([ADR 0009](0009-sem-login-falso-e-publicacao-por-pull-request.md)). Para tours de outras instituições isso não serve: o repositório é público e o histórico do Git guarda tudo, então um pedido de exclusão não seria cumprido de verdade. Quem edita também precisaria de acesso ao GitHub.

## Decisão

- Os tours feitos no painel ficam no D1 (dono, situação) e num bucket R2 privado (conteúdo). O Campus Ceres e outros exemplos do projeto continuam no repositório.
- O visitante vê esses tours por um segundo Worker, `imersalab`, em outro endereço, só com leitura e sem acesso ao cadastro. Se um tour conseguisse rodar código no navegador do visitante, não alcançaria a sessão de quem edita.
- A primeira publicação de cada tour espera a aprovação do administrador, e vale só para a versão que ele viu. Depois, o dono publica direto. O administrador pode tirar do ar e suspender.
- As fotos são públicas só quando fazem parte do tour no ar. O endereço de uma foto de rascunho responde "não encontrado".
- Ficam guardadas as últimas 10 versões. Excluir um tour apaga também versões, fotos e sons.
- Uma política de segurança de conteúdo (CSP) só deixa rodar código do próprio ImersaLab. Por isso o schema passou a ser compilado no build (`scripts/validador.mjs`), inclusive para o editor.

## Consequências

- Os tours do painel têm endereço diferente do site no GitHub Pages até existir um domínio próprio.
- Cada foto vista conta nos limites gratuitos do Workers (100 mil pedidos por dia).
- Uma mudança no player só chega a esses tours depois de `npm run painel:publicar`.
