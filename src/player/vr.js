/**
 * Modo de realidade virtual (WebXR) com A-Frame, carregado só em aparelhos que suportam VR.
 *
 * - Céu 360° com a mesma imagem da cena (versão leve, quando existe).
 * - Hotspots clicáveis com o controle (laser) ou pelo olhar (mira com tempo).
 * - Botão "Menu" que acompanha o olhar na parte de baixo da vista e abre um painel
 *   com categorias e cenas, paginado, além de "Sair da VR".
 * - Textos desenhados em canvas, para os acentos aparecerem corretamente.
 *
 * Convenção de ângulos: a mesma do tour.json (yaw positivo para a direita, pitch positivo para cima).
 */

let AFRAME;
let THREE;
let ctx; // { root, tour, getScene, onNavigate, onExit }
let sceneEl, rig, sky, hotspotsEl, menuBtn, panel;
let current;
let gazeEnabled = true;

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
    const lines = wrap(g, opts.title, canvas.width - pad * 2).slice(0, opts.maxLines ?? 2);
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
function loadScene(scene) {
  current = scene;
  closePanel();
  sky.setAttribute('src', scene.media.srcLow ?? scene.media.src);
  // Alinha a vista inicial: gira o "rig" para que o yaw inicial fique à frente.
  rig.object3D.rotation.y = deg(scene.initialView?.yaw ?? 0);
  hotspotsEl.replaceChildren();
  for (const h of scene.hotspots ?? []) {
    const group = document.createElement('a-entity');
    const p = spherical(h.position.yaw, h.position.pitch, R_HOTSPOT);
    group.object3D.position.set(p.x, p.y + 1.6, p.z);
    const isNav = h.type === 'navigation';
    const dot = document.createElement('a-circle');
    dot.setAttribute('radius', 0.32);
    dot.setAttribute('material', `shader: flat; color: ${isNav ? COLORS.laranja : COLORS.azul}; opacity: 0.95; transparent: true; side: double`);
    dot.classList.add('clicavel');
    const icon = document.createElement('a-ring');
    icon.setAttribute('radius-inner', 0.24);
    icon.setAttribute('radius-outer', 0.3);
    icon.setAttribute('material', 'shader: flat; color: #fff; side: double');
    icon.setAttribute('position', '0 0 0.01');
    dot.append(icon);
    const label = textPlane({ width: 2.2, height: 0.42, title: isNav ? `→ ${h.label}` : h.label, align: 'center', size: 64, maxLines: 2 });
    label.setAttribute('position', '0 -0.62 0');
    label.setAttribute('visible', false);
    dot.addEventListener('mouseenter', () => {
      label.setAttribute('visible', true);
      dot.object3D.scale.set(1.2, 1.2, 1.2);
    });
    dot.addEventListener('mouseleave', () => {
      label.setAttribute('visible', false);
      dot.object3D.scale.set(1, 1, 1);
    });
    dot.addEventListener('click', () => {
      if (isNav) navigate(h.target);
      else showInfo(h);
    });
    group.append(dot, label);
    hotspotsEl.append(group);
    group.addEventListener('loaded', () => group.object3D.lookAt(0, 1.6, 0), { once: true });
  }
}

function navigate(id) {
  const scene = ctx.tour.byId.get(id);
  if (!scene) return;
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
    add(p, button('Sair da VR', () => sceneEl.exitVR(), { width: 1.1, height: 0.2, primary: true }), 0.58, yEnd);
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
    return el;
  });

  menuBtn = button('☰ Menu', showMenu, { width: 0.7, height: 0.2, primary: true });
  menuBtn.setAttribute('seguir-olhar', '');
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

export async function enter(scene) {
  if (!sceneEl) throw new Error('VR não preparada');
  ctx.root.hidden = false;
  loadScene(scene);
  await sceneEl.enterVR();
}
