/** Comportamentos comuns das páginas do site (não do player). */
import { hydrateIcons } from './icons.js';
import { initAnalytics } from './analytics.js';
import { botaoTema } from './tema.js';

export const LOGO = 'https://res.cloudinary.com/duay00cii/image/upload/w_480,q_auto,f_auto/v1777036824/LogoImersaLab_fl9two.png';

export function initSite({ metricas = true } = {}) {
  document.documentElement.classList.add('js');
  document.querySelector('.site-header__barra .marca')?.after(botaoTema('icon-btn tema-btn'));
  hydrateIcons();
  if (metricas) initAnalytics();

  // Luz que segue o mouse nos cartões (efeito só visual; sem mouse, nada acontece)
  if (matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', (e) => {
      const el = e.target.closest?.('.cartao-info, .modo, .area, .roteiro-card, .tour-card');
      if (!el) return;
      el.classList.add('luz');
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  // Menu no celular
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.site-nav');
  if (toggle && nav) {
    const set = (open) => {
      nav.classList.toggle('aberto', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    };
    toggle.addEventListener('click', () => set(!nav.classList.contains('aberto')));
    nav.addEventListener('click', (e) => e.target.closest('a') && set(false));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && nav.classList.contains('aberto') && (set(false), toggle.focus()));
  }

  // Item do menu da seção visível
  const links = [...document.querySelectorAll('.site-nav a[href^="#"]')];
  const sections = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if (sections.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          for (const a of links) a.toggleAttribute('aria-current', a.getAttribute('href') === `#${en.target.id}`);
          for (const a of links) if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true');
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    sections.forEach((s) => io.observe(s));
  }

  // Entrada suave dos blocos
  const items = document.querySelectorAll('.surge');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) if (en.isIntersecting) (en.target.classList.add('visivel'), io.unobserve(en.target));
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    items.forEach((el) => io.observe(el));
  } else items.forEach((el) => el.classList.add('visivel'));

  for (const el of document.querySelectorAll('[data-ano]')) el.textContent = new Date().getFullYear();
}
