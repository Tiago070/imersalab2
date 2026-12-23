/**
 * Tours feitos no painel: rascunho, publicação, aprovação e versões.
 *
 * No R2 (bucket privado):
 *   rascunhos/<id>/<código>.json   o rascunho atual
 *   versoes/<id>/<n>.json          o que foi enviado para publicar (as últimas MAX_VERSOES)
 *   publicos/<id>/tour.json        o que está no ar; é só isto que o Worker público lê
 *   midia/<id>/...                 fotos e sons
 */
import { Falha, json, lerJson } from './http.js';
import { anotar } from './pessoas.js';
import { receberArquivo, enviarMidiaPublica } from './midia.js';
import { limites, reservarEspaco } from './limites.js';
import { ID, comOrigem, semOrigem } from './visita.js';
import { checkIntegrity, IDS_RESERVADOS } from '../src/shared/integrity.js';
import validarSchema from './gerado/validador.js';

const MAX_TOUR = 1.5 * 1024 * 1024;
const MAX_VERSOES = 10;
const chavePublica = (id) => `publicos/${id}/tour.json`;
const chaveVersao = (id, n) => `versoes/${id}/${n}.json`;

/** Endereço do site público: PUBLICO_URL ou, no workers.dev, o Worker "imersalab" da mesma conta. */
export const enderecoPublico = (env, url) => env.PUBLICO_URL?.replace(/\/$/, '') ?? url.origin.replace('//imersalab-painel.', '//imersalab.');

/** O tour, se for da pessoa ou se ela for admin. Para os demais ele "não existe", sem revelar que existe. */
export async function tourDaPessoa({ env, pessoa }, id) {
  const t = ID.test(id) && (await env.DB.prepare('SELECT * FROM tours WHERE id = ?').bind(id).first());
  if (!t || (t.dono !== pessoa.id && pessoa.papel !== 'admin')) throw new Falha(404, 'Tour não encontrado.');
  return t;
}

const resumo = (t, publico) => ({
  id: t.id,
  titulo: t.titulo,
  instituicao: t.instituicao,
  capa: t.capa,
  cenas: t.cenas,
  revisao: t.revisao,
  versao: t.versao,
  pendente: t.pendente,
  aprovado: Boolean(t.aprovado),
  suspenso: Boolean(t.suspenso),
  recado: t.recado,
  atualizadoEm: t.atualizado_em,
  ...(t.dono_nome !== undefined && { dono: { id: t.dono, nome: t.dono_nome } }),
  ...(t.versao && { url: `${publico}/tours/${t.id}/` }),
});

export async function listar({ env, url, pessoa }) {
  const admin = pessoa.papel === 'admin';
  const sql = `SELECT t.*, p.nome AS dono_nome FROM tours t JOIN pessoas p ON p.id = t.dono ${admin ? '' : 'WHERE t.dono = ?'} ORDER BY t.atualizado_em DESC`;
  const { results } = await (admin ? env.DB.prepare(sql) : env.DB.prepare(sql).bind(pessoa.id)).all();
  return json(results.map((t) => resumo(t, enderecoPublico(env, url))));
}

/** Ids dos tours do repositório, que têm prioridade sobre os do painel no mesmo endereço. */
async function idsDoRepositorio(env, url) {
  const r = await env.ASSETS.fetch(new URL('/tours/index.json', url.origin));
  return new Set((await r.json()).map((t) => t.id));
}

export async function criar({ req, env, url, pessoa }) {
  const { id } = await lerJson(req);
  if (typeof id !== 'string' || id.length > 60 || !ID.test(id)) throw new Falha(400, 'O endereço do tour só pode ter letras minúsculas sem acento, números e hífens (até 60).');
  const ocupado = () => new Falha(409, `Já existe um tour no endereço "${id}". Escolha outro.`);
  if (IDS_RESERVADOS.includes(id) || (await idsDoRepositorio(env, url)).has(id)) throw ocupado();
  const max = limites(env).tours;
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM tours WHERE dono = ?').bind(pessoa.id).first();
  if (n >= max && pessoa.papel !== 'admin') throw new Falha(409, `Você chegou ao limite de ${max} tours. Exclua um que não usa mais ou fale com o administrador.`);
  const r = await env.DB.prepare('INSERT INTO tours (id, dono, titulo) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(id, pessoa.id, id).run();
  if (!r.meta.changes) throw ocupado();
  await anotar(env, pessoa, 'tour:criar', id);
  return json({ id, revisao: 0 }, 201);
}

async function lerObjeto(env, chave) {
  const o = chave && (await env.TOURS.get(chave));
  return o ? o.text() : null;
}

export async function abrir({ env, url, pessoa, params }) {
  const t = await tourDaPessoa({ env, pessoa }, params.id);
  const texto = await lerObjeto(env, t.rascunho);
  if (!texto) throw new Falha(404, 'Este tour ainda não tem nada gravado no servidor.');
  return json({ ...resumo(t, enderecoPublico(env, url)), tour: JSON.parse(comOrigem(texto, url.origin)) });
}

/** Todos os endereços de mídia do painel citados no tour. */
const midiasCitadas = (texto) => [...texto.matchAll(/"(\/midia\/[^"\\]*)"/g)].map((m) => m[1]);

/** Grava o rascunho se ninguém gravou outro desde a revisão que a pessoa tinha. */
async function gravarRascunho({ env }, t, tour, texto, revisao) {
  const chave = `rascunhos/${t.id}/${crypto.randomUUID()}.json`;
  await env.TOURS.put(chave, texto);
  const r = await env.DB.prepare(
    `UPDATE tours SET rascunho = ?, revisao = revisao + 1, titulo = ?, instituicao = ?, capa = ?, cenas = ?,
       atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ? AND revisao = ?`,
  )
    .bind(chave, tour.tour.title.slice(0, 200), String(tour.tour.institution ?? '').slice(0, 200), capaDoResumo(tour), tour.scenes.length, t.id, revisao)
    .run();
  if (!r.meta.changes) {
    await env.TOURS.delete(chave);
    const agora = await env.DB.prepare('SELECT revisao FROM tours WHERE id = ?').bind(t.id).first();
    throw new Falha(409, 'Este tour foi gravado em outra aba ou computador depois que você o abriu.', { revisao: agora?.revisao });
  }
  if (t.rascunho) await env.TOURS.delete(t.rascunho);
  return revisao + 1;
}
const capaDoResumo = (tour) => {
  const inicial = tour.scenes.find((s) => s?.id === tour.tour.startScene) ?? tour.scenes[0];
  const capa = tour.tour.page?.cover ?? inicial?.media?.thumb ?? inicial?.media?.src ?? '';
  return typeof capa === 'string' ? capa.slice(0, 500) : '';
};

export async function gravar({ req, env, url, pessoa, params }) {
  const t = await tourDaPessoa({ env, pessoa }, params.id);
  const { tour, revisao } = await lerJson(req, MAX_TOUR);
  if (tour?.format !== 'imersalab-tour' || tour.tour?.id !== t.id || !Array.isArray(tour.scenes) || typeof tour.tour.title !== 'string') {
    throw new Falha(400, 'O conteúdo não é deste tour.');
  }
  const texto = semOrigem(JSON.stringify(tour), url.origin);
  if (texto.includes('"local:')) throw new Falha(400, 'Há fotos ou sons que ainda não foram enviados.');
  if (midiasCitadas(texto).some((m) => !m.startsWith(`/midia/${t.id}/`))) throw new Falha(400, 'O tour usa fotos ou sons de outro tour. Envie os arquivos de novo.');
  return json({ revisao: await gravarRascunho({ env }, t, tour, texto, Number(revisao)) });
}

async function porNoAr(env, t, n) {
  const texto = await lerObjeto(env, chaveVersao(t.id, n));
  if (!texto) throw new Falha(404, 'Esta versão não existe mais.');
  await env.TOURS.put(chavePublica(t.id), texto, { httpMetadata: { contentType: 'application/json' } });
  await env.DB.prepare('UPDATE tours SET versao = ?, pendente = NULL, aprovado = 1, suspenso = 0, recado = ? WHERE id = ?').bind(n, '', t.id).run();
}

/** Apaga versões antigas e arquivos que nenhuma versão guardada nem o rascunho usam. */
async function limparSobras(env, id) {
  const t = await env.DB.prepare('SELECT * FROM tours WHERE id = ?').bind(id).first();
  const { results: versoes } = await env.DB.prepare('SELECT n FROM versoes WHERE tour = ? ORDER BY n DESC').bind(id).all();
  const ficam = versoes.filter(({ n }, i) => i < MAX_VERSOES || n === t.versao || n === t.pendente).map(({ n }) => n);
  const saem = versoes.map(({ n }) => n).filter((n) => !ficam.includes(n));
  if (saem.length) {
    await env.TOURS.delete(saem.map((n) => chaveVersao(id, n)));
    await env.DB.batch(saem.map((n) => env.DB.prepare('DELETE FROM versoes WHERE tour = ? AND n = ?').bind(id, n)));
  }
  const usadas = new Set();
  for (const chave of [t.rascunho, ...ficam.map((n) => chaveVersao(id, n))]) {
    const texto = await lerObjeto(env, chave);
    if (texto) midiasCitadas(texto).forEach((m) => usadas.add(m.slice(1)));
  }
  // Um arquivo recém-enviado pode ser de um rascunho que ainda vai ser gravado.
  const { results } = await env.DB.prepare(`SELECT chave FROM arquivos WHERE tour = ? AND em < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')`).bind(id).all();
  const orfaos = results.map((r) => r.chave).filter((c) => !usadas.has(c));
  await apagarArquivos(env, orfaos);
}
/** Fotos enviadas e depois trocadas ocupam o limite da pessoa mesmo que ela nunca publique. */
export async function limparToursRecentes(env) {
  const { results } = await env.DB.prepare(`SELECT id FROM tours WHERE atualizado_em > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-3 days')`).all();
  for (const { id } of results) await limparSobras(env, id);
}
async function apagarArquivos(env, chaves) {
  for (let i = 0; i < chaves.length; i += 100) {
    const lote = chaves.slice(i, i + 100);
    await env.TOURS.delete(lote);
    await env.DB.batch(lote.map((c) => env.DB.prepare('DELETE FROM arquivos WHERE chave = ?').bind(c)));
  }
}

/** Publica o rascunho gravado. A primeira vez de cada tour espera a aprovação do administrador. */
export async function publicar(ctx) {
  const { req, env, url, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const { revisao } = await lerJson(req);
  const admin = pessoa.papel === 'admin';
  if (t.suspenso && !admin) throw new Falha(403, 'Este tour foi tirado do ar pelo administrador. Fale com ele antes de publicar de novo.');
  if (revisao !== t.revisao) throw new Falha(409, 'O tour mudou desde que você o gravou. Grave de novo antes de publicar.', { revisao: t.revisao });
  const texto = await lerObjeto(env, t.rascunho);
  if (!texto) throw new Falha(400, 'Grave o tour antes de publicar.');
  const tour = JSON.parse(texto);
  if (!validarSchema(tour)) {
    const e = validarSchema.errors[0];
    throw new Falha(422, `O tour tem um problema em "${e.instancePath || '/'}": ${e.message}.`);
  }
  const erros = checkIntegrity(tour);
  if (erros.length) throw new Falha(422, `O tour tem um problema: ${erros[0]}.`);
  const citadas = [...new Set(midiasCitadas(texto))].map((m) => m.slice(1));
  const { results } = await env.DB.prepare('SELECT chave FROM arquivos WHERE tour = ?').bind(t.id).all();
  const existem = new Set(results.map((r) => r.chave));
  const falta = citadas.find((c) => !existem.has(c));
  if (falta) throw new Falha(422, `Falta enviar o arquivo ${falta}.`);

  const { n } = await env.DB.prepare('INSERT INTO versoes (tour, n, por) SELECT ?1, COALESCE(MAX(n), 0) + 1, ?2 FROM versoes WHERE tour = ?1 RETURNING n').bind(t.id, pessoa.id).first();
  await env.TOURS.put(chaveVersao(t.id, n), texto);
  const direto = admin || t.aprovado;
  if (direto) await porNoAr(env, t, n);
  else await env.DB.prepare(`UPDATE tours SET pendente = ?, recado = '' WHERE id = ?`).bind(n, t.id).run();
  await anotar(env, pessoa, direto ? 'tour:publicar' : 'tour:pedir-aprovacao', `${t.id} v${n}`);
  ctx.ctx.waitUntil(limparSobras(env, t.id).catch((err) => console.error(err)));
  return json({ situacao: direto ? 'publicado' : 'aguardando', versao: n, url: `${enderecoPublico(env, url)}/tours/${t.id}/` });
}

export async function aprovar(ctx) {
  const { req, env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const { versao } = await lerJson(req);
  // Só vale para a versão que o administrador viu: se a pessoa enviou outra, ele precisa olhar de novo.
  if (!t.pendente || versao !== t.pendente) throw new Falha(409, 'A versão à espera de aprovação mudou. Atualize a lista e veja de novo.');
  await porNoAr(env, t, versao);
  await anotar(env, pessoa, 'tour:aprovar', `${t.id} v${versao}`);
  return json({ ok: true });
}

const lerRecado = async (req) => String((await lerJson(req)).recado ?? '').trim().slice(0, 1000);

export async function devolver(ctx) {
  const { req, env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  await env.DB.prepare('UPDATE tours SET pendente = NULL, recado = ? WHERE id = ?').bind(await lerRecado(req), t.id).run();
  await anotar(env, pessoa, 'tour:devolver', t.id);
  return json({ ok: true });
}

/** Tira do ar. Feito pelo administrador num tour de outra pessoa, também impede que ela publique de novo. */
export async function retirar(ctx) {
  const { req, env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const recado = await lerRecado(req);
  const suspenso = t.suspenso || t.dono !== pessoa.id ? 1 : 0;
  await env.TOURS.delete(chavePublica(t.id));
  await env.DB.prepare('UPDATE tours SET versao = NULL, pendente = NULL, suspenso = ?, recado = ? WHERE id = ?').bind(suspenso, suspenso ? recado || t.recado : '', t.id).run();
  await anotar(env, pessoa, suspenso ? 'tour:suspender' : 'tour:retirar', t.id);
  return json({ ok: true });
}

export async function reativar(ctx) {
  const { env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  await env.DB.prepare(`UPDATE tours SET suspenso = 0, recado = '' WHERE id = ?`).bind(t.id).run();
  await anotar(env, pessoa, 'tour:reativar', t.id);
  return json({ ok: true });
}

export async function mudarDono(ctx) {
  const { req, env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const { dono } = await lerJson(req);
  const nova = await env.DB.prepare('SELECT id FROM pessoas WHERE id = ? AND ativo = 1').bind(String(dono)).first();
  if (!nova) throw new Falha(400, 'Escolha uma pessoa ativa.');
  await env.DB.prepare('UPDATE tours SET dono = ? WHERE id = ?').bind(nova.id, t.id).run();
  await anotar(env, pessoa, 'tour:mudar-dono', t.id);
  return json({ ok: true });
}

export async function versoes(ctx) {
  const { env, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const { results } = await env.DB.prepare('SELECT v.n, v.em, p.nome AS por FROM versoes v LEFT JOIN pessoas p ON p.id = v.por WHERE v.tour = ? ORDER BY v.n DESC').bind(t.id).all();
  return json(results.map((v) => ({ ...v, noAr: v.n === t.versao, pendente: v.n === t.pendente })));
}

/** Traz uma versão antiga para o rascunho. Não muda o que está no ar até a pessoa publicar. */
export async function restaurar(ctx) {
  const { req, env, pessoa, params } = ctx;
  const t = await tourDaPessoa(ctx, params.id);
  const { versao } = await lerJson(req);
  const texto = Number.isInteger(versao) && (await lerObjeto(env, chaveVersao(t.id, versao)));
  if (!texto) throw new Falha(404, 'Esta versão não existe mais.');
  const revisao = await gravarRascunho(ctx, t, JSON.parse(texto), texto, t.revisao);
  await anotar(env, pessoa, 'tour:restaurar', `${t.id} v${versao}`);
  return json({ revisao });
}

/** Apaga o tour e tudo o que é dele: rascunho, versões, fotos e sons. */
export async function apagarTour(env, id) {
  // Primeiro sai do ar; se algo falhar no meio, o que sobra não é público.
  for (const prefixo of ['publicos', 'rascunhos', 'versoes', 'midia']) {
    let truncado = true;
    while (truncado) {
      const l = await env.TOURS.list({ prefix: `${prefixo}/${id}/` });
      if (l.objects.length) await env.TOURS.delete(l.objects.map((o) => o.key));
      truncado = l.truncated;
    }
  }
  await env.DB.batch(['DELETE FROM arquivos WHERE tour = ?', 'DELETE FROM versoes WHERE tour = ?', 'DELETE FROM tours WHERE id = ?'].map((s) => env.DB.prepare(s).bind(id)));
}
export async function excluir(ctx) {
  const t = await tourDaPessoa(ctx, ctx.params.id);
  await apagarTour(ctx.env, t.id);
  await anotar(ctx.env, ctx.pessoa, 'tour:excluir', t.id);
  return json({ ok: true });
}

// ------------------------------------------------------------------ fotos e sons

export async function enviarMidia(ctx) {
  const { req, env, url, pessoa, params } = ctx;
  if (pessoa.papel === 'admin' && (await idsDoRepositorio(env, url)).has(params.id)) return enviarMidiaPublica(ctx);
  const t = await tourDaPessoa(ctx, params.id);
  const chave = `midia/${t.id}/${params.resto}`;
  const { dados, tipo } = await receberArquivo(req, `${t.id}/${params.resto}`);
  // O nome leva o código do conteúdo, então um arquivo guardado nunca muda: a foto aprovada é a que fica no ar.
  const guardado = await env.TOURS.head(chave);
  await reservarEspaco(env, { chave, tour: t, bytes: guardado?.size ?? dados.byteLength });
  if (guardado) return json({ url: `${url.origin}/${chave}` });
  await env.TOURS.put(chave, dados, { httpMetadata: { contentType: tipo } });
  return json({ url: `${url.origin}/${chave}` }, 201);
}

/** Texto do tour para a prévia no painel: quem administra vê o que está à espera de aprovação; o dono, o rascunho. */
export async function textoDaPrevia(ctx, id) {
  const t = await tourDaPessoa(ctx, id);
  const texto = await lerObjeto(ctx.env, t.pendente && t.dono !== ctx.pessoa.id ? chaveVersao(t.id, t.pendente) : t.rascunho);
  if (!texto) throw new Falha(404, 'Este tour ainda não tem nada gravado no servidor.');
  return texto;
}
