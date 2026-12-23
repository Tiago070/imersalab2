<script>
  import { pedir } from '../shared/painel.js';
  import { quando } from './texto.js';

  let { tours, pessoas, fazer } = $props();
  let dialogo;
  let alvo = $state(null); // { tour, tipo: 'devolver' | 'retirar' | 'dono' | 'excluir' }
  let texto = $state('');

  const paraAprovar = $derived(tours.filter((t) => t.pendente));
  const demais = $derived(tours.filter((t) => !t.pendente));
  const acao = (t, nome, corpo = {}) => pedir(`/api/tours/${t.id}/${nome}`, { metodo: 'POST', corpo });
  const situacao = (t) => (t.suspenso ? 'Suspenso' : t.versao ? 'No ar' : t.recado ? 'Devolvido' : 'Fora do ar');

  const DIALOGOS = {
    devolver: { titulo: 'Devolver com um recado', rotulo: 'O que precisa mudar', botao: 'Devolver', dica: 'A pessoa vê este texto em "Meus tours".' },
    retirar: { titulo: 'Tirar do ar', rotulo: 'Motivo', botao: 'Tirar do ar', dica: 'O tour sai do site em até um minuto. A pessoa só publica de novo se você liberar.' },
    dono: { titulo: 'Mudar o dono', rotulo: 'Passar para', botao: 'Mudar', dica: 'A pessoa atual deixa de ver este tour.' },
    excluir: { titulo: 'Excluir o tour', rotulo: 'Digite o endereço do tour para confirmar', botao: 'Excluir para sempre', dica: 'Apaga o tour, as versões, as fotos e os sons. Não dá para desfazer.' },
  };
  function abrir(tour, tipo) {
    alvo = { tour, tipo };
    texto = '';
    dialogo.showModal();
  }
  async function confirmar(e) {
    e.preventDefault();
    const { tour, tipo } = alvo;
    dialogo.close();
    if (tipo === 'devolver') await fazer(() => acao(tour, 'devolver', { recado: texto }), `"${tour.titulo}" devolvido.`);
    if (tipo === 'retirar') await fazer(() => acao(tour, 'retirar', { recado: texto }), `"${tour.titulo}" saiu do ar.`);
    if (tipo === 'dono') await fazer(() => acao(tour, 'dono', { dono: texto }), `"${tour.titulo}" mudou de dono.`);
    if (tipo === 'excluir') await fazer(() => pedir(`/api/tours/${tour.id}`, { metodo: 'DELETE' }), `"${tour.titulo}" excluído.`);
  }
</script>

{#snippet dados(t)}
  <h3>{t.titulo}</h3>
  <p>{t.instituicao || 'Sem instituição'} · {t.cenas} {t.cenas === 1 ? 'cena' : 'cenas'} · de {t.dono.nome} · {quando(t.atualizadoEm)}</p>
{/snippet}

<section aria-labelledby="t-aprovar">
  <h2 id="t-aprovar">Para aprovar</h2>
  {#if !paraAprovar.length}<p class="p-vazio">Nenhum tour esperando aprovação.</p>{/if}
  <ul class="p-lista">
    {#each paraAprovar as t (t.id)}
      <li class="p-item p-item--destaque">
        <div>{@render dados(t)}</div>
        <div class="p-acoes">
          <a class="btn" href="/tours/{t.id}/" target="_blank" rel="noopener" aria-label="Ver o tour {t.titulo}">Ver o tour</a>
          <button type="button" class="btn btn--primario" onclick={() => fazer(() => acao(t, 'aprovar', { versao: t.pendente }), `"${t.titulo}" está no ar.`)} aria-label="Aprovar {t.titulo}">Aprovar</button>
          <button type="button" class="btn" onclick={() => abrir(t, 'devolver')} aria-label="Devolver {t.titulo}">Devolver…</button>
        </div>
      </li>
    {/each}
  </ul>
</section>

<section aria-labelledby="t-todos">
  <h2 id="t-todos">Todos os outros</h2>
  <p class="p-nota">Tours feitos no painel. Os que moram no repositório, como o Campus Ceres, aparecem no editor.</p>
  {#if !demais.length}<p class="p-vazio">Nenhum tour ainda.</p>{/if}
  <ul class="p-lista">
    {#each demais as t (t.id)}
      <li class="p-item">
        <div>
          {@render dados(t)}
          <p><span class="p-selo" class:p-selo--ok={t.versao} class:p-selo--erro={t.suspenso}>{situacao(t)}</span>{#if t.recado} Recado: {t.recado}{/if}</p>
        </div>
        <div class="p-acoes">
          {#if t.url}<a class="btn" href={t.url} target="_blank" rel="noopener" aria-label="Ver no site: {t.titulo}">Ver no site</a>{/if}
          <a class="btn" href="/editor/?tour={t.id}" aria-label="Editar {t.titulo}">Editar</a>
          <details class="p-mais">
            <summary class="btn" aria-label="Mais ações para {t.titulo}">Mais</summary>
            <div>
              {#if t.suspenso}<button type="button" onclick={() => fazer(() => acao(t, 'reativar'), `"${t.titulo}" pode ser publicado de novo.`)}>Liberar publicação</button>{/if}
              {#if t.versao}<button type="button" onclick={() => abrir(t, 'retirar')}>Tirar do ar…</button>{/if}
              <button type="button" onclick={() => abrir(t, 'dono')}>Mudar o dono…</button>
              <button type="button" class="p-perigo" onclick={() => abrir(t, 'excluir')}>Excluir…</button>
            </div>
          </details>
        </div>
      </li>
    {/each}
  </ul>
</section>

<dialog bind:this={dialogo} class="p-dialogo" aria-labelledby="d-titulo">
  {#if alvo}
    {@const d = DIALOGOS[alvo.tipo]}
    <form onsubmit={confirmar}>
      <h2 id="d-titulo">{d.titulo}: {alvo.tour.titulo}</h2>
      <label for="d-campo">{d.rotulo}{alvo.tipo === 'excluir' ? ` (${alvo.tour.id})` : ''}</label>
      {#if alvo.tipo === 'dono'}
        <select id="d-campo" bind:value={texto} required>
          <option value="" disabled>Escolha…</option>
          {#each pessoas.filter((p) => p.ativo && p.id !== alvo.tour.dono.id) as p (p.id)}<option value={p.id}>{p.nome} ({p.email})</option>{/each}
        </select>
      {:else if alvo.tipo === 'excluir'}
        <input id="d-campo" bind:value={texto} required pattern={alvo.tour.id} autocomplete="off" spellcheck="false" />
      {:else}
        <textarea id="d-campo" bind:value={texto} rows="3" maxlength="1000" required></textarea>
      {/if}
      <p class="p-nota">{d.dica}</p>
      <div class="p-acoes">
        <button type="submit" class="btn btn--primario">{d.botao}</button>
        <button type="button" class="btn" onclick={() => dialogo.close()}>Cancelar</button>
      </div>
    </form>
  {/if}
</dialog>
