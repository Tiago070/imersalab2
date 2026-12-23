/**
 * Rascunho de textos com a API do Gemini (versão gratuita), direto do navegador de quem edita.
 * A chave é da própria pessoa e fica só no localStorage dela; nunca vai no código nem no tour.json.
 * No painel (servidor/ia.js), a chave é do administrador e fica no servidor; o navegador manda só o local e as vistas.
 *
 * Na versão gratuita o Google pode usar o que é enviado para melhorar os produtos, com leitura por pessoas:
 * https://ai.google.dev/gemini-api/terms. Por isso o editor avisa e pede confirmação antes de cada envio.
 */

import { PAINEL, pedir, sessao } from './painel.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const CHAVE = 'imersalab-gemini';
/** Do de maior cota gratuita para o de menor. Cada modelo tem a própria cota diária. */
export const MODELOS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
/** Intervalo entre pedidos, para caber no limite de 15 por minuto. */
export const INTERVALO_MS = 4300;

export function lerChaveIA() {
  if (PAINEL) return sessao?.ia ? 'servidor' : '';
  try {
    return localStorage.getItem(CHAVE) || '';
  } catch {
    return '';
  }
}
export const guardarChaveIA = (c) => localStorage.setItem(CHAVE, c.trim());
export const esquecerChaveIA = () => localStorage.removeItem(CHAVE);

/** tipo: 'chave' | 'cota' | 'rede' | 'recusa' | 'resposta'. Os dois primeiros param o lote inteiro. */
export class ErroIA extends Error {
  constructor(tipo, mensagem) {
    super(mensagem);
    this.tipo = tipo;
  }
}

/** Espera que o cancelamento interrompe. */
export function esperar(ms, sinal) {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) return reject(sinal.reason);
    const parar = () => (clearTimeout(t), reject(sinal.reason));
    const t = setTimeout(() => (sinal?.removeEventListener('abort', parar), resolve()), ms);
    sinal?.addEventListener('abort', parar, { once: true });
  });
}

/**
 * O que fazer com uma resposta de erro da API.
 * @returns {{ acao: 'parar', erro: ErroIA } | { acao: 'esperar', ms: number } | { acao: 'outro-modelo' }}
 */
export function interpretarErro(status, corpo) {
  const e = corpo?.error ?? {};
  const detalhes = e.details ?? [];
  if (detalhes.some((d) => /^API_KEY_/.test(d.reason ?? '')) || status === 401 || status === 403) {
    return { acao: 'parar', erro: new ErroIA('chave', 'O Google recusou a chave do Gemini. Confira se ela foi copiada inteira e se continua ativa no AI Studio.') };
  }
  if (status === 429) {
    const cotas = detalhes.flatMap((d) => d.violations ?? []).map((v) => v.quotaId ?? '');
    if (cotas.some((q) => /PerDay/i.test(q))) return { acao: 'outro-modelo' };
    const s = Number.parseFloat(detalhes.find((d) => d.retryDelay)?.retryDelay);
    return { acao: 'esperar', ms: Math.min(Number.isFinite(s) ? s + 1 : 30, 65) * 1000 };
  }
  if (status === 404) return { acao: 'outro-modelo' };
  if (status >= 500) return { acao: 'esperar', ms: 5000 };
  return { acao: 'parar', erro: new ErroIA('resposta', `O Gemini recusou o pedido: ${e.message ?? `erro ${status}`}`) };
}

async function chamar(caminho, chave, { corpo, sinal } = {}) {
  let res;
  try {
    res = await fetch(API + caminho, {
      method: corpo ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': chave, ...(corpo && { 'content-type': 'application/json' }) },
      body: corpo && JSON.stringify(corpo),
      signal: sinal,
    });
  } catch (err) {
    if (sinal?.aborted) throw err;
    return { status: 0, dados: null };
  }
  return { status: res.status, dados: await res.json().catch(() => null) };
}

/** Pede os textos de uma cena, direto ao Google ou pelo servidor do painel. */
async function pedirTextos(modelo, chave, contexto, imagens, sinal) {
  if (!PAINEL) return chamar(`${modelo}:generateContent`, chave, { corpo: montarPedido(contexto, imagens), sinal });
  try {
    return await pedir('/api/ia', { metodo: 'POST', corpo: { modelo, contexto, imagens }, sinal });
  } catch (err) {
    if (sinal?.aborted) throw err;
    // Sem status, foi a conexão: vale tentar de novo. Recusa do próprio servidor (limite, sessão) para o lote.
    if (!err.status || err.status === 502) return { status: 0, dados: null };
    throw new ErroIA('cota', err.message);
  }
}

/** Confere a chave sem gastar a cota de textos. */
export async function testarChaveIA(chave) {
  const { status, dados } = await chamar(MODELOS[0], chave.trim());
  if (status === 200 || status === 404) return;
  if (!status) throw new ErroIA('rede', 'Não consegui falar com o Google. Verifique a conexão e tente de novo.');
  const r = interpretarErro(status, dados);
  throw r.erro ?? new ErroIA('resposta', 'O Google não respondeu agora. Tente de novo em um minuto.');
}

const INSTRUCOES = `Você escreve textos de acessibilidade, em português do Brasil, para tours virtuais em 360°.
Quem usa a audiodescrição não enxerga a imagem. Uma pessoa vai revisar o que você escrever.

Regras:
- Descreva só o que aparece nas imagens. Não invente nome, história, função, quantidade exata nem medidas.
- O nome do local foi dado por quem edita: use-o para entender a cena, sem contrariá-lo.
- Se não der para ter certeza de algo, não afirme no texto: escreva a dúvida em "duvidas".
- Pessoas: diga apenas que há pessoas e o que fazem. Nunca identifique, nomeie, nem suponha idade, gênero, raça ou saúde.
- Não transcreva nomes em crachás, telas, documentos nem placas de veículos.
- Texto direto, no presente, frases curtas, sem "vemos", "a imagem mostra", adjetivos de opinião nem travessões.
- As direções são de quem chega à cena: use "à frente", "à direita", "atrás" e "à esquerda". Não cite "imagem 1" nem "foto".

Campos:
- resumo: 1 ou 2 frases, até 200 caracteres, dizendo que lugar é e o que há nele.
- alt: uma frase de até 125 caracteres com o essencial da cena.
- audiodescricao: de 350 a 700 caracteres, do geral para o particular: tipo de ambiente, tamanho, luz e materiais; depois o que há em cada direção.
- alertas: o que exige cuidado antes de publicar a foto.
- duvidas: até 3 perguntas curtas para quem conhece o local. Lista vazia se não houver.`;

/** Alertas que a IA pode dar, com o texto que a pessoa lê. */
export const ALERTAS = {
  pessoas: 'Parece haver pessoas na foto. Confira se elas autorizaram ou se dá para reconhecer alguém.',
  telas_ou_documentos: 'Parece haver tela ou documento legível. Confira se não mostra dados de alguém.',
  placas_de_veiculos: 'Parece haver placa de veículo legível.',
};

const ESQUEMA = {
  type: 'object',
  properties: {
    resumo: { type: 'string' },
    alt: { type: 'string' },
    audiodescricao: { type: 'string' },
    alertas: { type: 'array', items: { type: 'string', enum: Object.keys(ALERTAS) } },
    duvidas: { type: 'array', items: { type: 'string' } },
  },
  required: ['resumo', 'alt', 'audiodescricao', 'alertas', 'duvidas'],
};

/**
 * Corpo do pedido de uma cena.
 * @param {{ local, categoria?, tour, instituicao?, sobre? }} contexto
 * @param {Array<{ direcao: string, base64: string }>} imagens JPEG
 */
export function montarPedido(contexto, imagens) {
  const linhas = [
    `Local: ${contexto.local}`,
    contexto.categoria && `Categoria: ${contexto.categoria}`,
    `Tour: ${contexto.tour}${contexto.instituicao ? ` (${contexto.instituicao})` : ''}`,
    contexto.sobre && `Informações de quem edita: ${contexto.sobre}`,
  ].filter(Boolean);
  return {
    systemInstruction: { parts: [{ text: INSTRUCOES }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: linhas.join('\n') },
          ...imagens.flatMap((i) => [{ text: `Direção: ${i.direcao}` }, { inlineData: { mimeType: 'image/jpeg', data: i.base64 } }]),
        ],
      },
    ],
    generationConfig: { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: ESQUEMA } } },
  };
}

const arrumar = (t) => String(t ?? '').replace(/\s+[—–]\s+/g, ', ').replace(/\s+/g, ' ').trim();

/** Lê a resposta da API e devolve { resumo, alt, audiodescricao, alertas, duvidas }. */
export function lerResposta(dados) {
  const bloqueio = dados?.promptFeedback?.blockReason;
  const c = dados?.candidates?.[0];
  if (bloqueio || (c?.finishReason && !['STOP', 'MAX_TOKENS'].includes(c.finishReason))) {
    throw new ErroIA('recusa', 'O Gemini não quis descrever esta foto. Escreva o texto à mão.');
  }
  const texto = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  let r;
  try {
    r = JSON.parse(texto.replace(/^\s*```(?:json)?|```\s*$/g, ''));
  } catch {
    throw new ErroIA('resposta', 'A resposta do Gemini veio incompleta. Tente de novo.');
  }
  const pronto = {
    resumo: arrumar(r?.resumo),
    alt: arrumar(r?.alt),
    audiodescricao: arrumar(r?.audiodescricao),
    alertas: (Array.isArray(r?.alertas) ? r.alertas : []).filter((a) => Object.hasOwn(ALERTAS, a)),
    duvidas: (Array.isArray(r?.duvidas) ? r.duvidas : []).map(arrumar).filter(Boolean).slice(0, 3),
  };
  if (!pronto.audiodescricao) throw new ErroIA('resposta', 'O Gemini não escreveu a audiodescrição. Tente de novo.');
  return pronto;
}

/**
 * Uma sequência de pedidos: respeita o ritmo da versão gratuita e lembra os modelos sem cota hoje.
 * @param {{ sinal?: AbortSignal, aviso?: (texto: string) => void, intervalo?: number }} opcoes
 */
export function abrirSessaoIA(chave, { sinal, aviso = () => {}, intervalo = INTERVALO_MS } = {}) {
  const modelos = [...MODELOS];
  let ultimo = 0;
  return async function descrever(contexto, imagens) {
    let tentativas = 0;
    while (modelos.length) {
      const falta = ultimo + intervalo - Date.now();
      if (falta > 0) await esperar(falta, sinal);
      ultimo = Date.now();
      const { status, dados } = await pedirTextos(modelos[0], chave, contexto, imagens, sinal);
      if (status === 200) return lerResposta(dados);
      const r = status ? interpretarErro(status, dados) : { acao: 'esperar', ms: 3000 };
      if (r.acao === 'parar') throw PAINEL && r.erro.tipo === 'chave' ? new ErroIA('chave', 'O Google recusou a chave do ImersaLab. Avise o administrador.') : r.erro;
      if (r.acao === 'outro-modelo') {
        modelos.shift();
        tentativas = 0;
        continue;
      }
      if (++tentativas > 3) {
        throw status
          ? new ErroIA('resposta', 'O Gemini está sobrecarregado agora. Tente de novo em alguns minutos.')
          : new ErroIA('rede', 'A conexão com o Google falhou. Verifique a internet e tente de novo.');
      }
      aviso(`O Gemini pediu uma pausa. Continuo em ${Math.ceil(r.ms / 1000)} s.`);
      await esperar(r.ms, sinal);
      aviso('');
    }
    throw new ErroIA('cota', 'A cota gratuita de hoje acabou. O que já foi escrito está salvo; continue amanhã com o resto.');
  };
}
