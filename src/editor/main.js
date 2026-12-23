import { mount } from 'svelte';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '../styles/base.css';
import '../styles/player.css'; // mesmos marcadores do player, para o editor mostrar o que o visitante verá
import './editor.css';
import './guia.css';
import { PAINEL, entrar } from '../shared/painel.js';

const alvo = document.getElementById('app');
try {
  if (!PAINEL || (await entrar())) {
    const { default: App } = await import('./App.svelte'); // depois da sessão: o estado do editor já nasce sabendo quem é
    alvo.textContent = '';
    mount(App, { target: alvo });
  }
} catch (err) {
  alvo.firstElementChild.textContent = err.message;
}
