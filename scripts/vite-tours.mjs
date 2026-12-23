/**
 * Plugin do Vite que transforma cada public/tours/<id>/tour.json em parte do site, sem código novo:
 *   tours/<id>/index.html   página de apresentação, a partir de tours/modelo/index.html
 *   tours/<id>/manifest.webmanifest   nome e endereço do tour para quem o instala na tela inicial
 *   tours/index.json        lista dos tours publicados (usada pelo editor)
 * Um tour com página feita à mão em tours/<id>/index.html (como o Campus Ceres) fica com a dele.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cabecaDaPagina, corpoDaPagina, estiloDaPagina, capaDoTour, esc } from '../src/shared/pagina-tour.js';

/** Todos os tours da pasta public/tours. */
export function lerTours(raiz) {
  const pasta = join(raiz, 'public/tours');
  return readdirSync(pasta)
    .filter((id) => existsSync(join(pasta, id, 'tour.json')))
    .map((id) => ({
      id,
      tour: JSON.parse(readFileSync(join(pasta, id, 'tour.json'), 'utf8')),
      paginaPropria: existsSync(join(raiz, 'tours', id, 'index.html')),
    }));
}

export const indiceDosTours = (tours) =>
  tours.map(({ id, tour, paginaPropria }) => ({
    id,
    title: tour.tour.title,
    institution: tour.tour.institution,
    scenes: tour.scenes.length,
    cover: capaDoTour(tour),
    paginaPropria,
  }));

/** Manifesto do site com o nome, a cor e o endereço de um tour. Instalado sem internet, o sw.js leva ao player. */
export function manifestoDoTour(padrao, tour, base) {
  const { id, title, brand } = tour.tour;
  return { ...padrao, id: `${base}tours/${id}/`, name: title, short_name: title, start_url: `${base}tours/${id}/`, scope: base, ...(brand?.color && { theme_color: brand.color }) };
}
const lerManifesto = (raiz) => JSON.parse(readFileSync(join(raiz, 'public/manifest.webmanifest'), 'utf8'));

/** Preenche o modelo com um tour. Trocas por função: textos com "$&" não podem virar padrão de replace. */
export function preencherModelo(modelo, tour, base) {
  const trocar = (html, nome, conteudo) => {
    const re = new RegExp(`<!--tour:${nome}-->[\\s\\S]*?<!--/tour:${nome}-->`);
    if (!re.test(html)) throw new Error(`tours/modelo/index.html sem o marcador "tour:${nome}"`);
    return html.replace(re, () => conteudo);
  };
  let html = trocar(modelo, 'cabeca', cabecaDaPagina(tour));
  html = trocar(html, 'corpo', corpoDaPagina(tour, { base }));
  return html
    .replace(/<!-- Modelo da página[\s\S]*?-->\s*/, '')
    .replace('</head>', () => `  <link rel="manifest" href="${base}tours/${esc(tour.tour.id)}/manifest.webmanifest" />\n  </head>`)
    .replace('<html lang="pt-BR">', () => `<html lang="${esc(tour.tour.lang)}">`)
    .replace('data-tour=""', () => `data-tour="${esc(tour.tour.id)}" style="${esc(estiloDaPagina(tour))}"`);
}

export function toursDoSite() {
  let config;
  return {
    name: 'imersalab-tours',
    configResolved(c) {
      config = c;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const caminho = new URL(req.originalUrl ?? req.url, 'http://x').pathname;
          const resto = caminho.startsWith(config.base) ? caminho.slice(config.base.length) : null;
          const enviar = (tipo, corpo) => {
            res.setHeader('Content-Type', tipo);
            res.end(corpo);
          };
          if (resto === 'tours/index.json') return enviar('application/json', JSON.stringify(indiceDosTours(lerTours(config.root))));
          const doManifesto = resto?.match(/^tours\/([a-z0-9-]+)\/manifest\.webmanifest$/)?.[1];
          const instalavel = doManifesto && lerTours(config.root).find((t) => t.id === doManifesto);
          if (instalavel) return enviar('application/manifest+json', JSON.stringify(manifestoDoTour(lerManifesto(config.root), instalavel.tour, config.base)));
          const id = resto?.match(/^tours\/([a-z0-9-]+)\/(index\.html)?$/)?.[1];
          const achado = id && lerTours(config.root).find((t) => t.id === id && !t.paginaPropria);
          if (!achado) return next();
          const modelo = readFileSync(join(config.root, 'tours/modelo/index.html'), 'utf8');
          return enviar('text/html', await server.transformIndexHtml(req.url, preencherModelo(modelo, achado.tour, config.base)));
        } catch (err) {
          return next(err);
        }
      });
    },
    closeBundle() {
      if (config.command !== 'build') return;
      const saida = join(config.root, config.build.outDir);
      const arquivoModelo = join(saida, 'tours/modelo/index.html');
      if (!existsSync(arquivoModelo)) return; // o build falhou antes de gravar
      const modelo = readFileSync(arquivoModelo, 'utf8');
      const tours = lerTours(config.root);
      for (const { id, tour, paginaPropria } of tours) {
        mkdirSync(join(saida, 'tours', id), { recursive: true });
        writeFileSync(join(saida, 'tours', id, 'manifest.webmanifest'), JSON.stringify(manifestoDoTour(lerManifesto(config.root), tour, config.base)));
        if (paginaPropria) continue;
        writeFileSync(join(saida, 'tours', id, 'index.html'), preencherModelo(modelo, tour, config.base));
      }
      writeFileSync(join(saida, 'tours/index.json'), JSON.stringify(indiceDosTours(tours)));
    },
  };
}
