# 0005. Cloudflare R2 no lugar do Cloudinary e do ThingLink

- Status: Aceita
- Data: 2026-12-08

## Contexto

As fotos estavam no Cloudinary (plano gratuito limita imagens a 10 MB, pouco para panoramas 8K) e no S3 do ThingLink, que passou a avisar que o conteúdo da conta gratuita era privado, com risco de sair do ar. Nenhuma transformação de imagem do Cloudinary era usada.

## Decisão

As fotos ficam no bucket `imersalab-midia` do Cloudflare R2. As versões necessárias (original, 4096 px e capa 640x400) são geradas uma única vez, no envio, pelo `scripts/migrar-r2.mjs` (com sharp) ou pelo editor no navegador. Os nomes são versionados (`360-<código>.jpg`) para nunca sobrescrever arquivos.

## Alternativas consideradas

- **Manter o Cloudinary:** limite de tamanho e dependência de transformações pagas no futuro.
- **Fotos dentro do repositório:** o GitHub Pages limita o tamanho do site e o Git não é bom para centenas de MB de binários.
- **Amazon S3:** cobra a transferência de saída, que é o principal custo de um tour com fotos grandes.

## Consequências

- Sem taxa de saída e dentro da cota gratuita no volume atual (cerca de 250 MB).
- Celulares recebem a versão de 4096 px, mais leve.
- O domínio `r2.dev` é limitado e recomendado só para desenvolvimento; antes da divulgação ampla é preciso um domínio próprio.
- Toda foto nova precisa passar pelo script ou pelo editor, senão faltam as versões leves.
