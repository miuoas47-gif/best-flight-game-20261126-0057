// The valley of Skymark Ridge: terrain, water, runway, rings, towns, clouds.
// One seeded world per seed. The same functions draw the picture and decide
// collisions, so what the pilot sees is exactly what the physics feels.

import { FLIGHT, PALETTE } from './config.js';
import { clamp, hashSeed, lerp, mulberry32, octaveNoise } from './random.js';

export const WORLD = {
  lengthMetres: 12000,
  valleyFloor: 380, // metres above sea level
  waterLevel: 402,
  runway: { x0: 60, x1: 620, altitude: 388 }, // base strip, metres
  eastRunway: { x0: 10400, x1: 10960, altitude: 410 }, // far strip at the valley's end
  rescuePad: { x0: 5160, x1: 5440, altitude: 620 }, // high mountain pad
  lake: { x0: 2380, x1: 3120 },
  town: { x0: 3560, x1: 4200 },
};

export function buildWorld(seed) {
  const rand = mulberry32(hashSeed(`ridge-${seed}`));
  const ridge = octaveNoise(hashSeed(`ridge-${seed}`), 900, 3);
  const hills = octaveNoise(hashSeed(`hills-${seed}`), 320, 2);
  const farRidge = octaveNoise(hashSeed(`far-${seed}`), 1500, 2);

  // Pines and cabins scattered along the valley floor.
  const trees = [];
  for (let x = 200; x < WORLD.lengthMetres; x += 90) {
    if (rand() < 0.62) trees.push({ x: x + rand() * 70, s: 0.7 + rand() * 0.9, lean: rand() * 0.2 - 0.1 });
  }
  const cabins = [];
  for (let x = WORLD.town.x0 + 60; x < WORLD.town.x1; x += 130) {
    cabins.push({ x, w: 26 + rand() * 18, h: 16 + rand() * 10, lit: rand() < 0.7 });
  }
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    clouds.push({
      x: rand() * WORLD.lengthMetres,
      alt: 950 + rand() * 420,
      scale: 0.7 + rand() * 1.5,
      speed: 2 + rand() * 4,
    });
  }
  const birds = [];
  for (let i = 0; i < 5; i++) {
    birds.push({
      x: 900 + rand() * 6000,
      alt: 520 + rand() * 260,
      phase: rand() * Math.PI * 2,
      speed: 14 + rand() * 10,
    });
  }

  function rawHeight(x) {
    // Valley floor with rolling hills and two soft shoulders that frame it.
    let h = WORLD.valleyFloor + hills(x) * 40 + ridge(x) * 90;
    h += 120 * Math.exp(-Math.pow((x - 1900) / 800, 2)); // west shoulder
    h += 140 * Math.exp(-Math.pow((x - 6800) / 1100, 2)); // east shoulder
    h += 180 * Math.exp(-Math.pow((x - 9800) / 900, 2)); // far peak
    // Flyable corridor: the floor never rises above a ceiling that sinks
    // toward the east strip, so the approach to Skymark East stays clear.
    const ceiling = 520 - Math.max(0, x - 6000) * 0.0273;
    return Math.min(h, ceiling);
  }

  function heightAt(x) {
    const xx = clamp(x, 0, WORLD.lengthMetres);
    // Flatten the base runway, the far strip and the rescue pad so landings are fair.
    const strips = [
      { s: WORLD.runway, alt: WORLD.runway.altitude, pad: 40, inner: 60 },
      { s: WORLD.eastRunway, alt: WORLD.eastRunway.altitude, pad: 40, inner: 60 },
    ];
    for (const strip of strips) {
      if (xx >= strip.s.x0 - strip.pad && xx <= strip.s.x1 + strip.pad) {
        const t = edgeIn(xx, strip.s.x0 - strip.pad, strip.s.x0 + strip.inner) *
          edgeIn(strip.s.x1 + strip.pad - xx, 0, 100);
        return lerp(rawHeight(xx), strip.alt, t);
      }
    }
    if (xx >= WORLD.rescuePad.x0 - 200 && xx <= WORLD.rescuePad.x1 + 200) {
      // A long smooth ramp up to the pad, so the approach is flyable.
      const t = edgeIn(xx, WORLD.rescuePad.x0 - 200, WORLD.rescuePad.x0 + 150) *
        edgeIn(WORLD.rescuePad.x1 + 200 - xx, 0, 350);
      return lerp(rawHeight(xx), WORLD.rescuePad.altitude, t);
    }
    // The lake sits in a hollow: pull the floor down to the water line.
    if (xx >= WORLD.lake.x0 && xx <= WORLD.lake.x1) {
      return Math.min(rawHeight(xx), WORLD.waterLevel - 6);
    }
    return rawHeight(xx);
  }

  // 0 at a, 1 at b, smooth in between — used for both edges of a flat strip.
  function edgeIn(v, a, b) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function farHeight(x) {
    return 640 + farRidge(x) * 260;
  }

  // Golden rings for the missions, placed along the valley at flyable heights.
  // Every ring sits well above the ground beneath it, so it can be flown.
  function ringPositions(missionId) {
    const rings = [];
    const count = missionId === 'ring-run' ? 8 : missionId === 'ridge-rescue' ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const x = 1100 + i * 780 + (missionId === 'ring-run' ? (i % 2) * 120 : 0);
      const wave = 560 + 170 * Math.sin(i * 1.35 + 0.6) + (missionId === 'ridge-rescue' && i === 2 ? 180 : 0);
      const alt = Math.max(wave, heightAt(x) + 130);
      rings.push({ x, alt, radius: 46, passed: false });
    }
    return rings;
  }

  return { seed, rand, trees, cabins, clouds, birds, heightAt, farHeight, ringPositions };
}

export function drawSky(ctx, time, dusk) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  if (dusk) {
    g.addColorStop(0, PALETTE.duskTop);
    g.addColorStop(0.55, PALETTE.duskMid);
    g.addColorStop(1, PALETTE.duskLow);
  } else {
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.5, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  // Sun with a soft halo.
  const sx = 1020;
  const sy = dusk ? 430 : 118;
  const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
  halo.addColorStop(0, PALETTE.sunCore);
  halo.addColorStop(0.35, PALETTE.sunGlow);
  halo.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 160, sy - 160, 320, 320);
  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFarRidge(ctx, world, camX, camAlt, toScreenY) {
  ctx.fillStyle = PALETTE.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let sx = 0; sx <= 1280; sx += 16) {
    const wx = camX - 500 + (sx / 1280) * 2600;
    ctx.lineTo(sx, toScreenY(world.farHeight(wx)) + 60);
  }
  ctx.lineTo(1280, 720);
  ctx.closePath();
  ctx.fill();
  // Snow caps: small white triangles on the local peaks of the far ridge,
  // never a wash over the whole slope.
  ctx.fillStyle = PALETTE.snow;
  for (let sx = 0; sx <= 1280; sx += 16) {
    const wx = camX - 500 + (sx / 1280) * 2600;
    const h = world.farHeight(wx);
    const hl = world.farHeight(wx - 90);
    const hr = world.farHeight(wx + 90);
    if (h > 780 && h >= hl && h >= hr) {
      const y = toScreenY(h) + 60;
      ctx.beginPath();
      ctx.moveTo(sx - 18, y + 22);
      ctx.lineTo(sx, y);
      ctx.lineTo(sx + 18, y + 22);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawClouds(ctx, world, time, camX, toScreenY) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const c of world.clouds) {
    const wx = (c.x + time * c.speed) % (WORLD.lengthMetres + 800);
    const sx = (wx - camX) * FLIGHT.pixelsPerMetre + 420;
    if (sx < -260 || sx > 1540) continue;
    const sy = toScreenY(c.alt);
    const s = c.scale;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 74 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(sx - 44 * s, sy + 8 * s, 44 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 48 * s, sy + 9 * s, 48 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTerrain(ctx, world, camX, toScreenY) {
  const ppm = FLIGHT.pixelsPerMetre;
  // Near ridge band behind the valley floor.
  ctx.fillStyle = PALETTE.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let sx = 0; sx <= 1280; sx += 8) {
    const wx = camX + (sx - 420) / ppm;
    ctx.lineTo(sx, toScreenY(world.heightAt(wx) + 130));
  }
  ctx.lineTo(1280, 720);
  ctx.closePath();
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Valley floor itself.
  const floor = ctx.createLinearGradient(0, 300, 0, 720);
  floor.addColorStop(0, PALETTE.meadow);
  floor.addColorStop(0.6, PALETTE.forestLight);
  floor.addColorStop(1, PALETTE.forest);
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let sx = 0; sx <= 1280; sx += 8) {
    const wx = camX + (sx - 420) / ppm;
    ctx.lineTo(sx, toScreenY(world.heightAt(wx)));
  }
  ctx.lineTo(1280, 720);
  ctx.closePath();
  ctx.fill();

  // The lake: a flat band of water where the floor dips under it.
  const lakeY = toScreenY(WORLD.waterLevel);
  const lx0 = (WORLD.lake.x0 - camX) * ppm + 420;
  const lx1 = (WORLD.lake.x1 - camX) * ppm + 420;
  if (lx1 > 0 && lx0 < 1280) {
    const wg = ctx.createLinearGradient(0, lakeY - 4, 0, lakeY + 26);
    wg.addColorStop(0, PALETTE.lakeShine);
    wg.addColorStop(1, PALETTE.lake);
    ctx.fillStyle = wg;
    ctx.fillRect(Math.max(0, lx0), lakeY, Math.min(1280, lx1) - Math.max(0, lx0), 720 - lakeY);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.max(0, lx0), lakeY + 8);
    ctx.lineTo(Math.min(1280, lx1), lakeY + 8);
    ctx.stroke();
  }

  drawTrees(ctx, world, camX, toScreenY);
  drawTown(ctx, world, camX, toScreenY);
  drawRunway(ctx, world, camX, toScreenY, WORLD.runway, 'SKYMARK FIELD  ·  RWY 09', true);
  drawRunway(ctx, world, camX, toScreenY, WORLD.eastRunway, 'SKYMARK EAST  ·  RWY 27', false);
  drawRescuePad(ctx, world, camX, toScreenY);
}

function drawTrees(ctx, world, camX, toScreenY) {
  const ppm = FLIGHT.pixelsPerMetre;
  for (const t of world.trees) {
    const sx = (t.x - camX) * ppm + 420;
    if (sx < -20 || sx > 1300) continue;
    const sy = toScreenY(world.heightAt(t.x));
    const h = 34 * t.s;
    ctx.fillStyle = PALETTE.forest;
    ctx.beginPath();
    ctx.moveTo(sx + t.lean * 10, sy - h);
    ctx.lineTo(sx - 11 * t.s, sy);
    ctx.lineTo(sx + 11 * t.s, sy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.forestLight;
    ctx.beginPath();
    ctx.moveTo(sx + t.lean * 10, sy - h);
    ctx.lineTo(sx - 6 * t.s, sy - h * 0.35);
    ctx.lineTo(sx + 2 * t.s, sy - h * 0.35);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTown(ctx, world, camX, toScreenY) {
  const ppm = FLIGHT.pixelsPerMetre;
  for (const c of world.cabins) {
    const sx = (c.x - camX) * ppm + 420;
    if (sx < -40 || sx > 1320) continue;
    const sy = toScreenY(world.heightAt(c.x));
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(sx - c.w / 2, sy - c.h, c.w, c.h);
    ctx.fillStyle = '#5b3a22';
    ctx.beginPath();
    ctx.moveTo(sx - c.w / 2 - 3, sy - c.h);
    ctx.lineTo(sx, sy - c.h - 12);
    ctx.lineTo(sx + c.w / 2 + 3, sy - c.h);
    ctx.closePath();
    ctx.fill();
    if (c.lit) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(sx - 4, sy - c.h + 5, 8, 8);
    }
  }
}

function drawRunway(ctx, world, camX, toScreenY, r, labelText, windsock) {
  const ppm = FLIGHT.pixelsPerMetre;
  const x0 = (r.x0 - camX) * ppm + 420;
  const x1 = (r.x1 - camX) * ppm + 420;
  if (x1 < 0 || x0 > 1280) return;
  const y = toScreenY(r.altitude);
  ctx.fillStyle = PALETTE.runway;
  ctx.fillRect(x0, y - 5, x1 - x0, 10);
  ctx.fillStyle = PALETTE.runwayLine;
  for (let x = x0 + 14; x < x1 - 10; x += 46) {
    ctx.fillRect(x, y - 1.5, 26, 3);
  }
  // Threshold bars and a windsock at the near end.
  ctx.fillStyle = '#fff';
  ctx.fillRect(x0 + 4, y - 4, 6, 8);
  ctx.fillRect(x1 - 10, y - 4, 6, 8);
  if (windsock) {
    const wx = x1 + 26;
    if (wx > 0 && wx < 1280) {
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, y - 5);
      ctx.lineTo(wx, y - 52);
      ctx.stroke();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath();
      ctx.moveTo(wx, y - 52);
      ctx.lineTo(wx + 30, y - 46);
      ctx.lineTo(wx, y - 40);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Runway label so the strip is unmistakable.
  if (x0 > -80 && x0 < 1200) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(labelText, x0 + 8, y - 16);
  }
}

function drawRescuePad(ctx, world, camX, toScreenY) {
  const ppm = FLIGHT.pixelsPerMetre;
  const p = WORLD.rescuePad;
  const x0 = (p.x0 - camX) * ppm + 420;
  const x1 = (p.x1 - camX) * ppm + 420;
  if (x1 < 0 || x0 > 1280) return;
  const y = toScreenY(p.altitude);
  ctx.fillStyle = '#4a4f57';
  ctx.fillRect(x0, y - 4, x1 - x0, 8);
  ctx.strokeStyle = PALETTE.ring;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc((x0 + x1) / 2, y - 4, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.ring;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('H', (x0 + x1) / 2, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('RESCUE PAD', (x0 + x1) / 2, y - 34);
}

export function drawRings(ctx, rings, camX, toScreenY, time) {
  const ppm = FLIGHT.pixelsPerMetre;
  for (const ring of rings) {
    const sx = (ring.x - camX) * ppm + 420;
    if (sx < -90 || sx > 1370) continue;
    const sy = toScreenY(ring.alt);
    const pulse = 1 + 0.05 * Math.sin(time * 3 + ring.x);
    const r = ring.radius * pulse;
    if (ring.passed) {
      ctx.strokeStyle = 'rgba(125,255,168,0.9)';
      ctx.lineWidth = 7;
    } else {
      const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 1.6);
      glow.addColorStop(0, 'rgba(255,157,0,0.35)');
      glow.addColorStop(1, 'rgba(255,157,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - r * 1.7, sy - r * 1.7, r * 3.4, r * 3.4);
      ctx.strokeStyle = PALETTE.ring;
      ctx.lineWidth = 8;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r - 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawBirds(ctx, world, time, camX, toScreenY) {
  const ppm = FLIGHT.pixelsPerMetre;
  ctx.strokeStyle = 'rgba(30,30,40,0.8)';
  ctx.lineWidth = 2;
  for (const b of world.birds) {
    const wx = (b.x + time * b.speed) % (WORLD.lengthMetres + 400);
    const sx = (wx - camX) * ppm + 420;
    if (sx < -20 || sx > 1300) continue;
    const sy = toScreenY(b.alt + 18 * Math.sin(time * 1.7 + b.phase));
    const flap = 6 * Math.sin(time * 7 + b.phase);
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy - flap);
    ctx.quadraticCurveTo(sx, sy + 3, sx + 9, sy - flap);
    ctx.stroke();
  }
}
