// Teste de fumaça do editor: cria cenas a partir de fotos, posiciona e arrasta um ponto,
// pré-visualiza no player, exporta o pacote .zip e abre o tour do Campus Ceres.
// Uso: npm run build && npm run test:editor   (CHROME_PATH para outro navegador)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';

const PORT = 4180;
const BASE = `http://localhost:${PORT}/imersalab2/`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill('SIGTERM');
const ok = (msg) => process.stderr.write(`✓ ${msg}\n`);
const FOTOS = process.env.FOTOS ?? '/tmp';

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('vite preview não respondeu');
}

try {
  await waitServer();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());

  // Duas fotos 360° de teste, geradas no navegador.
  await page.goto('about:blank');
  const fotos = await page.evaluate(() =>
    ['#1e3a8a', '#166534'].map((cor) => {
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = 1024;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 2048, 0);
      grad.addColorStop(0, cor);
      grad.addColorStop(1, '#f97316');
      g.fillStyle = grad;
      g.fillRect(0, 0, 2048, 1024);
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }),
  );
  const jpeg = Buffer.from(fotos[0], 'base64');
  await ctx.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.request().resourceType() === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } })
      : route.abort(),
  );

  await page.goto(`${BASE}editor/`);
  await page.waitForSelector('text=Comece adicionando cenas');
  ok('editor abre em branco');

  await page.setInputFiles('input[type=file][multiple]', [
    { name: 'biblioteca_central.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fotos[0], 'base64') },
    { name: 'laboratorio-de-quimica.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fotos[1], 'base64') },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__lista li').length === 2);
  assert.equal(await page.textContent('.ed-cenas__lista li:first-child .ed-cenas__titulo'), 'Biblioteca central');
  ok('duas cenas criadas a partir de fotos, com título vindo do nome do arquivo');

  await page.click('.ed-cenas__lista li:first-child .ed-cenas__item');
  await page.waitForSelector('.psv-canvas', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.click('text=+ Ponto de navegação');
  const caixa = await page.locator('.ed-viewer__psv').boundingBox();
  await page.mouse.click(caixa.x + caixa.width * 0.7, caixa.y + caixa.height * 0.55);
  await page.waitForSelector('.hs-marker.is-sel');
  await page.selectOption('#p-destino', 'laboratorio-de-quimica');
  assert.equal(await page.inputValue('#p-rotulo'), 'Laboratorio de quimica');
  const yaw1 = Number(await page.inputValue('#p-yaw'));
  assert.ok(yaw1 > 5, `o ponto deveria ficar à direita do centro (yaw ${yaw1})`);
  ok(`ponto de navegação criado com um clique na foto (yaw ${yaw1}°) e destino escolhido`);

  // Arrastar o ponto para a esquerda
  // boundingBox() não espera: devolve null se o marcador ainda não foi desenhado (máquina lenta no CI).
  const marcador = page.locator('.hs-marker.is-sel');
  await marcador.waitFor({ state: 'visible' });
  const m = await marcador.boundingBox();
  await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
  await page.mouse.down();
  await page.mouse.move(m.x - 150, m.y + 10, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction((y) => Number(document.querySelector('#p-yaw').value) < y - 5, yaw1);
  ok(`arrastar move o ponto (yaw ${await page.inputValue('#p-yaw')}°)`);

  await page.waitForSelector('text=Tour válido', { timeout: 5000 });
  ok('validação ao vivo: tour válido');

  // Desfazer remove o destino escolhido? Desfaz a última mudança registrada.
  await page.click('.ed-cenas__tour');
  await page.waitForTimeout(600);
  await page.click('[aria-label=Desfazer]');
  await page.waitForTimeout(600);
  await page.click('[aria-label=Refazer]');
  ok('desfazer e refazer respondem');

  // Pré-visualização no player
  await page.waitForTimeout(600);
  const [prev] = await Promise.all([ctx.waitForEvent('page'), page.click('text=Pré-visualizar')]);
  prev.on('pageerror', (e) => erros.push(e.message));
  await prev.waitForFunction(() => document.querySelector('#cena-titulo')?.textContent === 'Biblioteca central', null, { timeout: 20000 });
  await prev.waitForSelector('.hs-marker', { timeout: 20000 });
  await prev.screenshot({ path: '/tmp/editor-preview.png' });
  await prev.close();
  ok('pré-visualização abre o rascunho no player, com o ponto');

  // Exportar pacote
  await page.click('summary:has-text("Exportar")');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Pacote .zip')]);
  const arquivos = unzipSync(readFileSync(await dl.path()));
  const nomes = Object.keys(arquivos).sort();
  assert.deepEqual(nomes, [
    'LEIA-ME-editor.txt',
    'midia/meu-tour/cenas/biblioteca-central/360.jpg',
    'midia/meu-tour/cenas/laboratorio-de-quimica/360.jpg',
    'public/tours/meu-tour/tour.json',
  ]);
  const t = JSON.parse(strFromU8(arquivos['public/tours/meu-tour/tour.json']));
  assert.equal(t.scenes[0].media.src, 'local:cenas/biblioteca-central/360.jpg');
  assert.equal(t.scenes[0].hotspots[0].target, 'laboratorio-de-quimica');
  assert.ok(!JSON.stringify(t).includes('""'), 'tour exportado com campos vazios');
  ok('pacote .zip com tour.json e fotos nos caminhos do migrar-r2');
  await page.screenshot({ path: '/tmp/editor-novo.png' });

  // Abrir o Campus Ceres do site
  await page.click('summary:has-text("Abrir")');
  await page.click('text=Tour do Campus Ceres (do site)');
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__lista li').length > 20, null, { timeout: 20000 });
  await page.waitForSelector('text=Tour válido', { timeout: 8000 });
  await page.waitForSelector('.hs-marker', { timeout: 20000 });
  const n = await page.locator('.ed-cenas__lista li').count();
  ok(`Campus Ceres abre no editor (${n} cenas) e é válido`);
  await page.locator('.hs-marker', { hasText: 'Refeitório' }).first().click();
  await page.waitForFunction(() => document.querySelector('#p-rotulo')?.value === 'Refeitório');
  await page.screenshot({ path: '/tmp/editor-ceres.png' });

  // axe-core no editor
  const axeSrc = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  await page.addScriptTag({ content: axeSrc });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id}: ${x.nodes.length} (${x.nodes[0].target})`));
  assert.deepEqual(v, [], `violações de acessibilidade no editor: ${v.join(', ')}`);
  ok('axe-core sem violações WCAG A/AA no editor');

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
