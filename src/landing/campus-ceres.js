import '../styles/base.css';
import '../styles/site.css';
import { loadTour, playerUrl } from '../shared/tour.js';
import { initSite } from '../shared/site.js';
import { icon } from '../shared/icons.js';

const TOUR_ID = 'campus-ceres';
const $ = (s) => document.querySelector(s);
const link = (params = {}) => playerUrl(TOUR_ID, params);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

initSite();
for (const a of document.querySelectorAll('.js-iniciar')) a.href = a.dataset.modo ? link({ mode: a.dataset.modo }) : link();

async function main() {
  let tour;
  try {
    tour = await loadTour(TOUR_ID);
  } catch {
    $('#lista-areas').innerHTML = '<li class="aviso">Não foi possível carregar a lista de áreas agora. O tour pode ser aberto pelo botão "Iniciar o tour".</li>';
    return;
  }
  const visiveis = tour.scenes.filter((s) => !s.hidden);
  const [amb, areas, rot] = $('#dados-tour').querySelectorAll('b');
  amb.textContent = tour.scenes.length;
  areas.textContent = tour.categories.length;
  rot.textContent = tour.routes?.length ?? 0;

  const ul = $('#lista-areas');
  for (const c of tour.categories) {
    const cenas = visiveis.filter((s) => s.category === c.id);
    if (!cenas.length) continue;
    const capa = cenas.find((s) => s.media.thumb);
    const li = document.createElement('li');
    li.className = 'surge visivel';
    const a = document.createElement('a');
    a.className = 'area';
    a.href = link({ scene: cenas[0].id });
    a.innerHTML = `<span class="area__img">${
      capa ? `<img src="${capa.media.thumb.replace('/upload/', '/upload/w_560,q_auto,f_auto/')}" alt="" loading="lazy" />` : ''
    }<span class="area__icone">${icon(c.icon, { size: 20 })}</span></span><span class="area__texto"><b></b><span></span></span>`;
    a.querySelector('b').textContent = c.name;
    a.querySelector('.area__texto span').textContent = plural(cenas.length, 'ambiente', 'ambientes');
    li.append(a);
    ul.append(li);
  }

  const ulr = $('#lista-roteiros');
  for (const r of tour.routes ?? []) {
    const primeira = tour.byId.get(r.scenes[0]);
    const li = document.createElement('li');
    li.className = 'surge visivel';
    li.innerHTML = `<a class="roteiro-card"><span class="icone-bolha">${icon('route')}</span><b></b><span class="roteiro-card__desc"></span><span class="roteiro-card__meta"></span></a>`;
    const a = li.querySelector('a');
    a.href = link({ route: r.id });
    a.querySelector('b').textContent = r.title;
    a.querySelector('.roteiro-card__desc').textContent = r.description ?? '';
    a.querySelector('.roteiro-card__meta').textContent = `${plural(r.scenes.length, 'parada', 'paradas')} · começa em ${primeira?.title ?? ''}`;
    ulr.append(li);
  }
}

main();
