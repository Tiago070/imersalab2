// Valida todos os public/tours/*/tour.json contra o schema e as regras de integridade.
// Uso: npm run validate   (roda também antes do build)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { checkIntegrity, accessibilityScore } from '../src/shared/integrity.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(readFileSync(join(root, 'schema/tour.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
const validate = ajv.compile(schema);

const toursDir = join(root, 'public/tours');
let failed = false;
for (const dir of readdirSync(toursDir)) {
  const file = join(toursDir, dir, 'tour.json');
  if (!existsSync(file)) continue;
  const tour = JSON.parse(readFileSync(file, 'utf8'));
  const problems = [];
  if (!validate(tour)) {
    for (const e of validate.errors) problems.push(`schema: ${e.instancePath || '/'} ${e.message}`);
  } else {
    problems.push(...checkIntegrity(tour));
  }
  if (tour.tour?.id !== dir) problems.push(`a pasta "${dir}" e o identificador "${tour.tour?.id}" precisam ser iguais`);
  // Fotos novas do editor ainda não enviadas: o site publicado não teria como abri-las.
  const locais = JSON.stringify(tour).match(/"local:[^"]*"/g);
  if (locais) problems.push(`${locais.length} arquivo(s) "local:" do editor ainda não enviados: rode node scripts/migrar-r2.mjs ${dir} --enviar`);
  if (problems.length) {
    failed = true;
    console.error(`✗ ${dir}/tour.json`);
    for (const p of problems) console.error(`  - ${p}`);
  } else {
    const a = accessibilityScore(tour);
    const hotspots = tour.scenes.reduce((n, s) => n + (s.hotspots?.length ?? 0), 0);
    console.log(`✓ ${dir}/tour.json: ${tour.scenes.length} cenas, ${hotspots} pontos, acessibilidade ${a.score}/100 (${a.done} de ${a.total} itens)`);
  }
}
process.exit(failed ? 1 : 0);
