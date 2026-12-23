import { mount } from 'svelte';
import '../styles/base.css';
import './painel.css';
import { carregarSessao } from '../shared/painel.js';

const alvo = document.getElementById('app');
try {
  await carregarSessao();
  const { default: App } = await import('./App.svelte');
  alvo.textContent = '';
  mount(App, { target: alvo });
} catch (err) {
  alvo.firstElementChild.textContent = err.message;
}
