/**
 * O schema do tour já compilado em código. Em tempo de execução, o Ajv compilaria com `new Function`,
 * que o Cloudflare Workers não permite e que obrigaria a página do editor a aceitar código gerado na hora (CSP).
 */
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import standaloneCode from 'ajv/dist/standalone/index.js';
import { build } from 'esbuild';

const SCHEMA = new URL('../schema/tour.schema.json', import.meta.url);

/** Módulo ES que exporta a função de validação. allErrors: lista todos os erros em vez de parar no primeiro. */
export async function codigoDoValidador({ allErrors = false } = {}) {
  const ajv = new Ajv2020({ allErrors, strict: false, validateFormats: false, code: { source: true } });
  const codigo = standaloneCode.default(ajv, ajv.compile(JSON.parse(readFileSync(SCHEMA, 'utf8'))));
  const r = await build({
    stdin: { contents: codigo, resolveDir: import.meta.dirname, loader: 'js' },
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    legalComments: 'none',
    logLevel: 'error',
  });
  return r.outputFiles[0].text;
}

/** Plugin do Vite: `import validar from 'virtual:validador-do-tour'` no editor. */
export function validadorDoTour() {
  const NOME = 'virtual:validador-do-tour';
  return {
    name: 'imersalab-validador',
    resolveId: (id) => (id === NOME ? `\0${NOME}` : null),
    load(id) {
      if (id !== `\0${NOME}`) return null;
      this.addWatchFile(SCHEMA.pathname);
      return codigoDoValidador({ allErrors: true });
    },
  };
}
