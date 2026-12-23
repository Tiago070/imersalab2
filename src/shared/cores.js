/**
 * Cores da marca de uma instituição aplicadas à página do tour, sem perder contraste (WCAG AA).
 * JavaScript puro: roda no build (Node) e na prévia do editor (navegador).
 */
const BRANCO = '#ffffff';
const TINTA = '#111827'; // mesma cor de --tinta em base.css
const SUPERFICIE_ESCURA = '#182135'; // --superficie do modo escuro em base.css
export const COR_PADRAO = '#1e3a8a';
export const DESTAQUE_PADRAO = '#f97316';

export const ehCor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

function luminancia(cor) {
  const [r, g, b] = rgb(cor).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste entre duas cores (1 a 21). */
export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Mistura `cor` com `outra`; parte = quanto de `outra` entra (0 a 1). */
export function misturar(cor, outra, parte) {
  const o = rgb(outra);
  return hex(rgb(cor).map((v, i) => v + (o[i] - v) * parte));
}

/** Escurece a cor só o necessário para ela ser legível sobre `fundo`. */
export function escurecerAte(cor, fundo, minimo = 4.5) {
  let c = cor;
  for (let p = 0.04; contraste(c, fundo) < minimo && p <= 1; p += 0.04) c = misturar(cor, '#000000', p);
  return c;
}

/** Clareia a cor só o necessário para ela ser legível sobre `fundo` (modo escuro). */
export function clarearAte(cor, fundo, minimo = 4.5) {
  let c = cor;
  for (let p = 0.04; contraste(c, fundo) < minimo && p <= 1; p += 0.04) c = misturar(cor, BRANCO, p);
  return c;
}

/** Cor de texto legível sobre `fundo`: a tinta do site, branco ou, no meio-termo, preto. */
export const textoSobre = (fundo) => [TINTA, BRANCO, '#000000'].find((t) => contraste(t, fundo) >= 4.5);

/**
 * Variáveis CSS da página do tour a partir de { color, accent } (os dois são opcionais).
 * As que começam com --escuro- são os valores do modo escuro, aplicados em site.css.
 */
export function variaveisDaMarca(marca = {}) {
  const cor = ehCor(marca.color) ? marca.color.toLowerCase() : COR_PADRAO;
  // Legível com texto branco por cima e também como texto sobre o próprio tom claro.
  const principal = escurecerAte(cor, misturar(cor, BRANCO, 0.93));
  const destaque = ehCor(marca.accent) ? marca.accent.toLowerCase() : DESTAQUE_PADRAO;
  const claro = misturar(destaque, BRANCO, 0.93);
  const sobre = textoSobre(destaque);
  // No hover o botão se afasta da cor do texto, para o contraste nunca cair.
  const realce = misturar(destaque, sobre === BRANCO ? '#000000' : BRANCO, 0.15);
  const claroEscuro = misturar(SUPERFICIE_ESCURA, destaque, 0.12);
  const azulClaroEscuro = misturar(SUPERFICIE_ESCURA, cor, 0.12);
  return {
    '--azul': principal,
    '--azul-texto': principal,
    '--azul-escuro': misturar(principal, '#000000', 0.45),
    '--azul-noite': misturar(principal, '#000000', 0.65),
    '--azul-claro': misturar(cor, BRANCO, 0.93),
    '--laranja': destaque,
    '--laranja-hover': escurecerAte(destaque, BRANCO, 5.5),
    '--laranja-texto': escurecerAte(destaque, claro),
    '--laranja-claro': claro,
    '--laranja-borda': misturar(destaque, BRANCO, 0.7),
    '--laranja-realce': realce,
    '--sobre-laranja': sobre,
    '--escuro-azul-texto': clarearAte(cor, azulClaroEscuro),
    '--escuro-azul-claro': azulClaroEscuro,
    '--escuro-laranja-texto': clarearAte(destaque, claroEscuro),
    '--escuro-laranja-claro': claroEscuro,
    '--escuro-laranja-borda': misturar(SUPERFICIE_ESCURA, destaque, 0.4),
  };
}
