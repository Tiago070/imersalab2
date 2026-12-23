import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { checkIntegrity, accessibilityScore } from '../src/shared/integrity.js';
import { linkExterno } from '../src/shared/link.js';

const schema = JSON.parse(readFileSync(new URL('../schema/tour.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(schema);
const ceres = JSON.parse(readFileSync(new URL('../public/tours/campus-ceres/tour.json', import.meta.url), 'utf8'));

const minimo = () => ({
  format: 'imersalab-tour',
  version: '1.0',
  tour: { id: 'teste', title: 'Teste', institution: 'Instituição de teste', lang: 'pt-BR', startScene: 'a' },
  categories: [{ id: 'geral', name: 'Geral' }],
  scenes: [
    {
      id: 'a',
      title: 'Cena A',
      category: 'geral',
      media: { type: 'photo360', src: 'a.jpg' },
      hotspots: [{ id: 'ir-b', type: 'navigation', position: { yaw: 10, pitch: 0 }, label: 'Cena B', target: 'b' }],
    },
    { id: 'b', title: 'Cena B', category: 'geral', media: { type: 'photo360', src: 'b.jpg' }, hotspots: [] },
  ],
});

test('o tour do Campus Ceres segue o schema e as regras de integridade', () => {
  assert.ok(validate(ceres), JSON.stringify(validate.errors?.slice(0, 3)));
  assert.deepEqual(checkIntegrity(ceres), []);
});

test('toda cena do Campus Ceres é alcançável a partir da cena inicial ou do menu', () => {
  const byId = new Map(ceres.scenes.map((s) => [s.id, s]));
  const seen = new Set([ceres.tour.startScene]);
  const fila = [ceres.tour.startScene];
  while (fila.length) {
    for (const h of byId.get(fila.shift()).hotspots ?? []) {
      if (h.type === 'navigation' && !seen.has(h.target)) {
        seen.add(h.target);
        fila.push(h.target);
      }
    }
  }
  const inalcancaveis = ceres.scenes.filter((s) => !seen.has(s.id) && s.hidden);
  assert.deepEqual(inalcancaveis.map((s) => s.id), [], 'cena oculta do menu e sem ligação');
});

test('um tour mínimo é válido', () => {
  const t = minimo();
  assert.ok(validate(t), JSON.stringify(validate.errors));
  assert.deepEqual(checkIntegrity(t), []);
});

test('hotspot de navegação sem destino é rejeitado pelo schema', () => {
  const t = minimo();
  delete t.scenes[0].hotspots[0].target;
  assert.equal(validate(t), false);
});

test('destino inexistente e cena inicial inexistente são apontados', () => {
  const t = minimo();
  t.scenes[0].hotspots[0].target = 'z';
  t.tour.startScene = 'nada';
  const erros = checkIntegrity(t).join('\n');
  assert.match(erros, /"z"/);
  assert.match(erros, /nada/);
});

test('ids repetidos são apontados', () => {
  const t = minimo();
  t.scenes[1].id = 'a';
  assert.ok(checkIntegrity(t).some((e) => e.includes('repetida')));
});

test('ângulos fora do intervalo são rejeitados', () => {
  const t = minimo();
  t.scenes[0].hotspots[0].position.yaw = 270;
  assert.equal(validate(t), false);
});

test('pontuação de acessibilidade sobe com descrição revisada', () => {
  const t = minimo();
  const antes = accessibilityScore(t).score;
  for (const s of t.scenes) s.a11y = { alt: 'Sala ampla', audioDescription: { text: 'Descrição', reviewed: true, source: 'human' } };
  assert.ok(accessibilityScore(t).score > antes);
});

test('o link de um cartão só aceita site, e-mail ou telefone, no schema e no player', () => {
  const comLink = (href) => {
    const t = minimo();
    t.scenes[0].hotspots.push({ id: 'info', type: 'info', position: { yaw: 0, pitch: 0 }, label: 'Info', card: { title: 'Info', link: { href, label: 'Saiba mais' } } });
    return t;
  };
  for (const href of ['https://exemplo.org/a?b=1', 'http://exemplo.org/', 'mailto:contato@exemplo.org', 'tel:+556200000000']) {
    assert.ok(validate(comLink(href)), `${href}: ${JSON.stringify(validate.errors)}`);
    assert.equal(linkExterno(href), href);
  }
  for (const href of ['', 'exemplo.org', 'javascript:void(0)', ' JavaScript:void(0)', 'java\nscript:void(0)', 'data:text/html,oi', 'blob:https://exemplo.org/x']) {
    assert.equal(validate(comLink(href)), false, `o schema deveria recusar ${JSON.stringify(href)}`);
    assert.equal(linkExterno(href), '', `o player deveria ignorar ${JSON.stringify(href)}`);
  }
  assert.equal(linkExterno(undefined), '');
});
