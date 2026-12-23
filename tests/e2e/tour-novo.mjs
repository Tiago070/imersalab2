// Ponta a ponta de um tour novo, sem publicar nada de verdade (GitHub e R2 simulados):
// criar no assistente > ligar cenas > roteiro > marca > prévia > publicar > integrar >
// construir o site numa cópia do projeto com o tour.json publicado > abrir página e player > reabrir e editar.
// Uso: npm run build && npm run test:tour-novo   (CHROME_PATH para outro navegador)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ok, servir, abrirNavegador, gerarFotos, gerarWav, isolarRede, semTutorial, simularGithub, simularR2, violacoes } from './apoio.mjs';

const RAIZ = process.cwd();
const TELAS = process.env.TELAS; // pasta para guardar capturas (opcional)
const CAMINHO = 'public/tours/museu-da-cidade/tour.json';
const ceres = readFileSync('public/tours/campus-ceres/tour.json', 'utf8');
const copia = mkdtempSync(join(tmpdir(), 'imersalab-'));
let site;
let siteNovo;
let navegador;

/** Cópia do projeto com o tour integrado, construída com o mesmo comando do deploy. */
function construirCom(tourJson) {
  for (const p of ['index.html', 'package.json', 'package-lock.json', 'vite.config.js', 'editor', 'termos', 'privacidade', 'player', 'public', 'schema', 'scripts', 'src', 'tours']) cpSync(join(RAIZ, p), join(copia, p), { recursive: true });
  symlinkSync(join(RAIZ, 'node_modules'), join(copia, 'node_modules'), 'dir');
  mkdirSync(join(copia, 'public/tours/museu-da-cidade'), { recursive: true });
  writeFileSync(join(copia, CAMINHO), tourJson);
  execFileSync('npm', ['run', 'build'], { cwd: copia, stdio: 'pipe' });
}

try {
  site = await servir(4181);
  navegador = await abrirNavegador();
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  await semTutorial(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const erros = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => erros.push(e.message)));
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());
  const tela = (p, nome) => (TELAS ? p.screenshot({ path: join(TELAS, `${nome}.png`) }) : null);
  const semViolacoes = async (p, onde) => assert.deepEqual(await violacoes(p), [], `acessibilidade: ${onde}`);

  const [entrada, sala, jardim] = await gerarFotos(page, ['#1e3a8a', '#166534', '#7c2d12']);
  const [torta] = await gerarFotos(page, ['#555555'], { largura: 800, altura: 600 });
  await isolarRede(ctx, entrada);
  const github = await simularGithub(ctx, { 'public/tours/campus-ceres/tour.json': ceres });
  const r2 = await simularR2(ctx);
  const foto = (name, buffer) => ({ name, mimeType: 'image/jpeg', buffer });

  // ---------------------------------------------------------------- Meus tours
  await page.goto(`${site.base}editor/`);
  await page.waitForSelector('.cartao-tour:has-text("Campus Ceres")');
  await semViolacoes(page, 'Meus tours');
  await tela(page, '1-meus-tours');
  ok('"Meus tours" lista o tour publicado');

  // ---------------------------------------------------------------- assistente
  await page.click('text=+ Novo tour');
  await page.fill('#n-titulo', 'Campus Ceres');
  await page.waitForSelector('text=Já existe um tour com este endereço');
  await page.fill('#n-titulo', 'Museu da Cidade');
  await page.fill('#n-inst', 'Fundação Exemplo');
  assert.equal(await page.inputValue('#n-id'), 'museu-da-cidade');
  await tela(page, '2-novo-tour');
  await semViolacoes(page, 'assistente, passo 1');
  await page.click('.novo-tour button[type=submit]');
  await page.setInputFiles('#n-fotos', [foto('entrada.jpg', entrada), foto('sala_principal.jpg', sala), foto('foto-comum.jpg', torta)]);
  await page.waitForSelector('.novo-tour__fotos li:nth-child(3)');
  await page.click('.novo-tour button[type=submit]');
  await page.setInputFiles('#n-logo', foto('logo.jpg', torta));
  await page.locator('.novo-tour .campo-cor input:not([type=color])').nth(0).fill('#ffd400'); // amarelo: exige ajuste de contraste
  await page.locator('.novo-tour .campo-cor input:not([type=color])').nth(1).fill('0f766e');
  await page.fill('#n-intro', 'Caminhe pelo museu <b>sem</b> sair de casa.');
  await page.waitForSelector('text=foi escurecida');
  await semViolacoes(page, 'assistente, passo 3');
  await tela(page, '3-novo-tour-marca');
  await page.click('.novo-tour button[type=submit]');
  await page.waitForSelector('.ed-cenas__lista li:nth-of-type(3)');
  await page.waitForSelector('text=Não parecem 360° completas');
  ok('assistente cria o tour com cenas, logo e cores, barra endereço repetido e avisa sobre foto que não é 360°');

  // ---------------------------------------------------------------- cenas e pontos
  const cena = (nome) => page.locator('.ed-cenas__item', { hasText: nome });
  await cena('Foto comum').click();
  await page.click('.ed-painel__corpo >> text=Excluir cena');
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__item').length === 2);
  await page.setInputFiles('input[type=file][multiple]', [foto('jardim.jpg', jardim)]);
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__item').length === 3);
  const ligar = async (de, para) => {
    await cena(de).click();
    await page.waitForSelector('.psv-canvas');
    await page.waitForTimeout(600);
    await page.click('text=+ Ponto de navegação');
    const c = await page.locator('.ed-viewer__psv').boundingBox();
    await page.mouse.click(c.x + c.width * 0.6, c.y + c.height * 0.55);
    await page.waitForSelector('.hs-marker.is-sel');
    await page.locator('.escolha__item', { hasText: para }).click();
  };
  await ligar('Entrada', 'Sala principal');
  await page.waitForSelector('.passos li:nth-child(2):has-text("Sem caminho até: Jardim")');
  await ligar('Sala principal', 'Jardim');
  await page.waitForSelector('.passos li.feito:has-text("Ligar as cenas")');
  ok('"Próximos passos" aponta a cena sem caminho e reconhece quando todas estão ligadas');

  // ---------------------------------------------------------------- sons
  const wav = (name, hz) => ({ name, mimeType: 'audio/wav', buffer: gerarWav(1, hz) });
  await cena('Entrada').click();
  await page.click('summary:has-text("Som ambiente")');
  await page.selectOption('#c-som', 'patio');
  await page.click('text=Ouvir este som');
  await page.waitForSelector('text=Parar o som');
  assert.equal(await page.evaluate(() => localStorage.getItem('imersalab:som')), null, 'ouvir no editor não pode ligar o som de quem visita');
  await cena('Sala principal').click();
  assert.equal(await page.inputValue('#c-som'), '');
  await page.selectOption('#c-som', 'gravacao');
  await page.setInputFiles('[aria-label="Arquivo: Gravação"]', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') });
  await page.waitForSelector('text=Use um arquivo MP3');
  await page.setInputFiles('[aria-label="Arquivo: Gravação"]', { name: 'falso.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('não é som') });
  await page.waitForSelector('text=não conseguiu abrir este áudio');
  await page.setInputFiles('[aria-label="Arquivo: Gravação"]', wav('sala.wav', 220));
  await page.waitForSelector('audio[aria-label="Ouvir: Gravação"]');
  await page.check('text=Gravado no próprio local');
  if (!(await page.locator('#c-ad').count())) await page.click('text=+ Escrever audiodescrição');
  await page.fill('#c-ad', 'Uma sala ampla, com luz natural.');
  await page.click('#c-adextra summary');
  await page.setInputFiles('[aria-label^="Arquivo: Gravação da audiodescrição"]', wav('voz.wav', 330));
  await page.waitForSelector('audio[aria-label^="Ouvir: Gravação da audiodescrição"]');
  await semViolacoes(page, 'cena com sons');
  await tela(page, '3b-sons');
  await page.click('.ed-painel__corpo >> text=+ Informação');
  const caixa = await page.locator('.ed-viewer__psv').boundingBox();
  await page.mouse.click(caixa.x + caixa.width * 0.35, caixa.y + caixa.height * 0.5);
  await page.waitForSelector('#p-rotulo');
  await page.fill('#p-rotulo', 'Sino antigo');
  await page.selectOption('#p-tipo', 'sound');
  await page.fill('#p-ctitulo', 'Sino antigo');
  await page.fill('#p-ctexto', 'Três badaladas de um sino de bronze.');
  await page.setInputFiles('[aria-label="Arquivo: Áudio"]', wav('sino.wav', 660));
  await page.waitForSelector('audio[aria-label="Ouvir: Áudio"]');
  ok('sons: paisagem gerada, gravação do local, audiodescrição gravada e ponto de som; arquivo ruim é recusado');

  // ---------------------------------------------------------------- roteiro
  await page.click('[role=tab]:has-text("Roteiros")');
  await page.click('text=+ Novo roteiro');
  await page.fill('#r-titulo', 'Visita rápida');
  for (const nome of ['Jardim', 'Entrada', 'Sala principal']) await page.locator('.escolha__item', { hasText: nome }).click();
  await page.click('.paradas [aria-label="Subir Entrada"]');
  assert.deepEqual(await page.locator('.paradas__nome').allTextContents(), ['Entrada', 'Jardim', 'Sala principal']);
  await semViolacoes(page, 'editor com roteiro');
  await tela(page, '4-roteiro');
  ok('roteiro montado, com paradas reordenadas');

  // ---------------------------------------------------------------- página
  await page.click('[role=tab]:has-text("Página")');
  await page.fill('#pg-sobre', 'Primeiro parágrafo.\n\nSegundo parágrafo.');
  await tela(page, '5-pagina');
  const [previa] = await Promise.all([ctx.waitForEvent('page'), page.click('text=Ver a página')]);
  await previa.waitForSelector('h1:has-text("Museu da Cidade")');
  assert.equal(await previa.locator('.hero-tour__sub').textContent(), 'Caminhe pelo museu <b>sem</b> sair de casa.', 'texto do tour não pode virar HTML');
  await previa.click('.roteiro-card');
  await previa.waitForFunction(() => document.querySelector('.roteiro__titulo')?.textContent.includes('parada 1 de 3'));
  await previa.close();
  ok('prévia da página abre o rascunho e leva ao roteiro no player');

  // ---------------------------------------------------------------- recarregar e segundo rascunho
  await page.waitForSelector('text=Tour válido');
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__item').length === 3);
  await page.click('text=← Meus tours');
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  await page.waitForFunction(() => document.querySelectorAll('.ed-cenas__item').length > 20);
  await page.waitForTimeout(700);
  await page.click('text=← Meus tours');
  await page.waitForSelector('.cartao-tour:has-text("Museu da Cidade") .selo--rascunho');
  assert.equal(await page.locator('.selo--rascunho').count(), 1, 'só abrir um tour publicado não pode criar rascunho');
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  await page.waitForSelector('#c-titulo');
  await page.fill('#c-titulo', 'Vista aérea editada');
  await page.click('text=← Meus tours'); // antes dos 400 ms do salvamento automático
  await page.waitForFunction(() => document.querySelectorAll('.selo--rascunho').length === 2);
  ok('recarregar mantém o tour; dois rascunhos convivem; sair logo depois de editar não perde a mudança');

  // ---------------------------------------------------------------- publicar
  await page.click('text=Conectar ao GitHub');
  await page.fill('#gh-token', 'github_pat_teste');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('text=Desconectar do GitHub');
  await page.click('[aria-label="Continuar Museu da Cidade"]');
  await page.click('summary:has-text("Mais")');
  await page.click('text=Fotos e sons: conectar ao R2');
  await page.fill('#r2-conta', 'conta-teste');
  await page.fill('#r2-id', 'chave');
  await page.fill('#r2-segredo', 'segredo');
  await page.click('.ed-dialogo[open] button[type=submit]');
  await page.waitForSelector('text=R2 conectado');
  const publicar = async () => {
    await page.click('#ver-publicar >> text=Publicar');
    await page.waitForSelector('#pub-titulo', { state: 'visible' });
    await page.click('.ed-dialogo[open] button[type=submit]');
    await page.waitForSelector('.ed-aviso--ok', { timeout: 30000 });
  };
  await publicar();
  const [pr] = github.prs;
  assert.equal(pr.title, 'Editor: novo tour Museu da Cidade');
  const texto = github.branches[pr.head.ref][CAMINHO];
  const tour = JSON.parse(texto);
  assert.ok(!texto.includes('local:'), 'tour publicado não pode ter foto só do navegador');
  assert.match(tour.tour.logo, /\/museu-da-cidade\/pagina\/logo-[0-9a-f]{10}\.jpg$/);
  assert.match(tour.tour.page.cover, /\/museu-da-cidade\/pagina\/capa-[0-9a-f]{10}\.jpg$/);
  const cenaSala = tour.scenes.find((s) => s.id === 'sala-principal');
  const pontoSino = cenaSala.hotspots.find((h) => h.type === 'sound');
  assert.deepEqual(tour.scenes.find((s) => s.id === 'entrada').ambientSound, { src: 'sintetico:patio', volume: 0.5, recordedOnSite: false });
  assert.equal(cenaSala.ambientSound.recordedOnSite, true);
  for (const [url, re] of [
    [cenaSala.ambientSound.src, /\/cenas\/sala-principal\/som-[0-9a-f]{10}\.wav$/],
    [cenaSala.a11y.audioDescription.audio, /\/cenas\/sala-principal\/audiodescricao-[0-9a-f]{10}\.wav$/],
    [pontoSino.card.audio, /\/cenas\/sala-principal\/[a-z0-9-]+-[0-9a-f]{10}\.wav$/],
  ]) {
    assert.match(url, re);
    assert.equal(r2.get(new URL(url).pathname.slice(1)).tipo, 'audio/wav');
  }
  assert.deepEqual(tour.routes[0].scenes, ['entrada', 'jardim', 'sala-principal']);
  assert.ok([...r2.keys()].every((k) => k.startsWith('museu-da-cidade/')), `arquivos fora da pasta do tour: ${[...r2.keys()]}`);
  await page.click('text=← Meus tours');
  await page.waitForSelector(`.cartao-tour:has-text("Museu da Cidade") a:has-text("PR #${pr.number}")`);
  await tela(page, '6-meus-tours-com-pr');
  ok(`publicar envia ${r2.size} arquivos e abre o PR do tour novo`);

  // ---------------------------------------------------------------- integrar, construir e visitar
  github.integrar(pr);
  construirCom(texto);
  siteNovo = await servir(4182, { raiz: copia });
  const visita = await ctx.newPage();
  const html = await (await fetch(`${siteNovo.base}tours/museu-da-cidade/`)).text();
  assert.ok(html.includes('<title>Museu da Cidade | Fundação Exemplo</title>'), 'a página precisa sair pronta do build');
  assert.ok(html.includes('og:image') && !html.includes('tour:corpo') && !html.includes('noindex'));
  assert.ok(html.includes('&lt;b&gt;sem&lt;/b&gt;'));
  await visita.goto(`${siteNovo.base}tours/museu-da-cidade/`);
  await visita.waitForTimeout(500);
  await visita.evaluate(() => document.querySelectorAll('.surge').forEach((e) => e.classList.add('visivel')));
  await visita.waitForTimeout(900);
  await semViolacoes(visita, 'página do tour');
  if (TELAS) await visita.screenshot({ path: join(TELAS, '7-pagina-publicada.png'), fullPage: true });
  await visita.setViewportSize({ width: 390, height: 844 });
  assert.ok(await visita.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a página não pode rolar para o lado no celular');
  await tela(visita, '8-pagina-celular');
  await visita.setViewportSize({ width: 1440, height: 900 });
  await visita.click('.hero-tour >> text=Iniciar o tour');
  await visita.waitForFunction(() => document.querySelector('#cena-titulo')?.textContent === 'Entrada');
  await visita.waitForSelector('.hs-marker');
  await visita.goto(`${siteNovo.base}player/?tour=museu-da-cidade&scene=sala-principal`);
  await visita.waitForSelector('.hs-marker');
  await visita.click('#btn-pontos');
  await visita.click('.ponto:has-text("Sino antigo")');
  await visita.waitForFunction(() => document.querySelector('#cartao-texto audio')?.currentTime > 0);
  await visita.click('#cartao [data-close]');
  await visita.click('#voltar-inicio');
  await visita.waitForSelector('h1:has-text("Museu da Cidade")');
  await visita.close();
  const indice = await (await fetch(`${siteNovo.base}tours/index.json`)).json();
  // Só os dois tours deste teste: o repositório pode ter outros, publicados pelo editor.
  const paginaPropria = Object.fromEntries(indice.map((t) => [t.id, t.paginaPropria]));
  assert.equal(paginaPropria['campus-ceres'], true);
  assert.equal(paginaPropria['museu-da-cidade'], false);
  ok('com o tour.json do PR, o build gera a página e o player abre o tour novo');

  // ---------------------------------------------------------------- reabrir, com a main já alterada por outro PR
  const outro = structuredClone(tour);
  outro.tour.contact = 'contato@exemplo.org';
  github.branches.main[CAMINHO] = JSON.stringify(outro, null, 2) + '\n';
  await page.reload();
  await page.click('[aria-label$="Museu da Cidade"].btn--primario');
  await page.click('[role=tab]:has-text("Tour")');
  assert.equal(await page.inputValue('#t-contato'), 'contato@exemplo.org', 'sem mudanças pendentes, reabrir traz a versão da main');
  assert.ok(await page.evaluate(() => document.querySelector('#t-id').readOnly), 'o endereço de um tour publicado é fixo');
  await page.fill('#t-titulo', 'Museu da Cidade 360°');
  await page.waitForTimeout(600);
  outro.tour.contentLicense = 'CC-BY-4.0';
  github.branches.main[CAMINHO] = JSON.stringify(outro, null, 2) + '\n';
  await publicar();
  assert.equal(github.prs[1].title, 'Editor: atualização do tour Museu da Cidade 360°');
  const segundo = JSON.parse(github.branches[github.prs[1].head.ref][CAMINHO]).tour;
  assert.equal(segundo.title, 'Museu da Cidade 360°');
  assert.equal(segundo.contentLicense, 'CC-BY-4.0', 'publicar não pode desfazer o que mudou na main');
  ok('reabrir parte da versão publicada, e a segunda publicação preserva o que mudou na main');

  const relevantes = erros.filter((e) => !/WebGL|XR/.test(e));
  assert.deepEqual(relevantes, [], `erros de JavaScript: ${relevantes.join(' | ')}`);
  ok('sem erros de JavaScript');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await navegador?.close();
  site?.parar();
  siteNovo?.parar();
  rmSync(copia, { recursive: true, force: true });
}
