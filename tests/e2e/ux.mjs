// Regras de tela que valem em qualquer tamanho: nada rola para o lado, texto e alvo de toque têm tamanho mínimo,
// e os estados de erro dizem o que houve e oferecem uma saída.
// Uso: npm run build && npm run test:ux   (CHROME_PATH para outro navegador; TELAS=pasta guarda capturas)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { ok, servir, abrirNavegador, gerarFotos, isolarRede, semTutorial, violacoes } from './apoio.mjs';

const TELAS = process.env.TELAS;
const FONTE_MINIMA = 11; // px
const ALVO_MINIMO = 24; // px, WCAG 2.2, critério 2.5.8
let site;
let navegador;

/** O que foge das regras na tela atual. Link no meio de um texto fica de fora do alvo mínimo, como na WCAG. */
const medir = (page) =>
  page.evaluate(
    ({ fonte, alvo }) => {
      const nome = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''} "${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 30)}"`;
      const achados = new Set();
      if (document.documentElement.scrollWidth > innerWidth) achados.add(`rola para o lado: ${document.documentElement.scrollWidth} px em ${innerWidth}`);
      for (const e of document.querySelectorAll('body *')) {
        if (!e.checkVisibility() || e.closest('.sr-only, [aria-hidden="true"]')) continue;
        if (!e.childElementCount && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < fonte) achados.add(`texto de ${getComputedStyle(e).fontSize}: ${nome(e)}`);
        if (!e.matches('a, button, select, summary, input:not([type=checkbox], [type=radio], [type=range], [type=file])')) continue;
        if (e.matches('a') && getComputedStyle(e).display === 'inline') continue;
        const r = e.getBoundingClientRect();
        if (r.width > 1 && (r.width < alvo || r.height < alvo)) achados.add(`alvo de ${Math.round(r.width)}x${Math.round(r.height)}: ${nome(e)}`);
      }
      return [...achados];
    },
    { fonte: FONTE_MINIMA, alvo: ALVO_MINIMO },
  );

try {
  site = await servir(4186);
  navegador = await abrirNavegador();
  const apoio = await navegador.newPage();
  const [foto] = await gerarFotos(apoio, ['#1e3a8a']);
  await apoio.close();
  const erros = [];

  const abrir = async (nome, viewport, toque) => {
    const ctx = await navegador.newContext({ viewport, hasTouch: toque, isMobile: toque });
    await semTutorial(ctx);
    await isolarRede(ctx, foto);
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`));
    const tela = (t) => (TELAS ? page.screenshot({ path: join(TELAS, `${nome}-${t}.png`) }) : null);
    const conferir = async (t) => {
      await tela(t);
      assert.deepEqual(await medir(page), [], `${nome}, ${t}`);
    };
    return { ctx, page, tela, conferir };
  };

  const percorrer = async (nome, viewport, toque) => {
    const { ctx, page, conferir } = await abrir(nome, viewport, toque);
    for (const [t, caminho] of [['inicio', ''], ['ceres', 'tours/campus-ceres/'], ['privacidade', 'privacidade/'], ['termos', 'termos/']]) {
      await page.goto(site.base + caminho);
      await page.waitForLoadState('load');
      if (t === 'ceres') await page.waitForSelector('.area');
      await conferir(t);
    }

    await page.goto(`${site.base}player/?tour=campus-ceres`);
    await page.waitForSelector('.hs-marker', { state: 'attached' });
    await conferir('player');
    await page.click('#btn-pontos');
    await conferir('player-pontos');
    await page.click('#fechar-pontos');
    await page.click('#btn-menu');
    await conferir('player-menu');
    await page.click('#aba-roteiros');
    await conferir('player-roteiros');
    await page.keyboard.press('Escape');
    await page.click('#btn-ajuda');
    await conferir('player-ajuda');
    await page.goto(`${site.base}player/?tour=campus-ceres&route=trilha-ecologica`);
    await page.waitForSelector('#roteiro-nav:not([hidden])');
    // O player grava a cena no endereço ao terminar de abrir; sair antes disso interrompe a navegação seguinte.
    await page.waitForFunction(() => new URL(location.href).searchParams.has('scene'));
    await conferir('player-roteiro');

    await page.goto(`${site.base}editor/`);
    await page.waitForSelector('.cartao-tour');
    await conferir('meus-tours');
    await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
    await page.waitForSelector('.ed-viewer__psv .psv-canvas');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => scrollY), 0, `${nome}: o editor precisa abrir no topo da página`);
    await conferir('editor');

    // Menu Mais: fecha com Esc (o foco volta para o botão) e com um clique fora.
    const menu = page.locator('.menu-suspenso[open]');
    await page.click('summary:has-text("Mais")');
    await menu.waitFor();
    assert.equal(await menu.locator('text=esquecer a chave').count(), 0, 'sem chave da IA, não há o que esquecer');
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Mais');
    await page.click('summary:has-text("Mais")');
    await menu.waitFor();
    await page.click('.ed-topo__tour');
    await menu.waitFor({ state: 'detached' });

    await page.click('#abrir-revisao');
    await page.waitForSelector('.fila .psv-canvas');
    await conferir('fila');
    // O botão de aprovar não pode ficar por cima do texto que está sendo aprovado.
    await page.locator('#f-ad').scrollIntoViewIfNeeded();
    const visivel = await page.locator('#f-ad').evaluate((e) => {
      const r = e.getBoundingClientRect();
      const y = Math.min(r.bottom, innerHeight) - 20;
      return r.height > 80 && e.contains(document.elementFromPoint(r.left + r.width / 2, Math.max(r.top + 5, Math.min(y, r.top + r.height / 2))));
    });
    assert.ok(visivel, `${nome}: a audiodescrição precisa aparecer na fila de revisão`);
    await ctx.close();
    ok(`${nome} (${viewport.width}x${viewport.height}): telas sem rolagem lateral, texto a partir de ${FONTE_MINIMA} px e alvos a partir de ${ALVO_MINIMO} px`);
  };
  await Promise.all([
    percorrer('computador', { width: 1366, height: 768 }, false),
    percorrer('tablet', { width: 820, height: 1180 }, true),
    percorrer('celular', { width: 360, height: 640 }, true),
  ]);

  // ---------------------------------------------------------------- erros
  const { ctx, page, tela } = await abrir('erros', { width: 390, height: 844 }, true);
  await page.goto(`${site.base}player/?tour=nao-existe`);
  await page.waitForSelector('#sem-tour:not([hidden])');
  assert.equal(await page.textContent('#cena-titulo'), 'Tour não encontrado');
  assert.ok(!/token|JSON|<|\d{3}/i.test(await page.textContent('#sem-tour-texto')), 'mensagem técnica para o visitante');
  assert.ok(!(await page.isVisible('.topbar__actions')), 'botões do tour sem tour nenhum');
  assert.ok(!(await page.isVisible('#sem-tour-repetir')), 'tentar de novo não resolve um endereço errado');
  assert.deepEqual(await violacoes(page), []);
  await tela('sem-tour');
  await page.click('#sem-tour-inicio');
  await page.waitForSelector('#titulo-home');

  await ctx.route('**/campus-ceres/tour.json', (r) => r.abort());
  await page.goto(`${site.base}player/?tour=campus-ceres`);
  await page.waitForSelector('#sem-tour-repetir:visible');
  await tela('sem-conexao');
  await ctx.unroute('**/campus-ceres/tour.json');
  await page.click('#sem-tour-repetir');
  await page.waitForSelector('.hs-marker', { state: 'attached' });
  ok('tour que não existe leva ao início; sem conexão, dá para tentar de novo');

  await page.goto(`${site.base}player/?tour=campus-ceres&scene=nao-existe`);
  await page.waitForSelector('#erro:not([hidden]) >> text=não existe mais');
  await page.click('#erro-fechar');
  assert.ok(!(await page.isVisible('#erro')));

  // Foto que falha na troca de cena, e depois na primeira cena.
  const semFoto = (r) => (/360/.test(r.request().url()) ? r.abort() : r.fallback());
  await ctx.route(/r2\.dev/, semFoto);
  await page.click('#btn-menu');
  await page.click('#lista-cenas [data-scene="biblioteca"]');
  await page.waitForSelector('#erro-repetir:visible');
  await tela('foto-falhou');
  await ctx.unroute(/r2\.dev/, semFoto);
  await page.click('#erro-repetir');
  await page.waitForSelector('.hs-marker', { state: 'attached' });
  assert.ok(!(await page.isVisible('#erro')), 'o aviso some quando a foto carrega');
  await ctx.route(/r2\.dev/, semFoto);
  await page.goto(`${site.base}player/?tour=campus-ceres`);
  await page.waitForSelector('#erro-repetir:visible');
  await ctx.unroute(/r2\.dev/, semFoto);
  await page.click('#erro-repetir');
  await page.waitForSelector('.hs-marker', { state: 'attached' });
  // Foto que fica pronta entre a capa aparecer e o quadro seguinte: a capa não pode ficar presa na tela.
  await page.evaluate(() => {
    const quadro = window.requestAnimationFrame;
    const capa = document.querySelector('#capa-carregando');
    // Segura os quadros pedidos logo depois de a capa aparecer, até a foto estar pronta.
    window.requestAnimationFrame = (f) => {
      if (!/visivel/.test(String(f))) return quadro(f);
      window.quadroPreso = f;
      return -1;
    };
    const cancelar = window.cancelAnimationFrame;
    window.cancelAnimationFrame = (id) => (id === -1 ? (window.quadroPreso = null) : cancelar(id));
    window.capa = capa;
  });
  const lenta = async (r) => {
    if (!/360/.test(r.request().url())) return r.fallback();
    await new Promise((f) => setTimeout(f, 600));
    return r.fallback();
  };
  await ctx.route(/r2\.dev/, lenta);
  await page.click('#btn-menu');
  await page.click('#lista-cenas [data-scene="quadra"]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('scene') === 'quadra');
  await page.evaluate(() => window.quadroPreso?.());
  await page.waitForFunction(() => window.capa.hidden, null, { timeout: 3000 });
  await ctx.close();
  ok('foto que não carrega mostra "Tentar de novo", o aviso some quando dá certo e a capa não fica presa');

  // As falhas de rede forçadas acima também chegam ao console, vindas do visualizador.
  assert.deepEqual(erros.filter((e) => !/WebGL|XR|^erros: Failed to fetch/.test(e)), [], 'erros de JavaScript');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await navegador?.close();
  site?.parar();
}
