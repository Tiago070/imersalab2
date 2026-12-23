/**
 * Service worker do ImersaLab: só entrega, sem internet, o que o visitante pediu para baixar.
 * Ele é registrado apenas quando alguém clica em "Baixar este tour" no player (src/shared/offline.js),
 * que também é quem enche e esvazia os caches. Quem nunca baixou um tour não passa por aqui.
 *
 * Regras: páginas e tour.json vêm da rede sempre que ela responde (o cache é só a reserva), para ninguém
 * ficar preso numa versão antiga; fotos, sons e arquivos com código no nome vêm primeiro do cache.
 */
const BASE = new URL('./', self.location).pathname;
const CACHE_APP = 'imersalab-app';
const PREFIXO_TOUR = 'imersalab-tour-';
const ESPERA_REDE_MS = 6000; // sinal fraco demais conta como sem internet

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // cache "reload": é o próprio download, que precisa da versão do servidor.
  if (request.method !== 'GET' || request.cache === 'reload') return;
  const url = new URL(request.url);
  const nosso = url.origin === self.location.origin && url.pathname.startsWith(BASE);
  const caminho = nosso ? url.pathname.slice(BASE.length) : '';
  if (request.mode === 'navigate') {
    if (nosso) e.respondWith(pagina(request, caminho));
  } else if (/^tours\/[a-z0-9-]+\/tour\.json$/.test(caminho)) {
    e.respondWith(redePrimeiro(request, () => guardado(request)));
  } else {
    e.respondWith(guardado(request).then((r) => r ?? fetch(request)));
  }
});

const procurar = (cache, chave) => caches.open(cache).then((c) => c.match(chave, { ignoreVary: true }));

async function guardado(request) {
  const r = await caches.match(request.url, { ignoreVary: true });
  const faixa = r && request.headers.get('range');
  return faixa ? parcial(r, faixa) : r;
}

/** Áudio pede o arquivo em pedaços (Range); o Safari não toca se a resposta vier inteira. */
async function parcial(resposta, faixa) {
  const [, de, ate] = /^bytes=(\d*)-(\d*)$/.exec(faixa) ?? [];
  const blob = await resposta.blob();
  if (de === undefined || (!de && !ate)) return new Response(blob, { headers: resposta.headers });
  const inicio = de ? Number(de) : Math.max(0, blob.size - Number(ate));
  const fim = de && ate ? Math.min(Number(ate), blob.size - 1) : blob.size - 1;
  if (inicio > fim) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${blob.size}` } });
  return new Response(blob.slice(inicio, fim + 1), {
    status: 206,
    headers: {
      'content-type': resposta.headers.get('content-type') ?? 'application/octet-stream',
      'content-range': `bytes ${inicio}-${fim}/${blob.size}`,
      'content-length': String(fim - inicio + 1),
      'accept-ranges': 'bytes',
    },
  });
}

/** A rede, ou a reserva se ela falhar ou demorar. Sem reserva, espera a rede o quanto for preciso. */
async function redePrimeiro(request, reserva) {
  const rede = fetch(request);
  let relogio;
  const demora = new Promise((_, falhar) => (relogio = setTimeout(() => falhar(new Error('rede lenta')), ESPERA_REDE_MS)));
  try {
    return await Promise.race([rede, demora]);
  } catch {
    return (await reserva()) ?? rede;
  } finally {
    clearTimeout(relogio);
  }
}

async function pagina(request, caminho) {
  return redePrimeiro(request, async () => {
    if (/^player\/(index\.html)?$/.test(caminho)) return procurar(CACHE_APP, `${BASE}player/`);
    const id = /^tours\/([a-z0-9-]+)\//.exec(caminho)?.[1];
    // A página de apresentação não é baixada; quem abre o tour por ela vai direto ao player.
    if (id && (await tituloBaixado(id))) return Response.redirect(`${BASE}player/?tour=${id}`);
    return undefined;
  }).catch(semInternet);
}

async function tituloBaixado(id) {
  const r = await caches.match(`${BASE}tours/${id}/tour.json`, { cacheName: PREFIXO_TOUR + id, ignoreVary: true });
  return r && (await r.json()).tour.title;
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function semInternet() {
  const ids = (await caches.keys()).filter((k) => k.startsWith(PREFIXO_TOUR)).map((k) => k.slice(PREFIXO_TOUR.length));
  const tours = (await Promise.all(ids.map(async (id) => [id, await tituloBaixado(id)]))).filter(([, titulo]) => titulo);
  const lista = tours.map(([id, titulo]) => `<li><a href="${BASE}player/?tour=${id}">${esc(titulo)}</a></li>`).join('');
  return new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sem internet | ImersaLab</title>
<style>body{font:1.1rem/1.6 system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.5rem;color:#111827}a{color:#1e3a8a;display:inline-block;padding:.5rem 0}</style></head>
<body><main><h1>Você está sem internet</h1><p>${lista ? 'Estes tours estão baixados neste aparelho:' : 'Nenhum tour foi baixado neste aparelho.'}</p><ul>${lista}</ul></main></body></html>`,
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}
