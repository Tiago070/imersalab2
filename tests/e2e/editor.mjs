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
  // Sem rascunho, o editor já abre o Campus Ceres; para começar do zero: Abrir > Novo tour em branco.
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__lista li').length > 20, null, { timeout: 20000 });
  ok('sem rascunho, o editor abre o tour do Campus Ceres');
  await page.click('summary:has-text("Abrir")');
  await page.click('text=Novo tour em branco');
  await page.waitForSelector('text=Comece adicionando cenas');
  ok('novo tour em branco');

  await page.setInputFiles('input[type=file][multiple]', [
    { name: 'biblioteca_central.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fotos[0], 'base64') },
    { name: 'laboratorio-de-quimica.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fotos[1], 'base64') },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__lista li').length === 2);
  assert.equal(await page.textContent('.ed-cenas__lista li:first-of-type .ed-cenas__titulo'), 'Biblioteca central');
  ok('duas cenas criadas a partir de fotos, com título vindo do nome do arquivo');

  await page.click('.ed-cenas__lista li:first-of-type .ed-cenas__item');
  await page.waitForSelector('.psv-canvas', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.click('text=+ Ponto de navegação');
  const caixa = await page.locator('.ed-viewer__psv').boundingBox();
  await page.mouse.click(caixa.x + caixa.width * 0.7, caixa.y + caixa.height * 0.55);
  await page.waitForSelector('.hs-marker.is-sel');
  await page.locator('.escolha input[type=search]').fill('quimica');
  await page.locator('.escolha__item', { hasText: 'Laboratorio de quimica' }).click();
  await page.waitForSelector('.escolha__atual:has-text("Laboratorio de quimica")');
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
  const cenaAtual = () => page.evaluate(() => document.querySelector('.ed-cenas__lista [aria-current="true"] .ed-cenas__titulo')?.textContent);
  const tituloAntes = await cenaAtual();
  await page.getByRole('button', { name: /^Ir para "Refeitório/ }).click();
  await page.waitForFunction((t) => document.querySelector('.ed-cenas__lista [aria-current="true"] .ed-cenas__titulo')?.textContent !== t, tituloAntes);
  assert.equal(await cenaAtual(), 'Refeitório');
  await page.click(`.ed-palco__barra button:has-text("${tituloAntes}")`);
  await page.waitForFunction((t) => document.querySelector('.ed-cenas__lista [aria-current="true"] .ed-cenas__titulo')?.textContent === t, tituloAntes);
  ok('"Ir para" abre a cena de destino e "Voltar" retorna');

  // GitHub (API simulada): conectar, publicar abre PR com o tour.json, botão Editar aparece no player
  const ceresTxt = readFileSync(new URL('../../public/tours/campus-ceres/tour.json', import.meta.url), 'utf8');
  const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
  const chamadas = [];
  await ctx.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    chamadas.push(`${req.method()} ${u.pathname}`);
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/repos/Tiago070/imersalab2') return json({ permissions: { push: true }, owner: { login: 'Tiago070' } });
    if (u.pathname === '/user') return json({ login: 'Tiago070' });
    if (u.pathname.endsWith('/contents/public/tours/campus-ceres/tour.json') && req.method() === 'GET') {
      return u.searchParams.get('ref') === 'main' ? json({ sha: 'sha-main', content: b64(ceresTxt) }) : json({ sha: 'sha-main', content: b64(ceresTxt) });
    }
    if (u.pathname.endsWith('/pulls') && req.method() === 'GET') return json([]);
    if (u.pathname.endsWith('/git/ref/heads/main')) return json({ object: { sha: 'abc123' } });
    if (u.pathname.endsWith('/git/refs')) return json({ ref: JSON.parse(req.postData()).ref }, 201);
    if (u.pathname.endsWith('/contents/public/tours/campus-ceres/tour.json') && req.method() === 'PUT') {
      chamadas.push('CONTEUDO ' + Buffer.from(JSON.parse(req.postData()).content, 'base64').toString('utf8'));
      return json({ content: { sha: 'novo' } });
    }
    if (u.pathname.endsWith('/pulls') && req.method() === 'POST') chamadas.push('PR ' + JSON.parse(req.postData()).body);
    if (u.pathname.endsWith('/pulls') && req.method() === 'POST') return json({ html_url: 'https://github.com/Tiago070/imersalab2/pull/99', number: 99 }, 201);
    return json({ message: 'não simulado' }, 404);
  });
  await page.click('text=Conectar ao GitHub');
  await page.fill('#gh-token', 'github_pat_teste');
  await page.click('.ed-dialogo button[type=submit]');
  await page.waitForSelector('summary:has-text("GitHub")');
  await page.click('summary:has-text("GitHub")');
  await page.click('text=Abrir Tour do Campus Ceres publicado');
  await page.waitForSelector('text=versão publicada (main do GitHub)');
  await page.waitForSelector('text=Tour válido', { timeout: 8000 });
  await page.fill('#c-titulo', 'Vista aérea do Campus Ceres (editada)');
  await page.waitForTimeout(700);
  await page.click('summary:has-text("GitHub")');
  await page.click('text=Publicar (abre um PR)');
  await page.waitForSelector('#pub-titulo', { state: 'visible', timeout: 15000 });
  await page.fill('#pub-desc', 'Teste automático');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('.ed-aviso--ok a[href$="/pull/99"]');
  const conteudo = chamadas.find((c) => c.startsWith('CONTEUDO ')).slice(9);
  assert.ok(conteudo.includes('Vista aérea do Campus Ceres (editada)'));
  assert.ok(chamadas.some((c) => c.startsWith('POST') && c.endsWith('/git/refs')), 'deveria criar uma branch');
  const corpoPr = chamadas.find((c) => c.startsWith('PR '));
  assert.ok(corpoPr.includes('Teste automático'), 'a descrição digitada deveria ir no PR');
  assert.ok(/Vista a[ée]rea/.test(corpoPr), `o PR deveria listar a cena alterada: ${corpoPr}`);
  ok('conectado ao GitHub, publicar mostra o resumo, cria branch e abre PR com o tour.json e a descrição');

  // R2 (simulado): conectar testa PUT+DELETE; publicar envia a foto nova e a capa antes do PR
  const r2 = [];
  await ctx.route('https://conta-teste.r2.cloudflarestorage.com/**', (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'PUT, DELETE' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    r2.push(`${req.method()} ${new URL(req.url()).pathname} ${(req.headers().authorization ?? '').slice(0, 16)}`);
    return route.fulfill({ status: 200, body: '', headers: cors });
  });
  await page.click('summary:has-text("GitHub")');
  await page.click('text=Fotos: conectar ao R2');
  await page.fill('#r2-conta', 'conta-teste');
  await page.fill('#r2-id', 'chave');
  await page.fill('#r2-segredo', 'segredo');
  await page.click('#r2-titulo ~ .linha button[type=submit], .ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('text=R2 conectado');
  assert.ok(r2.some((x) => x.startsWith('PUT /imersalab-midia/_editor/teste-') && x.endsWith('AWS4-HMAC-SHA256')), 'teste de envio assinado');
  assert.ok(r2.some((x) => x.startsWith('DELETE /imersalab-midia/_editor/teste-')), 'teste deveria apagar o arquivo');
  await page.setInputFiles('input[type=file][multiple]', [{ name: 'sala-nova.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(fotos[1], 'base64') }]);
  await page.waitForSelector('.ed-cenas__lista li.ativo:has-text("Sala nova")');
  await page.waitForTimeout(700);
  await page.click('summary:has-text("GitHub")');
  await page.click('text=Publicar (abre um PR)');
  await page.waitForSelector('#pub-titulo', { state: 'visible', timeout: 15000 });
  await page.fill('#pub-desc', 'Teste automático');
  await page.click('.ed-dialogo[open] button[type=submit]');
  try {
    await page.waitForFunction(() => document.querySelector('.ed-aviso--ok') && !document.body.textContent.includes('Publicando…'), null, { timeout: 20000 });
  } catch (e) {
    console.log('AVISO:', await page.locator('.ed-aviso').textContent().catch(() => '-'), r2, chamadas.filter((c) => !c.startsWith('CONTEUDO')).slice(-6));
    throw e;
  }
  const ultimo = chamadas.filter((c) => c.startsWith('CONTEUDO ')).at(-1).slice(9);
  const sala = JSON.parse(ultimo).scenes.find((x) => x.id === 'sala-nova');
  assert.match(sala.media.src, /^https:\/\/pub-[a-z0-9]+\.r2\.dev\/campus-ceres\/cenas\/sala-nova\/360-[0-9a-f]{10}\.jpg$/);
  assert.match(sala.media.thumb, /\/capa-[0-9a-f]{10}\.jpg$/);
  assert.ok(!ultimo.includes('local:'), 'tour publicado não pode ter local:');
  ok(`R2: conectar testa a chave; publicar envia ${r2.filter((x) => x.includes('/cenas/')).length} arquivo(s) e o PR leva as URLs públicas`);

  const player = await ctx.newPage();
  await player.goto(`${BASE}player/?tour=campus-ceres`);
  await player.waitForFunction(() => document.querySelector('#cena-titulo').textContent !== 'Carregando…');
  assert.equal(await player.locator('a[href*="editor"]').count(), 0, 'o player não deve ter link para o editor, nem com token');
  await player.close();
  ok('player sem link para o editor, mesmo no navegador com token');
  await page.screenshot({ path: '/tmp/editor-gh.png' });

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
