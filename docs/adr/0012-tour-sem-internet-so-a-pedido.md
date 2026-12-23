# 0012. Tour sem internet baixado só a pedido do visitante

- Status: Aceita
- Data: 2026-12-23

## Contexto

Visitas guiadas, feiras e óculos de realidade virtual costumam ficar em lugares com sinal fraco. Um tour, porém, tem centenas de megabytes em fotos, e um service worker mal feito pode prender o visitante numa versão antiga do site.

## Decisão

- O player oferece "Baixar este tour" na ajuda, com o tamanho aproximado. Só nesse momento o service worker (`public/sw.js`) é registrado; quem não baixa nada continua acessando o site como antes.
- Quem enche e esvazia os caches é a página (`src/shared/offline.js`). O service worker só entrega o que está neles.
- Páginas e `tour.json` vêm da rede sempre que ela responde em até 6 segundos; o cache é a reserva. Fotos, sons e arquivos com código no nome vêm do cache.
- O build grava `offline.json`, a lista de arquivos do player, inclusive os do modo VR (`scripts/vite-offline.mjs`).
- Cada aparelho baixa só a versão da foto que usa (a leve, no celular). Apagar o último tour remove também o player e o service worker.

## Alternativas consideradas

- **Guardar automaticamente cada cena visitada:** gastaria dados e espaço sem a pessoa pedir, e a visita sem internet teria buracos.
- **Workbox ou vite-plugin-pwa:** resolvem o cache do site, não o de um tour com mídia em outra origem, que é a maior parte do trabalho.

## Consequências

- Vídeos não são baixados; o cartão avisa que precisam de internet.
- A página de apresentação do tour também não: sem internet, ela leva direto ao player.
- O navegador pode apagar os arquivos por falta de espaço. O Safari faz isso depois de alguns dias sem uso do site, a menos que ele esteja na tela inicial.
- Uma foto trocada no mesmo endereço, sem mudar o `tour.json`, só chega a quem já baixou quando o tour for atualizado. O editor evita isso, porque cada arquivo novo ganha um endereço novo.
