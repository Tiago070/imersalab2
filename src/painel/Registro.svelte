<script>
  import { onMount } from 'svelte';
  import { pedir } from '../shared/painel.js';
  import { quando, nomeDaAcao } from './texto.js';

  let linhas = $state.raw(null);
  let erro = $state('');
  let fim = $state(false);
  async function carregar() {
    try {
      const novas = await pedir(`/api/registro${linhas?.length ? `?antes=${linhas.at(-1).n}` : ''}`);
      linhas = [...(linhas ?? []), ...novas];
      fim = novas.length < 100;
    } catch (err) {
      erro = err.message;
    }
  }
  onMount(carregar);
</script>

<section aria-labelledby="r-titulo">
  <h2 id="r-titulo">Registro de ações</h2>
  {#if erro}<p class="p-aviso p-aviso--erro" role="alert">{erro}</p>{/if}
  {#if linhas}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (a tabela rola para o lado no celular) -->
    <div class="p-tabela" tabindex="0" role="region" aria-labelledby="r-titulo">
      <table>
        <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Onde</th></tr></thead>
        <tbody>
          {#each linhas as l (l.n)}
            <tr><td>{quando(l.em)}</td><td>{l.pessoa ?? 'Pessoa excluída'}</td><td>{nomeDaAcao(l.acao)}</td><td>{l.alvo}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if !fim}<button type="button" class="btn" onclick={carregar}>Ver mais antigas</button>{/if}
  {:else if !erro}
    <p>Carregando…</p>
  {/if}
</section>
