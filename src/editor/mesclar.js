/**
 * Mescla de três vias do tour.json, para publicar sem desfazer o que mudou na main
 * depois que o rascunho foi aberto (por outro PR, outro computador ou outra pessoa).
 *
 * base  = tour.json da main quando o rascunho foi aberto
 * meu   = rascunho do editor
 * deles = tour.json da main agora
 *
 * Regra por campo: o que só um lado mudou, vale esse lado; se os dois mudaram para valores
 * diferentes, vale o rascunho e o caminho entra em `conflitos` para a pessoa conferir.
 * Listas de objetos com "id" (cenas, pontos, categorias, roteiros) são mescladas item a item.
 */
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const listaComId = (v) => Array.isArray(v) && v.every((x) => objeto(x) && typeof x.id === 'string');

export function mesclar3(base, meu, deles, caminho = '', conflitos = []) {
  if (igual(meu, deles)) return { valor: meu, conflitos };
  if (igual(meu, base)) return { valor: deles, conflitos };
  if (igual(deles, base)) return { valor: meu, conflitos };

  if (objeto(meu) && objeto(deles)) {
    const b = objeto(base) ? base : {};
    const valor = {};
    const chaves = [...new Set([...Object.keys(meu), ...Object.keys(deles), ...Object.keys(b)])];
    for (const k of chaves) {
      const r = mesclar3(b[k], meu[k], deles[k], caminho ? `${caminho}.${k}` : k, conflitos).valor;
      if (r !== undefined) valor[k] = r;
    }
    return { valor, conflitos };
  }

  if (listaComId(meu) && listaComId(deles)) {
    const b = listaComId(base) ? base : [];
    const porId = (l) => new Map(l.map((x) => [x.id, x]));
    const mB = porId(b);
    const mD = porId(deles);
    const valor = [];
    // Ordem do rascunho; itens que a main criou entram depois.
    for (const item of meu) {
      if (!mD.has(item.id) && mB.has(item.id)) {
        // A main apagou. Se o rascunho não mexeu no item, apaga; se mexeu, mantém e avisa.
        if (igual(item, mB.get(item.id))) continue;
        conflitos.push(`${caminho}[${item.id}] (apagado na main, editado no rascunho)`);
        valor.push(item);
        continue;
      }
      valor.push(mesclar3(mB.get(item.id), item, mD.get(item.id), `${caminho}[${item.id}]`, conflitos).valor);
    }
    const noMeu = new Set(meu.map((x) => x.id));
    for (const item of deles) {
      if (noMeu.has(item.id)) continue;
      if (mB.has(item.id)) {
        // O rascunho apagou. Se a main não mexeu, fica apagado; se mexeu, volta e avisa.
        if (igual(item, mB.get(item.id))) continue;
        conflitos.push(`${caminho}[${item.id}] (apagado no rascunho, editado na main)`);
      }
      valor.push(item);
    }
    return { valor, conflitos };
  }

  conflitos.push(caminho || '(tour inteiro)');
  return { valor: meu, conflitos };
}
