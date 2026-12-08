# ImersaLab

Plataforma aberta para tours virtuais em 360° **multissensoriais e acessíveis**. Um tour é um arquivo `tour.json` em formato aberto; o player o exibe no navegador, em modo áudio-guiado e em óculos de realidade virtual, sem servidor próprio.

O primeiro tour publicado é o do **IF Goiano – Campus Ceres** (`tours/campus-ceres/`), nascido no projeto PIBITI ImmersIF Ceres.

## O que o player faz

- **Visual:** panorama 360° (Photo Sphere Viewer), pontos no estilo ThingLink (círculos laranja com o ícone do lugar de destino levam a outro ambiente, círculos azuis abrem um cartão em vidro escuro com texto, foto, vídeo ou link), nomes dos pontos visíveis por padrão (botão **Nomes**), menu de cenas com busca, filtro por área e miniaturas, roteiros guiados com "próxima parada".
- **Áudio-guiado:** voz em português descreve a cena e as saídas ("Biblioteca, à sua direita"); um bipe com som espacial (HRTF) indica de que lado está cada ponto; vibração no celular. Todos os pontos ficam numa lista navegável por teclado e leitor de tela.
- **Conforto:** sem transições nem inércia (`?mode=conforto`, também ativado por "reduzir movimento" do sistema).
- **Realidade virtual:** em navegadores com WebXR (Meta Quest Browser, por exemplo) aparece o botão VR. Dentro da VR, os pontos funcionam com o controle ou pelo olhar, e um botão **Menu** abre áreas e cenas paginadas e a opção de sair. O A-Frame só é baixado nesses aparelhos.
- **Métricas:** Cloudflare Web Analytics, sem cookies e sem dados pessoais; respeita Do Not Track e GPC. Token em `src/shared/config.js` (vazio desliga).

Atalhos: `M` cenas, `P` pontos, `A` áudio, `N` nomes, `D` descrever, `V` VR, `?` ajuda, setas para olhar em volta.

## Estrutura

```
index.html                      vitrine do ImersaLab (recursos, sobre, formulário de contato)
editor/index.html               editor de tours (Svelte 5), funciona só no navegador
player/index.html               player (abre qualquer tour: ?tour=<id>&scene=<id>&mode=audio|conforto&route=<id>)
tours/campus-ceres/             página do tour (como usar, áreas, roteiros, como foi feito, créditos)
public/tours/<id>/tour.json     dados de cada tour
schema/tour.schema.json         formato aberto do tour (JSON Schema 2020-12)
src/editor/                     editor: App.svelte, formulários, modelo.js (regras), validar.js, exportar.js
src/player/                     main.js (2D), vr.js (WebXR), markers.js, senses.js (voz, som espacial, vibração)
src/shared/                     carregamento do tour, ícones, regras de integridade, métricas
src/styles/                     identidade visual (base.css), páginas (site.css) e player (player.css)
scripts/                        validador e importador do ThingLink
tests/                          testes de unidade (node --test) e teste no navegador (Playwright + Chrome)
docs/                           documento acadêmico da versão anterior
```

## Formato do tour (resumo)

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
    "media": { "type": "photo360", "src": "https://.../biblioteca.jpg", "srcLow": "https://.../biblioteca-4k.jpg" },
    "initialView": { "yaw": 0, "pitch": 0 },
    "a11y": { "alt": "...", "audioDescription": { "text": "...", "reviewed": true, "source": "human" } },
    "hotspots": [
      { "id": "ir-acervo", "type": "navigation", "position": { "yaw": 35, "pitch": -5 }, "label": "Acervo", "target": "biblioteca-acervo" },
      { "id": "info-1", "type": "info", "position": { "yaw": -80, "pitch": 4 }, "label": "Horário", "card": { "title": "Horário", "text": "..." } }
    ]
  }],
  "routes": [{ "id": "trilha", "title": "Trilha Ecológica", "scenes": ["viveiro", "trilha-1"] }]
}
```

`icon` é um nome de ícone (lista em `scripts/gen-icons.mjs`, da biblioteca Lucide) ou até duas letras/números, como `B` para um bloco. Ângulos em graus: `yaw` de -180 a 180 (positivo para a direita), `pitch` de -90 a 90 (positivo para cima). O validador (`npm run validate`) confere o schema, as ligações entre cenas e calcula uma pontuação de acessibilidade (descrições, textos alternativos).

## Desenvolvimento

```bash
npm install
npm run dev          # http://localhost:5173/imersalab2/
npm test             # schema e integridade
npm run build        # valida os tours e gera dist/
npm run test:e2e     # teste no navegador + axe-core WCAG A/AA (precisa do build e do Google Chrome)
npm run test:editor  # teste do editor no navegador (precisa do build e do Google Chrome)
```

Publicação: o workflow `.github/workflows/pages.yml` testa e publica `dist/` no GitHub Pages a cada push na `main`. Em *Settings > Pages*, a origem deve ser **GitHub Actions**. Para outro caminho, use `BASE_PATH=/meu-caminho/ npm run build`.

### Reimportar do ThingLink

`scripts/data/thinglink-export.json` guarda as cenas e pontos capturados do tour ImmersIF Ceres no ThingLink. `node scripts/import-thinglink.mjs > public/tours/campus-ceres/tour.json` gera `public/tours/campus-ceres/tour.json` a partir dele e dos textos da versão anterior. Edições feitas à mão no `tour.json` são perdidas se o import rodar de novo.

## Editor de tours

`/editor/` (https://tiago070.github.io/imersalab2/editor/) edita um tour inteiro no navegador, sem servidor e sem login:

- **Abrir:** o tour do Campus Ceres do site, um `tour.json` do computador ou um tour em branco. O rascunho, com as fotos novas, fica salvo sozinho no navegador (IndexedDB).
- **Cenas:** "Cenas a partir de fotos" cria uma cena por foto 360° (JPEG 2:1). Título, categoria, ícone, resumo, vista inicial, texto alternativo, audiodescrição (com origem e revisão humana), som ambiente.
- **Pontos:** "+ Ponto de navegação" ou "+ Ponto de informação" e um clique na foto cria o ponto; arrastar move; clicar seleciona. Cartão, link, descrição para o modo áudio e vibração no painel. Ctrl+Z desfaz.
- **Validação ao vivo** com o mesmo schema e as mesmas regras do `npm run validate`, em português e com link para o campo, e o índice de acessibilidade.
- **Pré-visualizar** abre o rascunho no player de verdade (`player/?rascunho=1`).
- **Exportar:** só o `tour.json`, ou um `.zip` com `public/tours/<id>/tour.json` e as fotos novas em `midia/<id>/cenas/<cena>/`. Fotos novas ficam marcadas como `local:...` no tour.json até o envio:

```bash
# extraia o .zip na pasta do projeto, depois:
node scripts/migrar-r2.mjs <id>            # gera versão leve e capa das fotos novas
node scripts/migrar-r2.mjs <id> --enviar   # envia ao R2 e troca "local:" pelas URLs públicas
npm run validate                           # falha enquanto houver "local:" no tour
```

**Publicar no site pelo GitHub:** o editor não tem link público (fica em `/editor/`, fora dos menus e com `noindex`). Quem tem acesso ao repositório clica em "Conectar ao GitHub" e cola um token *fine-grained* restrito a este repositório (Contents e Pull requests em Read and write). O token fica só no `localStorage` daquele navegador. Com ele:

- "Abrir … publicado" lê o `tour.json` direto da `main`;
- "Publicar" cria a branch `editor/<tour>-<data>` (ou reaproveita a do PR do editor que estiver aberto), grava o `tour.json` e abre o PR. O site muda quando o PR é integrado, depois que o teste `build` passa;
- se a `main` mudou depois que o rascunho foi aberto, o editor avisa antes de publicar;
- no player aparece o botão "Editar", que leva à cena atual no editor. Ele só aparece no navegador que tem o token.

O link escondido não é proteção: a proteção é o token. Sem ele, o editor só mexe numa cópia local.

**Fotos novas direto ao R2:** no menu GitHub, "Fotos: conectar ao R2" pede o Account ID e a chave de um token R2 com *Object Read & Write* só no bucket `imersalab-midia` (criado em *R2 › Manage API tokens*). O editor testa a chave (grava e apaga um arquivo em `_editor/`) e a guarda só no navegador. Ao publicar, as fotos `local:` são enviadas antes do PR, com as mesmas versões do `migrar-r2.mjs` geradas no navegador: original, 4096 px e capa 640x400. Cada foto ganha um nome novo (`360-<código>.jpg`), então nada antigo é sobrescrito e o cache não mostra a foto velha. O bucket precisa deste CORS (*R2 › imersalab-midia › Settings › CORS policy*):

```json
[
  {
    "AllowedOrigins": ["https://tiago070.github.io", "http://localhost:5173", "http://localhost:4173"],
    "AllowedMethods": ["GET", "HEAD", "PUT", "DELETE"],
    "AllowedHeaders": ["authorization", "content-type", "cache-control", "x-amz-date", "x-amz-content-sha256"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Ainda não faz: roteiros, linha do tempo, vídeo 360° e rascunho de audiodescrição por IA. Esses campos são preservados ao importar e exportar.

## Imagens no Cloudflare R2

As fotos ficam no bucket `imersalab-midia` (URL pública r2.dev, CORS liberado para `tiago070.github.io` e `localhost`). Para migrar um tour que ainda aponta para ThingLink ou Cloudinary:

```bash
npx wrangler login                                  # uma vez, autoriza pelo navegador
node scripts/migrar-r2.mjs campus-ceres             # baixa e prepara em midia/ (backup local)
node scripts/migrar-r2.mjs campus-ceres --enviar    # envia ao R2 e reescreve o tour.json
npm run validate
```

O script gera para cada cena a foto original, uma versão de 4096 px para celulares (`srcLow`) e uma capa de 640x400. Quando a cena não tem capa, ela é recortada da própria foto 360°, no ângulo inicial.

## Limitações conhecidas

- As fotos 360° ainda são servidas pelo ThingLink (S3) e pelo Cloudinary. As posições dos pontos correspondem a essas imagens. Migrar para armazenamento próprio (Cloudflare R2) é o próximo passo.
- As descrições de cena são, por enquanto, os textos da versão anterior. A audiodescrição revisada (NBR 16452) ainda precisa ser escrita.
- O modo VR foi verificado só no navegador do computador (montagem da cena e do menu); ainda precisa de teste em óculos real.

## Licença

Código: [MIT](LICENSE), com crédito a Tiago Cardoso Ferreira.

Fotos, textos e áudios dos tours: [CC BY-NC 4.0](LICENSE-CC-BY-NC-4.0) (uso não comercial, com crédito). Para uso comercial do conteúdo, entre em contato. O conteúdo publicado antes desta mudança, sob CC BY 4.0, continua valendo nessa licença para quem já o obteve.

Como citar: veja [CITATION.cff](CITATION.cff).
