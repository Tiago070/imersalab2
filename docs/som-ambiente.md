# Som ambiente do tour Campus Ceres

O botão **Som** (tecla S) do player liga um som de fundo em cada cena. Ele começa
desligado, para não surpreender quem usa leitor de tela, e baixa sozinho enquanto a voz
da audiodescrição fala. A escolha fica salva no navegador.

## Situação atual: som ilustrativo

Ainda não existem gravações feitas no campus. Por isso, cada cena usa uma paisagem sonora
**gerada no próprio navegador** (Web Audio API), sem baixar arquivos e sem questões de
licença. No tour.json isso aparece como `"src": "sintetico:<paisagem>"` e
`"recordedOnSite": false`, e o player mostra o aviso "Som ilustrativo".

| Paisagem | O que tem | Cenas |
|---|---|---|
| alto | vento forte com rajadas | vistas aéreas (campus, piscina, fruticultura) |
| mata | pássaros, cigarras e vento leve | Trilha Ecológica, Trilha Curumim, Viveiro |
| riacho | mata com água corrente | Trilha Ecológica, ponto 1 |
| abelhas | zumbido de abelhas e pássaros | Apicultura |
| campo | vento, pássaros e insetos | setores de produção, Equoterapia, campo de futebol |
| patio | vento leve e pássaros | pátios, entrada, blocos vistos de fora, quadra |
| interior | ar da sala e ar-condicionado | salas, corredores, biblioteca, auditórios, alojamentos, refeitório, ginásio, academia |
| laboratorio | interior com zumbido de geladeiras e equipamentos | laboratórios de ciências e do CIPPI |
| computadores | interior com ventoinhas | laboratórios de informática, robótica, Fábrica de Software |

## Limitações

- **Animais:** galinhas, porcos, bois, ovelhas e cavalos não foram sintetizados, porque
  soariam falsos. Avicultura, Suinocultura, Bovinocultura, Ovinocultura e Equoterapia
  usam só a paisagem de campo.
- **Lugares com gente ou máquinas:** refeitório, ginásio, academia, Agroindústria,
  Fábrica de Ração e Mecanização Agrícola têm sons característicos (conversa, bola,
  motores) que só uma gravação traz. Hoje usam uma paisagem neutra.
- **Pássaros genéricos:** os cantos são assobios sintéticos, não espécies do cerrado.
- **Óculos de realidade virtual:** o som continua tocando no modo VR, mas o botão para
  ligar fica só na tela normal.

## Como trocar por gravações reais

1. Gravar de 30 s a 2 min em cada lugar, sem vozes identificáveis, de preferência em
   estéreo. Um celular apoiado e parado já serve.
2. Cortar e exportar em MP3 ou M4A (cerca de 128 kbps) com um laço sem emenda audível.
3. Enviar ao R2 (por exemplo em `campus-ceres/sons/<id-da-cena>.mp3`).
4. No tour.json, trocar `src` pelo endereço do arquivo e marcar `"recordedOnSite": true`.
   O aviso de "som ilustrativo" some sozinho.
