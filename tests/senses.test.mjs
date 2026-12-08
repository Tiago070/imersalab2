import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forSpeech, splitSentences, voiceScore } from '../src/player/senses.js';

test('forSpeech lê unidades e números por extenso', () => {
  assert.equal(forSpeech('Sala de 121,05 m²'), 'Sala de 121 vírgula 05 metros quadrados');
  assert.equal(forSpeech('Trilha de 1.300 m'), 'Trilha de 1300 metros');
  assert.equal(forSpeech('Fica a 170 km, na GO-154 Km 03'), 'Fica a 170 quilômetros, na GO 154 quilômetro 03');
  assert.equal(forSpeech('Área de 193 ha'), 'Área de 193 hectares');
});

test('splitSentences não quebra números com ponto e corta frases longas nas vírgulas', () => {
  assert.deepEqual(splitSentences('Trilha de 1.300 m. Fim.'), ['Trilha de 1300 metros.', 'Fim.']);
  const longa = Array.from({ length: 30 }, (_, i) => `item ${i}`).join(', ') + '.';
  const partes = splitSentences(longa);
  assert.ok(partes.length > 1);
  assert.ok(partes.every((p) => p.length <= 220));
  assert.equal(partes.join(' '), forSpeech(longa));
});

test('voiceScore prefere vozes neurais em pt-BR', () => {
  const natural = { name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR', localService: false };
  const google = { name: 'Google português do Brasil', lang: 'pt-BR', localService: false };
  const antiga = { name: 'Microsoft Maria Desktop', lang: 'pt-BR', localService: true };
  const portugal = { name: 'Joana', lang: 'pt-PT', localService: true };
  assert.ok(voiceScore(natural) > voiceScore(google));
  assert.ok(voiceScore(google) > voiceScore(antiga));
  assert.ok(voiceScore({ name: 'Luciana', lang: 'pt-BR' }) > voiceScore(portugal));
});
