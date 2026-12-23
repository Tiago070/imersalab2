/** Limites que mantêm o ImersaLab dentro do que é gratuito e impedem que uma pessoa ocupe o espaço de todas. */
import { Falha } from './http.js';

const GB = 1024 ** 3;
const numero = (v, padrao) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : padrao);

/** As variáveis LIMITE_* do wrangler mudam os valores sem mexer no código. */
export const limites = (env) => ({
  // O R2 cobra acima de 10 GB somando todos os buckets. O resto fica para o Campus Ceres, os tour.json e folga.
  total: numero(env.LIMITE_TOTAL_GB, 8) * GB,
  pessoa: numero(env.LIMITE_PESSOA_GB, 1) * GB,
  tours: numero(env.LIMITE_TOURS, 20),
  ia: numero(env.LIMITE_IA_DIA, 60),
});

const USO = `SELECT COALESCE(SUM(a.bytes), 0) FROM arquivos a`;

export async function espacoUsado(env, pessoa) {
  const { n } = await env.DB.prepare(`SELECT (${USO} JOIN tours t ON t.id = a.tour WHERE t.dono = ?) AS n`).bind(pessoa).first();
  return n;
}

/**
 * Reserva o espaço de um arquivo antes de guardá-lo. Conta e grava num comando só, para que envios
 * simultâneos não passem do limite. O limite por pessoa é o do dono do tour; o administrador só tem o total.
 */
export async function reservarEspaco(env, { chave, tour, bytes }) {
  const l = limites(env);
  const dono = await env.DB.prepare('SELECT papel FROM pessoas WHERE id = ?').bind(tour.dono).first();
  const porPessoa = dono?.papel === 'admin' ? l.total : l.pessoa;
  const r = await env.DB.prepare(
    `INSERT INTO arquivos (chave, tour, bytes)
     SELECT ?1, ?2, ?3
     WHERE (${USO} WHERE a.chave <> ?1) + ?3 <= ?4
       AND (${USO} JOIN tours t ON t.id = a.tour WHERE t.dono = ?5 AND a.chave <> ?1) + ?3 <= ?6
     ON CONFLICT (chave) DO UPDATE SET bytes = ?3, em = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
  )
    .bind(chave, tour.id, bytes, l.total, tour.dono, porPessoa)
    .run();
  if (r.meta.changes) return;
  const cheio = (await espacoUsado(env, tour.dono)) + bytes > porPessoa;
  throw new Falha(
    507,
    cheio
      ? `O espaço para fotos e sons acabou (${Math.round(porPessoa / GB * 10) / 10} GB por pessoa). Exclua um tour que não usa mais ou fale com o administrador.`
      : 'O espaço do ImersaLab acabou. Avise o administrador.',
  );
}

/** Conta uma cena pedida à IA hoje, ou recusa se a pessoa chegou ao limite do dia. */
export async function contarIA(env, pessoa) {
  const { ia } = limites(env);
  const r = await env.DB.prepare(
    `INSERT INTO uso_ia (pessoa, dia, n) SELECT ?1, date('now'), 1 WHERE ?2 > 0
     ON CONFLICT (pessoa, dia) DO UPDATE SET n = n + 1 WHERE n < ?2`,
  )
    .bind(pessoa.id, ia)
    .run();
  if (!r.meta.changes) throw new Falha(429, `Você chegou ao limite de ${ia} cenas por dia com a IA. O que já foi escrito está salvo; continue amanhã.`, { limite: true });
}
/** Um pedido que o Google não atendeu não gasta o limite da pessoa. */
export const devolverIA = (env, pessoa) => env.DB.prepare(`UPDATE uso_ia SET n = n - 1 WHERE pessoa = ? AND dia = date('now') AND n > 0`).bind(pessoa.id).run();

/** Prazos do aviso de privacidade: registro de ações por 12 meses, contagem da IA por 30 dias. */
export const apagarVencidos = (env) =>
  env.DB.batch([
    env.DB.prepare(`DELETE FROM registro WHERE em < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-12 months')`),
    env.DB.prepare(`DELETE FROM uso_ia WHERE dia < date('now', '-30 days')`),
  ]);
