/**
 * Envio dos arquivos novos do rascunho (fotos e sons) ao R2, gerando no navegador as mesmas versões do scripts/migrar-r2.mjs:
 *   360-<v>.jpg     original, sem recompressão
 *   360-4k-<v>.jpg  4096 px de largura (só quando a original é maior)
 *   capa-<v>.jpg    640x400, da capa escolhida ou recortada da 360° na vista inicial
 * <v> é um código curto do conteúdo: cada foto nova ganha um endereço novo, então nada antigo é
 * sobrescrito e o cache dos visitantes nunca mostra a foto velha.
 */
import { lerArquivo, ehLocal } from '../shared/rascunho.js';
import { enviarR2, sha256Hex } from '../shared/r2.js';
import { extensao, midiasAvulsas, tipoDoArquivo } from './modelo.js';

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

/**
 * Imagem em perspectiva (como uma foto comum) de uma direção da 360°, para a capa da página.
 * Ângulos em graus, na mesma convenção do tour.json.
 */
export async function vistaDa360(bmp, { yaw = 0, pitch = 0, fov = 90, largura = 1600, altura = 900 } = {}) {
  const W = Math.min(bmp.width, 4096);
  const H = Math.round((bmp.height * W) / bmp.width);
  const origem = novoCanvas(W, H);
  const g = origem.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, W, H);
  const src = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer);
  const saida = new ImageData(largura, altura);
  const dst = new Uint32Array(saida.data.buffer);
  const rad = Math.PI / 180;
  const foco = largura / 2 / Math.tan((fov * rad) / 2);
  const sen = Math.sin(pitch * rad);
  const cos = Math.cos(pitch * rad);
  for (let y = 0; y < altura; y++) {
    const cy = altura / 2 - y;
    const frente = foco * cos - cy * sen;
    const cima = foco * sen + cy * cos;
    for (let x = 0; x < largura; x++) {
      const cx = x - largura / 2;
      const lon = Math.atan2(cx, frente) + yaw * rad;
      const lat = Math.atan2(cima, Math.hypot(cx, frente));
      const u = (((Math.floor((lon / (2 * Math.PI) + 0.5) * W) % W) + W) % W);
      const v = Math.min(H - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * H)));
      dst[y * largura + x] = src[v * W + u];
    }
  }
  const c = novoCanvas(largura, altura);
  c.getContext('2d').putImageData(saida, 0, 0);
  return paraJpeg(c, 0.85);
}

const emBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * O que a IA recebe de uma cena: quatro vistas comuns (frente, direita, atrás e esquerda), a partir da vista inicial.
 * A 360° inteira é distorcida e não deixa claro o que está em cada direção. As vistas são pequenas e
 * redesenhadas, então não levam os dados do arquivo original (data, aparelho, localização).
 * @returns {Promise<Array<{ direcao: string, base64: string }>>}
 */
export async function vistasParaIA(blob, inicial = {}) {
  const bmp = await createImageBitmap(blob, { resizeWidth: 3072, resizeQuality: 'medium' });
  try {
    if (Math.abs(bmp.width / bmp.height - 2) >= 0.04) {
      const c = novoCanvas(1024, Math.round((bmp.height * 1024) / bmp.width));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return [{ direcao: 'foto única, sem direções', base64: await emBase64(await paraJpeg(c, 0.8)) }];
    }
    const vistas = [];
    for (const [direcao, giro] of [['à frente', 0], ['à direita', 90], ['atrás', 180], ['à esquerda', 270]]) {
      const v = await vistaDa360(bmp, { yaw: (inicial.yaw ?? 0) + giro, fov: 95, largura: 768, altura: 768 });
      vistas.push({ direcao, base64: await emBase64(v) });
    }
    return vistas;
  } finally {
    bmp.close?.();
  }
}

/** A foto tem a proporção 2:1 de uma 360° completa? (tolerância de 2%) */
export async function medirFoto(blob) {
  const bmp = await decodificar(blob);
  const r = { largura: bmp.width, altura: bmp.height, ok360: Math.abs(bmp.width / bmp.height - 2) < 0.04 };
  bmp.close?.();
  return r;
}

/** Quantos arquivos "local:" existem no tour (fotos, capas, imagens de cartão, logo e sons). */
export function contarArquivosNovos(tour) {
  const fotos = tour.scenes.flatMap((s) => [s.media.src, s.media.thumb]);
  return [...fotos, ...midiasAvulsas(tour).map(({ dono, campo }) => dono[campo])].filter(ehLocal).length;
}

/**
 * Envia todos os arquivos novos e troca, no próprio tour (objeto reativo do editor), "local:" pelas URLs públicas.
 * @param {(texto: string) => void} progresso
 */
export async function enviarArquivosNovos(tour, config, progresso = () => {}) {
  const id = tour.tour.id;
  const total = contarArquivosNovos(tour);
  let feitas = 0;
  const passo = (t) => progresso(`${t} (${Math.min(++feitas, total)} de ${total})`);
  const ler = async (chave) => {
    const blob = await lerArquivo(chave);
    if (!blob) throw new Error(`O arquivo ${chave} não está neste navegador. Escolha o arquivo de novo.`);
    return blob;
  };
  const versao = async (blob) => (await sha256Hex(await blob.arrayBuffer())).slice(0, 10);

  for (const { dono, campo, destino, nome } of midiasAvulsas(tour)) {
    const chave = dono[campo];
    if (!ehLocal(chave)) continue;
    const arquivo = await ler(chave);
    dono[campo] = await enviarR2(config, `${id}/${destino}-${await versao(arquivo)}.${extensao(chave)}`, arquivo, tipoDoArquivo(chave));
    passo(`Enviado: ${nome}`);
  }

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
  }
  return total;
}
