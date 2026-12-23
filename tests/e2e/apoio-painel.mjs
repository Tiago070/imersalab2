// O painel de verdade (wrangler dev, com D1 e R2 locais) e um Cloudflare Access e um GitHub de mentira.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const AUD = 'aud-de-teste';
const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const novaChave = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const { publicKey, privateKey } = novaChave();
const deOutro = novaChave().privateKey;

const ouvir = (fn) =>
  new Promise((resolve) => {
    const s = createServer(fn).listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${s.address().port}`, fechar: () => s.close() }));
  });

/** Cloudflare Access de mentira: publica a chave e assina JWTs como o de verdade. */
export async function simularAccess() {
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const s = await ouvir((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ keys: req.url === '/cdn-cgi/access/certs' ? [jwk] : [] }));
  });
  const jwt = (email, { mudar = {}, cabeca = {}, chave = privateKey } = {}) => {
    const agora = Math.floor(Date.now() / 1000);
    const corpo = `${b64({ alg: 'RS256', kid: 'k1', ...cabeca })}.${b64({ iss: s.url, aud: [AUD], email, iat: agora, exp: agora + 3600, ...mudar })}`;
    return `${corpo}.${createSign('RSA-SHA256').update(corpo).sign(chave, 'base64url')}`;
  };
  return { ...s, jwt, deOutro };
}

/** API do GitHub de mentira: guarda os pedidos recebidos e responde com `responder(req)`. */
export async function simularApiGithub(responder) {
  const pedidos = [];
  const s = await ouvir(async (req, res) => {
    let corpo = '';
    for await (const p of req) corpo += p;
    const pedido = { metodo: req.method, url: req.url, autorizacao: req.headers.authorization, corpo: corpo && JSON.parse(corpo) };
    pedidos.push(pedido);
    const [status, dados] = responder(pedido);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(dados));
  });
  return { ...s, pedidos };
}

async function esperar(proc, porta, saida) {
  let ultimo;
  for (let i = 0; i < 200; i++) {
    if (proc.exitCode !== null) break;
    try {
      await fetch(`http://localhost:${porta}/`, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
      return;
    } catch (e) { ultimo = e; }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill('SIGTERM');
  throw new Error(`wrangler dev não respondeu (${ultimo?.cause ?? ultimo}):\n${saida()}`);
}

/** Sobe os Workers com banco e arquivos novos, numa pasta temporária. */
export async function subirPainel({ porta, segredos, vars = {}, config = 'servidor/painel.wrangler.jsonc', pasta = mkdtempSync(join(tmpdir(), 'imersalab-')) }) {
  const wrangler = 'node_modules/wrangler/bin/wrangler.js';
  const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1', CLOUDFLARE_CF_FETCH_ENABLED: 'false' };
  for (const k of Object.keys(segredos)) delete env[k]; // um segredo de verdade do computador não pode entrar no teste
  const envs = join(pasta, `${porta}.env`);
  writeFileSync(envs, Object.entries(segredos).map(([k, v]) => `${k}="${v}"`).join('\n'));
  if (config.includes('painel')) {
    const m = spawn(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'imersalab', '--local', '--persist-to', pasta, '--config', config], { env, stdio: 'pipe' });
    let txt = '';
    m.stdout.on('data', (d) => (txt += d));
    m.stderr.on('data', (d) => (txt += d));
    if (await new Promise((r) => m.on('close', r))) throw new Error(`migrações: ${txt}`);
  }
  const proc = spawn(process.execPath, [wrangler, 'dev', '--config', config, '--port', String(porta), '--inspector-port', '0', '--persist-to', pasta, '--env-file', envs, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { env, stdio: 'pipe' });
  let saida = '';
  proc.stdout.on('data', (d) => (saida += d));
  proc.stderr.on('data', (d) => (saida += d));
  await esperar(proc, porta, () => saida);
  return {
    base: `http://localhost:${porta}`,
    pasta,
    saida: () => saida,
    parar: () => (proc.kill('SIGTERM'), new Promise((r) => proc.on('close', r))),
    limpar: () => rmSync(pasta, { recursive: true, force: true }),
  };
}
