/**
 * Envio das fotos novas do rascunho ao R2, gerando no navegador as mesmas versões do scripts/migrar-r2.mjs:
 *   360-<v>.jpg     original, sem recompressão
 *   360-4k-<v>.jpg  4096 px de largura (só quando a original é maior)
 *   capa-<v>.jpg    640x400, da capa escolhida ou recortada da 360° na vista inicial
 * <v> é um código curto do conteúdo: cada foto nova ganha um endereço novo, então nada antigo é
 * sobrescrito e o cache dos visitantes nunca mostra a foto velha.
 */
import { lerArquivo, ehLocal } from '../shared/rascunho.js';
import { enviarR2, sha256Hex } from '../shared/r2.js';

async function decodificar(blob) {
  return createImageBitmap(blob);
}

async function paraJpeg(canvas, qualidade) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality: qualidade });
  return new Promise((r) => canvas.toBlob(r, 'image/jpeg', qualidade));
}

function novoCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Versão de 4096 px (ou null se a foto já for menor). */
export async function versaoLeve(bmp) {
  if (bmp.width <= 4096) return null;
  const h = Math.round((bmp.height * 4096) / bmp.width);
  const c = novoCanvas(4096, h);
  c.getContext('2d').drawImage(bmp, 0, 0, 4096, h);
  return paraJpeg(c, 0.82);
}

/** Capa 640x400: recorte de 90° da 360° centrado no yaw (mesma conta do migrar-r2). */
export async function capaDaFoto(bmp, yaw = 0) {
  const W = bmp.width;
  const H = bmp.height;
  const w = Math.round(W / 4);
  const h = Math.round(w * 0.625);
  const cx = ((((yaw / 360) * W + W / 2) % W) + W) % W;
  const left = Math.min(Math.max(Math.round(cx - w / 2), 0), W - w);
  const top = Math.round(H / 2 - h / 2);
  const c = novoCanvas(640, 400);
  c.getContext('2d').drawImage(bmp, left, top, w, h, 0, 0, 640, 400);
  return paraJpeg(c, 0.8);
}

/** Capa a partir de uma imagem qualquer, recortada para 640x400 (cover). */
export async function capaDeImagem(bmp) {
  const escala = Math.max(640 / bmp.width, 400 / bmp.height);
  const w = 640 / escala;
  const h = 400 / escala;
  const c = novoCanvas(640, 400);
  c.getContext('2d').drawImage(bmp, (bmp.width - w) / 2, (bmp.height - h) / 2, w, h, 0, 0, 640, 400);
  return paraJpeg(c, 0.8);
}

const extensao = (chave) => {
  const e = chave.split('.').pop().toLowerCase();
  return ['png', 'webp'].includes(e) ? e : 'jpg';
};
const tipoDe = (ext) => (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');

/** Quantos arquivos "local:" de foto de cena, capa ou cartão existem no tour. */
export function contarFotosNovas(tour) {
  let n = 0;
  for (const s of tour.scenes) {
    if (ehLocal(s.media.src)) n++;
    if (ehLocal(s.media.thumb)) n++;
    for (const h of s.hotspots ?? []) if (ehLocal(h.card?.image)) n++;
  }
  return n;
}

/**
 * Envia todas as fotos novas e troca, no próprio tour (objeto reativo do editor), "local:" pelas URLs públicas.
 * @param {(texto: string) => void} progresso
 */
export async function enviarFotosNovas(tour, config, progresso = () => {}) {
  const id = tour.tour.id;
  const total = contarFotosNovas(tour);
  let feitas = 0;
  const passo = (t) => progresso(`${t} (${Math.min(++feitas, total)} de ${total})`);
  const ler = async (chave) => {
    const blob = await lerArquivo(chave);
    if (!blob) throw new Error(`A foto ${chave} não está neste navegador. Escolha o arquivo de novo.`);
    return blob;
  };
  const versao = async (blob) => (await sha256Hex(await blob.arrayBuffer())).slice(0, 10);

  for (const s of tour.scenes) {
    const pasta = `${id}/cenas/${s.id}`;
    if (ehLocal(s.media.src)) {
      progresso(`Preparando a foto de "${s.title}"…`);
      const original = await ler(s.media.src);
      const v = await versao(original);
      const bmp = await decodificar(original);
      const leve = await versaoLeve(bmp);
      let capa = null;
      if (!ehLocal(s.media.thumb)) capa = await capaDaFoto(bmp, s.initialView?.yaw ?? 0);
      bmp.close?.();
      const src = await enviarR2(config, `${pasta}/360-${v}.jpg`, original, 'image/jpeg');
      const srcLow = leve ? await enviarR2(config, `${pasta}/360-4k-${v}.jpg`, leve) : null;
      if (capa) s.media.thumb = await enviarR2(config, `${pasta}/capa-${v}.jpg`, capa);
      s.media.src = src;
      if (srcLow) s.media.srcLow = srcLow;
      else delete s.media.srcLow;
      passo(`Foto de "${s.title}" enviada`);
    }
    if (ehLocal(s.media.thumb)) {
      const bruta = await ler(s.media.thumb);
      const bmp = await decodificar(bruta);
      const capa = await capaDeImagem(bmp);
      bmp.close?.();
      s.media.thumb = await enviarR2(config, `${pasta}/capa-${await versao(bruta)}.jpg`, capa);
      passo(`Capa de "${s.title}" enviada`);
    }
    for (const h of s.hotspots ?? []) {
      if (!ehLocal(h.card?.image)) continue;
      const img = await ler(h.card.image);
      const ext = extensao(h.card.image);
      h.card.image = await enviarR2(config, `${pasta}/${h.id}-${await versao(img)}.${ext}`, img, tipoDe(ext));
      passo(`Imagem do ponto "${h.label}" enviada`);
    }
  }
  return total;
}
