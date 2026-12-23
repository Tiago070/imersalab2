/** Página de um tour: já vem pronta do build. Sem data-tour, é a prévia do rascunho do editor. */
import '../styles/base.css';
import '../styles/site.css';
import { initSite } from '../shared/site.js';
import { iniciarDownload } from './baixar.js';

async function previa() {
  const [{ carregarRascunhoParaPlayer }, { cabecaDaPagina, corpoDaPagina, estiloDaPagina }] = await Promise.all([
    import('../shared/rascunho.js'),
    import('../shared/pagina-tour.js'),
  ]);
  const chave = new URLSearchParams(location.search).get('rascunho');
  const base = import.meta.env.BASE_URL;
  const caixa = document.getElementById('pagina');
  try {
    const tour = await carregarRascunhoParaPlayer(chave);
    document.documentElement.lang = tour.tour.lang;
    document.head.insertAdjacentHTML('beforeend', cabecaDaPagina(tour).replace(/<title>.*?<\/title>/s, ''));
    document.title = `Prévia: ${tour.tour.title}`;
    document.body.style.cssText = estiloDaPagina(tour);
    caixa.innerHTML = corpoDaPagina(tour, {
      base,
      player: (params = {}) => `${base}player/?${new URLSearchParams({ rascunho: chave ?? '1', tour: tour.tour.id, ...params })}`,
    });
  } catch (err) {
    caixa.innerHTML = '<p class="container" role="alert"></p>';
    caixa.firstElementChild.textContent = err.message;
  }
}

if (document.body.dataset.tour) {
  initSite();
  iniciarDownload(document.body.dataset.tour);
} else previa().then(() => initSite({ metricas: false })); // a prévia não conta visita
