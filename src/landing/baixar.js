/** Bloco "Baixe para visitar sem internet" da página de um tour. */
import { loadTour } from '../shared/tour.js';
import { suportado } from '../shared/offline.js';

/** Mostra o bloco e o atalho do alto. O tour e o tamanho só são consultados quando o bloco aparece na tela. */
export function iniciarDownload(tourId) {
  const secao = document.querySelector('#baixar');
  if (!secao || !suportado()) return;
  secao.hidden = false;
  for (const a of document.querySelectorAll('.js-baixar')) a.hidden = false;
  if (location.hash === '#baixar') secao.scrollIntoView(); // estava escondido quando o navegador procurou a âncora
  const vigia = new IntersectionObserver(
    async (vistos) => {
      if (!vistos.some((v) => v.isIntersecting)) return;
      vigia.disconnect();
      try {
        const [tour, { montarPainelOffline }] = await Promise.all([loadTour(tourId), import('../player/painel-offline.js')]);
        const conferir = await montarPainelOffline({ tour, secao });
        await conferir();
      } catch (err) {
        console.error(err);
        secao.querySelector('#offline-texto').textContent = 'Não foi possível preparar o download agora. Recarregue a página para tentar de novo.';
      }
    },
    { rootMargin: '200px' },
  );
  vigia.observe(secao);
}
