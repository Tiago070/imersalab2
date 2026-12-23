/**
 * Som ambiente das cenas.
 *
 * Cada cena pode ter `ambientSound: { src, volume, recordedOnSite }` no tour.json.
 * - `src` com endereço de arquivo (mp3, ogg, m4a): toca a gravação em laço.
 * - `src` "sintetico:<paisagem>": o próprio navegador gera o som com a Web Audio API,
 *   sem baixar nada. Serve de som ilustrativo até existir gravação feita no local.
 *
 * Paisagens sintéticas: alto, mata, riacho, abelhas, campo, patio, interior, laboratorio, computadores.
 * O som começa desligado (o visitante liga no botão "Som" ou na tecla S) e baixa sozinho
 * enquanto a voz da audiodescrição fala.
 */

import { speech } from "./senses.js";

// ganho: acerto de volume para as paisagens soarem com intensidade parecida (medido em RMS).
export const PAISAGENS = {
  alto: { ganho: 1.4, vento: 1, rajadas: 0.8, passaros: 0.12 },
  mata: { ganho: 6.5, vento: 0.25, rajadas: 0.3, passaros: 1, insetos: 0.5 },
  riacho: {
    ganho: 2.5,
    vento: 0.2,
    rajadas: 0.2,
    passaros: 0.8,
    agua: 1,
    insetos: 0.3,
  },
  abelhas: { ganho: 4.5, vento: 0.3, rajadas: 0.3, passaros: 0.45, abelhas: 1 },
  campo: { ganho: 4, vento: 0.55, rajadas: 0.5, passaros: 0.5, insetos: 0.6 },
  patio: { ganho: 5, vento: 0.35, rajadas: 0.35, passaros: 0.6 },
  interior: { ganho: 2.5, sala: 0.8, ar: 0.5, musica: "calma" },
  laboratorio: { ganho: 2.4, sala: 0.7, ar: 0.6, zumbido: 0.5, musica: "ciencia" },
  computadores: { ganho: 2.8, sala: 0.6, ar: 0.4, ventoinhas: 0.7, musica: "tecnologia" },
  quadra: { ganho: 3, sala: 0.6, apito: 1, bola: 1, ritmo: 112 },
  academia: { ganho: 3, sala: 0.6, metal: 1, ritmo: 124 },
  esporte: { ganho: 3.2, vento: 0.5, rajadas: 0.5, passaros: 0.4, apito: 0.7 },
  refeitorio: { ganho: 3.5, sala: 0.8, ar: 0.4, louca: 1 },
};

export const NOMES_PAISAGENS = {
  alto: "vento no alto",
  mata: "mata com pássaros e insetos",
  riacho: "mata com água corrente",
  abelhas: "abelhas e pássaros",
  campo: "campo aberto",
  patio: "área externa do campus",
  interior: "ambiente interno com fundo musical suave",
  laboratorio: "laboratório com equipamentos e fundo musical",
  computadores: "sala de computadores com fundo musical",
  quadra: "quadra com apito, bola e ritmo",
  academia: "academia com pesos e ritmo",
  esporte: "campo com apito ao longe",
  refeitorio: "refeitório com pratos e talheres",
};

/** Lê `sintetico:mata` e devolve "mata"; para arquivos devolve null. */
export function paisagemDe(src) {
  const m = /^sintetico:([a-z-]+)$/.exec(src ?? "");
  return m && PAISAGENS[m[1]] ? m[1] : null;
}

const PREF = "imersalab:som";
const FADE = 1.6;
const rand = (a, b) => a + Math.random() * (b - a);

let ctx;
let master;
let atual; // { gain, parar }
let ligado = false;
let pausado = false; // a pessoa saiu da página
let cena;
let ducking;

function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
  }
  return ctx;
}

// ---------- ruídos de base (gerados uma vez e reaproveitados)
const buffers = {};
function ruido(tipo) {
  if (buffers[tipo]) return buffers[tipo];
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0,
      last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (tipo === "branco") d[i] = w;
      else if (tipo === "rosa") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Emenda suave do laço para não estalar.
    const f = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < f; i++) {
      const k = i / f;
      d[len - f + i] = d[len - f + i] * (1 - k) + d[i] * k;
    }
  }
  return (buffers[tipo] = buf);
}

function fonteRuido(tipo) {
  const s = ctx.createBufferSource();
  s.buffer = ruido(tipo);
  s.loop = true;
  s.start(0, rand(0, 3.5));
  return s;
}

function filtro(type, frequency, Q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = Q;
  return f;
}

function ganho(v) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

function painel(p) {
  if (!ctx.createStereoPanner) return ganho(1);
  const s = ctx.createStereoPanner();
  s.pan.value = p;
  return s;
}

/** Monta uma paisagem ligada a `saida`. Devolve a função que para tudo. */
function montar(nivel, saida) {
  const fontes = [];
  const timers = [];
  let vivo = true;
  const repetir = (fn, min, max) => {
    const tick = () => {
      if (!vivo) return;
      fn();
      timers.push(setTimeout(tick, rand(min, max) * 1000));
    };
    timers.push(setTimeout(tick, rand(0, max) * 500));
  };

  // Vento: ruído marrom filtrado, com rajadas lentas e aleatórias, um canal de cada lado.
  if (nivel.vento) {
    for (const lado of [-0.6, 0.6]) {
      const src = fonteRuido("marrom");
      const lp = filtro("lowpass", 500);
      const g = ganho(0.12 * nivel.vento);
      src.connect(lp).connect(g).connect(painel(lado)).connect(saida);
      fontes.push(src);
      repetir(
        () => {
          const t = ctx.currentTime;
          const r = Math.random() * (nivel.rajadas ?? 0.4);
          g.gain.setTargetAtTime(
            0.12 * nivel.vento * (0.45 + r * 1.4),
            t,
            rand(0.8, 2),
          );
          lp.frequency.setTargetAtTime(280 + r * 900, t, rand(0.8, 2));
        },
        2,
        5,
      );
    }
  }

  // Pássaros: frases curtas de assobios, piados e trinados em posições diferentes.
  if (nivel.passaros) {
    const nota = (t, f0, f1, dur, vol, pan) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(painel(pan)).connect(saida);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    const especies = [
      // assobio que sobe e desce
      (t, pan, v) => {
        const b = rand(2200, 3200);
        nota(t, b, b * 1.35, 0.18, v, pan);
        nota(t + 0.22, b * 1.35, b * 0.9, 0.28, v, pan);
      },
      // piados curtos repetidos
      (t, pan, v) => {
        const b = rand(3800, 5200);
        const n = Math.floor(rand(2, 6));
        for (let i = 0; i < n; i++)
          nota(t + i * rand(0.12, 0.2), b, b * 0.85, 0.06, v * 0.8, pan);
      },
      // trinado rápido
      (t, pan, v) => {
        const b = rand(3000, 4200);
        for (let i = 0; i < 10; i++)
          nota(t + i * 0.045, b, b * 1.12, 0.035, v * 0.6, pan);
      },
      // três notas que descem (tipo chamado ao longe)
      (t, pan, v) => {
        const b = rand(1700, 2400);
        nota(t, b * 1.2, b * 1.25, 0.16, v, pan);
        nota(t + 0.25, b, b * 1.05, 0.16, v, pan);
        nota(t + 0.5, b * 0.85, b * 0.8, 0.3, v, pan);
      },
    ];
    repetir(
      () => {
        const especie = especies[Math.floor(Math.random() * especies.length)];
        const longe = Math.random();
        especie(
          ctx.currentTime + 0.05,
          rand(-0.9, 0.9),
          0.05 * nivel.passaros * (0.3 + 0.7 * longe),
        );
      },
      0.9 / nivel.passaros,
      4.5 / nivel.passaros,
    );
  }

  // Insetos (cigarras e grilos): ruído agudo pulsando rápido, que cresce e some devagar.
  if (nivel.insetos) {
    const src = fonteRuido("branco");
    const bp = filtro("bandpass", rand(4800, 6200), 9);
    const am = ganho(0.5);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rand(28, 45);
    const lfoG = ganho(0.5);
    lfo.connect(lfoG).connect(am.gain);
    lfo.start();
    const g = ganho(0);
    src
      .connect(bp)
      .connect(am)
      .connect(g)
      .connect(painel(rand(-0.5, 0.5)))
      .connect(saida);
    fontes.push(src, lfo);
    repetir(
      () =>
        g.gain.setTargetAtTime(
          Math.random() < 0.35 ? 0 : 0.09 * nivel.insetos * rand(0.4, 1),
          ctx.currentTime,
          rand(1.5, 4),
        ),
      5,
      12,
    );
  }

  // Água corrente: chiado médio constante e pequenas bolhas que sobem de tom.
  if (nivel.agua) {
    const src = fonteRuido("rosa");
    const bp = filtro("bandpass", 1100, 0.6);
    src
      .connect(bp)
      .connect(ganho(0.25 * nivel.agua))
      .connect(saida);
    const src2 = fonteRuido("branco");
    src2
      .connect(filtro("highpass", 2600))
      .connect(ganho(0.015 * nivel.agua))
      .connect(saida);
    fontes.push(src, src2);
    const bolha = () => {
      if (!vivo) return;
      const t = ctx.currentTime + 0.02;
      const o = ctx.createOscillator();
      const f = rand(380, 1100);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * rand(1.5, 2.4), t + 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.02 * nivel.agua, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g)
        .connect(painel(rand(-0.7, 0.7)))
        .connect(saida);
      o.start(t);
      o.stop(t + 0.07);
      timers.push(setTimeout(bolha, rand(15, 90)));
    };
    bolha();
  }

  // Abelhas: zumbidos graves com vibrato, que se aproximam e se afastam.
  if (nivel.abelhas) {
    const lp = filtro("lowpass", 1400, 0.9);
    lp.connect(saida);
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = rand(185, 255);
      const vib = ctx.createOscillator();
      vib.frequency.value = rand(4, 9);
      const vibG = ganho(rand(3, 9));
      vib.connect(vibG).connect(o.frequency);
      const g = ganho(0);
      const pan = painel(rand(-0.8, 0.8));
      o.connect(g).connect(pan).connect(lp);
      o.start();
      vib.start();
      fontes.push(o, vib);
      repetir(
        () => {
          const t = ctx.currentTime;
          g.gain.setTargetAtTime(
            Math.random() < 0.3 ? 0 : 0.012 * nivel.abelhas * rand(0.3, 1),
            t,
            rand(0.4, 1.5),
          );
          if (pan.pan)
            pan.pan.setTargetAtTime(rand(-0.9, 0.9), t, rand(0.5, 2));
        },
        1,
        3.5,
      );
    }
  }

  // Ambiente interno: "ar" da sala (ruído grave quase inaudível).
  if (nivel.sala) {
    const src = fonteRuido("marrom");
    src
      .connect(filtro("lowpass", 220))
      .connect(ganho(0.08 * nivel.sala))
      .connect(saida);
    fontes.push(src);
  }
  // Ar-condicionado: chiado suave e constante.
  if (nivel.ar) {
    const src = fonteRuido("rosa");
    src
      .connect(filtro("lowpass", 900))
      .connect(filtro("highpass", 140))
      .connect(ganho(0.05 * nivel.ar))
      .connect(saida);
    fontes.push(src);
  }
  // Zumbido elétrico de geladeiras e equipamentos (rede de 60 Hz).
  if (nivel.zumbido) {
    for (const [f, v] of [
      [120, 0.012],
      [240, 0.005],
    ]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(ganho(v * nivel.zumbido)).connect(saida);
      o.start();
      fontes.push(o);
    }
  }
  // Ventoinhas dos computadores: ruído médio com leve tom de motor.
  if (nivel.ventoinhas) {
    const src = fonteRuido("rosa");
    src
      .connect(filtro("bandpass", 380, 1.2))
      .connect(ganho(0.12 * nivel.ventoinhas))
      .connect(saida);
    const o = ctx.createOscillator();
    o.frequency.value = rand(95, 110);
    o.connect(ganho(0.006 * nivel.ventoinhas)).connect(saida);
    o.start();
    fontes.push(src, o);
  }


  // ---------- fundo musical (ambientes internos): acordes lentos e notas soltas, bem baixos
  if (nivel.musica) {
    const estilos = {
      // graus em semitons a partir da tônica; notas soltas na escala pentatônica
      calma: { raiz: 220, acordes: [[0, 4, 7, 14], [-3, 0, 4, 11], [-7, -3, 0, 9], [-5, -1, 2, 9]], escala: [0, 2, 4, 7, 9, 12, 14, 16], dur: 8, notas: [2.5, 6], timbre: "sine" },
      ciencia: { raiz: 196, acordes: [[0, 7, 14, 16], [-2, 5, 12, 14], [-4, 3, 10, 15], [-5, 2, 9, 14]], escala: [0, 2, 7, 9, 12, 14, 19, 21], dur: 9, notas: [1.8, 4.5], timbre: "sine" },
      tecnologia: { raiz: 220, acordes: [[-12, 0, 3, 7, 10], [-16, -4, 0, 3, 7], [-21, -9, -5, 0, 3], [-17, -5, -2, 2, 5]], escala: [0, 3, 5, 7, 10, 12, 15], dur: 6, notas: [0.5, 0.5], timbre: "triangle", arpejo: true },
    };
    const e = estilos[nivel.musica] ?? estilos.calma;
    const hz = (st) => e.raiz * 2 ** (st / 12);
    const bus = ganho(0.5);
    const lp = filtro("lowpass", 1600, 0.5);
    // eco curto para dar sensação de espaço
    const eco = ctx.createDelay(1);
    eco.delayTime.value = 0.37;
    const fb = ganho(0.32);
    const ecoLp = filtro("lowpass", 2200);
    bus.connect(lp).connect(saida);
    lp.connect(eco).connect(ecoLp).connect(fb).connect(eco);
    ecoLp.connect(ganho(0.5)).connect(saida);
    let passo = 0;
    const acorde = () => {
      const t = ctx.currentTime + 0.05;
      const notas = e.acordes[passo++ % e.acordes.length];
      for (const st of notas) {
        for (const det of [-4, 4]) {
          const o = ctx.createOscillator();
          o.type = "triangle";
          o.frequency.value = hz(st);
          o.detune.value = det;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.012, t + e.dur * 0.35);
          g.gain.linearRampToValueAtTime(0.0001, t + e.dur * 1.25);
          o.connect(g).connect(bus);
          o.start(t);
          o.stop(t + e.dur * 1.3);
        }
      }
    };
    const sino = (t, st, vol) => {
      for (const [mult, v, dec] of [[1, 1, 2.2], [2, 0.35, 1.2], [3.01, 0.12, 0.6]]) {
        const o = ctx.createOscillator();
        o.type = e.timbre;
        o.frequency.value = hz(st + 12) * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(painel(rand(-0.5, 0.5))).connect(bus);
        o.start(t);
        o.stop(t + dec + 0.05);
      }
    };
    acorde();
    const iAcorde = setInterval(() => vivo && acorde(), e.dur * 1000);
    timers.push(iAcorde);
    if (e.arpejo) {
      // arpejo suave em colcheias, seguindo o acorde da vez
      let k = 0;
      const iArp = setInterval(() => {
        if (!vivo) return;
        const notas = e.acordes[(passo - 1 + e.acordes.length) % e.acordes.length];
        const st = notas[k++ % notas.length] + (k % 8 < 4 ? 12 : 0);
        sino(ctx.currentTime + 0.02, st, 0.014);
      }, 60000 / 92 / 2);
      timers.push(iArp);
    } else {
      repetir(() => {
        const st = e.escala[Math.floor(Math.random() * e.escala.length)];
        sino(ctx.currentTime + 0.05, st, 0.02);
        if (Math.random() < 0.4) sino(ctx.currentTime + 0.4, e.escala[Math.floor(Math.random() * e.escala.length)], 0.014);
      }, e.notas[0], e.notas[1]);
    }
  }

  // ---------- ritmo (lugares de esporte): bumbo, chimbal e palma bem leves
  if (nivel.ritmo) {
    const beat = 60 / nivel.ritmo;
    const bus = ganho(0.6);
    bus.connect(saida);
    const bumbo = (t) => {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + 0.3);
    };
    const chiado = (t, dur, vol, freq) => {
      const s = ctx.createBufferSource();
      s.buffer = ruido("branco");
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(filtro("highpass", freq)).connect(g).connect(bus);
      s.start(t, rand(0, 3));
      s.stop(t + dur + 0.02);
    };
    let n = 0;
    let prox = ctx.currentTime + 0.1;
    const agenda = () => {
      if (!vivo) return;
      while (prox < ctx.currentTime + 0.3) {
        const pos = n % 8; // colcheias
        if (pos === 0 || pos === 3 || pos === 4) bumbo(prox);
        if (pos % 2 === 1) chiado(prox, 0.05, 0.02, 7000);
        if (pos === 2 || pos === 6) chiado(prox, 0.12, 0.035, 1500);
        prox += beat / 2;
        n++;
      }
    };
    timers.push(setInterval(agenda, 100));
  }

  // ---------- apito: dois toques curtos com o trinado da bolinha
  if (nivel.apito) {
    const apito = (t, dur) => {
      const o = ctx.createOscillator();
      o.frequency.value = rand(2600, 3100);
      const trem = ctx.createOscillator();
      trem.frequency.value = rand(28, 40);
      const tremG = ganho(180);
      trem.connect(tremG).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03 * nivel.apito, t + 0.02);
      g.gain.setValueAtTime(0.03 * nivel.apito, t + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(painel(rand(-0.6, 0.6))).connect(saida);
      o.start(t);
      trem.start(t);
      o.stop(t + dur + 0.02);
      trem.stop(t + dur + 0.02);
    };
    repetir(() => {
      const t = ctx.currentTime + 0.05;
      if (Math.random() < 0.5) {
        apito(t, 0.18);
        apito(t + 0.3, 0.55);
      } else apito(t, rand(0.3, 0.7));
    }, 7, 16);
  }

  // ---------- bola quicando e tênis rangendo na quadra
  if (nivel.bola) {
    const quique = (t, vol, pan) => {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(rand(150, 190), t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(painel(pan)).connect(saida);
      o.start(t);
      o.stop(t + 0.15);
    };
    const rangido = (t, pan) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      const f = rand(1400, 2200);
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * rand(1.1, 1.3), t + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.006, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(filtro("bandpass", f * 1.2, 3)).connect(g).connect(painel(pan)).connect(saida);
      o.start(t);
      o.stop(t + 0.1);
    };
    repetir(() => {
      const t = ctx.currentTime + 0.05;
      const pan = rand(-0.8, 0.8);
      const vezes = Math.floor(rand(3, 9));
      const intervalo = rand(0.42, 0.55);
      for (let i = 0; i < vezes; i++) quique(t + i * intervalo, 0.035 * nivel.bola * (1 - i * 0.07), pan);
      if (Math.random() < 0.6) rangido(t + vezes * intervalo + 0.1, pan);
    }, 3, 8);
  }

  // ---------- anilhas e barras de ferro batendo na academia
  if (nivel.metal) {
    const batida = (t, vol) => {
      const f0 = rand(320, 520);
      const pan = rand(-0.7, 0.7);
      for (const [mult, v, dec] of [[1, 1, 0.9], [2.76, 0.5, 0.5], [5.4, 0.3, 0.3], [8.93, 0.15, 0.2]]) {
        const o = ctx.createOscillator();
        o.frequency.value = f0 * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * v, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(painel(pan)).connect(saida);
        o.start(t);
        o.stop(t + dec + 0.02);
      }
    };
    repetir(() => {
      const t = ctx.currentTime + 0.05;
      batida(t, 0.04 * nivel.metal);
      if (Math.random() < 0.5) batida(t + rand(0.08, 0.2), 0.025 * nivel.metal);
    }, 2.5, 7);
  }

  // ---------- pratos e talheres no refeitório
  if (nivel.louca) {
    const tilintar = (t) => {
      const f0 = rand(2200, 4200);
      const pan = rand(-0.8, 0.8);
      for (const [mult, v, dec] of [[1, 1, 0.25], [1.51, 0.6, 0.18], [2.33, 0.35, 0.12]]) {
        const o = ctx.createOscillator();
        o.frequency.value = f0 * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.012 * nivel.louca * v, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(painel(pan)).connect(saida);
        o.start(t);
        o.stop(t + dec + 0.02);
      }
    };
    repetir(() => {
      const t = ctx.currentTime + 0.05;
      const n = Math.floor(rand(1, 4));
      for (let i = 0; i < n; i++) tilintar(t + i * rand(0.06, 0.2));
    }, 0.4, 2.2);
  }

  return () => {
    vivo = false;
    timers.forEach(clearTimeout);
    for (const f of fontes) {
      try {
        f.stop();
      } catch {}
    }
  };
}

/** Gravação real em laço (precisa de CORS liberado no servidor do arquivo). */
function montarArquivo(url, saida) {
  const el = new Audio();
  el.crossOrigin = "anonymous";
  el.loop = true;
  el.src = url;
  ctx.createMediaElementSource(el).connect(saida);
  el.play().catch(() => {});
  return () => {
    el.pause();
    el.removeAttribute("src");
    el.load();
  };
}

function trocar(scene) {
  const som = scene?.ambientSound;
  const anterior = atual;
  atual = null;
  if (anterior) {
    const t = ctx.currentTime;
    anterior.gain.gain.cancelScheduledValues(t);
    anterior.gain.gain.setValueAtTime(anterior.gain.gain.value, t);
    anterior.gain.gain.linearRampToValueAtTime(0, t + FADE);
    setTimeout(anterior.parar, FADE * 1000 + 100);
  }
  if (!ligado || pausado || !som?.src) return;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(master);
  const p = paisagemDe(som.src);
  const parar = p ? montar(PAISAGENS[p], g) : montarArquivo(som.src, g);
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(
    (som.volume ?? 0.6) * (p ? PAISAGENS[p].ganho : 1),
    t + FADE,
  );
  atual = { gain: g, parar };
}

/** Baixa o som enquanto o aparelho fala (audiodescrição, anúncios). */
function vigiarVoz() {
  clearInterval(ducking);
  if (!ligado) return;
  let falando = false;
  ducking = setInterval(() => {
    const agora = speech.speaking;
    if (agora === falando) return;
    falando = agora;
    master.gain.setTargetAtTime(agora ? 0.22 : 1, ctx.currentTime, 0.25);
  }, 250);
}

export const ambiente = {
  get disponivel() {
    return (
      typeof window !== "undefined" &&
      Boolean(window.AudioContext || window.webkitAudioContext)
    );
  },
  get ligado() {
    return ligado;
  },
  /** Preferência salva no navegador (o som só toca depois de um toque ou tecla do visitante). */
  get preferido() {
    try {
      return localStorage.getItem(PREF) === "1";
    } catch {
      return false;
    }
  },
  /** Informações para a interface: se a cena tem som e se ele é ilustrativo. */
  info(scene) {
    const som = scene?.ambientSound;
    if (!som?.src) return null;
    const p = paisagemDe(som.src);
    return {
      ilustrativo: !som.recordedOnSite,
      nome: p ? NOMES_PAISAGENS[p] : "gravação do local",
    };
  },
  /** `lembrar: false` = só ouvir agora (editor), sem mudar a preferência do visitante. */
  async ligar(on, { lembrar = true } = {}) {
    ligado = on;
    if (lembrar) {
      try {
        localStorage.setItem(PREF, on ? "1" : "0");
      } catch {}
    }
    if (!this.disponivel) return;
    audio();
    if (on && ctx.state !== "running") await ctx.resume().catch(() => {});
    trocar(on ? cena : null);
    vigiarVoz();
  },
  /** Silencia quando a pessoa sai da página e volta a tocar quando ela retorna, sem mexer na escolha dela. */
  pausar(on) {
    pausado = on;
    if (!ligado || !ctx) return;
    if (on) {
      // Para de vez em vez de só suspender: os sons agendados se acumulariam e tocariam juntos na volta.
      atual?.parar();
      atual = null;
      ctx.suspend();
    } else {
      ctx.resume().catch(() => {});
      trocar(cena);
    }
  },
  mudarCena(scene) {
    cena = scene;
    if (ligado && ctx) trocar(scene);
  },
};
