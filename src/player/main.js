import { Viewer } from '@photo-sphere-viewer/core';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '../styles/base.css';
import '../styles/player.css';

import { loadTour, indexTour, pickSrc, tourHomeUrl, angleDiff, directionWords, thumbUrl, arquivoDoTour } from '../shared/tour.js';
import { carregarRascunhoParaPlayer } from '../shared/rascunho.js';
import { initAnalytics } from '../shared/analytics.js';
import { speech, sonar, chime } from './senses.js';
import { ambiente } from './ambiente.js';
import { montarPainelOffline } from './painel-offline.js';
import { hotspotMarker, hotspotIconName, iconHtml } from './markers.js';
import { icon, hydrateIcons } from '../shared/icons.js';
import { linkExterno } from '../shared/link.js';

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
const tourId = params.get('tour') || 'campus-ceres';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('mode') === 'conforto';

const state = {
  tour: null,
  scene: null,
  audioMode: params.get('mode') === 'audio',
  route: null, // { route, index }
  filter: 'todas',
};

let viewer;
let markers;

// ---------------------------------------------------------------- utilidades
function announce(text) {
  const el = $('#anuncio');
  el.textContent = '';
  // Pequeno atraso para o leitor de tela perceber a mudança mesmo com texto repetido.
  setTimeout(() => (el.textContent = text), 60);
}

/** Aviso de erro na parte de baixo da tela; `repetir` mostra o botão "Tentar de novo". */
function showError(message, repetir) {
  const el = $('#erro');
  $('#erro-texto').textContent = message;
  $('#erro-repetir').hidden = !repetir;
  $('#erro-repetir').onclick = () => {
    hideError();
    repetir();
  };
  el.hidden = false;
}

function hideError() {
  $('#erro').hidden = true;
}

/** O tour não abriu: no lugar de botões que não funcionam, diz o que houve e oferece uma saída. */
function mostrarSemTour(err) {
  document.body.classList.add('sem-tour-aberto');
  const titulo = err.inexistente ? 'Tour não encontrado' : 'O tour não abriu';
  $('#cena-titulo').textContent = titulo;
  document.title = `${titulo} | ImersaLab`;
  $('#sem-tour-texto').textContent = err.message;
  $('#sem-tour-repetir').hidden = Boolean(err.inexistente);
  $('#sem-tour-repetir').addEventListener('click', () => location.reload());
  $('#sem-tour-inicio').href = import.meta.env.BASE_URL;
  $('#voltar-inicio').href = import.meta.env.BASE_URL;
  $('#sem-tour').hidden = false;
}

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

function currentYawDeg() {
  return toDeg(viewer.getPosition().yaw);
}

function setPressed(btn, on) {
  btn.setAttribute('aria-pressed', String(on));
  btn.classList.toggle('is-on', on);
}

// ---------------------------------------------------------------- viewer
function createViewer(scene) {
  viewer = new Viewer({
    container: $('#viewer'),
    panorama: pickSrc(scene.media),
    defaultYaw: toRad(scene.initialView?.yaw ?? 0),
    defaultPitch: toRad(scene.initialView?.pitch ?? 0),
    navbar: ['zoom', 'gyroscope', 'fullscreen'],
    keyboard: false,
    mousewheelCtrlKey: false,
    touchmoveTwoFingers: false,
    loadingTxt: 'Carregando a imagem 360°…',
    moveInertia: !reduceMotion,
    lang: {
      zoom: 'Zoom',
      zoomOut: 'Afastar',
      zoomIn: 'Aproximar',
      moveUp: 'Olhar para cima',
      moveDown: 'Olhar para baixo',
      moveLeft: 'Olhar para a esquerda',
      moveRight: 'Olhar para a direita',
      fullscreen: 'Tela cheia',
      loading: 'Carregando…',
      close: 'Fechar',
      twoFingers: 'Use dois dedos para navegar',
      ctrlZoom: 'Use Ctrl + rolagem para aproximar',
      loadError: 'Não foi possível carregar esta imagem 360°.',
      webglError: 'Seu navegador não tem suporte a WebGL.',
      gyroscope: 'Mover com o celular',
    },
    plugins: [
      [MarkersPlugin, { clickEventOnMarker: false, defaultHoverScale: false }],
      [GyroscopePlugin, { touchmove: true }],
    ],
  });
  markers = viewer.getPlugin(MarkersPlugin);
  markers.addEventListener('select-marker', ({ marker }) => activateHotspot(marker.data.hotspot));
  viewer.addEventListener('ready', hideLoadingCover, { once: true });
  // A primeira foto falhou: o visualizador não chega a ficar pronto, então só recarregar resolve.
  const primeiraFalhou = () => {
    hideLoadingCover();
    showError('Não foi possível carregar esta imagem 360°. Verifique sua conexão.', () => location.reload());
  };
  viewer.addEventListener('panorama-error', primeiraFalhou, { once: true });
  viewer.addEventListener('ready', () => viewer.removeEventListener('panorama-error', primeiraFalhou), { once: true });

  // Prévia dos pontos: a capa só é baixada quando o mouse passa ou o teclado foca o ponto.
  const loadPreview = (e) => {
    const img = e.target.closest?.('.hs--com-prev')?.querySelector('img[data-src]');
    if (img) {
      img.src = img.dataset.src;
      img.removeAttribute('data-src');
    }
  };
  $('#viewer').addEventListener('pointerover', (e) => e.pointerType === 'mouse' && loadPreview(e));
  $('#viewer').addEventListener('focusin', loadPreview);

  // Teclado: setas giram a vista quando o visualizador tem o foco.
  const container = $('#viewer');
  container.tabIndex = 0;
  container.setAttribute('aria-label', 'Imagem 360°. Use as setas para olhar em volta.');
  container.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 45 : 15;
    const pos = viewer.getPosition();
    const moves = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step / 2],
      ArrowDown: [0, -step / 2],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const yaw = toDeg(pos.yaw) + m[0];
    const pitch = Math.max(-85, Math.min(85, toDeg(pos.pitch) + m[1]));
    viewer.rotate({ yaw: toRad(yaw), pitch: toRad(pitch) });
    if (state.audioMode) describeFacing();
  });
}

async function goTo(sceneId) {
  const scene = state.tour.byId.get(sceneId);
  if (!scene) {
    showError(`O ambiente "${sceneId}" não existe neste tour.`);
    return;
  }
  hideError();
  state.scene = scene;
  updateSceneUi(scene);
  showLoadingCover(scene);
  if (!viewer) {
    createViewer(scene);
    viewer.addEventListener('ready', () => renderMarkers(scene), { once: true });
  } else {
    // Sem vista inicial definida, volta ao centro da foto (como o ThingLink);
    // senão a cena nova herdaria o ângulo da anterior (ex.: olhando para o chão depois da vista aérea).
    const position = { yaw: toRad(scene.initialView?.yaw ?? 0), pitch: toRad(scene.initialView?.pitch ?? 0) };
    try {
      await viewer.setPanorama(pickSrc(scene.media), {
        position,
        transition: reduceMotion ? false : { speed: 900, rotation: false, effect: 'fade' },
        showLoader: true,
      });
    } catch (err) {
      if (state.scene !== scene) return; // outra cena foi pedida no meio do carregamento
      hideLoadingCover();
      console.error(err);
      showError('Não foi possível carregar esta imagem 360°. Verifique sua conexão.', () => goTo(sceneId));
      return;
    }
    if (state.scene !== scene) return;
    hideLoadingCover();
    renderMarkers(scene);
  }
  const url = new URL(location.href);
  url.searchParams.set('scene', scene.id);
  history.replaceState(null, '', url);
  if (state.audioMode) {
    chime();
    describeScene();
  } else {
    announce(`${scene.title}. ${scene.hotspots?.length ?? 0} pontos neste ambiente.`);
  }
  ambiente.mudarCena(scene);
  updateSoundNotice();
  document.dispatchEvent(new CustomEvent('imersalab:scene', { detail: scene }));
}

// Enquanto a foto 360° carrega, mostra a capa da cena desfocada (só se a espera passar de 250 ms).
let coverTimer;
let coverFrame;
function showLoadingCover(scene) {
  const el = $('#capa-carregando');
  clearTimeout(coverTimer);
  if (!scene.media.thumb) return;
  coverTimer = setTimeout(() => {
    el.style.backgroundImage = `url("${thumbUrl(scene.media.thumb, 640)}")`;
    el.querySelector('span').textContent = scene.title;
    el.hidden = false;
    coverFrame = requestAnimationFrame(() => el.classList.add('visivel'));
  }, 250);
}
function hideLoadingCover() {
  clearTimeout(coverTimer);
  cancelAnimationFrame(coverFrame); // sem isto, a foto que chega neste instante deixa a capa presa na tela
  const el = $('#capa-carregando');
  el.classList.remove('visivel');
  setTimeout(() => !el.classList.contains('visivel') && (el.hidden = true), 400);
}

function renderMarkers(scene) {
  markers.setMarkers((scene.hotspots ?? []).map((h) => hotspotMarker(h, state.tour)));
  renderHotspotList(scene);
}

// ---------------------------------------------------------------- pontos
function activateHotspot(h) {
  if (h.type === 'navigation') {
    goTo(h.target);
    return;
  }
  openCard(h);
}

function renderHotspotList(scene) {
  const list = $('#pontos-lista');
  list.replaceChildren();
  const hotspots = [...(scene.hotspots ?? [])].sort((a, b) => (a.type === 'navigation') - (b.type === 'navigation'));
  if (!hotspots.length) {
    const li = document.createElement('li');
    li.className = 'pontos__vazio';
    li.textContent = 'Este ambiente ainda não tem pontos. Use o menu Ambientes para ir a outro.';
    list.append(li);
    return;
  }
  for (const h of hotspots) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ponto ponto--${h.type}`;
    btn.innerHTML = `<span class="ponto__icone" aria-hidden="true">${iconHtml(hotspotIconName(h, state.tour), 18)}</span><span class="ponto__texto"></span>`;
    // "Voltar à vista aérea" já diz a ação; não vira "Ir para: Voltar...".
    const jaEAcao = /^(voltar|ir |entrar|sair|subir|descer)/i.test(h.label);
    btn.querySelector('.ponto__texto').textContent = h.type === 'navigation' && !jaEAcao ? `Ir para: ${h.label}` : h.label;
    btn.addEventListener('focus', () => previewHotspot(h));
    btn.addEventListener('mouseenter', () => markers.showMarkerTooltip?.(h.id));
    btn.addEventListener('mouseleave', () => markers.hideMarkerTooltip?.(h.id));
    btn.addEventListener('click', () => activateHotspot(h));
    li.append(btn);
    list.append(li);
  }
}

/** Ao focar um ponto na lista: gira a vista até ele e, no modo áudio, diz onde está. */
function previewHotspot(h) {
  const rel = angleDiff(h.position.yaw, currentYawDeg());
  if (state.audioMode) {
    sonar(rel, h.position.pitch);
    const desc = h.a11y?.description ? ` ${h.a11y.description}` : '';
    speech.say(`${h.type === 'navigation' ? 'Passagem para' : 'Informação:'} ${h.label}, ${directionWords(rel)}.${desc}`);
  }
  const target = { yaw: toRad(h.position.yaw), pitch: toRad(Math.max(-30, Math.min(30, h.position.pitch))) };
  if (reduceMotion) viewer.rotate(target);
  else viewer.animate({ ...target, speed: '4rpm' });
}

/** Modo áudio: o que está à frente depois de girar com as setas. */
let facingTimer;
function describeFacing() {
  clearTimeout(facingTimer);
  facingTimer = setTimeout(() => {
    const yaw = currentYawDeg();
    const near = (state.scene.hotspots ?? [])
      .map((h) => ({ h, d: Math.abs(angleDiff(h.position.yaw, yaw)) }))
      .filter((x) => x.d < 25)
      .sort((a, b) => a.d - b.d)[0];
    if (near) {
      sonar(angleDiff(near.h.position.yaw, yaw), near.h.position.pitch);
      speech.say(`À frente: ${near.h.label}.`);
    }
  }, 350);
}

// ---------------------------------------------------------------- cartão (estilo ThingLink)
function isYouTube(url) {
  return /^(https?:)?\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(url);
}
function youTubeEmbed(url) {
  const id = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/)?.[1];
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

function openCard(h) {
  const card = h.card ?? { title: h.label };
  const dlg = $('#cartao');
  $('#cartao-titulo').textContent = card.title;
  const text = $('#cartao-texto');
  text.replaceChildren();
  for (const para of (card.text ?? '').split(/\n{2,}/).filter(Boolean)) {
    const p = document.createElement('p');
    p.textContent = para.trim();
    text.append(p);
  }
  const media = $('#cartao-midia');
  media.replaceChildren();
  media.hidden = true;
  if (card.video && !navigator.onLine) {
    const p = document.createElement('p');
    p.textContent = 'O vídeo deste cartão precisa de internet.';
    text.append(p);
  } else if (card.video) {
    media.hidden = false;
    if (isYouTube(card.video) && youTubeEmbed(card.video)) {
      const f = document.createElement('iframe');
      f.src = youTubeEmbed(card.video);
      f.title = `Vídeo: ${card.title}`;
      f.allow = 'accelerometer; encrypted-media; picture-in-picture';
      f.allowFullscreen = true;
      f.loading = 'lazy';
      media.append(f);
    } else {
      const v = document.createElement('video');
      v.src = card.video;
      v.controls = true;
      v.preload = 'metadata';
      media.append(v);
    }
  } else if (card.image) {
    media.hidden = false;
    const img = document.createElement('img');
    img.src = card.image;
    img.alt = card.imageAlt ?? '';
    img.loading = 'lazy';
    media.append(img);
  }
  if (card.audio) {
    const a = document.createElement('audio');
    a.src = arquivoDoTour(tourId, card.audio);
    a.controls = true;
    a.setAttribute('aria-label', `Áudio: ${card.title}`);
    // Quem abre um ponto de som quer ouvi-lo; no modo áudio, a voz do cartão vem antes.
    a.autoplay = h.type === 'sound' && !state.audioMode;
    text.append(a);
  }
  const link = $('#cartao-link');
  link.replaceChildren();
  const destino = linkExterno(card.link?.href);
  link.hidden = !destino;
  if (destino) {
    const a = document.createElement('a');
    a.href = destino;
    a.textContent = card.link.label;
    a.target = '_blank';
    a.rel = 'noopener';
    link.append(a);
  }
  dlg.showModal();
  if (state.audioMode) speech.say(`${card.title}. ${card.text ?? ''}`);
}

// ---------------------------------------------------------------- cena: título, resumo, descrição
function updateSceneUi(scene) {
  document.title = `${scene.title} | ${state.tour.tour.title}`;
  $('#cena-titulo').textContent = scene.title;
  $('#cena-categoria').textContent = state.tour.categoryName.get(scene.category) ?? '';
  $('#cena-resumo').textContent = scene.summary ?? '';
  ajustarResumo();
  $('#cena-descricao').textContent = scene.a11y?.alt ?? scene.title;
  for (const btn of document.querySelectorAll('#lista-cenas [data-scene]')) {
    btn.toggleAttribute('aria-current', btn.dataset.scene === scene.id);
  }
  renderRouteNav();
}

/**
 * Texto falado ao descrever a cena: título, audiodescrição (ou resumo) e saídas com direção.
 * Com { parts: true } devolve as partes separadas, para tocar uma gravação no meio.
 */
function sceneDescriptionText(scene, { parts: asParts = false } = {}) {
  const ad = scene.a11y?.audioDescription;
  const head = scene.title;
  const body = ad?.text || scene.summary || '';
  const tail = [];
  const yaw = viewer ? currentYawDeg() : 0;
  const hs = scene.hotspots ?? [];
  const nav = hs.filter((h) => h.type === 'navigation');
  const info = hs.filter((h) => h.type !== 'navigation');
  if (info.length) tail.push(`${info.length} ${info.length === 1 ? 'ponto' : 'pontos'} de informação.`);
  if (nav.length) {
    const exits = nav
      .slice(0, 8)
      .map((h) => `${h.label}, ${directionWords(angleDiff(h.position.yaw, yaw))}`)
      .join('; ');
    tail.push(`Saídas: ${exits}.`);
  }
  if (!hs.length) tail.push('Sem pontos neste ambiente. Abra o menu Ambientes com a tecla M.');
  const join = (arr) => arr.filter(Boolean).join('. ').replace(/\.\./g, '.');
  if (asParts) return { head, body, tail: join(tail) };
  return join([head, body, ...tail]);
}

/** Botão "Ouvir descrição" e tecla D: se já está falando, para; senão, descreve. */
function toggleDescription() {
  if (speech.speaking) {
    speech.stop();
    announce('Descrição interrompida.');
    return;
  }
  describeScene();
}

/** Enquanto a voz fala, o botão do painel vira "Parar descrição". */
let fala;
function mostrarFala() {
  const texto = $('#btn-descrever span:last-child');
  texto.textContent = 'Parar descrição';
  clearInterval(fala);
  // A voz do aparelho não avisa quando é interrompida de fora, então confere de tempos em tempos.
  fala = setInterval(() => {
    if (speech.speaking || document.hidden) return;
    clearInterval(fala);
    texto.textContent = 'Ouvir descrição do ambiente';
  }, 700);
}

async function describeScene() {
  if (document.hidden) return; // a cena terminou de carregar com a pessoa em outro aplicativo
  const scene = state.scene;
  announce(sceneDescriptionText(scene));
  mostrarFala();
  const ad = scene.a11y?.audioDescription;
  if (!ad?.audio) {
    speech.say(sceneDescriptionText(scene));
    return;
  }
  // Audiodescrição gravada: a gravação (título e descrição), depois as saídas na voz do aparelho.
  // Se outra fala começar ou o modo áudio for desligado no meio, a sequência para.
  const { head, body, tail } = sceneDescriptionText(scene, { parts: true });
  const step = async (start) => {
    const p = start();
    const gen = speech.generation;
    await p;
    return speech.generation === gen && state.scene === scene;
  };
  // A gravação já traz o título e a descrição; endereços relativos partem da pasta do tour.json.
  const url = arquivoDoTour(tourId, ad.audio);
  if (!(await step(() => speech.play(url, `${head}. ${body}`)))) return;
  // As saídas dependem de para onde a pessoa está olhando, então vão na voz do aparelho,
  // e só no modo áudio-guiado (quem só pediu a descrição ouve apenas a gravação).
  if (state.audioMode) speech.say(tail, { interrupt: false });
}

// ---------------------------------------------------------------- ajustes da voz
function setupVoiceControls() {
  const select = $('#voz-select');
  const rate = $('#voz-velocidade');
  const rateOut = $('#voz-velocidade-valor');
  const tip = $('#voz-dica');
  if (!speech.available) {
    $('#voz-ajustes').hidden = true;
    return;
  }
  const fmt = (r) => `${Number(r).toFixed(2).replace(/0$/, '').replace('.', ',')}×`;
  const fill = () => {
    const voices = speech.voices;
    select.replaceChildren(
      ...voices.map((v) => {
        const o = document.createElement('option');
        o.value = v.name;
        o.textContent = `${v.name.replace(/^(Microsoft|Google)\s+/, '')} (${v.lang})`;
        o.selected = v === speech.voice;
        return o;
      }),
    );
    select.disabled = !voices.length;
    // Sem voz neural no aparelho: sugere onde encontrar uma voz mais natural, de graça.
    const best = voices[0];
    const natural = best && /natural|neural|online|google|premium|enhanced|aprimorad/i.test(best.name);
    tip.hidden = Boolean(natural);
    tip.textContent = voices.length
      ? 'Para uma voz mais natural, abra o tour no Microsoft Edge (vozes Francisca ou Antonio) ou no Google Chrome (Google português do Brasil). No iPhone, baixe a voz Luciana Aprimorada em Ajustes, Acessibilidade, Conteúdo Falado.'
      : 'Este aparelho não tem voz em português instalada.';
  };
  fill();
  speech.onVoicesChange(fill);
  rate.value = String(speech.rate);
  rateOut.textContent = fmt(speech.rate);
  select.addEventListener('change', () => {
    speech.setVoice(select.value);
    speech.say('Olá! Esta é a voz que vai descrever os ambientes do tour.');
  });
  rate.addEventListener('input', () => {
    speech.setRate(rate.value);
    rateOut.textContent = fmt(speech.rate);
  });
  rate.addEventListener('change', () => speech.say('Velocidade da voz ajustada.'));
  $('#voz-testar').addEventListener('click', () => {
    const scene = state.scene;
    speech.say(scene?.a11y?.audioDescription?.text || scene?.summary || 'Olá! Esta é a voz do tour.');
  });
}

// ---------------------------------------------------------------- som ambiente
function updateSoundNotice() {
  const el = $('#som-aviso');
  const info = ambiente.info(state.scene);
  if (!ambiente.ligado) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.textContent = !info
    ? 'Este lugar ainda não tem som ambiente.'
    : info.ilustrativo
      ? `Som ilustrativo: ${info.nome}`
      : 'Som gravado no local';
}

function setupSound() {
  const btn = $('#btn-som');
  if (!ambiente.disponivel) {
    btn.hidden = true;
    return;
  }
  const set = async (on) => {
    setPressed(btn, on);
    await ambiente.ligar(on);
    updateSoundNotice();
  };
  btn.addEventListener('click', () => {
    const on = !ambiente.ligado;
    set(on);
    const info = ambiente.info(state.scene);
    announce(on ? `Som ambiente ligado.${info?.ilustrativo ? ' Som ilustrativo, gerado no navegador.' : ''}` : 'Som ambiente desligado.');
  });
  // Quem deixou o som ligado na última visita: o navegador só permite tocar depois de um toque ou tecla.
  if (ambiente.preferido) {
    setPressed(btn, true);
    const start = (e) => {
      document.removeEventListener('pointerdown', start, true);
      document.removeEventListener('keydown', start, true);
      if (e.target.closest?.('#btn-som') || e.key?.toLowerCase() === 's' || ambiente.ligado) return; // o próprio botão resolve
      if (btn.getAttribute('aria-pressed') === 'true') set(true);
    };
    document.addEventListener('pointerdown', start, true);
    document.addEventListener('keydown', start, true);
  }
}

/** Nada toca com a página fora da tela: outro aplicativo, outra aba ou celular bloqueado. */
function setupPausa() {
  document.addEventListener('visibilitychange', () => {
    // Nos óculos, alguns navegadores escondem a página enquanto a sessão VR está aberta.
    if (document.hidden && document.body.classList.contains('em-vr')) return;
    ambiente.pausar(document.hidden);
    if (document.hidden) {
      speech.pausar();
      document.querySelectorAll('#cartao video, #cartao audio').forEach((m) => m.pause());
    } else speech.retomar();
  });
}

// ---------------------------------------------------------------- menu de cenas
function renderMenu() {
  const { tour } = state;
  const filtros = $('#filtros');
  const seletor = $('#filtro-area'); // versão compacta (celular) dos mesmos filtros
  const all = [{ id: 'todas', name: 'Todas' }, ...tour.categories];
  const aplicarFiltro = (id) => {
    state.filter = id;
    for (const x of filtros.children) x.setAttribute('aria-pressed', String(x.dataset.filter === id));
    seletor.value = id;
    filterMenu();
  };
  seletor.addEventListener('change', () => aplicarFiltro(seletor.value));
  for (const c of all) {
    const count = c.id === 'todas' ? null : tour.scenes.filter((s) => s.category === c.id).length;
    if (count === 0) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.filter = c.id;
    b.innerHTML = `${c.icon ? icon(c.icon, { size: 16 }) : ''}<span></span>`;
    b.querySelector('span').textContent = count === null ? c.name : `${c.name} (${count})`;
    b.setAttribute('aria-pressed', String(c.id === state.filter));
    b.addEventListener('click', () => aplicarFiltro(c.id));
    filtros.append(b);
    seletor.add(new Option(b.querySelector('span').textContent, c.id, false, c.id === state.filter));
  }

  const lista = $('#lista-cenas');
  const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const irPara = (id) => {
    state.route = null;
    $('#menu-cenas').close();
    goTo(id);
  };
  const grupos = agruparCenasInternas(tour);
  for (const s of tour.scenes) {
    if (grupos.parentOf.has(s.id)) continue; // aparece dentro do ambiente principal
    const li = document.createElement('li');
    li.dataset.category = s.category;
    li.dataset.search = norm(`${s.title} ${tour.categoryName.get(s.category) ?? ''}`);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cena-item';
    b.dataset.scene = s.id;
    const thumb = s.media.thumb
      ? `<img src="${thumbUrl(s.media.thumb, 220)}" alt="" loading="lazy" />`
      : `<span class="cena-item__sem-foto" aria-hidden="true">${iconHtml(s.icon ?? 'scan-eye', 22)}</span>`;
    b.innerHTML = `${thumb}<span class="cena-item__texto"><span class="cena-item__titulo"></span><span class="cena-item__cat"></span></span>`;
    b.querySelector('.cena-item__titulo').textContent = s.title;
    b.querySelector('.cena-item__cat').textContent = tour.categoryName.get(s.category) ?? '';
    b.addEventListener('click', () => irPara(s.id));
    li.append(b);

    // Pontos da trilha e salas internas ficam agrupados embaixo do ambiente principal.
    const filhos = grupos.children.get(s.id) ?? [];
    if (filhos.length) {
      li.classList.add('cena-grupo');
      const sub = document.createElement('ul');
      sub.className = 'cena-grupo__lista';
      sub.id = `grupo-${s.id}`;
      sub.hidden = true;
      const abrir = document.createElement('button');
      abrir.type = 'button';
      abrir.className = 'cena-grupo__abrir';
      abrir.setAttribute('aria-expanded', 'false');
      abrir.setAttribute('aria-controls', sub.id);
      const rotulo = s.category === 'trilha-ecologica' ? 'pontos' : 'espaços';
      abrir.innerHTML = `${icon('chevron-down', { size: 16 })}<span></span>`;
      abrir.querySelector('span').textContent = `Mais ${filhos.length} ${filhos.length === 1 ? rotulo.slice(0, -1) : rotulo} aqui dentro`;
      abrir.addEventListener('click', () => {
        const aberto = abrir.getAttribute('aria-expanded') !== 'true';
        abrir.setAttribute('aria-expanded', String(aberto));
        filterMenu();
      });
      for (const f of filhos) {
        const fli = document.createElement('li');
        fli.dataset.search = norm(`${f.title} ${s.title}`);
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'cena-subitem';
        fb.dataset.scene = f.id;
        fb.textContent = f.title.replace(`${s.title}: `, '').replace(/^Trilha Ecológica: /, '');
        fb.addEventListener('click', () => irPara(f.id));
        fli.append(fb);
        sub.append(fli);
      }
      li.append(abrir, sub);
    }
    lista.append(li);
  }

  const rotas = tour.routes ?? [];
  $('#conta-ambientes').textContent = String(tour.scenes.length);
  if (rotas.length) {
    $('#aba-roteiros').hidden = false;
    $('#conta-roteiros').textContent = String(rotas.length);
    const ul = $('#roteiros-lista');
    for (const r of rotas) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'roteiro-item';
      b.innerHTML = `<span class="roteiro-item__num">${r.scenes.length}<small> paradas</small></span><span class="roteiro-item__texto"><b></b><span></span></span>`;
      b.querySelector('b').textContent = r.title;
      b.querySelector('.roteiro-item__texto span').textContent = r.description ?? '';
      b.addEventListener('click', () => startRoute(r.id));
      li.append(b);
      ul.append(li);
    }
  }
  $('#busca-cena').addEventListener('input', filterMenu);
  setupMenuTabs();
  filterMenu();
}

// Abas "Ambientes" e "Roteiros guiados": cada uma ocupa o painel inteiro, sem dividir a rolagem.
function setupMenuTabs() {
  const abas = [$('#aba-ambientes'), $('#aba-roteiros')].filter((a) => !a.hidden);
  const escolher = (aba, foco = false) => {
    for (const a of abas) {
      const sel = a === aba;
      a.setAttribute('aria-selected', String(sel));
      a.tabIndex = sel ? 0 : -1;
      $(`#${a.getAttribute('aria-controls')}`).hidden = !sel;
    }
    if (foco) aba.focus();
  };
  for (const a of abas) {
    a.addEventListener('click', () => escolher(a));
    a.addEventListener('keydown', (e) => {
      const i = abas.indexOf(a);
      const alvo = { ArrowRight: abas[(i + 1) % abas.length], ArrowLeft: abas[(i - 1 + abas.length) % abas.length], Home: abas[0], End: abas.at(-1) }[e.key];
      if (alvo) {
        e.preventDefault();
        escolher(alvo, true);
      }
    });
  }
  state.showMenuTab = (qual) => escolher(qual === 'roteiros' && abas[1] ? abas[1] : abas[0]);
}

function filterMenu() {
  const q = $('#busca-cena')
    .value.normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
  let visible = 0;
  for (const li of $('#lista-cenas').children) {
    const matchCat = state.filter === 'todas' || li.dataset.category === state.filter;
    const sub = li.querySelector('.cena-grupo__lista');
    let filhosAchados = 0;
    if (sub) {
      const aberto = li.querySelector('.cena-grupo__abrir').getAttribute('aria-expanded') === 'true';
      for (const fli of sub.children) {
        const achou = q && fli.dataset.search.includes(q);
        fli.hidden = q ? !achou : false;
        if (achou) filhosAchados += 1;
      }
      // Na busca, os espaços internos que combinam aparecem mesmo com o grupo fechado.
      sub.hidden = q ? filhosAchados === 0 : !aberto;
      if (!sub.hidden) visible += q ? filhosAchados : sub.children.length;
    }
    const show = matchCat && (!q || li.dataset.search.includes(q) || filhosAchados > 0);
    li.hidden = !show;
    if (show) visible += 1;
  }
  $('#menu-vazio').hidden = visible > 0;
  announce(`${visible} ambientes`);
}

// Liga cada cena interna (marcada como hidden) ao ambiente principal mais próximo, seguindo os
// pontos de navegação de trás para frente e preferindo um ambiente da mesma área.
export function agruparCenasInternas(tour) {
  const byId = new Map(tour.scenes.map((s) => [s.id, s]));
  const entradas = new Map();
  for (const s of tour.scenes)
    for (const h of s.hotspots ?? []) {
      if (!h.target || !byId.has(h.target)) continue;
      if (!entradas.has(h.target)) entradas.set(h.target, []);
      entradas.get(h.target).push(s.id);
    }
  const parentOf = new Map();
  for (const s of tour.scenes) {
    if (!s.hidden) continue;
    const vistos = new Set([s.id]);
    let fila = [s.id];
    let mesmaArea = null;
    let qualquer = null;
    while (fila.length && !mesmaArea) {
      const prox = [];
      for (const id of fila)
        for (const de of entradas.get(id) ?? []) {
          if (vistos.has(de)) continue;
          vistos.add(de);
          const c = byId.get(de);
          if (c.hidden) prox.push(de);
          else if (de !== tour.tour.startScene) {
            if (c.category === s.category) mesmaArea ??= de;
            else qualquer ??= de;
          }
        }
      fila = prox;
    }
    const pai = mesmaArea ?? qualquer;
    if (pai) parentOf.set(s.id, pai);
  }
  const children = new Map();
  for (const s of tour.scenes) {
    const pai = parentOf.get(s.id);
    if (!pai) continue;
    if (!children.has(pai)) children.set(pai, []);
    children.get(pai).push(s);
  }
  // Ordem natural: ponto 2, 3, 4, atalho do ponto 4, 5...
  const num = (s) => Number(s.title.match(/(\d+)\s*$/)?.[1] ?? s.title.match(/(\d+)/)?.[1] ?? 0);
  for (const lista of children.values())
    lista.sort((a, b) => num(a) - num(b) || a.title.length - b.title.length || a.title.localeCompare(b.title, 'pt'));
  return { parentOf, children };
}

// ---------------------------------------------------------------- roteiros
function startRoute(routeId, index = 0) {
  const route = (state.tour.routes ?? []).find((r) => r.id === routeId);
  if (!route) return;
  state.route = { route, index };
  if ($('#menu-cenas').open) $('#menu-cenas').close();
  openPanel(true);
  goTo(route.scenes[index]);
}

function renderRouteNav() {
  const box = $('#roteiro-nav');
  const r = state.route;
  if (!r || r.route.scenes[r.index] !== state.scene?.id) {
    // Saiu do roteiro navegando por conta própria.
    if (r && state.scene && r.route.scenes.includes(state.scene.id)) {
      r.index = r.route.scenes.indexOf(state.scene.id);
    } else {
      state.route = null;
      box.hidden = true;
      return;
    }
  }
  const { route, index } = state.route;
  box.hidden = false;
  box.innerHTML = `<div class="roteiro__topo"><p class="roteiro__titulo"></p>
      <button type="button" class="btn btn--sec btn--pequeno roteiro__sair">Sair do roteiro</button></div>
      <div class="roteiro__barra" aria-hidden="true"><span></span></div>
      <p class="roteiro__seguir"></p>
      <div class="roteiro__botoes">
      <button type="button" class="btn btn--sec" data-dir="-1">Anterior</button>
      <button type="button" class="btn" data-dir="1">Próxima parada</button>
    </div>`;
  box.querySelector('.roteiro__titulo').textContent = `Roteiro "${route.title}": parada ${index + 1} de ${route.scenes.length}`;
  box.querySelector('.roteiro__barra span').style.width = `${((index + 1) / route.scenes.length) * 100}%`;
  // Diz para onde a próxima parada leva, para a pessoa decidir se segue.
  const proxima = state.tour.byId.get(route.scenes[index + 1]);
  box.querySelector('.roteiro__seguir').textContent = proxima ? `A seguir: ${proxima.title}` : 'Última parada do roteiro.';
  box.querySelector('.roteiro__sair').addEventListener('click', () => {
    state.route = null;
    box.hidden = true;
    announce('Você saiu do roteiro. Continue explorando à vontade.');
  });
  const [prev, next] = box.querySelectorAll('.roteiro__botoes button');
  prev.disabled = index === 0;
  if (index === route.scenes.length - 1) next.textContent = 'Encerrar roteiro';
  for (const b of [prev, next]) {
    b.addEventListener('click', () => {
      const dir = Number(b.dataset.dir);
      const ni = index + dir;
      if (ni >= route.scenes.length) {
        state.route = null;
        box.hidden = true;
        announce('Roteiro concluído.');
        return;
      }
      startRoute(route.id, ni);
    });
  }
}

// ---------------------------------------------------------------- painel, modos e atalhos
function openPanel(open) {
  const panel = $('#painel-pontos');
  panel.hidden = !open;
  $('#btn-pontos').setAttribute('aria-expanded', String(open));
  $('#btn-pontos').classList.toggle('is-on', open);
}

function setAudioMode(on) {
  state.audioMode = on;
  setPressed($('#btn-audio'), on);
  document.body.classList.toggle('modo-audio', on);
  if (on) {
    describeScene();
  } else {
    speech.stop();
    announce('Modo áudio desligado.');
  }
}

// Resumo longo fica em 4 linhas, com "Ler mais", para os pontos aparecerem sem rolar (principalmente no celular).
function ajustarResumo() {
  const p = $('#cena-resumo');
  const mais = $('#resumo-mais');
  // Pelo tamanho do texto (o painel pode estar fechado, sem altura para medir).
  const longo = p.textContent.length > 200;
  p.classList.remove('aberto');
  p.classList.toggle('curto', longo);
  mais.hidden = !longo;
  mais.setAttribute('aria-expanded', 'false');
  mais.textContent = 'Ler mais';
}

// Dica da primeira visita: some no primeiro arraste ou toque, ou depois de alguns segundos.
function setupDicaInicial() {
  const chave = 'imersalab:dica-vista';
  if (localStorage.getItem(chave) || params.get('mode') === 'audio') return;
  const dica = $('#dica-inicial');
  dica.hidden = false;
  const sumir = () => {
    dica.hidden = true;
    localStorage.setItem(chave, '1');
    $('#viewer').removeEventListener('pointerdown', sumir);
  };
  $('#viewer').addEventListener('pointerdown', sumir);
  document.querySelector('.topbar__actions')?.addEventListener('click', sumir, { once: true });
  setTimeout(sumir, 7000);
}

/**
 * Celular: o painel de pontos é uma folha que se arrasta pela alça. Solta perto de uma das
 * alturas (baixo, meio, alto), encaixa nela; puxada até embaixo, fecha. Tocar na alça (ou
 * Enter no teclado) alterna entre as alturas, para quem não consegue arrastar.
 */
function setupPainelArrastavel() {
  const painel = $('#painel-pontos');
  const alca = $('#painel-alca');
  // Espaço entre a barra de botões e o rodapé: o painel nunca cobre os botões do topo.
  const espaco = () => painel.getBoundingClientRect().bottom - ($('.topbar')?.getBoundingClientRect().bottom ?? 0) - 8;
  const alturas = () => [0.35, 0.65, 1].map((f) => Math.round(espaco() * f));
  const definir = (px) => painel.style.setProperty('--altura-painel', `${px}px`);
  let inicioY = 0;
  let inicioAltura = 0;
  let moveu = false;
  alca.addEventListener('pointerdown', (e) => {
    inicioY = e.clientY;
    inicioAltura = painel.getBoundingClientRect().height;
    moveu = false;
    alca.setPointerCapture(e.pointerId);
    painel.classList.add('arrastando');
  });
  alca.addEventListener('pointermove', (e) => {
    if (!alca.hasPointerCapture(e.pointerId)) return;
    const dy = inicioY - e.clientY;
    if (Math.abs(dy) > 4) moveu = true;
    definir(Math.max(80, Math.min(espaco(), inicioAltura + dy)));
  });
  const soltar = (e) => {
    if (!alca.hasPointerCapture(e.pointerId)) return;
    alca.releasePointerCapture(e.pointerId);
    painel.classList.remove('arrastando');
    if (!moveu) return;
    const h = painel.getBoundingClientRect().height;
    if (h < espaco() * 0.2) {
      openPanel(false);
      definir(alturas()[1]);
      return;
    }
    definir(alturas().reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)));
  };
  alca.addEventListener('pointerup', soltar);
  alca.addEventListener('pointercancel', soltar);
  alca.addEventListener('click', () => {
    if (moveu) return;
    const h = painel.getBoundingClientRect().height;
    const lista = alturas();
    const prox = lista.find((x) => x > h + 10) ?? lista[0];
    definir(prox);
    announce(prox === lista[0] ? 'Painel baixo.' : prox === lista[2] ? 'Painel alto.' : 'Painel no meio.');
  });
}

function setupControls() {
  setupPainelArrastavel();
  $('#btn-ajuda').addEventListener('click', () => $('#ajuda').showModal());
  $('#resumo-mais').addEventListener('click', () => {
    const p = $('#cena-resumo');
    const abrir = !p.classList.contains('aberto');
    p.classList.toggle('aberto', abrir);
    p.classList.toggle('curto', !abrir);
    $('#resumo-mais').setAttribute('aria-expanded', String(abrir));
    $('#resumo-mais').textContent = abrir ? 'Ler menos' : 'Ler mais';
  });
  setupDicaInicial();
  $('#voltar-inicio').href = params.get('rascunho') ? `${import.meta.env.BASE_URL}editor/?rascunho=${encodeURIComponent(params.get('rascunho'))}` : tourHomeUrl(state.tour.tour.id);
  $('#btn-menu').addEventListener('click', () => {
    state.showMenuTab?.('ambientes');
    $('#menu-cenas').showModal();
    $('#busca-cena').focus();
  });
  $('#btn-pontos').addEventListener('click', () => openPanel($('#painel-pontos').hidden));
  $('#fechar-pontos').addEventListener('click', () => {
    openPanel(false);
    $('#btn-pontos').focus();
  });
  $('#btn-audio').addEventListener('click', () => setAudioMode(!state.audioMode));
  $('#btn-descrever').addEventListener('click', toggleDescription);
  $('#erro-fechar').addEventListener('click', hideError);
  setupVoiceControls();
  setupSound();
  setupPausa();
  // Painel de pontos: fecha com um clique fora dele (arrastar a vista 360° não conta como clique).
  let down;
  document.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }), true);
  document.addEventListener(
    'click',
    (e) => {
      const panel = $('#painel-pontos');
      if (panel.hidden || !down) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      if (e.target.closest('#painel-pontos, #btn-pontos, dialog')) return;
      openPanel(false);
    },
    true,
  );
  // Nomes dos pontos: ligados por padrão; a escolha fica guardada no navegador.
  const setLabels = (on) => {
    setPressed($('#btn-rotulos'), on);
    document.body.classList.toggle('mostrar-rotulos', on);
    try {
      localStorage.setItem('imersalab:nomes', on ? '1' : '0');
    } catch {}
  };
  let labelsOn = true;
  try {
    labelsOn = localStorage.getItem('imersalab:nomes') !== '0';
  } catch {}
  setLabels(labelsOn);
  $('#btn-rotulos').addEventListener('click', (e) => setLabels(e.currentTarget.getAttribute('aria-pressed') !== 'true'));

  for (const dlg of document.querySelectorAll('dialog')) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
    });
    dlg.addEventListener('close', () => {
      if (dlg.id === 'cartao') {
        dlg.querySelectorAll('video, audio').forEach((m) => m.pause());
        $('#cartao-midia').replaceChildren();
        if (state.audioMode) speech.stop();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]') && e.key !== '?') return;
    const actions = {
      m: () => $('#btn-menu').click(),
      p: () => $('#btn-pontos').click(),
      a: () => $('#btn-audio').click(),
      n: () => $('#btn-rotulos').click(),
      s: () => $('#btn-som').click(),
      d: toggleDescription,
      v: () => !$('#btn-vr').hidden && $('#btn-vr').click(),
      '?': () => $('#btn-ajuda').click(),
    };
    const fn = actions[e.key.toLowerCase()];
    if (fn) {
      e.preventDefault();
      fn();
    }
  });
}

// ---------------------------------------------------------------- realidade virtual
async function setupVr() {
  const simular = params.get('vr') === 'simular';
  let supported = false;
  try {
    supported = (await navigator.xr?.isSessionSupported?.('immersive-vr')) ?? false;
  } catch {
    supported = false;
  }
  if (!supported && !simular) return;
  // Carrega o módulo de VR antes do clique: o navegador só abre a sessão imersiva
  // se o pedido vier logo depois do toque do usuário.
  const vr = await import('./vr.js');
  await vr.prepare({
    root: $('#vr-root'),
    tour: state.tour,
    getScene: () => state.scene,
    onNavigate: (id) => goTo(id),
    onExit: () => {
      document.body.classList.remove('em-vr');
    },
  });
  if (simular) {
    document.body.classList.add('em-vr');
    vr.simulate(state.scene);
    document.addEventListener('keydown', (e) => e.key === 'Escape' && vr.isSimulating() && vr.stopSimulation());
  }
  if (!supported) return;
  const btn = $('#btn-vr');
  btn.hidden = false;
  btn.addEventListener('click', () => {
    document.body.classList.add('em-vr');
    vr.enter(state.scene).catch((err) => {
      console.error(err);
      document.body.classList.remove('em-vr');
      showError('Não foi possível iniciar a realidade virtual neste aparelho.');
    });
  });
}

// ---------------------------------------------------------------- início
/** Download do tour: na Ajuda e num atalho do menu Ambientes. */
async function ligarDownload() {
  const secao = $('#offline');
  const conferir = await montarPainelOffline({ tour: state.tour, secao });
  if (!conferir) return; // este navegador não guarda o tour
  $('#btn-ajuda').addEventListener('click', conferir);
  if ($('#ajuda').open) conferir(); // a pessoa abriu a Ajuda antes de tudo ficar pronto
  $('#btn-baixar-tour').hidden = false;
  $('#btn-baixar-tour').addEventListener('click', async () => {
    $('#menu-cenas').close();
    $('#ajuda').showModal();
    await conferir();
    secao.scrollIntoView({ block: 'center' });
    secao.querySelector('button:not([hidden])')?.focus({ preventScroll: true });
  });
}

async function main() {
  hydrateIcons();
  if (!params.get('rascunho')) initAnalytics(); // a pré-visualização do editor não conta visita
  try {
    // ?rascunho=<chave>: pré-visualização do editor, lida do próprio navegador.
    state.tour = params.get('rascunho') ? indexTour(await carregarRascunhoParaPlayer(params.get('rascunho'))) : await loadTour(tourId);
  } catch (err) {
    mostrarSemTour(err);
    return;
  }
  setupControls();
  renderMenu();
  const requested = params.get('scene');
  const start = state.tour.byId.has(requested) ? requested : state.tour.tour.startScene;
  if (params.get('route')) startRoute(params.get('route'));
  else await goTo(start);
  if (requested && start !== requested && !params.get('route')) showError('Este ambiente não existe mais no tour. Você está no primeiro ambiente.');
  if (state.audioMode) setAudioMode(true);
  if (params.get('menu') === '1') $('#btn-menu').click();
  setupVr();
  if (!params.get('rascunho')) {
    // Instalar o tour na tela inicial abre este tour, não o do Campus Ceres.
    $('#manifesto').href = `${tourHomeUrl(state.tour.tour.id)}manifest.webmanifest`;
    ligarDownload();
  }
}

main();
