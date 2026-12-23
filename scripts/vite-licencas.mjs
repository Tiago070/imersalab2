/**
 * Plugin do Vite que grava licencas.txt: o aviso de licença de cada biblioteca, fonte e ícone que vai no site.
 * MIT, ISC, BSD e OFL permitem o uso, mas exigem que o aviso acompanhe a cópia, e a minificação o retira do código.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '..');
// Vão no site sem ser dependência de produção: o Svelte é compilado e os ícones são copiados para src/shared/icons-data.js.
const COPIADOS = ['node_modules/svelte', 'node_modules/lucide-static', 'node_modules/simple-icons'];

/** Pastas dos pacotes que vão no site: as dependências de produção do package-lock e as copiadas. */
export function pacotesDoSite(raiz = RAIZ) {
  const { packages } = JSON.parse(readFileSync(join(raiz, 'package-lock.json'), 'utf8'));
  const producao = Object.keys(packages).filter((p) => p && !packages[p].dev && !packages[p].devOptional);
  return [...new Set([...producao, ...COPIADOS])].sort();
}

/** Texto completo do arquivo de licenças. */
export function textoDasLicencas(pastas = pacotesDoSite(), raiz = RAIZ) {
  const blocos = pastas.map((pasta) => {
    const dir = join(raiz, pasta);
    const { name, version, license, author, repository } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const arquivo = existsSync(dir) && readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
    const autor = typeof author === 'string' ? author : author?.name;
    const origem = typeof repository === 'string' ? repository : repository?.url;
    // Sem arquivo de licença no pacote: o que ele declara no package.json.
    const texto = arquivo
      ? readFileSync(join(dir, arquivo), 'utf8').trim()
      : [`Licença declarada: ${license ?? 'não informada'}`, autor && `Autor: ${autor}`, origem && `Origem: ${origem}`].filter(Boolean).join('\n');
    return `${name} ${version}${license ? ` (${license})` : ''}\n\n${texto}`;
  });
  return [
    'O código do ImersaLab está sob a licença MIT. Ele usa os componentes abaixo, cada um com a sua licença.',
    'A voz gravada das audiodescrições foi gerada com o modelo Kokoro (Apache 2.0).',
    ...blocos,
  ].join(`\n\n${'-'.repeat(72)}\n\n`) + '\n';
}

export function licencasDoSite() {
  return {
    name: 'imersalab-licencas',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licencas.txt', source: textoDasLicencas() });
    },
  };
}
