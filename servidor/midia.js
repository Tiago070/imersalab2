/** Envio de fotos e sons. O tipo é decidido pelos primeiros bytes do arquivo, nunca pelo que o navegador diz. */
import { Falha, json, lerCorpo } from './http.js';
import { anotar } from './pessoas.js';

export const LIMITE_ARQUIVO = 60 * 1024 * 1024;
const NOME = /^[a-z0-9-]+(\/[a-z0-9-]+)*\.(jpe?g|png|webp|mp3|m4a|aac|ogg|wav)$/;

const texto = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
/** Tipo de um arquivo aceito, ou null. SVG e HTML ficam de fora de propósito: podem levar código. */
export function tipoPelosBytes(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && texto(b, 1, 3) === 'PNG') return 'image/png';
  if (texto(b, 0, 4) === 'RIFF') return { WEBP: 'image/webp', WAVE: 'audio/wav' }[texto(b, 8, 4)] ?? null;
  if (texto(b, 0, 4) === 'OggS') return 'audio/ogg';
  if (texto(b, 4, 4) === 'ftyp') return 'audio/mp4';
  if (texto(b, 0, 3) === 'ID3') return 'audio/mpeg';
  // Quadro MPEG sem ID3: camada 0 é AAC (ADTS); as demais, MP3.
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return (b[1] & 0x06) === 0 ? 'audio/aac' : 'audio/mpeg';
  return null;
}

/** Lê e confere o arquivo do pedido. */
export async function receberArquivo(req, caminho) {
  if (!NOME.test(caminho) || caminho.length > 200) throw new Falha(400, 'Nome de arquivo não aceito.');
  const dados = await lerCorpo(req, LIMITE_ARQUIVO);
  const tipo = tipoPelosBytes(dados);
  if (!tipo) throw new Falha(415, 'O arquivo não é uma foto (JPEG, PNG, WebP) nem um som (MP3, M4A, AAC, OGG, WAV).');
  return { dados, tipo };
}

/** Mídia dos tours do repositório: bucket público, só para o administrador. */
export async function enviarMidiaPublica({ req, env, pessoa, params }) {
  const chave = `${params.id}/${params.resto}`;
  const { dados, tipo } = await receberArquivo(req, chave);
  await env.MIDIA_PUBLICA.put(chave, dados, { httpMetadata: { contentType: tipo, cacheControl: 'public,max-age=31536000,immutable' } });
  await anotar(env, pessoa, 'midia:enviar', chave);
  return json({ url: `${env.MIDIA_URL}/${chave}` }, 201);
}
