<script>
  /** Minha conta: aceite dos termos no primeiro acesso, dados guardados, cópia e exclusão. */
  import BotaoTema from '../editor/BotaoTema.svelte';
  import { SAIR, sessao, pedir } from '../shared/painel.js';
  import { TERMO } from '../shared/termo.js';
  import { quando, tamanho } from './texto.js';

  let termo = $state(sessao.termo);
  let aceito = $state(false);
  let conta = $state.raw(null);
  let confirmar = $state('');
  let ocupado = $state(false);
  let erro = $state('');
  let excluida = $state(false);

  /** Só volta para páginas do próprio painel: o endereço pode vir num link feito por outra pessoa. */
  function destino() {
    const volta = new URLSearchParams(location.search).get('volta') ?? '';
    return /^\/(editor|painel)\/(#[\w-]*)?$/.test(volta) ? volta : '/editor/';
  }
  async function tentar(fn) {
    erro = '';
    ocupado = true;
    try {
      await fn();
    } catch (err) {
      erro = err.message;
    } finally {
      ocupado = false;
    }
  }
  const aceitar = (e) => {
    e.preventDefault();
    tentar(async () => {
      await pedir('/api/eu/termo', { metodo: 'POST', corpo: { versao: TERMO } });
      location.replace(destino());
    });
  };
  const excluir = (e) => {
    e.preventDefault();
    if (!confirm('Excluir a sua conta e todos os seus tours? Não dá para desfazer.')) return;
    tentar(async () => {
      await pedir('/api/eu', { metodo: 'DELETE', corpo: { confirmar } });
      // O rascunho também mora neste navegador (src/editor/rascunho.js).
      indexedDB.deleteDatabase(`imersalab-editor-${sessao.id}`);
      localStorage.removeItem('imersalab-pessoa');
      excluida = true;
    });
  };
  tentar(async () => (conta = await pedir('/api/eu/conta')));
</script>

<header class="p-topo">
  <a class="p-topo__marca" href="/editor/"><b>ImersaLab</b> <span>Minha conta</span></a>
  <nav aria-label="Conta">
    {#if termo && !excluida}<a class="btn" href="/editor/">Meus tours</a>{/if}
    <BotaoTema />
    <a class="btn" href={SAIR}>Sair</a>
  </nav>
</header>

<main class="p-corpo p-corpo--estreito">
  {#if excluida}
    <h1>Conta excluída</h1>
    <p role="status">O seu cadastro, os seus tours e os arquivos deles foram apagados. <a href={SAIR}>Sair</a>.</p>
  {:else}
    <h1>{termo ? 'Minha conta' : 'Antes de começar'}</h1>
    {#if erro}<p class="p-aviso p-aviso--erro" role="alert">{erro}</p>{/if}
    {#if !termo}
      <form onsubmit={aceitar}>
        <p>O principal, em três linhas:</p>
        <ul class="p-pontos">
          <li>Só publique fotos e sons que você pode usar, com autorização do local e das pessoas que aparecem.</li>
          <li>Guardamos o seu nome, o seu e-mail e um registro das suas ações, por segurança.</li>
          <li>Você pode baixar ou apagar tudo quando quiser, nesta página.</li>
        </ul>
        <label class="p-check">
          <input type="checkbox" bind:checked={aceito} required />
          <span>Tenho 18 anos ou mais, li e aceito os <a href="/termos/" target="_blank">termos de uso</a>, e li o <a href="/privacidade/" target="_blank">aviso de privacidade</a>.</span>
        </label>
        <button type="submit" class="btn btn--primario" disabled={!aceito || ocupado}>Continuar</button>
      </form>
    {/if}
    {#if conta}
      <section aria-labelledby="c-dados">
        <h2 id="c-dados">Seus dados</h2>
        <dl class="p-dados">
          <div><dt>Nome</dt><dd>{conta.nome}</dd></div>
          <div><dt>E-mail</dt><dd>{conta.email}</dd></div>
          <div><dt>Cadastro</dt><dd>{quando(conta.criadoEm)}</dd></div>
          {#if conta.termoEm}<div><dt>Termos aceitos</dt><dd>{quando(conta.termoEm)}</dd></div>{/if}
          <div><dt>Tours</dt><dd>{conta.tours}</dd></div>
          <div><dt>Fotos e sons</dt><dd>{tamanho(conta.bytes)} de {tamanho(conta.limite)}</dd></div>
        </dl>
        <p class="p-nota">Algo errado no nome ou no e-mail? Peça a correção ao administrador.</p>
      </section>
      <section aria-labelledby="c-copia">
        <h2 id="c-copia">Baixar meus dados</h2>
        <p>Um arquivo com o cadastro, o registro de ações e os seus tours. Para levar as fotos junto, abra cada tour e use Mais › Exportar pacote .zip.</p>
        <a class="btn" href="/api/eu/dados" download>Baixar meus dados</a>
      </section>
      {#if conta.excluir}
        <section aria-labelledby="c-excluir">
          <h2 id="c-excluir">Excluir a conta</h2>
          <p>Apaga o cadastro e {conta.tours ? conta.tours === 1 ? 'o seu tour, mesmo que esteja no ar' : `os seus ${conta.tours} tours, inclusive os que estão no ar` : 'os rascunhos'}. Não dá para desfazer. Se um tour é de uma instituição, peça antes ao administrador para passá-lo a outra pessoa.</p>
          <form class="p-form" onsubmit={excluir}>
            <div><label for="c-confirmar">Digite o seu e-mail para confirmar</label><input id="c-confirmar" type="email" bind:value={confirmar} autocomplete="off" required /></div>
            <button type="submit" class="btn p-perigo" disabled={ocupado || confirmar.trim().toLowerCase() !== conta.email}>Excluir minha conta</button>
          </form>
        </section>
      {/if}
    {/if}
    <p class="p-nota"><a href="/termos/">Termos de uso</a> · <a href="/privacidade/">Aviso de privacidade</a></p>
  {/if}
</main>
