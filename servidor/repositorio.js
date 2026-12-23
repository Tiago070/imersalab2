/**
 * Tours que moram no repositório (como o Campus Ceres), vistos pela administração.
 * Tirar do ar abre um pull request que apaga o tour.json: ele sai do GitHub Pages quando o administrador integra o PR,
 * dos Workers na publicação seguinte (npm run painel:publicar), e volta se o PR for revertido, porque o histórico guarda tudo.
 */
import { Falha, json } from './http.js';
import { anotar } from './pessoas.js';
import { ID } from './visita.js';
import { chamarGithub } from './github.js';

const doTour = (prs, prefixo, id) => prs.find((p) => new RegExp(`^${prefixo}/${id}-\\d{8}-\\d{4}$`).test(p.head.ref));
const resumoPr = (p) => p && { numero: p.number, url: p.html_url };

/** Lê a resposta do GitHub. O que ele responde num erro fica no log; para a tela vai o que dá para fazer. */
async function gh(env, caminho, opcoes) {
  if (!env.GITHUB_TOKEN) throw new Falha(503, 'O token do GitHub ainda não foi configurado no servidor.');
  const res = await chamarGithub(env, caminho, opcoes);
  if (res.ok) return res.json();
  if (res.status === 404 && opcoes?.aceitar404) return null;
  console.error('GitHub', res.status, caminho, await res.text());
  throw new Falha(502, [401, 403].includes(res.status) ? 'O GitHub recusou a chave do painel. Ela pode ter vencido: gere outra e grave de novo.' : 'O GitHub não respondeu como esperado. Tente de novo em instantes.');
}
const prsAbertos = async (env) => {
  const prs = await gh(env, 'pulls?state=open&per_page=100');
  return prs.filter((p) => p.head.repo?.full_name === env.REPO);
};

async function toursDoSite(env, url) {
  const r = await env.ASSETS.fetch(new URL('/tours/index.json', url.origin));
  return r.json();
}

/** Os tours do repositório e a situação de cada um. Sem o GitHub, a lista ainda aparece, só sem a situação. */
export async function listarRepositorio({ env, url }) {
  const tours = await toursDoSite(env, url);
  let prs = [];
  let naMain = null;
  let aviso = '';
  try {
    const [abertos, pastas] = await Promise.all([prsAbertos(env), gh(env, 'contents/public/tours?ref=main')]);
    prs = abertos;
    naMain = new Set(pastas.filter((p) => p.type === 'dir').map((p) => p.name));
  } catch (err) {
    if (!(err instanceof Falha)) throw err;
    aviso = err.message;
  }
  return json({
    aviso,
    tours: tours.map((t) => ({
      id: t.id,
      titulo: t.title,
      instituicao: t.institution,
      cenas: t.scenes,
      // A página feita à mão e a inicial apontam para ele: tirar só o tour deixaria o site quebrado.
      fixo: t.paginaPropria,
      saiu: Boolean(naMain && !naMain.has(t.id)),
      saida: resumoPr(doTour(prs, 'retirar', t.id)),
    })),
  });
}

const carimbo = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);

export async function retirarDoRepositorio({ env, url, pessoa, params }) {
  const { id } = params;
  const t = ID.test(id) && (await toursDoSite(env, url)).find((x) => x.id === id);
  if (!t) throw new Falha(404, 'Tour não encontrado no repositório.');
  if (t.paginaPropria) throw new Falha(409, 'Este tour faz parte da página inicial do site. Para tirá-lo do ar, a página inicial precisa mudar antes.');
  const prs = await prsAbertos(env);
  const existente = doTour(prs, 'retirar', id);
  if (existente) return json(resumoPr(existente));
  const edicao = doTour(prs, 'editor', id);
  if (edicao) throw new Falha(409, `Há uma edição deste tour esperando no PR ${edicao.number}. Integre ou feche esse PR antes de tirar o tour do ar.`);

  const caminho = `contents/public/tours/${id}/tour.json`;
  const arquivo = await gh(env, `${caminho}?ref=main`, { aceitar404: true });
  if (!arquivo) throw new Falha(409, 'Este tour já saiu do repositório. Ele some do site na próxima publicação.');
  const branch = `retirar/${id}-${carimbo()}`;
  const main = await gh(env, 'git/ref/heads/main');
  await gh(env, 'git/refs', { metodo: 'POST', corpo: { ref: `refs/heads/${branch}`, sha: main.object.sha } });
  await gh(env, caminho, { metodo: 'DELETE', corpo: { message: `Tira do ar o tour ${id}`, branch, sha: arquivo.sha } });
  const pr = await gh(env, 'pulls', {
    metodo: 'POST',
    corpo: {
      title: `Tira do ar o tour ${t.title || id}`,
      head: branch,
      base: 'main',
      body: 'Pedido feito na administração do ImersaLab.\n\nO tour sai do GitHub Pages quando este PR for integrado, e do site na Cloudflare na próxima publicação do painel. Para colocá-lo de volta, reverta o PR. As fotos e os sons continuam guardados no R2.',
    },
  });
  await anotar(env, pessoa, 'repositorio:retirar', id);
  return json(resumoPr(pr), 201);
}
