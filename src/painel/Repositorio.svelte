<script>
  /** Tours publicados pelo GitHub, como o Campus Ceres. Tirar um do ar abre um pull request. */
  import { pedir } from '../shared/painel.js';

  let { repositorio, fazer } = $props();
  let dialogo;
  let alvo = $state(null);

  function abrir(t) {
    alvo = t;
    dialogo.showModal();
  }
  async function confirmar(e) {
    e.preventDefault();
    const t = alvo;
    dialogo.close();
    await fazer(() => pedir(`/api/repositorio/${t.id}/retirar`, { metodo: 'POST', corpo: {} }), `Pedido criado. "${t.titulo}" sai do ar quando você integrar o PR.`);
  }
</script>

<section aria-labelledby="t-repositorio">
  <h2 id="t-repositorio">Publicados pelo GitHub</h2>
  {#if repositorio.aviso}<p class="p-aviso p-aviso--erro">{repositorio.aviso}</p>{/if}
  <ul class="p-lista">
    {#each repositorio.tours as t (t.id)}
      <li class="p-item">
        <div>
          <h3>{t.titulo}</h3>
          <p>{t.instituicao || 'Sem instituição'} · {t.cenas} {t.cenas === 1 ? 'cena' : 'cenas'}</p>
          <p>
            {#if t.saiu}<span class="p-selo p-selo--erro">Saindo do ar</span> Já saiu do repositório. Some deste site na próxima publicação.
            {:else if t.saida}<span class="p-selo">Ainda no ar</span> Sai quando você integrar o PR {t.saida.numero}.
            {:else}<span class="p-selo p-selo--ok">No ar</span>{#if t.fixo} Faz parte da página inicial, por isso não sai por aqui.{/if}{/if}
          </p>
        </div>
        <div class="p-acoes">
          {#if t.saida && !t.saiu}<a class="btn btn--primario" href={t.saida.url} target="_blank" rel="noopener" aria-label="Abrir o PR que tira do ar: {t.titulo}">Abrir o PR</a>
          {:else if !t.fixo && !t.saiu}<button type="button" class="btn" onclick={() => abrir(t)} aria-label="Tirar do ar: {t.titulo}">Tirar do ar…</button>{/if}
        </div>
      </li>
    {/each}
  </ul>
</section>

<dialog bind:this={dialogo} class="p-dialogo" aria-labelledby="r-tirar">
  {#if alvo}
    <form onsubmit={confirmar}>
      <h2 id="r-tirar">Tirar do ar: {alvo.titulo}</h2>
      <p>O painel abre um pedido de mudança (PR) no GitHub. O tour sai do GitHub Pages depois que você integrar esse PR, e deste endereço quando o painel for publicado de novo.</p>
      <p class="p-nota">Para colocar de volta, reverta o PR no GitHub. As fotos e os sons continuam guardados e abrem para quem tiver o endereço direto deles.</p>
      <div class="p-acoes">
        <button type="submit" class="btn btn--primario">Pedir para tirar do ar</button>
        <button type="button" class="btn" onclick={() => dialogo.close()}>Cancelar</button>
      </div>
    </form>
  {/if}
</dialog>
