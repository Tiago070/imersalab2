/**
 * Worker do painel: editor, administração e API. Todo pedido, inclusive de arquivo estático,
 * passa pela conferência do login (acesso.js) e do cadastro (pessoas.js).
 */
import { Falha, json, criarRotas } from './http.js';
import { emailDoAcesso } from './acesso.js';
import { pessoaDoEmail } from './pessoas.js';
import { ponteGithub } from './github.js';
import { enviarMidiaPublica } from './midia.js';

const eu = ({ pessoa, env }) =>
  json({ nome: pessoa.nome, email: pessoa.email, papel: pessoa.papel, github: pessoa.papel === 'admin' && Boolean(env.GITHUB_TOKEN) });

const achar = criarRotas([
  ['GET', '/api/eu', 'editor', eu],
  ['GET', '/api/github/*', 'admin', ponteGithub],
  ['PUT', '/api/github/*', 'admin', ponteGithub],
  ['POST', '/api/github/*', 'admin', ponteGithub],
  ['PUT', '/api/midia/:id/*', 'admin', enviarMidiaPublica],
]);

const CABECALHOS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-robots-tag': 'noindex',
};

function comCabecalhos(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(CABECALHOS)) r.headers.set(k, v);
  return r;
}

const paginaDeErro = (texto, status) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Painel do ImersaLab</title><body style="font:1.1rem system-ui;max-width:36rem;margin:4rem auto;padding:0 1rem"><h1>Painel do ImersaLab</h1><p>${texto}</p><p><a href="/cdn-cgi/access/logout">Entrar com outro e-mail</a></p>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );

async function atender(req, env, ctx) {
  const url = new URL(req.url);
  const pessoa = await pessoaDoEmail(env, await emailDoAcesso(req, env));
  const leitura = req.method === 'GET' || req.method === 'HEAD';
  // O cookie do Access vai junto em pedidos feitos por outros sites; quem grava precisa vir desta origem.
  if (!leitura && req.headers.get('origin') !== url.origin) throw new Falha(403, 'Pedido de outra origem recusado.');
  if (url.pathname.startsWith('/api/')) {
    const { quem, fn, params } = achar(req.method, url.pathname);
    if (quem === 'admin' && pessoa.papel !== 'admin') throw new Falha(403, 'Só o administrador pode fazer isto.');
    return fn({ req, env, ctx, url, pessoa, params });
  }
  if (!leitura) throw new Falha(405, 'Método não permitido.');
  if (url.pathname === '/') return Response.redirect(`${url.origin}/editor/`, 302);
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env, ctx) {
    try {
      return comCabecalhos(await atender(req, env, ctx));
    } catch (err) {
      const conhecido = err instanceof Falha;
      if (!conhecido) console.error(err);
      const status = conhecido ? err.status : 500;
      const texto = conhecido ? err.message : 'Algo deu errado no servidor. Tente de novo.';
      const naApi = new URL(req.url).pathname.startsWith('/api/');
      const res = naApi ? json({ erro: texto, ...err.extra }, status) : paginaDeErro(texto, status);
      return comCabecalhos(res);
    }
  },
};
