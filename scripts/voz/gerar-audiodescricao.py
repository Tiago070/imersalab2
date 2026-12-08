#!/usr/bin/env python3
"""Grava a audiodescrição de cada cena com a voz Alex (Kokoro, licença Apache 2.0).

Uso (uma vez): pip install kokoro-onnx soundfile; baixe kokoro-v1.0.onnx e voices-v1.0.bin em
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Depois:
  node scripts/voz/textos-audiodescricao.mjs > textos.json
  python scripts/voz/gerar-audiodescricao.py textos.json <pasta-do-modelo> public/tours/campus-ceres/audiodescricao
Só regrava as cenas cujo texto mudou (compara com manifesto.json na pasta de saída).
Precisa do ffmpeg para gerar o MP3.
"""
import json, os, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro

VOZ, VELOCIDADE = "pm_alex", 1.0
textos_path, modelo, saida = sys.argv[1:4]
os.makedirs(saida, exist_ok=True)
textos = json.load(open(textos_path))
man_path = os.path.join(saida, "manifesto.json")
manifesto = json.load(open(man_path)) if os.path.exists(man_path) else {}
k = Kokoro(os.path.join(modelo, "kokoro-v1.0.onnx"), os.path.join(modelo, "voices-v1.0.bin"))
feitos = 0
for cena, d in textos.items():
    mp3 = os.path.join(saida, f"{cena}.mp3")
    if manifesto.get(cena) == d["hash"] and os.path.exists(mp3):
        continue
    amostras, sr = k.create(d["texto"], voice=VOZ, speed=VELOCIDADE, lang="pt-br")
    wav = mp3[:-4] + ".wav"
    sf.write(wav, amostras, sr)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-ac", "1", "-b:a", "48k", mp3], check=True)
    os.remove(wav)
    manifesto[cena] = d["hash"]
    feitos += 1
    print(f"{cena}: {len(amostras) / sr:.1f} s")
for cena in list(manifesto):
    if cena not in textos:
        manifesto.pop(cena)
json.dump(manifesto, open(man_path, "w"), indent=2, sort_keys=True)
print(f"{feitos} cenas gravadas.")
