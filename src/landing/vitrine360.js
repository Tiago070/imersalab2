/**
 * Vitrine viva: a foto 360° da vista aérea entra como "pequeno planeta" e se abre girando devagar.
 *
 * Só liga quando faz sentido: tela larga, sem "reduzir movimento", sem economia de dados e com WebGL.
 * Nos outros casos fica a foto estática que já está na página. Tem botão de pausa (WCAG 2.2.2),
 * para sozinha quando a vitrine sai da tela ou a aba fica oculta, e não recebe cliques
 * (o cartão inteiro continua sendo o link para o tour).
 */
import { loadTour } from '../shared/tour.js';
import { icon } from '../shared/icons.js';

const VELOCIDADE = 0.045; // rad/s, uma volta a cada ~2,3 min
const INTRO_MS = 3200;

function podeAnimar() {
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

export async function iniciarVitrine360(link, tourId) {
  if (!link || !podeAnimar()) return;
  let tour;
  try {
    tour = await loadTour(tourId);
  } catch {
    return;
  }
  const cena = tour.byId.get(tour.tour.startScene);
  const src = cena?.media?.srcLow ?? cena?.media?.src;
  if (!src) return;

  const [{ Viewer }] = await Promise.all([import('@photo-sphere-viewer/core'), import('@photo-sphere-viewer/core/index.css')]);

  const alvo = document.createElement('div');
  alvo.className = 'vitrine360';
  alvo.setAttribute('aria-hidden', 'true');
  link.prepend(alvo);

  const viewer = new Viewer({
    container: alvo,
    panorama: src,
    navbar: false,
    loadingTxt: '',
    loadingImg: null,
    mousewheel: false,
    keyboard: false,
    touchmoveTwoFingers: false,
    fisheye: 2,
    defaultPitch: -Math.PI / 2,
    defaultYaw: ((cena.initialView?.yaw ?? 0) * Math.PI) / 180,
    defaultZoomLvl: 0,
  });

  // Botão de pausa fica fora do link (um botão dentro de link não é permitido).
  const pausa = document.createElement('button');
  pausa.type = 'button';
  pausa.className = 'vitrine360__pausa';
  const rotular = (parado) => {
    pausa.setAttribute('aria-pressed', String(parado));
    pausa.setAttribute('aria-label', parado ? 'Continuar a animação da vista 360°' : 'Pausar a animação da vista 360°');
    pausa.innerHTML = icon(parado ? 'play' : 'pause', { size: 18 });
  };
  pausa.hidden = true;
  link.parentElement.append(pausa);

  let pausadoPelaPessoa = false;
  let visivel = true;
  let ultimo = 0;
  let inicio = 0;
  let quadro;

  const passo = (t) => {
    quadro = requestAnimationFrame(passo);
    if (pausadoPelaPessoa || !visivel || document.hidden) {
      ultimo = t;
      return;
    }
    const dt = ultimo ? Math.min(0.1, (t - ultimo) / 1000) : 0;
    ultimo = t;
    const pos = viewer.getPosition();
    if (!inicio) inicio = t;
    const k = Math.min(1, (t - inicio) / INTRO_MS);
    if (k < 1) {
      // Pequeno planeta -> vista normal, levemente olhando para baixo.
      const e = suave(k);
      viewer.setOption('fisheye', 2 * (1 - e));
      viewer.zoom(55 * e);
      viewer.rotate({ yaw: pos.yaw + VELOCIDADE * dt, pitch: -Math.PI / 2 + (Math.PI / 2 - 0.42) * e });
    } else {
      viewer.rotate({ yaw: pos.yaw + VELOCIDADE * dt, pitch: -0.42 });
    }
  };

  viewer.addEventListener(
    'ready',
    () => {
      link.classList.add('vitrine-viva');
      pausa.hidden = false;
      rotular(false);
      quadro = requestAnimationFrame(passo);
    },
    { once: true },
  );

  pausa.addEventListener('click', () => {
    pausadoPelaPessoa = !pausadoPelaPessoa;
    rotular(pausadoPelaPessoa);
  });
  rotular(false);

  new IntersectionObserver(([e]) => (visivel = e.isIntersecting)).observe(link);
  addEventListener('pagehide', () => cancelAnimationFrame(quadro));
}
