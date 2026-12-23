/** Validação ao vivo: o mesmo schema e as mesmas regras do build (npm run validate). */
import Ajv2020 from 'ajv/dist/2020.js';
import schema from '../../schema/tour.schema.json';
import { checkIntegrity, accessibilityScore } from '../shared/integrity.js';
import { limpar, explicarErro, locaisNaoSuportados } from './modelo.js';

const validarSchema = new Ajv2020({ allErrors: true, strict: false, validateFormats: false }).compile(schema);

/**
 * @returns {{ erros: Array<{texto: string, cena: string|null, ponto: string|null, aba: string}>, avisos: string[], acessibilidade: object }}
 */
export function validar(tourEditado) {
  const tour = limpar(structuredClone(tourEditado));
  const erros = [];
  if (!validarSchema(tour)) {
    const vistos = new Set();
    for (const e of validarSchema.errors) {
      const x = explicarErro(e, tour);
      if (x && !vistos.has(x.texto)) {
        vistos.add(x.texto);
        erros.push(x);
      }
    }
  } else {
    for (const texto of checkIntegrity(tour)) {
      const m = texto.match(/^cena "([^"]+)"(?:, ponto "([^"]+)")?/);
      erros.push({ texto, cena: m?.[1] ?? null, ponto: m?.[2] ?? null, aba: texto.startsWith('roteiro') ? 'roteiros' : 'tour' });
    }
  }
  const avisos = [];
  const locais = tour.scenes?.filter((s) => s.media?.src?.startsWith('local:')).length ?? 0;
  if (locais) avisos.push(`${locais} cena(s) com foto nova só neste navegador: publique com o R2 conectado ou exporte o pacote .zip e rode o envio.`);
  for (const c of locaisNaoSuportados(tour)) avisos.push(`Arquivo local em ${c} não é enviado pelo script; use uma URL.`);
  const semReview = tour.scenes?.filter((s) => s.a11y?.audioDescription?.text && !s.a11y.audioDescription.reviewed).length ?? 0;
  if (semReview) avisos.push(`${semReview} audiodescrição(ões) ainda sem revisão humana.`);
  const acessibilidade = tour.scenes?.length ? accessibilityScore(tour) : { score: 0, done: 0, total: 0 };
  return { erros, avisos, acessibilidade };
}
