import raw from './icons-data.js';

/** SVG de um ícone (decorativo: aria-hidden). Lucide (ISC) e GitHub (Simple Icons, CC0). */
export function icon(name, { size = 24 } = {}) {
  let svg = raw[name];
  if (!svg) return '';
  svg = svg
    .replace(/<!--[\s\S]*?-->/, '')
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(' role="img"', '')
    .trim();
  const head = svg.slice(0, svg.indexOf('>'));
  if (!/\swidth="/.test(head)) svg = svg.replace('<svg', '<svg width="24" height="24" fill="currentColor"');
  return svg
    .replace('<svg', '<svg aria-hidden="true" focusable="false"')
    .replace(/width="24"/, `width="${size}"`)
    .replace(/height="24"/, `height="${size}"`);
}

/** Preenche todo elemento com data-icon="nome" (ícones decorativos das páginas). */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    if (el.firstElementChild) continue;
    el.innerHTML = icon(el.dataset.icon, { size: Number(el.dataset.size) || 24 });
  }
}

export const hasIcon = (name) => Object.hasOwn(raw, name);
