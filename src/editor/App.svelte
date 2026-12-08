<script>
  import { onMount } from 'svelte';
  import Viewer360 from './Viewer360.svelte';
  import FormTour from './FormTour.svelte';
  import FormCena from './FormCena.svelte';
  import FormPonto from './FormPonto.svelte';
  import {
    ed, cenaAtual, pontoAtual, iniciar, registrarMudanca, historico, desfazer, refazer,
    abrirDoSite, abrirArquivo, abrirNovo, guardarFoto, publicar,
  } from './estado.svelte.js';
  import { verificarToken, guardarToken, esquecerToken, REPO } from '../shared/github.js';
  import { lerConfigR2, guardarConfigR2, esquecerConfigR2, testarR2, PADRAO as R2_PADRAO } from '../shared/r2.js';
  import { enviarFotosNovas, contarFotosNovas } from './fotos.js';
  import { novaCena, novoPonto, idLivre, removerCena, pontosQueLevamA } from './modelo.js';
  import { validar } from './validar.js';
  import { exportarJson, exportarPacote } from './exportar.js';
  import { salvarRascunho } from '../shared/rascunho.js';
  import { iconHtml, hotspotIconName } from '../player/markers.js';

  const BASE = import.meta.env.BASE_URL;
  const TOURS_DO_SITE = [{ id: 'campus-ceres', nome: 'Tour do Campus Ceres' }];

  let viewer = $state();
  let resultado = $state({ erros: [], avisos: [], acessibilidade: { score: 0, done: 0, total: 0 } });
  let verProblemas = $state(false);
  let busca = $state('');
  let rotulos = $state(true);
  let mensagem = $state('');
  let inputJson;
  let inputFotos;
  let dialogoGithub;
  let tokenDigitado = $state('');
  let erroToken = $state('');
  let conectando = $state(false);
  let publicando = $state(false);
  let linkPr = $state(null); // { url, numero, novo }
  let dialogoR2;
  let r2 = $state(lerConfigR2());
  let formR2 = $state({ conta: '', chaveId: '', segredo: '', bucket: R2_PADRAO.bucket, publica: R2_PADRAO.publica });
  let erroR2 = $state('');
  let testandoR2 = $state(false);
  const fotosNovas = $derived(ed.tour ? contarFotosNovas(ed.tour) : 0);

  const cena = $derived(cenaAtual());
  const ponto = $derived(pontoAtual());
  const cenasFiltradas = $derived(
    (ed.tour?.scenes ?? []).filter((s) => !busca || `${s.title} ${s.id}`.toLowerCase().includes(busca.toLowerCase())),
  );

  onMount(iniciar);

  // Salva e valida 400 ms depois da última mudança.
  let espera;
  $effect(() => {
    if (!ed.tour) return;
    const json = JSON.stringify(ed.tour);
    clearTimeout(espera);
    espera = setTimeout(() => {
      registrarMudanca(json);
      resultado = validar(JSON.parse(json));
    }, 400);
  });

  /** Fecha o menu suspenso (details) em que o botão clicado está. */
  function fecharMenus(e) {
    if (e.target.closest('.menu-suspenso__lista button')) e.target.closest('details').open = false;
  }

  function avisar(texto) {
    mensagem = texto;
    linkPr = null;
    clearTimeout(avisar.t);
    avisar.t = setTimeout(() => (mensagem = ''), 6000);
  }

  // ------------------------------------------------------------ seleção
  function selecionarCena(id) {
    ed.cenaId = id;
    ed.pontoId = null;
    ed.aba = 'cena';
    ed.posicionando = null;
  }
  function selecionarPonto(id) {
    ed.pontoId = id;
    ed.aba = 'ponto';
    const h = cena?.hotspots.find((x) => x.id === id);
    h && (h.a11y ??= {});
  }
  function irParaErro(e) {
    if (e.cena) selecionarCena(e.cena);
    else ed.aba = 'tour';
    if (e.ponto) selecionarPonto(e.ponto);
    verProblemas = false;
  }

  // ------------------------------------------------------------ cenas
  function adicionarCena() {
    const c = novaCena(ed.tour);
    ed.tour.scenes.push(c);
    if (!ed.tour.tour.startScene) ed.tour.tour.startScene = c.id;
    selecionarCena(c.id);
  }
  const tituloDoArquivo = (nome) => {
    const t = nome.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    return t ? t[0].toUpperCase() + t.slice(1) : 'Nova cena';
  };
  async function adicionarCenasDeFotos(e) {
    const files = [...(e.currentTarget.files ?? [])];
    e.currentTarget.value = '';
    let ultima;
    for (const f of files) {
      const src = await guardarFoto(f);
      const c = novaCena(ed.tour, { titulo: tituloDoArquivo(f.name), src });
      ed.tour.scenes.push(c);
      ultima = c.id;
    }
    if (!ed.tour.tour.startScene && ed.tour.scenes[0]) ed.tour.tour.startScene = ed.tour.scenes[0].id;
    if (ultima) selecionarCena(ultima);
    avisar(`${files.length} cena(s) criada(s). Revise os títulos e ligue as cenas com pontos de navegação.`);
  }
  function excluirCena() {
    const chegam = pontosQueLevamA(ed.tour, cena.id).length;
    const txt = `Excluir a cena "${cena.title}"?` + (chegam ? ` ${chegam} ponto(s) de outras cenas que levam a ela também serão removidos.` : '');
    if (!confirm(txt)) return;
    const i = ed.tour.scenes.indexOf(cena);
    removerCena(ed.tour, cena.id);
    selecionarCena(ed.tour.scenes[Math.min(i, ed.tour.scenes.length - 1)]?.id ?? null);
  }
  function moverCena(s, delta) {
    const lista = ed.tour.scenes;
    const i = lista.indexOf(s);
    const j = i + delta;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }

  // ------------------------------------------------------------ pontos
  function comecarPonto(tipo) {
    ed.posicionando = ed.posicionando === tipo ? null : tipo;
  }
  function criarPonto(yaw, pitch, tipo = ed.posicionando) {
    const p = novoPonto(cena, { tipo, yaw, pitch });
    cena.hotspots.push(p);
    ed.posicionando = null;
    selecionarPonto(p.id);
  }
  function adicionarPontoNaVista(tipo) {
    const v = viewer.vista();
    criarPonto(v.yaw, v.pitch, tipo);
  }
  function aoClicarNaFoto(yaw, pitch) {
    if (ed.posicionando) criarPonto(yaw, pitch);
  }
  function aoMoverPonto(id, yaw, pitch) {
    const h = cena.hotspots.find((x) => x.id === id);
    if (!h) return;
    h.position.yaw = yaw;
    h.position.pitch = pitch;
    selecionarPonto(id);
  }
  function excluirPonto() {
    cena.hotspots = cena.hotspots.filter((h) => h.id !== ed.pontoId);
    ed.pontoId = null;
    ed.aba = 'cena';
  }
  function duplicarPonto() {
    const copia = $state.snapshot(ponto);
    copia.id = idLivre(copia.id, cena.hotspots.map((h) => h.id));
    copia.position.yaw = Math.min(180, copia.position.yaw + 8);
    cena.hotspots.push(copia);
    selecionarPonto(copia.id);
  }

  // ------------------------------------------------------------ abrir / exportar
  async function abrir(fn, ...args) {
    if (ed.tour?.scenes.length && !confirm('Abrir outro tour substitui o rascunho deste navegador. Exporte antes se quiser guardar. Continuar?')) return;
    try {
      await fn(...args);
      resultado = validar($state.snapshot(ed.tour));
    } catch (err) {
      avisar(err.message);
    }
  }
  async function preVisualizar() {
    await salvarRascunho($state.snapshot(ed.tour));
    const q = new URLSearchParams({ rascunho: '1', tour: ed.tour.tour.id });
    if (cena) q.set('scene', cena.id);
    window.open(`${BASE}player/?${q}`, '_blank', 'noopener');
  }
  async function exportar(tipo) {
    const t = $state.snapshot(ed.tour);
    if (resultado.erros.length && !confirm(`O tour tem ${resultado.erros.length} problema(s) e não vai passar no "npm run validate". Exportar mesmo assim?`)) return;
    if (tipo === 'json') {
      exportarJson(t);
      avisar('tour.json baixado. Coloque em public/tours/' + t.tour.id + '/.');
    } else {
      avisar('Montando o pacote…');
      const r = await exportarPacote(t);
      avisar(`Pacote baixado com ${r.fotos} foto(s) nova(s)` + (r.faltando.length ? `; ${r.faltando.length} não estavam neste navegador.` : '.'));
    }
  }

  // ------------------------------------------------------------ GitHub
  async function conectar(e) {
    e.preventDefault();
    erroToken = '';
    conectando = true;
    try {
      const { login } = await verificarToken(tokenDigitado);
      guardarToken(tokenDigitado);
      ed.github = true;
      tokenDigitado = '';
      dialogoGithub.close();
      avisar(`Conectado ao GitHub${login ? ` como ${login}` : ''}. O token ficou guardado só neste navegador.`);
    } catch (err) {
      erroToken = err.message;
    } finally {
      conectando = false;
    }
  }
  function desconectar() {
    if (!confirm('Esquecer o token do GitHub neste navegador?')) return;
    esquecerToken();
    ed.github = false;
    avisar('Token removido deste navegador. Para revogar de vez, apague o token no GitHub.');
  }
  async function publicarNoGithub() {
    if (resultado.erros.length) {
      verProblemas = true;
      avisar(`Corrija os ${resultado.erros.length} problema(s) antes de publicar: o teste do GitHub recusaria o tour.`);
      return;
    }
    if (fotosNovas && !r2) {
      avisar(`Há ${fotosNovas} foto(s) nova(s) só neste navegador. Conecte o R2 (menu GitHub > Fotos: conectar ao R2) para enviá-las junto com a publicação.`);
      return;
    }
    publicando = true;
    linkPr = null;
    try {
      if (fotosNovas) await enviarFotos();
      const r = await publicar(async (t) => confirm(t));
      if (!r) return;
      linkPr = r;
      mensagem = '';
      ed.aviso = '';
    } catch (err) {
      avisar(err.message);
    } finally {
      publicando = false;
    }
  }

  // ------------------------------------------------------------ R2 (fotos)
  async function conectarR2(e) {
    e.preventDefault();
    erroR2 = '';
    testandoR2 = true;
    const c = { ...$state.snapshot(formR2) };
    for (const k of Object.keys(c)) c[k] = String(c[k]).trim();
    try {
      await testarR2(c);
      guardarConfigR2(c);
      r2 = lerConfigR2();
      formR2.segredo = '';
      dialogoR2.close();
      avisar('R2 conectado: o envio de teste funcionou. A chave ficou guardada só neste navegador.');
    } catch (err) {
      erroR2 = err.message;
    } finally {
      testandoR2 = false;
    }
  }
  function desconectarR2() {
    if (!confirm('Esquecer a chave do R2 neste navegador?')) return;
    esquecerConfigR2();
    r2 = null;
    avisar('Chave do R2 removida deste navegador. Para revogar de vez, apague o token no painel da Cloudflare.');
  }
  async function enviarFotos() {
    const n = await enviarFotosNovas(ed.tour, r2, (t) => (mensagem = t));
    avisar(`${n} arquivo(s) enviado(s) ao R2. O tour já aponta para os endereços públicos.`);
  }
  async function enviarFotosAgora() {
    try {
      publicando = true;
      await enviarFotos();
    } catch (err) {
      avisar(err.message);
    } finally {
      publicando = false;
    }
  }

  // ------------------------------------------------------------ teclado
  function teclado(e) {
    const campo = e.target.closest?.('input, textarea, select, [contenteditable]');
    if (e.key === 'Escape' && ed.posicionando) {
      ed.posicionando = null;
      return;
    }
    if (campo) return; // dentro de campos, o desfazer é o do próprio campo
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? refazer() : desfazer();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      refazer();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ponto && ed.aba === 'ponto') {
      e.preventDefault();
      excluirPonto();
    }
  }

  const horario = (d) => d?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nota = $derived(resultado.acessibilidade.score);
</script>

<svelte:window onkeydown={teclado} onclick={fecharMenus} />

{#if ed.carregando}
  <p class="ed-carregando">Carregando o editor…</p>
{:else}
  <div class="ed">
    <header class="ed-topo">
      <a class="ed-topo__marca" href={BASE} aria-label="ImersaLab, página inicial">
        <img src="https://res.cloudinary.com/duay00cii/image/upload/w_240,q_auto,f_auto/v1777036824/LogoImersaLab_fl9two.png" alt="ImersaLab" width="82" height="32" />
        <span>Editor</span>
      </a>
      <p class="ed-topo__tour">{ed.tour.tour.title || 'Tour sem título'}</p>

      <details class="menu-suspenso">
        <summary class="btn">Abrir</summary>
        <div class="menu-suspenso__lista">
          {#each TOURS_DO_SITE as t (t.id)}
            <button type="button" onclick={() => abrir(abrirDoSite, t.id)}>{t.nome} (do site)</button>
          {/each}
          <button type="button" onclick={() => inputJson.click()}>Importar tour.json…</button>
          <button type="button" onclick={() => abrir(abrirNovo)}>Novo tour em branco</button>
        </div>
      </details>
      <input bind:this={inputJson} type="file" accept="application/json,.json" hidden
        onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) abrir(abrirArquivo, f); }} />

      <div class="ed-topo__grupo" role="group" aria-label="Histórico">
        <button type="button" class="btn btn--icone" onclick={desfazer} disabled={!historico.podeDesfazer} title="Desfazer (Ctrl+Z)" aria-label="Desfazer">↶</button>
        <button type="button" class="btn btn--icone" onclick={refazer} disabled={!historico.podeRefazer} title="Refazer (Ctrl+Shift+Z)" aria-label="Refazer">↷</button>
      </div>
      <p class="ed-topo__salvo" aria-live="polite">{ed.salvoEm ? `Salvo no navegador às ${horario(ed.salvoEm)}` : ''}</p>

      <button type="button" class="btn ed-topo__status" class:tem-erro={resultado.erros.length} aria-expanded={verProblemas} aria-controls="problemas"
        onclick={() => (verProblemas = !verProblemas)}>
        {resultado.erros.length ? `${resultado.erros.length} problema(s)` : 'Tour válido'}
        <span class="ed-topo__nota" title="Itens de acessibilidade preenchidos">Acessibilidade {nota}/100</span>
      </button>
      {#if ed.github}
        <details class="menu-suspenso">
          <summary class="btn">GitHub</summary>
          <div class="menu-suspenso__lista">
            <button type="button" onclick={publicarNoGithub} disabled={publicando}>{publicando ? 'Publicando…' : 'Publicar (abre um PR)'}</button>
            {#each TOURS_DO_SITE as t (t.id)}
              <button type="button" onclick={() => abrir(abrirDoSite, t.id)}>Abrir {t.nome} publicado</button>
            {/each}
            <a href="https://github.com/{REPO}/pulls" target="_blank" rel="noopener">Ver PRs abertos</a>
            {#if r2}
              <button type="button" onclick={enviarFotosAgora} disabled={publicando || !fotosNovas}>Fotos: enviar {fotosNovas} nova(s) ao R2</button>
              <button type="button" onclick={desconectarR2}>Fotos: desconectar R2</button>
            {:else}
              <button type="button" onclick={() => dialogoR2.showModal()}>Fotos: conectar ao R2…</button>
            {/if}
            <button type="button" onclick={desconectar}>Desconectar deste navegador</button>
          </div>
        </details>
      {:else}
        <button type="button" class="btn" onclick={() => dialogoGithub.showModal()}>Conectar ao GitHub</button>
      {/if}
      <button type="button" class="btn" onclick={preVisualizar} disabled={!ed.tour.scenes.length}>Pré-visualizar</button>
      <details class="menu-suspenso menu-suspenso--direita">
        <summary class="btn btn--primario">Exportar</summary>
        <div class="menu-suspenso__lista">
          <button type="button" onclick={() => exportar('json')}>Só o tour.json</button>
          <button type="button" onclick={() => exportar('zip')}>Pacote .zip (tour.json + fotos novas)</button>
        </div>
      </details>
    </header>

    {#if verProblemas}
      <section id="problemas" class="ed-problemas" aria-label="Problemas e avisos">
        {#if resultado.erros.length}
          <h2>Problemas que impedem publicar</h2>
          <ul>
            {#each resultado.erros as e (e.texto)}
              <li><button type="button" class="link" onclick={() => irParaErro(e)}>{e.texto}</button></li>
            {/each}
          </ul>
        {:else}
          <p>O tour passa no schema e nas regras de integridade.</p>
        {/if}
        {#if resultado.avisos.length}
          <h2>Avisos</h2>
          <ul>{#each resultado.avisos as a (a)}<li>{a}</li>{/each}</ul>
        {/if}
        <p class="nota">Acessibilidade: {resultado.acessibilidade.done} de {resultado.acessibilidade.total} itens (texto alternativo, audiodescrição revisada, descrição dos pontos, texto alternativo das imagens).</p>
      </section>
    {/if}

    {#if linkPr}
      <p class="ed-aviso ed-aviso--ok" role="status">
        <span>
          {linkPr.semMudanca ? 'O PR já tem estas mudanças:' : linkPr.novo ? 'PR aberto:' : 'PR atualizado:'}
          <a href={linkPr.url} target="_blank" rel="noopener">#{linkPr.numero}</a>.
          O tour no ar muda quando você integrar o PR (depois que o teste "build" passar).
        </span>
        <button type="button" class="link" onclick={() => (linkPr = null)} aria-label="Fechar aviso">Fechar</button>
      </p>
    {:else if ed.aviso || mensagem}
      <p class="ed-aviso" role="status">
        {mensagem || ed.aviso}
        <button type="button" class="link" onclick={() => { ed.aviso = ''; mensagem = ''; }} aria-label="Fechar aviso">Fechar</button>
      </p>
    {/if}

    <nav class="ed-cenas" aria-label="Cenas do tour">
      <button type="button" class="ed-cenas__tour" class:ativo={ed.aba === 'tour'} onclick={() => (ed.aba = 'tour')}>Dados do tour e categorias</button>
      <div class="ed-cenas__cab">
        <h2>Cenas ({ed.tour.scenes.length})</h2>
      </div>
      <label class="ed-cenas__busca">
        <span class="sr-only">Buscar cena</span>
        <input type="search" bind:value={busca} placeholder="Buscar cena…" />
      </label>
      <ol class="ed-cenas__lista">
        {#each cenasFiltradas as s (s)}
          <li class:ativo={s.id === ed.cenaId}>
            <button type="button" class="ed-cenas__item" aria-current={s.id === ed.cenaId ? 'true' : undefined} onclick={() => selecionarCena(s.id)}>
              <span class="ed-cenas__icone" aria-hidden="true">{@html iconHtml(s.icon || 'camera', 16)}</span>
              <span class="ed-cenas__titulo">{s.title}</span>
              <small>
                {s.hotspots.length} ponto(s){s.id === ed.tour.tour.startScene ? ' · inicial' : ''}{s.media.src?.startsWith('local:') ? ' · foto nova' : ''}{!s.media.src ? ' · sem foto' : ''}
              </small>
            </button>
            {#if !busca}
              <span class="ed-cenas__ordem">
                <button type="button" onclick={() => moverCena(s, -1)} aria-label="Subir {s.title}" title="Subir">▲</button>
                <button type="button" onclick={() => moverCena(s, 1)} aria-label="Descer {s.title}" title="Descer">▼</button>
              </span>
            {/if}
          </li>
        {/each}
      </ol>
      <div class="ed-cenas__acoes">
        <button type="button" class="btn btn--primario" onclick={() => inputFotos.click()}>+ Cenas a partir de fotos…</button>
        <button type="button" class="btn btn--pequeno" onclick={adicionarCena}>+ Cena vazia</button>
        <input bind:this={inputFotos} type="file" accept="image/jpeg" multiple hidden onchange={adicionarCenasDeFotos} />
      </div>
    </nav>

    <main class="ed-palco">
      {#if cena}
        <div class="ed-palco__barra" role="toolbar" aria-label="Ferramentas da cena">
          <button type="button" class="btn btn--pequeno" aria-pressed={ed.posicionando === 'navigation'} onclick={() => comecarPonto('navigation')}>+ Ponto de navegação</button>
          <button type="button" class="btn btn--pequeno" aria-pressed={ed.posicionando === 'info'} onclick={() => comecarPonto('info')}>+ Ponto de informação</button>
          <button type="button" class="btn btn--pequeno" aria-pressed={rotulos} onclick={() => (rotulos = !rotulos)}>Nomes</button>
        </div>
        <Viewer360
          bind:this={viewer}
          {cena}
          tour={ed.tour}
          selecionado={ed.pontoId}
          posicionando={ed.posicionando}
          {rotulos}
          onclicar={aoClicarNaFoto}
          onselecionar={selecionarPonto}
          onmover={aoMoverPonto}
        />
      {:else}
        <div class="ed-palco__vazio">
          <h1>Comece adicionando cenas</h1>
          <p>Escolha suas fotos 360° (JPEG, formato 2:1). Cada foto vira uma cena; depois você liga as cenas com pontos de navegação.</p>
          <button type="button" class="btn btn--primario" onclick={() => inputFotos.click()}>Escolher fotos 360°…</button>
          <p class="nota">Ou abra o Tour do Campus Ceres no menu Abrir para ver um exemplo completo.</p>
        </div>
      {/if}
    </main>

    <aside class="ed-painel" aria-label="Propriedades">
      <div class="ed-painel__abas" role="tablist" aria-label="O que editar">
        <button type="button" role="tab" aria-selected={ed.aba === 'tour'} onclick={() => (ed.aba = 'tour')}>Tour</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'cena'} disabled={!cena} onclick={() => (ed.aba = 'cena')}>Cena</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'ponto'} disabled={!ponto} onclick={() => (ed.aba = 'ponto')}>Ponto</button>
      </div>
      <div class="ed-painel__corpo" role="tabpanel">
        {#if ed.aba === 'tour'}
          <h2>Dados do tour</h2>
          <FormTour tour={ed.tour} />
        {:else if ed.aba === 'ponto' && ponto}
          <h2>
            <span class="ed-painel__icone hs--{ponto.type}" aria-hidden="true">{@html iconHtml(hotspotIconName(ponto, { tour: ed.tour.tour, byId: new Map(ed.tour.scenes.map((s) => [s.id, s])) }), 16)}</span>
            {ponto.label}
          </h2>
          <button type="button" class="link" onclick={() => (ed.aba = 'cena')}>← Voltar para a cena "{cena.title}"</button>
          {#key ponto.id}
            <FormPonto {ponto} {cena} tour={ed.tour} vista={() => viewer.vista()} olharPara={(p) => viewer.olharPara(p)} onremover={excluirPonto} onduplicar={duplicarPonto} />
          {/key}
        {:else if cena}
          <h2>{cena.title}</h2>
          {#key cena}
            <FormCena {cena} tour={ed.tour} vista={() => viewer.vista()} onremover={excluirCena} onselecionarPonto={selecionarPonto} onadicionarPonto={adicionarPontoNaVista} />
          {/key}
        {/if}
      </div>
    </aside>
  </div>

  <dialog bind:this={dialogoGithub} class="ed-dialogo" aria-labelledby="gh-titulo">
    <form onsubmit={conectar}>
      <h2 id="gh-titulo">Conectar ao GitHub</h2>
      <p>Com um token do GitHub, o editor abre o tour publicado e publica suas mudanças abrindo um pull request em <b>{REPO}</b>. O token fica guardado só neste navegador.</p>
      <ol>
        <li>Em <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com › Fine-grained tokens › Generate new token</a>, escolha expiração de 90 dias.</li>
        <li>Repository access: <b>Only select repositories</b> › <b>imersalab2</b>.</li>
        <li>Permissions › Repository: <b>Contents</b> e <b>Pull requests</b> em <b>Read and write</b>.</li>
        <li>Gere, copie e cole abaixo.</li>
      </ol>
      <div class="campo">
        <label for="gh-token">Token</label>
        <input id="gh-token" type="password" autocomplete="off" spellcheck="false" bind:value={tokenDigitado} required placeholder="github_pat_…" />
      </div>
      {#if erroToken}<p class="nota nota--alerta" role="alert">{erroToken}</p>{/if}
      <p class="nota">Não use este editor com token em computador compartilhado. Para revogar, apague o token no GitHub.</p>
      <div class="linha linha--botoes">
        <button type="submit" class="btn btn--primario" disabled={conectando || !tokenDigitado}>{conectando ? 'Verificando…' : 'Conectar'}</button>
        <button type="button" class="btn" onclick={() => dialogoGithub.close()}>Cancelar</button>
      </div>
    </form>
  </dialog>

  <dialog bind:this={dialogoR2} class="ed-dialogo" aria-labelledby="r2-titulo">
    <form onsubmit={conectarR2}>
      <h2 id="r2-titulo">Conectar ao R2 (fotos)</h2>
      <p>Com uma chave do R2, o editor gera as versões menores e a capa das fotos novas e envia ao bucket na hora de publicar. A chave fica só neste navegador.</p>
      <ol>
        <li>No painel da Cloudflare: <b>R2 › Manage API tokens › Create API token</b> (token de conta ou de usuário).</li>
        <li>Permissão <b>Object Read &amp; Write</b>, <b>Apply to specific buckets only</b> › <b>{formR2.bucket}</b>, com prazo (TTL).</li>
        <li>Copie o <b>Access Key ID</b> e o <b>Secret Access Key</b> (só aparecem uma vez) e o <b>Account ID</b> (está no endereço do painel e na página do R2).</li>
        <li>O CORS do bucket precisa liberar PUT e DELETE para este site (veja o README).</li>
      </ol>
      <div class="campo">
        <label for="r2-conta">Account ID</label>
        <input id="r2-conta" bind:value={formR2.conta} required autocomplete="off" spellcheck="false" />
      </div>
      <div class="campo">
        <label for="r2-id">Access Key ID</label>
        <input id="r2-id" bind:value={formR2.chaveId} required autocomplete="off" spellcheck="false" />
      </div>
      <div class="campo">
        <label for="r2-segredo">Secret Access Key</label>
        <input id="r2-segredo" type="password" bind:value={formR2.segredo} required autocomplete="off" spellcheck="false" />
      </div>
      <details>
        <summary>Bucket e endereço público</summary>
        <div class="campo">
          <label for="r2-bucket">Bucket</label>
          <input id="r2-bucket" bind:value={formR2.bucket} required />
        </div>
        <div class="campo">
          <label for="r2-publica">URL pública</label>
          <input id="r2-publica" type="url" bind:value={formR2.publica} required />
        </div>
      </details>
      {#if erroR2}<p class="nota nota--alerta" role="alert">{erroR2}</p>{/if}
      <div class="linha linha--botoes">
        <button type="submit" class="btn btn--primario" disabled={testandoR2}>{testandoR2 ? 'Testando…' : 'Testar e conectar'}</button>
        <button type="button" class="btn" onclick={() => dialogoR2.close()}>Cancelar</button>
      </div>
    </form>
  </dialog>
{/if}
