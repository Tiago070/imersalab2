/**
 * O que um visitante vê de um tour feito no painel: página, tour.json, manifesto, fotos e sons.
 * O Worker público usa com o tour no ar; o painel usa com o rascunho, para a prévia.
 *
 * No R2, os endereços de mídia são guardados como "/midia/<tour>/..." e ganham aqui a origem de quem responde.
 */
import { Falha } from './http.js';
import { preencherModelo, manifestoDoTour } from '../src/shared/modelo-pagina.js';

export const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const comOrigem = (texto, origem) => texto.replaceAll('"/midia/', `"${origem}/midia/`);
export const semOrigem = (texto, origem) => texto.replaceAll(`"${origem}/midia/`, '"/midia/');

// Conteúdo de terceiros: só o código do próprio ImersaLab roda na página, venha o que vier no tour.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: data: blob:",
  "connect-src 'self' https: data: blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  'frame-src https://www.youtube-nocookie.com https://www.youtube.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const resposta = (corpo, tipo) => new Response(corpo, { headers: { 'content-type': tipo, 'cache-control': 'no-cache' } });

/**
 * @param {string} caminho depois de /tours/<id>/
 * @param {string} texto tour.json como está no R2
 */
export async function responderTour({ env, url, caminho, texto }) {
  const completo = comOrigem(texto, url.origin);
  if (caminho === 'tour.json') return resposta(completo, 'application/json; charset=utf-8');
  const doSite = async (p) => {
    const r = await env.ASSETS.fetch(new URL(p, url.origin));
    if (!r.ok) throw new Error(`${p} respondeu ${r.status}`);
    return r;
  };
  if (caminho === '' || caminho === 'index.html') return resposta(preencherModelo(await (await doSite('/tours/modelo/')).text(), JSON.parse(completo), '/'), 'text/html; charset=utf-8');
  if (caminho === 'manifest.webmanifest') return resposta(JSON.stringify(manifestoDoTour(await (await doSite('/manifest.webmanifest')).json(), JSON.parse(completo), '/')), 'application/manifest+json');
  throw new Falha(404, 'Página não encontrada.');
}

/** Uma foto ou um som do R2, com suporte a pedaços (Range), de que o áudio precisa. */
export async function responderMidia({ req, env, chave, cache }) {
  const o = await env.TOURS.get(chave, { range: req.headers, onlyIf: req.headers });
  if (!o) throw new Falha(404, 'Arquivo não encontrado.');
  const h = new Headers({
    'content-type': o.httpMetadata?.contentType ?? 'application/octet-stream',
    'cache-control': cache,
    etag: o.httpEtag,
    'accept-ranges': 'bytes',
    'content-security-policy': "default-src 'none'; sandbox",
  });
  if (!o.body) return new Response(null, { status: 304, headers: h });
  const pedaco = req.headers.has('range') && o.range;
  if (!pedaco) return new Response(o.body, { headers: h });
  const inicio = o.range.offset ?? Math.max(0, o.size - (o.range.suffix ?? o.size));
  const tamanho = o.range.length ?? o.size - inicio;
  h.set('content-range', `bytes ${inicio}-${inicio + tamanho - 1}/${o.size}`);
  h.set('content-length', String(tamanho));
  return new Response(o.body, { status: 206, headers: h });
}
