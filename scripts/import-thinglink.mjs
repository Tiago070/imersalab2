// Converte o mapeamento do tour ImmersIF Ceres no ThingLink (scripts/data/thinglink-export.json)
// para o formato aberto do ImersaLab, mesclando as descrições da v2 (data/ambientes.js).
//
// O export foi gerado em 08/12/2026 a partir da API pública do ThingLink (/api/media/<id>),
// percorrendo todas as conexões a partir da cena aérea. Formato compacto:
//   { i: id, t: título, u: imagem 360, w: largura, y/p: vista inicial (radianos),
//     g: [[x, y, índiceDaCenaDestino, rótulo] | [x, y, "c", título, texto, imagem]] }
// x e y são frações da imagem equirretangular (0 a 1).
//
// Uso: node scripts/import-thinglink.mjs > public/tours/campus-ceres/tour.json
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const tl = JSON.parse(readFileSync(new URL('./data/thinglink-export.json', import.meta.url), 'utf8'));

// Descrições da v2, quando existirem (o arquivo antigo pode já ter sido removido do repositório).
let v2 = {};
const v2Path = new URL('../data/ambientes.js', import.meta.url);
if (existsSync(v2Path)) {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${readFileSync(v2Path, 'utf8')}\n;globalThis.__a = ambientes;`, ctx);
  v2 = Object.fromEntries(ctx.__a.map((a) => [a.id, a]));
} else {
  v2 = JSON.parse(readFileSync(new URL('./data/v2-ambientes.json', import.meta.url), 'utf8'));
}

const categories = [
  { id: 'espacos-comuns', name: 'Espaços Comuns', icon: 'landmark' },
  { id: 'laboratorios', name: 'Laboratórios', icon: 'flask-conical' },
  { id: 'blocos', name: 'Blocos', icon: 'building-2' },
  { id: 'salas-de-aula', name: 'Salas de Aula', icon: 'school' },
  { id: 'assistencia-estudantil', name: 'Assistência Estudantil', icon: 'hand-heart' },
  { id: 'nucleo-esportivo', name: 'Núcleo Esportivo', icon: 'trophy' },
  { id: 'setores-de-producao', name: 'Setores de Produção', icon: 'tractor' },
  { id: 'projetos-institucionais', name: 'Projetos Institucionais', icon: 'sparkles' },
  { id: 'cippi', name: 'CIPPI', icon: 'microscope' },
  { id: 'trilha-ecologica', name: 'Trilha Ecológica', icon: 'trees' },
];

// Ícone de cada cena (aparece no ponto que leva até ela). Letras para os blocos, como no ThingLink.
const SCENE_ICONS = {
  'campus-ceres-aereo': 'drone', 'bloco-a': 'A', 'bloco-b': 'B', 'bloco-c': 'C', 'bloco-c-fundos': 'C', 'bloco-d': 'D',
  'bloco-e': 'E', 'bloco-f': 'F', 'bloco-g': 'G', 'bau-ciencia': 'atom', refeitorio: 'utensils',
  'auditorio-multifuncional': 'presentation', 'auditorio-interior': 'presentation', 'auditorio-cippi': 'presentation',
  guarita: 'shield', 'vila-dos-servidores': 'house', 'centro-vivencias': 'armchair', quiosques: 'tent',
  'quiosques-piscina': 'tent', biblioteca: 'library', 'biblioteca-salao-estudos': 'lamp-desk', 'biblioteca-acervo': 'book-open',
  'campo-futebol-atletismo': 'goal', agroindustria: 'factory', equoterapia: 'heart-handshake', 'fabrica-racao': 'wheat',
  'salao-cippi': 'microscope', avicultura: 'bird', bovinocultura: 'milk', mirante: 'binoculars', 'patio-central': 'trees',
  'pivo-central': 'droplets', 'trilha-curumim': 'footprints', 'alojamentos-masc': 'bed-double', 'alojamentos-fem': 'bed-double',
  'alojamento-masc-corredor': 'door-open', 'alojamento-masc-quarto': 'bed-double', 'alojamento-masc-sala-estudo': 'lamp-desk',
  'patio-bloco-e': 'sofa', 'patio-blocos-f-g': 'sofa', quadra: 'volleyball', ginasio: 'trophy', piscina: 'waves',
  'mecanizacao-agricola': 'tractor', 'area-experimental': 'sprout', 'lab-robotica': 'bot', viveiro: 'leafy-green',
  suinocultura: 'paw-print', ovinocultura: 'paw-print', piscicultura: 'fish', apicultura: 'hexagon', fruticultura: 'apple',
  cae: 'users', 'academia-musculacao': 'dumbbell', 'academia-musculacao-fundos': 'dumbbell',
  'lab-programacao': 'code', 'lab-manutencao-redes': 'network', 'lab-analise-sistemas': 'file-code-2',
  'lab-banco-dados': 'database', 'lab-fisica': 'atom', 'lab-informatica': 'monitor', 'lab-quimica': 'test-tube',
  'lab-dispositivos-moveis': 'smartphone', 'lab-pedagogia': 'graduation-cap', 'lab-inteligencia-artificial': 'brain-circuit',
  'fabrica-software': 'code', 'copa-cippi': 'coffee', gpsaca: 'leaf', cebio: 'dna', profept: 'graduation-cap',
  labti: 'cpu', 'labti-plantacao-vertical': 'sprout', 'labti-automacao-agricola': 'cpu', 'labti-irrigacao': 'droplets',
  limbio: 'microscope', labam: 'flask-conical', 'sala-bloco-d': 'school', 'sala-bloco-e': 'school',
  'sala-professores': 'users', 'exposicao-30-anos': 'landmark',
};

// índice no export -> [id, categoria, título exibido (ou null = título do ThingLink), id na v2 (descrição), oculta do menu]
const MAP = [
  ['campus-ceres-aereo', 'espacos-comuns', 'Vista aérea do Campus Ceres', 'campus-ceres-aereo'],
  ['bloco-c-fundos', 'blocos', 'Bloco C (fundos)', 'bloco-c'],
  ['bau-ciencia', 'projetos-institucionais', null, 'bau-ciencia'],
  ['refeitorio', 'assistencia-estudantil', null, 'refeitorio'],
  ['auditorio-multifuncional', 'espacos-comuns', null, 'auditorio-multifuncional'],
  ['guarita', 'espacos-comuns', null, null],
  ['vila-dos-servidores', 'espacos-comuns', 'Vila dos Servidores', null],
  ['centro-vivencias', 'espacos-comuns', null, 'centro-vivencias'],
  ['quiosques', 'espacos-comuns', 'Quiosques', 'quiosques'],
  ['biblioteca', 'espacos-comuns', null, 'biblioteca'],
  ['bloco-a', 'blocos', null, 'bloco-a'],
  ['campo-futebol-atletismo', 'nucleo-esportivo', 'Campo de Futebol e Atletismo', 'campo-futebol-atletismo'],
  ['quiosques-piscina', 'nucleo-esportivo', 'Quiosques da Piscina', null],
  ['agroindustria', 'setores-de-producao', null, null],
  ['equoterapia', 'projetos-institucionais', null, 'equoterapia'],
  ['fabrica-racao', 'setores-de-producao', null, 'fabrica-racao'],
  ['salao-cippi', 'cippi', null, null],
  ['bloco-f', 'blocos', null, 'bloco-f'],
  ['avicultura', 'setores-de-producao', null, 'avicultura-ovinocultura'],
  ['bovinocultura', 'setores-de-producao', null, 'bovinocultura'],
  ['bloco-d', 'blocos', null, 'bloco-d'],
  ['mirante', 'espacos-comuns', null, 'mirante'],
  ['bloco-b', 'blocos', 'Bloco B', 'bloco-b'],
  ['patio-central', 'espacos-comuns', null, 'patio-central'],
  ['pivo-central', 'setores-de-producao', null, 'pivo-central'],
  ['trilha-curumim', 'trilha-ecologica', null, null],
  ['alojamentos-masc', 'assistencia-estudantil', null, 'alojamentos-masc'],
  ['bloco-e', 'blocos', null, 'bloco-e'],
  ['patio-bloco-e', 'espacos-comuns', 'Pátio do Bloco E', null],
  ['quadra', 'nucleo-esportivo', null, 'quadra'],
  ['ginasio', 'nucleo-esportivo', null, 'ginasio'],
  ['mecanizacao-agricola', 'setores-de-producao', 'Mecanização Agrícola', 'mecanizacao-agricola'],
  ['area-experimental', 'setores-de-producao', 'Área Experimental (vista aérea)', null],
  ['lab-robotica', 'laboratorios', 'Laboratório de Robótica', 'lab-robotica'],
  ['bloco-g', 'blocos', null, 'bloco-g'],
  ['viveiro', 'trilha-ecologica', null, null],
  ['trilha-1', 'trilha-ecologica', 'Trilha Ecológica: ponto 1', 'trilha-ecologica'],
  ['suinocultura', 'setores-de-producao', null, 'suinocultura'],
  ['cae', 'assistencia-estudantil', 'CAE e Bloco Administrativo', 'cae'],
  ['academia-musculacao', 'nucleo-esportivo', 'Academia de Musculação', 'academia-musculacao'],
  ['bloco-c', 'blocos', 'Bloco C (frente)', 'bloco-c'],
  ['lab-programacao', 'laboratorios', 'Laboratório de Programação de Computadores', null],
  ['lab-manutencao-redes', 'laboratorios', 'Laboratório de Manutenção e Redes de Computadores', null],
  ['lab-analise-sistemas', 'laboratorios', 'Laboratório de Análise de Sistemas', null],
  ['lab-banco-dados', 'laboratorios', 'Laboratório de Banco de Dados', null],
  ['lab-fisica', 'laboratorios', 'Laboratório de Física', null],
  ['lab-informatica', 'laboratorios', 'Laboratório de Informática', 'lab-informatica'],
  ['auditorio-interior', 'espacos-comuns', 'Auditório Multifuncional (interior)', null],
  ['alojamentos-fem', 'assistencia-estudantil', null, 'alojamentos-fem'],
  ['biblioteca-salao-estudos', 'espacos-comuns', 'Biblioteca: salão de estudos', null],
  ['biblioteca-acervo', 'espacos-comuns', 'Biblioteca: acervo de livros', null],
  ['apicultura', 'setores-de-producao', 'Apicultura e Centro Agroecológico', null],
  ['fabrica-software', 'laboratorios', null, 'fabrica-software'],
  ['copa-cippi', 'cippi', null, null],
  ['gpsaca', 'laboratorios', null, 'gpsaca'],
  ['cebio', 'laboratorios', null, 'cebio'],
  ['auditorio-cippi', 'cippi', null, null],
  ['profept', 'cippi', null, null],
  ['labti', 'laboratorios', null, 'labti'],
  ['limbio', 'laboratorios', null, 'limbio'],
  ['labam', 'laboratorios', null, 'labam'],
  ['patio-blocos-f-g', 'espacos-comuns', 'Pátio dos Blocos F e G', null],
  ['ovinocultura', 'setores-de-producao', null, 'avicultura-ovinocultura'],
  ['sala-bloco-d', 'salas-de-aula', 'Sala de Aula: Bloco D', 'sala-bloco-d'],
  ['sala-professores', 'blocos', 'Sala dos Professores', null],
  ['alojamento-masc-corredor', 'assistencia-estudantil', 'Alojamento Masculino (Ensino Médio): corredor', null, true],
  ['exposicao-30-anos', 'espacos-comuns', 'Exposição 30 anos', null],
  ['lab-dispositivos-moveis', 'laboratorios', 'Laboratório de Dispositivos Móveis', null],
  ['lab-pedagogia', 'laboratorios', 'Laboratório de Práticas Pedagógicas', 'lab-pedagogia'],
  ['sala-bloco-e', 'salas-de-aula', 'Sala de Aula: Bloco E', 'sala-bloco-e'],
  ['lab-inteligencia-artificial', 'laboratorios', 'Laboratório de Inteligência Artificial', null],
  ['trilha-2', 'trilha-ecologica', 'Trilha Ecológica: ponto 2', null, true],
  ['piscicultura', 'setores-de-producao', null, null],
  ['academia-musculacao-fundos', 'nucleo-esportivo', 'Academia de Musculação (fundos)', null, true],
  ['lab-quimica', 'laboratorios', 'Laboratório de Química', 'lab-quimica'],
  ['trilha-8', 'trilha-ecologica', 'Trilha Ecológica: ponto 8', null, true],
  ['labti-plantacao-vertical', 'laboratorios', 'LabTI: Plantação Vertical', null, true],
  ['labti-automacao-agricola', 'laboratorios', 'LabTI: Automação Agrícola', null, true],
  ['labti-irrigacao', 'laboratorios', 'LabTI: Irrigação', null, true],
  ['alojamento-masc-quarto', 'assistencia-estudantil', 'Alojamento Masculino (Ensino Médio): quarto', null, true],
  ['trilha-3', 'trilha-ecologica', 'Trilha Ecológica: ponto 3', null, true],
  ['trilha-7', 'trilha-ecologica', 'Trilha Ecológica: ponto 7', null, true],
  ['alojamento-masc-sala-estudo', 'assistencia-estudantil', 'Alojamento Masculino (Ensino Médio): sala de estudos', null, true],
  ['trilha-4', 'trilha-ecologica', 'Trilha Ecológica: ponto 4', null, true],
  ['trilha-4-atalho', 'trilha-ecologica', 'Trilha Ecológica: atalho do ponto 4', null, true],
  ['trilha-6', 'trilha-ecologica', 'Trilha Ecológica: ponto 6', null, true],
  ['trilha-5', 'trilha-ecologica', 'Trilha Ecológica: ponto 5', null, true],
];

if (MAP.length !== tl.length) throw new Error(`MAP tem ${MAP.length} itens, export tem ${tl.length}`);

const r1 = (n) => Math.round(n * 10) / 10;
const toPos = (x, y) => ({ yaw: r1((x - 0.5) * 360), pitch: r1((0.5 - y) * 180) });
const deg = (rad) => r1(((((rad * 180) / Math.PI + 180) % 360) + 360) % 360 - 180);
const clean = (s) => (s ?? '').replace(/\s+$/g, '').replace(/^\s+/g, '');

const idOf = (i) => MAP[i][0];
const titleOf = (i) => MAP[i][2] ?? clean(tl[i].t);

const scenes = tl.map((s, i) => {
  const [id, category, , v2id, hidden] = MAP[i];
  const title = titleOf(i);
  let n = 0;
  const hotspots = s.g.map((g) => {
    const [x, y, kind] = g;
    n += 1;
    if (kind === 'c') {
      const [, , , t, text, image] = g;
      const h = {
        id: `info-${n}`,
        type: 'info',
        position: toPos(x, y),
        label: clean(t),
        card: { title: clean(t) },
      };
      if (clean(text)) h.card.text = clean(text);
      if (image) {
        h.card.image = image;
        h.card.imageAlt = `Foto ilustrativa: ${clean(t)}`;
      }
      return h;
    }
    const target = idOf(kind);
    return {
      id: `ir-${target}`,
      type: 'navigation',
      position: toPos(x, y),
      label: kind === 0 ? 'Voltar à vista aérea' : titleOf(kind),
      target,
    };
  });
  // Pontos repetidos para o mesmo destino na mesma cena: mantém ids únicos.
  const seen = new Map();
  for (const h of hotspots) {
    const c = seen.get(h.id) ?? 0;
    seen.set(h.id, c + 1);
    if (c > 0) h.id = `${h.id}-${c + 1}`;
  }

  const scene = {
    id,
    title,
    category,
    media: {
      type: 'photo360',
      src: s.u,
    },
    a11y: { alt: `Foto 360° de ${title}, IF Goiano – Campus Ceres` },
    hotspots,
  };
  const icon = SCENE_ICONS[id] ?? (id.match(/^trilha-(\d)$/)?.[1]) ?? (id.startsWith('trilha-') ? 'footprints' : null);
  if (icon) scene.icon = icon;
  const summary = v2id && v2[v2id]?.descricao;
  if (summary) scene.summary = summary;
  if (v2id && v2[v2id]?.imagemPreview) scene.media.thumb = v2[v2id].imagemPreview;
  if (s.y !== null && s.p !== null) scene.initialView = { yaw: deg(s.y), pitch: r1((s.p * 180) / Math.PI) };
  if (hidden) scene.hidden = true;
  return scene;
});

// Cenas da v2 sem equivalente no ThingLink entram sem pontos, com a imagem do Cloudinary.
for (const extra of ['piscina', 'fruticultura']) {
  const a = v2[extra];
  if (!a) continue;
  scenes.push({
    id: a.id,
    title: a.titulo,
    icon: SCENE_ICONS[a.id],
    category: extra === 'piscina' ? 'nucleo-esportivo' : 'setores-de-producao',
    summary: a.descricao,
    media: {
      type: 'photo360',
      src: a.imagem360,
      srcLow: a.imagem360.replace('/image/upload/', '/image/upload/w_4096,q_auto/'),
      thumb: a.imagemPreview,
    },
    a11y: { alt: `Foto 360° de ${a.titulo}, IF Goiano – Campus Ceres` },
    hotspots: [],
  });
}

const tour = {
  format: 'imersalab-tour',
  version: '1.0',
  tour: {
    id: 'campus-ceres',
    title: 'Tour Virtual do Campus Ceres',
    subtitle: 'Laboratórios, setores de produção e espaços do IF Goiano – Campus Ceres em 360°',
    institution: 'Instituto Federal Goiano – Campus Ceres',
    lang: 'pt-BR',
    startScene: 'campus-ceres-aereo',
    logo: 'https://res.cloudinary.com/duay00cii/image/upload/v1773409785/LogoImmersIFCeres_ctene7.png',
    credits: [
      'Fotos 360° e aéreas: projeto PIBITI ImmersIF Ceres / ImersaLab (2024–2026)',
      'Desenvolvimento: Tiago Cardoso Ferreira. Orientação: Prof. Adriano Honorato Braga',
    ],
    contentLicense: 'CC-BY-NC-4.0',
  },
  categories,
  scenes,
  routes: [
    {
      id: 'trilha-ecologica',
      title: 'Trilha Ecológica',
      description: 'Percurso pela trilha do campus, do viveiro até a apicultura.',
      scenes: ['viveiro', 'trilha-1', 'trilha-2', 'trilha-3', 'trilha-4', 'trilha-5', 'trilha-6', 'trilha-7', 'trilha-8', 'apicultura'],
    },
    {
      id: 'laboratorios-de-informatica',
      title: 'Laboratórios de Informática do Bloco C',
      description: 'Os laboratórios usados pelos cursos de informática e Sistemas de Informação.',
      scenes: ['bloco-c', 'bloco-c-fundos', 'lab-informatica', 'lab-banco-dados', 'lab-analise-sistemas', 'lab-programacao', 'lab-manutencao-redes', 'lab-fisica'],
    },
    {
      id: 'pesquisa-cippi',
      title: 'Pesquisa no CIPPI',
      description: 'Laboratórios e grupos de pesquisa que funcionam no prédio do CIPPI.',
      scenes: ['salao-cippi', 'labti', 'labti-irrigacao', 'labti-automacao-agricola', 'labti-plantacao-vertical', 'limbio', 'labam', 'cebio', 'gpsaca', 'fabrica-software'],
    },
  ],
};

process.stdout.write(`${JSON.stringify(tour, null, 2)}\n`);
