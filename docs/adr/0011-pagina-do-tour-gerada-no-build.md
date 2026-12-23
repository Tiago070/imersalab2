# 0011. Página de cada tour gerada no build a partir do `tour.json`

- Status: Aceita
- Data: 2026-12-23

## Contexto

A página do Campus Ceres foi escrita à mão, com HTML, JavaScript e uma entrada própria no Vite. Um segundo tour exigiria repetir tudo isso, e o editor só grava o `tour.json`. Cada instituição precisa de uma página com a própria marca.

## Decisão

- O `tour.json` ganha dois campos opcionais: `tour.brand` (duas cores) e `tour.page` (textos e imagem de abertura).
- Um plugin do Vite (`scripts/vite-tours.mjs`) preenche `tours/modelo/index.html` para cada tour e grava `tours/<id>/index.html`. A página sai pronta em HTML, com título e imagem para compartilhamento.
- O mesmo código (`src/shared/pagina-tour.js`) gera a prévia do rascunho no navegador.
- As cores são ajustadas para manter o contraste AA (`src/shared/cores.js`), em vez de confiar na escolha de quem edita.
- Uma página escrita à mão em `tours/<id>/index.html` tem prioridade. O Campus Ceres continua com a dele.

## Alternativas consideradas

- **Uma única página que lê o `tour.json` no navegador:** mais simples, mas o link compartilhado sairia sem título nem imagem do tour.
- **O editor gravar também o HTML no PR:** cada mudança de layout exigiria republicar todos os tours.
- **Migrar o Campus Ceres para a página gerada:** perderia a linha do tempo e os perfis, que são só dele.

## Consequências

- Um tour novo é só um `tour.json`; nenhum código muda.
- A página gerada é mais simples que a do Campus Ceres.
- A cor da marca pode aparecer mais escura que a original; o editor avisa.
- O player continua com as cores do ImersaLab, porque nele o laranja e o azul distinguem os tipos de ponto.
- `modelo` é um identificador reservado.
