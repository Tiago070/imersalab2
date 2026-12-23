import { HASH_TEMA } from './gerado/tema.js';

/** Conteúdo de terceiros: só o código do próprio ImersaLab roda na página, venha o que vier no tour. */
export const CSP = [
  "default-src 'self'",
  `script-src 'self' '${HASH_TEMA}' https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: data: blob:",
  "connect-src 'self' https: data: blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  'frame-src https://www.youtube-nocookie.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');
