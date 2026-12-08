/**
 * Primeira tela imersiva: a vista aérea do campus em 360° ocupa a tela inteira.
 *
 * Entra como "pequeno planeta", abre girando devagar e a pessoa pode arrastar para olhar em volta.
 * Alguns pontos flutuantes levam direto para o local no tour. Só liga em tela larga, sem
 * "reduzir movimento", sem economia de dados e com WebGL; nos outros casos fica a foto com um
 * movimento lento de câmera feito em CSS (que também respeita "reduzir movimento").
 *
 * Acessibilidade: o 360° é decorativo para leitores de tela (aria-hidden) porque os mesmos destinos
 * estão nos atalhos em texto logo abaixo do botão principal. Tem botão de pausa (WCAG 2.2.2).
 */
import { loadTour } from '../shared/tour.js';
import { icon } from '../shared/icons.js';

const VELOCIDADE = 0.04; // rad/s
const INTRO_MS = 3400;
const PITCH = -0.68; // olhando para baixo, para os prédios (e não para a mata e o céu)
// Começa com Baú da Ciência e Quiosques à direita do título (fora da área do texto, de 1366 a 1920 px
// de largura); o giro traz o Alojamento logo em seguida e depois Viveiro, Agroindústria, Biblioteca,
// Campo de Futebol e, por último, a Piscina.
const YAW_INICIAL = -52;
const RETOMAR_MS = 7000; // depois que a pessoa solta, volta a girar sozinho

// Pontos espalhados em volta (yaw diferentes) para sempre haver algum à vista enquanto gira.
const PONTOS = [
  'bau-ciencia',
  'quiosques',
  'alojamentos-masc',
  'viveiro',
  'agroindustria',
  'biblioteca',
  'campo-futebol-atletismo',
  'piscina',
];

export function podeAnimar() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (!matchMedia('(min-width: 900px)').matches) return false;
  if (navigator.connection?.saveData) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const suave = (t) => 1 - Math.pow(1 - t, 3);
const rad = (g) => (g * Math.PI) / 180;

export async function iniciarImersivo(secao, tourId, tour) {
  const palco = secao?.querySelector('.imersivo__cena');
  if (!palco || !podeAnimar()) return;
  try {
    tour ??= await loadTour(tourId);
  } catch {
    return;
  }
  const cena = tour.byId.get(tour.tour.startScene);
  const src = cena?.media?.srcLow ?? cena?.media?.src;
  if (!src) return;

  const [{ Viewer }, { MarkersPlugin }] = await Promise.all([
    import('@photo-sphere-viewer/core'),
    import('@photo-sphere-viewer/markers-plugin'),
    import('@photo-sphere-viewer/core/index.css'),
    import('@photo-sphere-viewer/markers-plugin/index.css'),
  ]);

  const alvo = document.createElement('div');
  alvo.className = 'vitrine360';
  palco.append(alvo);

  const base = new URL('./player/', document.baseURI);
  const marcadores = PONTOS.map((id) => {
    const h = cena.hotspots?.find((x) => x.target === id);
    if (!h || !tour.byId.has(id)) return null;
    return {
      id,
      position: { yaw: rad(h.position.yaw), pitch: rad(h.position.pitch) },
      html: `<span class="imersivo-ponto"><span class="imersivo-ponto__ic">${icon(tour.byId.get(id).icon ?? 'map-pinned', { size: 16 })}</span>${h.label}</span>`,
      anchor: 'center center',
      data: { href: `${base.pathname}?tour=${encodeURIComponent(tourId)}&scene=${encodeURIComponent(id)}` },
    };
  }).filter(Boolean);

  const viewer = new Viewer({
    container: alvo,
    panorama: src,
    navbar: false,
    loadingTxt: '',
    loadingImg: null,
    mousewheel: false, // a roda continua rolando a página
    keyboard: false,
    touchmoveTwoFingers: true,
    moveInertia: true,
    fisheye: 2,
    defaultPitch: -Math.PI / 2,
    defaultYaw: rad(YAW_INICIAL),
    defaultZoomLvl: 0,
    plugins: [[MarkersPlugin, { markers: [] }]],
  });
  const plugin = viewer.getPlugin(MarkersPlugin);
  plugin.addEventListener('select-marker', ({ marker }) => {
    if (marker.data?.href) location.href = marker.data.href;
  });

  const pausa = document.createElement('button');
  pausa.type = 'button';
  pausa.className = 'vitrine360__pausa';
  pausa.hidden = true;
  const rotular = (parado) => {
    pausa.setAttribute('aria-pressed', String(parado));
    pausa.setAttribute('aria-label', parado ? 'Continuar o giro da vista 360°' : 'Pausar o giro da vista 360°');
    pausa.innerHTML = icon(parado ? 'play' : 'pause', { size: 18 });
  };
  rotular(false);
  secao.append(pausa);
  const dica = secao.querySelector('#imersivo-dica');

  let pausadoPelaPessoa = false;
  let arrastando = false;
  let soltouEm = 0;
  let visivel = true;
  let ultimo = 0;
  let inicio = 0;
  let introFeita = false;
  let quadro;

  // Pontos que passam por trás do título e dos botões somem, para não brigar com o texto.
  const conteudo = secao.querySelector('.imersivo__conteudo');
  const blocos = conteudo ? [...conteudo.children] : [];
  const esconderAtrasDoTexto = () => {
    const caixas = blocos.map((b) => b.getBoundingClientRect());
    for (const el of alvo.querySelectorAll('.psv-marker')) {
      const r = el.getBoundingClientRect();
      const bate = caixas.some((c) => r.left < c.right + 16 && r.right > c.left - 16 && r.top < c.bottom + 12 && r.bottom > c.top - 12);
      el.classList.toggle('atras-do-texto', bate);
    }
  };

  const passo = (t) => {
    quadro = requestAnimationFrame(passo);
    if (introFeita && visivel) esconderAtrasDoTexto();
    const dt = ultimo ? Math.min(0.1, (t - ultimo) / 1000) : 0;
    ultimo = t;
    if (!visivel || document.hidden) return;
    if (!inicio) inicio = t;
    const pos = viewer.getPosition();
    if (!introFeita) {
      // Pequeno planeta -> vista normal.
      const k = Math.min(1, (t - inicio) / INTRO_MS);
      const e = suave(k);
      viewer.setOption('fisheye', 2 * (1 - e));
      viewer.zoom(50 * e);
      viewer.rotate({ yaw: pos.yaw + VELOCIDADE * dt, pitch: -Math.PI / 2 + (Math.PI / 2 + PITCH) * e });
      if (k === 1) {
        introFeita = true;
        plugin.setMarkers(marcadores);
        secao.classList.add('com-pontos');
        if (dica) dica.hidden = false;
      }
      return;
    }
    if (pausadoPelaPessoa || arrastando || t - soltouEm < RETOMAR_MS) return;
    viewer.rotate({ yaw: pos.yaw + VELOCIDADE * dt, pitch: pos.pitch });
  };

  viewer.addEventListener(
    'ready',
    () => {
      secao.classList.add('com-360', 'vitrine-viva');
      pausa.hidden = false;
      quadro = requestAnimationFrame(passo);
    },
    { once: true },
  );

  // Interação da pessoa: durante a abertura espera; depois, o arraste manda.
  alvo.addEventListener('pointerdown', () => {
    if (!introFeita) return;
    arrastando = true;
    if (dica) dica.hidden = true;
  });
  addEventListener('pointerup', () => {
    if (arrastando) {
      arrastando = false;
      soltouEm = performance.now();
    }
  });

  pausa.addEventListener('click', () => {
    pausadoPelaPessoa = !pausadoPelaPessoa;
    soltouEm = 0;
    rotular(pausadoPelaPessoa);
  });

  new IntersectionObserver(([e]) => (visivel = e.isIntersecting)).observe(secao);
  addEventListener('pagehide', () => cancelAnimationFrame(quadro));
}
