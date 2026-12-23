# ImersaLab

**Lugares reais para ver, ouvir e sentir.** O ImersaLab é uma plataforma aberta de tours virtuais em 360° pensada para que qualquer pessoa, enxergando ou não, consiga visitar um lugar pela internet.

[![Publicação](https://github.com/Tiago070/imersalab2/actions/workflows/pages.yml/badge.svg)](https://github.com/Tiago070/imersalab2/actions/workflows/pages.yml)
[![Código: MIT](https://img.shields.io/badge/c%C3%B3digo-MIT-blue.svg)](LICENSE)
[![Conteúdo: CC BY-NC 4.0](https://img.shields.io/badge/conte%C3%BAdo-CC%20BY--NC%204.0-lightgrey.svg)](LICENSE-CC-BY-NC-4.0)

| | |
|---|---|
| **Página inicial** | https://tiago070.github.io/imersalab2/ |
| **Tour do IF Goiano - Campus Ceres** | https://tiago070.github.io/imersalab2/tours/campus-ceres/ |
| **Entrar direto no tour** | https://tiago070.github.io/imersalab2/player/?tour=campus-ceres |

**Sumário**

- Parte 1, para quem vai visitar: [O que é](#o-que-é-o-imersalab) · [Como visitar](#como-visitar) · [Ver, ouvir e sentir](#ver-ouvir-e-sentir) · [Tour do Campus Ceres](#o-tour-do-if-goiano---campus-ceres) · [Situação do projeto](#situação-do-projeto)
- Parte 2, para quem vai desenvolver: [Arquitetura](#arquitetura) · [Tecnologias](#tecnologias-e-por-que-foram-escolhidas) · [Estrutura do repositório](#estrutura-do-repositório) · [Formato do tour](#formato-do-tour) · [Player](#como-o-player-funciona) · [Mídia](#mídia-no-cloudflare-r2) · [Audiodescrição e som](#audiodescrição-voz-e-som-ambiente) · [Métricas](#métricas-sem-cookies) · [Qualidade](#qualidade-testes-e-integração-contínua) · [Rodar localmente](#como-rodar-localmente) · [Decisões](#decisões-de-arquitetura) · [Licença](#licença-autoria-e-como-citar)

---

# Parte 1. Para quem vai visitar

## O que é o ImersaLab

Um tour virtual comum mostra fotos panorâmicas e espera que a pessoa olhe para elas. O ImersaLab parte de outra pergunta: **e se a pessoa não puder olhar?** Por isso cada lugar é oferecido em camadas que se somam:

- **Ver:** fotos 360° que você gira com o dedo, o mouse ou o movimento do celular, e que também funcionam dentro de óculos de realidade virtual.
- **Ouvir:** uma voz descreve o que aparece em cada cena e diz para que lado fica cada saída ("Biblioteca, à sua direita"). Um som espacial indica a direção dos pontos, e um som ambiente opcional ajuda a sentir o lugar.
- **Sentir:** no celular, uma vibração avisa quando você está de frente para um ponto.

Tudo roda no navegador. Não é preciso instalar nada nem criar conta.

O ImersaLab também é uma **plataforma**: outras instituições poderão montar seus próprios tours no mesmo formato. O tour do Campus Ceres é o primeiro exemplo do que ela faz.

## Como visitar

1. Abra a [página inicial](https://tiago070.github.io/imersalab2/) e clique em **Entrar no tour**, ou vá direto à [página do tour do Campus Ceres](https://tiago070.github.io/imersalab2/tours/campus-ceres/).
2. Escolha como explorar: livremente, por um **roteiro** pronto (por exemplo, a Trilha Ecológica) ou pelo **modo áudio-guiado**.
3. Dentro do tour:
   - **círculos laranja** levam a outro lugar (o ícone mostra qual é);
   - **círculos azuis** abrem um cartão com texto, foto, vídeo ou link;
   - o botão **Cenas** abre a lista de todos os lugares, com busca;
   - o botão **Ajuda** explica tudo isso a qualquer momento.

| Aparelho | Como funciona |
|---|---|
| Computador | Arraste com o mouse ou use as setas do teclado. Atalhos: `M` cenas, `P` pontos, `A` áudio, `N` nomes, `S` som, `D` descrever, `V` realidade virtual, `?` ajuda. |
| Celular | Arraste com o dedo ou mova o próprio celular. A vibração indica os pontos. |
| Óculos de realidade virtual (ex.: Meta Quest) | Abra o tour no navegador dos óculos e toque em **VR**. Os pontos funcionam pelo controle ou pelo olhar; o botão B/Y abre o menu. |
| Leitor de tela | Todos os pontos ficam numa lista navegável por teclado. O modo áudio-guiado lê a descrição de cada cena. |

Quem sente desconforto com movimento pode ativar **reduzir movimento** no sistema: o tour passa a trocar de cena sem animações.

## Ver, ouvir e sentir

| Camada | O que você encontra |
|---|---|
| Visual | Fotos 360° em alta resolução, nomes dos pontos visíveis, prévia do lugar de destino ao passar o mouse, cartões de informação. |
| Áudio-guiado | Audiodescrição gravada para cada cena, anúncio das saídas com direção, bipe com som espacial. |
| Som ambiente | Paisagem sonora por tipo de lugar (mata, laboratório, quadra, refeitório). Começa desligado e baixa quando a voz fala. |
| Tátil | Vibração no celular ao mirar um ponto. |
| Realidade virtual | A mesma visita dentro de óculos, com menu e navegação ponto a ponto para quem tem dificuldade de mirar. |

## O tour do IF Goiano - Campus Ceres

O primeiro tour publicado apresenta o **Instituto Federal Goiano - Campus Ceres**: **88 cenas** em 10 áreas (laboratórios, setores de produção, espaços comuns, esportes, trilhas) e **9 roteiros** guiados. Ele nasceu no projeto de iniciação tecnológica ImmersIF Ceres e foi refeito do zero dentro do ImersaLab.

Todas as fotos foram feitas por Tiago Cardoso Ferreira. O tour contou com a orientação do Prof. Adriano Honorato Braga.

## Situação do projeto

O ImersaLab está em **versão alfa** (`2.0.0-alpha.1`). Já funciona e está no ar, mas algumas partes ainda estão em andamento:

- **Audiodescrições:** os textos das 88 cenas são rascunhos e ainda passam por revisão humana. Depois da revisão, a voz será regravada.
- **Som ambiente:** por enquanto é ilustrativo, gerado no próprio navegador. As gravações reais no campus virão depois, e o player avisa quando o som é ilustrativo.
- **Realidade virtual:** testada no computador em modo simulado; o teste em óculos ainda será feito.
- **Uso sem internet:** em Ajuda, "Baixar este tour" guarda as fotos e os sons no aparelho. Foi testado no computador; falta testar em celular e óculos. Vídeos continuam precisando de internet.
- **Criação de tours por outras instituições** está no planejamento.

Encontrou um problema ou tem uma sugestão? Use o formulário **Fale com o ImersaLab** na [página inicial](https://tiago070.github.io/imersalab2/#contato) ou abra uma [issue](https://github.com/Tiago070/imersalab2/issues).

---

# Parte 2. Para quem vai desenvolver

## Arquitetura

O ImersaLab é **static-first**: o site inteiro é um conjunto de arquivos estáticos gerados pelo Vite e publicados no GitHub Pages. Não há servidor de aplicação nem banco de dados. Cada tour é um arquivo `tour.json` num formato aberto descrito por JSON Schema, e as fotos ficam num bucket de objetos (Cloudflare R2).

```mermaid
flowchart LR
  subgraph Navegador
    H[Página inicial] --> T[Página do tour]
    T --> P[Player 2D<br/>Photo Sphere Viewer]
    P -- só em aparelhos com WebXR --> VR[Modo VR<br/>A-Frame]
    P --> S[Voz, som espacial,<br/>som ambiente, vibração]
  end
  subgraph GitHub
    R[(Repositório<br/>tour.json + código)] -- Actions: testes e build --> GP[GitHub Pages]
  end
  subgraph Cloudflare
    R2[(R2<br/>fotos 360°)]
    WA[Web Analytics<br/>sem cookies]
  end
  GP --> H
  P -- tour.json --> GP
  P -- fotos --> R2
  P -. visita anônima .-> WA
```

Princípios que guiam a arquitetura:

1. **Conteúdo separado da plataforma.** O player não sabe nada do Campus Ceres: ele lê qualquer `tour.json` válido. Um tour novo é um arquivo novo, não código novo.
2. **Acessibilidade como requisito, não como extra.** Cada cena tem campos próprios para texto alternativo e audiodescrição, e o validador calcula um índice de acessibilidade do tour.
3. **Carregar só o necessário.** A-Frame (pesado) só é baixado em aparelhos que suportam VR; celulares recebem uma versão de 4096 px das fotos.
4. **Sem custo fixo e sem dados pessoais.** Hospedagem gratuita, mídia em armazenamento sem taxa de saída, métricas sem cookies.

As razões de cada escolha estão registradas em [Decisões de arquitetura](#decisões-de-arquitetura).

## Tecnologias e por que foram escolhidas

| Camada | Tecnologia | Papel | Por quê |
|---|---|---|---|
| Build | [Vite 8](https://vite.dev/) (multi-page) | Gera as páginas do site em `dist/` | Rápido, sem configuração extra, e cada página carrega só o seu código. |
| Site e player | JavaScript puro (ES2020) e CSS | Página inicial, página do tour e player | Páginas simples não precisam de framework; menos código para baixar. |
| Visualização 360° | [Photo Sphere Viewer 5.15](https://photo-sphere-viewer.js.org/) (+ plugins de marcadores e giroscópio) | Panorama, pontos, giroscópio | Feito especificamente para panoramas: marcadores HTML acessíveis, transições e bom desempenho no celular. |
| Realidade virtual | [A-Frame 1.8](https://aframe.io/) (WebXR) | Modo VR em óculos | Padrão consolidado para WebXR; carregado sob demanda. |
| Editor de tours | [Svelte 5](https://svelte.dev/) | Ferramenta interna de edição | Reatividade com pouco código e build pequeno; usado só no editor. |
| Formato dos dados | JSON Schema 2020-12 + [Ajv](https://ajv.js.org/) | Valida cada `tour.json` | Formato aberto, verificável por máquina, independente da plataforma. |
| Mídia | [Cloudflare R2](https://developers.cloudflare.com/r2/) + [sharp](https://sharp.pixelplumbing.com/) | Fotos 360°, versões leves e capas | Sem taxa de saída; versões geradas uma vez, no envio. |
| Voz | [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (voz "Alex", Apache 2.0) | Audiodescrição gravada em MP3 | Voz neural natural, sem custo e sem depender da voz do aparelho. |
| Som | Web Audio API | Som espacial (HRTF) e som ambiente | Nativo do navegador, sem arquivos extras. |
| Ícones | [Lucide](https://lucide.dev/) | Ícone de cada lugar | Licença aberta (ISC), estilo consistente. |
| Métricas | [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/) | Contagem de visitas | Sem cookies e sem dados pessoais (compatível com a LGPD sem banner). |
| Testes | `node --test`, Playwright, axe-core | Unidade, navegador e acessibilidade | Ferramentas padrão, rodam no CI sem serviços externos. |
| CI e publicação | GitHub Actions + GitHub Pages | Testa e publica a cada mudança | Gratuito e integrado ao repositório. |

## Estrutura do repositório

```
index.html                    página inicial (vitrine do ImersaLab e formulário de contato)
tours/campus-ceres/           página de apresentação do tour do Campus Ceres
player/index.html             player: abre qualquer tour pelo parâmetro ?tour=<id>
public/tours/<id>/tour.json   dados de cada tour (a fonte da verdade do conteúdo)
public/tours/<id>/audiodescricao/   MP3 da audiodescrição por cena + manifesto.json
schema/tour.schema.json       formato aberto do tour (JSON Schema 2020-12)
src/landing/                  scripts da página inicial e da página do tour
src/player/                   main.js (player 2D), vr.js (WebXR), markers.js (pontos),
                              senses.js (voz, som espacial, vibração), ambiente.js (som ambiente),
                              painel-offline.js (baixar o tour); o service worker é public/sw.js
src/editor/                   ferramenta interna de edição de tours (Svelte 5)
src/shared/                   carregamento do tour, integridade, ícones, métricas, R2, GitHub
src/styles/                   identidade visual (base.css), páginas (site.css), player (player.css)
scripts/                      validador, migração para o R2, ícones, textos e voz da audiodescrição
tests/                        testes de unidade (node --test) e no navegador (tests/e2e/)
docs/                         decisões de arquitetura, fontes, som ambiente e histórico
.github/workflows/pages.yml   integração contínua e publicação
```

## Formato do tour

Um tour é um único JSON. Resumo da estrutura (o contrato completo está em [`schema/tour.schema.json`](schema/tour.schema.json)):

```json
{
  "format": "imersalab-tour",
  "version": "1.0",
  "tour": { "id": "campus-ceres", "title": "...", "institution": "...", "lang": "pt-BR", "startScene": "campus-ceres-aereo" },
  "categories": [{ "id": "laboratorios", "name": "Laboratórios" }],
  "scenes": [{
    "id": "biblioteca",
    "title": "Biblioteca",
    "category": "espacos-comuns",
    "icon": "library",
    "media": { "type": "photo360", "src": "https://.../360.jpg", "srcLow": "https://.../360-4k.jpg", "thumb": "https://.../capa.jpg" },
    "initialView": { "yaw": 0, "pitch": 0 },
    "a11y": {
      "alt": "...",
      "audioDescription": { "text": "...", "audio": "audiodescricao/biblioteca.mp3", "reviewed": false, "source": "ai" }
    },
    "ambientSound": { "src": "sintetico:interior", "recordedOnSite": false },
    "hotspots": [
      { "id": "ir-acervo", "type": "navigation", "position": { "yaw": 35, "pitch": -5 }, "label": "Acervo", "target": "biblioteca-acervo" },
      { "id": "info-1", "type": "info", "position": { "yaw": -80, "pitch": 4 }, "label": "Horário", "card": { "title": "Horário", "text": "..." } }
    ]
  }],
  "routes": [{ "id": "trilha", "title": "Trilha Ecológica", "scenes": ["viveiro", "trilha-1"] }]
}
```

- **Ângulos** em graus: `yaw` de -180 a 180 (positivo para a direita), `pitch` de -90 a 90 (positivo para cima). A mesma convenção vale no 2D e no VR.
- **`icon`**: nome de um ícone Lucide (lista em `scripts/gen-icons.mjs`) ou até dois caracteres, como `B` para um bloco.
- **`hidden: true`**: cenas internas que não aparecem soltas no menu; ficam agrupadas sob o ambiente principal.
- **`reviewed` e `source`**: registram se a audiodescrição foi revisada por uma pessoa e se o rascunho veio de IA. O índice de acessibilidade só conta textos revisados.

O validador (`npm run validate`, roda antes de todo build) confere o schema, as regras que o JSON Schema não expressa (ids únicos, ligações entre cenas, categorias e roteiros, definidas em `src/shared/integrity.js`) e calcula o índice de acessibilidade.

## Como o player funciona

O player (`player/?tour=<id>`) é o mesmo para qualquer tour. Parâmetros aceitos:

| Parâmetro | Efeito |
|---|---|
| `tour=<id>` | Tour a abrir (pasta em `public/tours/`). |
| `scene=<id>` | Cena inicial; o padrão é `startScene`. |
| `route=<id>` | Abre num roteiro, com "parada anterior" e "próxima parada". |
| `mode=audio` | Começa no modo áudio-guiado. |
| `mode=conforto` | Sem transições nem inércia (também ativado por "reduzir movimento" do sistema). |
| `vr=simular` | Mostra a interface VR no computador, com o mouse no lugar do controle. |

Componentes principais:

- **`main.js`**: carrega o tour, monta menu de cenas (abas Ambientes e Roteiros, busca, cenas internas agrupadas), painel da cena, cartões, ajuda e atalhos.
- **`markers.js`**: desenha os pontos no estilo de círculos com ícone, com prévia da capa do destino.
- **`senses.js`**: voz (toca o MP3 gravado; sem ele, usa a melhor voz neural do sistema pela Web Speech API), bipe espacial com HRTF e vibração em níveis. Parte dessas ideias veio do projeto Ecos da Terra.
- **`ambiente.js`**: paisagens sonoras sintetizadas com Web Audio, que baixam para cerca de 20% enquanto a voz fala.
- **`vr.js`**: carregado só quando `navigator.xr` suporta `immersive-vr`. Céu 360° com a versão leve da foto, pontos com o mesmo ícone, barra "‹ Ponto | Menu | Ponto ›" que acompanha o olhar, textos desenhados em canvas para os acentos aparecerem corretamente.

## Mídia no Cloudflare R2

As fotos ficam no bucket `imersalab-midia`, servido pelo domínio público `r2.dev`. Para cada cena existem três arquivos, gerados uma vez no envio:

| Arquivo | Uso |
|---|---|
| `360.jpg` (original) | Computadores. |
| `360-4k.jpg` (4096 px, campo `srcLow`) | Celulares e modo VR. |
| `capa.jpg` (640x400, campo `thumb`) | Menu, cartões e prévia dos pontos. Quando não há capa, é recortada da própria foto no ângulo inicial. |

A migração de um tour é feita pelo script `scripts/migrar-r2.mjs`, que usa o `wrangler` autenticado no computador de quem publica:

```bash
npx wrangler login                                  # uma vez, autoriza pelo navegador
node scripts/migrar-r2.mjs campus-ceres             # baixa e prepara em midia/ (backup local, fora do git)
node scripts/migrar-r2.mjs campus-ceres --enviar    # envia ao R2 e reescreve o tour.json
npm run validate
```

Fotos novas ganham nomes versionados (`360-<código>.jpg`): nada é sobrescrito e o cache do navegador nunca mostra uma foto antiga. O CORS do bucket libera apenas `tiago070.github.io` e `localhost`.

## Audiodescrição, voz e som ambiente

- **Textos:** resumo, texto alternativo e audiodescrição de cada cena ficam em `scripts/data/descricoes-ceres.json` e são aplicados ao tour por `node scripts/aplicar-descricoes.mjs`. A audiodescrição descreve só o que aparece na foto, seguindo as orientações da ABNT NBR 16452. Fontes e critérios: [`docs/fontes-descricoes-ceres.md`](docs/fontes-descricoes-ceres.md).
- **Voz:** cada cena tem um MP3 gravado com a voz "Alex" do Kokoro, gerado offline por `scripts/voz/`. O `manifesto.json` guarda um hash de cada texto, e um teste falha se um texto mudar sem o áudio ser regravado.

  ```bash
  node scripts/voz/textos-audiodescricao.mjs > textos.json
  python scripts/voz/gerar-audiodescricao.py textos.json <pasta-do-modelo> public/tours/campus-ceres/audiodescricao
  ```

- **Som ambiente:** detalhes das paisagens e limitações em [`docs/som-ambiente.md`](docs/som-ambiente.md).

## Métricas sem cookies

O site usa o Cloudflare Web Analytics. O script só é carregado quando há token em `src/shared/config.js` (vazio desliga), fora de `localhost` e quando o navegador não envia Do Not Track nem Global Privacy Control. Não há cookies nem identificação de pessoas, por isso o site não precisa de banner de consentimento. O token não é segredo: ele vai para o navegador de qualquer forma.

## Qualidade: testes e integração contínua

| Comando | O que verifica |
|---|---|
| `npm test` | Testes de unidade: schema e integridade dos tours, regras do editor, voz e vibração, som ambiente, sincronia texto e áudio da audiodescrição, assinatura das requisições ao R2. |
| `npm run validate` | Todos os `tour.json` contra o schema e as regras de integridade, com índice de acessibilidade. |
| `npm run test:e2e` | Teste no navegador (Playwright + Chrome): menu, pontos, cartões, navegação, modo áudio e verificação automática WCAG 2 A/AA com axe-core. Não depende de rede: as fotos são trocadas por uma imagem gerada. |
| `npm run test:editor` | Fluxo principal do editor no navegador. |
| `npm run test:tour-novo` | Um tour novo do começo ao fim: criar, publicar (GitHub e R2 simulados), construir o site com ele, visitar e reabrir. |
| `npm run test:offline` | Baixar um tour no player e visitá-lo com os servidores desligados. |

O workflow [`pages.yml`](.github/workflows/pages.yml) roda tudo isso em cada pull request e em cada push na `main`; só publica quando a `main` passa. A `main` é protegida: toda mudança entra por pull request com o check `build` verde, sem force-push. O repositório tem secret scanning com push protection e alertas do Dependabot ativados.

## Como rodar localmente

Requisitos: Node.js 22 e, para os testes no navegador, Google Chrome (ou `CHROME_PATH` apontando para outro Chromium).

```bash
npm install
npm run dev          # http://localhost:5173/imersalab2/
npm test
npm run build        # valida os tours e gera dist/
npm run preview      # serve o build em http://localhost:4173/imersalab2/
npm run test:e2e
npm run test:editor
npm run test:tour-novo
npm run test:offline
```

Publicação em outro endereço: `BASE_PATH=/meu-caminho/ npm run build` (use `BASE_PATH=/` para um domínio próprio). No GitHub, em *Settings > Pages*, a origem deve ser **GitHub Actions**.

### Como contribuir

1. Crie uma branch a partir da `main`.
2. Se mexer num `tour.json`, rode `npm run validate`; se mexer em texto de audiodescrição, regrave o áudio.
3. Rode `npm test` e, se mexer em tela, `npm run build && npm run test:e2e`.
4. Abra um pull request descrevendo o que mudou e por quê. Ele só pode ser integrado com o check `build` verde.

Textos em português com acentuação correta. Escreva "IF Goiano - Campus Ceres" com hífen.

## Decisões de arquitetura

As decisões importantes estão registradas como ADRs (*Architecture Decision Records*) curtos em [`docs/adr/`](docs/adr/README.md), cada uma com contexto, decisão e consequências:

| # | Decisão |
|---|---|
| [0001](docs/adr/0001-static-first-sem-php.md) | Static-first, sem backend PHP |
| [0002](docs/adr/0002-formato-aberto-tour-json.md) | Formato aberto `tour.json` com JSON Schema |
| [0003](docs/adr/0003-photo-sphere-viewer-e-aframe-so-no-vr.md) | Photo Sphere Viewer no 2D, A-Frame só no VR |
| [0004](docs/adr/0004-vite-multi-page-e-svelte-so-no-editor.md) | Vite multi-page; Svelte 5 só no editor |
| [0005](docs/adr/0005-cloudflare-r2-no-lugar-do-cloudinary.md) | Cloudflare R2 no lugar do Cloudinary e do ThingLink |
| [0006](docs/adr/0006-metricas-sem-cookies.md) | Métricas com Cloudflare Web Analytics, sem cookies |
| [0007](docs/adr/0007-voz-kokoro-pre-gerada.md) | Audiodescrição com voz Kokoro pré-gerada |
| [0008](docs/adr/0008-som-ambiente-sintetico-provisorio.md) | Som ambiente sintético enquanto não há gravações |
| [0009](docs/adr/0009-sem-login-falso-e-publicacao-por-pull-request.md) | Sem login falso; publicação de tours por pull request |
| [0010](docs/adr/0010-licencas-mit-e-cc-by-nc.md) | Código MIT, conteúdo CC BY-NC 4.0 |
| [0011](docs/adr/0011-pagina-do-tour-gerada-no-build.md) | Página de cada tour gerada no build |
| [0012](docs/adr/0012-tour-sem-internet-so-a-pedido.md) | Tour sem internet baixado só a pedido |

Outros documentos: [`docs/plano-de-qualidade.md`](docs/plano-de-qualidade.md), [`docs/editor.md`](docs/editor.md) (uso interno do editor), [`docs/som-ambiente.md`](docs/som-ambiente.md), [`docs/fontes-descricoes-ceres.md`](docs/fontes-descricoes-ceres.md) e [`docs/documento-academico-v2.md`](docs/documento-academico-v2.md) (histórico da versão anterior, com backend PHP, mantido só como registro).

## Limitações conhecidas

- As audiodescrições são rascunhos (`reviewed: false`) até a revisão humana; por isso o índice de acessibilidade do validador ainda é baixo.
- Os pontos de algumas cenas ainda têm posições aproximadas.
- O modo VR foi verificado em simulação no computador, ainda não em óculos.
- O som ambiente é sintético e não inclui animais, vozes ou máquinas.
- Sem internet, só abrem os tours que a pessoa baixou, e sem os vídeos ([ADR 0012](docs/adr/0012-tour-sem-internet-so-a-pedido.md)).
- O site usa o domínio do GitHub Pages e as fotos o domínio `r2.dev`, que a Cloudflare recomenda apenas para desenvolvimento; um domínio próprio está previsto antes da divulgação ampla.

## Licença, autoria e como citar

- **Código:** [MIT](LICENSE).
- **Conteúdo dos tours** (fotos, textos e áudios): [CC BY-NC 4.0](LICENSE-CC-BY-NC-4.0), uso não comercial com crédito. Para uso comercial, entre em contato. O conteúdo publicado antes desta mudança sob CC BY 4.0 continua valendo nessa licença para quem já o obteve.
- **Autoria:** ImersaLab criado e desenvolvido por **Tiago Cardoso Ferreira**. Tour do IF Goiano - Campus Ceres com orientação do **Prof. Adriano Honorato Braga**. O código foi desenvolvido com apoio de ferramentas de IA generativa.
- **Como citar:** veja [`CITATION.cff`](CITATION.cff) (o GitHub mostra o botão "Cite this repository").
