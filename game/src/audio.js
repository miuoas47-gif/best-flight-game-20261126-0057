// Sound for Skymark Ridge: everything is synthesised with WebAudio, so the
// game ships no audio files and makes no network request. Engine hum, wind
// rush, a ring chime, a landing thud and a crash crunch.

export function createAudio() {
  return {
    ctx: null,
    engine: null,
    engineGain: null,
    wind: null,
    windGain: null,
    muted: false,
    started: false,
  };
}

function ensureContext(audio) {
  if (audio.ctx) return audio.ctx;
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  audio.ctx = ctx;

  // Engine: two detuned sawtooth oscillators through a low-pass filter.
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.value = 62;
  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.value = 93;
  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(ctx.destination);
  osc1.start();
  osc2.start();
  audio.engine = [osc1, osc2];
  audio.engineGain = engineGain;
  audio.engineFilter = filter;

  // Wind: looped filtered noise.
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 700;
  windFilter.Q.value = 0.6;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(ctx.destination);
  noise.start();
  audio.windGain = windGain;
  audio.windFilter = windFilter;
  return ctx;
}

export function startAudio(audio) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  audio.started = true;
}

export function updateAudio(audio, plane) {
  if (!audio.ctx || !audio.started || audio.muted) return;
  const t = audio.ctx.currentTime;
  const throttle = plane.throttle / 100;
  audio.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.075, t, 0.1);
  audio.engine[0].frequency.setTargetAtTime(52 + throttle * 68, t, 0.1);
  audio.engine[1].frequency.setTargetAtTime(78 + throttle * 102, t, 0.1);
  audio.engineFilter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.15);
  const windLevel = Math.min(0.16, (plane.speed / 165) * 0.16);
  audio.windGain.gain.setTargetAtTime(plane.onGround ? 0.01 : windLevel, t, 0.2);
  audio.windFilter.frequency.setTargetAtTime(500 + plane.speed * 4, t, 0.2);
}

export function playTone(audio, frequency, duration, type = 'sine', volume = 0.18, when = 0) {
  const ctx = ensureContext(audio);
  if (!ctx || audio.muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export function playRingChime(audio) {
  playTone(audio, 880, 0.5, 'sine', 0.2);
  playTone(audio, 1318, 0.6, 'sine', 0.14, 0.07);
}

export function playThud(audio) {
  playTone(audio, 90, 0.35, 'triangle', 0.3);
  playTone(audio, 55, 0.5, 'sine', 0.25, 0.02);
}

export function playCrash(audio) {
  playTone(audio, 70, 0.8, 'sawtooth', 0.22);
  playTone(audio, 45, 1.0, 'square', 0.12, 0.05);
}

export function playFanfare(audio) {
  const notes = [523, 659, 784, 1046];
  notes.forEach((n, i) => playTone(audio, n, 0.45, 'triangle', 0.16, i * 0.12));
}
