import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { toursDoSite } from './scripts/vite-tours.mjs';
import { playerOffline } from './scripts/vite-offline.mjs';
import { validadorDoTour } from './scripts/validador.mjs';
import { licencasDoSite } from './scripts/vite-licencas.mjs';
import { temaSemPiscar } from './scripts/vite-tema.mjs';

// No GitHub Pages o site fica em https://tiago070.github.io/imersalab2/.
// O painel (servidor/) é construído com VITE_PAINEL=1 e BASE_PATH=/; veja scripts/servidor.mjs.
// Para outro endereço, defina BASE_PATH (por exemplo BASE_PATH=/ para um domínio próprio).
const base = process.env.BASE_PATH ?? '/imersalab2/';

export default defineConfig({
  base,
  // Svelte só no editor (editor/); o site e o player continuam em JavaScript puro.
  // toursDoSite gera a página, o manifesto e o índice de cada public/tours/<id>/tour.json;
  // playerOffline lista os arquivos que o player guarda para abrir sem internet;
  // temaSemPiscar aplica o modo escuro antes de a página aparecer;
  // licencasDoSite grava licencas.txt com o aviso de cada biblioteca usada;
  // validadorDoTour entrega ao editor o schema já compilado.
  plugins: [svelte(), toursDoSite(), playerOffline(), temaSemPiscar(), licencasDoSite(), validadorDoTour()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        player: resolve(import.meta.dirname, 'player/index.html'),
        campusCeres: resolve(import.meta.dirname, 'tours/campus-ceres/index.html'),
        tourModelo: resolve(import.meta.dirname, 'tours/modelo/index.html'),
        editor: resolve(import.meta.dirname, 'editor/index.html'),
        termos: resolve(import.meta.dirname, 'termos/index.html'),
        privacidade: resolve(import.meta.dirname, 'privacidade/index.html'),
        ...(process.env.VITE_PAINEL === '1' && {
          painel: resolve(import.meta.dirname, 'painel/index.html'),
          conta: resolve(import.meta.dirname, 'conta/index.html'),
        }),
      },
    },
  },
});
