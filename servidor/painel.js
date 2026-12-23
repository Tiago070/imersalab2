/**
 * Worker do painel: editor, administração e API. Todo pedido, inclusive de arquivo estático,
 * passa pela conferência do login (acesso.js) e do cadastro (pessoas.js).
 */
import { Falha, json, criarRotas } from './http.js';
import { emailDoAcesso } from './acesso.js';
import { pessoaDoEmail, listarPessoas, criarPessoa, mudarPessoa, excluirPessoa, listarRegistro, sincronizarAcesso } from './pessoas.js';
import { eu, aceitou, aceitarTermo, resumoDaConta, baixarDados, excluirConta } from './conta.js';
import { descrever } from './ia.js';
import { apagarVencidos } from './limites.js';
import { ponteGithub } from './github.js';
import { listarRepositorio, retirarDoRepositorio } from './repositorio.js';
import * as tours from './tours.js';
import { CSP, responderTour, responderMidia } from './visita.js';

const achar = criarRotas([
  // Os próprios dados: não dependem de ter aceitado o termo.
  ['GET', '/api/eu', 'pessoa', eu],
  ['POST', '/api/eu/termo', 'pessoa', aceitarTermo],
  ['GET', '/api/eu/conta', 'pessoa', resumoDaConta],
  ['GET', '/api/eu/dados', 'pessoa', baixarDados],
  ['DELETE', '/api/eu', 'pessoa', excluirConta],

  ['GET', '/api/github/*', 'admin', ponteGithub],
  ['PUT', '/api/github/*', 'admin', ponteGithub],
  ['POST', '/api/github/*', 'admin', ponteGithub],
  ['GET', '/api/repositorio', 'admin', listarRepositorio],
  ['POST', '/api/repositorio/:id/retirar', 'admin', retirarDoRepositorio],

  // "editor" abaixo quer dizer: o dono do tour ou o administrador (conferido em tourDaPessoa).
  ['GET', '/api/tours', 'editor', tours.listar],
  ['POST', '/api/tours', 'editor', tours.criar],
  ['GET', '/api/tours/:id', 'editor', tours.abrir],
  ['PUT', '/api/tours/:id', 'editor', tours.gravar],
  ['DELETE', '/api/tours/:id', 'editor', tours.excluir],
  ['POST', '/api/tours/:id/publicar', 'editor', tours.publicar],
  ['POST', '/api/tours/:id/retirar', 'editor', tours.retirar],
  ['GET', '/api/tours/:id/versoes', 'editor', tours.versoes],
  ['POST', '/api/tours/:id/restaurar', 'editor', tours.restaurar],
  ['PUT', '/api/midia/:id/*', 'editor', tours.enviarMidia],
  ['POST', '/api/ia', 'editor', descrever],
  ['POST', '/api/tours/:id/aprovar', 'admin', tours.aprovar],
  ['POST', '/api/tours/:id/devolver', 'admin', tours.devolver],
  ['POST', '/api/tours/:id/reativar', 'admin', tours.reativar],
  ['POST', '/api/tours/:id/dono', 'admin', tours.mudarDono],

  ['GET', '/api/pessoas', 'admin', listarPessoas],
  ['POST', '/api/pessoas', 'admin', criarPessoa],
  ['PATCH', '/api/pessoas/:id', 'admin', mudarPessoa],
  ['DELETE', '/api/pessoas/:id', 'admin', excluirPessoa],
  ['POST', '/api/acesso/sincronizar', 'admin', async ({ env }) => json(await sincronizarAcesso(env))],
  ['GET', '/api/registro', 'admin', listarRegistro],
]);

const CABECALHOS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'x-robots-tag': 'noindex',
};

function comCabecalhos(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(CABECALHOS)) r.headers.set(k, v);
  if (!r.headers.has('content-security-policy')) r.headers.set('content-security-policy', CSP);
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
    if (quem !== 'pessoa' && !aceitou(pessoa)) throw new Falha(403, 'Antes de continuar, leia e aceite os termos de uso em Minha conta.', { termo: true });
    return fn({ req, env, ctx, url, pessoa, params });
  }
  if (!leitura) throw new Falha(405, 'Método não permitido.');
  if (url.pathname === '/') return Response.redirect(`${url.origin}/editor/`, 302);

  // Prévia dos tours do painel, com o mesmo player e a mesma página do site público.
  const [, area, id, resto = ''] = url.pathname.match(/^\/(tours|midia)\/([^/]+)\/(.*)$/) ?? [];
  if (area === 'midia') {
    await tours.tourDaPessoa({ env, pessoa }, id);
    return responderMidia({ req, env, chave: `midia/${id}/${resto}`, cache: 'private, max-age=3600' });
  }
  const estatico = await env.ASSETS.fetch(req);
  if (area !== 'tours' || estatico.status !== 404) return estatico;
  return responderTour({ env, url, caminho: resto, texto: await tours.textoDaPrevia({ env, pessoa }, id) });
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
  /** Uma vez por dia (crons, em painel.wrangler.jsonc): cumpre os prazos de guarda e libera espaço sem uso. */
  async scheduled(_evento, env) {
    await apagarVencidos(env);
    await tours.limparToursRecentes(env);
  },
};
