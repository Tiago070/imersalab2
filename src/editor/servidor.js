/** Tours que moram no servidor do painel: abrir, gravar e publicar. Os do repositório continuam em estado.svelte.js. */
import { PAINEL, pedir } from '../shared/painel.js';
import { ed, salvarAgora, resumoHash } from './estado.svelte.js';
import { limpar } from './modelo.js';
import { lerConfigR2 } from '../shared/r2.js';
import { enviarArquivosNovos, contarArquivosNovos } from './fotos.js';

/** O tour aberto é (ou vai ser) do servidor? Só os abertos da main do GitHub não são. */
export const noServidor = () => PAINEL && !ed.base?.sha;

const endereco = (id) => `/api/tours/${encodeURIComponent(id)}`;

/**
 * Grava o tour aberto no servidor, com as fotos e os sons novos.
 * confirmar(texto) é chamado quando ele foi gravado em outro lugar depois de aberto aqui.
 * @returns {boolean} false se a pessoa desistiu
 */
export async function gravarNoServidor(confirmar, progresso = () => {}) {
  const { tour, chave } = ed;
  const { id } = tour.tour;
  if (!ed.base?.servidor) {
    const { revisao } = await pedir('/api/tours', { metodo: 'POST', corpo: { id } });
    ed.base = { id, servidor: true, revisao };
    await salvarAgora({ sempre: true });
  }
  if (contarArquivosNovos(tour)) await enviarArquivosNovos(tour, lerConfigR2(), progresso);
  progresso('Gravando…');
  const corpo = limpar(JSON.parse(JSON.stringify(tour)));
  const gravar = (revisao) => pedir(endereco(id), { metodo: 'PUT', corpo: { tour: corpo, revisao } });
  let r;
  try {
    r = await gravar(ed.base.revisao);
  } catch (err) {
    if (err.status !== 409 || err.dados?.revisao === undefined) throw err;
    if (!(await confirmar(`${err.message} Gravar agora substitui a outra versão pela que está aberta aqui. Continuar?`))) return false;
    r = await gravar(err.dados.revisao);
  }
  if (ed.chave !== chave) return true; // a pessoa já abriu outro tour
  ed.base = { ...ed.base, id, servidor: true, revisao: r.revisao, gravado: await resumoHash(corpo) };
  await salvarAgora({ sempre: true });
  return true;
}

/** Grava e publica. Devolve { situacao: 'publicado' | 'aguardando', url } ou null se a pessoa desistiu. */
export async function publicarNoServidor(confirmar, progresso) {
  if (!(await gravarNoServidor(confirmar, progresso))) return null;
  progresso('Publicando…');
  const r = await pedir(`${endereco(ed.base.id)}/publicar`, { metodo: 'POST', corpo: { revisao: ed.base.revisao } });
  ed.base = { ...ed.base, publicado: ed.base.gravado };
  await salvarAgora({ sempre: true });
  return r;
}
