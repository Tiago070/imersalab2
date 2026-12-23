/**
 * Worker público: o site, o player e os tours feitos no painel que estão no ar.
 * Só lê. Não conhece pessoas nem rascunhos, e fica em outro endereço que o painel: se um tour conseguisse
 * rodar código no navegador do visitante, ainda assim não alcançaria a sessão de quem edita.
 */
import { Falha } from './http.js';
import { ID, CSP, responderTour, responderMidia } from './visita.js';

const MEMORIA_MS = 30 * 1000; // um tour tirado do ar some em até este tempo
const lidos = new Map();

/** tour.json no ar, ou null. Guardado por instantes: cada foto pedida confere se faz parte dele. */
async function noAr(env, id) {
  const g = lidos.get(id);
  if (g && Date.now() - g.em < Number(env.MEMORIA_MS ?? MEMORIA_MS)) return g.texto;
  const o = await env.TOURS.get(`publicos/${id}/tour.json`);
  const texto = o ? await o.text() : null;
  lidos.delete(id);
  lidos.set(id, { em: Date.now(), texto });
  if (lidos.size > 20) lidos.delete(lidos.keys().next().value);
  return texto;
}

async function atender(req, env) {
  const url = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new Falha(405, 'Método não permitido.');
  const [, area, id, resto] = url.pathname.match(/^\/(tours|midia)\/([^/]+)(?:\/(.*))?$/) ?? [];
  if (!area || !ID.test(id)) return env.ASSETS.fetch(req);
  if (area === 'tours' && resto === undefined) return Response.redirect(`${url.origin}/tours/${id}/`, 301);
  const texto = await noAr(env, id);
  if (!texto) return env.ASSETS.fetch(req);
  if (area === 'tours') return responderTour({ env, url, caminho: resto, texto });
  // Foto enviada, mas ainda só no rascunho, não é pública.
  if (!texto.includes(`"/midia/${id}/${resto}"`)) throw new Falha(404, 'Arquivo não encontrado.');
  return responderMidia({ req, env, chave: `midia/${id}/${resto}`, cache: 'public, max-age=86400' });
}

export default {
  async fetch(req, env) {
    let res;
    try {
      res = await atender(req, env);
    } catch (err) {
      const conhecido = err instanceof Falha;
      if (!conhecido) console.error(err);
      res = new Response(conhecido ? err.message : 'Algo deu errado. Tente de novo.', { status: conhecido ? err.status : 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    const r = new Response(res.body, res);
    r.headers.set('x-content-type-options', 'nosniff');
    r.headers.set('strict-transport-security', 'max-age=31536000');
    r.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    if (!r.headers.has('content-security-policy')) r.headers.set('content-security-policy', CSP);
    return r;
  },
};
