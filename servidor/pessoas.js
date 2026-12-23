/** Pessoas cadastradas, papéis e o registro de ações. */
import { Falha, json, lerJson } from './http.js';

const ehGeral = (env, email) => email === env.ADMIN_EMAIL?.trim().toLowerCase();

/** A pessoa do e-mail, se estiver cadastrada e ativa. O administrador geral (ADMIN_EMAIL) é criado no primeiro acesso. */
export async function pessoaDoEmail(env, email) {
  const buscar = () => env.DB.prepare('SELECT * FROM pessoas WHERE email = ?').bind(email).first();
  let p = await buscar();
  const geral = ehGeral(env, email);
  if (geral && (!p || p.papel !== 'admin' || !p.ativo)) {
    await env.DB.prepare(
      `INSERT INTO pessoas (id, email, nome, papel) VALUES (?, ?, 'Administrador', 'admin')
       ON CONFLICT (email) DO UPDATE SET papel = 'admin', ativo = 1`,
    )
      .bind(crypto.randomUUID(), email)
      .run();
    p = await buscar();
  }
  if (!p || !p.ativo) throw new Falha(403, 'Este e-mail não tem acesso ao painel. Fale com o administrador do ImersaLab.');
  return { ...p, ativo: true, geral };
}

export const anotar = (env, pessoa, acao, alvo = '') =>
  env.DB.prepare('INSERT INTO registro (pessoa, acao, alvo) VALUES (?, ?, ?)').bind(pessoa.id, acao, String(alvo).slice(0, 200)).run();

// ------------------------------------------------------------------ administração

const EMAIL = /^[^\s@<>"',;]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const lerEmail = (v) => {
  const e = String(v ?? '').trim().toLowerCase();
  if (!EMAIL.test(e) || e.length > 200) throw new Falha(400, 'O e-mail não parece válido.');
  return e;
};
const lerNome = (v) => {
  const n = String(v ?? '').trim().slice(0, 100);
  if (!n) throw new Falha(400, 'Falta o nome.');
  return n;
};

export async function listarPessoas({ env }) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.email, p.nome, p.papel, p.ativo, p.criado_em, COUNT(t.id) AS tours,
       (SELECT COALESCE(SUM(a.bytes), 0) FROM arquivos a JOIN tours x ON x.id = a.tour WHERE x.dono = p.id) AS bytes
     FROM pessoas p LEFT JOIN tours t ON t.dono = p.id GROUP BY p.id ORDER BY p.ativo DESC, p.nome COLLATE NOCASE`,
  ).all();
  return json(results.map(({ criado_em, ...p }) => ({ ...p, ativo: Boolean(p.ativo), geral: ehGeral(env, p.email), criadoEm: criado_em })));
}

export async function criarPessoa({ req, env, pessoa }) {
  const corpo = await lerJson(req);
  const email = lerEmail(corpo.email);
  const id = crypto.randomUUID();
  const r = await env.DB.prepare('INSERT INTO pessoas (id, email, nome) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING').bind(id, email, lerNome(corpo.nome)).run();
  if (!r.meta.changes) throw new Falha(409, 'Este e-mail já está cadastrado.');
  await anotar(env, pessoa, 'pessoa:criar', id);
  return json({ id, ...(await sincronizarAcesso(env)) }, 201);
}

async function outraPessoa({ env }, id) {
  const p = await env.DB.prepare('SELECT * FROM pessoas WHERE id = ?').bind(id).first();
  if (!p) throw new Falha(404, 'Pessoa não encontrada.');
  if (ehGeral(env, p.email)) throw new Falha(403, 'O administrador geral não pode ser alterado por aqui.');
  return p;
}

/** Muda nome ou bloqueio. O papel não muda por aqui: só existe um administrador, definido em ADMIN_EMAIL. */
export async function mudarPessoa(ctx) {
  const { req, env, pessoa, params } = ctx;
  const p = await outraPessoa(ctx, params.id);
  const corpo = await lerJson(req);
  const nome = corpo.nome === undefined ? p.nome : lerNome(corpo.nome);
  const ativo = typeof corpo.ativo === 'boolean' ? Number(corpo.ativo) : p.ativo;
  await env.DB.prepare('UPDATE pessoas SET nome = ?, ativo = ? WHERE id = ?').bind(nome, ativo, p.id).run();
  if (ativo === p.ativo) return json({ ok: true });
  await anotar(env, pessoa, ativo ? 'pessoa:desbloquear' : 'pessoa:bloquear', p.id);
  return json({ ok: true, ...(await sincronizarAcesso(env)) });
}

/** Exclui o cadastro. Os tours precisam ir para outra pessoa ou ser excluídos antes, para nada sumir sem querer. */
export async function excluirPessoa(ctx) {
  const { env, pessoa, params } = ctx;
  const p = await outraPessoa(ctx, params.id);
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM tours WHERE dono = ?').bind(p.id).first();
  if (n) throw new Falha(409, `${p.nome} ainda tem ${n} tour(s). Passe para outra pessoa ou exclua antes.`);
  await env.DB.batch(['DELETE FROM uso_ia WHERE pessoa = ?', 'DELETE FROM pessoas WHERE id = ?'].map((s) => env.DB.prepare(s).bind(p.id)));
  await anotar(env, pessoa, 'pessoa:excluir', p.id);
  return json({ ok: true, ...(await sincronizarAcesso(env)) });
}

export async function listarRegistro({ env, url }) {
  const antes = Number(url.searchParams.get('antes')) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare(
    `SELECT r.n, r.em, r.acao, r.alvo, p.nome AS pessoa, a.nome AS alvo_nome FROM registro r
     LEFT JOIN pessoas p ON p.id = r.pessoa LEFT JOIN pessoas a ON a.id = r.alvo WHERE r.n < ? ORDER BY r.n DESC LIMIT 100`,
  )
    .bind(antes)
    .all();
  return json(results.map(({ alvo_nome, ...r }) => ({ ...r, alvo: alvo_nome ?? r.alvo })));
}

/**
 * Leva a lista de pessoas ativas para o grupo do Cloudflare Access, que decide quem recebe o código de entrada.
 * Sem o token configurado, o painel avisa para incluir o e-mail à mão. Uma falha aqui não abre nada:
 * quem entra pelo Access sem estar ativo no cadastro continua barrado.
 */
export async function sincronizarAcesso(env) {
  const { CF_CONTA, CF_GRUPO, CF_TOKEN } = env;
  if (!CF_CONTA || !CF_GRUPO || !CF_TOKEN) return { acesso: 'manual' };
  const { results } = await env.DB.prepare('SELECT email FROM pessoas WHERE ativo = 1').all();
  const emails = new Set([env.ADMIN_EMAIL.trim().toLowerCase(), ...results.map((p) => p.email)]);
  try {
    const res = await fetch(`${env.CF_API ?? 'https://api.cloudflare.com/client/v4'}/accounts/${CF_CONTA}/access/groups/${CF_GRUPO}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${CF_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'ImersaLab: pessoas do painel', include: [...emails].map((email) => ({ email: { email } })) }),
    });
    if (!res.ok) throw new Error(`Cloudflare respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return { acesso: 'ok' };
  } catch (err) {
    console.error(err);
    return { acesso: 'falhou' };
  }
}
