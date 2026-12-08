/**
 * Rascunho do editor guardado no próprio navegador (IndexedDB).
 * O editor grava aqui o tour em edição e as fotos novas; o player lê daqui na pré-visualização
 * (player/?rascunho=1). Nada sai do computador da pessoa até ela exportar.
 *
 * Fotos novas ficam no tour.json como "local:<caminho>" até serem enviadas ao R2
 * pelo scripts/migrar-r2.mjs.
 */

const DB = 'imersalab-editor';
const VERSAO = 1;
export const PREFIXO_LOCAL = 'local:';
export const ehLocal = (url) => typeof url === 'string' && url.startsWith(PREFIXO_LOCAL);

let conexao;
function abrir() {
  conexao ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSAO);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('rascunho');
      req.result.createObjectStore('arquivos');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return conexao;
}

async function operar(store, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, modo);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const salvarRascunho = (tour) =>
  operar('rascunho', 'readwrite', (s) => s.put({ tour, salvoEm: Date.now() }, 'atual'));
export const lerRascunho = () => operar('rascunho', 'readonly', (s) => s.get('atual'));
export const salvarArquivo = (chave, blob) => operar('arquivos', 'readwrite', (s) => s.put(blob, chave));
export const lerArquivo = (chave) => operar('arquivos', 'readonly', (s) => s.get(chave));
export const listarChaves = () => operar('arquivos', 'readonly', (s) => s.getAllKeys());
export const apagarArquivo = (chave) => operar('arquivos', 'readwrite', (s) => s.delete(chave));

/** Todas as URLs "local:" usadas num tour. */
export function urlsLocais(tour) {
  const achadas = new Set();
  const visitar = (v) => {
    if (ehLocal(v)) achadas.add(v);
    else if (Array.isArray(v)) v.forEach(visitar);
    else if (v && typeof v === 'object') Object.values(v).forEach(visitar);
  };
  visitar(tour);
  return achadas;
}

/**
 * Cópia do tour com cada "local:" trocado por uma URL de objeto (blob:) da foto guardada.
 * Usado pelo player na pré-visualização.
 */
export async function resolverLocais(tour) {
  const mapa = new Map();
  for (const chave of urlsLocais(tour)) {
    const blob = await lerArquivo(chave);
    if (blob) mapa.set(chave, URL.createObjectURL(blob));
  }
  return JSON.parse(JSON.stringify(tour), (_, v) => (ehLocal(v) && mapa.has(v) ? mapa.get(v) : v));
}

/** Tour do rascunho já pronto para o player (ou erro legível). */
export async function carregarRascunhoParaPlayer() {
  const r = await lerRascunho();
  if (!r?.tour) throw new Error('Nenhum rascunho do editor neste navegador.');
  return resolverLocais(r.tour);
}
