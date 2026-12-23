/**
 * Constrói e publica o servidor na Cloudflare.
 *   npm run painel:build      gera dist-painel/
 *   npm run painel:publicar   constrói, aplica as migrações do banco e publica (usa o login do wrangler)
 */
import { spawnSync } from 'node:child_process';

const CONFIG = 'servidor/painel.wrangler.jsonc';

function rodar(args, env = {}) {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const wrangler = (...args) => rodar(['node_modules/wrangler/bin/wrangler.js', ...args, '--config', CONFIG]);

export function construir() {
  rodar(['scripts/validate-tours.mjs']);
  rodar(['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-painel', '--emptyOutDir'], { VITE_PAINEL: '1', BASE_PATH: '/' });
}

const comando = process.argv[2];
if (comando === 'build') construir();
else if (comando === 'publicar') {
  construir();
  // O banco muda antes do código: as migrações só acrescentam, então a versão no ar continua funcionando.
  wrangler('d1', 'migrations', 'apply', 'imersalab', '--remote');
  wrangler('deploy');
} else {
  console.error('Uso: node scripts/servidor.mjs build | publicar');
  process.exit(1);
}
