<script module>
  const CHAVE = 'imersalab:tutorial';
  const PARTES = {
    inicio: [{ alvo: '#novo-tour', titulo: 'Comece por aqui', texto: 'Crie um tour com o nome e as fotos 360°. Tudo é salvo sozinho neste navegador, e nada vai ao ar sem você publicar.' }],
    editor: [
      { alvo: '.passos', titulo: 'Próximos passos', texto: 'A lista do que falta no tour. Clique num item e o editor abre a tarefa.' },
      { alvo: '#acoes-cenas', titulo: 'Fotos viram cenas', texto: 'Escolha várias fotos de uma vez. Cada uma vira um lugar do tour, e a lista fica nesta coluna.' },
      { alvo: '.ed-palco__barra, .ed-palco', titulo: 'Ligue um lugar ao outro', texto: 'Com uma cena aberta, use "+ Ponto de navegação" e clique na foto, em cima da porta ou do caminho.' },
      { alvo: '#abrir-revisao', titulo: 'Textos: a IA rascunha, você revisa', texto: 'A fila mostra a foto ao lado do texto. Você corrige, aprova e vai para a próxima.' },
      { alvo: '#ver-publicar', titulo: 'Veja e publique', texto: 'Pré-visualizar abre o tour como o visitante vai ver. Quando estiver bom, publique.' },
    ],
  };
  const vistas = () => {
    try {
      return JSON.parse(localStorage.getItem(CHAVE)) ?? [];
    } catch {
      return [];
    }
  };
</script>

<script>
  /** Tutorial de primeira vez: a tela escurece e um recorte mostra uma parte por vez. */
  import { tick } from 'svelte';

  let dialogo;
  let passos = $state.raw([]);
  let i = $state(0);
  let area = $state(null);
  let titulo = $state();
  const passo = $derived(passos[i]);
  const embaixo = $derived(area && area.y + area.h / 2 < innerHeight / 2);

  /** Mostra uma parte, se ainda não foi vista (ou sempre, com `rever`). */
  export async function abrir(parte, { rever = false } = {}) {
    if (!rever && vistas().includes(parte)) return;
    // Com outra janela aberta (o assistente de tour novo, por exemplo), espera ela fechar.
    const outra = document.querySelector('dialog[open]');
    if (outra) return outra.addEventListener('close', () => abrir(parte, { rever }), { once: true });
    await tick();
    const lista = PARTES[parte].filter((p) => achar(p));
    if (!lista.length) return;
    passos = lista;
    i = 0;
    marcar([parte]);
    dialogo.showModal();
    mostrar();
  }
  const marcar = (partes) => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify([...new Set([...vistas(), ...partes])]));
    } catch {}
  };
  /** O primeiro elemento visível entre os seletores do passo, na ordem em que foram escritos. */
  function achar(p) {
    for (const s of p.alvo.split(', ')) {
      const el = document.querySelector(s);
      if (el?.getClientRects().length) return el;
    }
    return null;
  }
  async function mostrar() {
    achar(passo)?.scrollIntoView({ block: 'nearest' });
    medir();
    await tick();
    titulo?.focus();
  }
  function medir() {
    if (!dialogo?.open || !passo) return;
    const r = achar(passo)?.getBoundingClientRect();
    if (!r) return (area = null);
    const x = Math.max(4, r.left - 6);
    const y = Math.max(4, r.top - 6);
    area = { x, y, w: Math.min(innerWidth - 4, r.right + 6) - x, h: Math.min(innerHeight - 4, r.bottom + 6) - y };
  }
  function ir(n) {
    if (n >= passos.length) return dialogo.close();
    i = n;
    mostrar();
  }
  /** Quem pula não quer ver as outras partes também. */
  function pular() {
    marcar(Object.keys(PARTES));
    dialogo.close();
  }

  // O cartão fica ao lado do recorte quando cabe; senão, acima ou abaixo.
  const LARGURA = 340;
  const posicao = $derived.by(() => {
    if (!area) return 'left: 50%; top: 40%; transform: translate(-50%, -50%)';
    const topo = Math.max(12, Math.min(area.y, innerHeight - 270));
    if (area.x + area.w + LARGURA + 28 < innerWidth) return `left: ${area.x + area.w + 14}px; top: ${topo}px`;
    if (area.x - LARGURA - 28 > 0) return `left: ${area.x - LARGURA - 14}px; top: ${topo}px`;
    const x = Math.max(12, Math.min(area.x, innerWidth - LARGURA - 12));
    const vertical = area.h > innerHeight * 0.6 ? 'bottom: 12px' : embaixo ? `top: ${area.y + area.h + 14}px` : `bottom: ${innerHeight - area.y + 14}px`;
    return `left: ${x}px; ${vertical}`;
  });
</script>

<svelte:window onresize={medir} />

<dialog bind:this={dialogo} class="tutorial" aria-labelledby="tutorial-titulo" aria-describedby="tutorial-texto" oncancel={(e) => { e.preventDefault(); pular(); }}>
  {#if passo}
    {#if area}<div class="tutorial__foco" style="left: {area.x}px; top: {area.y}px; width: {area.w}px; height: {area.h}px"></div>{:else}<div class="tutorial__fundo"></div>{/if}
    <div class="tutorial__cartao" style={posicao}>
      {#if passos.length > 1}<p class="nota">{i + 1} de {passos.length}</p>{/if}
      <h2 id="tutorial-titulo" tabindex="-1" bind:this={titulo}>{passo.titulo}</h2>
      <p id="tutorial-texto">{passo.texto}</p>
      <div class="linha--botoes">
        <button type="button" class="btn btn--primario btn--pequeno" onclick={() => ir(i + 1)}>{i + 1 < passos.length ? 'Próximo' : 'Entendi'}</button>
        {#if i > 0}<button type="button" class="btn btn--pequeno" onclick={() => ir(i - 1)}>Voltar</button>{/if}
        <button type="button" class="btn btn--pequeno btn--suave" onclick={pular}>Pular tutorial</button>
      </div>
    </div>
  {/if}
</dialog>
