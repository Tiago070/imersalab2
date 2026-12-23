/**
 * Plugin do Vite que escreve, no início do <head> de cada página (menos o player), o trecho que decide
 * entre modo claro e escuro. Precisa ser síncrono: num módulo, a página clara piscaria antes da escura.
 */
import { readFileSync } from 'node:fs';

const chave = readFileSync(new URL('../src/shared/tema.js', import.meta.url), 'utf8').match(/CHAVE_TEMA = '([^']+)'/)[1];

export const TRECHO = `(function(){var t;try{t=localStorage.getItem('${chave}')}catch(e){}if(t!=='claro'&&t!=='escuro')t=matchMedia('(prefers-color-scheme: dark)').matches?'escuro':'claro';document.documentElement.dataset.tema=t})()`;

export const temaSemPiscar = () => ({
  name: 'imersalab-tema',
  transformIndexHtml: (_html, { path }) => (/(^|\/)player\//.test(path) ? [] : [{ tag: 'script', children: TRECHO, injectTo: 'head-prepend' }]),
});
