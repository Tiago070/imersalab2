<script>
  import { onMount, tick } from 'svelte';
  import BotaoTema from './BotaoTema.svelte';
  import Viewer360 from './Viewer360.svelte';
  import FormTour from './FormTour.svelte';
  import FormCena from './FormCena.svelte';
  import FormPonto from './FormPonto.svelte';
  import FormPagina from './FormPagina.svelte';
  import FormRoteiros from './FormRoteiros.svelte';
  import MeusTours from './MeusTours.svelte';
  import NovoTour from './NovoTour.svelte';
  import Passos from './Passos.svelte';
  import FilaRevisao from './FilaRevisao.svelte';
  import DescreverComIA from './DescreverComIA.svelte';
  import Tutorial from './Tutorial.svelte';
  import Capa from './Capa.svelte';
  import {
    ed, cenaAtual, pontoAtual, iniciar, registrarMudanca, historico, desfazer, refazer,
    abrirArquivo, voltarAoPublicado, irParaLista, salvarAgora, criarCenas, avisoDasFotos, definirCapa, publicar,
  } from './estado.svelte.js';
  import { verificarToken, guardarToken, esquecerToken, REPO } from '../shared/github.js';
  import { lerConfigR2, guardarConfigR2, esquecerConfigR2, testarR2, PADRAO as R2_PADRAO } from '../shared/r2.js';
  import { lerChaveIA, esquecerChaveIA } from '../shared/gemini.js';
  import { contar } from '../shared/texto.js';
  import { enviarArquivosNovos, contarArquivosNovos } from './fotos.js';
  import { novaCena, novoPonto, cenasIsoladas, semRevisaoHumana, idLivre, removerCena, pontosQueLevamA, pontoDeVolta, compararTours, resumoEmTexto, normalizarYaw, arred } from './modelo.js';
  import { tourHomeUrl } from '../shared/tour.js';
  import { lerTourDoGithub } from '../shared/github.js';
  import { CONTA, PAINEL, SAIR, sessao } from '../shared/painel.js';
  import { noServidor, gravarNoServidor, publicarNoServidor } from './servidor.js';
  import { validar } from './validar.js';
  import { exportarJson, exportarPacote } from './exportar.js';
  import { iconHtml, hotspotIconName } from '../player/markers.js';

  const BASE = import.meta.env.BASE_URL;
  // Páginas feitas à mão no código (tours/<id>/index.html); os outros tours usam a página gerada.
  const PAGINAS_PROPRIAS = new Set(Object.keys(import.meta.glob('../../tours/*/index.html', { query: '?url' })).map((c) => c.split('/').at(-2)));

  let viewer = $state();
  let resultado = $state({ erros: [], avisos: [], acessibilidade: { score: 0, done: 0, total: 0 } });
  let verProblemas = $state(false);
  let busca = $state('');
  let rotulos = $state(true);
  let mensagem = $state('');
  let inputArquivo;
  let inputFotos = $state();
  let novoTour;
  let descreverIA = $state();
  let tutorial = $state();
  let dialogoGithub;
  let tokenDigitado = $state('');
  let erroToken = $state('');
  let conectando = $state(false);
  let publicando = $state(false);
  let lendoFotos = $state(false); // enquanto lê, não dá para trocar de tour, desfazer nem publicar
  let linkPr = $state(null); // { url, numero, novo }
  let dialogoR2;
  let r2 = $state(lerConfigR2());
  let formR2 = $state({ conta: '', chaveId: '', segredo: '', bucket: R2_PADRAO.bucket, publica: R2_PADRAO.publica });
  let erroR2 = $state('');
  let testandoR2 = $state(false);
  let corpoPainel = $state();
  let listaCenas = $state();
  let temChaveIA = $state(false);
  let trilha = $state([]); // cenas visitadas com "Ir para", para o Voltar
  // Outro tour aberto (ou rascunho descartado): a trilha do Voltar não vale mais.
  $effect(() => {
    ed.tour;
    trilha = [];
    publicadoNoPainel = null;
  });
  let dialogoPublicar = $state();
  let mudancas = $state(null); // resultado de compararTours
  let descricaoMudanca = $state('');
  let carregandoMudancas = $state(false);
  const arquivosNovos = $derived(ed.tour ? contarArquivosNovos(ed.tour) : 0);

  const cena = $derived(cenaAtual());
  const ponto = $derived(pontoAtual());
  const cenasFiltradas = $derived(
    (ed.tour?.scenes ?? []).filter((s) => !busca || `${s.title} ${s.id}`.toLowerCase().includes(busca.toLowerCase())),
  );
  const gruposCenas = $derived.by(() => {
    const grupos = (ed.tour?.categories ?? []).map((c) => ({ id: c.id, nome: c.name, cenas: [] }));
    const porId = new Map(grupos.map((g) => [g.id, g]));
    const sobra = { id: '', nome: 'Sem categoria', cenas: [] };
    for (const s of cenasFiltradas) (porId.get(s.category) ?? sobra).cenas.push(s);
    return [...grupos, sobra].filter((g) => g.cenas.length);
  });

  // Painel volta ao topo ao trocar o que está sendo editado; lista de cenas rola até a atual.
  $effect(() => {
    void ed.aba;
    void ed.pontoId;
    void ed.cenaId;
    if (corpoPainel) corpoPainel.scrollTop = 0;
  });
  $effect(() => {
    const id = ed.cenaId;
    if (!id || !listaCenas) return;
    // Rola só a lista: scrollIntoView levaria a página inteira junto no celular e no tablet, onde a lista fica no fim.
    queueMicrotask(() => {
      const item = listaCenas?.querySelector('[aria-current="true"]')?.getBoundingClientRect();
      if (!item) return;
      const caixa = listaCenas.getBoundingClientRect();
      if (item.top < caixa.top) listaCenas.scrollTop += item.top - caixa.top;
      else if (item.bottom > caixa.bottom) listaCenas.scrollTop += item.bottom - caixa.bottom;
    });
  });

  onMount(iniciar);

  // Na primeira vez, o tutorial da tela em que a pessoa está.
  const tela = $derived(ed.carregando ? '' : !ed.tour ? 'inicio' : ed.revisando ? '' : 'editor');
  $effect(() => {
    if (tela && tutorial) tutorial.abrir(tela);
  });

  // Salva e valida 400 ms depois da última mudança.
  let espera;
  $effect(() => {
    clearTimeout(espera);
    if (!ed.tour) return;
    const json = JSON.stringify(ed.tour);
    const chave = ed.chave;
    espera = setTimeout(() => {
      registrarMudanca(json, chave).catch((err) => avisar(`Não consegui salvar o rascunho neste navegador (${err.message}). Exporte uma cópia antes de fechar.`));
      resultado = validar(JSON.parse(json));
    }, 400);
  });

  /** Fecha o menu suspenso (details) em que o botão clicado está. */
  /** O menu Mais fecha ao escolher um item, ao clicar fora dele e com Esc. */
  function fecharMenus(e) {
    const dentro = e.target.closest('.menu-suspenso');
    for (const m of document.querySelectorAll('.menu-suspenso[open]')) {
      if (m !== dentro || e.target.closest('.menu-suspenso__lista button, .menu-suspenso__lista a')) m.open = false;
    }
  }
  function fecharMenuComEsc() {
    const m = document.querySelector('.menu-suspenso[open]');
    if (!m) return false;
    m.open = false;
    m.querySelector('summary').focus();
    return true;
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
    cancelarPosicionamento();
  }
  function cancelarPosicionamento() {
    ed.posicionando = null;
    ed.destinoNovo = null;
  }
  function selecionarPonto(id) {
    ed.pontoId = id;
    ed.aba = 'ponto';
    const h = cena?.hotspots.find((x) => x.id === id);
    h && (h.a11y ??= {});
  }
  /** Abre outra cena guardando a atual para o "Voltar". */
  function irPara(id) {
    if (!id || id === ed.cenaId) return;
    if (ed.cenaId) trilha = [...trilha, ed.cenaId].slice(-20);
    selecionarCena(id);
  }
  /** Mostra uma cena no palco sem sair da aba atual (usado na montagem de roteiros). */
  function verCena(id) {
    const { aba } = ed;
    irPara(id);
    ed.aba = aba;
  }
  function voltar() {
    const anterior = trilha.at(-1);
    trilha = trilha.slice(0, -1);
    if (anterior) selecionarCena(anterior);
  }
  function abrirDestinoDoPonto(id) {
    const h = cena?.hotspots.find((x) => x.id === id);
    if (h?.type === 'navigation' && h.target) irPara(h.target);
    else selecionarPonto(id);
  }
  function criarVolta() {
    const destino = ed.tour.scenes.find((s) => s.id === ponto.target);
    if (!destino) return;
    const origem = cena;
    const p = pontoDeVolta(origem, ponto, destino);
    destino.hotspots.push(p);
    irPara(destino.id);
    selecionarPonto(p.id);
    avisar(`Ponto de volta criado em "${destino.title}". Ajuste a posição arrastando o ponto até a passagem para "${origem.title}".`);
  }

  function irParaErro(e) {
    ed.revisando = false;
    if (e.cena) selecionarCena(e.cena);
    else ed.aba = e.aba ?? 'tour';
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
  async function adicionarCenasDeFotos(e) {
    const files = [...(e.currentTarget.files ?? [])];
    e.currentTarget.value = '';
    if (!files.length || lendoFotos) return;
    const cenaAntes = ed.cenaId;
    lendoFotos = true;
    try {
      const r = await criarCenas(ed.tour, files, (t) => (mensagem = t));
      // Ler fotos grandes demora: se a pessoa já abriu outra cena, não a tira de lá.
      if (r.ids.length && ed.cenaId === cenaAntes) selecionarCena(r.ids.at(-1));
      avisar(`${contar(r.ids.length, 'cena criada', 'cenas criadas')}. Revise os títulos e ligue as cenas com pontos de navegação. ${avisoDasFotos(r)}`);
    } catch (err) {
      avisar(`Não foi possível adicionar as fotos: ${err.message}`);
    } finally {
      lendoFotos = false;
    }
  }
  function excluirCena() {
    const chegam = pontosQueLevamA(ed.tour, cena.id).length;
    const txt = `Excluir a cena "${cena.title}"?` + (chegam ? ` ${chegam === 1 ? 'Um ponto de outra cena que leva a ela também será removido' : `${chegam} pontos de outras cenas que levam a ela também serão removidos`}.` : '');
    if (!confirm(txt)) return;
    const i = ed.tour.scenes.indexOf(cena);
    removerCena(ed.tour, cena.id);
    selecionarCena(ed.tour.scenes[Math.min(i, ed.tour.scenes.length - 1)]?.id ?? null);
  }
  function moverCena(s, delta) {
    const lista = ed.tour.scenes;
    const i = lista.indexOf(s);
    // Troca com a cena vizinha da mesma categoria (a lista aparece agrupada).
    let j = i + delta;
    while (j >= 0 && j < lista.length && lista[j].category !== s.category) j += delta;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }

  // ------------------------------------------------------------ pontos
  function comecarPonto(tipo) {
    const desligar = ed.posicionando === tipo;
    cancelarPosicionamento();
    if (!desligar) ed.posicionando = tipo;
  }
  function criarPonto(yaw, pitch, tipo = ed.posicionando) {
    const destino = tipo === 'navigation' ? ed.tour.scenes.find((s) => s.id === ed.destinoNovo) : null;
    const p = novoPonto(cena, { tipo, yaw, pitch, destino: destino?.id });
    if (destino) p.label = destino.title;
    cena.hotspots.push(p);
    cancelarPosicionamento();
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
  async function importar(e) {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!f) return;
    try {
      await abrirArquivo(f);
    } catch (err) {
      avisar(err.message);
    }
  }
  /** Abre o rascunho numa aba nova: no player ou na página do tour. A aba abre já no clique, senão o navegador a bloqueia. */
  async function preVisualizar(caminho, params = {}) {
    const aba = window.open('about:blank', '_blank');
    await salvarAgora({ sempre: true });
    const q = new URLSearchParams({ rascunho: ed.chave, ...params });
    const destino = `${BASE}${caminho}?${q}`;
    if (!aba) return avisar('O navegador bloqueou a aba nova. Libere pop-ups para este site.');
    aba.opener = null;
    aba.location.replace(destino);
  }
  const verNoPlayer = (params = {}) => preVisualizar('player/', { tour: ed.tour.tour.id, ...params });
  const verPagina = () => preVisualizar('tours/modelo/');
  async function capaDaVista() {
    try {
      const { yaw, pitch } = viewer.vista();
      await definirCapa(ed.tour, cena, { yaw, pitch });
      avisar('Imagem de abertura trocada pelo que você estava vendo.');
    } catch (err) {
      avisar(`Não foi possível criar a imagem: ${err.message}`);
    }
  }
  function publicarOuConectar() {
    if (noServidor()) publicarNoPainel();
    else if (ed.github) publicarNoGithub();
    else if (PAINEL) avisar('Só o administrador publica. Seu rascunho continua salvo neste navegador.');
    else dialogoGithub.showModal();
  }
  /** Abre a tarefa de um item dos próximos passos (ver proximosPassos em modelo.js). */
  async function irParaPasso(ir) {
    if (ir.publicar) return publicarOuConectar();
    if (ir.fotos) return inputFotos.click();
    if (ir.descrever) return descreverIA.abrir();
    if (ir.revisar) return revisar();
    if (ir.ligar) return comecarLigacao(ir.ligar);
    if (ir.cena) selecionarCena(ir.cena);
    ed.aba = ir.aba;
    await tick();
    const alvo = ir.foco === 'foto' ? corpoPainel?.querySelector('#cena-foto summary') : ir.foco && document.getElementById(ir.foco);
    alvo?.scrollIntoView({ block: 'center' });
    alvo?.focus();
  }
  /** Prepara o ponto que falta até uma cena sem caminho: só resta clicar na foto. */
  function comecarLigacao(id) {
    const isoladas = new Set(cenasIsoladas(ed.tour).map((s) => s.id));
    const origem = cena && !isoladas.has(cena.id) ? cena.id : ed.tour.tour.startScene;
    if (!origem || origem === id) return selecionarCena(id);
    if (origem !== ed.cenaId) irPara(origem);
    ed.pontoId = null;
    ed.aba = 'cena';
    ed.posicionando = 'navigation';
    ed.destinoNovo = id;
  }
  const dicaDoPonto = $derived.by(() => {
    const destino = ed.destinoNovo && ed.tour?.scenes.find((s) => s.id === ed.destinoNovo);
    return destino ? `Clique na porta ou no caminho que leva a "${destino.title}". Se não for por aqui, abra a cena certa na lista e clique de novo no passo.` : '';
  });

  // ------------------------------------------------------------ textos
  const aRevisar = $derived((ed.tour?.scenes ?? []).filter(semRevisaoHumana).length);
  function revisar(cenaId) {
    if (cenaId) ed.cenaId = cenaId;
    ed.pontoId = null;
    cancelarPosicionamento();
    verProblemas = false;
    ed.revisando = true;
  }
  function sairDaRevisao() {
    ed.revisando = false;
    ed.aba = 'cena';
  }
  function desconectarIA() {
    if (!confirm('Esquecer a chave do Gemini neste navegador?')) return;
    esquecerChaveIA();
    avisar('Chave do Gemini removida deste navegador. Para revogar de vez, apague a chave no AI Studio.');
  }
  async function exportar(tipo) {
    const t = $state.snapshot(ed.tour);
    if (resultado.erros.length && !confirm(`O tour tem ${contar(resultado.erros.length, 'problema', 'problemas')} e ainda não pode ser publicado. Exportar mesmo assim?`)) return;
    if (tipo === 'json') {
      exportarJson(t);
      avisar('tour.json baixado. Coloque em public/tours/' + t.tour.id + '/.');
    } else {
      avisar('Montando o pacote…');
      const r = await exportarPacote(t);
      avisar(`Pacote baixado com ${contar(r.fotos, 'arquivo novo', 'arquivos novos')}` + (r.faltando.length ? `; ${r.faltando.length} não estavam neste navegador.` : '.'));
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
    if (lendoFotos) return avisar('Espere o editor terminar de ler as fotos.');
    if (resultado.erros.length) {
      verProblemas = true;
      avisar(`Antes de publicar, corrija ${contar(resultado.erros.length, 'problema', 'problemas')}: o teste do GitHub recusaria o tour.`);
      return;
    }
    if (arquivosNovos && !r2) {
      avisar(`Há ${contar(arquivosNovos, 'arquivo novo', 'arquivos novos')} (fotos ou sons) só neste navegador. Conecte o R2 (menu Mais > Fotos e sons: conectar ao R2) para enviar junto com a publicação.`);
      return;
    }
    // Primeiro mostra o que vai mudar em relação ao que está no ar.
    carregandoMudancas = true;
    try {
      const publicado = await lerTourDoGithub(ed.tour.tour.id, 'main');
      mudancas = publicado ? compararTours(publicado.tour, $state.snapshot(ed.tour)) : { novo: true, total: 1, tour: [], novas: [], removidas: [], alteradas: [] };
      if (mudancas.total === 0 && !arquivosNovos) {
        avisar('Nada para publicar: o rascunho está igual ao tour que está no ar.');
        return;
      }
      descricaoMudanca = '';
      dialogoPublicar.showModal();
    } catch (err) {
      avisar(err.message);
    } finally {
      carregandoMudancas = false;
    }
  }

  async function confirmarPublicacao(e) {
    e.preventDefault();
    dialogoPublicar.close();
    publicando = true;
    linkPr = null;
    try {
      if (arquivosNovos) await enviarFotos();
      const resumo = [descricaoMudanca.trim(), mudancas && !mudancas.novo ? `Mudanças:\n${resumoEmTexto(mudancas)}` : 'Tour novo.'].filter(Boolean).join('\n\n');
      const r = await publicar(async (t) => confirm(t), resumo);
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

  // ------------------------------------------------------------ servidor do painel
  let publicadoNoPainel = $state(null); // { situacao, url }
  async function comServidor(fn) {
    if (lendoFotos) return avisar('Espere o editor terminar de ler as fotos.');
    publicando = true;
    publicadoNoPainel = null;
    try {
      await fn(async (t) => confirm(t), (t) => (mensagem = t));
    } catch (err) {
      avisar(err.message);
    } finally {
      publicando = false;
    }
  }
  const gravarNoPainel = () =>
    comServidor(async (confirmar, progresso) => {
      if (await gravarNoServidor(confirmar, progresso)) avisar('Gravado no servidor. Você pode continuar de outro computador.');
    });
  function publicarNoPainel() {
    if (resultado.erros.length) {
      verProblemas = true;
      return avisar(`Antes de publicar, corrija ${contar(resultado.erros.length, 'problema', 'problemas')}.`);
    }
    if (!confirm(`Publicar "${ed.tour.tour.title}"? As mudanças vão para o site${sessao.papel === 'admin' ? ' agora.' : '. Na primeira vez, o administrador precisa aprovar.'}`)) return;
    comServidor(async (confirmar, progresso) => {
      const r = await publicarNoServidor(confirmar, progresso);
      if (!r) return;
      mensagem = '';
      ed.aviso = '';
      publicadoNoPainel = r;
    });
  }

  async function descartarRascunho() {
    if (!confirm(`Descartar o rascunho e abrir de novo o tour "${ed.tour.tour.title}" como está ${noServidor() ? 'gravado no servidor? O que não foi gravado se perde' : 'publicado? As mudanças não publicadas se perdem'}.`)) return;
    try {
      await voltarAoPublicado();
    } catch (err) {
      avisar(err.message);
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
    const n = await enviarArquivosNovos(ed.tour, r2, (t) => (mensagem = t));
    avisar(`${contar(n, 'arquivo enviado', 'arquivos enviados')} ao R2. O tour já aponta para os endereços públicos.`);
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
    if (!ed.tour || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && fecharMenuComEsc()) return;
    const campo = e.target.closest?.('input, textarea, select, [contenteditable]');
    if (e.key === 'Escape' && ed.posicionando) {
      cancelarPosicionamento();
      return;
    }
    if (campo) return; // dentro de campos, o desfazer é o do próprio campo
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (lendoFotos) return;
      e.shiftKey ? refazer() : desfazer();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (!lendoFotos) refazer();
    } else if (ponto && e.key.startsWith('Arrow') && !mod) {
      // Setas: ajuste fino do ponto selecionado (Shift = passos maiores).
      e.preventDefault();
      const passo = e.shiftKey ? 5 : 0.5;
      const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }[e.key];
      ponto.position.yaw = normalizarYaw(ponto.position.yaw + d[0]);
      ponto.position.pitch = arred(Math.max(-90, Math.min(90, ponto.position.pitch + d[1])));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ponto && ed.aba === 'ponto') {
      e.preventDefault();
      excluirPonto();
    }
  }

  const horario = (d) => d?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nota = $derived(resultado.acessibilidade.score);
</script>

<svelte:window onkeydown={teclado} onclick={fecharMenus} />
<svelte:document onvisibilitychange={() => document.hidden && salvarAgora()} />

<input bind:this={inputArquivo} type="file" accept="application/json,.json,.zip" hidden aria-label="Importar tour.json ou pacote .zip" onchange={importar} />

{#snippet marca()}
      <a class="ed-topo__marca marca-brilho" href={BASE} aria-label="Editor do ImersaLab, ir para a página inicial">
        <img src="https://res.cloudinary.com/duay00cii/image/upload/w_240,q_auto,f_auto/v1777036824/LogoImersaLab_fl9two.png" alt="ImersaLab" width="82" height="32" />
        <span>Editor</span>
      </a>
{/snippet}

{#snippet aviso()}
      <p class="ed-aviso" role="status">
        {mensagem || ed.aviso}
        <button type="button" class="btn btn--pequeno" onclick={() => { ed.aviso = ''; mensagem = ''; }} aria-label="Fechar aviso">Fechar</button>
      </p>
{/snippet}

{#if ed.carregando}
  <p class="ed-carregando">Carregando o editor…</p>
{:else if !ed.tour}
  <div class="ed-inicio">
    <header class="ed-topo">
      {@render marca()}
      <p class="ed-topo__tour"></p>
      {#if PAINEL}
        <a class="btn" href={CONTA} title={sessao.email}>Minha conta</a>
        {#if sessao.papel === 'admin'}<a class="btn" href="{BASE}painel/">Administração</a>{/if}
        <a class="btn" href={SAIR}>Sair</a>
      {:else if ed.github}
        <button type="button" class="btn" onclick={desconectar}>Desconectar do GitHub</button>
      {:else}
        <button type="button" class="btn" onclick={() => dialogoGithub.showModal()}>Conectar ao GitHub</button>
      {/if}
      <BotaoTema />
    </header>
    {#if ed.aviso || mensagem}{@render aviso()}{/if}
    <MeusTours onnovo={(ids) => novoTour.abrir(ids)} onimportar={() => inputArquivo.click()} onavisar={avisar} ontutorial={() => tutorial.abrir('inicio', { rever: true })} />
  </div>
{:else}
  <div class="ed">
    <header class="ed-topo">
      {@render marca()}
      <button type="button" class="btn" onclick={irParaLista} disabled={lendoFotos}>← Meus tours</button>
      <p class="ed-topo__tour">{ed.tour.tour.title || 'Tour sem título'}</p>

      <div class="ed-topo__grupo" role="group" aria-label="Histórico">
        <button type="button" class="btn btn--icone" onclick={desfazer} disabled={lendoFotos || !historico.podeDesfazer} title="Desfazer (Ctrl+Z)" aria-label="Desfazer">↶</button>
        <button type="button" class="btn btn--icone" onclick={refazer} disabled={lendoFotos || !historico.podeRefazer} title="Refazer (Ctrl+Shift+Z)" aria-label="Refazer">↷</button>
      </div>
      <p class="ed-topo__salvo" aria-live="polite" title="O rascunho fica salvo neste navegador">{ed.salvoEm ? `Salvo às ${horario(ed.salvoEm)}` : ''}</p>

      {#if ed.tour.scenes.length}
      <button type="button" class="btn ed-topo__status" class:tem-erro={resultado.erros.length} aria-expanded={verProblemas} aria-controls="problemas"
        onclick={() => (verProblemas = !verProblemas)}>
        {resultado.erros.length ? contar(resultado.erros.length, 'problema', 'problemas') : 'Tour válido'}
        <span class="ed-topo__nota" title="Itens de acessibilidade preenchidos">Acessibilidade {nota}/100</span>
      </button>
      {/if}
      <div class="ed-topo__fim" id="ver-publicar">
        <button type="button" class="btn" onclick={() => verNoPlayer(cena ? { scene: cena.id } : {})} disabled={!ed.tour.scenes.length} title={ed.tour.scenes.length ? 'Abre o rascunho no player' : 'Adicione uma cena para pré-visualizar'}>Pré-visualizar</button>
        {#if noServidor()}<button type="button" class="btn" onclick={gravarNoPainel} disabled={publicando} title={arquivosNovos ? `Envia também ${contar(arquivosNovos, 'arquivo novo', 'arquivos novos')}` : 'Guarda o rascunho no servidor'}>Gravar</button>{/if}
        <button type="button" class="btn btn--primario" onclick={publicarOuConectar} disabled={publicando || carregandoMudancas} title={noServidor() ? 'Grava e publica no site' : 'Mostra o que mudou antes de abrir o pull request'}>{publicando ? 'Publicando…' : carregandoMudancas ? 'Comparando…' : 'Publicar'}</button>
        <details class="menu-suspenso menu-suspenso--direita" ontoggle={() => (temChaveIA = Boolean(lerChaveIA()))}>
          <summary class="btn">Mais</summary>
          <div class="menu-suspenso__lista">
            <button type="button" onclick={() => tutorial.abrir('editor', { rever: true })} disabled={ed.revisando}>Ver o tutorial</button>
            <p>Cópia do tour</p>
            <button type="button" onclick={() => exportar('zip')}>Exportar pacote .zip (com as fotos novas)</button>
            <button type="button" onclick={() => exportar('json')}>Exportar só o tour.json</button>
            {#if ed.base?.servidor}<button type="button" onclick={descartarRascunho}>Descartar mudanças e voltar ao gravado</button>
            {:else if ed.base?.sha}<button type="button" onclick={descartarRascunho}>Descartar rascunho e voltar ao publicado</button>{/if}
            {#if noServidor()}
              <!-- Tours do painel não passam pelo GitHub. -->
            {:else if PAINEL}
              {#if ed.github}
                <p>Tour do repositório</p>
                <a href="https://github.com/{REPO}/pulls" target="_blank" rel="noopener">GitHub: ver PRs abertos</a>
                <button type="button" onclick={enviarFotosAgora} disabled={publicando || !arquivosNovos}>Fotos e sons: enviar {contar(arquivosNovos, 'novo', 'novos')}</button>
              {/if}
            {:else if ed.github}
              <p>Conexões deste navegador</p>
              <a href="https://github.com/{REPO}/pulls" target="_blank" rel="noopener">GitHub: ver PRs abertos</a>
              {#if r2}
                <button type="button" onclick={enviarFotosAgora} disabled={publicando || !arquivosNovos}>Fotos e sons: enviar {contar(arquivosNovos, 'novo', 'novos')} ao R2</button>
                <button type="button" onclick={desconectarR2}>Fotos e sons: desconectar R2</button>
              {:else}
                <button type="button" onclick={() => dialogoR2.showModal()}>Fotos e sons: conectar ao R2…</button>
              {/if}
              <button type="button" onclick={desconectar}>GitHub: desconectar</button>
            {:else}
              <p>Conexões deste navegador</p>
              <button type="button" onclick={() => dialogoGithub.showModal()}>Conectar ao GitHub…</button>
            {/if}
            {#if !PAINEL && temChaveIA}<button type="button" onclick={desconectarIA}>IA: esquecer a chave do Gemini</button>{/if}
          </div>
        </details>
      </div>
      <BotaoTema />
    </header>

    {#if verProblemas}
      <section id="problemas" class="ed-problemas" aria-label="Problemas e avisos">
        {#if resultado.erros.length}
          <h2>Problemas que impedem publicar</h2>
          <ul>
            {#each resultado.erros as e (e.texto)}
              <li><button type="button" class="ed-problemas__item" onclick={() => irParaErro(e)}>{e.texto}</button></li>
            {/each}
          </ul>
        {:else}
          <p>Nada impede a publicação deste tour.</p>
        {/if}
        {#if resultado.avisos.length}
          <h2>Avisos</h2>
          <ul>{#each resultado.avisos as a (a)}<li>{a}</li>{/each}</ul>
        {/if}
        <p class="nota">Acessibilidade: {resultado.acessibilidade.done} de {resultado.acessibilidade.total} itens prontos (texto alternativo, audiodescrição revisada, descrição dos pontos, texto alternativo das imagens).</p>
      </section>
    {/if}

    {#if linkPr}
      <p class="ed-aviso ed-aviso--ok" role="status">
        <span>
          {linkPr.semMudanca ? 'O PR já tem estas mudanças:' : linkPr.novo ? 'PR aberto:' : 'PR atualizado:'}
          <a href={linkPr.url} target="_blank" rel="noopener">#{linkPr.numero}</a>.
          Quando você integrar o PR (depois que o teste "build" passar), {ed.base?.sha ? 'o site é atualizado' : 'o tour entra no ar'} em <a href={tourHomeUrl(ed.tour.tour.id)} target="_blank" rel="noopener">{location.origin}{tourHomeUrl(ed.tour.tour.id)}</a>.
        </span>
        <button type="button" class="btn btn--pequeno" onclick={() => (linkPr = null)} aria-label="Fechar aviso">Fechar</button>
      </p>
    {:else if publicadoNoPainel}
      <p class="ed-aviso ed-aviso--ok" role="status">
        <span>
          {#if publicadoNoPainel.situacao === 'publicado'}
            Publicado em <a href={publicadoNoPainel.url} target="_blank" rel="noopener">{publicadoNoPainel.url}</a>. Pode levar até um minuto para aparecer.
          {:else}
            Enviado para aprovação. O tour entra no ar em {publicadoNoPainel.url} quando o administrador aprovar; depois disso, suas mudanças vão direto.
          {/if}
        </span>
        <button type="button" class="btn btn--pequeno" onclick={() => (publicadoNoPainel = null)} aria-label="Fechar aviso">Fechar</button>
      </p>
    {:else if ed.aviso || mensagem}
      {@render aviso()}
    {/if}

    {#if ed.revisando}
      <FilaRevisao tour={ed.tour} onsair={sairDaRevisao} onia={(ids, o) => descreverIA.abrir(ids, o)} />
    {:else}
    <nav class="ed-cenas" aria-label="Cenas do tour">
      <Passos tour={ed.tour} base={ed.base} onir={irParaPasso} />
      {#if ed.tour.scenes.length}
        <button type="button" class="ed-cenas__revisar" id="abrir-revisao" onclick={() => revisar()}>Revisar textos <span>{aRevisar ? `${aRevisar} a revisar` : 'tudo revisado'}</span></button>
      {/if}
      <div class="ed-cenas__cab">
        <h2>Cenas ({ed.tour.scenes.length})</h2>
      </div>
      <label class="ed-cenas__busca">
        <span class="sr-only">Buscar cena</span>
        <input type="search" bind:value={busca} placeholder="Buscar cena…" />
      </label>
      <div class="ed-cenas__lista" bind:this={listaCenas}>
        {#each gruposCenas as g (g.id)}
          <details class="ed-cenas__grupo" open>
            <summary>{g.nome} <span>{g.cenas.length}</span></summary>
            <ol>
              {#each g.cenas as s (s)}
                <li class:ativo={s.id === ed.cenaId}>
                  <button type="button" class="ed-cenas__item" aria-current={s.id === ed.cenaId ? 'true' : undefined} onclick={() => irPara(s.id)}>
                    <Capa src={s.media.thumb || s.media.src} largura={120} icone={s.icon || 'camera'} classe="ed-cenas__capa" />
                    <span class="ed-cenas__titulo">{s.title}</span>
                    <small>
                      {contar(s.hotspots.length, 'ponto', 'pontos')}{s.id === ed.tour.tour.startScene ? ' · inicial' : ''}{s.hidden ? ' · interna' : ''}{s.media.src?.startsWith('local:') ? ' · foto nova' : ''}{!s.media.src ? ' · sem foto' : ''}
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
          </details>
        {/each}
      </div>
      <div class="ed-cenas__acoes" id="acoes-cenas">
        <button type="button" class="btn btn--primario" onclick={() => inputFotos.click()} disabled={lendoFotos}>+ Cenas a partir de fotos…</button>
        <button type="button" class="btn" onclick={adicionarCena}>+ Cena sem foto</button>
        <input bind:this={inputFotos} type="file" accept="image/jpeg" multiple hidden onchange={adicionarCenasDeFotos} />
      </div>
    </nav>

    <main class="ed-palco">
      {#if cena}
        <div class="ed-palco__barra" role="toolbar" aria-label="Ferramentas da cena">
          {#if trilha.length}
            <button type="button" class="btn btn--pequeno" onclick={voltar} title="Voltar à cena anterior">← {ed.tour.scenes.find((s) => s.id === trilha.at(-1))?.title ?? 'Voltar'}</button>
          {/if}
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
          dica={dicaDoPonto}
          onclicar={aoClicarNaFoto}
          onselecionar={selecionarPonto}
          onmover={aoMoverPonto}
          onabrir={abrirDestinoDoPonto}
        />
      {:else}
        <div class="ed-palco__vazio">
          <h1>Comece adicionando cenas</h1>
          <p>Escolha suas fotos 360° (JPEG, formato 2:1). Cada foto vira uma cena; depois você liga as cenas com pontos de navegação.</p>
          <button type="button" class="btn btn--primario" onclick={() => inputFotos.click()} disabled={lendoFotos}>Escolher fotos 360°…</button>
        </div>
      {/if}
    </main>

    <aside class="ed-painel" aria-label="Propriedades">
      <div class="ed-painel__abas" role="tablist" aria-label="O que editar">
        <button type="button" role="tab" aria-selected={ed.aba === 'tour'} onclick={() => (ed.aba = 'tour')}>Tour</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'pagina'} onclick={() => (ed.aba = 'pagina')}>Página</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'roteiros'} onclick={() => (ed.aba = 'roteiros')}>Roteiros</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'cena'} disabled={!cena} onclick={() => (ed.aba = 'cena')}>Cena</button>
        <button type="button" role="tab" aria-selected={ed.aba === 'ponto'} disabled={!ponto} onclick={() => (ed.aba = 'ponto')}>Ponto</button>
      </div>
      <div class="ed-painel__corpo" role="tabpanel" bind:this={corpoPainel}>
        {#if ed.aba === 'tour'}
          <h2>Dados do tour</h2>
          <FormTour tour={ed.tour} publicado={Boolean(ed.base)} />
        {:else if ed.aba === 'pagina'}
          <h2>Página do tour</h2>
          <FormPagina tour={ed.tour} {cena} vista={viewer} propria={PAGINAS_PROPRIAS.has(ed.tour.tour.id)} onver={verPagina} oncapa={capaDaVista} />
        {:else if ed.aba === 'roteiros'}
          <h2>Roteiros</h2>
          <FormRoteiros tour={ed.tour} cenaId={ed.cenaId} onirpara={verCena} onver={(route) => verNoPlayer({ route })} />
        {:else if ed.aba === 'ponto' && ponto}
          <h2>
            <span class="ed-painel__icone hs--{ponto.type}" aria-hidden="true">{@html iconHtml(hotspotIconName(ponto, { tour: ed.tour.tour, byId: new Map(ed.tour.scenes.map((s) => [s.id, s])) }), 16)}</span>
            {ponto.label}
          </h2>
          <button type="button" class="btn btn--pequeno btn--suave btn--voltar" onclick={() => (ed.aba = 'cena')}>← Voltar para a cena</button>
          {#key ponto.id}
            <FormPonto {ponto} {cena} tour={ed.tour} vista={() => viewer.vista()} olharPara={(p) => viewer.olharPara(p)} onremover={excluirPonto} onduplicar={duplicarPonto} onirpara={irPara} oncriarvolta={criarVolta} />
          {/key}
        {:else if cena}
          <h2>{cena.title}</h2>
          {#key cena}
            <FormCena {cena} tour={ed.tour} vista={() => viewer.vista()} onremover={excluirCena} onselecionarPonto={selecionarPonto} onadicionarPonto={adicionarPontoNaVista} onia={() => descreverIA.abrir([cena.id])} onrevisar={() => revisar(cena.id)} />
          {/key}
        {/if}
      </div>
    </aside>
    {/if}
  </div>
{/if}

{#if !ed.carregando}
  <NovoTour bind:this={novoTour} />
  <DescreverComIA bind:this={descreverIA} onrevisar={revisar} onavisar={avisar} />
  <Tutorial bind:this={tutorial} />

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

  <dialog bind:this={dialogoPublicar} class="ed-dialogo" aria-labelledby="pub-titulo">
    <form onsubmit={confirmarPublicacao}>
      <h2 id="pub-titulo">Publicar mudanças</h2>
      {#if mudancas?.novo}
        <p>Este tour ainda não existe no repositório: será publicado inteiro.</p>
      {:else if mudancas}
        <p>Em relação ao tour que está no ar:</p>
        <ul class="ed-mudancas">
          {#if mudancas.tour.length}<li><b>Tour:</b> {mudancas.tour.join(', ')}</li>{/if}
          {#each mudancas.novas as t (t)}<li><b>Cena nova:</b> {t}</li>{/each}
          {#each mudancas.removidas as t (t)}<li><b>Cena removida:</b> {t}</li>{/each}
          {#each mudancas.alteradas as x (x.titulo)}<li><b>{x.titulo}:</b> {x.itens.join('; ')}</li>{/each}
        </ul>
      {/if}
      {#if arquivosNovos}<p class="nota">Antes, {arquivosNovos === 1 ? 'vai' : 'vão'} para o R2 {contar(arquivosNovos, 'arquivo novo', 'arquivos novos')} (fotos e sons).</p>{/if}
      <div class="campo">
        <label for="pub-desc">O que você mudou (vai no PR, opcional)</label>
        <textarea id="pub-desc" rows="3" bind:value={descricaoMudanca} placeholder="Ex.: reposicionei os pontos do Bloco E e corrigi o texto da biblioteca"></textarea>
      </div>
      <p class="nota">O site só muda quando você integrar o PR.</p>
      <div class="linha linha--botoes">
        <button type="submit" class="btn btn--primario">Publicar</button>
        <button type="button" class="btn" onclick={() => dialogoPublicar.close()}>Cancelar</button>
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
