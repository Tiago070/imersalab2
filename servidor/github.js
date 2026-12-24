/**
 * Ponte para o GitHub, só para o administrador: publica os tours que moram no repositório (como o Campus Ceres).
 * O token fica no servidor e só estas chamadas passam; o resto da API do GitHub não é alcançável por aqui.
 */
import { Falha, lerJson } from './http.js';
import { anotar } from './pessoas.js';

const TOUR = 'public/tours/[a-z0-9-]+/tour\\.json';
const RAMO = /^editor\/[a-z0-9-]+$/;
const exigir = (ok) => {
  if (!ok) throw new Falha(403, 'O painel não faz esta operação no GitHub.');
};

const PERMITIDAS = [
  ['GET', new RegExp(`^contents/public/tours(/[a-z0-9-]+/tour\\.json)?$`)],
  ['GET', /^git\/blobs\/[0-9a-f]{40}$/],
  ['GET', /^git\/ref\/heads\/main$/],
  ['GET', /^pulls$/],
  ['PUT', new RegExp(`^contents/${TOUR}$`), ({ message, content, branch, sha }) => (exigir(RAMO.test(branch)), { message, content, branch, sha })],
  ['POST', /^git\/refs$/, ({ ref, sha }) => (exigir(typeof ref === 'string' && ref.startsWith('refs/heads/') && RAMO.test(ref.slice(11))), { ref, sha })],
  ['POST', /^pulls$/, ({ title, head, body }) => (exigir(RAMO.test(head)), { title, head, body, base: 'main' })],
];

/** Um pedido à API do GitHub, dentro deste repositório, com o token do servidor. */
export const chamarGithub = (env, caminho, { metodo = 'GET', corpo } = {}) =>
  fetch(`${env.GITHUB_API ?? 'https://api.github.com'}/repos/${env.REPO}/${caminho}`, {
    method: metodo,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'user-agent': 'imersalab-painel',
      'x-github-api-version': '2022-11-28',
      ...(corpo && { 'content-type': 'application/json' }),
    },
    body: corpo && JSON.stringify(corpo),
  });

export async function ponteGithub({ req, env, url, pessoa, params }) {
  if (!env.GITHUB_TOKEN) throw new Falha(503, 'O token do GitHub ainda não foi configurado no servidor.');
  const regra = PERMITIDAS.find(([m, re]) => m === req.method && re.test(params.resto));
  exigir(regra);
  const corpo = regra[2] ? regra[2](await lerJson(req, 3 * 1024 * 1024)) : undefined;
  const consulta = new URLSearchParams();
  for (const k of ['ref', 'state', 'per_page']) if (url.searchParams.has(k)) consulta.set(k, url.searchParams.get(k));
  const res = await chamarGithub(env, `${params.resto}?${consulta}`, { metodo: req.method, corpo });
  if (res.ok && corpo) await anotar(env, pessoa, `github:${req.method.toLowerCase()}`, corpo.branch ?? corpo.ref ?? corpo.head);
  return new Response(res.body, { status: res.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
