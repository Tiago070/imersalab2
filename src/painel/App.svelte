<script>
  /** Administração: aprovar e acompanhar tours, cadastrar pessoas e ver o registro. Só o administrador chega aqui. */
  import { onMount } from 'svelte';
  import BotaoTema from '../editor/BotaoTema.svelte';
  import Tours from './Tours.svelte';
  import Repositorio from './Repositorio.svelte';
  import Pessoas from './Pessoas.svelte';
  import Registro from './Registro.svelte';
  import { CONTA, SAIR, sessao, pedir } from '../shared/painel.js';

  const admin = sessao.papel === 'admin';
  const ABAS = [
    { id: 'tours', nome: 'Tours' },
    { id: 'pessoas', nome: 'Pessoas' },
    { id: 'registro', nome: 'Registro' },
  ];
  let aba = $state(ABAS.some((a) => a.id === location.hash.slice(1)) ? location.hash.slice(1) : 'tours');
  let tours = $state.raw(null);
  let pessoas = $state.raw(null);
  let repositorio = $state.raw(null);
  let erro = $state('');
  let aviso = $state('');
  const aprovar = $derived((tours ?? []).filter((t) => t.pendente).length);

  async function atualizar() {
    [tours, pessoas, repositorio] = await Promise.all([pedir('/api/tours'), pedir('/api/pessoas'), pedir('/api/repositorio')]);
  }
  /** Faz uma ação, atualiza as listas e conta o resultado. */
  async function fazer(fn, texto = '') {
    erro = '';
    aviso = '';
    try {
      const r = await fn();
      aviso = texto;
      await atualizar();
      return r ?? true;
    } catch (err) {
      erro = err.message;
      return null;
    }
  }
  function trocar(id) {
    aba = id;
    aviso = '';
    erro = '';
    history.replaceState(null, '', `#${id}`);
  }
  onMount(() => admin && fazer(async () => {}));
</script>

<header class="p-topo">
  <a class="p-topo__marca" href="/editor/"><b>ImersaLab</b> <span>Administração</span></a>
  <nav aria-label="Conta">
    <a class="btn" href="/editor/">Editor</a>
    <a class="btn" href={CONTA}>Minha conta</a>
    <BotaoTema />
    <a class="btn" href={SAIR}>Sair</a>
  </nav>
</header>

<main class="p-corpo">
  {#if !admin}
    <h1>Administração</h1>
    <p>Só o administrador do ImersaLab usa esta página. <a href="/editor/">Ir para os seus tours</a>.</p>
  {:else}
    <h1 class="sr-only">Administração do ImersaLab</h1>
    <nav class="p-abas" aria-label="Seções">
      {#each ABAS as a (a.id)}
        <button type="button" aria-current={aba === a.id ? 'page' : undefined} onclick={() => trocar(a.id)}>
          {a.nome}{#if a.id === 'tours' && aprovar}<span class="p-conta">{aprovar}<span class="sr-only"> para aprovar</span></span>{/if}
        </button>
      {/each}
    </nav>
    {#if erro}<p class="p-aviso p-aviso--erro" role="alert">{erro}</p>{/if}
    <p class="p-aviso" class:sr-only={!aviso} role="status">{aviso}</p>
    {#if !tours || !pessoas}
      {#if !erro}<p>Carregando…</p>{/if}
    {:else if aba === 'tours'}
      <Tours {tours} {pessoas} {fazer} />
      <Repositorio {repositorio} {fazer} />
    {:else if aba === 'pessoas'}
      <Pessoas {pessoas} {fazer} />
    {:else}
      <Registro />
    {/if}
  {/if}
</main>
