// Modo escuro: segue o sistema, o botão troca e a escolha persiste, a página não pisca clara e o
// contraste passa no axe-core em todas as telas do site e do editor.
// Uso: npm run build && npm run test:tema   (CHROME_PATH para outro navegador; PRINTS=pasta guarda capturas)
import assert from 'node:assert/strict';
import { ok, servir, abrirNavegador, gerarFotos, isolarRede, semTutorial, violacoes } from './apoio.mjs';

let site;
let browser;

try {
  site = await servir(4183);
  const BASE = site.base;
  browser = await abrirNavegador();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce', deviceScaleFactor: process.env.PRINTS ? 2 : 1 });
  await semTutorial(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());
  const fotos = await gerarFotos(page, ['#1e3a8a', '#166534']);
  await isolarRede(ctx, fotos[0]);

  const tema = (p = page) => p.evaluate(() => document.documentElement.dataset.tema);
  const guardado = (p = page) => p.evaluate(() => localStorage.getItem('imersalab:tema'));
  const foto = (nome, opcoes) => process.env.PRINTS && page.screenshot({ path: `${process.env.PRINTS}/${nome}.png`, ...opcoes });
  /** Confere acessibilidade da tela atual no modo escuro. */
  const conferir = async (onde) => {
    assert.equal(await tema(), 'escuro', `tema em ${onde}`);
    assert.deepEqual(await violacoes(page), [], `acessibilidade no modo escuro: ${onde}`);
    const comoLink = await page.evaluate(() => [...document.querySelectorAll('.editor button')].filter((b) => getComputedStyle(b).textDecorationLine.includes('underline')).map((b) => b.textContent.trim()));
    assert.deepEqual(comoLink, [], `botões com cara de link: ${onde}`);
    ok(`axe-core sem violações no modo escuro: ${onde}`);
  };
  const mostrarTudo = () => page.evaluate(() => document.querySelectorAll('.surge').forEach((el) => el.classList.add('visivel')));

  // Sem piscar: o tema já está no <html> quando o <body> começa a existir
  await page.addInitScript(() => {
    new MutationObserver((_, o) => {
      if (!document.body) return;
      window.temaAoNascer = document.documentElement.dataset.tema;
      o.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(BASE);
  assert.equal(await page.evaluate(() => window.temaAoNascer), 'escuro');
  ok('com o sistema no escuro, a página já nasce escura');

  assert.equal(await page.locator('.tema-btn svg').count(), 1, 'o botão de tema precisa do ícone');

  // Botão: troca, persiste, e voltar ao do sistema apaga a escolha
  await page.click('[aria-label="Usar modo claro"]');
  assert.deepEqual([await tema(), await guardado()], ['claro', 'claro']);
  await page.reload();
  assert.equal(await page.evaluate(() => window.temaAoNascer), 'claro');
  const outra = await ctx.newPage();
  await outra.goto(`${BASE}tours/campus-ceres/`);
  assert.equal(await tema(outra), 'claro');
  await page.click('[aria-label="Usar modo escuro"]');
  assert.deepEqual([await tema(), await guardado()], ['escuro', null]);
  await outra.waitForFunction(() => document.documentElement.dataset.tema === 'escuro');
  await outra.close();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.tema === 'claro');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.tema === 'escuro');
  ok('o botão troca o modo, a escolha vale nas outras páginas e abas, e o automático acompanha o sistema');

  await page.waitForSelector('#form-contato');
  await mostrarTudo();
  await conferir('página inicial');
  await foto('site-inicio');
  await page.locator('#tours').scrollIntoViewIfNeeded();
  await foto('site-tours');
  await page.locator('#contato').scrollIntoViewIfNeeded();
  await foto('site-contato');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('.nav-toggle');
  assert.ok(await page.locator('.tema-btn').isVisible());
  await conferir('menu no celular');
  await foto('site-celular');
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${BASE}tours/campus-ceres/`);
  await page.waitForSelector('#lista-roteiros li');
  await mostrarTudo();
  await conferir('página do Campus Ceres');
  await page.locator('#areas').scrollIntoViewIfNeeded();
  await foto('ceres-areas');

  await page.goto(`${BASE}player/?tour=campus-ceres`);
  await page.waitForFunction(() => document.querySelector('#cena-titulo').textContent !== 'Carregando…');
  assert.equal(await tema(), undefined, 'o player não muda com o tema');
  ok('o player fica como é');

  // Editor
  await page.goto(`${BASE}editor/`);
  await page.waitForSelector('.cartao-tour');
  await conferir('editor, Meus tours');
  await foto('editor-meus-tours');
  await page.click('text=+ Novo tour');
  await page.fill('#n-titulo', 'Meu tour');
  await page.fill('#n-inst', 'Minha instituição');
  await conferir('editor, novo tour');
  await page.locator('.novo-tour button[type=submit]', { hasText: 'Continuar' }).click();
  await page.locator('.novo-tour button[type=submit]', { hasText: 'Pular' }).click();
  await page.locator('.novo-tour input[type=color]').first().waitFor();
  await conferir('editor, cores da marca');
  await foto('editor-novo-tour');
  await page.locator('.novo-tour button[type=submit]', { hasText: 'Criar tour' }).click();
  await page.waitForSelector('text=Comece adicionando cenas');
  await conferir('editor, tour vazio');
  await page.setInputFiles('input[type=file][multiple]', fotos.map((buffer, i) => ({ name: `sala-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer })));
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__lista li').length === 2);
  await conferir('editor, tour com duas cenas');

  // Prévia da página, com uma marca muito escura e um destaque muito claro
  await page.click('[role=tab]:has-text("Página")');
  await conferir('editor, página do tour');
  const cores = page.locator('.campo-cor input:not([type=color])');
  await cores.nth(0).fill('#14240f');
  await cores.nth(0).blur();
  await cores.nth(1).fill('#fde047');
  await cores.nth(1).blur();
  await page.waitForTimeout(900); // rascunho salvo
  const chave = await page.evaluate(() => new Promise((r) => {
    const q = indexedDB.open('imersalab-editor');
    q.onsuccess = () => (q.result.transaction('rascunho').objectStore('rascunho').getAllKeys().onsuccess = (e) => (r(e.target.result[0]), q.result.close()));
  }));
  await page.goto(`${BASE}tours/modelo/?rascunho=${encodeURIComponent(chave)}`);
  await page.waitForSelector('.hero-tour h1');
  await mostrarTudo();
  await conferir('página de um tour com marca própria');
  await foto('pagina-marca', { fullPage: true });

  // Campus Ceres no editor: cena, ponto, roteiros, problemas e diálogo
  await page.goto(`${BASE}editor/`);
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  await page.waitForSelector('.hs-marker');
  await conferir('editor, cena');
  await foto('editor-cena');
  await page.locator('.hs-marker', { hasText: 'Refeitório' }).first().click();
  await page.waitForFunction(() => document.querySelector('#p-rotulo')?.value === 'Refeitório');
  await conferir('editor, ponto');
  const topo = await page.locator('.ed-topo').boundingBox();
  assert.ok(topo.height < 70, `a barra do editor quebrou em duas linhas (${topo.height}px)`);
  await foto('editor-ponto');
  await page.click('.ed-topo__status');
  await conferir('editor, problemas e avisos');
  await page.click('.ed-topo__status');
  await page.click('[role=tab]:has-text("Roteiros")');
  await conferir('editor, roteiros');
  await foto('editor-roteiros');
  await page.click('summary:has-text("Mais")');
  await conferir('editor, menu Mais');
  await page.keyboard.press('Escape'); // fecha o menu
  await page.click('summary:has-text("Mais")');
  await page.click('text=Conectar ao GitHub');
  await conferir('editor, diálogo');

  const relevantes = erros.filter((e) => !/WebGL|XR/.test(e));
  assert.deepEqual(relevantes, [], `erros de JavaScript: ${relevantes.join(' | ')}`);
  ok('sem erros de JavaScript');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser?.close();
  site?.parar();
}
