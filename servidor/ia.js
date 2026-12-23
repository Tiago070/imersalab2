/**
 * Rascunho de textos com o Gemini. A chave (GEMINI_KEY) fica só aqui, e o servidor monta o pedido:
 * quem edita manda o nome do local e as vistas, nunca uma instrução livre para a IA.
 */
import { Falha, json, lerJson } from './http.js';
import { contarIA, devolverIA } from './limites.js';
import { MODELOS, montarPedido } from '../src/shared/gemini.js';

const MAX_PEDIDO = 6 * 1024 * 1024;
const JPEG = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;

function lerPedido({ modelo, contexto, imagens }) {
  if (!MODELOS.includes(modelo)) throw new Falha(400, 'Modelo de IA não aceito.');
  const campo = (nome, max) => String(contexto?.[nome] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const dados = { local: campo('local', 200), categoria: campo('categoria', 100), tour: campo('tour', 200), instituicao: campo('instituicao', 200), sobre: campo('sobre', 600) };
  if (!dados.local) throw new Falha(400, 'Falta o nome do local.');
  const boas = Array.isArray(imagens) && imagens.length >= 1 && imagens.length <= 4 && imagens.every((i) => typeof i?.base64 === 'string' && JPEG.test(i.base64));
  if (!boas) throw new Falha(400, 'Envie de 1 a 4 vistas em JPEG.');
  return montarPedido(dados, imagens.map((i) => ({ direcao: String(i.direcao ?? '').slice(0, 40), base64: i.base64 })));
}

export async function descrever({ req, env, pessoa }) {
  if (!env.GEMINI_KEY) throw new Falha(503, 'A IA ainda não foi ligada pelo administrador.');
  const pedido = await lerJson(req, MAX_PEDIDO);
  const corpo = lerPedido(pedido);
  await contarIA(env, pessoa);
  let res;
  try {
    res = await fetch(`${env.GEMINI_API ?? 'https://generativelanguage.googleapis.com'}/v1beta/models/${pedido.modelo}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': env.GEMINI_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch {
    await devolverIA(env, pessoa);
    throw new Falha(502, 'O servidor não conseguiu falar com o Google. Tente de novo em instantes.');
  }
  const dados = await res.json().catch(() => null);
  if (!res.ok) await devolverIA(env, pessoa);
  // O navegador decide o que fazer com cota, pausa e recusa; por isso o status do Google vai no corpo.
  return json({ status: res.status, dados });
}
