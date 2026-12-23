import { mount } from 'svelte';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '../styles/base.css';
import '../styles/player.css'; // mesmos marcadores do player, para o editor mostrar o que o visitante verá
import './editor.css';
import './guia.css';
import App from './App.svelte';

const alvo = document.getElementById('app');
alvo.textContent = '';
mount(App, { target: alvo });
