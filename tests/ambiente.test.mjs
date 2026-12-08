import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  paisagemDe,
  PAISAGENS,
  NOMES_PAISAGENS,
} from "../src/player/ambiente.js";

test("paisagemDe reconhece só paisagens sintéticas conhecidas", () => {
  assert.equal(paisagemDe("sintetico:mata"), "mata");
  assert.equal(paisagemDe("sintetico:nao-existe"), null);
  assert.equal(paisagemDe("https://exemplo.org/som.mp3"), null);
  assert.equal(paisagemDe(undefined), null);
});

test("toda paisagem tem nome para o aviso de som ilustrativo", () => {
  for (const k of Object.keys(PAISAGENS)) assert.ok(NOMES_PAISAGENS[k], k);
});

test("som ambiente do tour do Ceres aponta para paisagens válidas e está marcado como ilustrativo", async () => {
  const tour = JSON.parse(
    await readFile(
      new URL("../public/tours/campus-ceres/tour.json", import.meta.url),
      "utf8",
    ),
  );
  for (const s of tour.scenes) {
    const som = s.ambientSound;
    if (!som) continue;
    if (som.src.startsWith("sintetico:")) {
      assert.ok(paisagemDe(som.src), `${s.id}: ${som.src}`);
      assert.equal(
        som.recordedOnSite,
        false,
        `${s.id} usa som sintético e não pode dizer que foi gravado no local`,
      );
    }
  }
});
