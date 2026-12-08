import { config } from './config.js';

/**
 * Métricas de visita sem cookies e sem identificar ninguém (Cloudflare Web Analytics).
 * Só carrega se houver token em config.js e se o navegador não pedir "Do Not Track" / GPC.
 */
export function initAnalytics() {
  const token = config.cloudflareAnalyticsToken;
  if (!token || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.dataset.cfBeacon = JSON.stringify({ token, spa: true });
  document.head.appendChild(s);
}
