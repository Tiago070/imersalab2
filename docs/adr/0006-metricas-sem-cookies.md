# 0006. Métricas com Cloudflare Web Analytics, sem cookies

- Status: Aceita
- Data: 2026-12-08

## Contexto

Para a pesquisa e para a disciplina de métricas de software, é útil saber quantas pessoas visitam o tour e quais páginas usam. Coletar dados pessoais exigiria consentimento pela LGPD, banner de cookies e cuidado com o armazenamento.

## Decisão

Usar o Cloudflare Web Analytics, que conta visitas sem cookies e sem identificar pessoas. O script só carrega quando há token configurado, fora de `localhost`, e quando o navegador não envia Do Not Track nem Global Privacy Control. A pré-visualização do editor não conta visita.

## Alternativas consideradas

- **Google Analytics:** usa cookies e dados pessoais, exige banner de consentimento.
- **Plausible ou Umami:** respeitam a privacidade, mas são pagos ou exigem servidor próprio.

## Consequências

- Sem banner de consentimento e sem dados pessoais guardados.
- Os dados são agregados: não dá para acompanhar o percurso de uma pessoa específica. Estudos de uso detalhados devem ser feitos com participantes que aceitem participar.
