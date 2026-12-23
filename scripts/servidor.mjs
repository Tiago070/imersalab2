/**
 * Constrói e publica o servidor na Cloudflare.
 *   npm run painel:build      gera dist-painel/ (editor e administração), dist-publico/ (site) e o validador
 *   npm run painel:publicar   constrói, aplica as migrações do banco e publica (usa o login do wrangler)
 */
import { spawnSync } from 'node:child_process';
import { gerarValidador } from './gerar-validador.mjs';

const PAINEL = 'servidor/painel.wrangler.jsonc';
const PUBLICO = 'servidor/publico.wrangler.jsonc';

function rodar(args, env = {}) {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const wrangler = (config, ...args) => rodar(['node_modules/wrangler/bin/wrangler.js', ...args, '--config', config]);
const vite = (pasta, env = {}) => rodar(['node_modules/vite/bin/vite.js', 'build', '--outDir', pasta, '--emptyOutDir'], { BASE_PATH: '/', ...env });

async function construir() {
  rodar(['scripts/validate-tours.mjs']);
  await gerarValidador();
  vite('dist-painel', { VITE_PAINEL: '1' });
  vite('dist-publico');
}

const comando = process.argv[2];
if (comando === 'build') await construir();
else if (comando === 'publicar') {
  await construir();
  // O banco muda antes do código: as migrações só acrescentam, então a versão no ar continua funcionando.
  wrangler(PAINEL, 'd1', 'migrations', 'apply', 'imersalab', '--remote');
  wrangler(PUBLICO, 'deploy');
  wrangler(PAINEL, 'deploy');
} else {
  console.error('Uso: node scripts/servidor.mjs build | publicar');
  process.exit(1);
}
