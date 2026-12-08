<script>
  /** Campo de ícone: nome da lista (com prévia) ou até 2 letras para um selo. */
  import raw from '../shared/icons-data.js';
  import { iconHtml } from '../player/markers.js';

  let { valor = $bindable(), rotulo = 'Ícone', ajuda = '' } = $props();
  const nomes = Object.keys(raw).sort();
  const id = `icone-${Math.random().toString(36).slice(2, 8)}`;
</script>

<div class="campo campo--icone">
  <label for={id}>{rotulo}</label>
  <div class="campo-icone__linha">
    <span class="campo-icone__prev" aria-hidden="true">{#if valor}{@html iconHtml(valor, 20)}{/if}</span>
    <input {id} list="{id}-lista" bind:value={valor} placeholder="ex.: book-open, flask-conical ou A1" autocomplete="off" />
  </div>
  <datalist id="{id}-lista">
    {#each nomes as n (n)}<option value={n}></option>{/each}
  </datalist>
  {#if ajuda}<small>{ajuda}</small>{/if}
</div>
