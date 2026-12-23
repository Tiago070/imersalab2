/** Ids que não podem ser usados por um tour: já são pastas do site em tours/. */
export const IDS_RESERVADOS = ['modelo'];

/**
 * Regras de integridade do tour.json que o JSON Schema não consegue expressar:
 * ids únicos e referências entre cenas, categorias e roteiros.
 * Não depende de nada além de JavaScript puro, para rodar no Node e no navegador.
 *
 * @param {object} tour objeto já validado pelo schema
 * @returns {string[]} lista de erros legíveis (vazia quando está tudo certo)
 */
export function checkIntegrity(tour) {
  const errors = [];
  if (IDS_RESERVADOS.includes(tour.tour.id)) errors.push(`identificador "${tour.tour.id}" é reservado pelo site: escolha outro`);
  const categoryIds = new Set();
  for (const c of tour.categories) {
    if (categoryIds.has(c.id)) errors.push(`categoria repetida: "${c.id}"`);
    categoryIds.add(c.id);
  }

  const sceneIds = new Set();
  for (const s of tour.scenes) {
    if (sceneIds.has(s.id)) errors.push(`cena repetida: "${s.id}"`);
    sceneIds.add(s.id);
  }

  if (!sceneIds.has(tour.tour.startScene)) {
    errors.push(`startScene "${tour.tour.startScene}" não existe`);
  }

  for (const s of tour.scenes) {
    if (!categoryIds.has(s.category)) {
      errors.push(`cena "${s.id}": categoria "${s.category}" não existe`);
    }
    const hotspotIds = new Set();
    for (const h of s.hotspots ?? []) {
      if (hotspotIds.has(h.id)) errors.push(`cena "${s.id}": ponto repetido "${h.id}"`);
      hotspotIds.add(h.id);
      if (h.target && !sceneIds.has(h.target)) {
        errors.push(`cena "${s.id}", ponto "${h.id}": destino "${h.target}" não existe`);
      }
      if (h.target === s.id) {
        errors.push(`cena "${s.id}", ponto "${h.id}": aponta para a própria cena`);
      }
    }
  }

  const routeIds = new Set();
  for (const r of tour.routes ?? []) {
    if (routeIds.has(r.id)) errors.push(`roteiro repetido: "${r.id}"`);
    routeIds.add(r.id);
    for (const id of r.scenes) {
      if (!sceneIds.has(id)) errors.push(`roteiro "${r.id}": cena "${id}" não existe`);
    }
    for (const q of r.questions ?? []) {
      if (!r.scenes.includes(q.scene)) {
        errors.push(`roteiro "${r.id}": pergunta ligada à cena "${q.scene}", que não está no roteiro`);
      }
      if (q.answer !== undefined && (!q.options || q.answer >= q.options.length)) {
        errors.push(`roteiro "${r.id}": resposta fora das opções na cena "${q.scene}"`);
      }
    }
  }
  return errors;
}

/**
 * Nota de acessibilidade do tour, de 0 a 100.
 * Mede quanto do conteúdo tem as camadas que o modo áudio precisa.
 * É a métrica que o editor vai mostrar ao autor.
 */
export function accessibilityScore(tour) {
  const checks = [];
  for (const s of tour.scenes) {
    checks.push(Boolean(s.a11y?.alt));
    checks.push(Boolean(s.a11y?.audioDescription?.text && s.a11y.audioDescription.reviewed));
    for (const h of s.hotspots ?? []) {
      checks.push(Boolean(h.a11y?.description || h.card?.text || h.type === 'navigation'));
      if (h.card?.image) checks.push(Boolean(h.card.imageAlt));
    }
  }
  if (checks.length === 0) return { score: 0, done: 0, total: 0 };
  const done = checks.filter(Boolean).length;
  return { score: Math.round((done / checks.length) * 100), done, total: checks.length };
}
