import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contraste, textoSobre, variaveisDaMarca } from '../src/shared/cores.js';
import { cabecaDaPagina, corpoDaPagina, estiloDaPagina, url } from '../src/shared/pagina-tour.js';
import { manifestoDoTour, preencherModelo } from '../src/shared/modelo-pagina.js';
import { novoTour, novaCena, novoRoteiro, removerParada, removerCena, moverItem, cenasIsoladas, proximosPassos, explicarErro, prepararExportacao, locaisNaoSuportados, compararTours } from '../src/editor/modelo.js';
import { checkIntegrity } from '../src/shared/integrity.js';
import { ehBranchDoTour } from '../src/shared/github.js';
import { pacotesDoSite, textoDasLicencas } from '../scripts/vite-licencas.mjs';

const modelo = readFileSync(new URL('../tours/modelo/index.html', import.meta.url), 'utf8');

function museu() {
  const t = novoTour({ id: 'museu', titulo: 'Museu', instituicao: 'Fundação Exemplo' });
  for (const n of ['Entrada', 'Sala', 'Jardim']) t.scenes.push(novaCena(t, { titulo: n, src: `https://exemplo.org/${n}.jpg` }));
  t.tour.startScene = 'entrada';
  return t;
}

test('qualquer cor de marca mantém o contraste AA na página', () => {
  for (let i = 0; i < 4096; i += 7) {
    const cor = `#${[i >> 8, (i >> 4) & 15, i & 15].map((n) => n.toString(16).repeat(2)).join('')}`;
    const v = variaveisDaMarca({ color: cor, accent: cor });
    assert.ok(contraste(v['--azul'], '#ffffff') >= 4.5, `texto branco sobre a cor principal ${cor}`);
    assert.ok(contraste(v['--azul'], v['--azul-claro']) >= 4.5, `cor principal sobre o fundo claro ${cor}`);
    // Modo escuro: cor de texto sobre o tom da marca, e os textos comuns de base.css sobre o mesmo tom
    for (const c of ['azul', 'laranja']) assert.ok(contraste(v[`--escuro-${c}-texto`], v[`--escuro-${c}-claro`]) >= 4.5, `${c} no modo escuro, marca ${cor}`);
    assert.ok(contraste('#aeb9ca', v['--escuro-laranja-claro']) >= 4.5, `texto cinza no modo escuro, marca ${cor}`);
    assert.ok(contraste(v['--laranja'], v['--sobre-laranja']) >= 4.5, `botão ${cor}`);
    assert.ok(contraste(v['--laranja-realce'], v['--sobre-laranja']) >= 4.5, `botão com o mouse em cima ${cor}`);
    assert.ok(contraste(v['--laranja-texto'], v['--laranja-claro']) >= 4.5, `texto de destaque ${cor}`);
  }
  assert.equal(textoSobre('#f97316'), '#111827');
});

test('sem marca, a página usa as cores do ImersaLab; cor inválida é ignorada', () => {
  assert.equal(variaveisDaMarca()['--azul'], '#1e3a8a');
  assert.equal(variaveisDaMarca({ color: 'red;}', accent: '' })['--laranja'], '#f97316');
});

test('texto e endereço do tour não viram código na página', () => {
  const t = museu();
  t.tour.title = '<script>alert(1)</script>';
  t.tour.logo = 'javascript:alert(1)';
  t.tour.contact = 'javascript:alert(1)';
  t.tour.page = { website: 'javascript:alert(1)', about: '"><img src=x onerror=alert(1)>', cover: 'https://exemplo.org/a.jpg");background:url("x' };
  t.scenes[0].title = '"><script>x</script>';
  t.routes = [{ ...novoRoteiro(t, { titulo: '<b>r</b>' }), scenes: ['entrada'] }];
  const html = cabecaDaPagina(t) + corpoDaPagina(t, { base: '/' });
  assert.ok(!/<script|<img src=x|<b>r/.test(html));
  assert.ok(!/(href|src)="javascript:/.test(html));
  assert.ok(!estiloDaPagina(t).includes(');'));
  assert.equal(url('data:text/html,x'), '');
});

test('o modelo é preenchido inteiro, inclusive com "$&" no texto', () => {
  const t = museu();
  t.tour.title = 'Preço $& $1';
  const html = preencherModelo(modelo, t, '/imersalab2/');
  assert.ok(html.includes('<h1>Preço $&amp; $1</h1>'));
  assert.ok(html.includes('data-tour="museu"'));
  assert.ok(!html.includes('noindex') && !html.includes('tour:'));
  assert.throws(() => preencherModelo('<html></html>', t, '/'), /marcador/);
});

test('cada tour se instala com o próprio nome, cor e endereço', () => {
  const t = museu();
  t.tour.brand = { color: '#0f766e' };
  const m = manifestoDoTour({ name: 'x', theme_color: '#000000', display: 'standalone' }, t, '/imersalab2/');
  assert.deepEqual([m.name, m.theme_color, m.start_url, m.scope, m.display], [t.tour.title, '#0f766e', '/imersalab2/tours/museu/', '/imersalab2/', 'standalone']);
  assert.ok(preencherModelo(modelo, t, '/imersalab2/').includes('href="/imersalab2/tours/museu/manifest.webmanifest"'));
});

test('página mostra cenas em tour pequeno, áreas em tour grande, e nunca as internas', () => {
  const t = museu();
  t.scenes[2].hidden = true;
  let html = corpoDaPagina(t, { base: '/' });
  assert.ok(html.includes('<b>Sala</b>') && !html.includes('<b>Jardim</b>'));
  for (let i = 0; i < 12; i++) t.scenes.push(novaCena(t, { titulo: `Sala ${i}` }));
  html = corpoDaPagina(t, { base: '/' });
  assert.ok(html.includes('<b>Ambientes</b>') && html.includes('14 ambientes'));
});

test('roteiro: ordem, retirada de parada e exclusão de cena mantêm o tour íntegro', () => {
  const t = museu();
  const r = novoRoteiro(t);
  r.scenes = ['entrada', 'sala', 'jardim'];
  r.questions = [{ scene: 'sala', question: 'Quantas janelas?' }, { scene: 'jardim', question: 'Que árvore é esta?' }];
  t.routes = [r];
  assert.ok(moverItem(r.scenes, 2, -1));
  assert.deepEqual(r.scenes, ['entrada', 'jardim', 'sala']);
  assert.ok(!moverItem(r.scenes, 0, -1) && !moverItem(r.scenes, 2, 1));
  removerParada(r, 'sala');
  assert.deepEqual(r.questions.map((q) => q.scene), ['jardim']);
  removerCena(t, 'jardim');
  assert.deepEqual([r.scenes, r.questions], [['entrada'], []]);
  assert.deepEqual(checkIntegrity(t), []);
  t.routes.push({ ...novoRoteiro(t), id: r.id, scenes: ['entrada'] });
  assert.match(checkIntegrity(t)[0], /roteiro repetido/);
});

test('próximos passos: cena sem caminho, e tudo feito no fim', () => {
  const t = museu();
  const ir = (de, para) => t.scenes.find((s) => s.id === de).hotspots.push({ id: `ir-${para}`, type: 'navigation', target: para });
  ir('entrada', 'sala');
  ir('sala', 'entrada'); // ciclo não pode travar a busca
  assert.deepEqual(cenasIsoladas(t).map((s) => s.id), ['jardim']);
  ir('sala', 'jardim');
  const feitos = (base) => proximosPassos(t, base).filter((p) => p.feito).map((p) => p.id);
  assert.deepEqual(feitos(null), ['fotos', 'ligar']);
  for (const s of t.scenes) s.a11y.audioDescription = { text: 'x', reviewed: true, source: 'human' };
  t.tour.page = { intro: 'Oi' };
  t.routes = [{ ...novoRoteiro(t), scenes: ['entrada'] }];
  assert.equal(feitos({ publicado: 'abc' }).length, 7);
  assert.deepEqual(proximosPassos(novoTour()).filter((p) => p.feito), []);
});

test('logo e capa da página vão no pacote e no resumo de mudanças', () => {
  const t = museu();
  const antes = structuredClone(t);
  t.tour.logo = 'local:a.png';
  t.tour.page = { cover: 'local:b.jpg' };
  const { tour, arquivos } = prepararExportacao(t);
  assert.deepEqual(arquivos.map((a) => a.caminho), ['midia/museu/pagina/logo.png', 'midia/museu/pagina/capa.jpg']);
  assert.deepEqual(locaisNaoSuportados(tour), []);
  assert.deepEqual(compararTours(antes, t).tour, ['logo', 'página do tour']);
});

test('erro num roteiro leva para a aba Roteiros', () => {
  const t = museu();
  t.routes = [novoRoteiro(t, { titulo: 'Visita' })];
  const e = explicarErro({ instancePath: '/routes/0/scenes', keyword: 'minItems', params: {} }, t);
  assert.equal(e.aba, 'roteiros');
  assert.equal(e.texto, 'Roteiro "Visita": paradas: escolha pelo menos uma.');
});

test('id reservado é recusado; branch de um tour não se confunde com a de outro', () => {
  const t = museu();
  t.tour.id = 'modelo';
  assert.match(checkIntegrity(t)[0], /reservado/);
  assert.ok(ehBranchDoTour('editor/museu-20261223-1015', 'museu'));
  assert.ok(!ehBranchDoTour('editor/museu-novo-20261223-1015', 'museu'));
});

test('licencas.txt traz o aviso das bibliotecas que vão no site e não as de desenvolvimento', () => {
  const pacotes = pacotesDoSite();
  for (const nome of ['three', 'aframe', 'svelte', 'lucide-static', '@photo-sphere-viewer/core', '@fontsource-variable/inter']) {
    assert.ok(pacotes.includes(`node_modules/${nome}`), nome);
  }
  assert.ok(!pacotes.includes('node_modules/playwright-core'));
  const texto = textoDasLicencas();
  assert.match(texto, /three\.js authors/i);
  assert.match(texto, /SIL OPEN FONT LICENSE/i);
});
