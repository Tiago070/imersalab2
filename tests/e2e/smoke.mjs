// Teste de fumaça do player: sobe o build com "vite preview", abre o tour no Chrome
// e confere menu, pontos, cartão de informação, navegação e modo áudio.
// Imagens externas são trocadas por uma imagem gerada localmente (o teste não depende de rede).
// Uso: npm run build && npm run test:e2e   (CHROME_PATH para outro navegador)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PORT = 4179;
const BASE = `http://localhost:${PORT}/imersalab2/`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
const stop = () => server.kill('SIGTERM');

async function waitServer() {
  for (let i = 0; i < 150; i++) {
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

  // Vitrine do ImersaLab: formulário de contato presente e com rótulos
  await page.goto(BASE);
  await page.waitForSelector('#form-contato');
  const semRotulo = await page.evaluate(() => [...document.querySelectorAll('#form-contato input:not([name=_gotcha]), #form-contato select, #form-contato textarea')].filter((el) => !el.closest('label')).length);
  assert.equal(semRotulo, 0, 'campo do formulário sem rótulo');
  ok('vitrine do ImersaLab com formulário de contato acessível');

  // Primeira tela: 360° interativo com pontos que levam ao tour, e números vindos do tour.json
  await page.waitForSelector('.imersivo.com-pontos .imersivo-ponto', { state: 'attached', timeout: 20000 });
  const primeira = await page.evaluate(() => ({
    pontos: document.querySelectorAll('.imersivo-ponto').length,
    cenas: document.querySelector('[data-tour-num=cenas]').textContent,
    pausa: document.querySelector('.imersivo .vitrine360__pausa')?.getAttribute('aria-label'),
    editor: !!document.querySelector('a[href*="editor"]'),
  }));
  assert.ok(primeira.pontos >= 3, 'poucos pontos na primeira tela');
  const tourJson = JSON.parse(readFileSync(new URL('../../public/tours/campus-ceres/tour.json', import.meta.url), 'utf8'));
  assert.equal(primeira.cenas, String(tourJson.scenes.length), 'número de ambientes diferente do tour.json');
  assert.ok(primeira.pausa, 'botão de pausa sem nome');
  assert.ok(!primeira.editor, 'o editor não deve ter link público na vitrine');
  ok(`primeira tela com 360° interativo, ${primeira.pontos} pontos, pausa e sem link público para o editor`);

  // Página inicial do tour
  await page.goto(`${BASE}tours/campus-ceres/`);
  await page.waitForSelector('#lista-areas .area');
  const areas = await page.locator('#lista-areas .area').count();
  assert.ok(areas >= 8, `esperava ao menos 8 áreas, veio ${areas}`);
  const semIcone = await page.locator('#lista-areas .area__icone:not(:has(svg))').count();
  assert.equal(semIcone, 0, `${semIcone} áreas sem ícone`);
  ok(`página do tour lista ${areas} áreas, todas com ícone`);
  await page.click('.hero-tour .js-iniciar');

  // Player
  await page.waitForURL(/player\//);
  await page.waitForFunction(() => document.querySelector('#cena-titulo').textContent !== 'Carregando…');
  await page.waitForSelector('.hs-marker', { timeout: 20000 });
  const titulo = await page.textContent('#cena-titulo');
  const marcadores = await page.locator('.hs-marker').count();
  assert.ok(marcadores > 5, 'cena aérea deveria ter vários pontos');
  ok(`player abriu "${titulo}" com ${marcadores} marcadores`);

  assert.ok(await page.evaluate(() => document.body.classList.contains('mostrar-rotulos')), 'nomes deveriam estar visíveis por padrão');
  await page.click('#btn-pontos');
  await page.click('#btn-rotulos:has-text("Esconder nomes")');
  assert.equal(await page.evaluate(() => document.body.classList.contains('mostrar-rotulos')), false);
  await page.click('#btn-rotulos:has-text("Mostrar nomes")');
  await page.click('#btn-pontos');
  assert.ok(await page.evaluate(() => document.body.classList.contains('mostrar-rotulos')));
  ok('nomes dos pontos visíveis por padrão; o painel Pontos esconde e mostra');

  // Prévia: passar o mouse num ponto com capa troca o ícone pela foto do ambiente
  const comPrev = page.locator('.hs--com-prev').first();
  await comPrev.hover();
  await page.waitForFunction(() => {
    const el = document.querySelector('.hs--com-prev:hover .hs__prev');
    return el && el.querySelector('img').getAttribute('src') && getComputedStyle(el).opacity === '1';
  });
  await page.screenshot({ path: '/tmp/prev-hover.png' });
  await page.mouse.move(5, 400);
  ok('passar o mouse num ponto mostra a capa do ambiente');

  // Simulação do modo VR no computador (?vr=simular): cena A-Frame com pontos clicáveis e barra de menu
  const vrPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  vrPage.on('pageerror', (e) => erros.push(e.message));
  await vrPage.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.request().resourceType() === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } })
      : route.abort(),
  );
  await vrPage.goto(`${BASE}player/?tour=campus-ceres&scene=bloco-c-fundos&vr=simular`);
  await vrPage.waitForFunction(() => !document.querySelector('#vr-root').hidden && document.querySelector('a-scene')?.hasLoaded, null, { timeout: 30000 });
  // Os pontos só aparecem depois que a foto da cena carrega.
  await vrPage.waitForFunction(() => document.querySelectorAll('a-scene .clicavel').length > 3, null, { timeout: 30000 });
  const vrInfo = await vrPage.evaluate(() => ({ alvos: document.querySelectorAll('a-scene .clicavel').length, largura: document.querySelector('a-scene canvas').width }));
  assert.ok(vrInfo.alvos > 3 && vrInfo.largura > 300, `simulação VR incompleta: ${JSON.stringify(vrInfo)}`);
  // Troca de cena: com a foto nova atrasada, nenhum ponto da cena seguinte pode aparecer antes dela.
  let liberarFoto;
  const fotoPresa = new Promise((r) => (liberarFoto = r));
  await vrPage.unroute(/^https?:\/\/(?!localhost)/);
  await vrPage.route(/^https?:\/\/(?!localhost)/, async (route) => {
    if (route.request().resourceType() === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())) {
      if (/360/.test(route.request().url())) await fotoPresa;
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } });
    }
    return route.abort();
  });
  const pontosVr = () => [...document.querySelectorAll('a-scene a-circle.clicavel')].length;
  const navVr = await vrPage.evaluate(() => {
    const alvo = [...document.querySelectorAll('a-scene a-circle.clicavel')].find((el) => el.parentNode?.hotspot?.type === 'navigation');
    if (!alvo) return null;
    alvo.emit('click');
    return alvo.parentNode.hotspot.target;
  });
  assert.ok(navVr, "nenhum ponto de navegação na cena do teste VR");
  await vrPage.waitForTimeout(800);
  const durante = await vrPage.evaluate(pontosVr);
  assert.equal(durante, 0, `pontos da próxima cena apareceram antes da foto: ${durante}`);
  liberarFoto();
  await vrPage.waitForFunction(pontosVr, null, { timeout: 30000 });
  await vrPage.close();
  ok(`simulação do modo VR abre com ${vrInfo.alvos} alvos clicáveis`);

  // Celular: painel de pontos arrastável pela alça (sobe, encaixa e fecha puxando para baixo).
  const cel = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: false });
  await cel.route(/^https?:\/\/(?!localhost)/, (route) =>
    route.request().resourceType() === 'image' || /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } })
      : route.abort(),
  );
  await cel.goto(`${BASE}player/?tour=campus-ceres`);
  await cel.waitForSelector('.psv-marker', { state: 'attached' });
  await cel.click('#btn-pontos');
  const altura = () => cel.locator('#painel-pontos').evaluate((e) => e.getBoundingClientRect().height);
  const antes = await altura();
  const alca = await cel.locator('#painel-alca').boundingBox();
  await cel.mouse.move(alca.x + alca.width / 2, alca.y + alca.height / 2);
  await cel.mouse.down();
  await cel.mouse.move(alca.x + alca.width / 2, alca.y - 200, { steps: 6 });
  await cel.mouse.up();
  await cel.waitForTimeout(300);
  const depois = await altura();
  assert.ok(depois > antes + 80, `painel não cresceu ao arrastar (${antes} -> ${depois})`);
  const topo = await cel.locator('.topbar').evaluate((e) => e.getBoundingClientRect().bottom);
  const painelTopo = await cel.locator('#painel-pontos').evaluate((e) => e.getBoundingClientRect().top);
  assert.ok(painelTopo >= topo, 'painel cobriu a barra de botões');
  const alca2 = await cel.locator('#painel-alca').boundingBox();
  await cel.mouse.move(alca2.x + alca2.width / 2, alca2.y + 5);
  await cel.mouse.down();
  await cel.mouse.move(alca2.x + alca2.width / 2, 740, { steps: 6 });
  await cel.mouse.up();
  await cel.waitForSelector('#painel-pontos[hidden]', { state: 'attached' });
  await cel.close();
  ok(`celular: painel arrasta de ${Math.round(antes)} para ${Math.round(depois)} px sem cobrir os botões e fecha puxando para baixo`);

  // Celular: nada toca depois que a pessoa sai do navegador, e o som ligado volta com ela.
  const fone = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true });
  await fone.route(/^https?:\/\/(?!localhost)/, (route) =>
    /\.(jpe?g|png|webp)(\?|$)/i.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg, headers: { 'access-control-allow-origin': '*' } })
      : route.abort(),
  );
  await fone.addInitScript(() => {
    window.contextos = [];
    window.AudioContext = class extends window.AudioContext {
      constructor() {
        super();
        window.contextos.push(this);
      }
    };
    window.gravacoes = [];
    window.Audio = class extends window.Audio {
      constructor(url) {
        super(url);
        window.gravacoes.push(this);
      }
    };
    let fora = false;
    Object.defineProperty(document, 'hidden', { get: () => fora });
    window.sair = (sim) => {
      fora = sim;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  const visita = await fone.newPage();
  await visita.goto(`${BASE}player/?tour=campus-ceres`);
  await visita.waitForSelector('.hs-marker', { state: 'attached', timeout: 20000 });
  await visita.tap('#btn-som');
  await visita.tap('#btn-pontos');
  await visita.tap('#btn-descrever');
  const tocando = (sim) =>
    visita.waitForFunction((s) => window.contextos.length && window.contextos.every((c) => (c.state === 'running') === s) && window.gravacoes.length && window.gravacoes.at(-1).paused !== s, sim);
  await tocando(true);
  await visita.evaluate(() => window.sair(true));
  await tocando(false);
  await visita.evaluate(() => window.sair(false));
  await tocando(true);
  assert.equal(await visita.getAttribute('#btn-som', 'aria-pressed'), 'true');
  await fone.close();
  ok('celular: som ambiente e audiodescrição param quando a pessoa sai do navegador e voltam com ela');

  // Painel de pontos
  await page.keyboard.press('p');
  await page.waitForSelector('#painel-pontos:not([hidden])');
  const itens = await page.locator('#pontos-lista .ponto').count();
  assert.equal(itens, marcadores);
  ok('painel de pontos lista os mesmos pontos do panorama');
  // Com 41 pontos, o resumo não pode ser espremido até sumir (flex + overflow hidden).
  const alturaResumo = await page.locator('#cena-resumo').evaluate((el) => el.getBoundingClientRect().height);
  assert.ok(alturaResumo > 40, `resumo da cena sumiu no painel (altura ${alturaResumo})`);
  ok(`resumo da cena visível no painel (${Math.round(alturaResumo)} px)`);

  // Navegação por um ponto da lista
  const nav = page.locator('#pontos-lista .ponto--navigation').first();
  const destino = (await nav.locator('.ponto__texto').textContent()).replace('Ir para:', '').trim();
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

  // Pontos da trilha e salas internas agrupados embaixo do ambiente principal
  await page.keyboard.press('m');
  await page.waitForSelector('#menu-cenas[open]');
  await page.fill('#busca-cena', '');
  await page.dispatchEvent('#busca-cena', 'input');
  const grupo = page.locator('.cena-grupo:has([data-scene="trilha-1"]) .cena-grupo__abrir');
  await grupo.click();
  const pontos = await page.locator('#grupo-trilha-1 li:not([hidden]) button').allTextContents();
  assert.equal(pontos[0], 'ponto 2', 'pontos da trilha fora de ordem');
  assert.ok(pontos.length >= 6, 'grupo da trilha com poucos pontos');
  await page.fill('#busca-cena', 'irrigacao');
  const sala = await page.locator('#lista-cenas [data-scene="labti-irrigacao"]').isVisible();
  assert.ok(sala, 'busca deveria mostrar a sala interna do LabTI');
  ok(`ambientes internos agrupados (${pontos.length} pontos na trilha) e achados pela busca`);
  await page.keyboard.press('Escape');

  // Abas do menu: roteiros ocupam um painel próprio e a lista de ambientes continua inteira
  await page.keyboard.press('m');
  await page.waitForSelector('#menu-cenas[open]');
  await page.fill('#busca-cena', '');
  await page.focus('#aba-ambientes');
  await page.keyboard.press('ArrowRight');
  const abas = await page.evaluate(() => ({
    roteirosVisivel: !document.querySelector('#roteiros').hidden,
    ambientesVisivel: !document.querySelector('#painel-ambientes').hidden,
    foco: document.activeElement.id,
    itens: document.querySelectorAll('#roteiros-lista .roteiro-item').length,
  }));
  assert.ok(abas.roteirosVisivel && !abas.ambientesVisivel, 'seta para a direita deveria abrir a aba Roteiros');
  assert.equal(abas.foco, 'aba-roteiros');
  assert.ok(abas.itens >= 3, 'aba Roteiros sem roteiros');
  await page.locator('#roteiros-lista .roteiro-item').first().click();
  await page.waitForSelector('#roteiro-nav:not([hidden])');
  ok(`menu com abas: ${abas.itens} roteiros na aba própria, teclado (setas) e início de roteiro`);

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

  // Acessibilidade automática (axe-core, regras WCAG 2 A e AA) nas três páginas
  const axeSrc = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  for (const u of ['', 'tours/campus-ceres/', 'player/?tour=campus-ceres']) {
    await page.goto(BASE + u);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('.surge').forEach((e) => e.classList.add('visivel')));
    await page.waitForTimeout(700);
    await page.addScriptTag({ content: axeSrc });
    const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], `violações de acessibilidade em /${u}: ${v.join(', ')}`);
  }
  ok('axe-core sem violações WCAG A/AA na vitrine, na página do tour e no player');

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
