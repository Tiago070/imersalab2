<script>
  /** Tela inicial do editor: tours publicados e rascunhos deste navegador. */
  import { onMount } from 'svelte';
  import Capa from './Capa.svelte';
  import { ed, listarTours, abrirRascunho, abrirPublicado, excluirRascunho } from './estado.svelte.js';
  import { tourHomeUrl } from '../shared/tour.js';
  import { PAINEL } from '../shared/painel.js';

  let { onnovo, onimportar, onavisar, ontutorial } = $props();
  let tours = $state(null);
  let falhas = $state([]);
  let abrindo = $state('');

  export async function atualizar() {
    const r = await listarTours();
    tours = r.lista;
    falhas = r.falhas;
  }
  onMount(atualizar);
  // Conectar ou desconectar o GitHub muda o que dá para ver.
  let conectado = ed.github;
  $effect(() => {
    if (ed.github === conectado) return;
    conectado = ed.github;
    atualizar();
  });

  const chaveDe = (t) => t.rascunho?.chave ?? t.id;
  async function abrir(t) {
    abrindo = chaveDe(t);
    try {
      if (t.rascunho) await abrirRascunho(t.rascunho.chave);
      else await abrirPublicado(t.id);
    } catch (err) {
      onavisar(err.message);
    } finally {
      abrindo = '';
    }
  }
  async function excluir(t) {
    const txt = t.servidor
      ? `Descartar as mudanças de "${t.titulo}" que ainda não foram gravadas no servidor?`
      : t.naMain
      ? `Descartar as mudanças não publicadas de "${t.titulo}"? O tour publicado continua como está.`
      : t.pr
        ? `Excluir o rascunho de "${t.titulo}" deste navegador? O PR #${t.pr.numero}, já enviado, continua aberto.`
        : `Excluir o tour "${t.titulo}"? Ele só existe neste navegador, com as fotos. Não dá para desfazer.`;
    if (!confirm(txt)) return;
    await excluirRascunho(t.rascunho.chave);
    await atualizar();
    onavisar(t.naMain ? 'Rascunho descartado.' : 'Tour excluído deste navegador.');
  }
  const quando = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
</script>

<main class="meus-tours">
  <div class="meus-tours__cab">
    <h1>Meus tours</h1>
    <div class="linha--botoes">
      <button type="button" class="btn btn--suave" onclick={ontutorial}>Ver o tutorial</button>
      <button type="button" class="btn" onclick={onimportar}>Importar…</button>
      <button type="button" class="btn btn--primario" id="novo-tour" onclick={() => onnovo(new Set((tours ?? []).map((t) => t.id)))} disabled={!tours}>+ Novo tour</button>
    </div>
  </div>
  {#each falhas as f (f)}<p class="nota nota--alerta" role="alert">{f}</p>{/each}
  {#if !tours}
    <p role="status">Carregando os tours…</p>
  {:else}
    {#if !tours.length}<p>Você ainda não tem tours. Comece por "+ Novo tour".</p>{/if}
    <ul class="meus-tours__lista">
      {#each tours as t (chaveDe(t))}
        <li class="cartao-tour">
          <Capa src={t.capa} largura={480} icone="map" classe="cartao-tour__capa" />
          <div class="cartao-tour__corpo">
            <h2>{t.titulo}</h2>
            <p>{[t.instituicao, t.cenas === null ? '' : `${t.cenas} ${t.cenas === 1 ? 'cena' : 'cenas'}`].filter(Boolean).join(' · ')}</p>
            <p class="cartao-tour__selos">
              {#if t.dono}<span class="selo">De {t.dono}</span>{/if}
              {#if t.pendente}<span class="selo selo--pr">Aguardando aprovação</span>{/if}
              {#if t.suspenso}<span class="selo selo--pr">Tirado do ar pelo administrador</span>{/if}
              {#if t.noSite}<span class="selo">No ar</span>{:else if t.servidor}{#if !t.pendente && !t.suspenso}<span class="selo">Gravado, fora do ar</span>{/if}{:else if t.naMain}<span class="selo">Publicado, site atualizando</span>{/if}
              {#if t.pr}<a class="selo selo--pr" href={t.pr.url} target="_blank" rel="noopener">PR #{t.pr.numero} aguardando</a>{/if}
              {#if t.rascunho}<span class="selo selo--rascunho">Rascunho de {quando(t.rascunho.salvoEm)}</span>{/if}
            </p>
            {#if t.recado}<p><b>Recado do administrador:</b> {t.recado}</p>{/if}
            <div class="linha--botoes">
              <button type="button" class="btn btn--primario btn--pequeno" disabled={Boolean(abrindo)} onclick={() => abrir(t)} aria-label="{t.rascunho ? 'Continuar' : 'Editar'} {t.titulo}">
                {abrindo === chaveDe(t) ? 'Abrindo…' : t.rascunho ? 'Continuar' : 'Editar'}
              </button>
              {#if t.noSite}<a class="btn btn--pequeno" href={t.url ?? tourHomeUrl(t.id)} target="_blank" rel="noopener" aria-label="Ver página de {t.titulo}">Ver página</a>{/if}
              {#if t.rascunho}
                <button type="button" class="btn btn--pequeno btn--perigo" onclick={() => excluir(t)} aria-label="{t.naMain ? 'Descartar rascunho de' : 'Excluir'} {t.titulo}">{t.naMain ? 'Descartar rascunho' : 'Excluir'}</button>
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>
    {#if PAINEL}<p class="nota">O que você edita fica neste navegador até usar o botão Gravar.</p>{/if}
    <p class="nota">Rascunhos ficam só neste navegador. Para levar a outro computador ou guardar uma cópia, abra o tour e use Mais › Exportar pacote .zip; depois, Importar.</p>
  {/if}
</main>
