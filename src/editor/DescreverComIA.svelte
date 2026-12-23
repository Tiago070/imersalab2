<script>
  /**
   * Rascunho dos textos das cenas com o Gemini: chave (só na primeira vez), conferência dos nomes e do aviso
   * de privacidade, envio uma cena por vez e resultado. Nada sai do navegador antes do clique em "Escrever".
   */
  import Capa from './Capa.svelte';
  import { ed, fotoDaCena, guardarAvisoIA } from './estado.svelte.js';
  import { vistasParaIA } from './fotos.js';
  import { textosQueFaltam, aplicarRascunhoIA, mudarTitulo, tituloDeCamera, slugify, idLivre, renomearCena } from './modelo.js';
  import { lerChaveIA, guardarChaveIA, testarChaveIA, abrirSessaoIA } from '../shared/gemini.js';
  import { PAINEL } from '../shared/painel.js';

  let { onrevisar, onavisar } = $props();

  let dialogo;
  let etapa = $state('chave'); // chave | escolher | escrevendo | fim
  let chave = $state('');
  let testando = $state(false);
  let erro = $state('');
  let substituir = $state(false);
  let lista = $state([]); // { id, nome, usar, estado: '' | 'feito' | 'falhou', motivo }
  let sobre = $state('');
  let autorizado = $state(false);
  let feitas = $state(0);
  let atual = $state('');
  let pausa = $state('');
  let controle = null;

  const escolhidas = $derived(lista.filter((l) => l.usar));
  const semNome = $derived(escolhidas.filter((l) => tituloDeCamera(l.nome)).length);
  const falhas = $derived(escolhidas.filter((l) => l.estado === 'falhou'));
  const cenaDe = (id) => ed.tour?.scenes.find((s) => s.id === id);

  /** Abre para as cenas indicadas ou, sem `ids`, para todas com foto e algum texto em branco. */
  export function abrir(ids = null, { substituir: trocar = false } = {}) {
    const alvo = ed.tour.scenes.filter((s) => s.media.src && (ids ? ids.includes(s.id) : textosQueFaltam(s).includes('audiodescricao')));
    if (!alvo.length) return onavisar('Nenhuma cena com foto está sem audiodescrição.');
    if (PAINEL && !lerChaveIA()) return onavisar('A IA ainda não foi ligada pelo administrador. Você pode escrever os textos à mão.');
    substituir = trocar;
    lista = alvo.map((s) => ({ id: s.id, nome: s.title, usar: true, estado: '', motivo: '' }));
    autorizado = false;
    erro = '';
    feitas = 0;
    etapa = lerChaveIA() ? 'escolher' : 'chave';
    dialogo.showModal();
  }

  async function conectar(e) {
    e.preventDefault();
    erro = '';
    testando = true;
    try {
      await testarChaveIA(chave);
      guardarChaveIA(chave);
      chave = '';
      etapa = 'escolher';
    } catch (err) {
      erro = err.message;
    } finally {
      testando = false;
    }
  }

  function aplicarNomes() {
    for (const l of escolhidas) {
      const s = cenaDe(l.id);
      const nome = l.nome.trim();
      if (!s || !nome || nome === s.title) continue;
      const idDeCamera = tituloDeCamera(s.id);
      mudarTitulo(s, nome);
      // O endereço da cena também vinha do arquivo da câmera; num tour nunca publicado, dá para trocar.
      if (idDeCamera && !ed.base) {
        const novo = idLivre(slugify(nome), ed.tour.scenes.filter((x) => x !== s).map((x) => x.id));
        if (ed.cenaId === s.id) ed.cenaId = novo;
        renomearCena(ed.tour, s.id, novo);
        l.id = novo;
      }
    }
  }

  async function escrever(e) {
    e.preventDefault();
    if (semNome || !autorizado || !escolhidas.length) return;
    aplicarNomes();
    etapa = 'escrevendo';
    erro = '';
    feitas = 0;
    controle = new AbortController();
    const { signal } = controle;
    const descrever = abrirSessaoIA(lerChaveIA(), { sinal: signal, aviso: (t) => (pausa = t) });
    for (const l of escolhidas) {
      l.estado = '';
      l.motivo = '';
    }
    for (const l of [...escolhidas]) {
      const s = cenaDe(l.id);
      atual = s.title;
      try {
        const vistas = await vistasParaIA(await fotoDaCena(s), $state.snapshot(s.initialView));
        signal.throwIfAborted();
        const { tour } = ed.tour;
        const r = await descrever(
          { local: s.title, categoria: ed.tour.categories.find((c) => c.id === s.category)?.name, tour: tour.title, instituicao: tour.institution, sobre: sobre.trim() },
          vistas,
        );
        aplicarRascunhoIA(s, r, { substituir });
        guardarAvisoIA(s.id, r);
        l.estado = 'feito';
      } catch (err) {
        if (signal.aborted) break;
        l.estado = 'falhou';
        l.motivo = err.message;
        // Chave recusada, cota esgotada ou sem internet: insistir nas outras cenas não adianta.
        if (['chave', 'cota', 'rede'].includes(err.tipo)) {
          erro = err.message;
          break;
        }
      }
      feitas++;
    }
    pausa = '';
    controle = null;
    etapa = 'fim';
  }

  const prontas = $derived(escolhidas.filter((l) => l.estado === 'feito'));
  function revisar() {
    dialogo.close();
    onrevisar(prontas[0]?.id);
  }
  const minutos = $derived(Math.max(1, Math.round((escolhidas.length * 6) / 60)));
</script>

<dialog bind:this={dialogo} class="ed-dialogo ia" aria-labelledby="ia-titulo" oncancel={(e) => etapa === 'escrevendo' && e.preventDefault()}>
  {#if etapa === 'chave'}
    <form onsubmit={conectar}>
      <h2 id="ia-titulo">Conectar a IA (Gemini, gratuita)</h2>
      <p>A IA olha a foto e rascunha resumo, texto alternativo e audiodescrição. Você revisa. Só precisa conectar uma vez neste navegador.</p>
      <ol>
        <li>Abra <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> e entre com uma conta Google (maiores de 18 anos).</li>
        <li>Crie uma chave num projeto <b>sem faturamento</b>. Assim, quando a cota gratuita acaba, os pedidos só param e nada é cobrado.</li>
        <li>Copie e cole abaixo.</li>
      </ol>
      <div class="campo">
        <label for="ia-chave">Chave do Gemini</label>
        <input id="ia-chave" type="password" autocomplete="off" spellcheck="false" bind:value={chave} required />
      </div>
      {#if erro}<p class="nota nota--alerta" role="alert">{erro}</p>{/if}
      <p class="nota">A chave fica só neste navegador. Não use em computador compartilhado.</p>
      <div class="linha linha--botoes">
        <button type="submit" class="btn btn--primario" disabled={testando || !chave.trim()}>{testando ? 'Verificando…' : 'Conectar'}</button>
        <button type="button" class="btn" onclick={() => { dialogo.close(); onrevisar(lista[0]?.id); }}>Escrever à mão</button>
        <button type="button" class="btn" onclick={() => dialogo.close()}>Cancelar</button>
      </div>
    </form>
  {:else if etapa === 'escolher'}
    <form onsubmit={escrever}>
      <h2 id="ia-titulo">{substituir ? 'Escrever de novo com IA' : 'Rascunhar textos com IA'}</h2>
      <p>
        {substituir ? 'Troca a audiodescrição e o texto alternativo desta cena. O resumo já escrito fica.' : 'Preenche só o que está em branco.'}
        A IA não sabe que lugar é: confira o nome de cada um.
      </p>
      <ul class="ia__lista" aria-label="Cenas">
        {#each lista as l, i (l)}
          <li>
            <input type="checkbox" bind:checked={l.usar} aria-label="Incluir {l.nome || `cena ${i + 1}`}" />
            <Capa src={cenaDe(l.id)?.media.thumb || cenaDe(l.id)?.media.src} largura={160} classe="ia__capa" />
            <div class="campo">
              <label for="ia-nome-{i}" class="sr-only">Nome do local {i + 1}</label>
              <input id="ia-nome-{i}" bind:value={l.nome} aria-invalid={l.usar && tituloDeCamera(l.nome)} aria-describedby={l.usar && tituloDeCamera(l.nome) ? `ia-falta-${i}` : undefined} />
              {#if l.usar && tituloDeCamera(l.nome)}<small id="ia-falta-{i}" class="nota--alerta">Que lugar é este? Escreva o nome.</small>{/if}
            </div>
          </li>
        {/each}
      </ul>
      <div class="campo">
        <label for="ia-sobre">O que a foto não mostra (opcional)</label>
        <textarea id="ia-sobre" rows="2" maxlength="600" bind:value={sobre} placeholder="Ex.: prédio de 1998, atende cerca de 200 alunos por dia"></textarea>
      </div>
      <div class="ia__aviso">
        <p><b>O que sai do seu computador:</b> quatro vistas reduzidas de cada foto e os nomes acima, enviados ao Google. Na versão gratuita, o Google pode usar esse conteúdo para melhorar os produtos dele, e <b>pessoas podem ler e ver</b> o que foi enviado (<a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener">termos</a>). Não envie fotos com pessoas reconhecíveis, telas, documentos ou áreas restritas.</p>
        <label class="check">
          <input type="checkbox" bind:checked={autorizado} />
          O local autorizou o uso destas fotos com IA, e nada aqui é confidencial.
        </label>
      </div>
      {#if semNome}<p class="nota nota--alerta" role="status">{semNome} {semNome === 1 ? 'local está' : 'locais estão'} sem nome.</p>{/if}
      <div class="linha linha--botoes">
        <button type="submit" class="btn btn--primario" disabled={!escolhidas.length || !autorizado || semNome > 0}>Escrever {escolhidas.length} {escolhidas.length === 1 ? 'rascunho' : 'rascunhos'}</button>
        <button type="button" class="btn" onclick={() => dialogo.close()}>Cancelar</button>
        <span class="nota">Cerca de {minutos} min</span>
      </div>
    </form>
  {:else if etapa === 'escrevendo'}
    <div class="ia__andamento">
      <h2 id="ia-titulo">Escrevendo os rascunhos</h2>
      <progress max={escolhidas.length} value={feitas} aria-label="Cenas prontas"></progress>
      <p role="status">{feitas} de {escolhidas.length}. Agora: {atual}</p>
      {#if pausa}<p class="nota">{pausa}</p>{/if}
      <p class="nota">Deixe esta aba aberta. Cada texto é salvo assim que chega.</p>
      <button type="button" class="btn" onclick={() => controle?.abort(new Error('Interrompido'))}>Parar</button>
    </div>
  {:else}
    <div class="ia__andamento">
      <h2 id="ia-titulo">{prontas.length} {prontas.length === 1 ? 'rascunho pronto' : 'rascunhos prontos'}</h2>
      {#if erro}<p class="nota nota--alerta" role="alert">{erro}</p>{/if}
      {#if prontas.length}<p>A IA erra: pode trocar objetos, direções e quantidades. Os textos só contam como prontos depois que você aprovar cada um.</p>{/if}
      {#if falhas.length}
        <ul class="ia__falhas">{#each falhas as l (l)}<li><b>{l.nome}:</b> {l.motivo}</li>{/each}</ul>
      {/if}
      <div class="linha linha--botoes">
        {#if prontas.length}<button type="button" class="btn btn--primario" onclick={revisar}>Revisar agora</button>{/if}
        {#if escolhidas.length > prontas.length}<button type="button" class="btn" onclick={() => { lista = escolhidas.filter((l) => l.estado !== 'feito'); etapa = 'escolher'; erro = ''; }}>Tentar o que faltou</button>{/if}
        <button type="button" class="btn" onclick={() => dialogo.close()}>Fechar</button>
      </div>
    </div>
  {/if}
</dialog>
