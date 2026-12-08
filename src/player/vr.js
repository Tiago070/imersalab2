/**
 * Modo de realidade virtual (WebXR) com A-Frame, carregado só em aparelhos que suportam VR.
 *
 * - Céu 360° com a mesma imagem da cena (versão leve, quando existe).
 * - Pontos com o mesmo ícone do 2D; com o laser ou a mira em cima, o ícone dá lugar à capa do ambiente.
 * - Barra que acompanha o olhar embaixo da vista: "‹ Ponto", "Menu" e "Ponto ›". As setas giram o
 *   mundo até o próximo ponto e oferecem "Ir: <nome>", para quem tem dificuldade de mirar.
 * - Controle do Quest: B/Y abre o menu, A/X vai ao próximo ponto, alavanca gira 30° por vez.
 * - ?vr=simular mostra esta mesma interface no computador, com o mouse no lugar do laser.
 * - Textos desenhados em canvas, para os acentos aparecerem corretamente.
 *
 * Convenção de ângulos: a mesma do tour.json (yaw positivo para a direita, pitch positivo para cima).
 */

import { hotspotIconName, hotspotPreview } from './markers.js';
import { icon, hasIcon } from '../shared/icons.js';
import { thumbUrl } from '../shared/tour.js';

let AFRAME;
let THREE;
let ctx; // { root, tour, getScene, onNavigate, onExit }
let sceneEl, rig, sky, hotspotsEl, menuBtn, panel, pointBtn, opcoesEl, avisoCarregando;
let opcoesAbertas = false;
let opcoesTimer;

/**
 * Abre ou fecha as opções do botão discreto. Os botões são criados e removidos (e não só
 * escondidos) para o laser não acertar botões invisíveis.
 */
function mostrarOpcoes(abrir) {
  clearTimeout(opcoesTimer);
  opcoesAbertas = abrir;
  opcoesEl?.replaceChildren();
  // O "Ir: <ponto>" sobe para ficar acima das opções quando elas estão abertas.
  pointBtn?.setAttribute('position', `0 ${abrir ? 0.52 : 0.26} 0.01`);
  if (!abrir || !opcoesEl) return;
  const adiar = () => {
    clearTimeout(opcoesTimer);
    opcoesTimer = setTimeout(() => mostrarOpcoes(false), 12000);
  };
  add(opcoesEl, button('‹ Ponto', () => (cyclePoint(-1), adiar()), { width: 0.6, height: 0.2 }), -0.68, 0);
  add(opcoesEl, button('☰ Menu', () => (mostrarOpcoes(false), showMenu()), { width: 0.7, height: 0.2, primary: true }), 0, 0);
  add(opcoesEl, button('Ponto ›', () => (cyclePoint(1), adiar()), { width: 0.6, height: 0.2 }), 0.68, 0);
  adiar();
}
let current;
let gazeEnabled = true;
let simulating = false;
const textureCache = new Map();

const R_HOTSPOT = 8;
const R_PANEL = 2.6;
const COLORS = { azul: '#1E3A8A', laranja: '#F97316', fundo: 'rgba(15,23,42,0.92)', texto: '#ffffff' };
const deg = (d) => (d * Math.PI) / 180;

function spherical(yaw, pitch, r) {
  const y = deg(yaw);
  const p = deg(pitch);
  return { x: r * Math.cos(p) * Math.sin(y), y: r * Math.sin(p), z: -r * Math.cos(p) * Math.cos(y) };
}

// ------------------------------------------------------------ texto em canvas
function wrap(g, text, maxWidth) {
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Cria um plano com texto desenhado em canvas.
 * opts: { width (m), height (m), px (largura do canvas), title, body, bg, color, size, align, maxLines }
 */
function textPlane(opts) {
  const { width = 1, height = 0.25, px = 512, bg = COLORS.fundo, color = COLORS.texto } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round((px * height) / width);
  const g = canvas.getContext('2d');
  const radius = canvas.height * 0.18;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, Math.min(radius, 28));
  g.fill();
  if (opts.border) {
    g.strokeStyle = opts.border;
    g.lineWidth = 6;
    g.stroke();
  }
  const pad = canvas.width * 0.05;
  let y = pad;
  g.fillStyle = color;
  g.textBaseline = 'top';
  g.textAlign = opts.align ?? 'left';
  const x = g.textAlign === 'center' ? canvas.width / 2 : pad;
  if (opts.title) {
    let size = opts.size ?? Math.round(canvas.height * 0.42);
    g.font = `700 ${size}px system-ui, sans-serif`;
    // Uma linha só: diminui a fonte até caber, em vez de cortar o texto.
    while (opts.maxLines === 1 && size > 14 && g.measureText(opts.title).width > canvas.width - pad * 2) {
      size -= 2;
      g.font = `700 ${size}px system-ui, sans-serif`;
    }
    let lines = wrap(g, opts.title, canvas.width - pad * 2).slice(0, opts.maxLines ?? 2);
    // Sem corpo, o título precisa caber na altura da placa (fontes do Windows são mais altas).
    while (!opts.body && size > 14 && lines.length * size * 1.25 > canvas.height - canvas.height * 0.16) {
      size -= 2;
      g.font = `700 ${size}px system-ui, sans-serif`;
      lines = wrap(g, opts.title, canvas.width - pad * 2).slice(0, opts.maxLines ?? 2);
    }
    if (!opts.body) y = (canvas.height - lines.length * size * 1.15) / 2;
    for (const l of lines) {
      g.fillText(l, x, y);
      y += size * 1.15;
    }
    y += size * 0.4;
  }
  if (opts.body) {
    const size = opts.bodySize ?? 30;
    g.font = `400 ${size}px system-ui, sans-serif`;
    const maxLines = Math.floor((canvas.height - y - pad) / (size * 1.3));
    const lines = wrap(g, opts.body, canvas.width - pad * 2);
    const shown = lines.slice(0, maxLines);
    if (lines.length > maxLines && shown.length) shown[shown.length - 1] = `${shown.at(-1).replace(/\s*\S*$/, '')}…`;
    for (const l of shown) {
      g.fillText(l, x, y);
      y += size * 1.3;
    }
  }
  const el = document.createElement('a-plane');
  el.setAttribute('width', width);
  el.setAttribute('height', height);
  el.setAttribute('material', 'shader: flat; transparent: true; side: double');
  const apply = () => {
    const mesh = el.getObject3D('mesh');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
  };
  if (el.hasLoaded) apply();
  else el.addEventListener('loaded', apply, { once: true });
  return el;
}

/**
 * Rótulo do ponto do tamanho do texto (pílula como no 2D), em vez de uma placa larga fixa.
 * Até duas linhas; a placa acompanha a largura da linha mais longa.
 */
const LABEL_FONT = 80; // px no canvas (desenhado em 2x para ficar nítido)
const LABEL_M_POR_PX = 0.00234; // mantém a letra do mesmo tamanho de antes (~0,19 m)
function labelPlane(text) {
  const g0 = document.createElement('canvas').getContext('2d');
  const font = `700 ${LABEL_FONT}px system-ui, sans-serif`;
  g0.font = font;
  const lines = wrap(g0, text, 1000).slice(0, 2);
  const textW = Math.max(...lines.map((l) => g0.measureText(l).width));
  const padX = LABEL_FONT * 0.45;
  const padY = LABEL_FONT * 0.18;
  const lineH = LABEL_FONT * 1.2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(textW + padX * 2);
  canvas.height = Math.ceil(lines.length * lineH + padY * 2);
  const g = canvas.getContext('2d');
  const r = Math.min(canvas.height / 2, LABEL_FONT * 0.7);
  g.beginPath();
  g.roundRect(2, 2, canvas.width - 4, canvas.height - 4, r);
  g.fillStyle = 'rgba(11,20,48,0.86)';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.stroke();
  g.font = font;
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, canvas.width / 2, padY + lineH * (i + 0.5)));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const el = document.createElement('a-plane');
  el.setAttribute('width', canvas.width * LABEL_M_POR_PX);
  el.setAttribute('height', canvas.height * LABEL_M_POR_PX);
  el.setAttribute('material', 'shader: flat; transparent: true; side: double');
  el.alturaM = canvas.height * LABEL_M_POR_PX;
  applyMap(el, tex);
  return el;
}

/** Aplica uma textura (canvas ou imagem) ao material de um plano/círculo do A-Frame. */
function applyMap(el, tex) {
  const go = () => {
    const mesh = el.getObject3D('mesh');
    mesh.material.map = tex;
    mesh.material.color?.set('#ffffff');
    mesh.material.needsUpdate = true;
  };
  if (el.hasLoaded) go();
  else el.addEventListener('loaded', go, { once: true });
}

/** Disco do ponto com o mesmo ícone do modo 2D (SVG do Lucide ou letra), desenhado em canvas. */
function iconDisc(h, isNav) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const fill = isNav ? COLORS.laranja : COLORS.azul;
  const ink = isNav ? '#0b1430' : '#ffffff';
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 10, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 14;
  g.strokeStyle = '#ffffff';
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const name = hotspotIconName(h, ctx.tour);
  if (hasIcon(name)) {
    const svg = icon(name, { size: 120 }).replace(/currentColor/g, ink);
    const img = new Image();
    img.onload = () => {
      g.drawImage(img, size / 2 - 60, size / 2 - 60, 120, 120);
      tex.needsUpdate = true;
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } else {
    g.fillStyle = ink;
    g.font = `800 ${name.length > 1 ? 96 : 120}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, size / 2, size / 2 + 6);
  }
  const el = document.createElement('a-circle');
  el.setAttribute('radius', 0.36);
  el.setAttribute('material', 'shader: flat; transparent: true; side: double');
  applyMap(el, tex);
  return el;
}

/** Textura da capa (baixada uma vez, na primeira vez em que a mira passa no ponto). */
function previewTexture(url) {
  if (!textureCache.has(url)) {
    textureCache.set(
      url,
      new Promise((resolve, reject) => {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            resolve(tex);
          },
          undefined,
          reject,
        );
      }),
    );
  }
  return textureCache.get(url);
}

function button(label, onClick, { width = 1.1, height = 0.2, primary = false, disabled = false } = {}) {
  const el = textPlane({
    width,
    height,
    title: label,
    align: 'center',
    size: Math.round((512 * height) / width) * 0.42,
    maxLines: 1,
    bg: disabled ? 'rgba(71,85,105,0.7)' : primary ? COLORS.laranja : COLORS.azul,
  });
  if (!disabled) {
    el.classList.add('clicavel');
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    el.addEventListener('mouseenter', () => el.object3D.scale.set(1.06, 1.06, 1));
    el.addEventListener('mouseleave', () => el.object3D.scale.set(1, 1, 1));
  }
  return el;
}

// ------------------------------------------------------------ componentes
function registerComponents() {
  if (AFRAME.components['seguir-olhar']) return;
  /** Mantém o botão de menu embaixo, girando devagar para o lado onde a pessoa olha. */
  AFRAME.registerComponent('seguir-olhar', {
    schema: { pitch: { default: -38 }, r: { default: 2.4 } },
    init() {
      this.yaw = 0;
      this.dir = new THREE.Vector3();
    },
    tick(_, dt) {
      const cam = this.el.sceneEl.camera;
      if (!cam) return;
      cam.getWorldDirection(this.dir);
      const target = Math.atan2(this.dir.x, -this.dir.z) * (180 / Math.PI);
      let diff = ((target - this.yaw + 540) % 360) - 180;
      if (Math.abs(diff) > 25) this.yaw += diff * Math.min(1, (dt || 16) / 400);
      const p = spherical(this.yaw, this.data.pitch, this.data.r);
      this.el.object3D.position.set(p.x, p.y + 1.6, p.z);
      this.el.object3D.lookAt(0, 1.6, 0);
    },
  });
}

function cameraYaw() {
  const dir = new THREE.Vector3();
  sceneEl.camera.getWorldDirection(dir);
  return Math.atan2(dir.x, -dir.z) * (180 / Math.PI);
}

function placeInFront(el, yaw, pitch, r) {
  const p = spherical(yaw, pitch, r);
  el.object3D.position.set(p.x, p.y + 1.6, p.z);
  el.object3D.lookAt(0, 1.6, 0);
}

// ------------------------------------------------------------ cena
/**
 * Troca de cena em duas etapas: some com os pontos da cena atual, espera a foto nova chegar
 * (a antiga continua no céu enquanto isso) e só então gira a vista e cria os pontos novos.
 * Assim ninguém clica num ponto da cena seguinte "por cima" da foto anterior.
 */
const ESPERA_MAX_MS = 20000; // se a foto falhar, os pontos aparecem mesmo assim
let carregando = false;
let trocaSeq = 0;
function loadScene(scene) {
  current = scene;
  closePanel();
  hotspotsEl.replaceChildren();
  focoAtual = null;
  pointBtn?.setAttribute('visible', false);
  const src = scene.media.srcLow ?? scene.media.src;
  const seq = ++trocaSeq;
  const concluir = () => {
    if (seq !== trocaSeq) return; // outra troca começou depois desta
    clearTimeout(timer);
    sky.removeEventListener('materialtextureloaded', concluir);
    setCarregando(false);
    // Alinha a vista inicial: gira o "rig" para que o yaw inicial fique à frente.
    rig.object3D.rotation.y = deg(scene.initialView?.yaw ?? 0);
    buildHotspots(scene);
  };
  let timer;
  if (sky.getAttribute('src') === src) {
    concluir();
    return;
  }
  setCarregando(true);
  sky.addEventListener('materialtextureloaded', concluir);
  timer = setTimeout(concluir, ESPERA_MAX_MS);
  sky.setAttribute('src', src);
}

function setCarregando(on) {
  carregando = on;
  avisoCarregando?.setAttribute('visible', on);
}

function buildHotspots(scene) {
  for (const h of scene.hotspots ?? []) {
    const group = document.createElement('a-entity');
    const p = spherical(h.position.yaw, h.position.pitch, R_HOTSPOT);
    group.object3D.position.set(p.x, p.y + 1.6, p.z);
    const isNav = h.type === 'navigation';
    const dot = iconDisc(h, isNav);
    dot.classList.add('clicavel');
    const label = labelPlane(h.label);
    // Logo abaixo do disco (raio 0,36) ou da prévia (meia altura 0,645), com uma folga pequena.
    const labelY = (acima) => `0 ${-(acima + 0.06 + label.alturaM / 2)} 0`;
    label.setAttribute('position', labelY(0.36));

    // Prévia: com a mira ou o laser em cima, o disco dá lugar à capa do ambiente.
    const prevUrl = hotspotPreview(h, ctx.tour);
    let preview;
    if (prevUrl) {
      preview = document.createElement('a-plane');
      preview.setAttribute('width', 1.9);
      preview.setAttribute('height', 1.19);
      preview.setAttribute('material', `shader: flat; color: #0b1430; side: double`);
      preview.setAttribute('visible', false);
      const borda = document.createElement('a-plane');
      borda.setAttribute('width', 2.0);
      borda.setAttribute('height', 1.29);
      borda.setAttribute('position', '0 0 -0.01');
      borda.setAttribute('material', `shader: flat; color: ${isNav ? COLORS.laranja : '#93c5fd'}; side: double`);
      preview.append(borda);
    }
    const focus = (on) => {
      // Em foco, o ponto chega um pouco mais perto para ficar na frente dos vizinhos.
      const q = spherical(h.position.yaw, h.position.pitch, on ? R_HOTSPOT - 0.6 : R_HOTSPOT);
      group.object3D.position.set(q.x, q.y + 1.6, q.z);
      if (preview) {
        preview.setAttribute('visible', on);
        dot.setAttribute('visible', !on);
        label.setAttribute('position', labelY(on ? 0.645 : 0.36));
        if (on && !preview.dataset.carregada) {
          preview.dataset.carregada = '1';
          previewTexture(thumbUrl(prevUrl, 400)).then((tex) => applyMap(preview, tex), () => {});
        }
      } else {
        dot.object3D.scale.set(on ? 1.2 : 1, on ? 1.2 : 1, 1);
      }
    };
    group.focus = focus;
    group.hotspot = h;
    // O disco continua sendo o alvo do clique; a prévia é só visual (e um pouco maior).
    dot.addEventListener('mouseenter', () => focus(true));
    dot.addEventListener('mouseleave', () => focus(false));
    dot.addEventListener('click', () => activate(h));
    group.append(dot, label);
    if (preview) group.append(preview);
    hotspotsEl.append(group);
    group.addEventListener('loaded', () => group.object3D.lookAt(0, 1.6, 0), { once: true });
  }
}

function activate(h) {
  if (h.type === 'navigation') navigate(h.target);
  else showInfo(h);
}

// ------------------------------------------------------------ ponto anterior/próximo
let focoAtual = null;
/** Gira o mundo para deixar o próximo ponto (em sentido horário) bem à frente e destaca a prévia. */
function cyclePoint(dir) {
  const groups = [...hotspotsEl.children];
  if (!groups.length) return;
  const cam = cameraYaw();
  const v = new THREE.Vector3();
  const rel = groups
    .map((g) => {
      g.object3D.getWorldPosition(v);
      const yaw = Math.atan2(v.x, -v.z) * (180 / Math.PI);
      return { g, d: ((yaw - cam + 540) % 360) - 180 };
    })
    .sort((a, b) => a.d - b.d);
  const idx = focoAtual ? rel.findIndex((r) => r.g === focoAtual) : -1;
  let next;
  if (idx >= 0) next = rel[(idx + dir + rel.length) % rel.length];
  else next = dir > 0 ? (rel.find((r) => r.d > 2) ?? rel[0]) : ([...rel].reverse().find((r) => r.d < -2) ?? rel.at(-1));
  rig.object3D.rotation.y += deg(next.d);
  focoAtual?.focus(false);
  focoAtual = next.g;
  focoAtual.focus(true);
  const h = next.g.hotspot;
  pointBtn.replaceChildren(button(h.type === 'navigation' ? `Ir: ${h.label}` : `Abrir: ${h.label}`, () => activate(h), { width: 1.9, height: 0.2, primary: true }));
  pointBtn.setAttribute('visible', true);
}

function snapTurn(degrees) {
  rig.object3D.rotation.y += deg(degrees);
}

function navigate(id) {
  // Durante a troca, cliques em outros destinos são ignorados.
  if (carregando) return;
  const scene = ctx.tour.byId.get(id);
  if (!scene || scene.id === current?.id) return closePanel();
  loadScene(scene);
  ctx.onNavigate(id);
}

// ------------------------------------------------------------ painéis
function closePanel() {
  panel?.replaceChildren();
  panel?.setAttribute('visible', false);
  menuBtn?.setAttribute('visible', true);
}

function openPanel(build) {
  panel.replaceChildren();
  build(panel);
  // Painel e câmera ficam fora do rig, então o yaw da câmera já é o do mundo.
  placeInFront(panel, cameraYaw(), -5, R_PANEL);
  panel.setAttribute('visible', true);
  menuBtn.setAttribute('visible', false);
}

function add(parent, el, x, y) {
  el.setAttribute('position', `${x} ${y} 0.01`);
  parent.append(el);
  return el;
}

function showInfo(h) {
  openPanel((p) => {
    const body = [h.card?.text, h.a11y?.description].filter(Boolean).join('\n\n') || 'Sem texto.';
    add(p, textPlane({ width: 2, height: 1.3, px: 1024, title: h.card?.title ?? h.label, body, size: 52, bodySize: 34 }), 0, 0.2);
    add(p, button('Fechar', closePanel, { primary: true, width: 0.8, height: 0.2 }), 0, -0.6);
  });
}

const PAGE = 6;

function showMenu() {
  openPanel((p) => {
    const cats = ctx.tour.categories
      .map((c) => ({ ...c, n: ctx.tour.scenes.filter((s) => s.category === c.id && !s.hidden).length }))
      .filter((c) => c.n > 0);
    add(p, textPlane({ width: 2.3, height: 0.24, title: 'Escolha uma área do tour', align: 'center', bg: 'rgba(15,23,42,0.85)', size: 46, maxLines: 1 }), 0, 0.95);
    cats.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      add(p, button(`${c.name} (${c.n})`, () => showScenes(c.id, 0), { width: 1.1, height: 0.2 }), col ? 0.58 : -0.58, 0.68 - row * 0.25);
    });
    const rows = Math.ceil(cats.length / 2);
    const yEnd = 0.68 - rows * 0.25 - 0.08;
    add(p, button('Fechar menu', closePanel, { width: 1.1, height: 0.2 }), -0.58, yEnd);
    add(p, button(simulating ? 'Sair da simulação' : 'Sair da VR', () => (simulating ? stopSimulation() : sceneEl.exitVR()), { width: 1.1, height: 0.2, primary: true }), 0.58, yEnd);
  });
}

function showScenes(catId, page) {
  openPanel((p) => {
    const cat = ctx.tour.categories.find((c) => c.id === catId);
    const scenes = ctx.tour.scenes.filter((s) => s.category === catId && !s.hidden);
    const pages = Math.ceil(scenes.length / PAGE);
    const title = pages > 1 ? `${cat.name} (${page + 1}/${pages})` : cat.name;
    add(p, textPlane({ width: 2.3, height: 0.24, title, align: 'center', bg: 'rgba(15,23,42,0.85)', size: 50, maxLines: 1 }), 0, 0.95);
    scenes.slice(page * PAGE, page * PAGE + PAGE).forEach((s, i) => {
      add(
        p,
        button(s.title, () => navigate(s.id), { width: 2.2, height: 0.2, primary: s.id === current?.id }),
        0,
        0.68 - i * 0.24,
      );
    });
    const y = 0.68 - PAGE * 0.24 - 0.04;
    add(p, button('‹ Voltar', showMenu, { width: 0.7, height: 0.2 }), -0.75, y);
    add(p, button('Anterior', () => showScenes(catId, page - 1), { width: 0.7, height: 0.2, disabled: page === 0 }), 0, y);
    add(p, button('Próxima', () => showScenes(catId, page + 1), { width: 0.7, height: 0.2, disabled: page >= pages - 1 }), 0.75, y);
  });
}

// ------------------------------------------------------------ API
export async function prepare(options) {
  ctx = options;
  const mod = await import('aframe');
  AFRAME = window.AFRAME ?? mod.default;
  THREE = AFRAME.THREE;
  registerComponents();

  sceneEl = document.createElement('a-scene');
  sceneEl.setAttribute('embedded', '');
  sceneEl.setAttribute('vr-mode-ui', 'enabled: false');
  sceneEl.setAttribute('loading-screen', 'enabled: false');
  sceneEl.setAttribute('renderer', 'colorManagement: true; maxCanvasWidth: 1920; maxCanvasHeight: 1920');
  sceneEl.setAttribute('xr-mode-ui', 'enabled: false');

  rig = document.createElement('a-entity');
  sky = document.createElement('a-sky');
  sky.setAttribute('rotation', '0 -90 0');
  sky.setAttribute('radius', 50);
  sky.setAttribute('crossorigin', 'anonymous');
  hotspotsEl = document.createElement('a-entity');
  rig.append(sky, hotspotsEl);

  const camera = document.createElement('a-entity');
  camera.setAttribute('camera', '');
  camera.setAttribute('position', '0 1.6 0');
  camera.setAttribute('look-controls', 'magicWindowTrackingEnabled: false');
  const cursor = document.createElement('a-entity');
  cursor.setAttribute('cursor', 'fuse: true; fuseTimeout: 1600');
  cursor.setAttribute('raycaster', 'objects: .clicavel; far: 30');
  cursor.setAttribute('position', '0 0 -1');
  cursor.setAttribute('geometry', 'primitive: ring; radiusInner: 0.012; radiusOuter: 0.018');
  cursor.setAttribute('material', 'shader: flat; color: #fff; opacity: 0.9; transparent: true');
  cursor.setAttribute('animation__fuse', 'property: scale; startEvents: fusing; from: 1 1 1; to: 0.4 0.4 0.4; dur: 1600');
  cursor.setAttribute('animation__reset', 'property: scale; startEvents: mouseleave; to: 1 1 1; dur: 150');
  camera.append(cursor);
  // Aviso discreto de carregamento, preso à vista, logo abaixo da mira.
  avisoCarregando = textPlane({ width: 0.42, height: 0.08, title: 'Carregando…', align: 'center', maxLines: 1, bg: 'rgba(11,20,48,0.8)' });
  avisoCarregando.setAttribute('position', '0 -0.16 -1.2');
  avisoCarregando.setAttribute('visible', false);
  avisoCarregando.setAttribute('animation', 'property: material.opacity; from: 1; to: 0.45; dir: alternate; loop: true; dur: 700; easing: easeInOutSine');
  camera.append(avisoCarregando);

  const hands = ['left', 'right'].map((hand) => {
    const el = document.createElement('a-entity');
    el.setAttribute('laser-controls', `hand: ${hand}`);
    el.setAttribute('raycaster', 'objects: .clicavel; far: 30; lineColor: #F97316; lineOpacity: 0.8');
    el.addEventListener('controllerconnected', () => {
      // Com controle na mão, a mira por olhar atrapalha: desliga.
      if (!gazeEnabled) return;
      gazeEnabled = false;
      cursor.setAttribute('cursor', 'fuse: false');
      cursor.setAttribute('visible', false);
      cursor.setAttribute('raycaster', 'enabled: false');
    });
    // Quest: B ou Y abre/fecha o menu; A ou X vai ao próximo ponto; alavanca para os lados gira 30°.
    const toggleMenu = () => (panel.getAttribute('visible') ? closePanel() : showMenu());
    el.addEventListener('bbuttondown', toggleMenu);
    el.addEventListener('ybuttondown', toggleMenu);
    el.addEventListener('abuttondown', () => cyclePoint(1));
    el.addEventListener('xbuttondown', () => cyclePoint(1));
    let turned = false;
    el.addEventListener('thumbstickmoved', (e) => {
      const x = e.detail.x;
      if (!turned && Math.abs(x) > 0.75) {
        turned = true;
        snapTurn(x > 0 ? -30 : 30);
      } else if (Math.abs(x) < 0.3) turned = false;
    });
    return el;
  });

  // Embaixo da vista, acompanhando o olhar, fica só um botão discreto (como no ThingLink).
  // Ele abre as opções acima dele: ponto anterior, menu e próximo ponto. Acima das opções
  // aparece "Ir: <ponto>" quando um ponto foi escolhido. As opções se fecham sozinhas.
  menuBtn = document.createElement('a-entity');
  menuBtn.setAttribute('seguir-olhar', '');
  add(menuBtn, button('☰', () => mostrarOpcoes(!opcoesAbertas), { width: 0.3, height: 0.2, primary: true }), 0, 0);
  opcoesEl = document.createElement('a-entity');
  add(menuBtn, opcoesEl, 0, 0.26);
  pointBtn = document.createElement('a-entity');
  pointBtn.setAttribute('visible', false);
  add(menuBtn, pointBtn, 0, 0.26);
  panel = document.createElement('a-entity');
  panel.setAttribute('visible', false);

  sceneEl.append(rig, camera, ...hands, menuBtn, panel);
  ctx.root.append(sceneEl);
  await new Promise((res) => (sceneEl.hasLoaded ? res() : sceneEl.addEventListener('loaded', res, { once: true })));

  sceneEl.addEventListener('exit-vr', () => {
    ctx.root.hidden = true;
    ctx.onExit?.(current?.id);
  });
}

/**
 * Simulação no computador (?vr=simular): mostra a mesma cena do modo VR na tela, sem óculos,
 * com o mouse fazendo o papel do laser. Serve para conferir a interface e tirar prints.
 */
export function simulate(scene) {
  if (!sceneEl) throw new Error('VR não preparada');
  simulating = true;
  ctx.root.hidden = false;
  sceneEl.querySelector('[cursor]').setAttribute('cursor', 'rayOrigin: mouse; fuse: false');
  loadScene(scene);
  // A cena foi criada escondida: recalcula o tamanho do canvas agora que está visível.
  requestAnimationFrame(() => sceneEl.resize?.());
}

export function stopSimulation() {
  simulating = false;
  ctx.root.hidden = true;
  ctx.onExit?.(current?.id);
}

export const isSimulating = () => simulating;

export async function enter(scene) {
  if (!sceneEl) throw new Error('VR não preparada');
  ctx.root.hidden = false;
  loadScene(scene);
  await sceneEl.enterVR();
}
