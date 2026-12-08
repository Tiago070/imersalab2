# 0008. Som ambiente sintético enquanto não há gravações

- Status: Aceita (provisória)
- Data: 2026-12-08

## Contexto

O som ambiente ajuda a reconhecer o tipo de lugar, especialmente para quem não enxerga. O ideal é gravar no próprio campus, mas essas gravações ainda não existem. Sons de bancos de áudio exigiriam checar licença de cada arquivo.

## Decisão

Até as gravações existirem, cada cena usa uma paisagem sonora gerada no navegador com Web Audio (`"src": "sintetico:<paisagem>"`, `"recordedOnSite": false`). O som começa desligado, baixa para cerca de 20% enquanto a voz fala, e o player avisa que é ilustrativo. Detalhes em `docs/som-ambiente.md`.

## Alternativas consideradas

- **Sem som até gravar:** perderia a camada sonora nos testes atuais.
- **Bancos de sons:** mais realistas, mas com licenças variadas e arquivos para baixar.

## Consequências

- Nenhum arquivo extra e nenhuma questão de licença.
- Sons de animais, vozes e máquinas ficam de fora, porque soariam falsos.
- Quando houver gravações, basta trocar o `src` por um arquivo e marcar `recordedOnSite: true`; este ADR deverá ser substituído.
