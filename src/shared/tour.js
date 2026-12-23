/** Carregamento e consultas sobre um tour.json. */

const BASE = import.meta.env.BASE_URL;

export const tourUrl = (id) => `${BASE}tours/${encodeURIComponent(id)}/tour.json`;
/** Endereço absoluto de um arquivo do tour; os relativos partem da pasta do tour.json. */
export const arquivoDoTour = (id, url) => new URL(url, new URL(`${BASE}tours/${encodeURIComponent(id)}/`, location.href)).href;
export const playerUrl = (tourId, params = {}) => {
  const q = new URLSearchParams({ tour: tourId, ...params });
  return `${BASE}player/?${q}`;
};
export const tourHomeUrl = (tourId) => `${BASE}tours/${encodeURIComponent(tourId)}/`;

/**
 * URL de uma imagem reduzida para a largura pedida. No Cloudinary usa a transformação da própria URL;
 * nos demais (R2), a capa já vem pequena e a URL fica como está.
 */
export function thumbUrl(url, width = 640) {
  if (!url) return url;
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/') && !/\/upload\/[a-z]_/.test(url)) {
    return url.replace('/image/upload/', `/image/upload/w_${width},q_auto,f_auto/`);
  }
  return url;
}

const tourInexistente = () => Object.assign(new Error('O endereço pode estar errado ou o tour saiu do ar.'), { inexistente: true });

export async function loadTour(id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw tourInexistente();
  // no-cache: revalida (ETag) para não usar um tour.json antigo.
  const res = await fetch(tourUrl(id), { cache: 'no-cache' }).catch(() => {
    throw new Error('Não foi possível carregar o tour. Verifique sua conexão com a internet.');
  });
  if (res.status === 404) throw tourInexistente();
  if (!res.ok) throw new Error(`Não foi possível carregar o tour (${res.status}).`);
  // Alguns servidores respondem a página inicial, em HTML, no lugar de um arquivo que não existe.
  const tour = await res.json().catch(() => {
    throw tourInexistente();
  });
  if (tour.format !== 'imersalab-tour') throw new Error('Arquivo não é um tour do ImersaLab.');
  return indexTour(tour);
}

export function indexTour(tour) {
  const byId = new Map(tour.scenes.map((s) => [s.id, s]));
  const categoryName = new Map(tour.categories.map((c) => [c.id, c.name]));
  return { ...tour, byId, categoryName };
}

/**
 * Escolhe a versão da imagem: a leve em celulares, com "economia de dados"
 * ou quando a placa de vídeo não aceita texturas grandes.
 */
let maxTexture;
export function pickSrc(media) {
  if (!media.srcLow) return media.src;
  if (maxTexture === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      maxTexture = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
    } catch {
      maxTexture = 4096;
    }
  }
  const saveData = navigator.connection?.saveData;
  const coarse = matchMedia('(pointer: coarse)').matches;
  return saveData || coarse || maxTexture < 8192 ? media.srcLow : media.src;
}

/** Diferença de ângulo em graus, normalizada para -180..180. */
export function angleDiff(a, b) {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

/** Direção relativa em palavras, para a voz e o leitor de tela. */
export function directionWords(relYaw) {
  const a = Math.abs(relYaw);
  if (a <= 20) return 'à sua frente';
  if (a >= 150) return 'atrás de você';
  const side = relYaw > 0 ? 'direita' : 'esquerda';
  return a < 70 ? `à frente, à ${side}` : a < 110 ? `à sua ${side}` : `atrás, à ${side}`;
}
