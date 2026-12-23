import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import {
  slugify, idLivre, novoTour, novaCena, novoPonto, ajustarTipo, limpar, renomearCena, removerCena,
  prepararExportacao, explicarErro, normalizarYaw, prepararParaEdicao, locaisNaoSuportados, retirarVozDesatualizada, tipoDoArquivo,
} from '../src/editor/modelo.js';
import { contarArquivosNovos } from '../src/editor/fotos.js';
import { checkIntegrity } from '../src/shared/integrity.js';

const schema = JSON.parse(readFileSync(new URL('../schema/tour.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(schema);
const ceres = JSON.parse(readFileSync(new URL('../public/tours/campus-ceres/tour.json', import.meta.url), 'utf8'));

function tourDeDuasCenas() {
  const t = novoTour();
  const a = novaCena(t, { titulo: 'Biblioteca Central', src: 'local:abc.jpg' });
  t.scenes.push(a);
  const b = novaCena(t, { titulo: 'Laboratório de Química', src: 'https://exemplo/b.jpg' });
  t.scenes.push(b);
  t.tour.startScene = a.id;
  a.hotspots.push(novoPonto(a, { tipo: 'navigation', yaw: 30, pitch: -10, destino: b.id }));
  return prepararParaEdicao(t);
}

test('slugify tira acentos e espaços', () => {
  assert.equal(slugify('Laboratório de Química 2'), 'laboratorio-de-quimica-2');
  assert.equal(slugify('  '), 'item');
  assert.equal(idLivre('Cena', ['cena', 'cena-2']), 'cena-3');
});

test('tour criado no editor e limpo passa no schema e na integridade', () => {
  const t = limpar(tourDeDuasCenas());
  assert.ok(validate(t), JSON.stringify(validate.errors));
  assert.deepEqual(checkIntegrity(t), []);
  assert.equal(t.scenes[0].id, 'biblioteca-central');
});

test('limpar remove textos e objetos vazios, mas mantém listas', () => {
  const t = limpar({ a: '', b: { c: '  ' }, d: [], e: 0, f: false, g: { h: 'x', i: {} } });
  assert.deepEqual(t, { d: [], e: 0, f: false, g: { h: 'x' } });
});

test('ponto de informação ganha cartão e perde destino ao trocar o tipo', () => {
  const p = novoPonto({ hotspots: [] }, { tipo: 'navigation', destino: 'x' });
  p.type = 'info';
  ajustarTipo(p);
  assert.equal(p.target, undefined);
  assert.ok(p.card.title);
});

test('renomear cena atualiza destinos e cena inicial', () => {
  const t = tourDeDuasCenas();
  renomearCena(t, 'laboratorio-de-quimica', 'lab-quimica');
  assert.equal(t.scenes[0].hotspots[0].target, 'lab-quimica');
  renomearCena(t, 'biblioteca-central', 'biblioteca');
  assert.equal(t.tour.startScene, 'biblioteca');
});

test('remover cena tira os pontos que levavam a ela', () => {
  const t = tourDeDuasCenas();
  removerCena(t, 'laboratorio-de-quimica');
  assert.equal(t.scenes.length, 1);
  assert.equal(t.scenes[0].hotspots.length, 0);
});

test('exportação leva as fotos novas para os caminhos do migrar-r2', () => {
  const t = tourDeDuasCenas();
  t.scenes[0].hotspots.push({ ...novoPonto(t.scenes[0], { tipo: 'info' }), card: { title: 'Foto', image: 'local:xyz.png' } });
  const { tour, arquivos } = prepararExportacao(t);
  assert.deepEqual(arquivos.map((a) => a.caminho), [
    'midia/meu-tour/cenas/biblioteca-central/360.jpg',
    'midia/meu-tour/cenas/biblioteca-central/info.png',
  ]);
  assert.equal(tour.scenes[0].media.src, 'local:cenas/biblioteca-central/360.jpg');
  assert.equal(tour.scenes[1].media.src, 'https://exemplo/b.jpg');
  assert.deepEqual(locaisNaoSuportados(tour), []);
  // O original do editor não é alterado
  assert.equal(t.scenes[0].media.src, 'local:abc.jpg');
});

test('sons vão no pacote, cada um com nome próprio e o tipo certo', () => {
  const t = tourDeDuasCenas();
  const [s] = t.scenes;
  s.media.src = 'https://exemplo/a.jpg';
  s.a11y.audioDescription = { text: 'Uma sala.', reviewed: true, source: 'human', audio: 'local:1.MP3' };
  s.ambientSound = { src: 'local:2.ogg', recordedOnSite: true };
  s.hotspots.push({ ...novoPonto(s, { tipo: 'info' }), id: 'sino', type: 'sound', card: { title: 'Sino', image: 'local:3.jpeg', audio: 'local:4.wav' } });
  assert.equal(contarArquivosNovos(t), 4);
  const { tour, arquivos } = prepararExportacao(t);
  const pasta = 'midia/meu-tour/cenas/biblioteca-central';
  assert.deepEqual(arquivos.map((a) => a.caminho), [`${pasta}/audiodescricao.mp3`, `${pasta}/som.ogg`, `${pasta}/sino.jpg`, `${pasta}/sino.wav`]);
  assert.deepEqual(locaisNaoSuportados(tour), []);
  assert.deepEqual(['a.mp3', 'a.m4a', 'a.png', 'a.xyz'].map(tipoDoArquivo), ['audio/mpeg', 'audio/mp4', 'image/png', 'image/jpeg']);
});

test('arquivo local que o envio não conhece é sinalizado', () => {
  const t = limpar(tourDeDuasCenas());
  t.scenes[0].hotspots.push({ ...novoPonto(t.scenes[0], { tipo: 'info' }), card: { title: 'Filme', video: 'local:f.mp4' } });
  const i = t.scenes[0].hotspots.length - 1;
  assert.deepEqual(locaisNaoSuportados(t), [`/scenes/0/hotspots/${i}/card/video`]);
});

test('mudar o texto retira a voz gerada, mas não a gravação enviada por uma pessoa', () => {
  const cena = (audio) => ({ a11y: { audioDescription: { text: 'x', audio } } });
  const gerada = cena('audiodescricao/biblioteca.mp3');
  assert.equal(retirarVozDesatualizada(gerada), true);
  assert.equal(gerada.a11y.audioDescription.audio, undefined);
  const enviada = cena('https://exemplo/voz.mp3');
  assert.equal(retirarVozDesatualizada(enviada), false);
  assert.equal(enviada.a11y.audioDescription.audio, 'https://exemplo/voz.mp3');
  assert.equal(retirarVozDesatualizada({ a11y: {} }), false);
});

test('erros do schema viram frases em português ligadas à cena e ao ponto', () => {
  const t = limpar(tourDeDuasCenas());
  delete t.scenes[0].hotspots[0].target;
  t.scenes[1].id = 'Lab Química';
  assert.equal(validate(t), false);
  const msgs = validate.errors.map((e) => explicarErro(e, t)).filter(Boolean);
  const destino = msgs.find((m) => m.texto.includes('falta preencher destino'));
  assert.equal(destino.cena, 'biblioteca-central');
  assert.equal(destino.ponto, 'ir-para');
  assert.ok(msgs.some((m) => m.texto.includes('só pode ter letras minúsculas')));
});

test('yaw normalizado para -180..180', () => {
  assert.equal(normalizarYaw(190), -170);
  assert.equal(normalizarYaw(-190), 170);
  assert.equal(normalizarYaw(45.678), 45.7);
});

test('o tour do Campus Ceres sobrevive a abrir e exportar sem mudanças', () => {
  const ida = prepararParaEdicao(structuredClone(ceres));
  const { tour, arquivos } = prepararExportacao(ida);
  assert.equal(arquivos.length, 0);
  assert.deepEqual(tour, limpar(structuredClone(ceres)));
  assert.ok(validate(tour));
});

test('resumo das mudanças fala em cenas e pontos', async () => {
  const { compararTours, resumoEmTexto, pontoDeVolta, temPontoPara } = await import('../src/editor/modelo.js');
  const antes = tourDeDuasCenas();
  const depois = structuredClone(antes);
  depois.scenes[0].title = 'Biblioteca';
  depois.scenes[0].hotspots[0].position.yaw = 50;
  depois.scenes.push(novaCena(depois, { titulo: 'Quadra', src: 'x.jpg' }));
  const c = compararTours(antes, depois);
  assert.deepEqual(c.novas, ['Quadra']);
  assert.equal(c.alteradas[0].titulo, 'Biblioteca');
  assert.deepEqual(c.alteradas[0].itens, ['título', 'ponto "Ir para…" reposicionado']);
  assert.match(resumoEmTexto(c), /Cena nova: Quadra/);
  assert.equal(compararTours(antes, structuredClone(antes)).total, 0);

  const [a, b] = antes.scenes;
  assert.ok(!temPontoPara(b, a.id));
  const volta = pontoDeVolta(a, a.hotspots[0], b);
  assert.equal(volta.target, a.id);
  assert.equal(volta.label, a.title);
  assert.equal(volta.position.yaw, -150);
});

import { mesclar3 } from '../src/editor/mesclar.js';

test('mesclar3: mudança só da main não é desfeita pelo rascunho', () => {
  const base = { tour: { contentLicense: 'CC-BY-4.0', title: 'A' }, scenes: [{ id: 's1', title: 'Um', hotspots: [] }] };
  const deles = { tour: { contentLicense: 'CC-BY-NC-4.0', title: 'A' }, scenes: [{ id: 's1', title: 'Um', hotspots: [] }, { id: 's3', title: 'Três' }] };
  const meu = { tour: { contentLicense: 'CC-BY-4.0', title: 'A' }, scenes: [{ id: 's1', title: 'Um editado', hotspots: [{ id: 'h', label: 'x' }] }, { id: 's2', title: 'Dois' }] };
  const { valor, conflitos } = mesclar3(base, meu, deles);
  assert.equal(valor.tour.contentLicense, 'CC-BY-NC-4.0');
  assert.equal(valor.scenes[0].title, 'Um editado');
  assert.equal(valor.scenes[0].hotspots.length, 1);
  assert.deepEqual(valor.scenes.map((s) => s.id), ['s1', 's2', 's3']);
  assert.deepEqual(conflitos, []);
});

test('mesclar3: os dois mudaram o mesmo campo, vale o rascunho e avisa', () => {
  const { valor, conflitos } = mesclar3({ t: 'a' }, { t: 'b' }, { t: 'c' });
  assert.equal(valor.t, 'b');
  assert.deepEqual(conflitos, ['t']);
});

test('mesclar3: item apagado no rascunho e intocado na main continua apagado', () => {
  const base = { s: [{ id: 'a' }, { id: 'b' }] };
  const { valor } = mesclar3(base, { s: [{ id: 'a' }] }, base);
  assert.deepEqual(valor.s, [{ id: 'a' }]);
});
