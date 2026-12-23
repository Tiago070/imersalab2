// Teste de fumaça do editor: cria cenas a partir de fotos, posiciona e arrasta um ponto,
// pré-visualiza no player, exporta o pacote .zip e abre o tour do Campus Ceres.
// Uso: npm run build && npm run test:editor   (CHROME_PATH para outro navegador)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { ok, servir, abrirNavegador, gerarFotos, isolarRede, semTutorial, simularGithub, simularR2, violacoes } from './apoio.mjs';

const CERES = 'public/tours/campus-ceres/tour.json';
let site;
let browser;

try {
  site = await servir(4180);
  const BASE = site.base;
  browser = await abrirNavegador();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await semTutorial(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());

  const fotos = await gerarFotos(page, ['#1e3a8a', '#166534']);
  await isolarRede(ctx, fotos[0]);

  // Rascunho único da versão anterior do editor (chave "atual"): precisa aparecer na lista nova.
  await page.goto(`${BASE}tours/campus-ceres/`);
  const ceresTxt = readFileSync(CERES, 'utf8');
  await page.evaluate(
    (tour) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('imersalab-editor', 1);
        req.onupgradeneeded = () => ['rascunho', 'arquivos'].forEach((n) => req.result.createObjectStore(n));
        req.onsuccess = () => {
          const tx = req.result.transaction('rascunho', 'readwrite');
          tx.objectStore('rascunho').put({ tour, salvoEm: Date.now() }, 'atual');
          tx.oncomplete = () => (req.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    { ...JSON.parse(ceresTxt), tour: { ...JSON.parse(ceresTxt).tour, title: 'Rascunho antigo' } },
  );
  await page.goto(`${BASE}editor/`);
  await page.waitForSelector('.cartao-tour:has-text("Rascunho antigo") .selo--rascunho');
  await page.click('[aria-label="Descartar rascunho de Rascunho antigo"]');
  await page.waitForSelector('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  ok('o rascunho da versão anterior do editor aparece em "Meus tours" e pode ser descartado');

  // Tour novo sem fotos nem marca
  await page.click('text=+ Novo tour');
  await page.fill('#n-titulo', 'Meu tour');
  await page.fill('#n-inst', 'Minha instituição');
  for (const botao of ['Continuar', 'Pular', 'Criar tour']) await page.locator('.novo-tour button[type=submit]', { hasText: botao }).click();
  await page.waitForSelector('text=Comece adicionando cenas');
  ok('novo tour sem fotos');

  await page.setInputFiles('input[type=file][multiple]', [
    { name: 'biblioteca_central.jpg', mimeType: 'image/jpeg', buffer: fotos[0] },
    { name: 'laboratorio-de-quimica.jpg', mimeType: 'image/jpeg', buffer: fotos[1] },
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
  await page.click('[role=tab]:has-text("Tour")');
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
  await page.click('summary:has-text("Mais")');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Exportar pacote .zip')]);
  const arquivos = unzipSync(readFileSync(await dl.path()));
  const nomes = Object.keys(arquivos).sort();
  assert.deepEqual(nomes, [
    'LEIA-ME-editor.txt',
    'midia/meu-tour/cenas/biblioteca-central/360.jpg',
    'midia/meu-tour/cenas/laboratorio-de-quimica/360.jpg',
    'midia/meu-tour/pagina/capa.jpg',
    'public/tours/meu-tour/tour.json',
  ]);
  const t = JSON.parse(strFromU8(arquivos['public/tours/meu-tour/tour.json']));
  assert.equal(t.scenes[0].media.src, 'local:cenas/biblioteca-central/360.jpg');
  assert.equal(t.scenes[0].hotspots[0].target, 'laboratorio-de-quimica');
  assert.ok(!JSON.stringify(t).includes('""'), 'tour exportado com campos vazios');
  ok('pacote .zip com tour.json e fotos nos caminhos do migrar-r2');
  await page.screenshot({ path: '/tmp/editor-novo.png' });

  // Reimportar o pacote: volta como outro rascunho, com as fotos
  await page.click('text=← Meus tours');
  await page.waitForSelector('.cartao-tour:has-text("Meu tour")');
  await page.setInputFiles('input[type=file][accept*=".zip"]', await dl.path().then((p) => ({ name: 'meu-tour-editor.zip', mimeType: 'application/zip', buffer: readFileSync(p) })));
  await page.waitForSelector('text=meu-tour-editor.zip importado.');
  await page.waitForSelector('img.ed-cenas__capa');
  assert.equal(await page.locator('img.ed-cenas__capa').count(), 2);
  await page.waitForSelector('.psv-canvas');
  ok('o pacote .zip volta para o editor com as fotos');

  // Abrir o Campus Ceres do site
  await page.click('text=← Meus tours');
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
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

  // GitHub simulado: conectar, publicar abre PR com o tour.json
  const github = await simularGithub(ctx, { [CERES]: ceresTxt });
  await page.click('#ver-publicar >> text=Publicar'); // sem conexão, publicar pede o token
  await page.fill('#gh-token', 'github_pat_teste');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('text=Conectado ao GitHub');
  await page.fill('#c-titulo', 'Vista aérea do Campus Ceres (editada)');
  await page.waitForTimeout(700);
  await page.click('#ver-publicar >> text=Publicar');
  await page.waitForSelector('#pub-titulo', { state: 'visible', timeout: 15000 });
  await page.fill('#pub-desc', 'Teste automático');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('.ed-aviso--ok a[href$="/pull/90"]');
  const [pr] = github.prs;
  const publicado = () => github.branches[pr.head.ref][CERES];
  assert.ok(publicado().includes('Vista aérea do Campus Ceres (editada)'));
  assert.ok(!github.branches.main[CERES].includes('(editada)'), 'a main não pode mudar direto');
  assert.ok(pr.body.includes('Teste automático'), 'a descrição digitada deveria ir no PR');
  assert.ok(/Vista a[ée]rea/.test(pr.body), `o PR deveria listar a cena alterada: ${pr.body}`);
  ok('conectado ao GitHub, publicar mostra o resumo, cria branch e abre PR com o tour.json e a descrição');

  // R2 (simulado): conectar testa PUT+DELETE; publicar envia a foto nova e a capa antes do PR
  const r2 = await simularR2(ctx);
  await page.click('summary:has-text("Mais")');
  await page.click('text=Fotos e sons: conectar ao R2');
  await page.fill('#r2-conta', 'conta-teste');
  await page.fill('#r2-id', 'chave');
  await page.fill('#r2-segredo', 'segredo');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('text=R2 conectado');
  assert.equal(r2.size, 0, 'o arquivo de teste deveria ser apagado');
  await page.setInputFiles('input[type=file][multiple]', [{ name: 'sala-nova.jpg', mimeType: 'image/jpeg', buffer: fotos[1] }]);
  await page.waitForSelector('.ed-cenas__lista li.ativo:has-text("Sala nova")');
  await page.waitForTimeout(700);
  await page.click('#ver-publicar >> text=Publicar');
  await page.waitForSelector('#pub-titulo', { state: 'visible', timeout: 15000 });
  await page.fill('#pub-desc', 'Teste automático');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('.ed-aviso--ok:has-text("PR atualizado")', { timeout: 20000 });
  const ultimo = publicado();
  const sala = JSON.parse(ultimo).scenes.find((x) => x.id === 'sala-nova');
  assert.match(sala.media.src, /^https:\/\/pub-[a-z0-9]+\.r2\.dev\/campus-ceres\/cenas\/sala-nova\/360-[0-9a-f]{10}\.jpg$/);
  assert.match(sala.media.thumb, /\/capa-[0-9a-f]{10}\.jpg$/);
  assert.ok(!ultimo.includes('local:'), 'tour publicado não pode ter local:');
  ok(`R2: conectar testa a chave; publicar envia ${r2.size} arquivo(s) e o PR leva as URLs públicas`);

  const player = await ctx.newPage();
  await player.goto(`${BASE}player/?tour=campus-ceres`);
  await player.waitForFunction(() => document.querySelector('#cena-titulo').textContent !== 'Carregando…');
  assert.equal(await player.locator('a[href*="editor"]').count(), 0, 'o player não deve ter link para o editor, nem com token');
  await player.close();
  ok('player sem link para o editor, mesmo no navegador com token');
  await page.screenshot({ path: '/tmp/editor-gh.png' });

  // axe-core no editor
  assert.deepEqual(await violacoes(page), [], 'violações de acessibilidade no editor');
  ok('axe-core sem violações WCAG A/AA no editor');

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
