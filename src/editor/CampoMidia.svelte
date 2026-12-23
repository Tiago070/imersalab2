<script>
  /** Endereço de uma imagem ou de um áudio: cole uma URL ou escolha um arquivo do computador (fica no navegador até exportar). */
  import { ed, guardarFoto, urlVisivel } from './estado.svelte.js';
  import { TIPOS_DE_AUDIO } from './modelo.js';
  import { arquivoDoTour } from '../shared/tour.js';

  let { valor = $bindable(), rotulo, ajuda = '', tipo = 'imagem', accept, previa = true, onmudar } = $props();
  const id = `midia-${Math.random().toString(36).slice(2, 8)}`;
  const audio = $derived(tipo === 'audio');
  const aceitos = $derived(accept ?? (audio ? Object.keys(TIPOS_DE_AUDIO).map((e) => `.${e}`).join(',') : 'image/jpeg,image/png,image/webp'));
  const MAX_AUDIO_MB = 20;
  let arquivo;
  let ver = $state(null);
  let ocupado = $state(false);
  let erro = $state('');

  $effect(() => {
    const v = valor;
    ver = null;
    if (v && previa) urlVisivel(v).then((u) => v === valor && (ver = u && audio ? enderecoDoAudio(u) : u));
  });

  const enderecoDoAudio = (u) => {
    try {
      return arquivoDoTour(ed.tour.tour.id, u);
    } catch {
      return null; // endereço ainda pela metade
    }
  };

  /** Por que o arquivo de áudio não serve ('' quando serve). */
  async function problemaNoAudio(f) {
    if (!Object.hasOwn(TIPOS_DE_AUDIO, f.name.split('.').pop().toLowerCase())) return 'Use um arquivo MP3, M4A, AAC, OGG ou WAV.';
    const mb = f.size / 1024 / 1024;
    if (mb > MAX_AUDIO_MB) return `Este arquivo tem ${Math.round(mb)} MB, pesado demais para quem visita. Exporte em MP3 (128 kbps) e tente de novo.`;
    const url = URL.createObjectURL(f);
    const abriu = await new Promise((resolve) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => resolve(true);
      a.onerror = () => resolve(false);
      a.src = url;
    });
    URL.revokeObjectURL(url);
    return abriu ? '' : 'O navegador não conseguiu abrir este áudio. Exporte em MP3 e tente de novo.';
  }

  async function escolher(e) {
    const campo = e.currentTarget;
    const f = campo.files?.[0];
    if (!f) return;
    ocupado = true;
    erro = '';
    try {
      if (audio) erro = await problemaNoAudio(f);
      if (erro) return;
      valor = await guardarFoto(f);
      onmudar?.();
    } finally {
      ocupado = false;
      campo.value = '';
    }
  }
  const local = $derived(String(valor ?? '').startsWith('local:'));
</script>

<div class="campo campo--midia">
  <label for={id}>{rotulo}</label>
  {#if local}
    <p class="campo-midia__local nota--acao">Arquivo do computador, guardado neste navegador. <button type="button" class="btn btn--pequeno btn--perigo" onclick={() => (valor = '')}>Remover</button></p>
  {:else}
    <input {id} type={audio ? 'text' : 'url'} bind:value={valor} onchange={() => onmudar?.()} placeholder="https://…" />
  {/if}
  <div class="campo-midia__acoes">
    <button type="button" class="btn btn--pequeno" disabled={ocupado} onclick={() => arquivo.click()}>{ocupado ? 'Guardando…' : 'Escolher arquivo…'}</button>
    <input bind:this={arquivo} type="file" accept={aceitos} aria-label="Arquivo: {rotulo}" hidden onchange={escolher} />
  </div>
  {#if erro}<p class="nota nota--alerta" role="alert">{erro}</p>{/if}
  {#if ver && audio}<audio class="campo-midia__audio" src={ver} controls preload="none" aria-label="Ouvir: {rotulo}"></audio>
  {:else if ver}<img class="campo-midia__previa" src={ver} alt="" loading="lazy" />{/if}
  {#if ajuda}<small>{ajuda}</small>{/if}
</div>
