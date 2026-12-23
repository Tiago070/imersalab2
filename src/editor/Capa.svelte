<script>
  /** Capa pequena de uma cena ou tour, inclusive de foto que ainda só está neste navegador. */
  import { miniatura } from './estado.svelte.js';
  import { ehLocal } from '../shared/rascunho.js';
  import { thumbUrl } from '../shared/tour.js';
  import { iconHtml } from '../player/markers.js';

  let { src = '', largura = 160, icone = 'camera', classe = '' } = $props();
  let ver = $state(null);
  $effect(() => {
    const s = src;
    ver = ehLocal(s) ? null : s ? thumbUrl(s, largura) : null;
    if (ehLocal(s)) miniatura(s).then((u) => s === src && (ver = u));
  });
</script>

{#if ver}
  <img class={classe} src={ver} alt="" loading="lazy" />
{:else}
  <span class="{classe} sem-capa" aria-hidden="true">{@html iconHtml(icone, 16)}</span>
{/if}
