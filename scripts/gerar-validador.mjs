/**
 * Gera servidor/gerado/validador.js a partir do schema. O Ajv compila o schema com `new Function`, que o
 * Cloudflare Workers não permite; por isso a compilação é feita aqui, antes de publicar.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import standaloneCode from 'ajv/dist/standalone/index.js';
import { build } from 'esbuild';

export async function gerarValidador() {
  const schema = JSON.parse(readFileSync('schema/tour.schema.json', 'utf8'));
  const ajv = new Ajv2020({ strict: false, validateFormats: false, code: { source: true } });
  const codigo = standaloneCode.default(ajv, ajv.compile(schema));
  mkdirSync('servidor/gerado', { recursive: true });
  await build({
    stdin: { contents: codigo, resolveDir: process.cwd(), loader: 'js' },
    outfile: 'servidor/gerado/validador.js',
    bundle: true,
    minify: true,
    format: 'esm',
    legalComments: 'none',
    logLevel: 'error',
  });
}
