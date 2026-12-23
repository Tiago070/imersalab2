/** Exportação: só o tour.json, ou um .zip com tour.json + fotos novas na estrutura do repositório. */
import { zip } from 'fflate';
import { lerArquivo } from '../shared/rascunho.js';
import { prepararExportacao, limpar } from './modelo.js';

function baixar(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const json = (tour) => JSON.stringify(tour, null, 2) + '\n';

export function exportarJson(tourEditado) {
  const tour = limpar(structuredClone(tourEditado));
  baixar(new Blob([json(tour)], { type: 'application/json' }), 'tour.json');
}

const LEIA_ME = (id, n) => `Pacote exportado pelo editor do ImersaLab

1. Extraia este .zip na pasta do projeto (ex.: C:\\dev\\imersalab2), aceitando substituir arquivos.
   - public/tours/${id}/tour.json  é o tour
   - midia/${id}/cenas/...          são os ${n} arquivo(s) novo(s)
2. No terminal, na pasta do projeto:
     node scripts/migrar-r2.mjs ${id}            prepara as versões menores e as capas (confira em midia/)
     node scripts/migrar-r2.mjs ${id} --enviar   envia ao Cloudflare R2 e troca "local:" pelas URLs públicas
     npm run validate
3. Confira no player (npm run dev) e faça o commit do tour.json.
`;

export async function exportarPacote(tourEditado) {
  const { tour, arquivos } = prepararExportacao(tourEditado);
  const id = tour.tour.id;
  const conteudo = {
    [`public/tours/${id}/tour.json`]: new TextEncoder().encode(json(tour)),
    'LEIA-ME-editor.txt': new TextEncoder().encode(LEIA_ME(id, arquivos.length)),
  };
  const faltando = [];
  for (const { caminho, chave } of arquivos) {
    const blob = await lerArquivo(chave);
    if (!blob) {
      faltando.push(caminho);
      continue;
    }
    // Fotos já são comprimidas: guardar sem recompressão (level 0) é bem mais rápido.
    conteudo[caminho] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  }
  const dados = await new Promise((resolve, reject) => zip(conteudo, (err, out) => (err ? reject(err) : resolve(out))));
  baixar(new Blob([dados], { type: 'application/zip' }), `${id}-editor.zip`);
  return { fotos: arquivos.length - faltando.length, faltando };
}
