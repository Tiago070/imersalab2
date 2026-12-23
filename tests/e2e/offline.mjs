// Tour sem internet: baixar no player, desligar os servidores de verdade e continuar a visita.
// Um servidor faz o papel do site (dist/) e outro o do R2, em outra origem.
// Uso: npm run build && npm run test:offline   (CHROME_PATH para outro navegador)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { preencherModelo } from '../../src/shared/modelo-pagina.js';
import { ok, abrirNavegador, gerarFotos, gerarWav, violacoes } from './apoio.mjs';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.wav': 'audio/wav' };

/** Servidor que pode ser desligado e religado na mesma porta. `ler(caminho)` devolve um Buffer ou null. */
function servidor(porta, ler) {
  const s = { pedidos: [], atraso: 0, recusar: 0 };
  let http;
  s.ligar = () =>
    new Promise((r) => {
      http = createServer(async (req, res) => {
        const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        s.pedidos.push(`${req.method} ${caminho}`);
        if (s.atraso) await new Promise((x) => setTimeout(x, s.atraso));
        if (s.recusar > 0) {
          s.recusar--;
          return res.writeHead(429).end();
        }
        const corpo = await ler(caminho);
        const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag', vary: 'Origin' };
        if (!corpo) return res.writeHead(404, cors).end();
        const etag = `"${createHash('md5').update(corpo).digest('hex')}"`;
        res.writeHead(200, { ...cors, etag, 'cache-control': 'max-age=600', 'content-length': corpo.length, 'content-type': TIPOS[extname(caminho)] ?? 'text/html' });
        return res.end(req.method === 'HEAD' ? undefined : corpo);
      }).listen(porta, r);
    });
  s.desligar = () =>
    new Promise((r) => {
      http.close(r);
      http.closeAllConnections();
    });
  return s;
}

const SITE = 'http://localhost:4186/imersalab2/';
const MIDIA = 'http://localhost:4187/';
const arquivos = new Map();
const cena = (id, title, hotspots, extra = {}) => ({
  id, title, category: 'geral', media: { type: 'image360', src: `${MIDIA}${id}/360.jpg`, thumb: `${MIDIA}${id}/capa.jpg` }, hotspots, ...extra,
});
const ir = (target, label) => ({ id: `ir-${target}`, type: 'navigation', label, target, position: { yaw: 10, pitch: 0 } });
const tour = {
  format: 'imersalab-tour',
  tour: { id: 'museu', title: 'Museu da Cidade', institution: 'Fundação Exemplo', lang: 'pt-BR', startScene: 'entrada' },
  categories: [{ id: 'geral', name: 'Geral' }],
  scenes: [
    cena('entrada', 'Entrada', [ir('sala', 'Sala')], { a11y: { alt: 'Entrada', audioDescription: { text: 'Uma porta larga.', reviewed: true, source: 'human', audio: `${MIDIA}entrada/voz.wav` } } }),
    cena('sala', 'Sala', [
      ir('entrada', 'Entrada'),
      { id: 'sino', type: 'sound', label: 'Sino', position: { yaw: -30, pitch: 0 }, card: { title: 'Sino', text: 'Três badaladas.', audio: `${MIDIA}sala/sino.wav`, image: `${MIDIA}sala/nao-existe.jpg` } },
      { id: 'filme', type: 'media', label: 'Filme', position: { yaw: 60, pitch: 0 }, card: { title: 'Filme', text: 'História.', video: 'https://youtu.be/abcdefghijk' } },
    ]),
  ],
};

const site = servidor(4186, async (caminho) => {
  const resto = caminho.replace('/imersalab2/', '');
  if (resto === 'tours/museu/tour.json') return Buffer.from(JSON.stringify(tour));
  if (resto === 'tours/museu/') return Buffer.from(preencherModelo(await readFile('dist/tours/modelo/index.html', 'utf8'), tour, '/imersalab2/'));
  return readFile(`dist/${resto}${resto === '' || resto.endsWith('/') ? 'index.html' : ''}`).catch(() => null);
});
const midia = servidor(4187, (caminho) => arquivos.get(caminho.slice(1)) ?? null);

let navegador;
try {
  navegador = await abrirNavegador();
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const [azul, verde, capa] = await gerarFotos(page, ['#1e3a8a', '#166534', '#7c2d12']);
  arquivos.set('entrada/360.jpg', azul).set('sala/360.jpg', verde).set('entrada/capa.jpg', capa).set('sala/capa.jpg', capa);
  arquivos.set('entrada/voz.wav', gerarWav(2)).set('sala/sino.wav', gerarWav(2, 660));
  await Promise.all([site.ligar(), midia.ligar()]);
  const abrirAjuda = async () => {
    await page.click('#btn-ajuda');
    await page.waitForSelector('#ajuda[open] #offline-texto:not(:empty)');
  };
  const esperarTexto = (t) => page.waitForSelector(`#offline-texto:has-text("${t}")`);
  const registros = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const naCena = (titulo) => page.waitForFunction((t) => document.querySelector('#cena-titulo')?.textContent === t && document.querySelector('.hs-marker'), titulo);

  // ---------------------------------------------------------------- interromper e retomar
  await page.goto(`${SITE}player/?tour=museu`);
  await naCena('Entrada');
  await abrirAjuda();
  await esperarTexto('São cerca de');
  assert.equal(await registros(), 0, 'quem não baixa o tour não pode ganhar service worker');
  assert.equal(await page.getAttribute('#manifesto', 'href'), '/imersalab2/tours/museu/manifest.webmanifest');
  assert.deepEqual(await violacoes(page), [], 'acessibilidade: ajuda com o download');
  midia.atraso = 6000; // folga para cancelar antes de a foto chegar, mesmo com o computador ocupado
  await page.click('text=Baixar este tour');
  await page.waitForSelector('#offline-barra:not([hidden])[max]');
  await page.click('#offline-cancelar');
  await esperarTexto('Download interrompido');
  assert.equal(await page.isVisible('#offline-apagar'), false, 'download pela metade não conta como baixado');
  midia.atraso = 0;
  const sala = arquivos.get('sala/360.jpg');
  arquivos.delete('sala/360.jpg');
  await page.click('text=Continuar o download');
  await esperarTexto('Uma das fotos não pôde');
  arquivos.set('sala/360.jpg', sala);
  midia.recusar = 2; // servidor ocupado: insiste sem incomodar a pessoa
  await page.click('text=Continuar o download');
  await esperarTexto('Baixado em');
  await esperarTexto('Arquivos que não puderam ser baixados: 1');
  ok('download mostra o tamanho, pode ser interrompido e retomado, e avisa o que não veio');

  // ---------------------------------------------------------------- sem internet
  await Promise.all([site.desligar(), midia.desligar()]);
  await page.goto(`${SITE}player/?tour=museu`);
  await naCena('Entrada');
  await page.click('#btn-pontos');
  await page.click('#btn-descrever');
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('/voz.wav')));
  await page.click('.ponto:has-text("Sala")');
  await naCena('Sala');
  await page.waitForFunction(() => !document.querySelector('#capa-carregando').classList.contains('visivel'));
  assert.equal(await page.isVisible('#erro'), false);
  if (await page.isHidden('#painel-pontos')) await page.click('#btn-pontos');
  await page.click('.ponto:has-text("Sino")');
  await page.waitForFunction(() => document.querySelector('#cartao-texto audio')?.currentTime > 0);
  await page.evaluate(() => (document.querySelector('#cartao-texto audio').currentTime = 1.5)); // avançar pede um pedaço do arquivo
  await page.waitForFunction(() => document.querySelector('#cartao-texto audio').currentTime > 1.5);
  await page.click('#cartao [data-close]');
  const faixa = await page.evaluate(async (u) => {
    const r = await fetch(u, { headers: { range: 'bytes=10-19' } });
    return [r.status, r.headers.get('content-range'), (await r.arrayBuffer()).byteLength];
  }, `${MIDIA}sala/sino.wav`);
  assert.deepEqual(faixa, [206, `bytes 10-19/${gerarWav(2).length}`, 10]);
  ok('com os servidores desligados, o tour abre, troca de cena e toca os sons');

  await page.goto(`${SITE}player/?tour=museu&scene=sala&vr=simular`);
  await page.waitForFunction(() => document.querySelector('a-scene')?.hasLoaded);
  ok('o modo VR também abre sem internet');

  await page.goto(`${SITE}tours/museu/`);
  await naCena('Entrada');
  assert.match(page.url(), /player\/\?tour=museu/);
  await page.goto(`${SITE}editor/`);
  await page.click('main a:has-text("Museu da Cidade")');
  await naCena('Entrada');
  await page.goto(`${SITE}player/?tour=outro`);
  await page.waitForSelector('#sem-tour:has-text("Verifique sua conexão")');
  ok('a página do tour leva ao player, e as outras mostram os tours baixados');

  // ---------------------------------------------------------------- de volta à rede
  await Promise.all([site.ligar(), midia.ligar()]);
  tour.scenes[0].title = 'Entrada principal';
  arquivos.set('sala/360.jpg', azul); // foto trocada no mesmo endereço
  await page.goto(`${SITE}player/?tour=museu`);
  await naCena('Entrada principal');
  await abrirAjuda();
  await esperarTexto('O tour mudou desde o download');
  midia.pedidos.length = 0;
  await page.click('text=Atualizar o tour baixado');
  await esperarTexto('Baixado em');
  const baixados = midia.pedidos.filter((p) => p.startsWith('GET') && !p.includes('nao-existe'));
  assert.deepEqual(baixados, ['GET /sala/360.jpg'], 'atualizar só pode baixar o que mudou');
  ok('com a rede de volta, vale a versão nova, e atualizar baixa só o que mudou');

  await page.click('#offline-apagar');
  await esperarTexto('Baixe o tour');
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  assert.equal(await registros(), 0);
  ok('apagar não deixa nada no aparelho');

  // ---------------------------------------------------------------- atalhos para o download
  await page.goto(`${SITE}player/?tour=museu`);
  await naCena('Entrada principal');
  await page.click('#btn-menu');
  await page.click('#btn-baixar-tour');
  await page.waitForSelector('#ajuda[open] #offline-baixar:focus');
  assert.equal(await page.isVisible('#menu-cenas'), false);
  ok('o menu Ambientes leva ao download');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${SITE}tours/museu/`);
  midia.pedidos.length = 0;
  await page.waitForTimeout(500);
  assert.deepEqual(midia.pedidos.filter((p) => p.startsWith('HEAD')), [], 'o tamanho só é consultado quando o bloco aparece');
  await page.click('.js-baixar');
  await esperarTexto('São cerca de');
  assert.deepEqual(await violacoes(page), [], 'acessibilidade: página do tour com o download');
  await page.click('#offline-baixar');
  await esperarTexto('Baixado em');
  await Promise.all([site.desligar(), midia.desligar()]);
  await page.goto(`${SITE}player/?tour=museu`);
  await naCena('Entrada principal');
  await Promise.all([site.ligar(), midia.ligar()]);
  await page.goto(`${SITE}tours/museu/#baixar`);
  await esperarTexto('Baixado em');
  await page.click('#offline-apagar');
  await esperarTexto('Baixe o tour');
  assert.equal(await registros(), 0);
  ok('a página do tour baixa, o tour abre sem internet, e dá para apagar por ela');

  assert.deepEqual(erros.filter((e) => !/WebGL|XR/.test(e)), [], 'erros de JavaScript');
  ok('sem erros de JavaScript');
} catch (err) {
  console.error(err, await navegador?.contexts()[0]?.pages()[0]?.textContent('#offline-texto').catch(() => ''));
  process.exitCode = 1;
} finally {
  await navegador?.close();
  await Promise.allSettled([site.desligar(), midia.desligar()]);
}
