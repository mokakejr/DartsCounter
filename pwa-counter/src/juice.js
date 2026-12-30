// Feedback viscéral (Epic 4.4): haptique + son, no-op partout où l'API
// n'existe pas. Respecte localStorage.reduce_animations (mode performance).

export function reduced() {
  return localStorage.getItem('reduce_animations') === 'true';
}

export function vibrate(pattern) {
  if (reduced()) return;
  try { navigator.vibrate?.(pattern); } catch { /* no-op */ }
}

let audioCtx = null;

function getCtx() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

// iOS/Chrome ne laissent sonner le WebAudio qu'après un geste : on débloque
// le contexte au premier tap, pour que les sons joués plus tard par un timer
// (roulette du Mexicain) s'entendent dès la première manche.
if (typeof window !== 'undefined') {
  const unlock = () => {
    try { if (getCtx().state !== 'running') getCtx().resume(); } catch { /* no-op */ }
  };
  window.addEventListener('click', unlock, true);
  window.addEventListener('touchend', unlock, true);
}

// "Thud" d'impact sans asset binaire: burst de bruit filtré passe-bas via
// WebAudio. ponytail: remplacer par un vrai sample si le rendu déçoit.
export function thud(intensity = 1) {
  if (reduced()) return;
  try {
    const ctx = getCtx();
    const dur = 0.09;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180 + 120 * intensity;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.5 * intensity, 0.8);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  } catch { /* no-op */ }
}

// « Plopp » aigu et court — l'impact d'une emote des gradins (Epic 12.2).
export function plop() {
  if (reduced()) return;
  try {
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
  } catch { /* no-op */ }
}

// Note de marimba — un cran de la roulette du Mexicain. `step` monte et
// descend une gamme pentatonique : la roulette joue une petite mélodie.
const MARIMBA = [440, 495, 554.4, 659.3, 740, 880, 990, 1108.7];
export function marimba(step) {
  if (reduced()) return;
  try {
    const ctx = getCtx();
    const period = 2 * (MARIMBA.length - 1);
    const k = step % period;
    const freq = MARIMBA[k < MARIMBA.length ? k : period - k];
    const now = ctx.currentTime;
    // Fondamentale + partiel aigu très bref (le « toc » de la mailloche).
    for (const [mult, vol, dur] of [[1, 0.12, 0.2], [4, 0.04, 0.05]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq * mult;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    }
  } catch { /* no-op */ }
}

// Échantillons joués via WebAudio (et non <audio>) : iOS refuse un
// Audio().play() lancé par un timer, hors d'un geste.
const samples = new Map();
export function loadSample(url) {
  if (!samples.has(url)) {
    samples.set(url, fetch(url)
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then(buf => getCtx().decodeAudioData(buf))
      .catch(() => { samples.delete(url); return null; }));
  }
  return samples.get(url);
}

export async function playSample(url) {
  if (reduced()) return;
  const buffer = await loadSample(url);
  if (!buffer) return;
  try {
    const src = getCtx().createBufferSource();
    src.buffer = buffer;
    src.connect(getCtx().destination);
    src.start();
  } catch { /* no-op */ }
}

// Screen-shake: pose une classe 150ms sur <html>, le CSS fait le reste.
export function shake() {
  if (reduced()) return;
  const el = document.documentElement;
  el.classList.remove('juice-shake');
  void el.offsetWidth; // reflow pour relancer l'animation
  el.classList.add('juice-shake');
  setTimeout(() => el.classList.remove('juice-shake'), 180);
}

// Le combo "gros coup" (triple, bull) — Epic 4.4.
export function bigHit() {
  vibrate(20);
  shake();
  thud(1.4);
}

export function smallHit() {
  vibrate(8);
  thud(0.6);
}
