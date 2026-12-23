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
| interior | ar da sala e fundo musical suave (acordes lentos e notas soltas) | salas, corredores, biblioteca, auditórios, alojamentos |
| laboratorio | interior com zumbido de equipamentos e fundo musical "de ciência" | laboratórios de ciências e do CIPPI |
| computadores | ventoinhas e um arpejo eletrônico suave | laboratórios de informática, robótica, Fábrica de Software |
| quadra | apito, bola quicando, tênis rangendo e um ritmo leve | quadra e ginásio |
| academia | anilhas e barras de ferro batendo e um ritmo mais agitado | academia de musculação |
| esporte | campo aberto com apito ao longe | campo de futebol e atletismo |
| refeitorio | pratos e talheres | refeitório |

## Limitações

- **Animais:** galinhas, porcos, bois, ovelhas e cavalos não foram sintetizados, porque
  soariam falsos. Avicultura, Suinocultura, Bovinocultura, Ovinocultura e Equoterapia
  usam só a paisagem de campo.
- **Vozes e máquinas:** conversa de pessoas e motores (Agroindústria, Fábrica de Ração,
  Mecanização Agrícola) não foram sintetizados. Refeitório, quadra e academia têm só
  sons de objetos (talheres, bola, apito, pesos).
- **Fundo musical:** é gerado na hora, com acordes e notas aleatórias, e fica abaixo
  do volume da voz. Enquanto a audiodescrição fala, todo o som cai para cerca de 20%.
- **Pássaros genéricos:** os cantos são assobios sintéticos, não espécies do cerrado.
- **Óculos de realidade virtual:** o som continua tocando no modo VR, mas o botão para
  ligar fica só na tela normal.

## Como trocar por gravações reais

1. Gravar de 30 s a 2 min em cada lugar, sem vozes identificáveis, de preferência em
   estéreo. Um celular apoiado e parado já serve.
2. Cortar e exportar em MP3 ou M4A (cerca de 128 kbps) com um laço sem emenda audível.
3. No editor, abrir a cena, "Som ambiente", escolher "Gravação" e o arquivo. O envio ao R2
   acontece junto com o das fotos, ao publicar.
4. Marcar "Gravado no próprio local". O aviso de "som ilustrativo" some sozinho.
