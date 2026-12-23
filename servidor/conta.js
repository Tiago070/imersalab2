/** O que cada pessoa faz com os próprios dados: aceitar o termo, ver, baixar e apagar. */
import { Falha, json, lerJson } from './http.js';
import { anotar, sincronizarAcesso } from './pessoas.js';
import { espacoUsado, limites } from './limites.js';
import { apagarTour, enderecoPublico } from './tours.js';
import { TERMO } from '../src/shared/termo.js';

export const aceitou = (pessoa) => pessoa.termo_versao === TERMO;

export const eu = ({ pessoa, env }) =>
  json({
    id: pessoa.id,
    nome: pessoa.nome,
    email: pessoa.email,
    papel: pessoa.papel,
    github: pessoa.papel === 'admin' && Boolean(env.GITHUB_TOKEN),
    ia: Boolean(env.GEMINI_KEY),
    termo: aceitou(pessoa),
  });

export async function aceitarTermo({ req, env, pessoa }) {
  const { versao } = await lerJson(req);
  // Quem estava com a página aberta desde antes de uma mudança leu outro texto.
  if (versao !== TERMO) throw new Falha(409, 'Os termos mudaram. Recarregue a página e leia de novo.');
  await env.DB.prepare(`UPDATE pessoas SET termo_versao = ?, termo_em = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`).bind(TERMO, pessoa.id).run();
  await anotar(env, pessoa, 'termo:aceitar', TERMO);
  return json({ ok: true });
}

export async function resumoDaConta({ env, pessoa }) {
  const l = limites(env);
  const { tours } = await env.DB.prepare('SELECT COUNT(*) AS tours FROM tours WHERE dono = ?').bind(pessoa.id).first();
  return json({
    nome: pessoa.nome,
    email: pessoa.email,
    criadoEm: pessoa.criado_em,
    termoEm: pessoa.termo_em,
    tours,
    bytes: await espacoUsado(env, pessoa.id),
    limite: pessoa.papel === 'admin' ? l.total : l.pessoa,
    excluir: !pessoa.geral,
  });
}

/** Tudo o que o servidor guarda sobre a pessoa, num arquivo só. */
export async function baixarDados({ env, url, pessoa }) {
  const todos = async (sql) => (await env.DB.prepare(sql).bind(pessoa.id).all()).results;
  const tours = await todos('SELECT * FROM tours WHERE dono = ? ORDER BY id');
  const arquivos = await todos('SELECT a.tour, a.chave, a.bytes, a.em FROM arquivos a JOIN tours t ON t.id = a.tour WHERE t.dono = ? ORDER BY a.chave');
  const dados = {
    geradoEm: new Date().toISOString(),
    cadastro: { nome: pessoa.nome, email: pessoa.email, papel: pessoa.papel, criadoEm: pessoa.criado_em, termo: pessoa.termo_versao, termoEm: pessoa.termo_em },
    acoes: await todos('SELECT em, acao, alvo FROM registro WHERE pessoa = ? ORDER BY n'),
    usoDaIA: await todos('SELECT dia, n AS cenas FROM uso_ia WHERE pessoa = ? ORDER BY dia'),
    tours: [],
  };
  for (const t of tours) {
    const o = t.rascunho && (await env.TOURS.get(t.rascunho));
    dados.tours.push({
      id: t.id,
      titulo: t.titulo,
      noAr: t.versao ? `${enderecoPublico(env, url)}/tours/${t.id}/` : null,
      atualizadoEm: t.atualizado_em,
      arquivos: arquivos.filter((a) => a.tour === t.id).map((a) => ({ endereco: `${url.origin}/${a.chave}`, bytes: a.bytes, enviadoEm: a.em })),
      rascunho: o ? await o.json() : null,
    });
  }
  const res = json(dados);
  res.headers.set('content-disposition', 'attachment; filename="meus-dados-imersalab.json"');
  return res;
}

/** Apaga a pessoa e todos os tours dela, na hora. */
export async function excluirConta({ req, env, pessoa }) {
  if (pessoa.geral) throw new Falha(403, 'O administrador geral não pode excluir a própria conta por aqui.');
  const { confirmar } = await lerJson(req);
  if (String(confirmar ?? '').trim().toLowerCase() !== pessoa.email) throw new Falha(400, 'O e-mail digitado não é o desta conta.');
  const { results } = await env.DB.prepare('SELECT id FROM tours WHERE dono = ?').bind(pessoa.id).all();
  for (const t of results) await apagarTour(env, t.id);
  await env.DB.batch(['DELETE FROM uso_ia WHERE pessoa = ?', 'DELETE FROM pessoas WHERE id = ?'].map((s) => env.DB.prepare(s).bind(pessoa.id)));
  await anotar(env, pessoa, 'conta:excluir', pessoa.id);
  return json({ ok: true, ...(await sincronizarAcesso(env)) });
}
