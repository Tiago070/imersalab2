<script module>
  // Fica aberto (ou fechado) ao passar de uma cena para outra: quem está pondo sons faz isso em várias seguidas.
  let aberto = $state(false);
</script>

<script>
  /** Som ambiente de uma cena: nenhum, gerado pelo navegador (paisagem) ou uma gravação. */
  import CampoMidia from './CampoMidia.svelte';
  import { ambiente, NOMES_PAISAGENS, paisagemDe } from '../player/ambiente.js';

  let { cena } = $props();

  const som = $derived(cena.ambientSound);
  const paisagem = $derived(paisagemDe(som?.src));
  const escolha = $derived(!som ? '' : paisagem ?? 'gravacao');
  let ouvindo = $state(false);

  function escolher(e) {
    const v = e.currentTarget.value;
    parar();
    if (!v) delete cena.ambientSound;
    // Som gerado nunca é gravação do local; para um arquivo, quem envia confirma na caixa abaixo.
    else cena.ambientSound = { src: v === 'gravacao' ? '' : `sintetico:${v}`, volume: som?.volume ?? 0.5, recordedOnSite: false };
  }
  function parar() {
    if (!ouvindo) return;
    ouvindo = false;
    ambiente.ligar(false, { lembrar: false });
  }
  async function ouvir() {
    ambiente.mudarCena($state.snapshot(cena));
    ouvindo = true;
    await ambiente.ligar(true, { lembrar: false });
  }
  // Trocar de cena ou de aba para o som.
  $effect(() => {
    void cena.id;
    return parar;
  });
</script>

<svelte:document onvisibilitychange={() => document.hidden && parar()} />

<details class="grupo" bind:open={aberto}>
  <summary>Som ambiente <small>{escolha === '' ? '(nenhum)' : paisagem ? '(gerado)' : '(gravação)'}</small></summary>
  <div class="campo">
    <label for="c-som">Som desta cena</label>
    <select id="c-som" value={escolha} onchange={escolher}>
      <option value="">Nenhum</option>
      <option value="gravacao">Gravação (arquivo de áudio)</option>
      <optgroup label="Gerado pelo navegador (ilustrativo)">
        {#each Object.entries(NOMES_PAISAGENS) as [id, nome] (id)}<option value={id}>{nome[0].toUpperCase() + nome.slice(1)}</option>{/each}
      </optgroup>
    </select>
    <small>Só toca quando o visitante liga o botão Som.</small>
  </div>
  {#if som}
    {#if !paisagem}
      <CampoMidia bind:valor={som.src} rotulo="Gravação" tipo="audio" ajuda="De 30 s a 2 min, em MP3; repete em laço. Evite vozes que identifiquem alguém." />
      <label class="check">
        <input type="checkbox" bind:checked={som.recordedOnSite} />
        Gravado no próprio local (sem isto, o player avisa que o som é ilustrativo)
      </label>
    {/if}
    <div class="campo">
      <label for="c-vol">Volume ({Math.round((som.volume ?? 0.5) * 100)}%)</label>
      <input id="c-vol" type="range" min="0" max="1" step="0.05" bind:value={som.volume} onchange={() => ouvindo && ouvir()} />
    </div>
    {#if paisagem}
      <button type="button" class="btn btn--pequeno" onclick={() => (ouvindo ? parar() : ouvir())}>{ouvindo ? 'Parar o som' : 'Ouvir este som'}</button>
    {/if}
  {/if}
</details>
