<script>
  /** Assistente de tour novo: nome, fotos e marca. Só o primeiro passo é obrigatório. */
  import { tick } from 'svelte';
  import CamposCores from './CamposCores.svelte';
  import { criarTour, problemaNoId, tituloDoArquivo } from './estado.svelte.js';
  import { slugify } from './modelo.js';

  const PASSOS = ['Nome', 'Fotos 360°', 'Marca'];
  const vazio = () => ({ titulo: '', instituicao: '', id: '', fotos: [], logo: null, marca: {}, intro: '' });

  let dialogo;
  let titulo = $state();
  let passo = $state(0);
  let d = $state(vazio());
  let idManual = $state(false);
  let usados = $state.raw(new Set());
  let progresso = $state('');
  let erro = $state('');

  const id = $derived(idManual ? d.id : d.titulo.trim() ? slugify(d.titulo) : '');
  const problema = $derived(id ? problemaNoId(id, usados) : '');
  const site = `${location.origin}${import.meta.env.BASE_URL}tours/`;

  export function abrir(ids) {
    usados = ids;
    d = vazio();
    idManual = false;
    passo = 0;
    erro = '';
    dialogo.showModal();
  }
  async function irPara(n) {
    passo = n;
    await tick();
    titulo.focus(); // quem usa leitor de tela ouve o passo novo
  }
  function escolherFotos(e) {
    const novas = [...(e.currentTarget.files ?? [])];
    e.currentTarget.value = '';
    d.fotos = [...d.fotos, ...novas.filter((f) => !d.fotos.some((x) => x.name === f.name && x.size === f.size))];
  }
  async function avancar(e) {
    e.preventDefault();
    if (problema) return;
    if (passo < PASSOS.length - 1) return irPara(passo + 1);
    erro = '';
    progresso = 'Criando o tour…';
    try {
      await criarTour(
        { id, titulo: d.titulo.trim(), instituicao: d.instituicao.trim(), fotos: d.fotos, logo: d.logo, cor: d.marca.color, destaque: d.marca.accent, intro: d.intro.trim() },
        (t) => (progresso = t),
      );
      dialogo.close();
    } catch (err) {
      erro = `Não foi possível criar o tour: ${err.message}`;
    } finally {
      progresso = '';
    }
  }
</script>

<dialog bind:this={dialogo} class="ed-dialogo novo-tour" aria-labelledby="novo-titulo" oncancel={(e) => progresso && e.preventDefault()}>
  <form onsubmit={avancar}>
    <p class="novo-tour__passo">Passo {passo + 1} de {PASSOS.length}</p>
    <h2 id="novo-titulo" tabindex="-1" bind:this={titulo}>Novo tour: {PASSOS[passo]}</h2>
    {#if passo === 0}
      <div class="campo">
        <label for="n-titulo">Nome do tour</label>
        <input id="n-titulo" bind:value={d.titulo} required maxlength="90" placeholder="Ex.: Tour do Museu da Cidade" autocomplete="off" />
      </div>
      <div class="campo">
        <label for="n-inst">Instituição ou empresa</label>
        <input id="n-inst" bind:value={d.instituicao} required maxlength="90" placeholder="Ex.: Museu da Cidade" autocomplete="off" />
      </div>
      <div class="campo">
        <label for="n-id">Endereço da página</label>
        <input id="n-id" value={id} required aria-describedby="n-id-ajuda" autocomplete="off" spellcheck="false"
          onchange={(e) => { idManual = Boolean(e.currentTarget.value.trim()); d.id = idManual ? slugify(e.currentTarget.value) : ''; e.currentTarget.value = id; }} />
        <small id="n-id-ajuda">{site}<b>{id || '…'}</b>/ (não muda depois de publicar)</small>
        {#if problema}<p class="nota nota--alerta" role="alert">{problema}</p>{/if}
      </div>
    {:else if passo === 1}
      <p>Escolha as fotos 360° (JPEG, largura igual a duas vezes a altura). Cada foto vira uma cena, com o nome do arquivo como título.</p>
      <div class="campo">
        <label for="n-fotos">Fotos 360°</label>
        <input id="n-fotos" type="file" accept="image/jpeg" multiple onchange={escolherFotos} />
      </div>
      {#if d.fotos.length}
        <ul class="novo-tour__fotos" aria-label="Fotos escolhidas">
          {#each d.fotos as f (f)}
            <li><span>{tituloDoArquivo(f.name)}</span> <button type="button" class="btn btn--pequeno btn--perigo" onclick={() => (d.fotos = d.fotos.filter((x) => x !== f))} aria-label="Tirar {f.name}">Tirar</button></li>
          {/each}
        </ul>
      {:else}
        <p class="nota">Ainda não tem as fotos? Pode pular e adicionar depois.</p>
      {/if}
    {:else}
      <p>Aparecem na página de apresentação do tour. Tudo pode ser mudado depois, na aba Página.</p>
      <div class="campo">
        <label for="n-logo">Logo (PNG, JPEG ou WebP)</label>
        <input id="n-logo" type="file" accept="image/png,image/jpeg,image/webp" onchange={(e) => (d.logo = e.currentTarget.files?.[0] ?? null)} />
        {#if d.logo}<small>Escolhida: {d.logo.name}</small>{/if}
      </div>
      <CamposCores marca={d.marca} />
      <div class="campo">
        <label for="n-intro">Frase de abertura</label>
        <textarea id="n-intro" rows="2" maxlength="240" bind:value={d.intro} placeholder="Ex.: Caminhe pelas salas e pelo jardim do museu sem sair de casa."></textarea>
      </div>
    {/if}
    {#if erro}<p class="nota nota--alerta" role="alert">{erro}</p>{/if}
    <p class="nota" role="status">{progresso}</p>
    <div class="linha linha--botoes">
      <button type="submit" class="btn btn--primario" disabled={Boolean(progresso)}>
        {passo === 2 ? 'Criar tour' : passo === 1 && !d.fotos.length ? 'Pular' : 'Continuar'}
      </button>
      {#if passo > 0}<button type="button" class="btn" disabled={Boolean(progresso)} onclick={() => irPara(passo - 1)}>Voltar</button>{/if}
      <button type="button" class="btn" disabled={Boolean(progresso)} onclick={() => dialogo.close()}>Cancelar</button>
    </div>
  </form>
</dialog>
