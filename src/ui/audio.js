// Musik (Higgsfield/ElevenLabs) und synthetisierte Soundeffekte (WebAudio).
import { settings } from './settings.js';

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
const tracks = {};
let current = null;
let noiseBuf = null;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus.connect(master);
  musicBus.connect(master);
  applyVolumes();
  // iOS: jede Musikspur einmal innerhalb der Berührung anstoßen, sonst bleibt sie später stumm
  for (const n of ['menu', 'shop', 'combat']) {
    const t = track(n);
    t.el.muted = true;
    t.el.play().then(() => { if (current !== n) t.el.pause(); t.el.muted = false; }).catch(() => { t.el.muted = false; });
  }
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function applyVolumes() {
  if (!ctx) return;
  sfxBus.gain.value = settings.sfx;
  musicBus.gain.value = settings.music * 0.55;
}

// ---------- Musik ----------
function track(name) {
  if (tracks[name]) return tracks[name];
  const el = new Audio(`./assets/music/${name}.mp3`);
  el.loop = true;
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  const t = { el, node: null, gain: null };
  tracks[name] = t;
  return t;
}

export function playMusic(name) {
  if (!ctx) return;
  if (current === name) return;
  const prev = current ? tracks[current] : null;
  current = name;
  const t = track(name);
  if (!t.node) {
    t.node = ctx.createMediaElementSource(t.el);
    t.gain = ctx.createGain();
    t.gain.gain.value = 0;
    t.node.connect(t.gain).connect(musicBus);
  }
  const now = ctx.currentTime;
  t.gain.gain.cancelScheduledValues(now);
  t.gain.gain.setValueAtTime(t.gain.gain.value, now);
  t.gain.gain.linearRampToValueAtTime(1, now + 1.6);
  if (name !== 'combat') t.el.currentTime = t.el.currentTime || 0;
  t.el.play().catch(() => {});
  if (prev && prev !== t) {
    prev.gain.gain.cancelScheduledValues(now);
    prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
    prev.gain.gain.linearRampToValueAtTime(0, now + 1.2);
    setTimeout(() => { if (current !== nameOf(prev)) prev.el.pause(); }, 1400);
  }
}
const nameOf = (t) => Object.keys(tracks).find((k) => tracks[k] === t);

export function stopMusic() {
  if (!ctx || !current) return;
  const t = tracks[current];
  const now = ctx.currentTime;
  t.gain.gain.linearRampToValueAtTime(0, now + 0.8);
  setTimeout(() => t.el.pause(), 900);
  current = null;
}

// ---------- Bausteine ----------
function env(g, t0, a, peak, d, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(end, t0 + a + d);
}

function osc(type, f0, f1, t0, dur, peak, dest = sfxBus, attack = 0.005) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  env(g, t0, attack, peak, dur);
  o.connect(g).connect(dest);
  o.start(t0);
  o.stop(t0 + attack + dur + 0.05);
}

function noise(t0, dur, peak, type = 'lowpass', f0 = 800, f1 = null, q = 1, attack = 0.004) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(f0, t0);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  s.connect(f).connect(g).connect(sfxBus);
  s.start(t0, Math.random() * 0.5);
  s.stop(t0 + attack + dur + 0.05);
}

const SFX = {
  tap(t) { osc('triangle', 900, 600, t, 0.05, 0.12); },
  buy(t) {
    osc('sine', 1800, null, t, 0.12, 0.18);
    osc('sine', 2400, null, t + 0.05, 0.2, 0.15);
    noise(t, 0.08, 0.12, 'highpass', 4000);
  },
  sell(t) {
    for (let i = 0; i < 4; i++) osc('sine', 1500 + i * 280, null, t + i * 0.05, 0.12, 0.12);
    noise(t, 0.2, 0.08, 'bandpass', 5000, 2500, 3);
  },
  reroll(t) {
    noise(t, 0.35, 0.22, 'bandpass', 300, 3000, 2, 0.05);
    osc('sawtooth', 120, 400, t, 0.3, 0.05);
  },
  freeze(t) {
    for (let i = 0; i < 5; i++) osc('sine', 2200 + i * 450, null, t + i * 0.04, 0.4, 0.06);
    noise(t, 0.5, 0.1, 'highpass', 6000, 9000, 1, 0.05);
  },
  upgrade(t) {
    [220, 277, 330, 440].forEach((f, i) => osc('sawtooth', f, f * 1.01, t + i * 0.07, 0.6, 0.06, sfxBus, 0.02));
    osc('sine', 880, 1760, t + 0.2, 0.6, 0.12);
    noise(t, 0.6, 0.06, 'highpass', 3000, 8000);
  },
  play(t) {
    osc('sine', 140, 60, t, 0.22, 0.35);
    noise(t, 0.18, 0.15, 'lowpass', 1200, 200);
  },
  summon(t) {
    osc('triangle', 500, 1200, t, 0.25, 0.1);
    noise(t, 0.25, 0.05, 'bandpass', 2000, 6000, 4);
  },
  buff(t) {
    osc('sine', 1200, 1800, t, 0.15, 0.08);
    osc('sine', 1600, 2400, t + 0.05, 0.15, 0.06);
  },
  attack(t) { noise(t, 0.22, 0.25, 'bandpass', 600, 2500, 1.5, 0.06); },
  hit(t) {
    osc('sine', 110, 45, t, 0.25, 0.5);
    noise(t, 0.12, 0.35, 'lowpass', 2500, 300);
    osc('square', 300, 80, t, 0.06, 0.06);
  },
  shield(t) {
    noise(t, 0.25, 0.25, 'highpass', 5000, 9000, 1);
    [2600, 3300, 4100].forEach((f, i) => osc('sine', f, null, t + i * 0.02, 0.3, 0.07));
  },
  venom(t) { noise(t, 0.4, 0.2, 'bandpass', 900, 300, 6); osc('sine', 300, 120, t, 0.3, 0.1); },
  death(t) {
    osc('sawtooth', 90, 30, t, 0.45, 0.2);
    noise(t, 0.4, 0.3, 'lowpass', 1800, 120);
  },
  shot(t) { osc('sawtooth', 1400, 200, t, 0.25, 0.08); noise(t, 0.25, 0.1, 'bandpass', 3000, 800, 2); },
  triple(t) {
    [262, 330, 392, 523, 659].forEach((f, i) => osc('sawtooth', f, null, t + i * 0.06, 1.2, 0.045, sfxBus, 0.05));
    for (let i = 0; i < 8; i++) osc('sine', 2000 + Math.random() * 2500, null, t + 0.3 + i * 0.06, 0.3, 0.04);
  },
  victory(t) {
    [196, 247, 294, 392].forEach((f) => osc('sawtooth', f, null, t, 1.4, 0.05, sfxBus, 0.04));
    [392, 494, 587, 784].forEach((f) => osc('sawtooth', f, null, t + 0.35, 1.6, 0.04, sfxBus, 0.04));
  },
  defeat(t) {
    [98, 117, 147].forEach((f) => osc('sawtooth', f, f * 0.9, t, 1.8, 0.07, sfxBus, 0.05));
    noise(t, 1.2, 0.1, 'lowpass', 400, 80);
  },
  heroHit(t) {
    osc('sine', 70, 30, t, 0.7, 0.7);
    noise(t, 0.5, 0.4, 'lowpass', 3000, 100);
  },
  error(t) { osc('square', 180, 140, t, 0.12, 0.06); },
  turn(t) {
    osc('sine', 660, null, t, 0.25, 0.1);
    osc('sine', 990, null, t + 0.12, 0.35, 0.1);
  },
};

export function sfx(name) {
  if (!ctx || !SFX[name] || settings.sfx <= 0) return;
  try {
    SFX[name](ctx.currentTime + 0.01);
  } catch {
    /* Audio ist Beiwerk */
  }
}
