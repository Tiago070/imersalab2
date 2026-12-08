/**
 * Regras do editor que não dependem da tela: criar, limpar, renomear e preparar a exportação.
 * JavaScript puro, testado em tests/editor.test.mjs.
 */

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

export function novoTour() {
  return {
    format: 'imersalab-tour',
    version: '1.0',
    tour: {
      id: 'meu-tour',
      title: 'Meu tour 360°',
      institution: 'Minha instituição',
      lang: 'pt-BR',
      startScene: '',
      credits: [],
    },
    categories: [{ id: 'geral', name: 'Geral', icon: 'landmark' }],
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
    a11y: { alt: `Foto 360° de ${titulo}` },
    hotspots: [],
  };
}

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
    if (['info', 'media', 'sensory-bridge'].includes(p.type)) p.card ??= { title: p.label, text: '' };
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
  for (const r of tour.routes ?? []) r.scenes = r.scenes.filter((id) => id !== sceneId);
}

const extensao = (nome, padrao = 'jpg') => {
  const e = String(nome).split('?')[0].split('.').pop().toLowerCase();
  return ['jpg', 'jpeg', 'png', 'webp'].includes(e) ? (e === 'jpeg' ? 'jpg' : e) : padrao;
};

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
    for (const h of s.hotspots ?? []) {
      if (ehLocal(h.card?.image)) h.card.image = levar(h.card.image, `${pasta}/${h.id}.${extensao(h.card.image)}`);
    }
  }
  return { tour, arquivos };
}

/** Caminhos "local:" que o migrar-r2 não sabe enviar (só fotos de cena, capas e imagens de cartão). */
export function locaisNaoSuportados(tour) {
  const ruins = [];
  const visitar = (v, caminho) => {
    if (ehLocal(v)) ruins.push(caminho);
    else if (Array.isArray(v)) v.forEach((x, i) => visitar(x, `${caminho}/${i}`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visitar(x, `${caminho}/${k}`);
  };
  visitar(tour, '');
  const ok = /^\/scenes\/\d+\/(media\/(src|thumb)|hotspots\/\d+\/card\/image)$/;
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
};
const campo = (k) => CAMPOS[k] ?? k;

/**
 * Converte um erro do Ajv numa frase em português e no lugar do tour a que ele se refere,
 * para o editor poder levar a pessoa direto ao campo.
 */
export function explicarErro(erro, tour) {
  const partes = erro.instancePath.split('/').slice(1);
  const lugar = { cena: null, ponto: null, onde: 'Tour' };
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
  }
  const ultimo = partes.at(-1);
  let msg;
  switch (erro.keyword) {
    case 'required':
      msg = `falta preencher ${campo(erro.params.missingProperty)}`;
      break;
    case 'pattern':
      msg = /icon/.test(ultimo)
        ? `ícone inválido (use um nome da lista ou até 2 letras)`
        : `${campo(ultimo)} só pode ter letras minúsculas sem acento, números e hífens`;
      break;
    case 'minLength':
      msg = `${campo(ultimo)} não pode ficar vazio`;
      break;
    case 'minItems':
      msg = ultimo === 'scenes' ? 'o tour precisa de pelo menos uma cena' : `${campo(ultimo)} precisa de pelo menos um item`;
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

/**
 * O que mudou de um tour para outro, em termos que a pessoa reconhece (cenas e pontos).
 * @returns {{ tour: string[], novas: string[], removidas: string[], alteradas: Array<{titulo: string, itens: string[]}>, total: number }}
 */
export function compararTours(antes, depois) {
  const a = limpar(structuredClone(antes));
  const d = limpar(structuredClone(depois));
  const r = { tour: [], novas: [], removidas: [], alteradas: [], total: 0 };
  for (const k of new Set([...Object.keys(a.tour ?? {}), ...Object.keys(d.tour ?? {})])) {
    if (!igual(a.tour?.[k], d.tour?.[k])) r.tour.push(k === 'startScene' ? 'cena inicial' : k === 'title' ? 'título do tour' : k);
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
