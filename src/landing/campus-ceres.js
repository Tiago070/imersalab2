import '../styles/base.css';
import '../styles/landing.css';
import { loadTour, playerUrl } from '../shared/tour.js';
import { initAnalytics } from '../shared/analytics.js';

const TOUR_ID = 'campus-ceres';
const $ = (s) => document.querySelector(s);

function link(params = {}) {
  return playerUrl(TOUR_ID, params);
}

async function main() {
  initAnalytics();
  $('#iniciar').href = link();
  $('#iniciar-audio').href = link({ mode: 'audio' });
  for (const a of document.querySelectorAll('a.modo')) {
    a.href = a.dataset.modo ? link({ mode: a.dataset.modo }) : link();
  }

  let tour;
  try {
    tour = await loadTour(TOUR_ID);
  } catch {
    $('#areas').innerHTML = '<li>Não foi possível carregar a lista de áreas. O tour pode ser aberto pelo botão acima.</li>';
    return;
  }
  const visiveis = tour.scenes.filter((s) => !s.hidden);
  $('#dados-tour').textContent = `${tour.scenes.length} ambientes em 360° · ${tour.categories.length} áreas · ${tour.routes?.length ?? 0} roteiros`;
  $('#creditos').textContent = (tour.tour.credits ?? []).join('. ');

  const areas = $('#areas');
  for (const c of tour.categories) {
    const cenas = visiveis.filter((s) => s.category === c.id);
    if (!cenas.length) continue;
    const capa = cenas.find((s) => s.media.thumb);
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'area';
    a.href = link({ scene: cenas[0].id });
    a.innerHTML = `${capa ? `<img src="${capa.media.thumb}" alt="" loading="lazy" />` : '<span class="area__sem-foto" aria-hidden="true">360°</span>'}<span class="area__texto"><b></b><span></span></span>`;
    a.querySelector('b').textContent = c.name;
    a.querySelector('.area__texto span').textContent = `${cenas.length} ${cenas.length === 1 ? 'ambiente' : 'ambientes'}`;
    li.append(a);
    areas.append(li);
  }

  if (tour.routes?.length) {
    $('#secao-roteiros').hidden = false;
    const ul = $('#roteiros');
    for (const r of tour.routes) {
      const li = document.createElement('li');
      li.innerHTML = '<a class="roteiro-card"><b></b><span></span><em></em></a>';
      const a = li.querySelector('a');
      a.href = link({ route: r.id });
      a.querySelector('b').textContent = r.title;
      a.querySelector('span').textContent = r.description ?? '';
      a.querySelector('em').textContent = `${r.scenes.length} paradas`;
      ul.append(li);
    }
  }
}

main();
