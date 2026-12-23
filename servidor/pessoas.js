/** Pessoas cadastradas, papéis e o registro de ações. */
import { Falha } from './http.js';

/** A pessoa do e-mail, se estiver cadastrada e ativa. O administrador geral (ADMIN_EMAIL) é criado no primeiro acesso. */
export async function pessoaDoEmail(env, email) {
  const buscar = () => env.DB.prepare('SELECT * FROM pessoas WHERE email = ?').bind(email).first();
  let p = await buscar();
  const geral = email === env.ADMIN_EMAIL?.trim().toLowerCase();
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
