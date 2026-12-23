/**
 * Estado do editor (Svelte 5, runes). Um único objeto reativo: o tour em edição e a seleção.
 * Cada tour tem o próprio rascunho no navegador; toda mudança é salva sozinha e entra no histórico.
 */
import { unzipSync, strFromU8 } from 'fflate';
import {
  salvarRascunho, listarRascunhos, lerRascunho, apagarRascunho, novaChave, salvarArquivo, lerArquivo, urlsLocais, PREFIXO_LOCAL, ehLocal,
} from '../shared/rascunho.js';
import { tourUrl } from '../shared/tour.js';
import { IDS_RESERVADOS } from '../shared/integrity.js';
import { novoTour, novaCena, prepararParaEdicao, limpar } from './modelo.js';
import { temToken, lerTourDoGithub, lerTourPorSha, shaNaMain, publicarTour, listarToursDoGithub, prsDoEditor, ehBranchDoTour } from '../shared/github.js';
import { PAINEL, sessao, pedir } from '../shared/painel.js';
import { medirFoto, vistaDa360 } from './fotos.js';
import { mesclar3 } from './mesclar.js';

export const ed = $state({
  tour: null, // null = tela "Meus tours"
  chave: null, // chave do rascunho no navegador
  base: null, // de onde o rascunho partiu: { id, sha, publicado, pr } (repositório) ou { id, servidor, revisao, gravado } (painel)
  cenaId: null,
  pontoId: null,
  aba: 'cena', // tour | pagina | roteiros | cena | ponto
  posicionando: null, // null | 'navigation' | 'info' (próximo clique na 360° cria um ponto)
  destinoNovo: null, // cena a que o ponto em posicionamento vai levar, quando já se sabe
  revisando: false, // fila de revisão aberta no lugar das três colunas
  avisosIA: {}, // o que a IA pediu para conferir: { [cenaId]: { alertas, duvidas } }
  salvoEm: null,
  carregando: true,
  aviso: '',
  github: temToken(), // há token neste navegador
});

const gravar = () => salvarRascunho(ed.chave, $state.snapshot(ed.tour), $state.snapshot(ed.base));

export const cenaAtual = () => ed.tour?.scenes.find((s) => s.id === ed.cenaId) ?? null;
export const pontoAtual = () => cenaAtual()?.hotspots?.find((h) => h.id === ed.pontoId) ?? null;

// ------------------------------------------------------------------ histórico

const passado = [];
const futuro = [];
let ultimo = null;
let aplicandoHistorico = false;

/**
 * Chamado (com atraso) quando o tour muda: grava no navegador e empilha o estado anterior.
 * Só abrir um tour publicado não cria rascunho: ele nasce na primeira mudança.
 */
export async function registrarMudanca(json, chave = ed.chave) {
  if (json === ultimo || chave !== ed.chave) return;
  if (!aplicandoHistorico) {
    passado.push(ultimo);
    if (passado.length > 80) passado.shift();
    futuro.length = 0;
  }
  aplicandoHistorico = false;
  ultimo = json;
  historico.podeDesfazer = passado.length > 0;
  historico.podeRefazer = futuro.length > 0;
  await salvarRascunho(chave, JSON.parse(json), $state.snapshot(ed.base));
  if (chave === ed.chave) ed.salvoEm = new Date();
}

/** Grava já o que estiver pendente (antes de sair do tour ou abrir a prévia). */
export async function salvarAgora({ sempre = false } = {}) {
  if (!ed.tour) return;
  await registrarMudanca(JSON.stringify(ed.tour));
  if (sempre) await gravar();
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

// ------------------------------------------------------------------ avisos da IA

// Ficam fora do tour.json: são lembretes para quem revisa, não conteúdo do tour.
const chaveAvisos = (chave) => `imersalab-avisos-ia:${chave}`;
function lerAvisosIA(chave) {
  try {
    return JSON.parse(localStorage.getItem(chaveAvisos(chave))) ?? {};
  } catch {
    return {};
  }
}
/** Guarda (ou, sem `aviso`, apaga) os lembretes de uma cena. */
export function guardarAvisoIA(cenaId, aviso = null) {
  if (aviso && (aviso.alertas.length || aviso.duvidas.length)) ed.avisosIA[cenaId] = { alertas: aviso.alertas, duvidas: aviso.duvidas };
  else delete ed.avisosIA[cenaId];
  try {
    if (Object.keys(ed.avisosIA).length) localStorage.setItem(chaveAvisos(ed.chave), JSON.stringify(ed.avisosIA));
    else localStorage.removeItem(chaveAvisos(ed.chave));
  } catch {} // sem espaço: os lembretes valem até fechar a página
}

// ------------------------------------------------------------------ abrir

function abrirTour(tour, { aviso = '', chave = novaChave(), base = null, salvoEm = null } = {}) {
  if (tour?.format !== 'imersalab-tour' || !Array.isArray(tour.scenes) || !tour.tour || !Array.isArray(tour.categories)) {
    throw new Error('Este arquivo não é um tour do ImersaLab (falta "format": "imersalab-tour").');
  }
  passado.length = 0;
  futuro.length = 0;
  historico.podeDesfazer = false;
  historico.podeRefazer = false;
  aplicandoHistorico = false;
  const pronto = prepararParaEdicao(tour);
  ultimo = JSON.stringify(pronto);
  ed.chave = chave;
  ed.base = base;
  ed.salvoEm = salvoEm ? new Date(salvoEm) : null;
  ed.tour = pronto;
  ed.cenaId = tour.scenes.some((s) => s.id === tour.tour.startScene) ? tour.tour.startScene : tour.scenes[0]?.id ?? null;
  ed.pontoId = null;
  ed.posicionando = null;
  ed.revisando = false;
  ed.avisosIA = lerAvisosIA(chave);
  ed.aba = ed.cenaId ? 'cena' : 'tour';
  ed.aviso = aviso;
  // O endereço acompanha o tour aberto: recarregar a página volta para ele.
  marcarEndereco(salvoEm || !base ? { rascunho: chave } : { tour: base.id });
}

function marcarEndereco(params) {
  const q = new URLSearchParams(params).toString();
  history.replaceState(null, '', location.pathname + (q ? `?${q}` : ''));
}

export async function iniciar() {
  const params = new URLSearchParams(location.search);
  const cenaPedida = params.get('scene');
  try {
    if (params.get('rascunho')) await abrirRascunho(params.get('rascunho'));
    else if (/^[a-z0-9-]+$/.test(params.get('tour') ?? '')) await abrirPublicado(params.get('tour'));
  } catch (err) {
    console.error(err);
    ed.tour = null;
    ed.aviso = err.message;
  }
  if (cenaPedida && ed.tour?.scenes.some((s) => s.id === cenaPedida)) {
    ed.cenaId = cenaPedida;
    ed.aba = 'cena';
  }
  if (!ed.tour) marcarEndereco({});
  ed.carregando = false;
}

/** Volta para "Meus tours", com o tour atual salvo. */
export async function irParaLista() {
  await salvarAgora();
  ed.tour = null;
  ed.chave = null;
  ed.base = null;
  ed.aviso = '';
  marcarEndereco({});
}

// ------------------------------------------------------------------ meus tours

async function indiceDoSite() {
  const res = await fetch(`${import.meta.env.BASE_URL}tours/index.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Não foi possível ler a lista de tours do site (${res.status}).`);
  return res.json();
}

/**
 * Tours publicados e rascunhos deste navegador, juntos.
 * Cada item: { id, titulo, instituicao, cenas, capa, noSite, naMain, paginaPropria, pr, rascunho }
 * Uma falha de rede não esconde os rascunhos: volta em `falhas`.
 */
export async function listarTours() {
  const falhas = [];
  const tentar = (p, padrao) => p.catch((err) => (falhas.push(err.message), padrao));
  const [indice, rascunhos, doServidor, naMain, prs] = await Promise.all([
    // Os tours do repositório só o administrador do painel pode editar.
    PAINEL && sessao.papel !== 'admin' ? [] : tentar(indiceDoSite(), []),
    listarRascunhos(),
    PAINEL ? tentar(pedir('/api/tours'), []) : [],
    temToken() ? tentar(listarToursDoGithub(), []) : [],
    temToken() ? tentar(prsDoEditor(), []) : [],
  ]);
  const publicados = new Map(
    indice.map((t) => [t.id, { id: t.id, titulo: t.title, instituicao: t.institution, cenas: t.scenes, capa: t.cover, paginaPropria: t.paginaPropria, noSite: true }]),
  );
  for (const id of naMain) if (!publicados.has(id)) publicados.set(id, { id, titulo: id, instituicao: '', cenas: null, capa: '', noSite: false });
  for (const t of doServidor) {
    publicados.set(t.id, { ...t, servidor: true, noSite: Boolean(t.versao), dono: t.dono.id === sessao.id ? '' : t.dono.nome });
  }
  const lista = [];
  const comRascunho = new Set();
  for (const r of rascunhos) {
    const { tour, scenes } = r.tour;
    // Só o rascunho mais recente ocupa o lugar do tour publicado; cópias antigas aparecem à parte.
    const pub = comRascunho.has(tour.id) ? null : publicados.get(tour.id);
    if (pub) comRascunho.add(tour.id);
    const inicial = scenes.find((s) => s.id === tour.startScene) ?? scenes[0];
    lista.push({
      ...pub,
      id: tour.id,
      titulo: tour.title || 'Tour sem título',
      instituicao: tour.institution,
      cenas: scenes.length,
      noSite: Boolean(pub?.noSite),
      naMain: Boolean(pub),
      capa: tour.page?.cover || inicial?.media.thumb || inicial?.media.src || '',
      rascunho: { chave: r.chave, salvoEm: r.salvoEm },
    });
  }
  for (const p of publicados.values()) if (!comRascunho.has(p.id)) lista.push({ ...p, naMain: true });
  for (const t of lista) {
    const pr = prs.find((p) => ehBranchDoTour(p.head.ref, t.id));
    if (pr) t.pr = { numero: pr.number, url: pr.html_url };
  }
  return { lista, falhas };
}

export async function excluirRascunho(chave) {
  localStorage.removeItem(chaveAvisos(chave));
  await apagarRascunho(chave);
}

/** Abre um rascunho deste navegador. */
export async function abrirRascunho(chave) {
  const r = chave === '1' ? (await listarRascunhos())[0] : await lerRascunho(chave);
  if (!r) throw new Error('Este rascunho não está neste navegador.');
  // Já publicado e sem mudanças desde então: se a main andou, o rascunho só atrapalha.
  if (r.base?.publicado && temToken() && (await resumoHash(limpar(r.tour))) === r.base.publicado) {
    const sha = await shaNaMain(r.base.id).catch(() => null);
    if (sha && sha !== r.base.sha) {
      await abrirDoSite(r.base.id);
      await apagarRascunho(r.chave);
      return;
    }
  }
  // O mesmo no painel: sem mudanças desde a última gravação, vale o que está no servidor.
  if (PAINEL && r.base?.servidor && r.base.gravado === (await resumoHash(limpar(r.tour)))) {
    const t = await pedir(`/api/tours/${r.base.id}`, { aceitar404: true }).catch(() => null);
    if (t && t.revisao !== r.base.revisao) {
      await abrirDoServidor(t);
      await apagarRascunho(r.chave);
      return;
    }
  }
  abrirTour(r.tour, { chave: r.chave, base: r.base ?? null, salvoEm: r.salvoEm });
}

async function abrirDoServidor(t) {
  abrirTour(t.tour, { base: { id: t.id, servidor: true, revisao: t.revisao, ...(t.versao && { publicado: 'sim' }) } });
}

/** Abre um tour pelo id: continua o rascunho dele, se houver, ou parte da versão publicada. */
export async function abrirPublicado(id) {
  const r = (await listarRascunhos()).find((x) => x.tour.tour.id === id);
  if (r) await abrirRascunho(r.chave);
  else await abrirDoSite(id);
}

/** Abre a versão publicada: direto da main pelo GitHub quando há token (mais atual), senão do site. */
export async function abrirDoSite(id) {
  const doPainel = PAINEL && (await pedir(`/api/tours/${id}`, { aceitar404: true }));
  if (doPainel) return abrirDoServidor(doPainel);
  if (temToken()) {
    const r = await lerTourDoGithub(id, 'main');
    if (!r) throw new Error(`O tour "${id}" não existe na main do repositório.`);
    abrirTour(r.tour, { base: { id, sha: r.sha } });
    return;
  }
  const res = await fetch(tourUrl(id), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Não foi possível baixar o tour (${res.status}).`);
  const bytes = await res.arrayBuffer();
  abrirTour(JSON.parse(new TextDecoder().decode(bytes)), { base: { id, sha: await shaDoBlob(bytes) }, aviso: 'As mudanças ficam só neste navegador até você publicar ou exportar.' });
}

/** O mesmo sha que o Git dá ao arquivo: permite mesclar com a main mesmo tendo aberto pelo site. */
async function shaDoBlob(bytes) {
  const cabecalho = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
  const h = await crypto.subtle.digest('SHA-1', await new Blob([cabecalho, bytes]).arrayBuffer());
  return emHex(h);
}
const emHex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Descarta o rascunho aberto e volta à versão publicada. */
export async function voltarAoPublicado() {
  const { chave } = ed;
  await abrirDoSite(ed.base.id);
  await apagarRascunho(chave);
}

/** Por que um identificador não serve para um tour novo ('' quando serve). */
export function problemaNoId(id, usados) {
  if (IDS_RESERVADOS.includes(id)) return 'Este endereço é reservado pelo site.';
  if (usados.has(id)) return 'Já existe um tour com este endereço.';
  return '';
}

export const tituloDoArquivo = (nome) => {
  const t = nome.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : 'Nova cena';
};

/** Cria uma cena por foto. Devolve os ids e os nomes dos arquivos que não parecem 360° ou não abriram. */
export async function criarCenas(tour, arquivos, progresso = () => {}) {
  const eraVazio = !tour.scenes.length;
  const ids = [];
  const fora = [];
  const ilegiveis = [];
  for (const [i, f] of arquivos.entries()) {
    progresso(`Lendo foto ${i + 1} de ${arquivos.length}…`);
    let medida;
    try {
      medida = await medirFoto(f);
    } catch {
      ilegiveis.push(f.name);
      continue;
    }
    if (!medida.ok360) fora.push(f.name);
    const c = novaCena(tour, { titulo: tituloDoArquivo(f.name), src: await guardarFoto(f) });
    tour.scenes.push(c);
    ids.push(c.id);
  }
  if (!tour.tour.startScene && tour.scenes[0]) tour.tour.startScene = tour.scenes[0].id;
  // Um tour novo já ganha uma capa de página apresentável; dá para trocar na aba Página.
  if (eraVazio && tour.scenes[0] && !tour.tour.page?.cover) {
    progresso('Criando a capa da página…');
    await definirCapa(tour, tour.scenes[0], {});
  }
  return { ids, fora, ilegiveis };
}

/** Texto sobre fotos com problema, ou ''. */
export function avisoDasFotos({ fora, ilegiveis }) {
  const p = [];
  if (fora.length) p.push(`Não parecem 360° completas (largura = 2x altura) e podem aparecer distorcidas: ${fora.join(', ')}.`);
  if (ilegiveis.length) p.push(`Não consegui abrir: ${ilegiveis.join(', ')}.`);
  return p.join(' ');
}

/** Guarda como capa da página a direção indicada de uma foto 360°. */
export async function definirCapa(tour, cena, vista) {
  const bmp = await createImageBitmap(await fotoDaCena(cena));
  const blob = await vistaDa360(bmp, vista);
  bmp.close?.();
  tour.tour.page ??= {};
  tour.tour.page.cover = await guardarFoto(new File([blob], 'capa.jpg', { type: 'image/jpeg' }));
}

/**
 * Cria o tour do assistente "Novo tour" e abre no editor.
 * @param {{ id, titulo, instituicao, fotos: File[], logo: File|null, cor, destaque, intro }} dados
 */
export async function criarTour(dados, progresso) {
  const tour = novoTour(dados);
  if (dados.cor || dados.destaque) tour.tour.brand = { color: dados.cor, accent: dados.destaque };
  tour.tour.page = { intro: dados.intro ?? '' };
  const r = await criarCenas(tour, dados.fotos ?? [], progresso);
  if (dados.logo) tour.tour.logo = await guardarFoto(dados.logo);
  abrirTour(tour, { aviso: avisoDasFotos(r) });
  await salvarAgora({ sempre: true });
  navigator.storage?.persist?.(); // pede ao navegador para não apagar o rascunho por falta de espaço
}

export async function resumoHash(tour) {
  const dados = new TextEncoder().encode(JSON.stringify(tour));
  return emHex(await crypto.subtle.digest('SHA-256', dados));
}

/**
 * Publica pelo GitHub (abre ou atualiza um PR).
 * confirmar(texto) é chamado quando a main mudou depois que o rascunho foi aberto.
 */
export async function publicar(confirmar, resumo = '') {
  let tour = limpar($state.snapshot(ed.tour));
  const id = tour.tour.id;
  const base = $state.snapshot(ed.base);
  const atual = await shaNaMain(id);
  // De que versão da main o rascunho partiu. Num tour novo, depois do primeiro PR, é a que ele publicou.
  const partiuDe = base?.id === id ? base.sha ?? base.shaPublicado : null;
  if (atual && !partiuDe) {
    const ok = await confirmar(`Já existe um tour publicado em "${id}" e este rascunho não foi aberto a partir dele. Publicar substitui o tour inteiro. Continuar?`);
    if (!ok) return null;
  }
  let mainMudou = atual && partiuDe && partiuDe !== atual;
  if (mainMudou && base.publicado) {
    // A main mudou porque o PR deste editor foi integrado? Então não há o que perder.
    const r = await lerTourDoGithub(id, 'main');
    if ((await resumoHash(r.tour)) === base.publicado) mainMudou = false;
  }
  if (mainMudou) {
    // Mescla: o que mudou só na main (ex.: a licença ou pontos de outro PR) é mantido;
    // o rascunho só leva o que ele próprio alterou desde que foi aberto.
    const [antes, agora] = await Promise.all([lerTourPorSha(partiuDe), lerTourDoGithub(id, 'main')]);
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
  const r = await publicarTour(tour, { resumo });
  ed.base = { id, sha: atual, shaPublicado: r.sha, publicado: await resumoHash(tour), pr: r.numero };
  await salvarAgora({ sempre: true });
  return r;
}

/** Importa um tour.json ou o pacote .zip do editor (com as fotos) como um rascunho novo. */
export async function abrirArquivo(file) {
  let tour;
  const faltando = [];
  if (/\.zip$/i.test(file.name)) {
    const arquivos = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const caminho = Object.keys(arquivos).find((n) => /^public\/tours\/[a-z0-9-]+\/tour\.json$/.test(n));
    if (!caminho) throw new Error('Este .zip não é um pacote exportado pelo editor (falta o tour.json).');
    tour = JSON.parse(strFromU8(arquivos[caminho]));
    const novas = new Map();
    for (const chave of urlsLocais(tour)) {
      const nome = `midia/${tour.tour.id}/${chave.slice(PREFIXO_LOCAL.length)}`;
      if (!arquivos[nome]) faltando.push(nome);
      else novas.set(chave, await guardarFoto(new File([arquivos[nome]], /\.\w+$/.test(nome) ? nome : `${nome}.jpg`)));
    }
    tour = JSON.parse(JSON.stringify(tour), (_, v) => (typeof v === 'string' && novas.has(v) ? novas.get(v) : v));
  } else {
    try {
      tour = JSON.parse(await file.text());
    } catch {
      throw new Error(`${file.name} não é um arquivo JSON válido.`);
    }
  }
  abrirTour(tour, { aviso: `${file.name} importado.${faltando.length ? ` Fotos que faltam no pacote: ${faltando.length}.` : ''}` });
  await salvarAgora({ sempre: true });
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

const miniaturas = new Map();
let filaMiniaturas = Promise.resolve();

/** Miniatura de uma foto "local:" para as listas; uma por vez, porque abrir uma 360° em 8K é pesado. */
export function miniatura(chave) {
  if (!miniaturas.has(chave)) {
    const feita = filaMiniaturas.then(async () => {
      const blob = await lerArquivo(chave);
      if (!blob) return null;
      const bmp = await createImageBitmap(blob, { resizeWidth: 480, resizeQuality: 'medium' });
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 150;
      // Fotos 2:1 mostram o centro; capas e logos já vêm enquadradas.
      const h = Math.min(bmp.height, bmp.width * 0.625);
      const w = h * 1.6;
      c.getContext('2d').drawImage(bmp, (bmp.width - w) / 2, (bmp.height - h) / 2, w, h, 0, 0, 240, 150);
      bmp.close();
      return c.toDataURL('image/jpeg', 0.7);
    });
    miniaturas.set(chave, feita.catch(() => null));
    filaMiniaturas = miniaturas.get(chave);
  }
  return miniaturas.get(chave);
}

/** O conteúdo da foto de uma cena, na versão leve quando houver. */
export async function fotoDaCena(cena) {
  const url = await urlVisivel(cena.media.srcLow ?? cena.media.src);
  if (!url) throw new Error('A foto desta cena não está neste navegador.');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Não consegui baixar a foto (${res.status}).`);
  return res.blob();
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
