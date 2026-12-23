/**
 * Publicação pelo GitHub: o editor lê o tour da main e abre um pull request com as mudanças.
 * O token (fine-grained, só este repositório) fica no localStorage do navegador de quem edita;
 * nunca vai para o código nem para outro servidor além de api.github.com.
 * No painel (painel.js) não há token no navegador: os pedidos passam pelo servidor, que tem o dele.
 */
import { PAINEL, sessao, pedir } from './painel.js';

export const REPO = 'Tiago070/imersalab2';
const API = 'https://api.github.com';
const CHAVE = 'imersalab-github-token';

export const lerToken = () => {
  try {
    return localStorage.getItem(CHAVE) || '';
  } catch {
    return '';
  }
};
export const temToken = () => (PAINEL ? Boolean(sessao?.github) : Boolean(lerToken()));
export const guardarToken = (t) => localStorage.setItem(CHAVE, t.trim());
export const esquecerToken = () => localStorage.removeItem(CHAVE);

async function gh(caminho, { metodo = 'GET', corpo, token = lerToken(), aceitar404 = false } = {}) {
  if (PAINEL) return pedir(`/api/github${caminho.replace(`/repos/${REPO}`, '')}`, { metodo, corpo, aceitar404 });
  const res = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: 'no-store',
  });
  if (res.status === 404 && aceitar404) return null;
  if (!res.ok) {
    let msg = '';
    try {
      msg = (await res.json()).message;
    } catch {}
    if (res.status === 401) throw new Error('Token do GitHub inválido ou expirado. Gere outro e conecte de novo.');
    if (res.status === 403) throw new Error(`O token não tem permissão para isso (${msg}). Confira Contents e Pull requests em "Read and write".`);
    throw new Error(`GitHub respondeu ${res.status}: ${msg}`);
  }
  return res.status === 204 ? null : res.json();
}

/** Confere o token: precisa enxergar o repositório com permissão de escrita. */
export async function verificarToken(token) {
  const repo = await gh(`/repos/${REPO}`, { token });
  if (!repo.permissions?.push) throw new Error('O token abre o repositório, mas não tem permissão de escrita (Contents: Read and write).');
  let login = '';
  try {
    login = (await gh('/user', { token })).login;
  } catch {
    login = repo.owner?.login ?? '';
  }
  return { login };
}

const caminhoTour = (id) => `public/tours/${id}/tour.json`;

function paraBase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const deBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

/** Arquivo do tour numa branch: { tour, sha } (sha do blob, para detectar mudanças) ou null. */
export async function lerTourDoGithub(id, ref = 'main') {
  const r = await gh(`/repos/${REPO}/contents/${caminhoTour(id)}?ref=${encodeURIComponent(ref)}`, { aceitar404: true });
  if (!r) return null;
  // Acima de 1 MB a API não manda o conteúdo junto: busca o blob.
  const b64 = r.content || (await gh(`/repos/${REPO}/git/blobs/${r.sha}`)).content;
  return { tour: JSON.parse(deBase64(b64)), sha: r.sha };
}

/** Ids dos tours na main (podem ser mais novos que o site no ar). */
export async function listarToursDoGithub() {
  const r = await gh(`/repos/${REPO}/contents/public/tours?ref=main`, { aceitar404: true });
  return (r ?? []).filter((x) => x.type === 'dir').map((x) => x.name);
}

/** Conteúdo de uma versão antiga do tour.json, pelo sha do blob (base da mescla ao publicar). */
export async function lerTourPorSha(sha) {
  const r = await gh(`/repos/${REPO}/git/blobs/${sha}`, { aceitar404: true });
  return r ? JSON.parse(deBase64(r.content)) : null;
}

/** PR aberto pelo editor para este tour, se houver (para atualizar em vez de abrir outro). */
async function prAberto(id) {
  return (await prsDoEditor()).find((p) => ehBranchDoTour(p.head.ref, id)) ?? null;
}
/** A data no fim evita confundir "editor/museu-20261223-1015" com a branch do tour "museu-antigo". */
export const ehBranchDoTour = (ref, id) => new RegExp(`^editor/${id}-\\d{8}-\\d{4}$`).test(ref);

/** PRs abertos pelo editor, de qualquer tour. */
export async function prsDoEditor() {
  const prs = await gh(`/repos/${REPO}/pulls?state=open&per_page=100`);
  return prs.filter((p) => p.head.repo?.full_name === REPO && p.head.ref.startsWith('editor/'));
}

/** sha atual do tour.json na main (para avisar se alguém mudou desde que o editor abriu). */
export async function shaNaMain(id) {
  const r = await gh(`/repos/${REPO}/contents/${caminhoTour(id)}?ref=main`, { aceitar404: true });
  return r?.sha ?? null;
}

const carimbo = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

/**
 * Publica o tour: cria (ou reaproveita) a branch editor/<id>-<data>, grava o tour.json e abre o PR.
 * @returns {{ url: string, numero: number, novo: boolean, sha: string }}  sha = blob do tour.json gravado
 */
export async function publicarTour(tour, { resumo = '' } = {}) {
  const id = tour.tour.id;
  const texto = JSON.stringify(tour, null, 2) + '\n';
  const caminho = caminhoTour(id);
  let pr = await prAberto(id);
  let branch = pr?.head.ref;
  let novoTour = false;
  if (!branch) {
    const publicado = await lerTourDoGithub(id, 'main');
    novoTour = !publicado;
    if (publicado && JSON.stringify(publicado.tour, null, 2) + '\n' === texto) {
      throw new Error('Nada para publicar: o tour está igual ao que já está no ar.');
    }
    branch = `editor/${id}-${carimbo()}`;
    const main = await gh(`/repos/${REPO}/git/ref/heads/main`);
    await gh(`/repos/${REPO}/git/refs`, { metodo: 'POST', corpo: { ref: `refs/heads/${branch}`, sha: main.object.sha } });
  }
  const atual = await gh(`/repos/${REPO}/contents/${caminho}?ref=${encodeURIComponent(branch)}`, { aceitar404: true });
  if (atual && deBase64(atual.content || (await gh(`/repos/${REPO}/git/blobs/${atual.sha}`)).content) === texto) {
    if (pr) return { url: pr.html_url, numero: pr.number, novo: false, semMudanca: true, sha: atual.sha };
  }
  const gravado = await gh(`/repos/${REPO}/contents/${caminho}`, {
    metodo: 'PUT',
    corpo: {
      message: `Editor: atualiza o tour ${id}${resumo ? `\n\n${resumo}` : ''}`,
      content: paraBase64(texto),
      branch,
      ...(atual ? { sha: atual.sha } : {}),
    },
  });
  const sha = gravado.content.sha;
  if (pr) return { url: pr.html_url, numero: pr.number, novo: false, sha };
  pr = await gh(`/repos/${REPO}/pulls`, {
    metodo: 'POST',
    corpo: {
      title: `Editor: ${novoTour ? 'novo tour' : 'atualização do tour'} ${tour.tour.title || id}`,
      head: branch,
      base: 'main',
      body:
        'Alterações feitas no editor de tours do ImersaLab.\n\n' +
        (resumo ? `${resumo}\n\n` : '') +
        'O tour publicado muda quando este PR for integrado (o teste "build" valida o tour.json antes).',
    },
  });
  return { url: pr.html_url, numero: pr.number, novo: true, sha };
}
