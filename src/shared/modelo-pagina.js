/**
 * Página e manifesto de um tour a partir do modelo tours/modelo/index.html já construído.
 * Usado no build (scripts/vite-tours.mjs) e no servidor (servidor/visita.js): não depende do Node nem do navegador.
 */
import { cabecaDaPagina, corpoDaPagina, estiloDaPagina, esc } from './pagina-tour.js';

/** Manifesto do site com o nome, a cor e o endereço de um tour. Instalado sem internet, o sw.js leva ao player. */
export function manifestoDoTour(padrao, tour, base) {
  const { id, title, brand } = tour.tour;
  return { ...padrao, id: `${base}tours/${id}/`, name: title, short_name: title, start_url: `${base}tours/${id}/`, scope: base, ...(brand?.color && { theme_color: brand.color }) };
}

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
