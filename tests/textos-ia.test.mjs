import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novoTour, novaCena, mudarTitulo, mudarAudiodescricao, tituloDeCamera, textosQueFaltam, aplicarRascunhoIA, proximaSemRevisao, proximosPassos } from '../src/editor/modelo.js';
import { interpretarErro, lerResposta, montarPedido, abrirSessaoIA, MODELOS } from '../src/shared/gemini.js';

const rascunho = { resumo: 'Resumo da IA.', alt: 'Alternativo da IA.', audiodescricao: 'Descrição da IA.' };
const cena = (titulo = 'Sala') => novaCena(novoTour(), { titulo, src: 'x.jpg' });

test('nome de arquivo de câmera é reconhecido, nome de lugar não', () => {
  for (const t of ['IMG 1234', 'DSC00012', 'R0010234', 'Foto 3', '20261223 101112', 'PXL 20261223', 'Nova cena', '', 'WhatsApp Image 2026 12 23 at 10.11.12']) assert.ok(tituloDeCamera(t), t);
  for (const t of ['Sala 2', 'Bloco C', 'Biblioteca central', 'Fachada', 'Laboratório 101', 'Foto da entrada']) assert.ok(!tituloDeCamera(t), t);
});

test('a IA só preenche o que está em branco e nunca entra como revisada', () => {
  const c = cena();
  assert.deepEqual(textosQueFaltam(c), ['resumo', 'alt', 'audiodescricao']);
  c.summary = 'Escrito por mim.';
  assert.deepEqual(aplicarRascunhoIA(c, rascunho), ['alt', 'audiodescricao']);
  assert.equal(c.summary, 'Escrito por mim.');
  assert.deepEqual(c.a11y.audioDescription, { text: 'Descrição da IA.', reviewed: false, source: 'ai' });

  mudarAudiodescricao(c, 'Minha descrição.');
  c.a11y.audioDescription.reviewed = true;
  assert.deepEqual(aplicarRascunhoIA(c, rascunho), []);
  assert.ok(c.a11y.audioDescription.reviewed, 'sem nada a preencher, a revisão continua valendo');
  c.a11y.alt = '';
  aplicarRascunhoIA(c, rascunho);
  assert.equal(c.a11y.audioDescription.text, 'Minha descrição.');
  assert.equal(c.a11y.audioDescription.reviewed, false, 'entrou texto de IA: precisa revisar de novo');

  aplicarRascunhoIA(c, rascunho, { substituir: true });
  assert.equal(c.a11y.audioDescription.text, 'Descrição da IA.');
  assert.equal(c.summary, 'Escrito por mim.');
});

test('mudar título ou descrição tira a voz gerada; o alternativo provisório acompanha o título', () => {
  const c = cena('IMG 1');
  c.a11y.audioDescription = { text: 'a', reviewed: true, source: 'ai', audio: 'audiodescricao/x.mp3' };
  assert.ok(mudarTitulo(c, 'Biblioteca'));
  assert.equal(c.a11y.alt, 'Foto 360° de Biblioteca');
  assert.equal(c.a11y.audioDescription.audio, undefined);
  c.a11y.alt = 'Estantes altas.';
  mudarTitulo(c, 'Acervo');
  assert.equal(c.a11y.alt, 'Estantes altas.');
});

test('a fila segue para a próxima pendente, dá a volta e termina', () => {
  const cenas = ['a', 'b', 'c'].map((id) => ({ id, a11y: { audioDescription: { text: 'x', reviewed: id === 'b' } } }));
  assert.equal(proximaSemRevisao(cenas, 'a').id, 'c');
  assert.equal(proximaSemRevisao(cenas, 'c').id, 'a');
  assert.equal(proximaSemRevisao(cenas, null).id, 'a');
  cenas[2].a11y.audioDescription.reviewed = true;
  assert.equal(proximaSemRevisao(cenas, 'a'), null);
});

test('cada próximo passo pendente diz que tarefa abrir', () => {
  const t = novoTour();
  assert.ok(proximosPassos(t).slice(0, 4).every((p) => p.ir.fotos));
  t.scenes.push(novaCena(t, { titulo: 'Entrada', src: 'a.jpg' }), novaCena(t, { titulo: 'Sala', src: 'b.jpg' }));
  t.tour.startScene = 'entrada';
  const ir = Object.fromEntries(proximosPassos(t).map((p) => [p.id, p.ir]));
  assert.deepEqual(ir.ligar, { ligar: 'sala' });
  assert.deepEqual(ir.descrever, { descrever: true });
  assert.deepEqual(ir.revisar, { revisar: true });
});

const cota = (quotaId, retryDelay) => ({ error: { details: [{ violations: [{ quotaId }] }, ...(retryDelay ? [{ retryDelay }] : [])] } });

test('erros do Gemini: chave para tudo, minuto espera, dia troca de modelo', () => {
  assert.equal(interpretarErro(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }).erro.tipo, 'chave');
  assert.equal(interpretarErro(403, null).erro.tipo, 'chave');
  assert.deepEqual(interpretarErro(429, cota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '12.5s')), { acao: 'esperar', ms: 13500 });
  assert.deepEqual(interpretarErro(429, cota('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '12s')), { acao: 'outro-modelo' });
  assert.equal(interpretarErro(404, null).acao, 'outro-modelo');
  assert.equal(interpretarErro(503, null).acao, 'esperar');
  assert.equal(interpretarErro(400, { error: { message: 'x' } }).erro.tipo, 'resposta');
});

const resposta = (obj, extra = {}) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'pensando', thought: true }, { text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] }, ...extra }] });

test('resposta do Gemini é limpa e o que vier fora do combinado é recusado', () => {
  const r = lerResposta(resposta({ ...rascunho, audiodescricao: 'Sala ampla — com  luz.', alertas: ['pessoas', 'inventado'], duvidas: ['a', '', 'b', 'c', 'd'] }));
  assert.equal(r.audiodescricao, 'Sala ampla, com luz.');
  assert.deepEqual(r.alertas, ['pessoas']);
  assert.deepEqual(r.duvidas, ['a', 'b', 'c']);
  assert.throws(() => lerResposta(resposta('{"resumo": "cort', { finishReason: 'MAX_TOKENS' })), { tipo: 'resposta' });
  assert.throws(() => lerResposta({ promptFeedback: { blockReason: 'SAFETY' } }), { tipo: 'recusa' });
  assert.throws(() => lerResposta(resposta({ resumo: 'só isto' })), { tipo: 'resposta' });
});

test('o pedido leva as vistas com a direção e só o contexto do tour', () => {
  const p = montarPedido({ local: 'Sala', tour: 'Museu', sobre: '' }, [{ direcao: 'à frente', base64: 'AA' }]);
  const { parts } = p.contents[0];
  assert.equal(parts[0].text, 'Local: Sala\nTour: Museu');
  assert.deepEqual(parts.slice(1), [{ text: 'Direção: à frente' }, { inlineData: { mimeType: 'image/jpeg', data: 'AA' } }]);
});

test('sessão: acabou a cota do dia num modelo, passa ao seguinte; acabou em todos, avisa', async (t) => {
  const pedidos = [];
  let semCota = 1;
  t.mock.method(globalThis, 'fetch', async (url) => {
    pedidos.push(url.split('/').pop().split(':')[0]);
    return pedidos.length <= semCota ? Response.json(cota('RequestsPerDay'), { status: 429 }) : Response.json(resposta({ ...rascunho, alertas: [], duvidas: [] }));
  });
  const descrever = abrirSessaoIA('k', { intervalo: 0 });
  await descrever({ local: 'A', tour: 'T' }, []);
  await descrever({ local: 'B', tour: 'T' }, []);
  assert.deepEqual(pedidos, [MODELOS[0], MODELOS[1], MODELOS[1]], 'não insiste no modelo sem cota');
  semCota = Infinity;
  await assert.rejects(descrever({ local: 'C', tour: 'T' }, []), { tipo: 'cota' });
});

test('sessão: cancelar interrompe a espera', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(cota('RequestsPerMinute', '50s'), { status: 429 }));
  const c = new AbortController();
  const p = abrirSessaoIA('k', { intervalo: 0, sinal: c.signal })({ local: 'A', tour: 'T' }, []);
  setTimeout(() => c.abort(new Error('parou')), 20);
  await assert.rejects(p, /parou/);
});
