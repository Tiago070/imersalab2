/**
 * Envio de arquivos ao Cloudflare R2 direto do navegador, pela API compatível com S3 (assinatura AWS SigV4).
 * A chave (Access Key ID + Secret) é de um token R2 restrito ao bucket, guardada só no localStorage
 * de quem edita. Exige CORS do bucket liberando PUT e DELETE para a origem do editor.
 * No painel (painel.js), o arquivo vai para o servidor, que grava no R2 sem expor chave nenhuma.
 */

import { PAINEL, sessao, pedir } from './painel.js';

const CHAVE = 'imersalab-r2';
export const PADRAO = {
  bucket: 'imersalab-midia',
  publica: 'https://pub-e8d26ff32e4d4f429a3defa8e18aa4da.r2.dev',
};

export function lerConfigR2() {
  if (PAINEL) return sessao ? { servidor: true } : null;
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE));
    return c?.conta && c?.chaveId && c?.segredo ? { ...PADRAO, ...c } : null;
  } catch {
    return null;
  }
}
export const guardarConfigR2 = (c) => localStorage.setItem(CHAVE, JSON.stringify(c));
export const esquecerConfigR2 = () => localStorage.removeItem(CHAVE);

// ------------------------------------------------------------------ SigV4

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async (dados) => hex(await crypto.subtle.digest('SHA-256', typeof dados === 'string' ? enc.encode(dados) : dados));
async function hmac(chave, texto) {
  const k = await crypto.subtle.importKey('raw', typeof chave === 'string' ? enc.encode(chave) : chave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(texto));
}
/** Codificação de caminho do S3: cada segmento em RFC 3986, barras mantidas. */
const codificarCaminho = (p) => p.split('/').map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');

/**
 * Assina uma requisição S3 (SigV4). Retorna os cabeçalhos a enviar (incluindo Authorization).
 * @param {object} o { metodo, url, cabecalhos, hashCorpo, chaveId, segredo, regiao, servico, data }
 */
export async function assinar({ metodo, url, cabecalhos = {}, hashCorpo, chaveId, segredo, regiao = 'auto', servico = 's3', data = new Date() }) {
  const u = new URL(url);
  const amzData = data.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const dia = amzData.slice(0, 8);
  const h = { ...cabecalhos, host: u.host, 'x-amz-date': amzData, 'x-amz-content-sha256': hashCorpo };
  const nomes = Object.keys(h).map((k) => k.toLowerCase()).sort();
  const mapa = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const canonicos = nomes.map((k) => `${k}:${mapa[k]}\n`).join('');
  const assinados = nomes.join(';');
  const consulta = [...u.searchParams].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const requisicao = [metodo, codificarCaminho(decodeURIComponent(u.pathname)), consulta, canonicos, assinados, hashCorpo].join('\n');
  const escopo = `${dia}/${regiao}/${servico}/aws4_request`;
  const paraAssinar = ['AWS4-HMAC-SHA256', amzData, escopo, await sha256Hex(requisicao)].join('\n');
  let k = await hmac(`AWS4${segredo}`, dia);
  k = await hmac(k, regiao);
  k = await hmac(k, servico);
  k = await hmac(k, 'aws4_request');
  const assinatura = hex(await hmac(k, paraAssinar));
  const saida = { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${chaveId}/${escopo}, SignedHeaders=${assinados}, Signature=${assinatura}` };
  delete saida.host; // o navegador define
  return saida;
}

// ------------------------------------------------------------------ envio

const endpoint = (c, chave) => `https://${c.conta}.r2.cloudflarestorage.com/${c.bucket}/${chave}`;

async function requisicao(c, metodo, chave, corpo, extra = {}) {
  const hashCorpo = corpo ? 'UNSIGNED-PAYLOAD' : await sha256Hex('');
  const cab = await assinar({ metodo, url: endpoint(c, chave), cabecalhos: extra, hashCorpo, chaveId: c.chaveId, segredo: c.segredo });
  let res;
  try {
    res = await fetch(endpoint(c, chave), { method: metodo, headers: cab, body: corpo });
  } catch {
    throw new Error('O navegador bloqueou o envio ao R2. Confira o CORS do bucket (PUT e DELETE liberados para este site).');
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    const codigo = txt.match(/<Code>([^<]+)/)?.[1] ?? res.status;
    if (res.status === 403) throw new Error(`O R2 recusou a chave (${codigo}). Confira o Account ID, a Access Key e o Secret, e se o token tem "Object Read & Write" no bucket ${c.bucket}.`);
    throw new Error(`O R2 respondeu ${res.status} (${codigo}).`);
  }
  return res;
}

/** Envia um arquivo e devolve a URL pública. */
export async function enviarR2(c, chave, blob, tipo = blob.type || 'image/jpeg') {
  if (c.servidor) return (await pedir(`/api/midia/${chave}`, { metodo: 'PUT', arquivo: blob })).url;
  await requisicao(c, 'PUT', chave, blob, { 'content-type': tipo, 'cache-control': 'public,max-age=31536000,immutable' });
  return `${c.publica.replace(/\/$/, '')}/${chave}`;
}

/** Testa a configuração: grava e apaga um arquivo pequeno. */
export async function testarR2(c) {
  const chave = `_editor/teste-${Date.now()}.txt`;
  await requisicao(c, 'PUT', chave, new Blob(['ok'], { type: 'text/plain' }), { 'content-type': 'text/plain' });
  await requisicao(c, 'DELETE', chave);
}
