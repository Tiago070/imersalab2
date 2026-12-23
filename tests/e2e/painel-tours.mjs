// Painel: cadastro, isolamento entre pessoas, aprovação e o tour no site público.
// Uso: npm run painel:build && npm run test:painel   (CHROME_PATH para outro navegador)
import assert from 'node:assert/strict';
import { ok, abrirNavegador, gerarFotos, gerarWav, isolarRede, semTutorial, violacoes } from './apoio.mjs';
import { TERMO } from '../../src/shared/termo.js';
import { simularAccess, simularApiGithub, subirPainel, AUD } from './apoio-painel.mjs';

const ADMIN = 'admin@exemplo.org';
const ANA = 'ana@exemplo.org';
const BIA = 'bia@exemplo.org';
const PUBLICO = 'http://localhost:8792';

let painel, publico, access, github, cloudflare, gemini, browser;
try {
  access = await simularAccess();
  github = await simularApiGithub(({ url }) => (url.includes('/pulls') ? [200, []] : [200, [{ type: 'dir', name: 'campus-ceres' }]]));
  let cloudflareNoAr = true;
  cloudflare = await simularApiGithub(() => (cloudflareNoAr ? [200, { success: true }] : [500, { success: false }]));
  let respostaGemini = [200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ resumo: 'Resumo da IA.', alt: 'Alt da IA.', audiodescricao: 'Sala ampla, com janela à direita.', alertas: [], duvidas: [] }) }] } }] }];
  gemini = await simularApiGithub(() => respostaGemini);
  painel = await subirPainel({
    porta: 8791,
    segredos: { ACCESS_DOMINIO: access.url, ACCESS_AUD: AUD, ADMIN_EMAIL: ADMIN, GITHUB_TOKEN: 'x', CF_CONTA: 'conta', CF_GRUPO: 'grupo', CF_TOKEN: 'segredo-cf', GEMINI_KEY: 'segredo-gemini' },
    vars: { GITHUB_API: github.url, CF_API: cloudflare.url, PUBLICO_URL: PUBLICO, GEMINI_API: gemini.url, LIMITE_PESSOA_GB: 3e6 / 1024 ** 3, LIMITE_TOTAL_GB: 5e6 / 1024 ** 3, LIMITE_TOURS: 3, LIMITE_IA_DIA: 2 },
  });
  publico = await subirPainel({ porta: 8792, segredos: {}, vars: { MEMORIA_MS: 1000 }, config: 'servidor/publico.wrangler.jsonc', pasta: painel.pasta });
  const { base } = painel;
  const chamar = async (email, metodo, caminho, corpo) => {
    const res = await fetch(base + caminho, {
      method: metodo,
      headers: { 'cf-access-jwt-assertion': access.jwt(email), origin: base },
      body: corpo === undefined ? undefined : corpo instanceof Uint8Array ? corpo : JSON.stringify(corpo),
    });
    const texto = await res.text();
    let dados = texto;
    try {
      dados = JSON.parse(texto);
    } catch {}
    return { status: res.status, dados, headers: res.headers };
  };
  const espera = async (status, ...a) => {
    const r = await chamar(...a);
    assert.equal(r.status, status, `${a.slice(0, 3).join(' ')}: ${JSON.stringify(r.dados).slice(0, 300)}`);
    return r.dados;
  };
  const aceitar = (email) => espera(200, email, 'POST', '/api/eu/termo', { versao: TERMO });
  const noSite = async (caminho, opcoes) => fetch(PUBLICO + caminho, opcoes);

  // ---------------------------------------------------------------- pessoas
  await espera(403, ANA, 'GET', '/api/eu');
  await aceitar(ADMIN);
  assert.equal((await espera(201, ADMIN, 'POST', '/api/pessoas', { nome: 'Ana', email: ' Ana@Exemplo.org ' })).acesso, 'ok');
  assert.deepEqual(cloudflare.pedidos.at(-1).corpo.include.map((x) => x.email.email).sort(), [ADMIN, ANA]);
  cloudflareNoAr = false;
  assert.equal((await espera(201, ADMIN, 'POST', '/api/pessoas', { nome: 'Bia', email: BIA })).acesso, 'falhou');
  cloudflareNoAr = true;
  assert.equal((await espera(200, ADMIN, 'POST', '/api/acesso/sincronizar', {})).acesso, 'ok');
  assert.equal(cloudflare.pedidos.at(-1).corpo.include.length, 3);
  await espera(409, ADMIN, 'POST', '/api/pessoas', { nome: 'Outra Ana', email: ANA });
  await espera(400, ADMIN, 'POST', '/api/pessoas', { nome: 'X', email: 'nao-e-email' });
  const pessoas = await espera(200, ADMIN, 'GET', '/api/pessoas');
  const id = (e) => pessoas.find((p) => p.email === e).id;
  await espera(403, ADMIN, 'PATCH', `/api/pessoas/${id(ADMIN)}`, { ativo: false });
  await espera(403, ADMIN, 'DELETE', `/api/pessoas/${id(ADMIN)}`);
  assert.equal((await espera(200, ANA, 'GET', '/api/eu')).papel, 'editor');
  ok('só o administrador cadastra, o Access acompanha e o administrador geral não pode ser barrado');

  // ---------------------------------------------------------------- termo
  for (const [m, c, corpo] of [['GET', '/api/tours'], ['POST', '/api/tours', { id: 'x' }], ['PUT', '/api/midia/x/a.jpg', new Uint8Array(3)], ['POST', '/api/ia', {}]]) {
    assert.equal((await espera(403, ANA, m, c, corpo)).termo, true);
  }
  await aceitar(ANA);
  await aceitar(BIA);
  ok('sem aceitar o termo, a pessoa só alcança os próprios dados');

  // ---------------------------------------------------------------- isolamento
  const tour = (id, extra = {}) => ({
    format: 'imersalab-tour',
    version: '1.1',
    tour: { id, title: `Tour ${id}`, institution: 'Inst', lang: 'pt-BR', startScene: 'a', ...extra },
    categories: [{ id: 'g', name: 'Geral' }],
    scenes: [{ id: 'a', title: 'A', category: 'g', media: { type: 'photo360', src: `${base}/midia/${id}/cenas/a/360-1.jpg` }, hotspots: [] }],
  });
  const foto = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(500, 7)]);
  await espera(201, ANA, 'POST', '/api/tours', { id: 'da-ana' });
  for (const ruim of ['da-ana', 'campus-ceres', 'modelo']) await espera(409, BIA, 'POST', '/api/tours', { id: ruim });
  for (const ruim of ['../x', 'Com Espaço', '', 5, 'a'.repeat(61)]) await espera(400, BIA, 'POST', '/api/tours', { id: ruim });
  await espera(201, ANA, 'PUT', '/api/midia/da-ana/cenas/a/360-1.jpg', foto);
  assert.equal((await espera(200, ANA, 'PUT', '/api/tours/da-ana', { tour: tour('da-ana'), revisao: 0 })).revisao, 1);

  const proibidas = [
    ['GET', '/api/tours/da-ana'],
    ['PUT', '/api/tours/da-ana', { tour: tour('da-ana'), revisao: 1 }],
    ['DELETE', '/api/tours/da-ana'],
    ['POST', '/api/tours/da-ana/publicar', { revisao: 1 }],
    ['POST', '/api/tours/da-ana/retirar', {}],
    ['GET', '/api/tours/da-ana/versoes'],
    ['POST', '/api/tours/da-ana/restaurar', { versao: 1 }],
    ['PUT', '/api/midia/da-ana/cenas/a/360-1.jpg', foto],
    ['PUT', '/api/midia/campus-ceres/cenas/a/360-1.jpg', foto],
    ['GET', '/midia/da-ana/cenas/a/360-1.jpg'],
    ['GET', '/tours/da-ana/'],
    ['GET', '/tours/da-ana/tour.json'],
  ];
  for (const [m, c, corpo] of proibidas) await espera(404, BIA, m, c, corpo);
  const soAdmin = [
    ['POST', '/api/tours/da-ana/aprovar', { versao: 1 }],
    ['POST', '/api/tours/da-ana/devolver', {}],
    ['POST', '/api/tours/da-ana/reativar', {}],
    ['POST', '/api/tours/da-ana/dono', { dono: id(BIA) }],
    ['GET', '/api/pessoas'],
    ['POST', '/api/pessoas', { nome: 'C', email: 'c@exemplo.org' }],
    ['PATCH', `/api/pessoas/${id(BIA)}`, { ativo: false }],
    ['DELETE', `/api/pessoas/${id(BIA)}`],
    ['POST', '/api/acesso/sincronizar', {}],
    ['GET', '/api/registro'],
    ['GET', '/api/github/pulls'],
    ['GET', '/api/repositorio'],
    ['POST', '/api/repositorio/tour-de-exemplo/retirar', {}],
    ['PUT', '/api/github/contents/public/tours/campus-ceres/tour.json', { branch: 'editor/a', content: '' }],
  ];
  for (const [m, c, corpo] of soAdmin) await espera(403, ANA, m, c, corpo);
  assert.deepEqual(await espera(200, BIA, 'GET', '/api/tours'), []);
  assert.equal((await espera(200, ADMIN, 'GET', '/api/tours'))[0].dono.nome, 'Ana');
  await espera(201, BIA, 'POST', '/api/tours', { id: 'da-bia' });
  await espera(400, BIA, 'PUT', '/api/tours/da-bia', { tour: { ...tour('da-ana'), tour: tour('da-bia').tour }, revisao: 0 });
  await espera(400, BIA, 'PUT', '/api/tours/da-bia', { tour: tour('da-ana'), revisao: 0 });
  ok('uma pessoa não vê, não muda e nem descobre os tours das outras');

  // ---------------------------------------------------------------- gravar e publicar
  assert.equal((await espera(409, ANA, 'PUT', '/api/tours/da-ana', { tour: tour('da-ana'), revisao: 0 })).revisao, 1);
  await espera(409, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 0 });
  const comScript = tour('da-ana');
  comScript.scenes[0].hotspots.push({ id: 'p', type: 'info', position: { yaw: 0, pitch: 0 }, label: 'P', card: { title: 'P', link: { href: 'javascript:alert(1)', label: 'x' } } });
  await espera(200, ANA, 'PUT', '/api/tours/da-ana', { tour: comScript, revisao: 1 });
  await espera(422, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 2 });
  const semFoto = tour('da-ana');
  semFoto.scenes[0].media.src = `${base}/midia/da-ana/nao-enviada.jpg`;
  await espera(200, ANA, 'PUT', '/api/tours/da-ana', { tour: semFoto, revisao: 2 });
  await espera(422, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 3 });
  const malicioso = '"><script>window.invadiu=1</script>';
  await espera(200, ANA, 'PUT', '/api/tours/da-ana', { tour: tour('da-ana', { title: malicioso }), revisao: 3 });
  assert.equal((await espera(200, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 4 })).situacao, 'aguardando');
  assert.equal((await noSite('/tours/da-ana/')).status, 404);
  assert.equal((await noSite('/midia/da-ana/cenas/a/360-1.jpg')).status, 404);
  // A pessoa muda o tour depois de enviar: o administrador vê e aprova só o que foi enviado.
  await espera(200, ANA, 'PUT', '/api/tours/da-ana', { tour: tour('da-ana', { title: 'Mudou depois' }), revisao: 4 });
  assert.equal((await espera(200, ADMIN, 'GET', '/tours/da-ana/tour.json')).tour.title, malicioso);
  assert.equal((await espera(200, ANA, 'GET', '/tours/da-ana/tour.json')).tour.title, 'Mudou depois');
  await espera(409, ADMIN, 'POST', '/api/tours/da-ana/aprovar', { versao: 7 });
  await espera(200, ADMIN, 'POST', '/api/tours/da-ana/aprovar', { versao: 1 });
  ok('a primeira publicação espera a aprovação, que vale só para a versão vista');

  // ---------------------------------------------------------------- site público
  const esperarSite = async (caminho, status) => {
    for (let i = 0; i < 70; i++) {
      const r = await noSite(caminho);
      if (r.status === status) return r;
      await r.arrayBuffer();
      await new Promise((s) => setTimeout(s, 500));
    }
    throw new Error(`${caminho} não chegou a ${status}`);
  };
  const pagina = await esperarSite('/tours/da-ana/', 200);
  const html = await pagina.text();
  assert.ok(!html.includes('<script>window.invadiu') && html.includes('&lt;script&gt;'));
  assert.match(pagina.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal((await noSite('/player/')).headers.get('content-security-policy'), pagina.headers.get('content-security-policy'));
  const json = await (await noSite('/tours/da-ana/tour.json')).json();
  assert.equal(json.scenes[0].media.src, `${PUBLICO}/midia/da-ana/cenas/a/360-1.jpg`);
  const f = await noSite('/midia/da-ana/cenas/a/360-1.jpg');
  assert.equal(f.headers.get('content-type'), 'image/jpeg');
  assert.match(f.headers.get('content-security-policy'), /sandbox/);
  assert.deepEqual(Buffer.from(await f.arrayBuffer()), foto);
  const parte = await noSite('/midia/da-ana/cenas/a/360-1.jpg', { headers: { range: 'bytes=0-9' } });
  assert.deepEqual([parte.status, parte.headers.get('content-range'), (await parte.arrayBuffer()).byteLength], [206, `bytes 0-9/${foto.length}`, 10]);
  assert.equal((await noSite('/midia/da-ana/cenas/a/360-1.jpg', { headers: { 'if-none-match': f.headers.get('etag') } })).status, 304);
  await espera(201, ANA, 'PUT', '/api/midia/da-ana/cenas/a/360-2.jpg', foto);
  assert.equal((await noSite('/midia/da-ana/cenas/a/360-2.jpg')).status, 404);
  assert.equal((await noSite('/tours/da-ana/tour.json', { method: 'PUT', body: '{}' })).status, 405);
  assert.equal((await noSite('/api/tours')).status, 404);
  assert.equal((await noSite('/tours/campus-ceres/')).status, 200);
  ok('o site público mostra só o que foi aprovado, com texto malicioso inofensivo');

  assert.equal((await espera(200, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 5 })).situacao, 'publicado');
  assert.equal((await espera(200, ANA, 'POST', '/api/tours/da-ana/restaurar', { versao: 1 })).revisao, 6);
  assert.equal((await espera(200, ANA, 'GET', '/api/tours/da-ana')).tour.tour.title, malicioso);
  assert.deepEqual((await espera(200, ANA, 'GET', '/api/tours/da-ana/versoes')).map((v) => [v.n, v.noAr]), [[2, true], [1, false]]);
  await espera(200, ADMIN, 'POST', '/api/tours/da-ana/retirar', { recado: 'Foto errada' });
  await espera(403, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 6 });
  assert.equal((await espera(200, ANA, 'GET', '/api/tours'))[0].recado, 'Foto errada');
  await espera(200, ADMIN, 'POST', '/api/tours/da-ana/reativar', {});
  assert.equal((await espera(200, ANA, 'POST', '/api/tours/da-ana/publicar', { revisao: 6 })).situacao, 'publicado');
  ok('depois de aprovado publica direto; o administrador pode suspender, e versões antigas voltam');

  await espera(409, ADMIN, 'DELETE', `/api/pessoas/${id(ANA)}`);
  await espera(200, ADMIN, 'POST', '/api/tours/da-ana/dono', { dono: id(BIA) });
  await espera(404, ANA, 'GET', '/api/tours/da-ana');
  await espera(200, BIA, 'GET', '/api/tours/da-ana');
  await espera(200, ADMIN, 'PATCH', `/api/pessoas/${id(BIA)}`, { ativo: false });
  await espera(403, BIA, 'GET', '/api/tours');
  assert.ok(!cloudflare.pedidos.at(-1).corpo.include.some((x) => x.email.email === BIA));
  await espera(200, ADMIN, 'PATCH', `/api/pessoas/${id(BIA)}`, { ativo: true });
  await espera(200, BIA, 'DELETE', '/api/tours/da-ana');
  await espera(200, ADMIN, 'DELETE', `/api/pessoas/${id(ANA)}`);
  await espera(403, ANA, 'GET', '/api/eu');
  const registro = await espera(200, ADMIN, 'GET', '/api/registro');
  assert.ok(registro.some((r) => r.acao === 'tour:pedir-aprovacao' && r.pessoa === null));
  assert.ok(!JSON.stringify(registro).includes(ANA));
  ok('bloquear vale na hora, e excluir a pessoa deixa o registro sem identificação');

  // ---------------------------------------------------------------- limites e IA
  const DANI = 'dani@exemplo.org';
  await espera(201, ADMIN, 'POST', '/api/pessoas', { nome: 'Dani', email: DANI });
  await aceitar(DANI);
  for (const t of ['dani-1', 'dani-2', 'dani-3']) await espera(201, DANI, 'POST', '/api/tours', { id: t });
  await espera(409, DANI, 'POST', '/api/tours', { id: 'dani-4' });
  const pesada = Buffer.concat([foto, Buffer.alloc(1.2e6 - foto.length)]);
  // Os três ao mesmo tempo: o limite é de 3 MB por pessoa, então só dois cabem.
  const envios = await Promise.all([1, 2, 3].map((n) => chamar(DANI, 'PUT', `/api/midia/dani-${n}/a.jpg`, pesada)));
  assert.deepEqual(envios.map((r) => r.status).sort(), [201, 201, 507]);
  const jaTem = envios.findIndex((r) => r.status === 201) + 1;
  await espera(200, DANI, 'PUT', `/api/midia/dani-${jaTem}/a.jpg`, foto);
  assert.equal((await chamar(DANI, 'GET', `/midia/dani-${jaTem}/a.jpg`)).headers.get('content-length') ?? '1200000', '1200000', 'um arquivo guardado não pode ser trocado');
  assert.equal((await espera(200, DANI, 'GET', '/api/eu/conta')).bytes, 2.4e6);
  await espera(201, BIA, 'PUT', '/api/midia/da-bia/a.jpg', pesada);
  assert.match((await espera(507, BIA, 'PUT', '/api/midia/da-bia/b.jpg', Buffer.concat([pesada, Buffer.alloc(5e5)]))).erro, /espaço do ImersaLab/);
  ok('o espaço tem limite por pessoa e no total, mesmo com envios simultâneos');

  const pedidoIA = { modelo: 'gemini-3.5-flash-lite', contexto: { local: 'Sala', tour: 'T', extra: 'ignorar' }, imagens: [{ direcao: 'à frente', base64: Buffer.concat([foto]).toString('base64') }] };
  for (const mudanca of [{ modelo: 'gemini-pro-caro' }, { imagens: [] }, { imagens: [{ base64: 'PHN2Zz4=' }] }, { contexto: {} }]) await espera(400, DANI, 'POST', '/api/ia', { ...pedidoIA, ...mudanca });
  assert.equal(gemini.pedidos.length, 0);
  const boa = respostaGemini;
  respostaGemini = [503, { error: { message: 'cheio' } }];
  assert.equal((await espera(200, DANI, 'POST', '/api/ia', pedidoIA)).status, 503);
  respostaGemini = boa;
  assert.equal((await espera(200, DANI, 'POST', '/api/ia', pedidoIA)).status, 200);
  const enviado = JSON.stringify(gemini.pedidos.at(-1).corpo);
  assert.ok(enviado.includes('Local: Sala') && !enviado.includes('ignorar') && !enviado.includes(DANI));
  await espera(200, DANI, 'POST', '/api/ia', pedidoIA);
  await espera(429, DANI, 'POST', '/api/ia', pedidoIA);
  await espera(200, BIA, 'POST', '/api/ia', pedidoIA);
  ok('a IA passa pelo servidor, com limite por dia; uma falha do Google não gasta o limite');

  // ---------------------------------------------------------------- os próprios dados
  await espera(200, DANI, 'PUT', '/api/tours/dani-1', { tour: { ...tour('dani-1'), scenes: [{ ...tour('dani-1').scenes[0], media: { type: 'photo360', src: 'https://exemplo.org/a.jpg' } }] }, revisao: 0 });
  const meus = await espera(200, DANI, 'GET', '/api/eu/dados');
  assert.deepEqual([meus.cadastro.email, meus.cadastro.termo, meus.tours.length, meus.usoDaIA[0].cenas], [DANI, TERMO, 3, 2]);
  assert.equal(meus.tours[0].rascunho.tour.id, 'dani-1');
  assert.ok(!/da-bia|bia@|segredo/.test(JSON.stringify(meus)));
  await espera(400, DANI, 'DELETE', '/api/eu', { confirmar: BIA });
  await espera(200, DANI, 'DELETE', '/api/eu', { confirmar: ' Dani@exemplo.org' });
  await espera(403, DANI, 'GET', '/api/eu');
  await espera(404, ADMIN, 'GET', '/api/tours/dani-1');
  await espera(404, ADMIN, 'GET', `/midia/dani-${jaTem}/a.jpg`);
  assert.ok(!cloudflare.pedidos.at(-1).corpo.include.some((x) => x.email.email === DANI));
  await espera(403, ADMIN, 'DELETE', '/api/eu', { confirmar: ADMIN });
  ok('cada pessoa baixa os próprios dados e exclui a conta com os tours, na hora');

  const lido = painel.saida().length;
  const cron = await fetch(`${base}/cdn-cgi/handler/scheduled`);
  assert.deepEqual([cron.status, await cron.text()], [200, 'ok'], 'limpeza diária');
  await espera(200, ADMIN, 'GET', '/api/registro');
  assert.ok(!/Error/.test(painel.saida().slice(lido)));
  ok('a limpeza diária roda');

  // ---------------------------------------------------------------- pelo navegador
  browser = await abrirNavegador();
  const erros = [];
  const fotoReal = {};
  const abrirComo = async (email) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'cf-access-jwt-assertion': access.jwt(email) } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => erros.push(e.message));
    page.on('console', (m) => /Content Security Policy/.test(m.text()) && erros.push(m.text()));
    page.on('dialog', (d) => d.accept());
    await semTutorial(ctx);
    fotoReal.jpg ??= (await gerarFotos(page, ['#1e3a8a']))[0];
    await isolarRede(ctx, fotoReal.jpg);
    return page;
  };
  const tela = (page, nome) => process.env.TELAS && page.screenshot({ path: `${process.env.TELAS}/${nome}.png`, fullPage: true });
  const bia = await abrirComo(BIA);
  await bia.goto(`${base}/`);
  await bia.waitForSelector('.cartao-tour:has-text("da-bia")');
  assert.equal(await bia.locator('.cartao-tour').count(), 1, 'os tours do repositório não aparecem para quem não os edita');
  assert.equal(await bia.locator('a:has-text("Administração")').count(), 0);
  await bia.click('text=+ Novo tour');
  await bia.fill('#n-titulo', 'Museu da Bia');
  await bia.fill('#n-inst', 'Museu');
  await bia.click('.novo-tour button[type=submit]');
  await bia.setInputFiles('#n-fotos', [{ name: 'entrada.jpg', mimeType: 'image/jpeg', buffer: fotoReal.jpg }]);
  await bia.click('.novo-tour button[type=submit]');
  await bia.click('.novo-tour button[type=submit]');
  await bia.waitForSelector('.ed-cenas__titulo:has-text("Entrada")');
  await bia.waitForTimeout(600);
  await bia.click('.ed-topo button:text-is("Gravar")');
  await bia.waitForSelector('text=Gravado no servidor.');
  await bia.click('.ed-topo button:text-is("Publicar")');
  await bia.waitForSelector('text=Enviado para aprovação');
  ok('uma pessoa cria um tour com foto e pede para publicar, sem token nenhum');

  const admin = await abrirComo(ADMIN);
  await admin.goto(`${base}/painel/`);
  await admin.waitForSelector('.p-item--destaque:has-text("Museu da Bia")');
  assert.deepEqual(await violacoes(admin), []);
  const previa = await admin.context().newPage();
  previa.on('pageerror', (e) => erros.push(e.message));
  previa.on('console', (m) => /Content Security Policy/.test(m.text()) && erros.push(m.text()));
  await previa.goto(`${base}/tours/museu-da-bia/`);
  await previa.waitForSelector('h1:has-text("Museu da Bia")');
  await previa.click('text=Iniciar o tour');
  await previa.waitForFunction(() => document.querySelector('#cena-titulo')?.textContent === 'Entrada');
  await admin.click('[aria-label="Aprovar Museu da Bia"]');
  await admin.waitForSelector('text="Museu da Bia" está no ar.');
  await admin.click('nav button:has-text("Pessoas")');
  await admin.fill('#p-nome', 'Caio');
  await admin.fill('#p-email', 'caio@exemplo.org');
  await admin.click('button:has-text("Cadastrar")');
  await admin.waitForSelector('.p-convite pre:has-text("caio@exemplo.org")');
  assert.deepEqual(await violacoes(admin), []);
  await admin.click('nav button:has-text("Registro")');
  await admin.waitForSelector('td:has-text("Aprovou")');
  assert.deepEqual(await violacoes(admin), []);
  if (process.env.TELAS) {
    await admin.screenshot({ path: `${process.env.TELAS}/registro.png` });
    await admin.click('nav button:has-text("Pessoas")');
    await admin.screenshot({ path: `${process.env.TELAS}/pessoas.png` });
    await admin.click('nav button:has-text("Tours")');
    await admin.screenshot({ path: `${process.env.TELAS}/tours.png` });
  }
  ok('o administrador vê o tour enviado, aprova, cadastra pessoas e consulta o registro');

  await esperarSite('/tours/museu-da-bia/', 200);
  const visita = await abrirComo('visitante@exemplo.org');
  await visita.context().setExtraHTTPHeaders({});
  await visita.goto(`${PUBLICO}/tours/museu-da-bia/`);
  await visita.click('text=Iniciar o tour');
  await visita.waitForFunction(() => document.querySelector('#cena-titulo')?.textContent === 'Entrada');
  await visita.waitForSelector('.psv-canvas');
  // Num computador dividido, o rascunho de uma pessoa não aparece para a outra.
  await bia.context().setExtraHTTPHeaders({ 'cf-access-jwt-assertion': access.jwt('caio@exemplo.org') });
  await bia.goto(`${base}/editor/`);
  await bia.waitForURL(`${base}/conta/?volta=*`);
  await bia.waitForSelector('text=Antes de começar');
  await bia.waitForSelector('#c-excluir');
  assert.deepEqual(await violacoes(bia), []);
  await tela(bia, 'termo');
  await bia.check('.p-check input');
  await bia.click('button:has-text("Continuar")');
  await bia.waitForURL(`${base}/editor/`);
  await bia.waitForSelector('text=Você ainda não tem tours');
  assert.equal(await bia.locator('.cartao-tour').count(), 0);
  await bia.click('a:has-text("Minha conta")');
  await bia.waitForSelector('text=caio@exemplo.org');
  assert.deepEqual(await violacoes(bia), []);
  await tela(bia, 'conta');
  await bia.fill('#c-confirmar', 'caio@exemplo.org');
  await bia.click('button:has-text("Excluir minha conta")');
  await bia.waitForSelector('h1:has-text("Conta excluída")');
  for (const p of ['termos', 'privacidade']) {
    await visita.goto(`${PUBLICO}/${p}/`);
    assert.equal(await visita.locator('time').getAttribute('datetime'), TERMO, `a versão em ${p}/ e em src/shared/termo.js precisa ser a mesma`);
    assert.deepEqual(await violacoes(visita), []);
    await tela(visita, p);
  }
  assert.deepEqual(erros, []);
  ok('no primeiro acesso a pessoa aceita o termo, e sai apagando a própria conta');
  ok('o visitante abre o tour aprovado no site público, sem erros nem bloqueios da CSP');
} catch (err) {
  console.error(err);
  if (painel) console.error(painel.saida().slice(-2000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await publico?.parar();
  await painel?.parar();
  painel?.limpar();
  for (const s of [access, github, cloudflare, gemini]) s?.fechar();
}
