/** Marcadores no estilo ThingLink: círculo com ícone, rótulo ao passar o mouse ou sempre visível ("Nomes"). */

export const ICONS = {
  navigation:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 11v6"/><circle cx="12" cy="7" r="0.6" fill="currentColor"/></svg>',
  media:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M9 7v10l8-5z"/></svg>',
  sound:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 10v4h3l4 3V7L8 10z" fill="currentColor"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/></svg>',
  'sensory-bridge':
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/></svg>',
};

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function hotspotMarker(h) {
  const label = escapeHtml(h.label);
  return {
    id: h.id,
    position: { yaw: `${h.position.yaw}deg`, pitch: `${h.position.pitch}deg` },
    html: `<span class="hs hs--${h.type}"><span class="hs__dot">${ICONS[h.type] ?? ICONS.info}</span><span class="hs__label">${label}</span></span>`,
    size: { width: 44, height: 44 },
    anchor: 'center center',
    className: 'hs-marker',
    data: { hotspot: h },
  };
}
