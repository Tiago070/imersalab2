import { mount } from 'svelte';
import '../styles/base.css';
import './painel.css';
import { carregarSessao } from '../shared/painel.js';

const alvo = document.getElementById('app');
try {
  await carregarSessao();
  const { default: Conta } = await import('./Conta.svelte');
  alvo.textContent = '';
  mount(Conta, { target: alvo });
} catch (err) {
  alvo.firstElementChild.textContent = err.message;
}
