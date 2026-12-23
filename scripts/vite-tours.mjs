/**
 * Plugin do Vite que transforma cada public/tours/<id>/tour.json em parte do site, sem código novo:
 *   tours/<id>/index.html   página de apresentação, a partir de tours/modelo/index.html
 *   tours/<id>/manifest.webmanifest   nome e endereço do tour para quem o instala na tela inicial
 *   tours/index.json        lista dos tours publicados (usada pelo editor)
 * Um tour com página feita à mão em tours/<id>/index.html (como o Campus Ceres) fica com a dele.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { capaDoTour } from '../src/shared/pagina-tour.js';
import { manifestoDoTour, preencherModelo } from '../src/shared/modelo-pagina.js';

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

const lerManifesto = (raiz) => JSON.parse(readFileSync(join(raiz, 'public/manifest.webmanifest'), 'utf8'));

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
