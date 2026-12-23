# Registros de decisão de arquitetura (ADRs)

Cada arquivo registra uma decisão importante do ImersaLab: o contexto que levou a ela, o que foi decidido, as alternativas descartadas e as consequências, inclusive as negativas. O formato segue a proposta de Michael Nygard ("Documenting Architecture Decisions", 2011).

Uma decisão não é apagada quando muda: cria-se um ADR novo que a substitui, e o antigo passa a ter o status "Substituída por NNNN".

| # | Decisão | Status |
|---|---|---|
| [0001](0001-static-first-sem-php.md) | Static-first, sem backend PHP | Aceita |
| [0002](0002-formato-aberto-tour-json.md) | Formato aberto `tour.json` com JSON Schema | Aceita |
| [0003](0003-photo-sphere-viewer-e-aframe-so-no-vr.md) | Photo Sphere Viewer no 2D, A-Frame só no VR | Aceita |
| [0004](0004-vite-multi-page-e-svelte-so-no-editor.md) | Vite multi-page; Svelte 5 só no editor | Aceita |
| [0005](0005-cloudflare-r2-no-lugar-do-cloudinary.md) | Cloudflare R2 no lugar do Cloudinary e do ThingLink | Aceita |
| [0006](0006-metricas-sem-cookies.md) | Métricas com Cloudflare Web Analytics, sem cookies | Aceita |
| [0007](0007-voz-kokoro-pre-gerada.md) | Audiodescrição com voz Kokoro pré-gerada | Aceita |
| [0008](0008-som-ambiente-sintetico-provisorio.md) | Som ambiente sintético enquanto não há gravações | Aceita (provisória) |
| [0009](0009-sem-login-falso-e-publicacao-por-pull-request.md) | Sem login falso; publicação de tours por pull request | Aceita |
| [0010](0010-licencas-mit-e-cc-by-nc.md) | Código MIT, conteúdo CC BY-NC 4.0 | Aceita |
| [0011](0011-pagina-do-tour-gerada-no-build.md) | Página de cada tour gerada no build | Aceita |
| [0012](0012-tour-sem-internet-so-a-pedido.md) | Tour sem internet baixado só a pedido do visitante | Aceita |
| [0013](0013-rascunho-com-gemini-gratuito.md) | Rascunho de textos com o Gemini gratuito, com revisão humana | Aceita |
| [0014](0014-painel-com-servidor-na-cloudflare.md) | Painel com servidor na Cloudflare e login pelo Access | Aceita |
| [0015](0015-tours-de-terceiros-fora-do-repositorio.md) | Tours de outras pessoas ficam na Cloudflare, não no repositório | Aceita |
| [0016](0016-termo-privacidade-e-limites.md) | Termo aceito no primeiro acesso, exclusão pela própria pessoa e limites de uso | Aceita |

Modelo para um ADR novo:

```markdown
# NNNN. Título curto no imperativo

- Status: Proposta | Aceita | Substituída por NNNN
- Data: AAAA-MM-DD

## Contexto
## Decisão
## Alternativas consideradas
## Consequências
```
