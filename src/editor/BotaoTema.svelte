<script>
  /** Alterna entre modo claro e escuro (o mesmo botão das páginas do site). */
  import { botaoTema } from '../shared/tema.js';

  const montar = (el) => el.append(botaoTema('btn btn--icone'));
</script>

<span class="ed-tema" use:montar></span>
