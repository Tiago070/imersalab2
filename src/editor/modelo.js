/**
 * Regras do editor que não dependem da tela: criar, limpar, renomear e preparar a exportação.
 * JavaScript puro, testado em tests/editor.test.mjs.
 */
import { contar } from '../shared/texto.js';

const LOCAL = 'local:';
const ehLocal = (v) => typeof v === 'string' && v.startsWith(LOCAL);

/** "Laboratório de Química 2" -> "laboratorio-de-quimica-2" */
export function slugify(texto) {
  const s = String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return s || 'item';
}

/** Id livre a partir de uma base: "cena", "cena-2", "cena-3"... */
export function idLivre(base, usados) {
  const set = usados instanceof Set ? usados : new Set(usados);
  const b = slugify(base);
  if (!set.has(b)) return b;
  for (let i = 2; ; i++) if (!set.has(`${b}-${i}`)) return `${b}-${i}`;
}

export function novoTour({ id = 'meu-tour', titulo = 'Meu tour 360°', instituicao = 'Minha instituição' } = {}) {
  return {
    format: 'imersalab-tour',
    version: '1.1',
    tour: {
      id,
      title: titulo,
      institution: instituicao,
      lang: 'pt-BR',
      startScene: '',
      credits: [],
    },
    categories: [{ id: 'ambientes', name: 'Ambientes', icon: 'landmark' }],
    scenes: [],
  };
}

export function novaCena(tour, { titulo = 'Nova cena', src = '' } = {}) {
  const id = idLivre(titulo, tour.scenes.map((s) => s.id));
  return {
    id,
    title: titulo,
    category: tour.categories[0]?.id ?? 'geral',
    media: { type: 'photo360', src },
    a11y: { alt: altPadrao(titulo) },
    hotspots: [],
  };
}

/** Texto alternativo provisório, que só repete o título. */
const altPadrao = (titulo) => `Foto 360° de ${titulo}`;

export function novoPonto(cena, { tipo = 'navigation', yaw = 0, pitch = 0, destino = '' } = {}) {
  const base = tipo === 'navigation' ? 'ir-para' : 'info';
  const p = {
    id: idLivre(base, (cena.hotspots ?? []).map((h) => h.id)),
    type: tipo,
    position: { yaw: arred(yaw), pitch: arred(pitch) },
    label: tipo === 'navigation' ? 'Ir para…' : 'Informação',
    a11y: {},
  };
  if (tipo === 'navigation') p.target = destino;
  else p.card = { title: p.label, text: '' };
  return p;
}

/** Ao trocar o tipo de um ponto, cria ou remove os campos que o schema exige. */
export function ajustarTipo(p) {
  if (p.type === 'navigation') {
    p.target ??= '';
  } else {
    delete p.target;
    if (['info', 'media', 'sound', 'sensory-bridge'].includes(p.type)) p.card ??= { title: p.label, text: '' };
  }
  return p;
}

export const arred = (n) => Math.round(Number(n) * 10) / 10;

/** Ângulo em graus para o intervalo -180..180 do schema. */
export const normalizarYaw = (graus) => arred(((((graus + 180) % 360) + 360) % 360) - 180);

/**
 * Remove o que o formulário deixou vazio (textos "", objetos sem nada), para o tour.json
 * sair enxuto e o schema não reclamar de campos opcionais em branco.
 * Listas são mantidas (hotspots: [] é válido e útil).
 */
export function limpar(valor) {
  if (Array.isArray(valor)) return valor.map(limpar).filter((v) => v !== undefined);
  if (valor && typeof valor === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(valor)) {
      const l = limpar(v);
      if (l === undefined) continue;
      if (l && typeof l === 'object' && !Array.isArray(l) && Object.keys(l).length === 0) continue;
      out[k] = l;
    }
    return out;
  }
  if (typeof valor === 'string' && valor.trim() === '') return undefined;
  if (typeof valor === 'number' && Number.isNaN(valor)) return undefined;
  return valor;
}

/** Troca o id de uma cena e atualiza tudo que aponta para ela. */
export function renomearCena(tour, antigo, novo) {
  if (antigo === novo) return;
  for (const s of tour.scenes) {
    if (s.id === antigo) s.id = novo;
    for (const h of s.hotspots ?? []) if (h.target === antigo) h.target = novo;
  }
  if (tour.tour.startScene === antigo) tour.tour.startScene = novo;
  for (const r of tour.routes ?? []) {
    r.scenes = r.scenes.map((id) => (id === antigo ? novo : id));
    for (const q of r.questions ?? []) if (q.scene === antigo) q.scene = novo;
  }
}

/** Pontos de outras cenas que levam à cena indicada. */
export function pontosQueLevamA(tour, sceneId) {
  const lista = [];
  for (const s of tour.scenes) for (const h of s.hotspots ?? []) if (h.target === sceneId) lista.push({ cena: s, ponto: h });
  return lista;
}

/** Remove uma cena e os pontos de navegação que levavam a ela. */
export function removerCena(tour, sceneId) {
  tour.scenes = tour.scenes.filter((s) => s.id !== sceneId);
  for (const s of tour.scenes) s.hotspots = (s.hotspots ?? []).filter((h) => h.target !== sceneId);
  if (tour.tour.startScene === sceneId) tour.tour.startScene = tour.scenes[0]?.id ?? '';
  for (const r of tour.routes ?? []) removerParada(r, sceneId);
}

// ------------------------------------------------------------------ roteiros

export function novoRoteiro(tour, { titulo = 'Novo roteiro' } = {}) {
  return { id: idLivre(titulo, (tour.routes ?? []).map((r) => r.id)), title: titulo, description: '', scenes: [] };
}

/** Tira uma cena do roteiro, com as perguntas ligadas a ela (o schema não aceita pergunta solta). */
export function removerParada(roteiro, sceneId) {
  roteiro.scenes = roteiro.scenes.filter((id) => id !== sceneId);
  if (roteiro.questions) roteiro.questions = roteiro.questions.filter((q) => q.scene !== sceneId);
}

/** Move o item da posição i para i + delta, se couber. */
export function moverItem(lista, i, delta) {
  const j = i + delta;
  if (i < 0 || j < 0 || i >= lista.length || j >= lista.length) return false;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return true;
}

// ------------------------------------------------------------------ próximos passos

/** Cenas a que ninguém chega andando pelos pontos a partir da cena inicial. */
export function cenasIsoladas(tour) {
  const porId = new Map(tour.scenes.map((s) => [s.id, s]));
  const vistas = new Set();
  const fila = [tour.tour.startScene];
  while (fila.length) {
    const s = porId.get(fila.pop());
    if (!s || vistas.has(s.id)) continue;
    vistas.add(s.id);
    for (const h of s.hotspots ?? []) if (h.type === 'navigation' && h.target) fila.push(h.target);
  }
  return tour.scenes.filter((s) => !vistas.has(s.id));
}

/**
 * O que falta para o tour ficar pronto, na ordem em que faz sentido fazer.
 * `ir` diz ao editor que tarefa abrir: uma aba (com cena e campo), escolher fotos, ligar uma cena,
 * escrever descrições, revisar ou publicar.
 */
export function proximosPassos(tour, base = null, ondePublicar = 'Abre um pull request no GitHub') {
  const n = tour.scenes.length;
  const semFoto = tour.scenes.filter((s) => !s.media.src);
  const isoladas = n ? cenasIsoladas(tour) : [];
  const semAD = tour.scenes.filter((s) => !s.a11y?.audioDescription?.text?.trim());
  const semRevisao = tour.scenes.filter((s) => !s.a11y?.audioDescription?.reviewed);
  const roteiros = (tour.routes ?? []).filter((r) => r.scenes.length);
  const passo = (id, texto, feito, detalhe, ir) => ({ id, texto, feito, detalhe: feito ? '' : detalhe, ir });
  return [
    passo('fotos', 'Adicionar as fotos 360°', n > 0 && !semFoto.length, semFoto.length ? `${contar(semFoto.length, 'cena', 'cenas')} sem foto` : 'Cada foto vira uma cena', n ? { aba: 'cena', cena: semFoto[0]?.id, foco: 'foto' } : { fotos: true }),
    passo('ligar', 'Ligar as cenas com pontos', n > 0 && !isoladas.length, n ? `Sem caminho até: ${isoladas.slice(0, 3).map((s) => s.title).join(', ')}${isoladas.length > 3 ? '…' : ''}` : 'Depois das fotos', isoladas.length ? { ligar: isoladas[0].id } : n ? { aba: 'cena', cena: tour.tour.startScene || undefined } : { fotos: true }),
    passo('descrever', 'Escrever as descrições', n > 0 && !semAD.length, n ? `${semAD.length} sem audiodescrição; a IA pode rascunhar` : 'Depois das fotos', n ? { descrever: true } : { fotos: true }),
    passo('revisar', 'Revisar as descrições', n > 0 && !semRevisao.length, n ? `${semRevisao.length} sem revisão humana` : 'Depois das fotos', n ? { revisar: true } : { fotos: true }),
    passo('pagina', 'Personalizar a página do tour', Boolean(tour.tour.page?.intro?.trim()), 'Frase de abertura, logo e cores', { aba: 'pagina', foco: 'pg-intro' }),
    passo('roteiro', 'Montar um roteiro (opcional)', roteiros.length > 0, 'Um percurso guiado, parada por parada', { aba: 'roteiros' }),
    passo('publicar', 'Publicar', Boolean(base?.sha || base?.publicado), ondePublicar, { publicar: true }),
  ];
}

// ------------------------------------------------------------------ textos e revisão

/** Muda o título de uma cena; o texto alternativo provisório acompanha e a voz com o título antigo sai. */
export function mudarTitulo(cena, titulo) {
  if (cena.a11y?.alt === altPadrao(cena.title)) cena.a11y.alt = altPadrao(titulo);
  cena.title = titulo;
  return retirarVozDesatualizada(cena);
}

/** Muda a audiodescrição: precisa de nova revisão humana, e a voz com o texto antigo sai. */
export function mudarAudiodescricao(cena, texto) {
  cena.a11y ??= {};
  cena.a11y.audioDescription ??= { text: '', reviewed: false, source: 'human' };
  cena.a11y.audioDescription.text = texto;
  cena.a11y.audioDescription.reviewed = false;
  return retirarVozDesatualizada(cena);
}

export const semRevisaoHumana = (cena) => !cena.a11y?.audioDescription?.reviewed;

/** A próxima cena sem revisão depois da atual, dando a volta na lista; null se só restar a atual ou nenhuma. */
export function proximaSemRevisao(cenas, atualId) {
  const i = cenas.findIndex((s) => s.id === atualId);
  const ordem = [...cenas.slice(i + 1), ...cenas.slice(0, Math.max(i, 0))];
  return ordem.find(semRevisaoHumana) ?? null;
}

const PALAVRAS_DE_CAMERA = /^(\d+|(img|dsc[a-z]?|dscn|pano|gs|gsa[a-z]|gopr|r|sam|pxl|mvimg|insta|vid)\d*|image|imagem|foto|photo|pic|cena|nova|whatsapp|at|am|pm|mp|equirectangular|copia|copy|[a-f0-9]{8,})$/i;

/** Título que veio do arquivo da câmera ("IMG 1234", "Foto 3") e não diz que lugar é. */
export const tituloDeCamera = (titulo) => {
  const palavras = String(titulo ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-zA-Z0-9]+/).filter(Boolean);
  return palavras.every((p) => PALAVRAS_DE_CAMERA.test(p));
};

/** Que textos da cena ainda estão em branco (o alternativo provisório conta como em branco). */
export function textosQueFaltam(cena) {
  const falta = [];
  if (!cena.summary?.trim()) falta.push('resumo');
  if (!cena.a11y?.alt?.trim() || cena.a11y.alt === altPadrao(cena.title)) falta.push('alt');
  if (!cena.a11y?.audioDescription?.text?.trim()) falta.push('audiodescricao');
  return falta;
}

/**
 * Põe na cena o rascunho da IA { resumo, alt, audiodescricao }. Só preenche o que está em branco;
 * com `substituir`, troca também a audiodescrição e o texto alternativo, nunca o resumo já escrito.
 * O que a IA escreve entra sempre como não revisado. Devolve os campos preenchidos.
 */
export function aplicarRascunhoIA(cena, r, { substituir = false } = {}) {
  const alvo = new Set(textosQueFaltam(cena));
  if (substituir) ['alt', 'audiodescricao'].forEach((c) => alvo.add(c));
  const feitos = [...alvo].filter((c) => r[c]?.trim());
  if (!feitos.length) return feitos;
  if (feitos.includes('resumo')) cena.summary = r.resumo.trim();
  cena.a11y ??= {};
  if (feitos.includes('alt')) cena.a11y.alt = r.alt.trim();
  if (feitos.includes('audiodescricao')) {
    mudarAudiodescricao(cena, r.audiodescricao.trim());
    cena.a11y.audioDescription.source = 'ai';
  } else if (cena.a11y.audioDescription) cena.a11y.audioDescription.reviewed = false;
  return feitos;
}

/** Formatos aceitos, com o tipo que o servidor precisa declarar. */
export const TIPOS_DE_AUDIO = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };
const TIPOS = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', ...TIPOS_DE_AUDIO };

/** Extensão normalizada de um arquivo; o que não for conhecido é tratado como JPEG. */
export const extensao = (nome) => {
  const e = String(nome).split('?')[0].split('.').pop().toLowerCase();
  return Object.hasOwn(TIPOS, e) ? e : 'jpg';
};
export const tipoDoArquivo = (nome) => TIPOS[extensao(nome)];

/**
 * Campos de mídia que vão ao R2 como estão, sem gerar versões menores (a foto 360° e a capa da cena são à parte).
 * Um lugar só para a contagem, o envio, o pacote .zip e o scripts/migrar-r2.mjs.
 * @returns {Array<{ dono: object, campo: string, destino: string, nome: string }>}
 *   destino = caminho dentro da pasta do tour, sem extensão; nome = como chamar o arquivo para a pessoa.
 */
export function midiasAvulsas(tour) {
  const lista = [];
  const incluir = (dono, campo, destino, nome) => dono?.[campo] && lista.push({ dono, campo, destino, nome });
  incluir(tour.tour, 'logo', 'pagina/logo', 'logo');
  incluir(tour.tour.page, 'cover', 'pagina/capa', 'capa da página');
  for (const s of tour.scenes) {
    const pasta = `cenas/${s.id}`;
    incluir(s.a11y?.audioDescription, 'audio', `${pasta}/audiodescricao`, `audiodescrição de "${s.title}"`);
    incluir(s.ambientSound, 'src', `${pasta}/som`, `som de "${s.title}"`);
    for (const h of s.hotspots ?? []) {
      incluir(h.card, 'image', `${pasta}/${h.id}`, `imagem do ponto "${h.label}"`);
      incluir(h.card, 'audio', `${pasta}/${h.id}`, `áudio do ponto "${h.label}"`);
    }
  }
  return lista;
}

/**
 * A voz gerada pelo projeto (audiodescricao/<cena>.mp3, na pasta do tour) lê o título e a descrição.
 * Quando um deles muda, ela diria o texto antigo: sai, e o player usa a voz do aparelho até regravar.
 * Gravações enviadas por quem edita ficam; só a pessoa sabe se ainda servem.
 */
export function retirarVozDesatualizada(cena) {
  const ad = cena.a11y?.audioDescription;
  if (!ad?.audio?.startsWith('audiodescricao/')) return false;
  delete ad.audio;
  return true;
}

/**
 * Prepara o pacote de exportação: o tour limpo, com cada foto nova apontando para o caminho
 * em que o scripts/migrar-r2.mjs vai procurá-la (midia/<tour>/cenas/<cena>/...).
 *
 * @returns {{ tour: object, arquivos: Array<{ caminho: string, chave: string }> }}
 *   caminho = onde o arquivo entra no .zip; chave = de onde vem no rascunho do navegador.
 */
export function prepararExportacao(tourEditado) {
  const tour = limpar(structuredClone(tourEditado));
  const id = tour.tour.id;
  const arquivos = [];
  const levar = (chave, relativo) => {
    arquivos.push({ caminho: `midia/${id}/${relativo}`, chave });
    return `${LOCAL}${relativo}`;
  };
  for (const s of tour.scenes) {
    const pasta = `cenas/${s.id}`;
    if (ehLocal(s.media.src)) s.media.src = levar(s.media.src, `${pasta}/360.jpg`);
    if (ehLocal(s.media.thumb)) s.media.thumb = levar(s.media.thumb, `${pasta}/capa-original`);
  }
  for (const { dono, campo, destino } of midiasAvulsas(tour)) {
    if (ehLocal(dono[campo])) dono[campo] = levar(dono[campo], `${destino}.${extensao(dono[campo])}`);
  }
  return { tour, arquivos };
}

/** Caminhos "local:" que o migrar-r2 não sabe enviar (hoje, só o vídeo de cartão). */
export function locaisNaoSuportados(tour) {
  const ruins = [];
  const visitar = (v, caminho) => {
    if (ehLocal(v)) ruins.push(caminho);
    else if (Array.isArray(v)) v.forEach((x, i) => visitar(x, `${caminho}/${i}`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visitar(x, `${caminho}/${k}`);
  };
  visitar(tour, '');
  const ok = /^\/(tour\/(logo|page\/cover)|scenes\/\d+\/(media\/(src|thumb)|ambientSound\/src|a11y\/audioDescription\/audio|hotspots\/\d+\/card\/(image|audio)))$/;
  return ruins.filter((c) => !ok.test(c));
}

// ------------------------------------------------------------------ mensagens de validação

const CAMPOS = {
  id: 'identificador',
  title: 'título',
  label: 'rótulo',
  name: 'nome',
  institution: 'instituição',
  lang: 'idioma',
  startScene: 'cena inicial',
  category: 'categoria',
  src: 'foto 360°',
  target: 'destino',
  card: 'cartão',
  text: 'texto',
  icon: 'ícone',
  href: 'endereço do link',
  scenes: 'paradas',
  color: 'cor principal',
  accent: 'cor de destaque',
  website: 'site da instituição',
};
const campo = (k) => CAMPOS[k] ?? k;

/**
 * Converte um erro do Ajv numa frase em português e no lugar do tour a que ele se refere,
 * para o editor poder levar a pessoa direto ao campo.
 */
export function explicarErro(erro, tour) {
  const partes = erro.instancePath.split('/').slice(1);
  const lugar = { cena: null, ponto: null, aba: 'tour', onde: 'Tour' };
  if (partes[0] === 'scenes') {
    const s = tour.scenes?.[Number(partes[1])];
    lugar.cena = s?.id ?? null;
    lugar.onde = `Cena "${s?.title || s?.id || partes[1]}"`;
    if (partes[2] === 'hotspots') {
      const h = s?.hotspots?.[Number(partes[3])];
      lugar.ponto = h?.id ?? null;
      lugar.onde += `, ponto "${h?.label || h?.id || partes[3]}"`;
    }
  } else if (partes[0] === 'categories') {
    lugar.onde = 'Categorias';
  } else if (partes[0] === 'routes') {
    const r = tour.routes?.[Number(partes[1])];
    lugar.aba = 'roteiros';
    lugar.onde = `Roteiro "${r?.title || r?.id || partes[1]}"`;
  } else if (partes[0] === 'tour' && ['brand', 'page', 'logo'].includes(partes[1])) {
    lugar.aba = 'pagina';
    lugar.onde = 'Página do tour';
  }
  const ultimo = partes.at(-1);
  let msg;
  switch (erro.keyword) {
    case 'required':
      msg = `falta preencher ${campo(erro.params.missingProperty)}`;
      break;
    case 'pattern':
      msg = ['color', 'accent'].includes(ultimo)
        ? `${campo(ultimo)} precisa estar no formato #1e3a8a`
        : ultimo === 'website'
        ? `${campo(ultimo)} precisa começar com https://`
        : ultimo === 'href'
        ? `${campo(ultimo)} precisa começar com https://, mailto: ou tel:`
        : /icon/.test(ultimo)
        ? `ícone inválido (use um nome da lista ou até 2 letras)`
        : `${campo(ultimo)} só pode ter letras minúsculas sem acento, números e hífens`;
      break;
    case 'minLength':
      msg = `${campo(ultimo)} não pode ficar vazio`;
      break;
    case 'minItems':
      msg = ultimo === 'scenes' && partes.length === 1 ? 'o tour precisa de pelo menos uma cena' : ultimo === 'scenes' ? 'paradas: escolha pelo menos uma' : `${campo(ultimo)} precisa de pelo menos um item`;
      break;
    case 'minimum':
    case 'maximum':
      msg = `${campo(ultimo)} fora do intervalo (${erro.message})`;
      break;
    case 'enum':
      msg = `${campo(ultimo)} com valor não permitido`;
      break;
    case 'additionalProperties':
      msg = `campo desconhecido "${erro.params.additionalProperty}"`;
      break;
    case 'if':
      return null; // repete o erro de "required" que vem junto
    default:
      msg = `${campo(ultimo)}: ${erro.message}`;
  }
  return { ...lugar, texto: `${lugar.onde}: ${msg}.` };
}

/**
 * Garante os objetos que os formulários editam diretamente (a11y, hotspots, créditos...).
 * Os que ficarem vazios somem na exportação (ver limpar).
 */
export function prepararParaEdicao(tour) {
  tour.tour.credits ??= [];
  tour.tour.brand ??= {};
  tour.tour.page ??= {};
  for (const s of tour.scenes) {
    s.hotspots ??= [];
    s.a11y ??= {};
    for (const h of s.hotspots) {
      h.a11y ??= {};
      h.position ??= { yaw: 0, pitch: 0 };
    }
  }
  return tour;
}

// ------------------------------------------------------------------ resumo das mudanças

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NOMES_CAMPOS = {
  title: 'título',
  category: 'categoria',
  summary: 'resumo',
  icon: 'ícone',
  media: 'foto',
  initialView: 'vista inicial',
  a11y: 'acessibilidade/audiodescrição',
  ambientSound: 'som ambiente',
  versions: 'linha do tempo',
  hidden: 'visibilidade no menu',
};

const NOMES_TOUR = {
  title: 'título do tour',
  subtitle: 'subtítulo',
  institution: 'instituição',
  startScene: 'cena inicial',
  credits: 'créditos',
  contentLicense: 'licença do conteúdo',
  contact: 'contato',
  brand: 'cores da marca',
  page: 'página do tour',
  lang: 'idioma',
};

/**
 * O que mudou de um tour para outro, em termos que a pessoa reconhece (cenas e pontos).
 * @returns {{ tour: string[], novas: string[], removidas: string[], alteradas: Array<{titulo: string, itens: string[]}>, total: number }}
 */
export function compararTours(antes, depois) {
  const a = limpar(structuredClone(antes));
  const d = limpar(structuredClone(depois));
  const r = { tour: [], novas: [], removidas: [], alteradas: [], total: 0 };
  for (const k of new Set([...Object.keys(a.tour ?? {}), ...Object.keys(d.tour ?? {})])) {
    if (!igual(a.tour?.[k], d.tour?.[k])) r.tour.push(NOMES_TOUR[k] ?? k);
  }
  if (!igual(a.categories, d.categories)) r.tour.push('categorias');
  if (!igual(a.routes, d.routes)) r.tour.push('roteiros');
  const porId = (t) => new Map(t.scenes.map((s) => [s.id, s]));
  const ma = porId(a);
  const md = porId(d);
  for (const [id, s] of md) if (!ma.has(id)) r.novas.push(s.title);
  for (const [id, s] of ma) if (!md.has(id)) r.removidas.push(s.title);
  for (const [id, sd] of md) {
    const sa = ma.get(id);
    if (!sa || igual(sa, sd)) continue;
    const itens = [];
    for (const k of new Set([...Object.keys(sa), ...Object.keys(sd)])) {
      if (k === 'hotspots' || igual(sa[k], sd[k])) continue;
      itens.push(NOMES_CAMPOS[k] ?? k);
    }
    const ha = new Map((sa.hotspots ?? []).map((h) => [h.id, h]));
    const hd = new Map((sd.hotspots ?? []).map((h) => [h.id, h]));
    for (const [hid, h] of hd) {
      if (!ha.has(hid)) itens.push(`ponto novo "${h.label}"`);
      else if (!igual(ha.get(hid), h)) {
        const so = igual({ ...ha.get(hid), position: 0 }, { ...h, position: 0 });
        itens.push(so ? `ponto "${h.label}" reposicionado` : `ponto "${h.label}" alterado`);
      }
    }
    for (const [hid, h] of ha) if (!hd.has(hid)) itens.push(`ponto "${h.label}" removido`);
    if (!igual(sa.hotspots?.map((h) => h.id), sd.hotspots?.map((h) => h.id)) && !itens.some((i) => i.startsWith('ponto'))) itens.push('ordem dos pontos');
    r.alteradas.push({ titulo: sd.title, itens });
  }
  r.total = r.tour.length + r.novas.length + r.removidas.length + r.alteradas.length;
  return r;
}

/** Resumo em texto (Markdown) para o PR. */
export function resumoEmTexto(c) {
  const linhas = [];
  if (c.tour.length) linhas.push(`- Tour: ${c.tour.join(', ')}`);
  for (const t of c.novas) linhas.push(`- Cena nova: ${t}`);
  for (const t of c.removidas) linhas.push(`- Cena removida: ${t}`);
  for (const x of c.alteradas) linhas.push(`- ${x.titulo}: ${x.itens.join('; ')}`);
  return linhas.join('\n');
}

/** Ponto de volta: na cena de destino, um ponto que leva de volta à cena de origem (atrás de quem chega). */
export function pontoDeVolta(origem, ponto, destino) {
  const p = novoPonto(destino, { tipo: 'navigation', yaw: normalizarYaw(ponto.position.yaw + 180), pitch: -10, destino: origem.id });
  p.id = idLivre(`ir-${origem.id}`, (destino.hotspots ?? []).map((h) => h.id));
  p.label = origem.title;
  return p;
}

export const temPontoPara = (cena, alvoId) => (cena?.hotspots ?? []).some((h) => h.type === 'navigation' && h.target === alvoId);
