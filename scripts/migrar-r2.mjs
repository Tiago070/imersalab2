// Migra as imagens de um tour (ThingLink, Cloudinary) para o Cloudflare R2.
//
// Para cada cena gera:
//   cenas/<id>/360.jpg        foto 360° original (sem recompressão)
//   cenas/<id>/360-4k.jpg     versão leve para celular, 4096 px de largura
//   cenas/<id>/capa.jpg       prévia 640x400 (a capa que já existia ou um recorte da própria 360°)
//   cenas/<id>/<ponto>.jpg    imagens dos cartões de informação
// e, quando vierem do editor, os sons da cena e a logo e a capa da página (pagina/).
//
// Uso (na pasta do projeto, no seu computador):
//   npx wrangler login                                  (uma vez; abre o navegador para autorizar)
//   node scripts/migrar-r2.mjs campus-ceres             baixa e prepara tudo em midia/ (serve de backup)
//   node scripts/migrar-r2.mjs campus-ceres --enviar    envia ao R2 e reescreve o tour.json
//
// Variáveis opcionais: R2_BUCKET (padrão imersalab-midia) e R2_URL_PUBLICA (padrão: a URL r2.dev do bucket).
// Pode rodar de novo à vontade: arquivos já baixados ou já enviados são pulados.
//
// Fotos novas do editor (/editor/): o pacote .zip exportado já põe as fotos em midia/<tour>/cenas/<cena>/
// e marca no tour.json com "local:...". Para essas cenas o script refaz a versão leve e a capa
// e envia de novo, mesmo que a cena já tenha sido enviada antes.
import { mkdir, readFile, writeFile, access, stat, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { midiasAvulsas, tipoDoArquivo } from '../src/editor/modelo.js';

const run = promisify(execFile);
const BUCKET = process.env.R2_BUCKET ?? 'imersalab-midia';
const PUBLICA = (process.env.R2_URL_PUBLICA ?? 'https://pub-e8d26ff32e4d4f429a3defa8e18aa4da.r2.dev').replace(/\/$/, '');

const [tourId, ...flags] = process.argv.slice(2);
const ENVIAR = flags.includes('--enviar');
if (!tourId || !/^[a-z0-9-]+$/.test(tourId)) {
  console.error('Uso: node scripts/migrar-r2.mjs <id-do-tour> [--enviar]');
  process.exit(1);
}

const tourPath = join('public', 'tours', tourId, 'tour.json');
const tour = JSON.parse(await readFile(tourPath, 'utf8'));
const pasta = join('midia', tourId);
const existe = (p) => access(p).then(() => true, () => false);

/** Baixa uma URL (com 3 tentativas) para o disco, se ainda não estiver lá. */
async function baixar(url, destino) {
  if (await existe(destino)) return destino;
  if (url.startsWith('local:')) {
    throw new Error(`Foto nova "${url}" não encontrada em ${destino}. Extraia o .zip exportado pelo editor na pasta do projeto.`);
  }
  await mkdir(dirname(destino), { recursive: true });
  for (let tentativa = 1; ; tentativa++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await writeFile(destino, Buffer.from(await res.arrayBuffer()));
      return destino;
    } catch (err) {
      if (tentativa === 3) throw new Error(`Falha ao baixar ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * tentativa));
    }
  }
}

/** Recorte de 90° x 56° da foto equirretangular, centrado no ângulo inicial da cena. */
async function recorte360(origem, destino, yawGraus = 0) {
  const img = sharp(origem);
  const { width: W, height: H } = await img.metadata();
  const w = Math.round(W / 4);
  const h = Math.round(w * 0.625);
  const cx = (((yawGraus / 360) * W + W / 2) % W + W) % W;
  let left = Math.round(cx - w / 2);
  left = Math.min(Math.max(left, 0), W - w); // evita cruzar a emenda da foto
  const top = Math.round(H / 2 - h / 2);
  await img.extract({ left, top, width: w, height: h }).resize(640, 400).jpeg({ quality: 80, mozjpeg: true }).toFile(destino);
}

/** Nomes de arquivo de uma cena que vieram do editor como "local:" (precisam ser reprocessados e reenviados). */
function arquivosNovos(s) {
  const novos = new Set();
  if (s.media.src.startsWith('local:')) novos.add('360.jpg').add('360-4k.jpg');
  if (s.media.src.startsWith('local:') || s.media.thumb?.startsWith('local:')) novos.add('capa.jpg');
  for (const h of s.hotspots ?? []) {
    if (h.card?.image?.startsWith('local:')) novos.add(h.card.image.split('/').pop());
  }
  return novos;
}

async function prepararCena(s) {
  const base = join(pasta, 'cenas', s.id);
  const arquivos = [];
  // Foto trocada no editor: versões derivadas antigas não valem mais.
  const novos = arquivosNovos(s);
  for (const derivado of ['360-4k.jpg', 'capa.jpg', 'capa-original']) {
    if (novos.has(derivado) || (derivado === 'capa-original' && novos.has('capa.jpg') && !s.media.thumb?.startsWith('local:'))) {
      await rm(join(base, derivado), { force: true });
    }
  }
  const original = await baixar(s.media.src, join(base, '360.jpg'));
  arquivos.push(['360.jpg', original]);

  const leve = join(base, '360-4k.jpg');
  if (!(await existe(leve))) {
    const { width } = await sharp(original).metadata();
    if (width > 4096) await sharp(original).resize(4096).jpeg({ quality: 82, mozjpeg: true }).toFile(leve);
  }
  if (await existe(leve)) arquivos.push(['360-4k.jpg', leve]);

  const capa = join(base, 'capa.jpg');
  if (!(await existe(capa))) {
    if (s.media.thumb) {
      const bruta = await baixar(s.media.thumb, join(base, 'capa-original'));
      await sharp(bruta).resize(640, 400, { fit: 'cover' }).jpeg({ quality: 80, mozjpeg: true }).toFile(capa);
    } else {
      await recorte360(original, capa, s.initialView?.yaw ?? 0);
    }
  }
  arquivos.push(['capa.jpg', capa]);

  for (const h of s.hotspots ?? []) {
    if (!h.card?.image) continue;
    const ext = h.card.image.split('?')[0].split('.').pop().toLowerCase();
    const nome = `${h.id}.${['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg'}`;
    arquivos.push([nome, await baixar(h.card.image, join(base, nome))]);
  }
  return arquivos;
}

async function enviar(chave, arquivo) {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  await run(npx, ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${chave}`, '--file', arquivo, '--content-type', tipoDoArquivo(arquivo),
    '--cache-control', 'public,max-age=604800', '--remote'], { shell: process.platform === 'win32' });
}

const enviados = join(pasta, 'enviados.json');
const jaEnviados = new Set((await existe(enviados)) ? JSON.parse(await readFile(enviados, 'utf8')) : []);
let total = 0;
let bytes = 0;

for (const [i, s] of tour.scenes.entries()) {
  process.stdout.write(`[${i + 1}/${tour.scenes.length}] ${s.id} `);
  const novos = arquivosNovos(s);
  for (const nome of novos) jaEnviados.delete(`${tourId}/cenas/${s.id}/${nome}`);
  const arquivos = await prepararCena(s);
  const url = (nome) => `${PUBLICA}/${tourId}/cenas/${s.id}/${nome}`;
  for (const [nome, arquivo] of arquivos) {
    bytes += (await stat(arquivo)).size;
    total++;
    if (!ENVIAR) continue;
    const chave = `${tourId}/cenas/${s.id}/${nome}`;
    if (!jaEnviados.has(chave)) {
      await enviar(chave, arquivo);
      jaEnviados.add(chave);
      await writeFile(enviados, JSON.stringify([...jaEnviados], null, 1));
    }
  }
  if (ENVIAR) {
    s.media.src = url('360.jpg');
    if (arquivos.some(([n]) => n === '360-4k.jpg')) s.media.srcLow = url('360-4k.jpg');
    else delete s.media.srcLow;
    s.media.thumb = url('capa.jpg');
    for (const h of s.hotspots ?? []) {
      const achado = h.card?.image && arquivos.find(([n]) => n.startsWith(`${h.id}.`));
      if (achado) h.card.image = url(achado[0]);
    }
  }
  console.log('ok');
}

// Logo, capa da página e sons: só os que o editor marcou como "local:". As imagens dos cartões já foram com a cena.
for (const { dono, campo } of midiasAvulsas(tour)) {
  if (campo === 'image' || !dono[campo].startsWith('local:')) continue;
  const relativo = dono[campo].slice('local:'.length);
  const arquivo = await baixar(dono[campo], join(pasta, relativo));
  bytes += (await stat(arquivo)).size;
  total++;
  if (!ENVIAR) continue;
  await enviar(`${tourId}/${relativo}`, arquivo);
  dono[campo] = `${PUBLICA}/${tourId}/${relativo}`;
}

console.log(`\n${total} arquivos, ${(bytes / 1024 / 1024).toFixed(0)} MB em ${pasta}`);
if (ENVIAR) {
  await writeFile(tourPath, JSON.stringify(tour, null, 2) + '\n');
  console.log(`Enviado para ${BUCKET} e ${tourPath} atualizado. Rode "npm run validate" e confira o tour antes do commit.`);
} else {
  console.log('Nada foi enviado. Guarde a pasta midia/ como backup (ex.: no Drive) e rode de novo com --enviar.');
}
