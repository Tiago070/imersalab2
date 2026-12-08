#!/usr/bin/env node
// Aplica os textos de scripts/data/descricoes-ceres.json ao tour.json do Campus Ceres.
// Atualiza summary, a11y.alt e a11y.audioDescription.text de cada cena.
// Idempotente: rodar de novo não muda nada. Preserva o campo "audio" (gravação)
// e não rebaixa um texto já marcado como revisado por uma pessoa.
//
// Uso: node scripts/aplicar-descricoes.mjs [--forcar]
//   --forcar  sobrescreve também textos já revisados (reviewed: true)
import { readFile, writeFile } from 'node:fs/promises';

const raiz = new URL('..', import.meta.url);
const tourPath = new URL('public/tours/campus-ceres/tour.json', raiz);
const dadosPath = new URL('scripts/data/descricoes-ceres.json', raiz);
const forcar = process.argv.includes('--forcar');

const tour = JSON.parse(await readFile(tourPath, 'utf8'));
const { cenas } = JSON.parse(await readFile(dadosPath, 'utf8'));

let alteradas = 0;
const preservadas = [];
const semDados = [];
const ids = new Set(tour.scenes.map((s) => s.id));
const sobrando = Object.keys(cenas).filter((id) => !ids.has(id));

for (const scene of tour.scenes) {
  const d = cenas[scene.id];
  if (!d) {
    semDados.push(scene.id);
    continue;
  }
  const antes = JSON.stringify(scene);
  const a11y = (scene.a11y ??= {});
  const ad = a11y.audioDescription;
  if (ad?.reviewed && !forcar) {
    preservadas.push(scene.id);
    continue;
  }
  scene.summary = d.summary;
  a11y.alt = d.alt;
  a11y.audioDescription = {
    text: d.audiodescricao,
    ...(ad?.audio ? { audio: ad.audio } : {}),
    reviewed: false,
    source: 'ai',
  };
  if (JSON.stringify(scene) !== antes) alteradas++;
}

await writeFile(tourPath, JSON.stringify(tour, null, 2) + '\n');
console.log(`Cenas alteradas: ${alteradas} de ${tour.scenes.length}.`);
if (preservadas.length) console.log(`Já revisadas (mantidas): ${preservadas.join(', ')}`);
if (semDados.length) console.log(`Sem texto no arquivo de dados: ${semDados.join(', ')}`);
if (sobrando.length) console.log(`Ids no arquivo de dados que não existem no tour: ${sobrando.join(', ')}`);
