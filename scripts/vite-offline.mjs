/**
 * Plugin do Vite que grava offline.json: os arquivos do site de que o player precisa para abrir sem internet
 * (a página, o código, inclusive o do modo VR, os estilos e as fontes). O player baixa esta lista
 * junto com o tour; `versao` muda quando qualquer um deles muda.
 */
import { createHash } from 'node:crypto';

/** Percorre os imports a partir da página do player. `bundle` é o do Rollup/Rolldown. */
export function arquivosDoPlayer(bundle) {
  const entrada = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry && c.name === 'player');
  if (!entrada) throw new Error('offline.json: a entrada "player" não está no build.');
  const achados = new Set();
  const visitar = (nome) => {
    if (achados.has(nome)) return;
    achados.add(nome);
    const c = bundle[nome];
    if (c?.type !== 'chunk') return;
    [...c.imports, ...c.dynamicImports].forEach(visitar);
    c.viteMetadata?.importedCss.forEach(visitar);
    c.viteMetadata?.importedAssets.forEach(visitar);
  };
  visitar(entrada.fileName);
  // Fontes e imagens citadas dentro dos estilos.
  for (const nome of [...achados].filter((n) => n.endsWith('.css'))) {
    const css = String(bundle[nome].source);
    for (const outro of Object.keys(bundle)) if (css.includes(outro.split('/').pop())) achados.add(outro);
  }
  return [...achados].sort();
}

export function playerOffline() {
  return {
    name: 'imersalab-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const arquivos = arquivosDoPlayer(bundle);
      const html = bundle['player/index.html'];
      if (!html) throw new Error('offline.json: player/index.html não está no build.');
      const versao = createHash('sha1').update(JSON.stringify(arquivos)).update(String(html.source)).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'offline.json', source: JSON.stringify({ versao, arquivos }) });
    },
  };
}
