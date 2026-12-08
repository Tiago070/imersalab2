<script>
  import CampoIcone from './CampoIcone.svelte';
  import CampoMidia from './CampoMidia.svelte';
  import { speech } from '../player/senses.js';
  import { slugify, idLivre, renomearCena, pontosQueLevamA } from './modelo.js';
  import { ed } from './estado.svelte.js';

  let { cena, tour, vista, onremover, onselecionarPonto, onadicionarPonto } = $props();

  const chegadas = $derived(pontosQueLevamA(tour, cena.id));
  const ehInicial = $derived(tour.tour.startScene === cena.id);

  function trocarId(e) {
    const novo = slugify(e.currentTarget.value);
    const outros = tour.scenes.filter((s) => s !== cena).map((s) => s.id);
    const final = outros.includes(novo) ? idLivre(novo, outros) : novo;
    renomearCena(tour, cena.id, final);
    ed.cenaId = final;
    e.currentTarget.value = final;
  }
  function gerarId() {
    const outros = tour.scenes.filter((s) => s !== cena).map((s) => s.id);
    const final = idLivre(cena.title, outros);
    renomearCena(tour, cena.id, final);
    ed.cenaId = final;
  }
  function usarVistaAtual() {
    cena.initialView = vista();
  }
  /** Foto nova: a versão leve e a capa antigas eram da foto anterior. */
  function fotoTrocada() {
    delete cena.media.srcLow;
    if (!String(cena.media.thumb ?? '').startsWith('local:')) delete cena.media.thumb;
  }
  function garantirAd() {
    cena.a11y.audioDescription ??= { text: '', reviewed: false, source: 'human' };
  }
  function garantirSom() {
    cena.ambientSound ??= { src: '', volume: 0.5, recordedOnSite: true };
  }
  function alterarAd() {
    // Texto mudou: precisa de nova revisão humana.
    if (cena.a11y.audioDescription) cena.a11y.audioDescription.reviewed = false;
  }
  const tipoLabel = { navigation: 'navegação', info: 'informação', media: 'mídia', sound: 'som', 'sensory-bridge': 'ponte sensorial' };
</script>

<form class="form" onsubmit={(e) => e.preventDefault()} aria-label="Cena selecionada">
  <div class="campo">
    <label for="c-titulo">Título</label>
    <input id="c-titulo" bind:value={cena.title} />
  </div>

  <div class="linha">
    <div class="campo">
      <label for="c-cat">Categoria</label>
      <select id="c-cat" bind:value={cena.category}>
        {#each tour.categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
      </select>
    </div>
    <CampoIcone bind:valor={cena.icon} ajuda="Aparece nos pontos que levam a esta cena." />
  </div>

  <div class="campo">
    <label for="c-resumo">Resumo (aparece no menu e no painel da cena)</label>
    <textarea id="c-resumo" rows="3" bind:value={cena.summary}></textarea>
  </div>

  <fieldset class="grupo">
    <legend>Foto 360°</legend>
    <CampoMidia bind:valor={cena.media.src} rotulo="Foto equirretangular (2:1)" accept="image/jpeg" previa={false} onmudar={fotoTrocada}
      ajuda="JPEG 2:1, de preferência 8K (8192 × 4096). Versões menores e a capa são geradas no envio ao R2." />
    <CampoMidia bind:valor={cena.media.thumb} rotulo="Capa (opcional)" ajuda="Sem capa, o envio ao R2 recorta uma da própria foto, a partir da vista inicial." />
    {#if cena.media.srcLow}
      <p class="nota">Versão leve para celular: já gerada.</p>
    {/if}
    <div class="campo">
      <span class="campo__rotulo">Vista inicial</span>
      <p class="nota">
        {cena.initialView ? `${cena.initialView.yaw}° na horizontal, ${cena.initialView.pitch}° na vertical` : 'Centro da foto'}
      </p>
      <div class="linha linha--botoes">
        <button type="button" class="btn btn--pequeno" onclick={usarVistaAtual}>Usar a vista atual</button>
        {#if cena.initialView}<button type="button" class="link" onclick={() => delete cena.initialView}>Voltar ao centro</button>{/if}
      </div>
    </div>
  </fieldset>

  <fieldset class="grupo">
    <legend>Pontos desta cena ({cena.hotspots.length})</legend>
    {#if cena.hotspots.length}
      <ul class="lista-pontos">
        {#each cena.hotspots as h (h.id)}
          <li>
            <button type="button" class="lista-pontos__item" onclick={() => onselecionarPonto(h.id)}>
              <span class="lista-pontos__tipo lista-pontos__tipo--{h.type}" aria-hidden="true"></span>
              <span>{h.label}</span>
              <small>{tipoLabel[h.type]}{h.type === 'navigation' ? ` → ${tour.scenes.find((s) => s.id === h.target)?.title ?? 'sem destino'}` : ''}</small>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="nota">Nenhum ponto ainda.</p>
    {/if}
    <div class="linha linha--botoes">
      <button type="button" class="btn btn--pequeno" onclick={() => onadicionarPonto('navigation')}>+ Navegação</button>
      <button type="button" class="btn btn--pequeno" onclick={() => onadicionarPonto('info')}>+ Informação</button>
    </div>
    {#if chegadas.length}
      <p class="nota">Chegam aqui: {chegadas.map((c) => c.cena.title).join(', ')}.</p>
    {:else if !ehInicial}
      <p class="nota nota--alerta">Nenhum ponto leva a esta cena. Ela só aparece pelo menu.</p>
    {/if}
  </fieldset>

  <fieldset class="grupo">
    <legend>Acessibilidade</legend>
    <div class="campo">
      <label for="c-alt">Texto alternativo (curto)</label>
      <input id="c-alt" bind:value={cena.a11y.alt} placeholder="Foto 360° de…" />
    </div>
    {#if cena.a11y.audioDescription}
      <div class="campo">
        <label for="c-ad">Audiodescrição</label>
        <textarea id="c-ad" rows="7" bind:value={cena.a11y.audioDescription.text} oninput={alterarAd}
          placeholder="Descreva o ambiente do geral para o particular: o que é, tamanho, luz, o que está à frente, à direita, à esquerda e atrás."></textarea>
        <small>{(cena.a11y.audioDescription.text ?? '').length} caracteres · cerca de {Math.max(1, Math.round((cena.a11y.audioDescription.text ?? '').split(/\s+/).filter(Boolean).length / 2.5))} s de fala</small>
      </div>
      <div class="linha">
        <div class="campo">
          <label for="c-adfonte">Origem do texto</label>
          <select id="c-adfonte" bind:value={cena.a11y.audioDescription.source}>
            <option value="human">Escrito por uma pessoa</option>
            <option value="ai">Rascunho de IA</option>
          </select>
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={cena.a11y.audioDescription.reviewed} />
          Revisado por uma pessoa
        </label>
      </div>
      <div class="linha linha--botoes">
        <button type="button" class="btn btn--pequeno" onclick={() => speech.say(cena.a11y.audioDescription.text)}>Ouvir com a voz do navegador</button>
        <button type="button" class="link" onclick={() => speech.stop()}>Parar</button>
      </div>
      <CampoMidia bind:valor={cena.a11y.audioDescription.audio} rotulo="Áudio gravado (opcional, URL)" accept="audio/*" previa={false}
        ajuda="Quando houver, o player usa a gravação no lugar da voz sintética." />
    {:else}
      <button type="button" class="link" onclick={garantirAd}>+ Escrever audiodescrição</button>
    {/if}
  </fieldset>

  <details class="grupo">
    <summary>Som ambiente <small>{cena.ambientSound?.src ? (cena.ambientSound.src.startsWith('sintetico:') ? '(gerado)' : '(arquivo)') : '(nenhum)'}</small></summary>
    {#if cena.ambientSound}
      <div class="campo">
        <label for="c-som">Arquivo de áudio (URL)</label>
        <input id="c-som" type="url" bind:value={cena.ambientSound.src} placeholder="https://…/ambiente.mp3" />
      </div>
      <div class="linha">
        <div class="campo">
          <label for="c-vol">Volume ({Math.round((cena.ambientSound.volume ?? 0.5) * 100)}%)</label>
          <input id="c-vol" type="range" min="0" max="1" step="0.05" bind:value={cena.ambientSound.volume} />
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={cena.ambientSound.recordedOnSite} />
          Gravado no próprio local
        </label>
      </div>
      <button type="button" class="link" onclick={() => delete cena.ambientSound}>Remover som ambiente</button>
    {:else}
      <button type="button" class="link" onclick={garantirSom}>+ Adicionar som ambiente</button>
    {/if}
  </details>

  <details class="grupo">
    <summary>Avançado</summary>
    <div class="campo">
      <label for="c-id">Identificador</label>
      <input id="c-id" value={cena.id} onchange={trocarId} />
      <small>Vai na URL (?scene=…). Ao trocar, os pontos que levam a esta cena são atualizados.</small>
      <button type="button" class="link" onclick={gerarId}>Gerar a partir do título</button>
    </div>
    <label class="check">
      <input type="checkbox" bind:checked={cena.hidden} />
      Esconder do menu (só se chega por pontos)
    </label>
  </details>

  <div class="linha linha--botoes">
    {#if !ehInicial}
      <button type="button" class="btn btn--pequeno" onclick={() => (tour.tour.startScene = cena.id)}>Tornar cena inicial</button>
    {:else}
      <span class="selo">Cena inicial do tour</span>
    {/if}
    <button type="button" class="btn btn--pequeno btn--perigo" onclick={onremover}>Excluir cena</button>
  </div>
</form>
