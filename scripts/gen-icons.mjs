// Gera src/shared/icons-data.js com os ícones usados.
// Lucide (licença ISC) e o ícone do GitHub do Simple Icons (CC0).
// Uso: node scripts/gen-icons.mjs  (rode de novo ao acrescentar um nome na lista)
import { writeFileSync } from 'node:fs';

const lucide = `
eye headphones glasses moon map-pinned route accessibility sparkles mail send graduation-cap camera plane-takeoff flag rocket
clipboard-check users badge-check landmark arrow-left menu x info chevron-right external-link volume-2 keyboard search
list arrow-up chevron-down hand play pause compass folder-tree scan-eye map briefcase-business book-open flask-conical utensils building-2 trees tree-pine dumbbell waves volleyball
trophy cpu monitor bot bird fish beef egg wheat tractor sprout flower bed-double shield house tent binoculars drone presentation
coffee atom test-tube microscope factory code smartphone brain-circuit network database droplets door-open hand-heart
heart-handshake apple cherry milk sun warehouse mountain footprints goal leaf hexagon library calculator wrench server
fence paw-print shovel truck school armchair sofa lamp-desk dna leafy-green arrow-up-right file-code-2 scale globe sun-moon clock download
`.trim().split(/\s+/);

const camel = (n) => 'i_' + n.replace(/-/g, '_');
const lines = ['// Arquivo gerado por scripts/gen-icons.mjs. Não edite à mão.'];
for (const n of lucide) lines.push(`import ${camel(n)} from 'lucide-static/icons/${n}.svg?raw';`);
lines.push(`import i_github from 'simple-icons/icons/github.svg?raw';`, '', 'export default {');
for (const n of lucide) lines.push(`  '${n}': ${camel(n)},`);
lines.push('  github: i_github,', '};', '');
writeFileSync(new URL('../src/shared/icons-data.js', import.meta.url), lines.join('\n'));
console.log(`${lucide.length + 1} ícones`);
