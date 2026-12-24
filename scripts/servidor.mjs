/**
 * Constrói e publica o servidor na Cloudflare.
 *   npm run painel:build      gera dist-painel/ (editor e administração), dist-publico/ (site) e o validador
 *   npm run painel:publicar   constrói, aplica as migrações do banco e publica (usa o login do wrangler)
 *   node scripts/servidor.mjs enviar   só publica o que já foi construído (o GitHub Actions usa, com CLOUDFLARE_API_TOKEN)
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { gerarParaServidor } from './gerar-servidor.mjs';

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
  await gerarParaServidor();
  vite('dist-painel', { VITE_PAINEL: '1' });
  vite('dist-publico');
  // Os arquivos do site público saem sem passar pelo Worker; o player, que mostra tours de terceiros, também precisa da CSP.
  const { CSP } = await import('../servidor/csp.js');
  writeFileSync('dist-publico/_headers', `/*\n  Content-Security-Policy: ${CSP}\n  X-Content-Type-Options: nosniff\n  Strict-Transport-Security: max-age=31536000\n  Referrer-Policy: strict-origin-when-cross-origin\n`);
}

const comando = process.argv[2];
if (comando === 'build') await construir();
else if (comando === 'publicar' || comando === 'enviar') {
  if (comando === 'publicar') await construir();
  // O banco muda antes do código: as migrações só acrescentam, então a versão no ar continua funcionando.
  wrangler(PAINEL, 'd1', 'migrations', 'apply', 'imersalab', '--remote');
  wrangler(PUBLICO, 'deploy');
  wrangler(PAINEL, 'deploy');
} else {
  console.error('Uso: node scripts/servidor.mjs build | publicar | enviar');
  process.exit(1);
}
