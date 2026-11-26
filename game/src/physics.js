// Flight model for Skymark Ridge: throttle, lift, stall, wind and fuel.
// Speed in knots, altitude in metres, pitch in radians (positive = nose up).
// The model is deliberately readable: throttle makes speed, speed makes lift,
// pitch trades speed for altitude, and the wing quits below flying speed.

import { FLIGHT } from './config.js';
import { clamp } from './random.js';

export const KNOTS_TO_MS = 0.514444;
export const METRE_TO_FEET = 3.28084;

export function createPlane(mission) {
  return {
    x: 120, // metres along the valley
    alt: 392, // metres above sea level (just above the runway)
    speed: FLIGHT.startSpeedKt, // knots
    pitch: 0, // radians
    throttle: 62, // percent
    fuel: mission.fuel,
    fuelCapacity: mission.fuel,
    damage: 0, // percent; 100 ends the flight
    verticalSpeed: 0, // m/s, for the HUD variometer
    touchdown: null, // { speed, verticalSpeed, x } at first gentle strip contact
    heading: 90, // degrees; the valley runs east
    onGround: true,
    landed: false,
    crashed: false,
    flap: false,
    time: 0,
  };
}

export function windAt(altitude, time) {
  // Gusty valley wind that strengthens with height; deterministic in time.
  const base = 4 + 3 * Math.sin(time * 0.23) + 2 * Math.sin(time * 0.71 + 1.3);
  const heightFactor = clamp((altitude - 400) / 600, 0, 1);
  return base * (0.4 + heightFactor);
}

export function stepFlight(plane, input, world, dt, mission) {
  if (plane.crashed || plane.landed) return;
  plane.time += dt;

  // Throttle: smooth spool-up, not a teleport.
  const target = input.throttleDelta * dt * 55;
  plane.throttle = clamp(plane.throttle + target, 0, FLIGHT.maxThrottle);
  if (input.brake) plane.throttle = Math.max(0, plane.throttle - 60 * dt);

  // Pitch follows the stick with a rate that falls off at low speed.
  const authority = clamp(plane.speed / 70, 0.35, 1);
  plane.pitch = clamp(
    plane.pitch + input.pitchDelta * dt * FLIGHT.turnRateMax * authority,
    -0.5,
    0.55,
  );
  if (input.mouseSteer !== null && input.mouseSteer !== undefined) {
    const wanted = clamp(input.mouseSteer, -0.5, 0.55);
    plane.pitch += (wanted - plane.pitch) * Math.min(1, dt * 4);
  }

  // Speed: thrust minus drag, plus the dive/climb exchange. Drag grows with
  // the square of speed, so a dive at low throttle still caps out.
  const thrust = (plane.throttle / 100) * 26; // knots per second at full power
  const drag = 0.0017 * plane.speed * plane.speed + (plane.flap ? 9 : 0);
  const exchange = -Math.sin(plane.pitch) * 34; // nose down gains speed
  plane.speed = clamp(plane.speed + (thrust - drag + exchange) * dt, 0, FLIGHT.maxSpeed);

  // Lift: the wing flies only above flying speed; below it the nose drops.
  const flying = plane.speed >= FLIGHT.minFlyingSpeed;
  const liftFactor = clamp((plane.speed - 30) / 55, 0, 1.15);
  let climb = Math.sin(plane.pitch) * plane.speed * KNOTS_TO_MS * liftFactor;
  if (!flying && !plane.onGround) climb -= (FLIGHT.minFlyingSpeed - plane.speed) * 0.12;
  plane.verticalSpeed = climb;
  plane.alt += climb * dt;

  // Forward motion, slowed by headwind.
  const wind = windAt(plane.alt, plane.time);
  plane.x += Math.max(0, plane.speed * KNOTS_TO_MS - wind * 0.4) * dt;
  plane.heading = 90 + Math.sin(plane.time * 0.05) * 2 + (wind > 8 ? 2 : 0);

  // Fuel: throttle burns it, idling sips it.
  const burn = FLIGHT.fuelBurnIdle + (FLIGHT.fuelBurnPerSecond - FLIGHT.fuelBurnIdle) * (plane.throttle / 100);
  plane.fuel = Math.max(0, plane.fuel - burn * dt);

  // Ground contact: runway and pads are forgiving, rough ground is not.
  const ground = world.heightAt(plane.x);
  const clearance = plane.alt - ground;
  if (clearance <= 0) {
    plane.alt = ground;
    const hard = Math.abs(plane.verticalSpeed) > 6 || plane.speed > 120;
    const onStrip = isOnStrip(plane.x, world);
    if (onStrip && !hard && plane.speed < 105 && Math.abs(plane.pitch) < 0.22) {
      plane.onGround = true;
      // Score the touchdown itself, not the full stop that follows it.
      if (!plane.touchdown) {
        plane.touchdown = { speed: plane.speed, verticalSpeed: plane.verticalSpeed, x: plane.x };
      }
      plane.speed = Math.max(0, plane.speed - 26 * dt);
      if (plane.speed < 6) plane.landed = true;
    } else {
      plane.damage += hard ? FLIGHT.damagePerHit : 18;
      plane.speed = Math.max(0, plane.speed - 40 * dt);
      plane.onGround = true;
      if (plane.damage >= 100 || hard) plane.crashed = true;
      if (plane.speed < 6 && !plane.crashed) plane.landed = true;
    }
  } else {
    plane.onGround = false;
  }

  // Out of fuel: the engine quits and the glide begins.
  if (plane.fuel <= 0 && plane.throttle > 0) plane.throttle = 0;
  if (plane.x >= 11800) plane.landed = true; // end of the valley
}

export function isOnStrip(x, world) {
  const strips = [
    { x0: 60, x1: 620 },
    { x0: 10400, x1: 10960 },
    { x0: 5160, x1: 5440 },
  ];
  return strips.some((s) => x >= s.x0 && x <= s.x1);
}

export function stallWarning(plane) {
  return !plane.onGround && plane.speed < FLIGHT.minFlyingSpeed + 6;
}

export function planeState(plane) {
  if (plane.crashed) return 'crashed';
  if (plane.landed) return 'landed';
  if (plane.fuel <= 0) return 'gliding';
  if (plane.onGround) return 'rolling';
  return 'flying';
}

export function scoreLanding(plane, world, centreX = 340) {
  // 0..100: soft touchdown, slow speed, near the centre of the strip.
  // Scored on the touchdown itself (recorded at first strip contact).
  const td = plane.touchdown ?? plane;
  const softness = clamp(1 - Math.abs(td.verticalSpeed) / 8, 0, 1);
  const speedScore = clamp(1 - Math.abs(td.speed - 55) / 60, 0, 1);
  const centre = centreX; // middle of the destination strip
  const centreScore = clamp(1 - Math.abs(td.x - centre) / 280, 0, 1);
  return Math.round(100 * (0.45 * softness + 0.3 * speedScore + 0.25 * centreScore));
}
