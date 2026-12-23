<script>
  import { pedir } from '../shared/painel.js';
  import { tamanho } from './texto.js';

  let { pessoas, fazer } = $props();
  let nome = $state('');
  let email = $state('');
  let convite = $state(null); // { nome, email, acesso }

  async function criar(e) {
    e.preventDefault();
    const dados = { nome: nome.trim(), email: email.trim() };
    const r = await fazer(() => pedir('/api/pessoas', { metodo: 'POST', corpo: dados }), `Cadastro de ${dados.nome} criado.`);
    if (!r) return;
    convite = { ...dados, acesso: r.acesso };
    nome = '';
    email = '';
  }
  const textoDoConvite = (c) =>
    `Olá, ${c.nome}! Você já pode criar tours 360° no ImersaLab.\n\n1. Abra ${location.origin}/editor/\n2. Digite este e-mail: ${c.email}\n3. Use o código que vai chegar na sua caixa de entrada (confira também o spam).`;
  let copiado = $state(false);
  async function copiar() {
    await navigator.clipboard.writeText(textoDoConvite(convite));
    copiado = true;
    setTimeout(() => (copiado = false), 2500);
  }
  const acessoRuim = (r) => r?.acesso && r.acesso !== 'ok';
  async function bloquear(p) {
    const txt = p.ativo ? `Bloquear ${p.nome}? A pessoa perde o acesso na hora. Os tours dela continuam como estão.` : `Liberar de novo o acesso de ${p.nome}?`;
    if (!confirm(txt)) return;
    const r = await fazer(() => pedir(`/api/pessoas/${p.id}`, { metodo: 'PATCH', corpo: { ativo: !p.ativo } }), p.ativo ? `${p.nome} não acessa mais o painel.` : `${p.nome} pode entrar de novo.`);
    if (!p.ativo && acessoRuim(r)) convite = { ...p, acesso: r.acesso };
  }
  function excluir(p) {
    if (!confirm(`Excluir o cadastro de ${p.nome}? O nome e o e-mail são apagados; o registro de ações fica sem identificação.`)) return;
    fazer(() => pedir(`/api/pessoas/${p.id}`, { metodo: 'DELETE' }), 'Cadastro excluído.');
  }
</script>

<section aria-labelledby="p-novo">
  <h2 id="p-novo">Cadastrar uma pessoa</h2>
  <form class="p-form" onsubmit={criar}>
    <div><label for="p-nome">Nome</label><input id="p-nome" bind:value={nome} required maxlength="100" autocomplete="off" /></div>
    <div><label for="p-email">E-mail</label><input id="p-email" type="email" bind:value={email} required maxlength="200" autocomplete="off" /></div>
    <button type="submit" class="btn btn--primario">Cadastrar</button>
  </form>
  <p class="p-nota">A pessoa entra com um código enviado ao e-mail, sem senha, e só vê os próprios tours.</p>
  {#if convite}
    <div class="p-convite">
      {#if convite.acesso === 'manual'}
        <p class="p-aviso p-aviso--erro">Falta um passo: inclua {convite.email} na política da aplicação, no Cloudflare Access. Sem isso, o código não é enviado.</p>
      {:else if convite.acesso === 'falhou'}
        <p class="p-aviso p-aviso--erro">O cadastro foi salvo, mas a Cloudflare não aceitou a atualização de quem pode entrar.
          <button type="button" class="btn" onclick={async () => (convite.acesso = (await fazer(() => pedir('/api/acesso/sincronizar', { metodo: 'POST', corpo: {} })))?.acesso ?? 'falhou')}>Tentar de novo</button></p>
      {/if}
      <p>O ImersaLab não envia e-mail de convite. Copie e mande para {convite.nome}:</p>
      <pre>{textoDoConvite(convite)}</pre>
      <button type="button" class="btn" onclick={copiar}>{copiado ? 'Copiado' : 'Copiar convite'}</button>
      <button type="button" class="btn" onclick={() => (convite = null)}>Fechar</button>
    </div>
  {/if}
</section>

<section aria-labelledby="p-todas">
  <h2 id="p-todas">Pessoas</h2>
  <p class="p-nota">Espaço usado por todos: {tamanho(pessoas.reduce((s, p) => s + p.bytes, 0))}.</p>
  <ul class="p-lista">
    {#each pessoas as p (p.id)}
      <li class="p-item">
        <div>
          <h3>{p.nome} {#if p.geral}<span class="p-selo">Administrador</span>{:else if !p.ativo}<span class="p-selo p-selo--erro">Sem acesso</span>{/if}</h3>
          <p>{p.email} · {p.tours} {p.tours === 1 ? 'tour' : 'tours'} · {tamanho(p.bytes)}</p>
        </div>
        {#if !p.geral}
          <div class="p-acoes">
            <button type="button" class="btn" onclick={() => bloquear(p)} aria-label="{p.ativo ? 'Bloquear' : 'Liberar'} {p.nome}">{p.ativo ? 'Bloquear' : 'Liberar'}</button>
            <button type="button" class="btn p-perigo" onclick={() => excluir(p)} aria-label="Excluir {p.nome}">Excluir</button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
</section>
