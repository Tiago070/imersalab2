<script>
  /** Página de apresentação do tour: textos, imagens e cores da instituição. */
  import CampoMidia from './CampoMidia.svelte';
  import CamposCores from './CamposCores.svelte';

  let { tour, cena = null, vista, propria = false, onver, oncapa } = $props();
  const t = $derived(tour.tour);
</script>

<form class="form" onsubmit={(e) => e.preventDefault()} aria-label="Página do tour">
  {#if propria}
    <p class="nota nota--alerta">Este tour tem uma página feita à mão no código. O que você mudar aqui é salvo, mas não aparece nela.</p>
  {:else}
    <p class="nota">É a página que você divulga: apresenta o tour e leva para o 360°. Título e instituição vêm da aba Tour.</p>
  {/if}
  <button type="button" class="btn" onclick={onver}>Ver a página</button>
  <div class="campo">
    <label for="pg-intro">Frase de abertura</label>
    <textarea id="pg-intro" rows="3" bind:value={t.page.intro} placeholder={t.subtitle || 'Uma ou duas frases sobre o que a pessoa vai ver.'}></textarea>
  </div>
  <CampoMidia bind:valor={t.logo} rotulo="Logo da instituição" ajuda="PNG com fundo transparente funciona melhor. Aparece no topo, sobre branco." />
  <CamposCores marca={t.brand} />
  <CampoMidia bind:valor={t.page.cover} rotulo="Imagem de abertura" ajuda="Foto comum, na horizontal (1600x900 ou maior). Sem ela, vale a capa da cena inicial." />
  {#if cena?.media.src && vista}
    <button type="button" class="btn btn--pequeno" onclick={oncapa}>Usar o que estou vendo em "{cena.title}"</button>
  {/if}
  <fieldset class="grupo">
    <legend>Sobre (opcional)</legend>
    <div class="campo">
      <label for="pg-sobre-t">Título</label>
      <input id="pg-sobre-t" bind:value={t.page.aboutTitle} placeholder={t.institution} />
    </div>
    <div class="campo">
      <label for="pg-sobre">Texto</label>
      <textarea id="pg-sobre" rows="6" bind:value={t.page.about}></textarea>
      <small>Deixe uma linha em branco para separar parágrafos.</small>
    </div>
  </fieldset>
  <div class="campo">
    <label for="pg-site">Site da instituição</label>
    <input id="pg-site" type="url" bind:value={t.page.website} placeholder="https://…" />
  </div>
</form>
