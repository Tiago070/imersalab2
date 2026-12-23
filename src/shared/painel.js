/**
 * Conversa do navegador com o servidor do painel (servidor/). Só vale no build do painel (VITE_PAINEL=1);
 * no site público não há servidor, e o editor continua com as chaves da própria pessoa.
 */
export const PAINEL = import.meta.env?.VITE_PAINEL === '1';

/** Quem está usando o painel: { id, nome, email, papel, github, ia, termo }. Preenchido antes de o editor abrir. */
export let sessao = null;

/** Chama a API do painel. Um erro vira uma mensagem que pode ser mostrada; `err.status` diz qual foi. */
export async function pedir(caminho, { metodo = 'GET', corpo, arquivo, aceitar404 = false, sinal } = {}) {
  let res;
  try {
    res = await fetch(caminho, {
      method: metodo,
      headers: corpo ? { 'Content-Type': 'application/json' } : {},
      body: arquivo ?? (corpo && JSON.stringify(corpo)),
      redirect: 'manual',
      signal: sinal,
    });
  } catch (err) {
    if (sinal?.aborted) throw err;
    throw new Error('Não foi possível falar com o servidor. Verifique sua conexão com a internet.');
  }
  // Com a sessão vencida, o Access responde com um desvio para a tela de login.
  if (res.type === 'opaqueredirect') throw Object.assign(new Error('Sua sessão terminou. Recarregue a página para entrar de novo; o rascunho continua neste navegador.'), { status: 401 });
  if (aceitar404 && res.status === 404) return null;
  const dados = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(dados.erro ?? dados.message ?? `O servidor respondeu ${res.status}.`), { status: res.status, dados });
  return dados;
}

export async function carregarSessao() {
  sessao = await pedir('/api/eu');
  localStorage.setItem('imersalab-pessoa', sessao.id); // a prévia (player e página) lê os rascunhos desta pessoa
  return sessao;
}
/** Para o editor e a administração: sem o termo aceito, leva para Minha conta. Devolve false se saiu da página. */
export async function entrar() {
  await carregarSessao();
  if (sessao.termo) return true;
  location.replace(`${CONTA}?volta=${encodeURIComponent(location.pathname + location.hash)}`);
  return false;
}
export const CONTA = '/conta/';
export const SAIR = '/cdn-cgi/access/logout';
