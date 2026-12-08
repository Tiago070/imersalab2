/**
 * Estado do editor (Svelte 5, runes). Um único objeto reativo: o tour em edição e a seleção.
 * Toda mudança no tour é salva sozinha no navegador e entra no histórico de desfazer.
 */
import { salvarRascunho, lerRascunho, salvarArquivo, lerArquivo, PREFIXO_LOCAL, ehLocal } from '../shared/rascunho.js';
import { tourUrl } from '../shared/tour.js';
import { novoTour, prepararParaEdicao } from './modelo.js';

export const ed = $state({
  tour: null,
  cenaId: null,
  pontoId: null,
  aba: 'cena', // tour | cena | ponto
  posicionando: null, // null | 'navigation' | 'info' (próximo clique na 360° cria um ponto)
  salvoEm: null,
  carregando: true,
  aviso: '',
});

export const cenaAtual = () => ed.tour?.scenes.find((s) => s.id === ed.cenaId) ?? null;
export const pontoAtual = () => cenaAtual()?.hotspots?.find((h) => h.id === ed.pontoId) ?? null;

// ------------------------------------------------------------------ histórico

const passado = [];
const futuro = [];
let ultimo = null;
let aplicandoHistorico = false;

/** Chamado (com atraso) quando o tour muda: grava no navegador e empilha o estado anterior. */
export async function registrarMudanca(json) {
  if (json === ultimo) return;
  if (ultimo !== null && !aplicandoHistorico) {
    passado.push(ultimo);
    if (passado.length > 80) passado.shift();
    futuro.length = 0;
  }
  aplicandoHistorico = false;
  ultimo = json;
  historico.podeDesfazer = passado.length > 0;
  historico.podeRefazer = futuro.length > 0;
  await salvarRascunho(JSON.parse(json));
  ed.salvoEm = new Date();
}

export const historico = $state({ podeDesfazer: false, podeRefazer: false });

function aplicar(json) {
  aplicandoHistorico = true;
  ed.tour = JSON.parse(json);
  if (!cenaAtual()) ed.cenaId = ed.tour.scenes[0]?.id ?? null;
  if (!pontoAtual()) ed.pontoId = null;
}

export function desfazer() {
  if (!passado.length) return;
  futuro.push(ultimo);
  aplicar(passado.pop());
}
export function refazer() {
  if (!futuro.length) return;
  passado.push(ultimo);
  aplicar(futuro.pop());
}

// ------------------------------------------------------------------ abrir

function abrirTour(tour, aviso = '') {
  if (tour?.format !== 'imersalab-tour' || !Array.isArray(tour.scenes)) {
    throw new Error('Este arquivo não é um tour do ImersaLab (falta "format": "imersalab-tour").');
  }
  passado.length = 0;
  futuro.length = 0;
  ultimo = null;
  ed.tour = prepararParaEdicao(tour);
  ed.cenaId = tour.tour.startScene && tour.scenes.some((s) => s.id === tour.tour.startScene) ? tour.tour.startScene : tour.scenes[0]?.id ?? null;
  ed.pontoId = null;
  ed.aba = ed.cenaId ? 'cena' : 'tour';
  ed.aviso = aviso;
}

export async function iniciar() {
  try {
    const r = await lerRascunho();
    if (r?.tour) {
      abrirTour(r.tour, `Rascunho recuperado deste navegador (salvo em ${new Date(r.salvoEm).toLocaleString('pt-BR')}).`);
    } else {
      abrirTour(novoTour());
    }
  } catch (err) {
    console.error(err);
    abrirTour(novoTour(), 'Não foi possível ler o rascunho salvo; comecei um tour em branco.');
  }
  ed.carregando = false;
}

export async function abrirDoSite(id) {
  const res = await fetch(tourUrl(id), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Não foi possível baixar o tour (${res.status}).`);
  abrirTour(await res.json(), `Tour "${id}" aberto a partir do site. As mudanças ficam só neste navegador até você exportar.`);
}

export async function abrirArquivo(file) {
  const tour = JSON.parse(await file.text());
  abrirTour(tour, `Arquivo ${file.name} importado.`);
}

export function abrirNovo() {
  abrirTour(novoTour(), 'Tour em branco. Comece pelos dados do tour e depois adicione as cenas.');
}

// ------------------------------------------------------------------ arquivos locais

const urlsDeObjeto = new Map();

/** Guarda uma foto escolhida no computador e devolve a chave "local:" para pôr no tour. */
export async function guardarFoto(file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const chave = `${PREFIXO_LOCAL}${crypto.randomUUID().slice(0, 8)}.${ext}`;
  await salvarArquivo(chave, file);
  urlsDeObjeto.set(chave, URL.createObjectURL(file));
  return chave;
}

/** URL utilizável no navegador para um campo de mídia (resolve "local:"). */
export async function urlVisivel(url) {
  if (!ehLocal(url)) return url;
  if (!urlsDeObjeto.has(url)) {
    const blob = await lerArquivo(url);
    if (!blob) return null;
    urlsDeObjeto.set(url, URL.createObjectURL(blob));
  }
  return urlsDeObjeto.get(url);
}
