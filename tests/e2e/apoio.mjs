// Peças comuns dos testes no navegador do editor: servidor, navegador, fotos de teste, GitHub e R2 simulados.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const ok = (msg) => process.stderr.write(`✓ ${msg}\n`);

/** Serve uma pasta já construída com o vite preview. */
export async function servir(porta, { raiz = process.cwd() } = {}) {
  const base = `http://localhost:${porta}/imersalab2/`;
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(porta), '--strictPort', '--bypass-lock'], { cwd: raiz, stdio: 'ignore' });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base)).ok) return { base, parar: () => proc.kill('SIGTERM') };
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill('SIGTERM');
  throw new Error('vite preview não respondeu');
}

export const abrirNavegador = () =>
  chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

/** Fotos JPEG geradas no navegador: 2:1 por padrão, uma por cor. */
export async function gerarFotos(page, cores, { largura = 2048, altura = 1024 } = {}) {
  await page.goto('about:blank');
  const b64 = await page.evaluate(
    ({ cores, largura, altura }) =>
      cores.map((cor) => {
        const c = document.createElement('canvas');
        c.width = largura;
        c.height = altura;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, largura, 0);
        grad.addColorStop(0, cor);
        grad.addColorStop(1, '#f97316');
        g.fillStyle = grad;
        g.fillRect(0, 0, largura, altura);
        return c.toDataURL('image/jpeg', 0.8).split(',')[1];
      }),
    { cores, largura, altura },
  );
  return b64.map((b) => Buffer.from(b, 'base64'));
}

/** Um tom curto em WAV, para os testes de áudio. */
export function gerarWav(segundos = 1, hz = 440) {
  const taxa = 8000;
  const n = segundos * taxa;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(taxa, 24);
  b.writeUInt32LE(taxa * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / taxa) * 8000), 44 + i * 2);
  return b;
}

/** Nada sai para a internet: imagens externas viram uma foto de teste e o resto é bloqueado. */
export const isolarRede = (ctx, jpeg) =>
  ctx.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.request().resourceType() === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } })
      : route.abort(),
  );

/** Marca o tutorial como já visto: ele cobre a tela e tem teste próprio. */
export const semTutorial = (ctx) => ctx.addInitScript(() => {
  try {
    localStorage.setItem('imersalab:tutorial', '["inicio","editor"]');
  } catch {} // about:blank não tem localStorage
});

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

/**
 * GitHub de mentira, em memória: guarda arquivos por branch, abre PRs e permite integrá-los (`integrar`).
 * @param {Record<string, string>} arquivos conteúdo inicial da main, por caminho
 */
export async function simularGithub(ctx, arquivos) {
  const REPO = '/repos/Tiago070/imersalab2';
  const branches = { main: { ...arquivos } };
  const blobs = new Map();
  const prs = [];
  const sha = (t) => {
    // O sha de verdade do Git: o editor calcula o mesmo ao abrir um tour pelo site.
    const id = createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0`).update(t).digest('hex');
    blobs.set(id, t);
    return id;
  };
  Object.values(arquivos).forEach(sha);
  const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
  await ctx.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const metodo = req.method();
    const u = new URL(req.url());
    const p = u.pathname.replace(REPO, '');
    const json = (corpo, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo), headers: CORS });
    if (metodo === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (u.pathname === '/user') return json({ login: 'pessoa-teste' });
    if (p === '') return json({ permissions: { push: true }, owner: { login: 'pessoa-teste' } });
    if (p === '/contents/public/tours') {
      const ids = new Set(Object.keys(branches.main).map((c) => c.split('/')[2]));
      return json([...ids].map((name) => ({ name, type: 'dir' })));
    }
    if (p.startsWith('/contents/')) {
      const caminho = p.slice('/contents/'.length);
      if (metodo === 'PUT') {
        const { branch, content } = req.postDataJSON();
        const texto = Buffer.from(content, 'base64').toString('utf8');
        branches[branch][caminho] = texto;
        return json({ content: { sha: sha(texto) } });
      }
      const texto = branches[u.searchParams.get('ref')]?.[caminho];
      return texto === undefined ? json({ message: 'Not Found' }, 404) : json({ sha: sha(texto), content: b64(texto) });
    }
    if (p.startsWith('/git/blobs/')) {
      const texto = blobs.get(p.split('/').pop());
      return texto === undefined ? json({ message: 'Not Found' }, 404) : json({ content: b64(texto) });
    }
    if (p === '/git/ref/heads/main') return json({ object: { sha: 'main' } });
    if (p === '/git/refs') {
      branches[req.postDataJSON().ref.replace('refs/heads/', '')] = { ...branches.main };
      return json({}, 201);
    }
    if (p === '/pulls' && metodo === 'GET') return json(prs.filter((x) => !x.integrado));
    if (p === '/pulls') {
      const { head, title, body } = req.postDataJSON();
      const pr = { number: 90 + prs.length, title, body, html_url: `https://github.com/Tiago070/imersalab2/pull/${90 + prs.length}`, head: { ref: head, repo: { full_name: 'Tiago070/imersalab2' } } };
      prs.push(pr);
      return json(pr, 201);
    }
    return json({ message: `não simulado: ${metodo} ${p}` }, 404);
  });
  return {
    branches,
    prs,
    integrar(pr) {
      Object.assign(branches.main, branches[pr.head.ref]);
      pr.integrado = true;
    },
  };
}

/** R2 de mentira: guarda o que foi enviado e serve de volta nas URLs públicas. */
export async function simularR2(ctx) {
  const objetos = new Map();
  await ctx.route('https://conta-teste.r2.cloudflarestorage.com/**', (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const chave = new URL(req.url()).pathname.replace('/imersalab-midia/', '');
    if (req.method() === 'PUT') objetos.set(chave, { corpo: req.postDataBuffer(), tipo: req.headers()['content-type'] });
    if (req.method() === 'DELETE') objetos.delete(chave);
    return route.fulfill({ status: 200, body: '', headers: CORS });
  });
  await ctx.route(/^https:\/\/pub-[a-z0-9]+\.r2\.dev\//, (route) => {
    const o = objetos.get(new URL(route.request().url()).pathname.slice(1));
    return o ? route.fulfill({ status: 200, contentType: o.tipo, body: o.corpo, headers: CORS }) : route.fallback();
  });
  return objetos;
}

const axeSrc = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
/** Violações WCAG 2 A e AA da página, em texto. */
export async function violacoes(page) {
  // No meio de uma animação de entrada o texto está transparente, e o contraste medido não é o que a pessoa vê.
  // (Dentro de um menu recém-fechado a animação fica congelada e nunca termina: essas não contam.)
  await page.evaluate(() =>
    Promise.all(document.getAnimations().filter((x) => x.effect.target.checkVisibility() && Number.isFinite(x.effect.getComputedTiming().endTime)).map((x) => x.finished.catch(() => {}))),
  );
  await page.evaluate(axeSrc); // sem <script>: a CSP do painel o recusaria
  return page.evaluate(async () =>
    (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  );
}
