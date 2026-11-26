// Skymark Ridge — Alpine Courier: shared tuning, palette and mission data.
// A side-view bush-plane flight game over a seeded alpine valley. Everything
// here is original art, names and numbers for this game alone.

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  skyTop: '#1d4e89',
  skyMid: '#5f9fd0',
  skyLow: '#cfe8f5',
  sunCore: '#fff3c4',
  sunGlow: '#ffd76a',
  duskTop: '#2c2a55',
  duskMid: '#c96f4a',
  duskLow: '#f7b267',
  mountainFar: '#7d9cc4',
  mountainMid: '#5d7ea6',
  mountainNear: '#3e5c82',
  snow: '#f4f8ff',
  forest: '#1f4d33',
  forestLight: '#2e6b47',
  meadow: '#7fae5f',
  meadowDry: '#b5a05e',
  lake: '#3f7fb8',
  lakeShine: '#9fd0ea',
  rock: '#6b6f78',
  runway: '#3a3f46',
  runwayLine: '#f5f0dc',
  ring: '#ffc93c',
  ringGlow: '#ff9d00',
  planeRed: '#d8442c',
  planeCream: '#f6ead2',
  planeDark: '#2b2f36',
  hudGlass: 'rgba(8, 18, 30, 0.72)',
  hudLine: 'rgba(160, 220, 255, 0.85)',
  hudText: '#dff3ff',
  hudAmber: '#ffcf5c',
  hudGreen: '#7dffa8',
  hudRed: '#ff6b5e',
};

// Flight model tuning. Speed is in knots, altitude in feet, distances in
// metres; the world scrolls in pixels and the two scales are bridged by
// PIXELS_PER_METRE so the instruments always agree with the picture.
export const FLIGHT = {
  pixelsPerMetre: 0.55,
  gravity: 9.8,
  maxThrottle: 100,
  minFlyingSpeed: 42, // knots: below this the wing stops flying
  cruiseSpeed: 95,
  maxSpeed: 165,
  climbRateMax: 14, // m/s at full power, level
  turnRateMax: 0.55, // radians per second of pitch change
  fuelCapacity: 100, // litres
  fuelBurnPerSecond: 0.22, // at full throttle
  fuelBurnIdle: 0.05,
  damagePerHit: 34,
  windGustStrength: 6, // knots, varies with altitude
  startAltitudeFt: 320,
  startSpeedKt: 78,
};

export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'RING RUN',
    short: 'Rings',
    brief: 'Thread all 8 golden rings over the valley before your fuel runs dry. Smooth throttle wins: diving builds speed, climbing spends it.',
    rings: 8,
    fuel: 100,
    parSeconds: 150,
  },
  {
    id: 'ridge-rescue',
    name: 'RIDGE RESCUE',
    short: 'Rescue',
    brief: 'A hiker is stranded on the high pad at 2,000 ft. Land gently on the pad, pick them up, then fly on and deliver them to the Skymark East strip at the valley\'s far end.',
    rings: 3,
    fuel: 100,
    parSeconds: 240,
  },
  {
    id: 'precision-landing',
    name: 'PRECISION LANDING',
    short: 'Landing',
    brief: 'Fly the length of the valley and bring her down on the Skymark East strip inside the touchdown zone. Soft and centred scores best — a hard landing or an overshoot costs the sortie.',
    rings: 2,
    fuel: 60,
    parSeconds: 180,
  },
];

export const CONTROLS = {
  pitchUp: ['ArrowUp', 'KeyW'],
  pitchDown: ['ArrowDown', 'KeyS'],
  throttleUp: ['ArrowRight', 'KeyD'],
  throttleDown: ['ArrowLeft', 'KeyA'],
  flaps: ['KeyF'],
  brake: ['Space'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  missionCycle: ['KeyM'],
};

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

export function formatFeet(feet) {
  return `${Math.max(0, Math.round(feet)).toLocaleString('en-US')} ft`;
}

export function formatKnots(knots) {
  return `${Math.max(0, Math.round(knots))} kt`;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
