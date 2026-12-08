/**
 * Estado do editor (Svelte 5, runes). Um único objeto reativo: o tour em edição e a seleção.
 * Toda mudança no tour é salva sozinha no navegador e entra no histórico de desfazer.
 */
import { salvarRascunho, lerRascunho, salvarArquivo, lerArquivo, PREFIXO_LOCAL, ehLocal } from '../shared/rascunho.js';
import { tourUrl } from '../shared/tour.js';
import { novoTour, prepararParaEdicao, limpar } from './modelo.js';
import { temToken, lerTourDoGithub, lerTourPorSha, shaNaMain, publicarTour } from '../shared/github.js';
import { mesclar3 } from './mesclar.js';

export const ed = $state({
  tour: null,
  cenaId: null,
  pontoId: null,
  aba: 'cena', // tour | cena | ponto
  posicionando: null, // null | 'navigation' | 'info' (próximo clique na 360° cria um ponto)
  salvoEm: null,
  carregando: true,
  aviso: '',
  github: temToken(), // há token neste navegador
});

// Versão publicada (sha do tour.json na main) da qual o rascunho partiu, para avisar se a main mudou.
const CHAVE_BASE = 'imersalab-editor-base';
const lerBase = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_BASE)) ?? null;
  } catch {
    return null;
  }
};
const gravarBase = (b) => (b ? localStorage.setItem(CHAVE_BASE, JSON.stringify(b)) : localStorage.removeItem(CHAVE_BASE));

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
  const params = new URLSearchParams(location.search);
  const pedido = params.get('tour');
  const cenaPedida = params.get('scene');
  try {
    const r = await lerRascunho();
    if (r?.tour && (!pedido || r.tour.tour?.id === pedido)) {
      abrirTour(r.tour, `Rascunho recuperado deste navegador (salvo em ${new Date(r.salvoEm).toLocaleString('pt-BR')}).`);
    } else if (pedido && /^[a-z0-9-]+$/.test(pedido)) {
      await abrirDoSite(pedido);
    } else {
      // Sem rascunho: abre o tour de exemplo (o uso mais comum é editar o Campus Ceres).
      await abrirDoSite('campus-ceres');
    }
  } catch (err) {
    console.error(err);
    abrirTour(novoTour(), `Não foi possível abrir o tour (${err.message}); comecei um tour em branco.`);
  }
  if (cenaPedida && ed.tour.scenes.some((s) => s.id === cenaPedida)) {
    ed.cenaId = cenaPedida;
    ed.aba = 'cena';
  }
  ed.carregando = false;
}

/** Abre um tour publicado: direto da main pelo GitHub quando há token (mais atual), senão do site. */
export async function abrirDoSite(id) {
  if (temToken()) {
    const r = await lerTourDoGithub(id, 'main');
    if (!r) throw new Error(`O tour "${id}" não existe na main do repositório.`);
    abrirTour(r.tour, `Tour "${id}" aberto da versão publicada (main do GitHub). Para publicar as mudanças, use GitHub > Publicar.`);
    gravarBase({ id, sha: r.sha });
    return;
  }
  const res = await fetch(tourUrl(id), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Não foi possível baixar o tour (${res.status}).`);
  abrirTour(await res.json(), `Tour "${id}" aberto a partir do site. As mudanças ficam só neste navegador até você exportar.`);
  gravarBase(null);
}

async function resumoHash(tour) {
  const dados = new TextEncoder().encode(JSON.stringify(tour));
  const h = await crypto.subtle.digest('SHA-256', dados);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Publica pelo GitHub (abre ou atualiza um PR).
 * confirmar(texto) é chamado quando a main mudou depois que o rascunho foi aberto.
 */
export async function publicar(confirmar, resumo = '') {
  let tour = limpar($state.snapshot(ed.tour));
  const id = tour.tour.id;
  const base = lerBase();
  const atual = await shaNaMain(id);
  let mainMudou = atual && base?.id === id && base.sha !== atual;
  if (mainMudou && base.publicado) {
    // A main mudou porque o PR deste editor foi integrado? Então não há o que perder.
    const r = await lerTourDoGithub(id, 'main');
    if ((await resumoHash(r.tour)) === base.publicado) mainMudou = false;
  }
  if (mainMudou) {
    // Mescla: o que mudou só na main (ex.: a licença ou pontos de outro PR) é mantido;
    // o rascunho só leva o que ele próprio alterou desde que foi aberto.
    const [antes, agora] = await Promise.all([lerTourPorSha(base.sha), lerTourDoGithub(id, 'main')]);
    if (antes && agora) {
      const { valor, conflitos } = mesclar3(limpar(antes), tour, limpar(agora.tour));
      if (conflitos.length) {
        const lista = conflitos.slice(0, 8).join('\n• ');
        const ok = await confirmar(`O tour publicado mudou depois que você abriu este rascunho. Juntei as duas versões, mas estes campos foram alterados nos dois lados e vai valer o seu rascunho:\n• ${lista}${conflitos.length > 8 ? `\n(e mais ${conflitos.length - 8})` : ''}\n\nContinuar?`);
        if (!ok) return null;
      }
      tour = valor;
      ed.tour = prepararParaEdicao(structuredClone(valor));
    } else {
      const ok = await confirmar('O tour publicado mudou no GitHub depois que você abriu este rascunho, e não consegui ler a versão de origem para juntar as mudanças. Publicar agora pode desfazer o que mudou na main. Continuar?');
      if (!ok) return null;
    }
  }
  if (atual && base?.id !== id) {
    const ok = await confirmar(`Este rascunho não foi aberto da versão publicada de "${id}". Publicar substitui o tour.json inteiro. Continuar?`);
    if (!ok) return null;
  }
  const r = await publicarTour(tour, { resumo });
  gravarBase({ id, sha: atual, publicado: await resumoHash(tour) });
  return r;
}

export async function abrirArquivo(file) {
  const tour = JSON.parse(await file.text());
  abrirTour(tour, `Arquivo ${file.name} importado.`);
  gravarBase(null);
}

export function abrirNovo() {
  gravarBase(null);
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
