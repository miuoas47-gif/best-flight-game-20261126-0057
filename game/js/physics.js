// physics.js — the seaplane's flight model.
//
// An arcade model with real trade-offs, built to be flown by feel:
// throttle sets speed, pitch sets climb or descent, and the two trade
// against each other through energy — climb too steeply and the speed
// bleeds away; dive and it builds. Below stall speed the wing quits
// and the plane sinks. Flaps lower the stall speed and add drag, so a
// flaps-down approach can be slow and gentle. Fuel burns with throttle;
// out of fuel the pilot glides, and a good flare can still save it.
// The water holds the plane until the pilot rotates (pulls the nose
// up past 4 degrees above stall speed); landing on water is safe only
// when slow and gentle.

export const SEA_Y = 0; // world y of the waterline; y grows downward, so altitude = -y
export const STALL_SPEED = 52; // knots; with flaps down the wing holds on to 42
export const FLAP_STALL_SPEED = 42;
export const MAX_SPEED = 148; // knots, level flight at full throttle
export const CRASH_VSPEED = 9.5; // ft/s of sink rate that hurts the floats on contact
export const CRASH_SINK = 26; // ft/s of sink rate that wrecks the plane outright
export const CRASH_LAND_SPEED = 95; // knots into terrain or water at a steep angle

/** A deterministic PRNG (mulberry32) so the world is the same every run. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fresh flight state for a plane sitting on the water at the home lagoon. */
export function newPlane(x) {
  return {
    x, // world x in feet (1 px = 1 ft on screen)
    y: SEA_Y, // on the water
    vx: 0, // ft/s forward
    vy: 0, // ft/s downward
    pitch: 0, // degrees, nose up positive
    throttle: 0, // 0..1
    flaps: false,
    fuel: 100, // percent
    damage: 0, // percent; 100 = wrecked
    airborne: false,
    onWater: true,
    heading: 90, // degrees; 90 = east along the island chain
    time: 0, // seconds since takeoff
  };
}

/**
 * One fixed step of the flight model. `wind` is the current gust in ft/s
 * (positive = tailwind). Returns the flight state for the HUD and an
 * event string ('stall' | 'splash' | 'crash' | null) when something
 * notable happened this step.
 */
export function stepPlane(p, input, wind, dt) {
  const knots = (v) => v * 0.592484; // ft/s -> knots
  const stallSpeed = p.flaps ? FLAP_STALL_SPEED : STALL_SPEED;

  // Throttle: Up/W raises, Down/S lowers; it spools, it does not jump.
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (input.throttleDown) p.throttle = Math.max(0, p.throttle - dt * 0.7);

  // Pitch: Left/A pulls the nose up, Right/D pushes it down.
  const pitchRate = p.airborne ? 20 : 10;
  if (input.pitchUp) p.pitch = Math.min(24, p.pitch + pitchRate * dt);
  if (input.pitchDown) p.pitch = Math.max(-16, p.pitch - pitchRate * dt);
  // Hands off the stick and the nose settles gently toward level.
  if (!input.pitchUp && !input.pitchDown) p.pitch *= Math.max(0, 1 - dt * 0.8);

  const speedKt = knots(Math.hypot(p.vx, p.vy));

  // Speed: the engine drives toward its throttle speed; climbing trades
  // speed for height, diving trades height for speed.
  const targetSpeed = p.throttle * 250; // ft/s at full throttle
  const speedRate = p.onWater ? 26 : 20;
  if (p.vx < targetSpeed) p.vx = Math.min(targetSpeed, p.vx + speedRate * dt);
  else if (p.vy >= -2) p.vx = Math.max(targetSpeed, p.vx - speedRate * 1.4 * dt); // drag, unless diving
  p.vx += wind * dt * 0.35;
  p.vx -= -p.vy * 0.1 * dt; // energy exchange: climb bleeds speed, dive builds it

  // Vertical speed: pitch commands climb or descent, but climbing needs
  // power — at idle the nose can only arrest a descent, never climb —
  // and below stall speed the wing quits and the plane sinks.
  const speedFactor = Math.min(1, Math.max(0, (speedKt - 20) / (stallSpeed - 20)));
  const maxClimb = p.throttle * 40 - 6; // ft/s the engine can sustain
  // vy is ft/s downward, so climbing is a negative target: pitch up asks
  // for -pitch*2.6, capped by the power available, and the descent by 34.
  let targetVy = -p.pitch * 2.6 * speedFactor;
  if (targetVy < 0) targetVy = Math.max(targetVy, -Math.max(0, maxClimb));
  targetVy = Math.min(targetVy, 34);
  if (p.airborne && speedKt < stallSpeed) targetVy += (stallSpeed - speedKt) * 0.9; // stalled: sinking
  if (p.airborne) p.vy += (targetVy - p.vy) * Math.min(1, dt * 2.2);

  // Clamp to sane speeds.
  const v = Math.hypot(p.vx, p.vy);
  const vmax = MAX_SPEED / 0.592484;
  if (v > vmax) {
    p.vx *= vmax / v;
    p.vy *= vmax / v;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.time += dt;

  // Fuel: full throttle burns ~0.51%/s, idle ~0.06%/s. Out of fuel = glide.
  const burn = p.throttle > 0 ? 0.06 + p.throttle * 0.45 : 0.06;
  p.fuel = Math.max(0, p.fuel - burn * dt);
  if (p.fuel <= 0 && p.throttle > 0) p.throttle = 0;

  // Water contact. sinkFts is the pre-clamp sink rate, in ft/s.
  let event = null;
  let landingSink = 0;
  if (p.y >= SEA_Y) {
    if (!p.airborne && speedKt > STALL_SPEED * 0.92 && p.pitch > 4) {
      // Rotate! The pilot pulled up at flying speed: lift off the water.
      p.airborne = true;
      p.onWater = false;
      p.vy = -p.pitch * 1.2;
    } else {
      const sinkFts = Math.max(0, p.vy);
      // A crash is a hard vertical hit or a very fast one. Touching down
      // nose-high at low speed is survivable — it just hurts the hull.
      if (p.airborne && (sinkFts > CRASH_SINK || speedKt > CRASH_LAND_SPEED)) {
        event = "crash";
        p.damage = 100;
      } else if (p.airborne && (sinkFts > CRASH_VSPEED || Math.abs(p.pitch) > 18)) {
        event = "splash"; // a hard but survivable landing
        p.damage = Math.min(100, p.damage + 14 + sinkFts);
      } else if (p.airborne) {
        event = "splash";
      }
      if (p.airborne) landingSink = sinkFts;
      p.y = SEA_Y;
      if (p.airborne) {
        p.vy = Math.min(0, p.vy * -0.12); // a little bounce off the water
      } else {
        p.vy = 0; // the water bears the plane's weight while it taxis
      }
      // Water drag: a hard stop on touchdown, a firm drag while taxiing,
      // a brake at idle throttle so the plane can stop by a dock.
      p.vx *= Math.max(0, 1 - dt * (p.airborne ? 2.2 : p.throttle < 0.2 ? 0.5 : 0.15));
      // Reverse taxi: holding throttle-down at idle backs the plane up
      // slowly, so overshooting a dock is never a dead end.
      if (input.throttleDown && p.throttle < 0.05) p.vx = Math.max(-18, p.vx - 12 * dt);
      p.airborne = false;
      p.onWater = true;
      if (Math.abs(p.vx) < 4) p.pitch = 0;
    }
  }

  // Stall warning: below stall speed while airborne the nose drops.
  if (p.airborne && speedKt < stallSpeed) event = event ?? "stall";

  // A plane that is not airborne but finds itself above the water (a
  // bounce off a hard landing) falls straight back to the water.
  if (!p.airborne && p.y < SEA_Y) {
    p.vy += 32.2 * dt;
    if (p.y + p.vy * dt >= SEA_Y) {
      p.y = SEA_Y;
      p.vy = 0;
    }
  }

  // Heading drifts with pitch: climbing turns the compass a touch north.
  p.heading = 90 - p.pitch * 0.6;
  return { event, speedKt: knots(Math.hypot(p.vx, p.vy)), altitudeFt: Math.max(0, -p.y), landingSink };
}

/** Refuel the plane while it sits on the water near a dock. Returns %/s gained. */
export function refuelRate(p, nearDock) {
  return p.onWater && nearDock ? 14 : 0;
}
