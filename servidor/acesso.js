/**
 * Quem está pedindo. O login é do Cloudflare Access; aqui o Worker confere a assinatura do JWT que ele manda.
 * Assim, se o Access for desligado por engano, o painel fecha em vez de abrir.
 * (ctx.access não serve: Workers com arquivos estáticos não o recebem.)
 */
import { Falha } from './http.js';

const VALIDADE_CHAVES = 60 * 60 * 1000;
const INTERVALO_MINIMO = 30 * 1000; // um kid desconhecido não pode virar uma busca por pedido
let cache = { dominio: '', em: 0, chaves: new Map() };

const deB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const deJson = (t) => JSON.parse(new TextDecoder().decode(deB64url(t)));

async function chave(dominio, kid) {
  const idade = Date.now() - cache.em;
  if (cache.dominio !== dominio || idade > VALIDADE_CHAVES || (!cache.chaves.has(kid) && idade > INTERVALO_MINIMO)) {
    const res = await fetch(`${dominio}/cdn-cgi/access/certs`);
    if (!res.ok) throw new Falha(503, 'Não foi possível conferir o login agora. Tente de novo em instantes.');
    const { keys } = await res.json();
    const chaves = new Map();
    for (const k of keys) {
      chaves.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
    cache = { dominio, em: Date.now(), chaves };
  }
  return cache.chaves.get(kid);
}

/** E-mail conferido de quem fez o pedido, em minúsculas. */
export async function emailDoAcesso(req, env) {
  const { ACCESS_AUD: aud } = env;
  const dominio = env.ACCESS_DOMINIO?.replace(/\/$/, '');
  if (!dominio || !aud) throw new Falha(503, 'O login do painel ainda não foi configurado.');
  const recusar = () => new Falha(401, 'Sua sessão terminou. Recarregue a página para entrar de novo.');
  const partes = (req.headers.get('cf-access-jwt-assertion') ?? '').split('.');
  if (partes.length !== 3) throw recusar();
  let cabeca, dados, assinatura;
  try {
    cabeca = deJson(partes[0]);
    dados = deJson(partes[1]);
    assinatura = deB64url(partes[2]);
  } catch {
    throw recusar();
  }
  if (cabeca?.alg !== 'RS256') throw recusar();
  const k = await chave(dominio, cabeca.kid);
  const assinado = new TextEncoder().encode(`${partes[0]}.${partes[1]}`);
  if (!k || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, assinatura, assinado))) throw recusar();
  const agora = Date.now() / 1000;
  const paraMim = [].concat(dados.aud ?? []).includes(aud);
  if (dados.iss !== dominio || !paraMim || !(dados.exp > agora) || dados.nbf > agora + 60) throw recusar();
  if (typeof dados.email !== 'string' || !dados.email.includes('@')) throw recusar();
  return dados.email.trim().toLowerCase();
}
