<script>
  /**
   * A cena em 360° com os pontos, como o visitante verá.
   * Clique na foto (com "Adicionar ponto" ativo) para criar um ponto; arraste um ponto para movê-lo;
   * clique num ponto para editá-lo. Com `travado`, só dá para olhar em volta.
   */
  import { onMount } from 'svelte';
  import { Viewer } from '@photo-sphere-viewer/core';
  import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
  import { hotspotMarker } from '../player/markers.js';
  import { indexTour } from '../shared/tour.js';
  import { urlVisivel } from './estado.svelte.js';
  import { normalizarYaw, arred } from './modelo.js';

  let { cena, tour, selecionado = null, posicionando = null, rotulos = true, travado = false, dica = '', onclicar, onselecionar, onmover, onabrir } = $props();

  let caixa;
  let viewer;
  let markers;
  let pronto = $state(false);
  let erroFoto = $state('');
  let arrasto = null;
  let ultimoClique = { id: null, t: 0 };

  const graus = (rad) => (rad * 180) / Math.PI;
  const rad = (g) => (g * Math.PI) / 180;

  /** Direção para onde a câmera está olhando agora, em graus. */
  export function vista() {
    const p = viewer.getPosition();
    return { yaw: normalizarYaw(graus(p.yaw)), pitch: arred(graus(p.pitch)) };
  }
  export function olharPara(pos) {
    viewer?.rotate({ yaw: rad(pos.yaw), pitch: rad(pos.pitch) });
  }

  onMount(() => {
    viewer = new Viewer({
      container: caixa,
      navbar: ['zoom', 'fullscreen'],
      loadingTxt: 'Carregando a imagem 360°…',
      mousewheelCtrlKey: false,
      lang: { zoomOut: 'Afastar', zoomIn: 'Aproximar', fullscreen: 'Tela cheia', loadError: 'Não foi possível carregar esta imagem 360°.' },
      plugins: [[MarkersPlugin, { clickEventOnMarker: false, defaultHoverScale: false }]],
    });
    markers = viewer.getPlugin(MarkersPlugin);
    // Teclado: Enter num ponto focado seleciona.
    markers.addEventListener('select-marker', ({ marker }) => onselecionar?.(marker.id));
    viewer.addEventListener('click', ({ data }) => {
      if (data.rightclick || data.target?.closest?.('.psv-marker')) return;
      onclicar?.(normalizarYaw(graus(data.yaw)), arred(graus(data.pitch)));
    });
    viewer.addEventListener('panorama-error', () => (erroFoto = 'Não foi possível abrir esta foto. Confira o endereço ou escolha outro arquivo.'));
    pronto = true;

    // Arrastar pontos: impede que o visualizador gire enquanto um ponto é arrastado.
    const bloquear = (e) => {
      if (e.target.closest?.('.psv-marker')) e.stopPropagation();
    };
    caixa.addEventListener('mousedown', bloquear, true);
    caixa.addEventListener('touchstart', bloquear, true);
    caixa.addEventListener('pointerdown', inicioArrasto, true);
    window.addEventListener('pointermove', moverArrasto);
    window.addEventListener('pointerup', fimArrasto);
    return () => {
      window.removeEventListener('pointermove', moverArrasto);
      window.removeEventListener('pointerup', fimArrasto);
      viewer.destroy();
    };
  });

  function inicioArrasto(e) {
    const el = e.target.closest?.('.psv-marker');
    if (!el || e.button > 0 || travado) return;
    arrasto = { id: el.id.replace(/^psv-marker-/, ''), x: e.clientX, y: e.clientY, moveu: false, pos: null };
  }
  function moverArrasto(e) {
    if (!arrasto) return;
    if (!arrasto.moveu && Math.hypot(e.clientX - arrasto.x, e.clientY - arrasto.y) < 5) return;
    arrasto.moveu = true;
    const r = caixa.getBoundingClientRect();
    const p = viewer.dataHelper.viewerCoordsToSphericalCoords({ x: e.clientX - r.left, y: e.clientY - r.top });
    arrasto.pos = p;
    markers.updateMarker({ id: arrasto.id, position: { yaw: p.yaw, pitch: p.pitch } });
  }
  function fimArrasto() {
    if (!arrasto) return;
    const a = arrasto;
    arrasto = null;
    if (a.moveu && a.pos) {
      onmover?.(a.id, normalizarYaw(graus(a.pos.yaw)), arred(graus(a.pos.pitch)));
      return;
    }
    const agora = performance.now();
    // Duplo clique num ponto: abre a cena de destino.
    if (ultimoClique.id === a.id && agora - ultimoClique.t < 400) {
      ultimoClique = { id: null, t: 0 };
      onabrir?.(a.id);
      return;
    }
    ultimoClique = { id: a.id, t: agora };
    onselecionar?.(a.id);
  }

  // Troca de foto: só quando muda a cena ou o arquivo.
  const src = $derived(cena?.media?.src ?? '');
  const cenaId = $derived(cena?.id);
  $effect(() => {
    if (!pronto) return;
    const alvo = src;
    const inicial = cena?.initialView;
    void cenaId;
    erroFoto = '';
    if (!alvo) {
      erroFoto = 'Esta cena ainda não tem foto 360°. Escolha um arquivo ou cole um endereço no painel ao lado.';
      return;
    }
    urlVisivel(alvo).then((url) => {
      if (!url) {
        erroFoto = 'A foto desta cena não está neste navegador. Escolha o arquivo de novo.';
        return;
      }
      viewer
        .setPanorama(url, {
          transition: false,
          position: inicial ? { yaw: rad(inicial.yaw), pitch: rad(inicial.pitch) } : { yaw: 0, pitch: 0 },
          zoom: 50,
        })
        .catch(() => {});
    });
  });

  // Pontos: redesenha quando qualquer ponto, a seleção ou as cenas de destino mudam.
  const assinatura = $derived(JSON.stringify([cena?.hotspots ?? [], selecionado, tour.scenes.map((s) => [s.id, s.icon, s.media?.thumb])]));
  $effect(() => {
    if (!pronto) return;
    void assinatura;
    const t = indexTour($state.snapshot(tour));
    const lista = ($state.snapshot(cena?.hotspots) ?? []).map((h) => {
      const m = hotspotMarker(h, t);
      m.className += h.id === selecionado ? ' is-sel' : '';
      m.tooltip = undefined;
      return m;
    });
    markers.setMarkers(lista);
  });
</script>

<div class="ed-viewer" class:mostrar-rotulos={rotulos} class:posicionando={posicionando !== null}>
  <div class="ed-viewer__psv" bind:this={caixa} role="region" aria-label="Cena em 360°. Use a lista de pontos no painel para editar pelo teclado."></div>
  {#if erroFoto}
    <p class="ed-viewer__vazio">{erroFoto}</p>
  {/if}
  {#if posicionando}
    <p class="ed-viewer__dica" role="status">{dica || 'Clique na foto onde o ponto deve ficar.'} <kbd>Esc</kbd> cancela.</p>
  {/if}
</div>
