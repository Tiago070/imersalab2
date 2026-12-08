# 0010. Código MIT, conteúdo CC BY-NC 4.0

- Status: Aceita
- Data: 2026-12-08

## Contexto

O repositório é público e mistura dois tipos de obra: o código da plataforma e o conteúdo dos tours (fotos, textos e áudios). O objetivo é que outras instituições reutilizem a plataforma livremente, mas que o conteúdo do Campus Ceres não seja revendido sem autorização.

## Decisão

- Código sob a licença MIT (`LICENSE`).
- Conteúdo dos tours sob CC BY-NC 4.0 (`LICENSE-CC-BY-NC-4.0`): uso não comercial, com crédito. Uso comercial mediante contato.
- Citação acadêmica pelo `CITATION.cff`.

## Alternativas consideradas

- **Tudo MIT ou CC BY:** permitiria uso comercial do conteúdo sem contrapartida.
- **GPL no código:** afastaria instituições que querem integrar a plataforma a sistemas próprios.

## Consequências

- A plataforma pode ser adotada sem barreiras; o conteúdo fica protegido contra uso comercial.
- Conteúdo publicado antes sob CC BY 4.0 continua valendo nessa licença para quem já o obteve (licenças Creative Commons não são revogáveis).
- Cada tour deve declarar sua licença no campo `tour.contentLicense`.
