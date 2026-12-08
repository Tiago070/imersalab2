/**
 * Canais não visuais do player: voz (audiodescrição), som espacial ("sonar") e vibração.
 * Ideias trazidas do projeto Ecos da Terra (Núcleo404): voz com fallback, vibração em níveis.
 */

// ---------- Voz ----------
// Sem custo: usa as vozes do próprio sistema (Web Speech API), escolhendo as neurais quando existem.
// Melhores vozes gratuitas em pt-BR, por ordem: Microsoft Francisca/Thalita/Antonio "Online (Natural)"
// no Edge, "Google português do Brasil" no Chrome e Luciana/Felipe "Premium" ou "Aprimorada" no iPhone e Mac.
// Quando a cena tiver áudio gravado (audioDescription.audio, por exemplo gerado no ElevenLabs),
// o player toca o arquivo no lugar da voz sintética.
const PREFS_KEY = 'imersalab:voz';
let prefs = { voice: '', rate: 1 };
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
} catch {}

/** Nota de qualidade de uma voz em pt: neurais primeiro, vozes antigas do Windows e eSpeak por último. */
export function voiceScore(v) {
  const n = v.name ?? '';
  let s = 0;
  if (/natural|neural|online/i.test(n)) s += 8;
  if (/premium|enhanced|aprimorad/i.test(n)) s += 6;
  if (/google/i.test(n)) s += 5;
  if (/francisca|thalita|antonio|luciana|felipe|fernanda/i.test(n)) s += 2;
  if (/espeak|desktop|maria|daniel/i.test(n) && !/natural|online/i.test(n)) s -= 4;
  if (v.lang?.replace('_', '-') === 'pt-BR') s += 3;
  else if (/^pt-PT/i.test(v.lang ?? '')) s -= 2;
  if (v.localService === false) s += 1;
  return s;
}

let voice;
let voiceList = [];
function pickVoice() {
  voiceList = speechSynthesis
    .getVoices()
    .filter((v) => v.lang?.toLowerCase().startsWith('pt'))
    .sort((a, b) => voiceScore(b) - voiceScore(a));
  voice = voiceList.find((v) => v.name === prefs.voice) ?? voiceList[0];
  listeners.forEach((fn) => fn());
}
const listeners = new Set();
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

/** Ajusta o texto para a leitura em voz alta (unidades, siglas com pronúncia conhecida, abreviações). */
export function forSpeech(text) {
  return String(text)
    .replace(/(\d)\.(\d{3})\b/g, '$1$2') // 1.300 vira 1300 (o ponto quebraria a frase)
    .replace(/(\d),(\d)/g, '$1 vírgula $2')
    .replace(/\bm²/g, ' metros quadrados')
    .replace(/(\d)\s?km\b/g, '$1 quilômetros')
    .replace(/(\d)\s?m\b/g, '$1 metros')
    .replace(/(\d)\s?ha\b/g, '$1 hectares')
    .replace(/\bLab\.\s?(\d)/g, 'Laboratório $1')
    .replace(/\bGO-(\d+)/g, 'GO $1')
    .replace(/\bKm\b/g, 'quilômetro')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Divide em frases curtas: pausas mais naturais e evita o corte de falas longas no Chrome (cerca de 15 s). */
export function splitSentences(text) {
  const parts = forSpeech(text).match(/[^.!?;:]+[.!?;:]*/g) ?? [];
  const out = [];
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) {
    if (p.length <= 220) {
      out.push(p);
      continue;
    }
    // Frase muito longa: quebra nas vírgulas.
    let buf = '';
    for (const c of p.split(/(?<=,)\s+/)) {
      if (buf && (buf + ' ' + c).length > 220) {
        out.push(buf);
        buf = c;
      } else buf = buf ? `${buf} ${c}` : c;
    }
    if (buf) out.push(buf);
  }
  return out;
}

let token = 0;
let player;

export const speech = {
  get available() {
    return 'speechSynthesis' in window;
  },
  /** Vozes em português disponíveis neste aparelho, da melhor para a pior. */
  get voices() {
    return voiceList;
  },
  get voice() {
    return voice;
  },
  get rate() {
    return prefs.rate;
  },
  /** Muda a cada fala nova ou interrupção; serve para saber se uma sequência foi cortada. */
  get generation() {
    return token;
  },
  onVoicesChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  setVoice(name) {
    prefs.voice = name;
    voice = voiceList.find((v) => v.name === name) ?? voiceList[0];
    save();
  },
  setRate(rate) {
    prefs.rate = Math.min(1.5, Math.max(0.7, Number(rate) || 1));
    save();
  },
  say(text, { interrupt = true } = {}) {
    if (!this.available || !text) return Promise.resolve();
    if (interrupt) this.stop();
    const my = token;
    const sentences = splitSentences(text);
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (my !== token || i >= sentences.length) return resolve();
        const u = new SpeechSynthesisUtterance(sentences[i++]);
        u.lang = voice?.lang ?? 'pt-BR';
        if (voice) u.voice = voice;
        // Vozes neurais já soam naturais em 1; as antigas ficam menos robóticas um pouco mais lentas.
        u.rate = prefs.rate * (voiceScore(voice ?? {}) >= 8 ? 1 : 0.95);
        u.pitch = 1;
        u.onend = next;
        u.onerror = next;
        // Chrome às vezes começa uma fala que já foi cancelada: corta na hora.
        u.onstart = () => my !== token && speechSynthesis.cancel();
        speechSynthesis.speak(u);
      };
      next();
    });
  },
  /** Toca uma gravação (por exemplo, audiodescrição gravada ou gerada no ElevenLabs). Se falhar, usa a voz sintética. */
  /** Voz sintética ou gravação tocando agora (o som ambiente baixa enquanto isso). */
  get speaking() {
    return Boolean(player && !player.paused) || (this.available && speechSynthesis.speaking);
  },
  play(url, fallbackText) {
    this.stop();
    const my = token;
    return new Promise((resolve) => {
      player = new Audio(url);
      player.playbackRate = prefs.rate;
      const fallback = () => {
        if (my !== token) return resolve();
        this.say(fallbackText, { interrupt: false }).then(resolve);
      };
      const el = player;
      player.onended = () => resolve();
      player.onerror = fallback;
      player.play().catch((err) => {
        if (err?.name !== 'NotAllowedError') return fallback();
        // O navegador só deixa tocar depois de um toque ou tecla: espera por isso
        // em vez de cair na voz sintética.
        const retry = () => {
          removeEventListener('pointerdown', retry, true);
          removeEventListener('keydown', retry, true);
          if (my === token && el === player) el.play().catch(fallback);
        };
        addEventListener('pointerdown', retry, true);
        addEventListener('keydown', retry, true);
      });
    });
  },
  stop() {
    token += 1;
    if (player) {
      player.pause();
      player = null;
    }
    if (this.available) speechSynthesis.cancel();
  },
};

function save() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

// ---------- Som espacial ----------
let ctx;
function audio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/**
 * Toca um bipe vindo da direção do ponto.
 * relYaw: ângulo do ponto em relação ao olhar (graus, -180..180, positivo = direita).
 * pitch: altura do ponto (graus). Pontos atrás soam mais graves e abafados.
 */
export function sonar(relYaw, pitch = 0) {
  try {
    const ac = audio();
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const filter = ac.createBiquadFilter();
    const panner = ac.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    const rad = (relYaw * Math.PI) / 180;
    const prad = (pitch * Math.PI) / 180;
    // Ouvinte olha para -z; x positivo = direita.
    panner.positionX.value = Math.sin(rad) * Math.cos(prad);
    panner.positionY.value = Math.sin(prad);
    panner.positionZ.value = -Math.cos(rad) * Math.cos(prad);
    const behind = Math.abs(relYaw) > 90;
    osc.type = 'sine';
    osc.frequency.value = (behind ? 440 : 660) * 2 ** (pitch / 90);
    filter.type = 'lowpass';
    filter.frequency.value = behind ? 1200 : 6000;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(filter).connect(gain).connect(panner).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  } catch {
    /* sem Web Audio: segue só com voz */
  }
}

/** Som curto de confirmação ao trocar de cena. */
export function chime() {
  try {
    const ac = audio();
    const t = ac.currentTime;
    [523.25, 783.99].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.3);
      o.connect(g).connect(ac.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.32);
    });
  } catch {
    /* ignore */
  }
}

// ---------- Vibração ----------
// Níveis do Ecos da Terra (pulso, em ms). O Safari do iPhone não tem a Vibration API;
// no iOS 18+ um <input type="checkbox" switch> clicado gera o toque padrão do sistema (experimental).
const PATTERNS = {
  edge: [12, 40, 12],
  event: [60, 40, 90],
  navigation: [24, 50, 24],
  info: [34],
};
let iosSwitch;
export function haptic(kind = 'info') {
  const pattern = PATTERNS[kind] ?? [24];
  if (navigator.vibrate) {
    navigator.vibrate(pattern);
    return;
  }
  if (/iP(hone|ad|od)/.test(navigator.userAgent)) {
    if (!iosSwitch) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-9999px;opacity:0;pointer-events:none';
      iosSwitch = document.createElement('input');
      iosSwitch.type = 'checkbox';
      iosSwitch.setAttribute('switch', '');
      iosSwitch.tabIndex = -1;
      label.append(iosSwitch);
      document.body.append(label);
    }
    iosSwitch.click();
  }
}
