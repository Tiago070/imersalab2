/**
 * Modo claro ou escuro das páginas do site e do editor (o player é sempre escuro).
 * Sem escolha da pessoa, segue o sistema. A escolha fica só neste navegador e é esquecida quando
 * volta a coincidir com a do sistema: assim o botão tem dois estados e o automático não se perde.
 * O primeiro valor é aplicado no <head>, antes de a página aparecer, por scripts/vite-tema.mjs.
 */
import { icon } from './icons.js';

export const CHAVE_TEMA = 'imersalab:tema';
const raiz = () => document.documentElement;
const sistema = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');

function escolhido() {
  try {
    const v = localStorage.getItem(CHAVE_TEMA);
    return v === 'claro' || v === 'escuro' ? v : null;
  } catch {
    return null; // armazenamento bloqueado: segue o sistema
  }
}

export const temaAtual = () => raiz().dataset.tema ?? 'claro';

export function alternarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  try {
    if (novo === sistema()) localStorage.removeItem(CHAVE_TEMA);
    else localStorage.setItem(CHAVE_TEMA, novo);
  } catch {
    // Sem armazenamento, a escolha vale só até recarregar.
  }
  raiz().dataset.tema = novo;
}

/** Botão pronto para o cabeçalho; também acompanha o sistema e as outras abas. */
export function botaoTema(classe) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = classe;
  b.innerHTML = icon('sun-moon', { size: 22 });
  const nomear = () => {
    const nome = temaAtual() === 'escuro' ? 'Usar modo claro' : 'Usar modo escuro';
    b.setAttribute('aria-label', nome);
    b.title = nome;
  };
  const acompanhar = () => {
    raiz().dataset.tema = escolhido() ?? sistema();
  };
  b.addEventListener('click', alternarTema);
  new MutationObserver(nomear).observe(raiz(), { attributeFilter: ['data-tema'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', acompanhar);
  addEventListener('storage', (e) => e.key === CHAVE_TEMA && acompanhar());
  nomear();
  return b;
}
