/**
 * Canais não visuais do player: voz (audiodescrição), som espacial ("sonar") e vibração.
 * Ideias trazidas do projeto Ecos da Terra (Núcleo404): voz com fallback, vibração em níveis.
 */

// ---------- Voz ----------
let voice;
function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('pt'));
  const score = (v) =>
    (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.lang === 'pt-BR' ? 1 : 0);
  voices.sort((a, b) => score(b) - score(a));
  voice = voices[0];
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export const speech = {
  get available() {
    return 'speechSynthesis' in window;
  },
  say(text, { interrupt = true } = {}) {
    if (!this.available || !text) return;
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pt-BR';
    if (voice) u.voice = voice;
    u.rate = 1;
    speechSynthesis.speak(u);
  },
  stop() {
    if (this.available) speechSynthesis.cancel();
  },
};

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
