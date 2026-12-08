# 0007. Audiodescrição com voz Kokoro pré-gerada

- Status: Aceita
- Data: 2026-12-08

## Contexto

A voz do sistema (Web Speech API) varia muito: é natural no Edge e no iPhone, mas robótica ou ausente em muitos aparelhos Android e computadores. A audiodescrição é central para o público com deficiência visual, então a qualidade da voz não pode depender do aparelho. Serviços de voz clonada (como ElevenLabs) são pagos.

## Decisão

Gravar um MP3 por cena com a voz "Alex" (`pm_alex`) do modelo aberto Kokoro (licença Apache 2.0), gerado offline por `scripts/voz/`. O player toca o arquivo quando ele existe e usa a voz do sistema só como reserva. Um `manifesto.json` guarda um hash do texto de cada cena; um teste falha se o texto mudar sem o áudio ser regravado.

## Alternativas consideradas

- **Só a voz do sistema:** gratuita, mas com qualidade imprevisível.
- **ElevenLabs com a voz do autor:** mais humana, mas paga; fica como possibilidade depois da revisão dos textos.
- **Gerar a voz no navegador:** o modelo é grande demais para baixar a cada visita.

## Consequências

- Mesma voz em qualquer aparelho, sem custo.
- Cerca de 88 arquivos MP3 pequenos no repositório.
- Cada mudança de texto exige regravar (o teste garante que isso não seja esquecido).
