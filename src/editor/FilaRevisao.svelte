<script>
  /**
   * Fila de revisão: a cena em 360° ao lado dos textos dela, uma por vez.
   * Aprovar marca a audiodescrição como revisada por uma pessoa e abre a próxima pendente.
   */
  import { tick } from 'svelte';
  import Viewer360 from './Viewer360.svelte';
  import { ed, guardarAvisoIA } from './estado.svelte.js';
  import { mudarTitulo, mudarAudiodescricao, semRevisaoHumana, proximaSemRevisao, normalizarYaw } from './modelo.js';
  import { ALERTAS } from '../shared/gemini.js';
  import { speech } from '../player/senses.js';

  let { tour, onsair, onia } = $props();

  let viewer = $state();
  let titulo = $state();
  let corpo = $state();
  let area = $state(''); // categoria escolhida; '' = todas
  let anuncio = $state('');
  let vozRetirada = $state(null); // id da cena cuja voz gerada saiu porque o texto mudou

  const cenas = $derived(tour.scenes.filter((s) => !area || s.category === area));
  const cena = $derived(cenas.find((s) => s.id === ed.cenaId) ?? null);
  const pendentes = $derived(cenas.filter(semRevisaoHumana).length);
  const feitas = $derived(cenas.length - pendentes);
  const ad = $derived(cena?.a11y?.audioDescription);
  const texto = $derived(ad?.text ?? '');
  const segundos = $derived(Math.round(texto.split(/\s+/).filter(Boolean).length / 2.5));
  const avisos = $derived(cena ? ed.avisosIA[cena.id] : null);
  const grupos = $derived(
    tour.categories.map((c) => ({ ...c, cenas: tour.scenes.filter((s) => s.category === c.id) })).filter((c) => c.cenas.length),
  );
  const DIRECOES = [['Frente', 0], ['Direita', 90], ['Atrás', 180], ['Esquerda', -90]];

  // Começa pela cena aberta, se faltar revisar; senão, pela primeira pendente.
  function acharPendente() {
    if (!cena || !semRevisaoHumana(cena)) ed.cenaId = proximaSemRevisao(cenas, ed.cenaId)?.id ?? cenas[0]?.id ?? null;
  }
  acharPendente();

  $effect(() => () => speech.stop());

  async function abrir(id, mensagem = '') {
    speech.stop();
    ed.cenaId = id;
    ed.pontoId = null;
    anuncio = mensagem;
    await tick();
    if (corpo) corpo.scrollTop = 0;
    titulo?.focus();
  }
  function trocarArea(e) {
    area = e.currentTarget.value;
    acharPendente();
  }
  function pular() {
    const p = proximaSemRevisao(cenas, cena.id);
    if (p) abrir(p.id);
  }
  function aprovar(e) {
    e?.preventDefault();
    if (!texto.trim()) return;
    const nome = cena.title;
    ad.reviewed = true;
    guardarAvisoIA(cena.id);
    const p = proximaSemRevisao(cenas, cena.id);
    if (p) abrir(p.id, `"${nome}" aprovada. Agora: ${p.title}.`);
    else anuncio = `"${nome}" aprovada. Não falta nenhuma ${area ? 'nesta área' : 'neste tour'}.`;
  }
  function teclado(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && cena && !document.querySelector('dialog[open]')) aprovar(e);
  }
  function olhar(giro) {
    viewer.olharPara({ yaw: normalizarYaw((cena.initialView?.yaw ?? 0) + giro), pitch: 0 });
  }
  const anotarVoz = (saiu) => saiu && (vozRetirada = cena.id);
</script>

<svelte:window onkeydown={teclado} />

<main class="fila">
  <header class="fila__cab">
    <button type="button" class="btn btn--pequeno" onclick={onsair}>← Voltar ao editor</button>
    <div class="fila__progresso">
      <label for="fila-progresso">{feitas} de {cenas.length} revisadas</label>
      <progress id="fila-progresso" max={cenas.length || 1} value={feitas}></progress>
    </div>
    <label class="fila__filtro">Área
      <select value={area} onchange={trocarArea}>
        <option value="">Todas</option>
        {#each grupos as g (g.id)}<option value={g.id}>{g.name} ({g.cenas.filter(semRevisaoHumana).length} a revisar)</option>{/each}
      </select>
    </label>
    <label class="fila__filtro">Cena
      <select value={cena?.id} onchange={(e) => abrir(e.currentTarget.value)}>
        {#each grupos.filter((g) => !area || g.id === area) as g (g.id)}
          <optgroup label={g.name}>
            {#each g.cenas as s (s.id)}<option value={s.id}>{semRevisaoHumana(s) ? '○' : '✓'} {s.title}</option>{/each}
          </optgroup>
        {/each}
      </select>
    </label>
  </header>

  {#if cena}
    <div class="fila__foto">
      <Viewer360 bind:this={viewer} {cena} {tour} travado />
      <div class="fila__direcoes" role="group" aria-label="Olhar para">
        {#each DIRECOES as [nome, giro] (nome)}<button type="button" class="btn btn--pequeno" onclick={() => olhar(giro)}>{nome}</button>{/each}
      </div>
    </div>

    <form class="fila__textos" onsubmit={aprovar} aria-label="Textos da cena">
      <div class="fila__corpo form" bind:this={corpo}>
        <h1 tabindex="-1" bind:this={titulo}>{cena.title}</h1>
        <p class="fila__estado">
          {#if !semRevisaoHumana(cena)}<span class="selo selo--ok">Revisada</span>
          {:else if texto.trim()}<span class="selo selo--rascunho">{ad.source === 'ai' ? 'Rascunho de IA, falta revisar' : 'Falta revisar'}</span>
          {:else}<span class="selo selo--rascunho">Sem audiodescrição</span>{/if}
          <button type="button" class="btn btn--pequeno btn--suave" onclick={() => onia([cena.id], { substituir: Boolean(texto.trim()) })}>{texto.trim() ? 'Escrever de novo com IA…' : 'Rascunhar com IA…'}</button>
        </p>

        {#if avisos}
          <div class="fila__avisos">
            <h2>Confira antes de aprovar</h2>
            <ul>
              {#each avisos.alertas as a (a)}<li>{ALERTAS[a]}</li>{/each}
              {#each avisos.duvidas as d (d)}<li>A IA ficou em dúvida: {d}</li>{/each}
            </ul>
          </div>
        {/if}

        <div class="campo">
          <label for="f-titulo">Título</label>
          <input id="f-titulo" value={cena.title} oninput={(e) => anotarVoz(mudarTitulo(cena, e.currentTarget.value))} />
        </div>
        <div class="campo">
          <label for="f-ad">Audiodescrição</label>
          <textarea id="f-ad" rows="9" value={texto} oninput={(e) => anotarVoz(mudarAudiodescricao(cena, e.currentTarget.value))}
            placeholder="Do geral para o particular: o que é, tamanho, luz, e o que está à frente, à direita, atrás e à esquerda."></textarea>
          <small>{texto.length} caracteres{segundos ? `, cerca de ${segundos} s de fala` : ''}</small>
        </div>
        <div class="linha linha--botoes">
          <button type="button" class="btn btn--pequeno" disabled={!texto.trim()} onclick={() => speech.say(texto)}>Ouvir</button>
          <button type="button" class="btn btn--pequeno" onclick={() => speech.stop()}>Parar</button>
        </div>
        {#if vozRetirada === cena.id && !ad?.audio}
          <p class="nota" role="status">A voz gerada lia o texto antigo e saiu desta cena. Até ser gerada de novo, o player usa a voz do aparelho.</p>
        {/if}
        <div class="campo">
          <label for="f-alt">Texto alternativo (uma frase)</label>
          <textarea id="f-alt" rows="2" bind:value={cena.a11y.alt}></textarea>
        </div>
        <div class="campo">
          <label for="f-resumo">Resumo (menu e painel da cena)</label>
          <textarea id="f-resumo" rows="3" bind:value={cena.summary}></textarea>
        </div>
      </div>
      <div class="fila__acoes">
        <button type="submit" class="btn btn--primario" disabled={!texto.trim()} title="Ctrl+Enter">{pendentes > 1 || !semRevisaoHumana(cena) ? 'Aprovar e ir para a próxima' : 'Aprovar'}</button>
        <button type="button" class="btn" onclick={pular} disabled={!proximaSemRevisao(cenas, cena.id)}>Pular</button>
        <p class="nota" role="status">{anuncio}</p>
      </div>
    </form>
  {:else}
    <p class="fila__vazia">Este tour ainda não tem cenas para revisar.</p>
  {/if}
</main>
