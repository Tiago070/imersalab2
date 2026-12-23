/** Respostas, erros e rotas do servidor. */

/** Erro com status e texto que pode ser mostrado a quem usa. Qualquer outro erro vira um 500 sem detalhes. */
export class Falha extends Error {
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export const json = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Lê um corpo JSON até o limite. O tamanho é conferido no que chegou, não no que o cabeçalho diz. */
export async function lerJson(req, limite = 64 * 1024) {
  const dados = await lerCorpo(req, limite);
  let valor;
  try {
    valor = JSON.parse(new TextDecoder().decode(dados));
  } catch {
    throw new Falha(400, 'O pedido não é um JSON válido.');
  }
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new Falha(400, 'O pedido precisa ser um objeto JSON.');
  return valor;
}

export async function lerCorpo(req, limite) {
  const grande = () => new Falha(413, `Arquivo grande demais: o limite é ${Math.round(limite / 1024 / 1024) || 1} MB.`);
  if (Number(req.headers.get('content-length')) > limite) throw grande();
  if (!req.body) return new Uint8Array();
  const partes = [];
  let total = 0;
  for await (const p of req.body) {
    total += p.byteLength;
    if (total > limite) throw grande();
    partes.push(p);
  }
  const tudo = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    tudo.set(p, i);
    i += p.byteLength;
  }
  return tudo;
}

/**
 * Tabela de rotas: [método, padrão, quem, função]. No padrão, ":nome" casa um trecho e "*" casa o resto.
 * `quem` é obrigatório, para nenhuma rota nascer aberta: 'pessoa' = cadastro ativo; 'editor' = também aceitou o termo;
 * 'admin' = só o administrador, que também precisa ter aceitado.
 */
export function criarRotas(lista) {
  const rotas = lista.map(([metodo, padrao, quem, fn]) => {
    if (!['pessoa', 'editor', 'admin'].includes(quem)) throw new Error(`Rota sem permissão definida: ${metodo} ${padrao}`);
    const re = new RegExp(`^${padrao.replace(/:(\w+)/g, '(?<$1>[^/]+)').replace(/\*$/, '(?<resto>.*)')}$`);
    return { metodo, re, quem, fn };
  });
  return (metodo, caminho) => {
    let existe = false;
    for (const r of rotas) {
      const m = caminho.match(r.re);
      if (!m) continue;
      existe = true;
      if (r.metodo === metodo) return { ...r, params: { ...m.groups } };
    }
    throw existe ? new Falha(405, 'Método não permitido.') : new Falha(404, 'Endereço não encontrado.');
  };
}
