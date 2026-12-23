<script>
  /** Lista do que falta para o tour ficar pronto; cada item leva ao lugar certo. */
  import { proximosPassos } from './modelo.js';
  import { PAINEL } from '../shared/painel.js';
  let { tour, base = null, onir } = $props();
  const passos = $derived(proximosPassos(tour, base, PAINEL ? 'Pelo menu Publicar' : undefined));
  const feitos = $derived(passos.filter((p) => p.feito).length);
</script>

{#if feitos < passos.length}
  <details class="passos" open={!base}>
    <summary>Próximos passos <span>{feitos} de {passos.length}</span></summary>
    <ol>
      {#each passos as p (p.id)}
        <li class:feito={p.feito}>
          <button type="button" onclick={() => onir(p.ir)}>
            <span aria-hidden="true">{p.feito ? '✓' : '○'}</span>
            <span>{p.texto}{#if p.feito}<span class="sr-only"> (feito)</span>{:else if p.detalhe}<small>{p.detalhe}</small>{/if}</span>
          </button>
        </li>
      {/each}
    </ol>
  </details>
{/if}
