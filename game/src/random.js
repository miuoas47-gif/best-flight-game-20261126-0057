// Deterministic randomness for Skymark Ridge.
// Every number the world draws comes from a seeded generator, so a given
// seed always builds the same valley, the same rings and the same weather —
// which is what makes the screenshot modes reproducible renders of the game.

// mulberry32: small, fast, good enough for terrain and scatter.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Smooth 1D value noise: a few octaves of interpolated random control points.
// Used for ridge lines, cloud puffs and the wind field.
export function makeNoise1D(seed, spacing = 260) {
  const rand = mulberry32(seed);
  const points = [];
  const count = 48;
  for (let i = 0; i < count; i++) points.push(rand() * 2 - 1);
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x) {
    const scaled = x / spacing;
    const i = Math.floor(scaled);
    const f = scaled - i;
    const a = points[((i % count) + count) % count];
    const b = points[(((i + 1) % count) + count) % count];
    return a + (b - a) * smooth(f);
  };
}

export function octaveNoise(seed, spacing, octaves = 3) {
  const layers = [];
  for (let o = 0; o < octaves; o++) {
    layers.push({ fn: makeNoise1D(seed + o * 7919, spacing / (o + 1)), amp: 1 / (o + 1) });
  }
  const totalAmp = layers.reduce((s, l) => s + l.amp, 0);
  return function noise(x) {
    let v = 0;
    for (const l of layers) v += l.fn(x) * l.amp;
    return v / totalAmp;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}
