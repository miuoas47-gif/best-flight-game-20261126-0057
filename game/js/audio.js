// audio.js — every sound is synthesized with WebAudio; the game ships
// no audio files at all. All calls are safe before any user gesture
// (the context is created lazily and every method guards its absence).

let ctx = null;
let engineOsc = null;
let engineGain = null;
let windSrc = null;
let windGain = null;
let muted = false;

/** Create the audio graph on the first user gesture. Safe to call anytime. */
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 62;
    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.value = 93;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filt);
    osc2.connect(filt);
    filt.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    osc2.start();
    // Wind: looped noise through a band-pass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilt = ctx.createBiquadFilter();
    windFilt.type = "bandpass";
    windFilt.frequency.value = 700;
    windFilt.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilt);
    windFilt.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();
  } catch {
    ctx = null;
  }
}

/** Continuous engine + wind levels, called every frame from the game loop. */
export function setFlightAudio(throttle, speedKt, airborne, onWater) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const rpm = 58 + throttle * 96 + speedKt * 0.12;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
  const target = airborne ? 0.045 + throttle * 0.075 : onWater ? 0.03 + throttle * 0.05 : 0.012;
  engineGain.gain.setTargetAtTime(target, t, 0.12);
  windGain.gain.setTargetAtTime(Math.min(0.09, speedKt * 0.00045), t, 0.2);
}

function blip(freq, dur, type, vol, when = 0) {
  if (!ctx || muted) return;
  try {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch {
    /* audio is decoration; never break the game */
  }
}

/** A bright two-note chime when the plane threads a ring. */
export function ringChime() {
  blip(880, 0.22, "sine", 0.16);
  blip(1318, 0.34, "sine", 0.14, 0.09);
}

/** A soft thud-splash for a water landing. */
export function splashSound(hard) {
  if (!ctx || muted) return;
  try {
    const t = ctx.currentTime;
    const len = ctx.sampleRate * (hard ? 0.5 : 0.3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = hard ? 900 : 500;
    const g = ctx.createGain();
    g.gain.value = hard ? 0.4 : 0.22;
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t);
  } catch {
    /* ignore */
  }
}

/** A short rising arpeggio for a delivery or mission complete. */
export function successJingle() {
  [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.3, "triangle", 0.15, i * 0.11));
}

/** A low warning buzz for stall or damage. */
export function warningBuzz() {
  blip(160, 0.4, "square", 0.08);
  blip(140, 0.4, "square", 0.08, 0.18);
}

export function toggleMute() {
  muted = !muted;
  if (ctx && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  if (ctx && windGain) windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  return muted;
}

export function isMuted() {
  return muted;
}
