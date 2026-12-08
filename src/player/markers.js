/**
 * Marcadores no estilo ThingLink: círculo com o ícone do lugar e rótulo com o nome.
 * Navegação: laranja, com o ícone da cena de destino (livro para biblioteca, letra para bloco...).
 * Informação: azul, com "i".
 */
import { icon, hasIcon } from '../shared/icons.js';

const FALLBACK = { navigation: 'arrow-up-right', info: 'info', media: 'camera', sound: 'volume-2', 'sensory-bridge': 'hand-heart' };

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Nome do ícone de um ponto: o próprio, o da cena de destino ou o padrão do tipo. */
export function hotspotIconName(h, tour) {
  if (h.icon) return h.icon;
  if (h.type === 'navigation') {
    if (h.target === tour?.tour?.startScene && /vista a[ée]rea/i.test(h.label)) return 'drone';
    const t = tour?.byId?.get(h.target);
    if (t?.icon) return t.icon;
  }
  return FALLBACK[h.type] ?? 'info';
}

/** HTML do ícone: SVG quando é nome de ícone, selo de texto quando são letras/números. */
export function iconHtml(name, size = 22) {
  if (hasIcon(name)) return icon(name, { size });
  return `<span class="hs__letra">${escapeHtml(name)}</span>`;
}

export function hotspotMarker(h, tour) {
  const label = escapeHtml(h.label);
  return {
    id: h.id,
    position: { yaw: `${h.position.yaw}deg`, pitch: `${h.position.pitch}deg` },
    html: `<span class="hs hs--${h.type}"><span class="hs__dot">${iconHtml(hotspotIconName(h, tour))}</span><span class="hs__label">${label}</span></span>`,
    size: { width: 44, height: 44 },
    anchor: 'center center',
    className: 'hs-marker',
    data: { hotspot: h },
  };
}
