/**
 * Baixar um tour para usar sem internet. Fica tudo no navegador do visitante (Cache Storage):
 *   imersalab-app         a página e o código do player, uma vez para todos os tours
 *   imersalab-tour-<id>   o tour.json, as fotos e os sons de um tour
 * Quem entrega isto quando a rede cai é o public/sw.js, registrado só no primeiro download.
 */
import { tourUrl, arquivoDoTour, pickSrc, thumbUrl } from './tour.js';
import { paisagemDe } from '../player/ambiente.js';

const BASE = import.meta.env.BASE_URL;
const CACHE_APP = 'imersalab-app';
const cacheDoTour = (id) => `imersalab-tour-${id}`;
const fichaDoTour = (id) => `${BASE}offline/${id}.json`; // só existe no cache: o que foi baixado e quando
const VERSAO_APP = `${BASE}offline.json`;
const PARALELOS = 4;

/** O servidor de desenvolvimento não tem offline.json nem arquivos com nome fixo. */
export const suportado = () => !import.meta.env.DEV && isSecureContext && 'serviceWorker' in navigator && 'caches' in window;

/**
 * Tudo que o player pode pedir num tour, sem repetição. `essencial` = a foto 360°, sem a qual a cena não abre.
 * Vídeos ficam de fora: pesam demais ou são do YouTube.
 * @param {{ foto: (media: object) => string, vr: boolean }} opcoes foto = que versão este aparelho usa
 */
export function arquivosParaBaixar(tour, { foto = pickSrc, vr = false } = {}) {
  const lista = new Map();
  const incluir = (url, essencial = false) => {
    if (!url) return;
    const completa = arquivoDoTour(tour.tour.id, url);
    lista.set(completa, essencial || lista.get(completa) === true);
  };
  for (const s of tour.scenes) {
    incluir(foto(s.media), true);
    if (vr) incluir(s.media.srcLow); // o modo VR usa sempre a versão leve
    if (s.media.thumb) for (const largura of [640, 400, 220]) incluir(thumbUrl(s.media.thumb, largura));
    incluir(s.a11y?.audioDescription?.audio);
    if (s.ambientSound && !paisagemDe(s.ambientSound.src)) incluir(s.ambientSound.src);
    for (const h of s.hotspots ?? []) {
      incluir(h.card?.image);
      incluir(h.card?.audio);
    }
  }
  return [...lista].map(([url, essencial]) => ({ url, essencial }));
}

/** Arquivos enviados pelo editor levam um código do conteúdo no nome: nunca mudam no mesmo endereço. */
const nomeUnico = (url) => /-[0-9a-f]{10}\.\w+$/.test(url);

const lerJson = async (cache, chave) => (await (await caches.open(cache)).match(chave))?.json();

/** Ficha do download, ou null: { feitoEm, bytes, faltaram }. */
export async function baixado(id) {
  if (!suportado() || !(await caches.has(cacheDoTour(id)))) return null;
  return (await lerJson(cacheDoTour(id), fichaDoTour(id))) ?? null;
}

/** O tour publicado mudou depois do download? Sem rede, responde que não. */
export async function mudouDesdeODownload(id) {
  try {
    const cache = await caches.open(cacheDoTour(id));
    const [novo, antigo] = await Promise.all([fetch(tourUrl(id), { cache: 'reload' }), cache.match(tourUrl(id))]);
    return novo.ok && Boolean(antigo) && (await novo.text()) !== (await antigo.text());
  } catch {
    return false;
  }
}

/** Tamanho aproximado do download em bytes, a partir de uma amostra. null = não deu para saber. */
export async function estimarTamanho(tour, opcoes) {
  const lista = arquivosParaBaixar(tour, opcoes);
  let total = 0;
  for (const grupo of [lista.filter((x) => x.essencial), lista.filter((x) => !x.essencial)]) {
    if (!grupo.length) continue;
    const n = Math.min(5, grupo.length);
    const amostra = Array.from({ length: n }, (_, i) => grupo[Math.floor((i * grupo.length) / n)]);
    const tamanhos = await Promise.all(
      amostra.map(({ url }) => fetch(url, { method: 'HEAD' }).then((r) => (r.ok ? Number(r.headers.get('content-length')) : 0), () => 0)),
    );
    const validos = tamanhos.filter(Boolean);
    if (!validos.length) return null;
    total += (validos.reduce((a, b) => a + b, 0) / validos.length) * grupo.length;
  }
  return total;
}

const TENTATIVAS = 4;

/** Busca no servidor, sem usar o cache do navegador. Insiste se a rede piscar ou o servidor pedir calma (429 ou 5xx). */
async function buscar(url, opcoes = {}) {
  for (let tentativa = 1; ; tentativa++) {
    let r;
    try {
      r = await fetch(url, { cache: 'reload', ...opcoes });
      if (r.ok) return r;
    } catch (err) {
      if (opcoes.signal?.aborted || tentativa === TENTATIVAS) throw err;
    }
    const valeInsistir = !r || r.status === 429 || r.status >= 500;
    if (!valeInsistir || tentativa === TENTATIVAS) throw new Error(`HTTP ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 500 * 2 ** tentativa));
    opcoes.signal?.throwIfAborted();
  }
}

/** Baixa o código do player se a versão do site mudou. A página só troca depois que o resto chegou. */
export async function atualizarApp() {
  const lista = await buscar(VERSAO_APP);
  const { versao, arquivos } = await lista.clone().json();
  if ((await lerJson(CACHE_APP, VERSAO_APP))?.versao === versao) return;
  const cache = await caches.open(CACHE_APP);
  const novos = arquivos.map((a) => new URL(BASE + a, location.href).href);
  await Promise.all(novos.map(async (url) => (await cache.match(url)) ?? cache.put(url, await buscar(url))));
  await cache.put(`${BASE}player/`, await buscar(`${BASE}player/`));
  await cache.put(VERSAO_APP, lista);
  const manter = new Set([...novos, ...[`${BASE}player/`, VERSAO_APP].map((c) => new URL(c, location.href).href)]);
  for (const r of await cache.keys()) if (!manter.has(r.url)) await cache.delete(r);
}

const faltaEspaco = (err) => err?.name === 'QuotaExceededError';

/**
 * Baixa (ou atualiza) um tour. Pode ser interrompido e retomado: o que já chegou não é baixado de novo.
 * @param {(feitos: number, total: number, bytes: number) => void} progresso
 * @returns {Promise<{ faltaram: number }>} faltaram = itens secundários que não foi possível baixar
 */
export async function baixarTour(id, { vr = false, progresso = () => {}, sinal } = {}) {
  await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  await navigator.serviceWorker.ready;
  await atualizarApp();
  const respostaTour = await buscar(tourUrl(id), { signal: sinal });
  const lista = arquivosParaBaixar(await respostaTour.clone().json(), { vr });
  const cache = await caches.open(cacheDoTour(id));
  const atualizando = Boolean(await baixado(id));

  /** O que está no cache ainda serve? Só pergunta ao servidor numa atualização, e só se o nome não garante. */
  const aindaServe = async (url, resposta) => {
    if (!atualizando || nomeUnico(url)) return true;
    const etag = resposta.headers.get('etag');
    if (!etag) return false;
    return (await buscar(url, { method: 'HEAD', signal: sinal })).headers.get('etag') === etag;
  };

  let feitos = 0;
  let bytes = 0;
  let faltaram = 0;
  const fila = [...lista];
  const trabalhar = async () => {
    for (let item = fila.shift(); item; item = fila.shift()) {
      sinal?.throwIfAborted();
      const { url, essencial } = item;
      try {
        let r = await cache.match(url);
        if (!r || !(await aindaServe(url, r))) {
          await cache.put(url, await buscar(url, { signal: sinal }));
          r = await cache.match(url);
        }
        bytes += (await r.blob()).size;
      } catch (err) {
        if (sinal?.aborted || faltaEspaco(err)) throw err;
        if (essencial) throw new Error('Uma das fotos não pôde ser baixada.', { cause: err });
        faltaram++;
      }
      progresso(++feitos, lista.length, bytes);
    }
  };
  progresso(0, lista.length, 0);
  try {
    await Promise.all(Array.from({ length: PARALELOS }, trabalhar));
  } catch (err) {
    fila.length = 0; // os outros param no próximo arquivo
    if (faltaEspaco(err)) throw new Error('Não há espaço livre suficiente neste aparelho.', { cause: err });
    throw err;
  }
  // O tour.json e a ficha entram por último: sem eles, o tour não aparece como baixado.
  await cache.put(tourUrl(id), respostaTour);
  await cache.put(fichaDoTour(id), new Response(JSON.stringify({ feitoEm: Date.now(), bytes, faltaram })));
  const manter = new Set([...lista.map((x) => x.url), ...[tourUrl(id), fichaDoTour(id)].map((c) => new URL(c, location.href).href)]);
  for (const r of await cache.keys()) if (!manter.has(r.url)) await cache.delete(r);
  await navigator.storage?.persist?.(); // pede ao navegador para não apagar por falta de espaço
  return { faltaram };
}

/** Apaga o tour deste aparelho; no último, o player e o service worker vão junto. */
export async function apagarTourBaixado(id) {
  await caches.delete(cacheDoTour(id));
  if ((await caches.keys()).some((k) => k.startsWith(cacheDoTour('')))) return;
  await caches.delete(CACHE_APP);
  const registro = await navigator.serviceWorker.getRegistration(BASE);
  await registro?.unregister();
}
