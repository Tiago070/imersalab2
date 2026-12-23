/**
 * Rascunhos do editor guardados no próprio navegador (IndexedDB).
 * O editor grava aqui o tour em edição e as fotos novas, um rascunho por tour; o player lê daqui na pré-visualização
 * (player/?rascunho=<chave>). Nada sai do computador da pessoa até ela exportar.
 *
 * Fotos novas ficam no tour.json como "local:<caminho>" até serem enviadas ao R2
 * pelo scripts/migrar-r2.mjs.
 */

import { PAINEL } from './painel.js';

// No painel, cada pessoa tem o próprio banco: num computador dividido, uma não vê os rascunhos da outra.
const nomeDoBanco = () => (PAINEL ? `imersalab-editor-${localStorage.getItem('imersalab-pessoa')}` : 'imersalab-editor');
const VERSAO = 1;
export const PREFIXO_LOCAL = 'local:';
export const ehLocal = (url) => typeof url === 'string' && url.startsWith(PREFIXO_LOCAL);

let conexao;
function abrir() {
  conexao ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(nomeDoBanco(), VERSAO);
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

/** Chave nova para um rascunho. O id do tour não serve: ele pode mudar durante a edição. */
export const novaChave = () => `r-${crypto.randomUUID().slice(0, 8)}`;

/**
 * Grava um rascunho. `base` diz de qual versão publicada ele partiu ({ id, sha, publicado, pr })
 * ou null para um tour que ainda não foi publicado.
 */
export const salvarRascunho = (chave, tour, base = null) =>
  operar('rascunho', 'readwrite', (s) => s.put({ tour, base, salvoEm: Date.now() }, chave));

/** Até dez/2026 havia um só rascunho por navegador, na chave "atual". Passa para o formato novo. */
async function migrarRascunhoUnico() {
  const antigo = await operar('rascunho', 'readonly', (s) => s.get('atual'));
  if (!antigo?.tour) return;
  let base = null;
  try {
    base = JSON.parse(localStorage.getItem('imersalab-editor-base'));
  } catch {}
  const chave = novaChave();
  // Na mesma transação: com duas abas abertas, nem perde nem duplica o rascunho.
  await operar('rascunho', 'readwrite', (s) => {
    const req = s.get('atual');
    req.onsuccess = () => {
      if (!req.result) return;
      s.put({ ...req.result, base }, chave);
      s.delete('atual');
    };
    return req;
  });
  localStorage.removeItem('imersalab-editor-base');
}

/** Rascunhos deste navegador, do mais recente para o mais antigo: [{ chave, tour, base, salvoEm }]. */
export async function listarRascunhos() {
  await migrarRascunhoUnico();
  const lista = [];
  await operar('rascunho', 'readonly', (s) => {
    const req = s.openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      if (c.value?.tour) lista.push({ chave: c.key, ...c.value });
      c.continue();
    };
    return req;
  });
  return lista.sort((a, b) => b.salvoEm - a.salvoEm);
}

export const lerRascunho = async (chave) => (await listarRascunhos()).find((r) => r.chave === chave) ?? null;

export const salvarArquivo = (chave, blob) => operar('arquivos', 'readwrite', (s) => s.put(blob, chave));
export const lerArquivo = (chave) => operar('arquivos', 'readonly', (s) => s.get(chave));
export const listarChaves = () => operar('arquivos', 'readonly', (s) => s.getAllKeys());
export const apagarArquivo = (chave) => operar('arquivos', 'readwrite', (s) => s.delete(chave));

/** Apaga um rascunho e as fotos dele que nenhum outro rascunho usa. */
export async function apagarRascunho(chave) {
  const todos = await listarRascunhos();
  const alvo = todos.find((r) => r.chave === chave);
  if (!alvo) return;
  await operar('rascunho', 'readwrite', (s) => s.delete(chave));
  const emUso = new Set(todos.filter((r) => r !== alvo).flatMap((r) => [...urlsLocais(r.tour)]));
  for (const foto of urlsLocais(alvo.tour)) if (!emUso.has(foto)) await apagarArquivo(foto);
}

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

/** Tour de um rascunho já pronto para o player (ou erro legível). Sem chave, ou com "1", o mais recente. */
export async function carregarRascunhoParaPlayer(chave) {
  const todos = await listarRascunhos();
  const r = !chave || chave === '1' ? todos[0] : todos.find((x) => x.chave === chave);
  if (!r) throw new Error('Este rascunho não está neste navegador.');
  return resolverLocais(r.tour);
}
