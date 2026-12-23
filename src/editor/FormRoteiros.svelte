<script>
  /** Roteiros guiados: percursos com paradas em ordem. */
  import { tick } from 'svelte';
  import EscolhaCena from './EscolhaCena.svelte';
  import Capa from './Capa.svelte';
  import { contar } from '../shared/texto.js';
  import { novoRoteiro, removerParada, moverItem } from './modelo.js';

  let { tour, cenaId = null, onirpara, onver } = $props();
  let abertoId = $state(null);
  let paradas = $state();
  let aviso = $state('');

  const rotas = $derived(tour.routes ?? []);
  const rota = $derived(rotas.find((r) => r.id === abertoId) ?? null);
  const porId = $derived(new Map(tour.scenes.map((s) => [s.id, s])));
  const cenaAberta = $derived(porId.get(cenaId));

  function criar() {
    const r = novoRoteiro(tour);
    tour.routes = [...rotas, r];
    abertoId = r.id;
  }
  function excluir() {
    if (rota.scenes.length && !confirm(`Excluir o roteiro "${rota.title}"? As cenas continuam no tour.`)) return;
    tour.routes = rotas.filter((r) => r.id !== rota.id);
    abertoId = null;
  }
  function incluir(id) {
    if (rota.scenes.includes(id)) return;
    rota.scenes.push(id);
    aviso = `${porId.get(id).title} é a parada ${rota.scenes.length}.`;
  }
  async function mover(i, delta) {
    const id = rota.scenes[i];
    if (!moverItem(rota.scenes, i, delta)) return;
    aviso = `${porId.get(id)?.title ?? id} agora é a parada ${i + delta + 1}.`;
    await tick();
    // O foco acompanha a parada, para subir ou descer várias vezes seguidas pelo teclado.
    const botoes = paradas.children[i + delta].querySelectorAll('[data-mover]');
    (botoes[delta < 0 ? 0 : 1].disabled ? botoes[delta < 0 ? 1 : 0] : botoes[delta < 0 ? 0 : 1]).focus();
  }
</script>

{#if rota}
  <button type="button" class="btn btn--pequeno btn--suave btn--voltar" onclick={() => (abertoId = null)}>← Todos os roteiros</button>
  <form class="form" onsubmit={(e) => e.preventDefault()} aria-label="Roteiro">
    <div class="campo">
      <label for="r-titulo">Nome do roteiro</label>
      <input id="r-titulo" bind:value={rota.title} />
    </div>
    <div class="campo">
      <label for="r-desc">Descrição</label>
      <textarea id="r-desc" rows="2" bind:value={rota.description} placeholder="Uma frase sobre o percurso"></textarea>
    </div>
    <div class="campo">
      <p class="campo__rotulo" id="r-paradas">Paradas, na ordem ({rota.scenes.length})</p>
      {#if rota.scenes.length}
        <ol class="paradas" aria-labelledby="r-paradas" bind:this={paradas}>
          {#each rota.scenes as id, i (id)}
            {@const s = porId.get(id)}
            <li>
              <span class="paradas__num">{i + 1}</span>
              <Capa src={s?.media.thumb || s?.media.src} classe="paradas__capa" />
              <button type="button" class="paradas__nome" onclick={() => onirpara(id)} title="Abrir esta cena">{s?.title ?? id}</button>
              <button type="button" data-mover onclick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir {s?.title ?? id}">▲</button>
              <button type="button" data-mover onclick={() => mover(i, 1)} disabled={i === rota.scenes.length - 1} aria-label="Descer {s?.title ?? id}">▼</button>
              <button type="button" onclick={() => removerParada(rota, id)} aria-label="Tirar {s?.title ?? id} do roteiro">✕</button>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="nota">Escolha abaixo a primeira parada.</p>
      {/if}
      <p class="sr-only" role="status">{aviso}</p>
    </div>
    {#if cenaAberta && !rota.scenes.includes(cenaId)}
      <button type="button" class="btn btn--pequeno" onclick={() => incluir(cenaId)}>+ Cena aberta: {cenaAberta.title}</button>
    {/if}
    {#if rota.scenes.length < tour.scenes.length}
      <EscolhaCena {tour} excluir={rota.scenes} rotulo="Adicionar parada" semAtual onescolher={incluir} />
    {/if}
    {#if rota.questions?.length}<p class="nota">Este roteiro tem {contar(rota.questions.length, 'pergunta', 'perguntas')}, e o editor ainda não edita perguntas. Tirar uma parada tira as perguntas dela.</p>{/if}
    <div class="linha--botoes">
      <button type="button" class="btn btn--pequeno" onclick={() => onver(rota.id)} disabled={!rota.scenes.length}>Testar no player</button>
      <button type="button" class="btn btn--pequeno btn--perigo" onclick={excluir}>Excluir roteiro</button>
    </div>
  </form>
{:else}
  <p class="nota">Um roteiro leva a pessoa parada por parada, com o botão "Próxima parada". Aparece no menu do tour e na página.</p>
  <ul class="lista-pontos lista-roteiros">
    {#each rotas as r, i (r.id)}
      <li>
        <button type="button" class="lista-pontos__item" onclick={() => (abertoId = r.id)}>
          <span class="lista-pontos__tipo lista-pontos__tipo--navigation"></span>
          <span>{r.title}</span>
          <small>{r.scenes.length} {r.scenes.length === 1 ? 'parada' : 'paradas'}</small>
        </button>
        <span class="lista-roteiros__ordem">
          <button type="button" onclick={() => moverItem(tour.routes, i, -1)} disabled={i === 0} aria-label="Subir roteiro {r.title}">▲</button>
          <button type="button" onclick={() => moverItem(tour.routes, i, 1)} disabled={i === rotas.length - 1} aria-label="Descer roteiro {r.title}">▼</button>
        </span>
      </li>
    {/each}
  </ul>
  <button type="button" class="btn btn--primario" onclick={criar} disabled={!tour.scenes.length}>+ Novo roteiro</button>
  {#if !tour.scenes.length}<p class="nota">Adicione cenas antes de montar um roteiro.</p>{/if}
{/if}
