<script>
  /** As duas cores da marca, com amostra de como ficam e aviso quando o contraste exige ajuste. */
  import { variaveisDaMarca, ehCor, COR_PADRAO, DESTAQUE_PADRAO } from '../shared/cores.js';

  let { marca } = $props();
  const uid = `cor-${Math.random().toString(36).slice(2, 8)}`;
  const campos = [
    { chave: 'color', nome: 'Cor principal', padrao: COR_PADRAO },
    { chave: 'accent', nome: 'Cor de destaque', padrao: DESTAQUE_PADRAO },
  ];
  const vars = $derived(variaveisDaMarca(marca));
  const ajustada = $derived(ehCor(marca.color) && vars['--azul'] !== marca.color.toLowerCase());
</script>

<div class="linha">
  {#each campos as c (c.chave)}
    <div class="campo">
      <label for="{uid}-{c.chave}">{c.nome}</label>
      <div class="campo-cor">
        <input type="color" aria-label="{c.nome}: escolher na paleta" value={ehCor(marca[c.chave]) ? marca[c.chave] : c.padrao} oninput={(e) => (marca[c.chave] = e.currentTarget.value)} />
        <input id="{uid}-{c.chave}" value={marca[c.chave] ?? ''} placeholder={c.padrao} maxlength="7" spellcheck="false" autocomplete="off"
          onchange={(e) => { const v = e.currentTarget.value.trim(); marca[c.chave] = /^[0-9a-f]{6}$/i.test(v) ? `#${v}` : v; }} />
      </div>
    </div>
  {/each}
</div>
<p class="amostra-cores" aria-hidden="true">
  <span style="background: {vars['--azul']}; color: #fff">Fundo</span>
  <span style="background: {vars['--laranja']}; color: {vars['--sobre-laranja']}">Botão</span>
</p>
{#if ajustada}<p class="nota">A cor principal foi escurecida na página para o texto branco continuar legível.</p>{/if}
