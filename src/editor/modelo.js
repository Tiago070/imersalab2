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
