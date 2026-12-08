import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// No GitHub Pages o site fica em https://tiago070.github.io/imersalab2/.
// Para outro endereço, defina BASE_PATH (por exemplo BASE_PATH=/ para um domínio próprio).
const base = process.env.BASE_PATH ?? '/imersalab2/';

export default defineConfig({
  base,
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        player: resolve(import.meta.dirname, 'player/index.html'),
        campusCeres: resolve(import.meta.dirname, 'tours/campus-ceres/index.html'),
        campusCeresSobre: resolve(import.meta.dirname, 'tours/campus-ceres/sobre.html'),
      },
    },
  },
});
