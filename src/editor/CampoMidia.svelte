<script>
  /** Endereço de uma imagem: cole uma URL ou escolha um arquivo do computador (fica no navegador até exportar). */
  import { guardarFoto, urlVisivel } from './estado.svelte.js';

  let { valor = $bindable(), rotulo, ajuda = '', accept = 'image/jpeg,image/png,image/webp', previa = true, onmudar } = $props();
  const id = `midia-${Math.random().toString(36).slice(2, 8)}`;
  let arquivo;
  let ver = $state(null);
  let ocupado = $state(false);

  $effect(() => {
    const v = valor;
    ver = null;
    if (v && previa) urlVisivel(v).then((u) => v === valor && (ver = u));
  });

  async function escolher(e) {
    const f = e.currentTarget.files?.[0];
    if (!f) return;
    ocupado = true;
    try {
      valor = await guardarFoto(f);
      onmudar?.();
    } finally {
      ocupado = false;
      e.currentTarget.value = '';
    }
  }
  const local = $derived(String(valor ?? '').startsWith('local:'));
</script>

<div class="campo campo--midia">
  <label for={id}>{rotulo}</label>
  {#if local}
    <p class="campo-midia__local">Arquivo do computador, guardado neste navegador. <button type="button" class="link" onclick={() => (valor = '')}>Remover</button></p>
  {:else}
    <input {id} type="url" bind:value={valor} onchange={() => onmudar?.()} placeholder="https://…" />
  {/if}
  <div class="campo-midia__acoes">
    <button type="button" class="btn btn--pequeno" disabled={ocupado} onclick={() => arquivo.click()}>{ocupado ? 'Guardando…' : 'Escolher arquivo…'}</button>
    <input bind:this={arquivo} type="file" {accept} hidden onchange={escolher} />
  </div>
  {#if ver}<img class="campo-midia__previa" src={ver} alt="" loading="lazy" />{/if}
  {#if ajuda}<small>{ajuda}</small>{/if}
</div>
