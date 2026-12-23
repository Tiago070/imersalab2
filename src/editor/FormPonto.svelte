<script>
  import CampoIcone from './CampoIcone.svelte';
  import CampoMidia from './CampoMidia.svelte';
  import EscolhaCena from './EscolhaCena.svelte';
  import { ajustarTipo, slugify, idLivre, temPontoPara } from './modelo.js';
  import { ed } from './estado.svelte.js';

  let { ponto, cena, tour, vista, olharPara, onremover, onduplicar, onirpara, oncriarvolta } = $props();

  const TIPOS = [
    ['navigation', 'Navegação (leva a outra cena)'],
    ['info', 'Informação (abre um cartão)'],
    ['media', 'Mídia (cartão com imagem ou vídeo)'],
    ['sound', 'Som (cartão com um áudio)'],
    ['sensory-bridge', 'Ponte sensorial (experiência no local físico)'],
  ];
  const HAPTICOS = [
    ['', 'Padrão'],
    ['edge', 'Borda (pulso curto)'],
    ['event', 'Evento (dois pulsos)'],
    ['level-1', 'Intensidade 1'],
    ['level-3', 'Intensidade 3'],
    ['level-5', 'Intensidade 5'],
  ];

  const temCartao = $derived(['info', 'media', 'sound', 'sensory-bridge'].includes(ponto.type) || !!ponto.card);
  const cenaDestino = $derived(tour.scenes.find((s) => s.id === ponto.target));
  const faltaVolta = $derived(ponto.type === 'navigation' && cenaDestino && !temPontoPara(cenaDestino, cena.id));

  function trocarTipo(e) {
    ponto.type = e.currentTarget.value;
    ajustarTipo(ponto);
  }
  function escolherDestino(id) {
    ponto.target = id;
    const s = tour.scenes.find((x) => x.id === ponto.target);
    if (s && (!ponto.label || ponto.label === 'Ir para…')) ponto.label = s.title;
  }
  function trocarId(e) {
    const novo = slugify(e.currentTarget.value);
    const outros = cena.hotspots.filter((h) => h !== ponto).map((h) => h.id);
    ponto.id = outros.includes(novo) ? idLivre(novo, outros) : novo;
    ed.pontoId = ponto.id;
    e.currentTarget.value = ponto.id;
  }
  function trazerParaVista() {
    const v = vista();
    ponto.position.yaw = v.yaw;
    ponto.position.pitch = v.pitch;
  }
  function garantirLink() {
    ponto.card.link ??= { href: '', label: 'Saiba mais' };
  }
</script>

<form class="form" onsubmit={(e) => e.preventDefault()} aria-label="Ponto selecionado">
  <div class="campo">
    <label for="p-rotulo">Rótulo (nome que aparece no ponto)</label>
    <input id="p-rotulo" bind:value={ponto.label} required />
  </div>

  <div class="campo">
    <label for="p-tipo">Tipo</label>
    <select id="p-tipo" value={ponto.type} onchange={trocarTipo}>
      {#each TIPOS as [v, t] (v)}<option value={v}>{t}</option>{/each}
    </select>
  </div>

  {#if ponto.type === 'navigation'}
    <EscolhaCena {tour} valor={ponto.target} excluir={cena.id} onescolher={escolherDestino} />
    {#if cenaDestino}
      <div class="linha linha--botoes">
        <button type="button" class="btn btn--pequeno" onclick={() => onirpara(cenaDestino.id)} title="Também: duplo clique no ponto">Ir para "{cenaDestino.title}" →</button>
      </div>
      {#if faltaVolta}
        <p class="nota nota--alerta nota--acao">
          Em "{cenaDestino.title}" não há ponto que volte para cá.
          <button type="button" class="btn btn--pequeno" onclick={oncriarvolta}>Criar o ponto de volta</button>
        </p>
      {/if}
    {/if}
  {/if}

  <fieldset class="grupo">
    <legend>Posição na foto</legend>
    <div class="linha">
      <div class="campo">
        <label for="p-yaw">Horizontal (°)</label>
        <input id="p-yaw" type="number" min="-180" max="180" step="0.1" bind:value={ponto.position.yaw} />
      </div>
      <div class="campo">
        <label for="p-pitch">Vertical (°)</label>
        <input id="p-pitch" type="number" min="-90" max="90" step="0.1" bind:value={ponto.position.pitch} />
      </div>
    </div>
    <div class="linha linha--botoes">
      <button type="button" class="btn btn--pequeno" onclick={trazerParaVista}>Mover para o centro da vista</button>
      <button type="button" class="btn btn--pequeno" onclick={() => olharPara(ponto.position)}>Olhar para o ponto</button>
    </div>
    <small>Arraste o ponto na foto, ou use as setas do teclado (Shift move mais).</small>
  </fieldset>

  <CampoIcone bind:valor={ponto.icon} ajuda={ponto.type === 'navigation' ? 'Vazio = usa o ícone da cena de destino.' : ''} />

  {#if temCartao && ponto.card}
    <fieldset class="grupo">
      <legend>Cartão de informação</legend>
      <div class="campo">
        <label for="p-ctitulo">Título</label>
        <input id="p-ctitulo" bind:value={ponto.card.title} />
      </div>
      <div class="campo">
        <label for="p-ctexto">Texto</label>
        <textarea id="p-ctexto" rows="5" bind:value={ponto.card.text}></textarea>
      </div>
      <CampoMidia bind:valor={ponto.card.image} rotulo="Imagem (opcional)" />
      {#if ponto.card.image}
        <div class="campo">
          <label for="p-calt">Texto alternativo da imagem</label>
          <input id="p-calt" bind:value={ponto.card.imageAlt} placeholder="Descreva o que a imagem mostra" />
        </div>
      {/if}
      <div class="campo">
        <label for="p-cvideo">Vídeo (URL, opcional)</label>
        <input id="p-cvideo" type="url" bind:value={ponto.card.video} placeholder="https://…" />
      </div>
      <CampoMidia bind:valor={ponto.card.audio} rotulo={ponto.type === 'sound' ? 'Áudio' : 'Áudio (opcional)'} tipo="audio"
        ajuda={ponto.type === 'sound' ? 'Toca assim que a pessoa abre o ponto. Escreva no texto o que se ouve, para quem não ouve.' : ''} />
      {#if ponto.card.link}
        <div class="linha">
          <div class="campo">
            <label for="p-lhref">Link</label>
            <input id="p-lhref" bind:value={ponto.card.link.href} placeholder="https://…" />
          </div>
          <div class="campo">
            <label for="p-llabel">Texto do link</label>
            <input id="p-llabel" bind:value={ponto.card.link.label} />
          </div>
        </div>
        <button type="button" class="btn btn--pequeno btn--perigo" onclick={() => delete ponto.card.link}>Remover link</button>
      {:else}
        <button type="button" class="btn btn--pequeno btn--suave" onclick={garantirLink}>+ Adicionar link</button>
      {/if}
    </fieldset>
  {:else if ponto.type === 'navigation' && !ponto.card}
    <button type="button" class="btn btn--pequeno btn--suave" onclick={() => (ponto.card = { title: ponto.label, text: '' })}>+ Adicionar cartão a este ponto</button>
  {/if}

  <details class="grupo">
    <summary>Acessibilidade {ponto.a11y?.description ? '(preenchida)' : '(sem descrição)'}</summary>
    <div class="campo">
      <label for="p-desc">Descrição para o modo áudio e leitores de tela</label>
      <textarea id="p-desc" rows="3" bind:value={ponto.a11y.description} placeholder="O que a pessoa encontra ao ativar este ponto"></textarea>
    </div>
    <div class="campo">
      <label for="p-hap">Vibração</label>
      <select id="p-hap" bind:value={ponto.a11y.haptic}>
        {#each HAPTICOS as [v, t] (v)}<option value={v}>{t}</option>{/each}
      </select>
    </div>
  </details>

  <details class="grupo">
    <summary>Avançado</summary>
    <div class="campo">
      <label for="p-id">Identificador</label>
      <input id="p-id" value={ponto.id} onchange={trocarId} />
      <small>Usado em links diretos. Letras minúsculas, números e hífens.</small>
    </div>
  </details>

  <div class="linha linha--botoes">
    <button type="button" class="btn btn--pequeno" onclick={onduplicar}>Duplicar</button>
    <button type="button" class="btn btn--pequeno btn--perigo" onclick={onremover}>Excluir ponto</button>
  </div>
</form>
