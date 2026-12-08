# 0003. Photo Sphere Viewer no 2D, A-Frame só no VR

- Status: Aceita
- Data: 2026-12-08

## Contexto

A versão anterior usava A-Frame para tudo. O A-Frame é pesado para quem só quer ver o panorama no celular, e tudo o que ele desenha fica dentro de um canvas WebGL, invisível para leitores de tela. Por outro lado, ele é a forma mais madura de oferecer WebXR em óculos como o Meta Quest.

## Decisão

O modo normal usa o Photo Sphere Viewer 5, feito para panoramas, com marcadores em HTML e plugin de giroscópio. A interface em volta do panorama (menu, painel da cena, lista de pontos navegável por teclado e leitor de tela) é HTML comum. O A-Frame só é baixado quando o navegador informa suporte a `immersive-vr`. Os dois modos usam a mesma convenção de ângulos do `tour.json`.

## Alternativas consideradas

- **Só A-Frame:** mais peso e pior acessibilidade no modo mais usado.
- **Pannellum ou Marzipano:** projetos com manutenção mais lenta e sem integração com WebXR.
- **Three.js direto:** mais controle, mas reimplementaria o que o Photo Sphere Viewer já resolve.

## Consequências

- Celulares e computadores carregam bem menos código.
- Existem duas implementações de interface (2D e VR) que precisam ser mantidas em sintonia.
- O modo VR precisa de teste em óculos reais; `?vr=simular` ajuda no desenvolvimento, mas não substitui esse teste.
