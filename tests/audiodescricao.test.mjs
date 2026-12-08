import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { forSpeech } from '../src/player/senses.js';

const base = new URL('../public/tours/campus-ceres/', import.meta.url);

test('gravações da audiodescrição existem e batem com o texto atual', async () => {
  const tour = JSON.parse(await readFile(new URL('tour.json', base), 'utf8'));
  const manifesto = JSON.parse(await readFile(new URL('audiodescricao/manifesto.json', base), 'utf8'));
  for (const s of tour.scenes) {
    const audio = s.a11y?.audioDescription?.audio;
    if (!audio) continue;
    await access(new URL(audio, base));
    const texto = forSpeech(`${s.title}. ${s.a11y.audioDescription.text || s.summary || ''}`);
    const hash = createHash('sha1').update(texto).digest('hex').slice(0, 12);
    assert.equal(
      manifesto[s.id],
      hash,
      `${s.id}: o texto mudou depois da gravação. Rode scripts/voz/gerar-audiodescricao.py para regravar.`,
    );
  }
});
