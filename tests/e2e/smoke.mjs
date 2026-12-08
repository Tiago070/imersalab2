// Teste de fumaça do player: sobe o build com "vite preview", abre o tour no Chrome
// e confere menu, pontos, cartão de informação, navegação e modo áudio.
// Imagens externas são trocadas por uma imagem gerada localmente (o teste não depende de rede).
// Uso: npm run build && npm run test:e2e   (CHROME_PATH para outro navegador)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const PORT = 4179;
const BASE = `http://localhost:${PORT}/imersalab2/`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill('SIGTERM');

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('vite preview não respondeu');
}

const ok = (msg) => process.stderr.write(`✓ ${msg}\n`);

try {
  await waitServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(15000);
  page.on('console', (m) => m.type() === 'error' && console.log('  [console]', m.text().slice(0, 200)));
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));

  // Imagem equirretangular de teste, gerada no próprio navegador.
  await page.goto('about:blank');
  const jpeg = Buffer.from(
    (
      await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 512;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 1024, 0);
        grad.addColorStop(0, '#1e3a8a');
        grad.addColorStop(1, '#f97316');
        g.fillStyle = grad;
        g.fillRect(0, 0, 1024, 512);
        return c.toDataURL('image/jpeg', 0.8);
      })
    ).split(',')[1],
    'base64',
  );
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    const type = route.request().resourceType();
    if (type === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())) {
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } });
    }
    return route.abort();
  });

  // Página inicial do tour
  await page.goto(`${BASE}tours/campus-ceres/`);
  await page.waitForSelector('#areas .area');
  const areas = await page.locator('#areas .area').count();
  assert.ok(areas >= 8, `esperava ao menos 8 áreas, veio ${areas}`);
  ok(`página do tour lista ${areas} áreas`);
  await page.click('#iniciar');

  // Player
  await page.waitForURL(/player\//);
  await page.waitForFunction(() => document.querySelector('#cena-titulo').textContent !== 'Carregando…');
  await page.waitForSelector('.hs-marker', { timeout: 20000 });
  const titulo = await page.textContent('#cena-titulo');
  const marcadores = await page.locator('.hs-marker').count();
  assert.ok(marcadores > 5, 'cena aérea deveria ter vários pontos');
  ok(`player abriu "${titulo}" com ${marcadores} marcadores`);

  // Painel de pontos
  await page.keyboard.press('p');
  await page.waitForSelector('#painel-pontos:not([hidden])');
  const itens = await page.locator('#pontos-lista .ponto').count();
  assert.equal(itens, marcadores);
  ok('painel de pontos lista os mesmos pontos do panorama');

  // Navegação por um ponto da lista
  const nav = page.locator('#pontos-lista .ponto--navigation').first();
  const destino = (await nav.textContent()).replace('Ir para:', '').trim();
  await nav.click();
  await page.waitForFunction((t) => document.querySelector('#cena-titulo').textContent.trim() === t, destino, { timeout: 20000 });
  assert.match(page.url(), /scene=/);
  ok(`navegou para "${destino}" e a URL guardou a cena`);

  // Cartão de informação: procura uma cena com ponto de info
  await page.goto(`${BASE}player/?tour=campus-ceres&scene=agroindustria`);
  await page.waitForSelector('.hs-marker', { timeout: 20000 });
  const temInfo = await page.locator('.hs--info').count();
  if (temInfo) {
    await page.keyboard.press('p');
    await page.locator('#pontos-lista .ponto--info').first().click();
    await page.waitForSelector('#cartao[open]');
    assert.ok((await page.textContent('#cartao-titulo')).length > 0);
    await page.keyboard.press('Escape');
    ok('cartão de informação abre e fecha');
  } else {
    console.log('- cena de teste sem ponto de informação; cartão não verificado');
  }

  // Menu de cenas: busca e filtro
  await page.keyboard.press('m');
  await page.waitForSelector('#menu-cenas[open]');
  await page.fill('#busca-cena', 'biblioteca');
  const achadas = await page.locator('#lista-cenas li:not([hidden])').count();
  assert.ok(achadas >= 1, 'busca por "biblioteca" deveria achar algo');
  ok(`busca no menu encontrou ${achadas} cena(s) para "biblioteca"`);
  await page.locator('#lista-cenas li:not([hidden]) button').first().click();
  await page.waitForFunction(() => !document.querySelector('#menu-cenas').open);
  ok('escolher cena no menu fecha o menu');

  // Roteiro
  await page.goto(`${BASE}player/?tour=campus-ceres&route=trilha-ecologica`);
  await page.waitForSelector('#roteiro-nav:not([hidden])', { timeout: 20000 });
  const r1 = await page.textContent('.roteiro__titulo');
  await page.click('#roteiro-nav button[data-dir="1"]');
  await page.waitForFunction((a) => document.querySelector('.roteiro__titulo')?.textContent !== a, r1);
  ok(`roteiro avança: ${await page.textContent('.roteiro__titulo')}`);

  // Modo áudio: precisa anunciar a cena para leitores de tela
  await page.goto(`${BASE}player/?tour=campus-ceres&mode=audio`);
  await page.waitForFunction(() => document.querySelector('#anuncio').textContent.includes('Saídas'), null, { timeout: 20000 });
  ok('modo áudio anuncia a cena e as saídas');

  // Acessibilidade básica: nenhum botão sem nome
  const semNome = await page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => !b.hidden && b.offsetParent && !(b.getAttribute('aria-label') || b.textContent.trim())).length,
  );
  assert.equal(semNome, 0, 'há botões visíveis sem nome acessível');
  ok('todos os botões visíveis têm nome acessível');

  const relevantes = erros.filter((e) => !/WebGL|XR/.test(e));
  assert.deepEqual(relevantes, [], `erros de JavaScript: ${relevantes.join(' | ')}`);
  ok('sem erros de JavaScript');
  await browser.close();
  stop();
} catch (err) {
  stop();
  console.error(err);
  process.exit(1);
}
