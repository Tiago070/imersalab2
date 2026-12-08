#!/usr/bin/env node
// Gera o texto que vai para a voz gravada de cada cena: título + audiodescrição,
// já ajustado para leitura (números, unidades), com um hash para saber quando regravar.
// Uso: node scripts/voz/textos-audiodescricao.mjs > /tmp/textos.json
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { forSpeech } from '../../src/player/senses.js';

const tour = JSON.parse(await readFile(new URL('../../public/tours/campus-ceres/tour.json', import.meta.url), 'utf8'));
const out = {};
for (const s of tour.scenes) {
  const ad = s.a11y?.audioDescription?.text || s.summary || '';
  const texto = forSpeech(`${s.title}. ${ad}`);
  out[s.id] = { texto, hash: createHash('sha1').update(texto).digest('hex').slice(0, 12) };
}
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
