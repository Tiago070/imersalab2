// Painel: login conferido no servidor, permissões e publicação sem chaves no navegador.
// Uso: npm run painel:build && npm run test:painel   (CHROME_PATH para outro navegador)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { ok, abrirNavegador, gerarFotos, isolarRede, semTutorial, violacoes } from './apoio.mjs';
import { TERMO } from '../../src/shared/termo.js';
import { simularAccess, simularApiGithub, subirPainel, AUD } from './apoio-painel.mjs';

const ADMIN = 'admin@exemplo.org';
const SEGREDO = 'segredo-do-github';
const ceres = readFileSync('public/tours/campus-ceres/tour.json', 'utf8');
const sha = 'a'.repeat(40);

// Um segundo tour no repositório, sem página própria, para o teste de tirar do ar.
const INDICE = 'dist-painel/tours/index.json';
const indice = readFileSync(INDICE, 'utf8');
const EXEMPLO = 'tour-de-exemplo';
let prs = [];
const pr = (numero, ref) => ({ number: numero, html_url: `https://github.com/Tiago070/imersalab2/pull/${numero}`, head: { ref, repo: { full_name: 'Tiago070/imersalab2' } } });

let painel, access, github, browser;
try {
  writeFileSync(INDICE, JSON.stringify([...JSON.parse(indice).filter((t) => t.id === 'campus-ceres'), { id: EXEMPLO, title: 'Tour de exemplo', institution: 'Teste', scenes: 3, cover: '', paginaPropria: false }]));
  access = await simularAccess();
  github = await simularApiGithub(({ metodo, url, corpo }) => {
    if (metodo === 'GET' && url.includes(`/contents/public/tours/${EXEMPLO}/tour.json`)) return [200, { sha }];
    if (metodo === 'GET' && url.includes('/contents/public/tours/campus-ceres/tour.json')) return [200, { sha, content: Buffer.from(ceres).toString('base64') }];
    if (metodo === 'GET' && url.includes('/contents/public/tours?')) return [200, [{ type: 'dir', name: 'campus-ceres' }, { type: 'dir', name: EXEMPLO }]];
    if (metodo === 'GET' && url.includes('/git/ref/heads/main')) return [200, { object: { sha } }];
    if (metodo === 'GET' && url.includes('/pulls')) return [200, prs];
    if (metodo === 'DELETE') return [200, {}];
    if (metodo === 'POST' && url.includes('/pulls') && corpo.head.startsWith('retirar/')) return [201, (prs = [pr(92, corpo.head)])[0]];
    if (metodo === 'PUT') return [200, { content: { sha: 'b'.repeat(40) } }];
    if (metodo === 'POST' && url.includes('/pulls')) return [201, { number: 91, html_url: 'https://github.com/Tiago070/imersalab2/pull/91', head: { ref: 'editor/x' } }];
    if (metodo === 'POST') return [201, {}];
    return [404, { message: 'Not Found' }];
  });
  painel = await subirPainel({
    porta: 8790,
    segredos: { ACCESS_DOMINIO: access.url, ACCESS_AUD: AUD, ADMIN_EMAIL: 'Admin@Exemplo.org', GITHUB_TOKEN: SEGREDO },
    vars: { GITHUB_API: github.url },
  });
  const { base } = painel;
  const pedir = (caminho, { email = ADMIN, jwt = email && access.jwt(email), metodo = 'GET', corpo, origem = base, cabecalhos = {} } = {}) =>
    fetch(base + caminho, {
      method: metodo,
      redirect: 'manual',
      headers: { ...(jwt && { 'cf-access-jwt-assertion': jwt }), ...(origem && { origin: origem }), ...cabecalhos },
      body: corpo === undefined ? undefined : corpo instanceof Uint8Array ? corpo : JSON.stringify(corpo),
    });
  const status = async (...a) => (await pedir(...a)).status;

  // ---------------------------------------------------------------- login
  for (const caminho of ['/', '/editor/', '/api/eu', '/tours/campus-ceres/tour.json', '/assets/']) assert.equal(await status(caminho, { jwt: '' }), 401, `${caminho} sem login`);
  const ruins = {
    'assinado por outra chave': access.jwt(ADMIN, { chave: access.deOutro }),
    vencido: access.jwt(ADMIN, { mudar: { exp: 1000 } }),
    'de outra aplicação': access.jwt(ADMIN, { mudar: { aud: ['outra'] } }),
    'de outra equipe': access.jwt(ADMIN, { mudar: { iss: 'https://outra.cloudflareaccess.com' } }),
    'sem algoritmo': access.jwt(ADMIN, { cabeca: { alg: 'none' } }),
    'chave desconhecida': access.jwt(ADMIN, { cabeca: { kid: 'k2' } }),
    'ainda não vale': access.jwt(ADMIN, { mudar: { nbf: Math.floor(Date.now() / 1000) + 3600 } }),
    quebrado: 'a.b.c',
  };
  for (const [nome, jwt] of Object.entries(ruins)) assert.equal(await status('/api/eu', { jwt }), 401, `JWT ${nome}`);
  const [c, , a] = access.jwt(ADMIN).split('.');
  const outroCorpo = access.jwt('intruso@exemplo.org').split('.')[1];
  assert.equal(await status('/api/eu', { jwt: `${c}.${outroCorpo}.${a}` }), 401, 'corpo trocado');
  assert.equal(await status('/api/eu', { email: 'desconhecido@exemplo.org' }), 403, 'login válido, mas sem cadastro');
  assert.equal(await status('/editor/', { email: 'desconhecido@exemplo.org' }), 403);
  ok('sem login válido e cadastro, nada abre, nem arquivo estático');

  const eu = await (await pedir('/api/eu')).json();
  assert.ok(eu.id);
  delete eu.id;
  assert.deepEqual(eu, { nome: 'Administrador', email: ADMIN, papel: 'admin', github: true, ia: false, termo: false });
  ok('o administrador geral é criado no primeiro acesso, sem depender de maiúsculas');

  assert.equal(await status('/api/tours'), 403);
  assert.equal(await status('/api/eu/termo', { metodo: 'POST', corpo: { versao: '2020-01-01' } }), 409);
  assert.equal(await status('/api/eu/termo', { metodo: 'POST', corpo: { versao: TERMO } }), 200);
  assert.equal(await status('/api/tours'), 200);
  ok('nem o administrador usa o painel antes de aceitar a versão atual do termo');

  // ---------------------------------------------------------------- escrita
  const foto = Buffer.from('ffd8ffe000104a464946', 'hex');
  const enviar = (caminho, extra) => status(caminho, { metodo: 'PUT', corpo: foto, ...extra });
  assert.equal(await enviar('/api/midia/campus-ceres/cenas/a/360-1.jpg', { origem: 'https://site-ruim.example' }), 403);
  assert.equal(await enviar('/api/midia/campus-ceres/cenas/a/360-1.jpg', { origem: null }), 403);
  ok('gravação vinda de outro site é recusada');

  assert.equal(await enviar('/api/midia/campus-ceres/cenas/a/360-1.jpg'), 201);
  assert.equal(await enviar('/api/midia/campus-ceres/x.svg'), 400);
  assert.equal(await enviar('/api/midia/campus-ceres/a%2f..%2fx.jpg'), 400);
  assert.equal(await enviar('/api/midia/campus-ceres/x.jpg', { corpo: Buffer.from('<svg onload=alert(1)>') }), 415);
  assert.equal(await enviar('/api/midia/campus-ceres/x.jpg', { corpo: Buffer.concat([foto, Buffer.alloc(61 * 1024 * 1024)]) }), 413);
  ok('só entram fotos e sons de verdade, com nome simples e até o limite');

  // ---------------------------------------------------------------- GitHub
  const antes = github.pedidos.length;
  const gh = (metodo, caminho, corpo) => status(`/api/github/${caminho}`, { metodo, corpo });
  const arquivo = 'contents/public/tours/campus-ceres/tour.json';
  const recusados = [
    ['GET', 'contents/package.json'],
    ['GET', 'actions/secrets'],
    ['GET', 'contents/public/tours/..%2f..%2fpackage.json'],
    ['PUT', 'contents/.github/workflows/pages.yml', { branch: 'editor/a', content: '' }],
    ['PUT', arquivo, { branch: 'main', content: '' }],
    ['PUT', arquivo, { content: '' }],
    ['POST', 'git/refs', { ref: 'refs/heads/main', sha }],
    ['POST', 'git/refs', { ref: 'refs/tags/editor/a', sha }],
    ['POST', 'pulls', { head: 'outra:main', title: 'x' }],
    ['PUT', 'pulls/1/merge', {}],
  ];
  for (const [m, c2, corpo] of recusados) assert.equal(await gh(m, c2, corpo), 403, `${m} ${c2}`);
  assert.equal(github.pedidos.length, antes, 'nada recusado pode chegar ao GitHub');
  assert.equal(await gh('POST', 'pulls', { head: 'editor/a', base: 'gh-pages', title: 'x', maintainer_can_modify: true }), 201);
  assert.deepEqual(github.pedidos.at(-1).corpo, { title: 'x', head: 'editor/a', base: 'main' });
  assert.equal(github.pedidos.at(-1).autorizacao, `Bearer ${SEGREDO}`);
  ok('a ponte do GitHub só alcança os tours, em ramos do editor');

  // ---------------------------------------------------------------- editor
  browser = await abrirNavegador();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await semTutorial(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('dialog', (d) => d.accept());
  await semTutorial(ctx);
  const fotos = await gerarFotos(page, ['#1e3a8a']);
  await isolarRede(ctx, fotos[0]);
  await ctx.setExtraHTTPHeaders({ 'cf-access-jwt-assertion': access.jwt(ADMIN) });
  await page.goto(`${base}/`);
  await page.waitForSelector('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  assert.equal(await page.locator('button:visible', { hasText: 'Conectar ao GitHub' }).count(), 0);
  assert.equal(await page.locator('a:has-text("Sair")').getAttribute('href'), '/cdn-cgi/access/logout');
  assert.deepEqual(await violacoes(page), []);
  await page.click('[aria-label^="Editar Tour Virtual do Campus Ceres"]');
  await page.setInputFiles('.ed-cenas__acoes input[type=file]', { name: 'sala-nova.jpg', mimeType: 'image/jpeg', buffer: fotos[0] });
  await page.waitForSelector('.ed-cenas__titulo:has-text("Sala nova")');
  await page.waitForTimeout(600);
  await page.click('.ed-topo button:text-is("Publicar")');
  await page.locator('dialog[open] button[type=submit]').click();
  await page.waitForSelector('.ed-aviso--ok a[href$="/pull/91"]');
  const gravado = github.pedidos.findLast((p) => p.metodo === 'PUT');
  assert.match(gravado.corpo.branch, /^editor\/campus-ceres-/);
  const publicado = JSON.parse(Buffer.from(gravado.corpo.content, 'base64').toString());
  const nova = publicado.scenes.find((s) => s.title === 'Sala nova');
  assert.match(nova.media.src, /^https:\/\/pub-[a-z0-9]+\.r2\.dev\/campus-ceres\/cenas\/sala-nova\/360-[0-9a-f]{10}\.jpg$/);
  assert.equal(await page.evaluate(() => localStorage.getItem('imersalab-github-token') ?? localStorage.getItem('imersalab-r2')), null);
  assert.ok(!(await page.content()).includes(SEGREDO));
  assert.deepEqual(erros, []);
  ok('o administrador publica o Campus Ceres com foto nova, sem chave nenhuma no navegador');

  // ---------------------------------------------------------------- tirar do ar um tour do repositório
  const retirar = (id) => status(`/api/repositorio/${id}/retirar`, { metodo: 'POST', corpo: {} });
  const gravacoes = () => github.pedidos.filter((p) => p.metodo !== 'GET').length;
  const semMudar = gravacoes();
  assert.equal(await retirar('campus-ceres'), 409, 'o tour da página inicial não sai por aqui');
  assert.equal(await retirar('nao-existe'), 404);
  prs = [pr(50, `editor/${EXEMPLO}-20261223-1200`)];
  assert.equal(await retirar(EXEMPLO), 409, 'uma edição em aberto traria o tour de volta');
  assert.equal(gravacoes(), semMudar);
  prs = [];
  await page.goto(`${base}/painel/`);
  await page.waitForSelector('h2:has-text("Publicados pelo GitHub")');
  assert.equal(await page.locator('[aria-label="Tirar do ar: Tour Virtual do Campus Ceres"]').count(), 0);
  await page.click('[aria-label="Tirar do ar: Tour de exemplo"]');
  assert.deepEqual(await violacoes(page), []);
  if (process.env.TELAS) await page.screenshot({ path: `${process.env.TELAS}/retirar.png` });
  await page.click('dialog[open] button[type=submit]');
  await page.waitForSelector('a[href$="/pull/92"]');
  if (process.env.TELAS) await page.screenshot({ path: `${process.env.TELAS}/retirado.png` });
  const [ramo, apagou, pedido] = github.pedidos.filter((p) => p.metodo !== 'GET').slice(-3);
  assert.match(ramo.corpo.ref, new RegExp(`^refs/heads/retirar/${EXEMPLO}-\\d{8}-\\d{4}$`));
  assert.equal(apagou.metodo, 'DELETE');
  assert.ok(apagou.url.endsWith(`/contents/public/tours/${EXEMPLO}/tour.json`));
  assert.equal(ramo.corpo.ref, `refs/heads/${apagou.corpo.branch}`);
  assert.deepEqual([pedido.corpo.head, pedido.corpo.base], [apagou.corpo.branch, 'main']);
  const antesDeRepetir = gravacoes();
  assert.equal(await retirar(EXEMPLO), 200, 'pedir de novo devolve o mesmo PR');
  assert.equal(gravacoes(), antesDeRepetir);
  assert.deepEqual(await violacoes(page), []);
  assert.deepEqual(erros, []);
  ok('o administrador pede para tirar do ar um tour do repositório, por PR, e só o que pode sair');
} catch (err) {
  console.error(err);
  if (painel) console.error(painel.saida().slice(-3000));
  process.exitCode = 1;
} finally {
  writeFileSync(INDICE, indice);
  await browser?.close();
  await painel?.parar();
  painel?.limpar();
  access?.fechar();
  github?.fechar();
}
