// Guia do editor: tutorial de primeira vez, próximos passos que abrem a tarefa, rascunho com IA (Gemini simulado)
// e fila de revisão, inclusive no tour do Campus Ceres.
// Uso: npm run build && npm run test:guia   (CHROME_PATH para outro navegador; TELAS=pasta guarda capturas)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { ok, servir, abrirNavegador, gerarFotos, isolarRede, violacoes } from './apoio.mjs';

const TELAS = process.env.TELAS;
let site;
let navegador;

try {
  site = await servir(4184);
  navegador = await abrirNavegador();
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: TELAS ? 2 : 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());
  const tela = (nome) => (TELAS ? page.screenshot({ path: join(TELAS, `${nome}.png`) }) : null);
  /** Confere a tela atual no modo claro e no escuro. */
  const semViolacoes = async (onde, nome) => {
    for (const colorScheme of ['dark', 'light']) {
      await page.emulateMedia({ colorScheme });
      await page.waitForFunction((t) => document.documentElement.dataset.tema === t, colorScheme === 'dark' ? 'escuro' : 'claro');
      assert.deepEqual(await violacoes(page), [], `acessibilidade (${colorScheme}): ${onde}`);
      if (nome && colorScheme === 'dark') await tela(`${nome}-escuro`);
    }
  };

  const [a, b] = await gerarFotos(page, ['#1e3a8a', '#166534']);
  await isolarRede(ctx, a);

  // Gemini de mentira: recusa uma chave, esgota a cota de um modelo e responde pelo seguinte.
  const pedidos = [];
  let falhar = null;
  await ctx.route('https://generativelanguage.googleapis.com/**', (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const json = (corpo, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo), headers: cors });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.headers()['x-goog-api-key'] !== 'chave-boa') return json({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 400);
    if (req.method() === 'GET') return json({ name: 'models/x' });
    const corpo = req.postDataJSON();
    const modelo = req.url().split('/').pop().split(':')[0];
    pedidos.push({ modelo, corpo });
    if (modelo === 'gemini-3.5-flash-lite') return json({ error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }, 429);
    const local = corpo.contents[0].parts[0].text.match(/^Local: (.*)$/m)[1];
    if (falhar === local) return json({ promptFeedback: { blockReason: 'SAFETY' } });
    const texto = { resumo: `Resumo de ${local}.`, alt: `Alternativo de ${local}.`, audiodescricao: `Descrição de ${local}: sala ampla, com janela à direita.`, alertas: ['pessoas'], duvidas: ['O balcão é a recepção?'] };
    return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(texto) }] } }] });
  });

  // ---------------------------------------------------------------- tutorial
  await page.goto(`${site.base}editor/`);
  await page.waitForSelector('dialog.tutorial[open] >> text=Comece por aqui');
  await semViolacoes('tutorial em Meus tours');
  await tela('1-tutorial-inicio');
  await page.click('.tutorial >> text=Entendi');
  await page.click('#novo-tour');
  await page.fill('#n-titulo', 'Museu');
  await page.fill('#n-inst', 'Fundação Exemplo');
  await page.click('.novo-tour button[type=submit]');
  await page.setInputFiles('#n-fotos', [{ name: 'entrada.jpg', mimeType: 'image/jpeg', buffer: a }, { name: 'IMG_0042.jpg', mimeType: 'image/jpeg', buffer: b }]);
  await page.click('.novo-tour button[type=submit]');
  await page.click('.novo-tour button[type=submit]');
  const vistos = [];
  await page.waitForSelector('dialog.tutorial[open]');
  for (;;) {
    vistos.push(await page.textContent('#tutorial-titulo'));
    // O recorte desliza até o próximo alvo: medir no meio do caminho daria uma posição que ninguém vê parada.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.evaluate(() => Promise.allSettled(document.querySelector('.tutorial').getAnimations({ subtree: true }).map((a) => a.finished)));
    const foco = await page.locator('.tutorial__foco').boundingBox();
    const cartao = await page.locator('.tutorial__cartao').boundingBox();
    assert.ok(cartao.x >= 0 && cartao.y >= 0 && cartao.x + cartao.width <= 1440 && cartao.y + cartao.height <= 900, `cartão fora da tela: ${vistos.at(-1)}`);
    if (vistos.length !== 3) {
      const cobre = cartao.x < foco.x + foco.width && foco.x < cartao.x + cartao.width && cartao.y < foco.y + foco.height && foco.y < cartao.y + cartao.height;
      assert.ok(!cobre, `o cartão cobre o que deveria mostrar: ${vistos.at(-1)}`);
    }
    await page.waitForTimeout(300);
    await tela(`2-tutorial-${vistos.length}`);
    if (vistos.length === 2) await semViolacoes('tutorial no editor', '2-tutorial');
    const botao = await page.textContent('.tutorial .btn--primario');
    await page.click('.tutorial .btn--primario');
    if (botao === 'Entendi') break;
  }
  assert.equal(vistos.length, 5, vistos.join(' | '));
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForSelector('.ed-cenas__item');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('dialog.tutorial[open]').count(), 0, 'o tutorial só abre sozinho uma vez');
  await page.click('summary:has-text("Mais")');
  await page.click('text=Ver o tutorial');
  await page.waitForSelector('dialog.tutorial[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.tutorial[open]', { state: 'hidden' });
  ok('tutorial: abre na primeira vez em cada tela, cabe na janela, não repete e pode ser revisto');

  // ---------------------------------------------------------------- próximos passos
  const passo = (t) => page.locator('.passos button', { hasText: t });
  await tela('3-editor');
  await page.waitForSelector('.psv-canvas');
  await page.waitForTimeout(600);
  await passo('Ligar as cenas').click();
  await page.waitForSelector('.ed-viewer__dica:has-text("IMG 0042")');
  const c = await page.locator('.ed-viewer__psv').boundingBox();
  await page.mouse.click(c.x + c.width * 0.6, c.y + c.height * 0.55);
  await page.waitForSelector('.escolha__atual:has-text("IMG 0042")');
  assert.equal(await page.inputValue('#p-rotulo'), 'IMG 0042');
  await page.waitForSelector('.passos li.feito:has-text("Ligar as cenas")');
  await passo('Personalizar a página').click();
  await page.waitForFunction(() => document.activeElement?.id === 'pg-intro');
  ok('próximos passos: ligar cena já vem com o destino; página abre no campo que falta');

  // ---------------------------------------------------------------- rascunho com IA
  await passo('Escrever as descrições').click();
  await page.fill('#ia-chave', 'chave-ruim');
  await page.click('.ia button[type=submit]');
  await page.waitForSelector('text=O Google recusou a chave');
  await semViolacoes('conectar a IA');
  await tela('4-ia-chave');
  await page.fill('#ia-chave', 'chave-boa');
  await page.click('.ia button[type=submit]');
  await page.waitForSelector('text=Que lugar é este?');
  const enviar = page.locator('.ia button[type=submit]');
  assert.ok(await enviar.isDisabled(), 'sem nome do local nem autorização, nada é enviado');
  await page.fill('#ia-nome-1', 'Jardim');
  assert.ok(await enviar.isDisabled(), 'sem autorização, nada é enviado');
  await page.check('text=O local autorizou');
  await semViolacoes('conferir antes de enviar', '5-ia');
  await tela('5-ia-conferir');
  assert.equal(pedidos.length, 0);
  falhar = 'Jardim';
  await enviar.click();
  await page.waitForSelector('text=1 rascunho pronto', { timeout: 40000 });
  await page.waitForSelector('.ia__falhas:has-text("Jardim")');
  assert.deepEqual(pedidos.map((p) => p.modelo), ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite']);
  const partes = pedidos[1].corpo.contents[0].parts;
  assert.deepEqual(partes.filter((p) => p.text?.startsWith('Direção')).map((p) => p.text), ['Direção: à frente', 'Direção: à direita', 'Direção: atrás', 'Direção: à esquerda']);
  assert.ok(partes.filter((p) => p.inlineData).every((p) => Buffer.from(p.inlineData.data, 'base64').subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))));
  falhar = null;
  await page.click('text=Tentar o que faltou');
  await enviar.click();
  await page.waitForSelector('.ia >> text=1 rascunho pronto', { timeout: 40000 });
  await tela('6-ia-fim');
  ok('IA: chave conferida, nome e autorização obrigatórios, cota esgotada passa ao outro modelo, falha pode ser repetida');

  // ---------------------------------------------------------------- fila de revisão
  await page.click('.ia >> text=Revisar agora');
  await page.waitForSelector('.fila h1:has-text("Jardim")');
  await page.waitForSelector('.fila__avisos:has-text("O balcão é a recepção?")');
  await page.waitForSelector('text=0 de 2 revisadas');
  await page.waitForSelector('.fila .psv-canvas');
  await page.waitForTimeout(800);
  await semViolacoes('fila de revisão', '7-fila');
  await tela('7-fila');
  await page.fill('#f-ad', 'Texto corrigido por mim.');
  await page.click('.fila button[type=submit]');
  await page.waitForSelector('.fila h1:has-text("Entrada")');
  assert.equal(await page.inputValue('#f-ad'), 'Descrição de Entrada: sala ampla, com janela à direita.');
  assert.equal(await page.inputValue('#f-resumo'), 'Resumo de Entrada.');
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('text=2 de 2 revisadas');
  await page.waitForSelector('text=Não falta nenhuma');
  await page.click('text=← Voltar ao editor');
  await page.waitForSelector('.passos li.feito:has-text("Revisar as descrições")');
  await page.waitForTimeout(700);
  const salvo = await page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('imersalab-editor');
    r.onsuccess = () => {
      const q = r.result.transaction('rascunho').objectStore('rascunho').getAll();
      q.onsuccess = () => (r.result.close(), res(q.result[0].tour));
    };
  }));
  assert.deepEqual(salvo.scenes.map((s) => [s.id, s.title, s.a11y.audioDescription.reviewed, s.a11y.audioDescription.source]), [['entrada', 'Entrada', true, 'ai'], ['jardim', 'Jardim', true, 'ai']]);
  assert.equal(salvo.scenes[0].hotspots[0].target, 'jardim', 'o ponto acompanha o endereço novo da cena');
  assert.ok(!JSON.stringify(salvo).includes('chave-boa'));
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('imersalab-avisos-ia')).length), 0);
  ok('fila: corrigir, aprovar por botão ou Ctrl+Enter, avisos da IA somem ao aprovar e tudo fica salvo');

  // ---------------------------------------------------------------- Campus Ceres
  await page.click('text=← Meus tours');
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  await page.click('#abrir-revisao');
  await page.waitForSelector('text=/^0 de 88 revisadas/');
  const primeira = await page.textContent('.fila h1');
  await page.click('.fila button[type=submit]');
  await page.waitForSelector('text=1 de 88 revisadas');
  assert.notEqual(await page.textContent('.fila h1'), primeira);
  await page.locator('.fila__filtro select').first().selectOption({ index: 2 });
  await page.waitForTimeout(500);
  assert.match(await page.textContent('.fila__progresso label'), /^0 de \d+ revisadas$/);
  await tela('8-fila-ceres');
  await page.click('text=← Voltar ao editor');
  await page.waitForTimeout(500);
  await tela('9-editor-ceres');
  await semViolacoes('editor do Campus Ceres');
  ok('fila com as 88 cenas do Campus Ceres, com filtro por área');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#abrir-revisao');
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a fila não pode rolar para o lado no celular');
  await tela('10-fila-celular');
  ok('fila cabe no celular');

  const relevantes = erros.filter((e) => !/WebGL|XR/.test(e));
  assert.deepEqual(relevantes, [], `erros de JavaScript: ${relevantes.join(' | ')}`);
  ok('sem erros de JavaScript');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await navegador?.close();
  site?.parar();
}
