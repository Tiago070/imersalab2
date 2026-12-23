<script>
  /**
   * Escolha de cena com busca, agrupada por categoria e com a capa de cada uma.
   * Teclado: digite para filtrar, seta para baixo entra na lista, setas percorrem, Enter escolhe.
   */
  import Capa from './Capa.svelte';

  let { tour, valor = '', excluir = null, rotulo = 'Cena de destino', semAtual = false, onescolher } = $props();

  // excluir: id ou lista de ids que não aparecem; semAtual: só adiciona, não mostra a escolhida
  const fora = $derived(new Set([excluir].flat()));
  const uid = `escolha-${Math.random().toString(36).slice(2, 8)}`;
  let busca = $state('');
  let lista;
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const atual = $derived(tour.scenes.find((s) => s.id === valor));
  const grupos = $derived.by(() => {
    const q = norm(busca);
    const nome = new Map(tour.categories.map((c) => [c.id, c.name]));
    const mapa = new Map();
    for (const s of tour.scenes) {
      if (fora.has(s.id)) continue;
      if (q && !norm(`${s.title} ${s.id} ${nome.get(s.category) ?? ''}`).includes(q)) continue;
      if (!mapa.has(s.category)) mapa.set(s.category, []);
      mapa.get(s.category).push(s);
    }
    return [...mapa].map(([cat, cenas]) => ({ nome: nome.get(cat) ?? cat, cenas }));
  });

  function teclaBusca(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      lista?.querySelector('button')?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const primeira = grupos[0]?.cenas[0];
      if (primeira) onescolher(primeira.id);
    }
  }
  function teclaLista(e) {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const botoes = [...lista.querySelectorAll('button')];
    const i = botoes.indexOf(document.activeElement);
    const j = e.key === 'ArrowDown' ? Math.min(i + 1, botoes.length - 1) : i - 1;
    if (j < 0) document.getElementById(`${uid}-busca`).focus();
    else botoes[j].focus();
  }
</script>

<div class="escolha">
  <label for="{uid}-busca">{rotulo}</label>
  {#if semAtual}{:else if atual}
    <p class="escolha__atual">
      <Capa src={atual.media.thumb || atual.media.src} classe="escolha__capa" />
      <span>{atual.title}</span>
    </p>
  {:else}
    <p class="escolha__atual escolha__atual--vazio">Nenhuma cena escolhida</p>
  {/if}
  <input id="{uid}-busca" type="search" bind:value={busca} onkeydown={teclaBusca} placeholder="Buscar cena pelo nome ou área…" autocomplete="off" aria-controls="{uid}-lista" />
  <div class="escolha__lista" id="{uid}-lista" bind:this={lista} onkeydown={teclaLista} role="group" aria-label="Cenas">
    {#each grupos as g (g.nome)}
      <p class="escolha__grupo">{g.nome}</p>
      {#each g.cenas as s (s.id)}
        <button type="button" class="escolha__item" class:ativa={s.id === valor} aria-pressed={s.id === valor} onclick={() => onescolher(s.id)}>
          <Capa src={s.media.thumb || s.media.src} classe="escolha__capa" />
          <span>{s.title}{s.hidden ? ' (interna)' : ''}</span>
        </button>
      {/each}
    {:else}
      <p class="nota">Nenhuma cena com "{busca}".</p>
    {/each}
  </div>
</div>
