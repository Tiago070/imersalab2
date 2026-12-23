/**
 * HTML da página de apresentação de um tour (tours/<id>/), a partir do tour.json.
 * O mesmo código gera a página no build (scripts/vite-tours.mjs) e a prévia do rascunho no
 * navegador (src/landing/tour.js): o que a pessoa vê no editor é o que vai ao ar.
 *
 * Todo texto do tour passa por esc() e todo endereço por url(): o conteúdo vem de quem edita.
 */
import { variaveisDaMarca } from './cores.js';

const MAX_CENAS_NA_PAGINA = 12; // até aqui a página mostra cada ambiente; acima disso, as áreas

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Só endereços http(s) ou blob: (fotos do rascunho); qualquer outra coisa vira vazio. */
export function url(v) {
  try {
    const u = new URL(String(v ?? ''));
    return ['http:', 'https:', 'blob:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}

const plural = (n, um, varios) => `<b>${n}</b> ${n === 1 ? um : varios}`;
const paragrafos = (t) =>
  String(t ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br />')}</p>`)
    .join('');

const LICENCAS = {
  'CC-BY-4.0': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/deed.pt_BR'],
  'CC-BY-SA-4.0': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt_BR'],
  'CC-BY-NC-4.0': ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/deed.pt_BR'],
};
function licenca(v) {
  if (!v) return '';
  const l = LICENCAS[v];
  return l ? `Fotos e textos: <a href="${l[1]}" rel="license">${l[0]}</a>` : `Fotos e textos: ${esc(v)}`;
}
function contato(v) {
  if (!v) return '';
  if (/^[^\s@<>"]+@[^\s@<>"]+$/.test(v)) return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  return url(v) ? `<a href="${esc(url(v))}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v);
}

/** Imagem de abertura: a escolhida ou a capa da cena inicial. */
export function capaDoTour(tour) {
  const inicial = tour.scenes.find((s) => s.id === tour.tour.startScene) ?? tour.scenes[0];
  return url(tour.tour.page?.cover) || url(inicial?.media.thumb) || url(tour.scenes.find((s) => s.media.thumb)?.media.thumb);
}

const descricao = ({ tour }) => tour.page?.intro || tour.subtitle || `Conheça ${tour.institution} em 360°, com áudio-guia e realidade virtual.`;

/** Conteúdo do <head> que muda de um tour para outro. */
export function cabecaDaPagina(tour) {
  const t = tour.tour;
  const capa = capaDoTour(tour);
  return [
    `<title>${esc(t.title)} | ${esc(t.institution)}</title>`,
    `<meta name="description" content="${esc(descricao(tour))}" />`,
    `<meta name="theme-color" content="${variaveisDaMarca(t.brand)['--azul']}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(t.title)}" />`,
    `<meta property="og:description" content="${esc(descricao(tour))}" />`,
    capa.startsWith('http') ? `<meta property="og:image" content="${esc(capa)}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ');
}

/** Variáveis CSS da página, prontas para um atributo style. */
export function estiloDaPagina(tour) {
  const capa = capaDoTour(tour);
  const vars = variaveisDaMarca(tour.tour.brand);
  // Aspas, parênteses e barra invertida já saem codificados de URL.href, menos ' ( ).
  if (capa) vars['--capa'] = `url("${capa.replace(/["'()\\]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}")`;
  return Object.entries(vars)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
}

function cartao({ href, capa, icone, titulo, sub }) {
  return `<li class="surge"><a class="area" href="${esc(href)}"><span class="area__img">${
    capa ? `<img src="${esc(capa)}" alt="" loading="lazy" />` : ''
  }${icone ? `<span class="area__icone"><span data-icon="${esc(icone)}" data-size="20"></span></span>` : ''}</span><span class="area__texto"><b>${esc(titulo)}</b><span>${sub}</span></span></a></li>`;
}

/**
 * Corpo da página.
 * @param {object} tour tour.json (na prévia, com as fotos "local:" já resolvidas)
 * @param {{ base: string, player?: (params?: object) => string }} opcoes base do site e endereço do player
 */
export function corpoDaPagina(tour, { base, player }) {
  const t = tour.tour;
  const pagina = t.page ?? {};
  const abrir = player ?? ((params = {}) => `${base}player/?${new URLSearchParams({ tour: t.id, ...params })}`);
  const link = (params) => esc(abrir(params));
  const visiveis = tour.scenes.filter((s) => !s.hidden);
  const rotas = (tour.routes ?? []).filter((r) => r.scenes.length);
  const porId = new Map(tour.scenes.map((s) => [s.id, s]));
  const nomeArea = new Map(tour.categories.map((c) => [c.id, c.name]));
  const areas = tour.categories
    .map((c) => ({ c, cenas: visiveis.filter((s) => s.category === c.id) }))
    .filter((a) => a.cenas.length);
  const mostrarCenas = visiveis.length <= MAX_CENAS_NA_PAGINA;
  const logo = url(t.logo);
  const site = url(pagina.website);

  const cartoes = mostrarCenas
    ? visiveis.map((s) =>
        cartao({ href: abrir({ scene: s.id }), capa: url(s.media.thumb), icone: s.icon ?? '', titulo: s.title, sub: areas.length > 1 ? esc(nomeArea.get(s.category)) : esc(s.summary ?? '') }))
    : areas.map(({ c, cenas }) =>
        cartao({ href: abrir({ scene: cenas[0].id }), capa: url(cenas.find((s) => s.media.thumb)?.media.thumb), icone: c.icon ?? '', titulo: c.name, sub: `${cenas.length} ${cenas.length === 1 ? 'ambiente' : 'ambientes'}` }));

  const secoes = [
    pagina.about && ['sobre', 'Sobre'],
    ['ambientes', 'Ambientes'],
    rotas.length && ['roteiros', 'Roteiros'],
    ['como-usar', 'Como usar'],
  ].filter(Boolean);

  const modo = (params, icone, nome, texto) =>
    `<li class="surge"><a class="modo" href="${link(params)}"><span class="icone-bolha"><span data-icon="${icone}"></span></span><b>${nome}</b><span>${texto}</span><span class="modo__ir">Abrir <span data-icon="chevron-right" data-size="16"></span></span></a></li>`;

  return `<header class="site-header">
      <div class="container site-header__barra">
        <a class="marca marca--tour" href="#topo" aria-label="${esc(t.institution)}, início da página">${
          logo ? `<img src="${esc(logo)}" alt="" height="46" />` : `<span class="marca__nome">${esc(t.institution)}</span>`
        }</a>
        <button type="button" class="icon-btn nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Abrir menu"><span data-icon="menu"></span></button>
        <nav id="site-nav" class="site-nav" aria-label="Seções do tour">
          <ul>
            ${secoes.map(([id, nome]) => `<li><a href="#${id}">${nome}</a></li>`).join('')}
            <li><a class="btn" href="${link()}">Iniciar tour</a></li>
          </ul>
        </nav>
      </div>
    </header>

    <main id="conteudo">
      <section class="hero-tour">
        <div class="hero-tour__fundo" aria-hidden="true"></div>
        <div class="container hero-tour__conteudo">
          <p class="rotulo">${esc(t.institution)}</p>
          <h1>${esc(t.title)}</h1>
          <p class="hero-tour__sub">${esc(descricao(tour))}</p>
          <div class="hero-tour__acoes">
            <a class="btn btn--grande" href="${link()}"><span data-icon="compass"></span>Iniciar o tour</a>
            <a class="btn btn--grande btn--sec" href="${link({ mode: 'audio' })}"><span data-icon="headphones"></span>Com áudio-guia</a>
            <a class="btn btn--grande btn--sec js-baixar" href="#baixar" hidden><span data-icon="download"></span>Baixar para usar sem internet</a>
          </div>
          <ul class="hero-tour__dados" aria-label="O tour em números">
            <li>${plural(tour.scenes.length, 'ambiente em 360°', 'ambientes em 360°')}</li>
            ${areas.length > 1 ? `<li>${plural(areas.length, 'área', 'áreas')}</li>` : ''}
            ${rotas.length ? `<li>${plural(rotas.length, 'roteiro guiado', 'roteiros guiados')}</li>` : ''}
          </ul>
        </div>
      </section>
      ${
        pagina.about
          ? `<section id="sobre" class="secao"><div class="container"><div class="secao__cabeca"><p class="rotulo">Sobre</p><h2>${esc(pagina.aboutTitle || t.institution)}</h2></div><div class="sobre-tour">${paragrafos(pagina.about)}${
              site ? `<p><a href="${esc(site)}" target="_blank" rel="noopener">Visitar o site</a></p>` : ''
            }</div></div></section>`
          : ''
      }
      <section id="ambientes" class="secao secao--suave">
        <div class="container">
          <div class="secao__cabeca"><p class="rotulo">${mostrarCenas ? 'Ambientes' : 'Áreas'}</p><h2>Vá direto ao que interessa</h2></div>
          <ul class="grade grade--4 areas">${cartoes.join('')}</ul>
        </div>
      </section>
      ${
        rotas.length
          ? `<section id="roteiros" class="secao"><div class="container"><div class="secao__cabeca"><p class="rotulo">Roteiros guiados</p><h2>Percursos prontos</h2><p>Siga parada por parada com o botão "Próxima parada".</p></div><ul class="grade grade--3 roteiros">${rotas
              .map(
                (r) =>
                  `<li class="surge"><a class="roteiro-card" href="${link({ route: r.id })}"><span class="roteiro-card__num">${r.scenes.length}<small> ${r.scenes.length === 1 ? 'parada' : 'paradas'}</small></span><span class="roteiro-card__texto"><b>${esc(r.title)}</b><span class="roteiro-card__desc">${esc(r.description)}</span><span class="roteiro-card__meta">Começa em ${esc(porId.get(r.scenes[0])?.title)}</span></span></a></li>`,
              )
              .join('')}</ul></div></section>`
          : ''
      }
      <section id="como-usar" class="secao${rotas.length ? ' secao--suave' : ''}">
        <div class="container">
          <div class="secao__cabeca"><p class="rotulo">Como usar</p><h2>Escolha como explorar</h2><p>Todos os modos dão acesso aos mesmos ambientes.</p></div>
          <ul class="grade grade--4 modos">
            ${modo({}, 'eye', 'Visual', 'Arraste para olhar em volta e toque nos ícones para mudar de ambiente.')}
            ${modo({ mode: 'audio' }, 'headphones', 'Áudio-guia', 'Uma voz descreve cada ambiente e um sinal indica de que lado estão as saídas. Use fones.')}
            ${modo({ mode: 'conforto' }, 'moon', 'Conforto', 'Sem animações nem transições, para quem sente enjoo ou prefere menos movimento.')}
            <li class="surge"><div class="modo modo--info"><span class="icone-bolha icone-bolha--azul"><span data-icon="glasses"></span></span><b>Realidade virtual</b><span>No navegador do óculos (como o Meta Quest), abra o tour e toque em VR.</span></div></li>
          </ul>
          <section id="baixar" class="baixar" aria-labelledby="offline-titulo" hidden>
            <span class="icone-bolha"><span data-icon="download"></span></span>
            <div class="baixar__texto">
              <h3 id="offline-titulo">Baixe para visitar sem internet</h3>
              <p id="offline-texto" role="status">O tour fica guardado neste aparelho e abre mesmo sem sinal.</p>
              <progress id="offline-barra" aria-label="Progresso do download" hidden></progress>
            </div>
            <div class="baixar__acoes">
              <button type="button" class="btn" id="offline-baixar" hidden></button>
              <button type="button" class="btn btn--sec" id="offline-cancelar" hidden>Cancelar</button>
              <button type="button" class="btn btn--sec" id="offline-apagar" hidden>Apagar deste aparelho</button>
            </div>
          </section>
        </div>
      </section>
      <section class="secao secao--cta">
        <div class="container cta"><div><h2>Pronto para explorar?</h2></div><a class="btn btn--grande" href="${link()}"><span data-icon="compass"></span>Iniciar o tour</a></div>
      </section>
    </main>

    <footer class="rodape rodape--tour">
      <div class="container">
        <div class="rodape__tour">
          <div>
            <h2>${esc(t.institution)}</h2>
            <ul>
              ${site ? `<li><a href="${esc(site)}" target="_blank" rel="noopener">Site da instituição</a></li>` : ''}
              ${t.contact ? `<li>${contato(t.contact)}</li>` : ''}
            </ul>
          </div>
          ${(t.credits ?? []).length ? `<div><h2>Créditos</h2><ul>${t.credits.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
        </div>
        <div class="rodape__base"><span>${[licenca(t.contentLicense), `Feito com <a href="${esc(base)}">ImersaLab</a>, plataforma aberta de tours 360° acessíveis`, `<a href="${esc(base)}privacidade/">Privacidade</a>`].filter(Boolean).join(' · ')}</span></div>
      </div>
    </footer>`;
}
