/**
 * Gera em servidor/gerado/ o que o servidor precisa pronto antes de publicar:
 *   validador.js   o schema do tour compilado
 *   tema.js        o código (hash) do único trecho de script escrito dentro das páginas, para a CSP aceitar só ele
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { codigoDoValidador } from './validador.mjs';
import { TRECHO } from './vite-tema.mjs';

export async function gerarParaServidor() {
  mkdirSync('servidor/gerado', { recursive: true });
  writeFileSync('servidor/gerado/validador.js', await codigoDoValidador());
  writeFileSync('servidor/gerado/tema.js', `export const HASH_TEMA = 'sha256-${createHash('sha256').update(TRECHO).digest('base64')}';\n`);
}
