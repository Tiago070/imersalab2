<script>
  import CampoIcone from './CampoIcone.svelte';
  import { contar } from '../shared/texto.js';
  import { slugify, idLivre } from './modelo.js';

  let { tour, publicado = false } = $props(); // publicado: o endereço já foi divulgado e não muda

  const creditos = $derived((tour.tour.credits ?? []).join('\n'));
  function mudarCreditos(e) {
    tour.tour.credits = e.currentTarget.value.split('\n').map((l) => l.trim()).filter(Boolean);
  }
  function trocarIdTour(e) {
    tour.tour.id = slugify(e.currentTarget.value);
    e.currentTarget.value = tour.tour.id;
  }
  function novaCategoria() {
    const id = idLivre('categoria', tour.categories.map((c) => c.id));
    tour.categories.push({ id, name: 'Nova categoria', icon: '' });
  }
  function trocarIdCategoria(c, e) {
    const antigo = c.id;
    const outros = tour.categories.filter((x) => x !== c).map((x) => x.id);
    const novo = idLivre(e.currentTarget.value, outros);
    c.id = novo;
    for (const s of tour.scenes) if (s.category === antigo) s.category = novo;
    e.currentTarget.value = novo;
  }
  const emUso = (id) => tour.scenes.filter((s) => s.category === id).length;
  function removerCategoria(i) {
    tour.categories.splice(i, 1);
  }
</script>

<form class="form" onsubmit={(e) => e.preventDefault()} aria-label="Dados do tour">
  <div class="campo">
    <label for="t-titulo">Título do tour</label>
    <input id="t-titulo" bind:value={tour.tour.title} />
  </div>
  <div class="campo">
    <label for="t-sub">Subtítulo</label>
    <input id="t-sub" bind:value={tour.tour.subtitle} />
  </div>
  <div class="campo">
    <label for="t-inst">Instituição</label>
    <input id="t-inst" bind:value={tour.tour.institution} />
  </div>
  <div class="campo">
    <label for="t-inicio">Cena inicial</label>
    <select id="t-inicio" bind:value={tour.tour.startScene}>
      <option value="" disabled>Escolha…</option>
      {#each tour.scenes as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
    </select>
  </div>
  <fieldset class="grupo">
    <legend>Categorias ({tour.categories.length})</legend>
    <ul class="lista-cat">
      {#each tour.categories as c, i (c)}
        <li>
          <div class="linha">
            <div class="campo">
              <label for="cat-nome-{i}">Nome</label>
              <input id="cat-nome-{i}" bind:value={c.name} />
            </div>
            <div class="campo">
              <label for="cat-id-{i}">Identificador</label>
              <input id="cat-id-{i}" value={c.id} onchange={(e) => trocarIdCategoria(c, e)} />
            </div>
          </div>
          <CampoIcone bind:valor={c.icon} />
          <p class="nota nota--acao">
            {contar(emUso(c.id), 'cena', 'cenas')}.
            {#if emUso(c.id) === 0 && tour.categories.length > 1}
              <button type="button" class="btn btn--pequeno btn--perigo" onclick={() => removerCategoria(i)}>Remover categoria</button>
            {/if}
          </p>
        </li>
      {/each}
    </ul>
    <button type="button" class="btn btn--pequeno" onclick={novaCategoria}>+ Categoria</button>
  </fieldset>

  <details class="grupo">
    <summary>Endereço, idioma, créditos e licença</summary>
    <div class="linha">
      <div class="campo">
        <label for="t-id">Identificador</label>
        <input id="t-id" value={tour.tour.id} onchange={trocarIdTour} readonly={publicado} />
        <small>{publicado ? 'Fixo: mudar quebraria os links já divulgados.' : 'Endereço da página: tours/' + tour.tour.id + '/'}</small>
      </div>
      <div class="campo">
        <label for="t-lang">Idioma</label>
        <input id="t-lang" bind:value={tour.tour.lang} placeholder="pt-BR" />
      </div>
    </div>
    <div class="campo">
      <label for="t-cred">Créditos (um por linha)</label>
      <textarea id="t-cred" rows="3" value={creditos} onchange={mudarCreditos}></textarea>
    </div>
    <div class="linha">
      <div class="campo">
        <label for="t-lic">Licença do conteúdo</label>
        <input id="t-lic" bind:value={tour.tour.contentLicense} placeholder="CC-BY-NC-4.0" />
      </div>
      <div class="campo">
        <label for="t-contato">Contato</label>
        <input id="t-contato" bind:value={tour.tour.contact} placeholder="e-mail ou site" />
      </div>
    </div>
  </details>
</form>
