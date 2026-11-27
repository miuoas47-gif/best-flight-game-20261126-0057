// world.js — the Ember Isles: islands, docks, rings, weather.
//
// The chain runs east from the home lagoon. Everything is generated
// from one fixed seed, so the same mission always builds the same
// islands, and a screenshot of the game is a render of this code.

import { makeRng } from "./physics.js";

export const WORLD_END = 11800; // feet east of the home dock
export const ISLAND_NAMES = ["Ember Lagoon", "Palm Cay", "Turtle Rock", "Gull Point", "Coral Bay", "Storm Head"];

/** Build the island chain. `seed` is fixed per mission so layouts are stable. */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const islands = [];
  // Home lagoon: flat water, a dock, a windsock.
  islands.push({ name: ISLAND_NAMES[0], x0: -600, x1: 900, peak: 0, dock: 320, palms: 2, home: true });
  let x = 1500;
  for (let i = 1; i < ISLAND_NAMES.length; i++) {
    const w = 420 + rng() * 420;
    const peak = 130 + rng() * 190;
    islands.push({
      name: ISLAND_NAMES[i],
      x0: x,
      x1: x + w,
      peak,
      dock: x + w * (0.3 + rng() * 0.4),
      palms: 3 + Math.floor(rng() * 5),
      home: false,
    });
    x += w + 950 + rng() * 650;
  }
  // Smooth island profile: cosine hump, flattened at the dock end.
  const groundHeight = (wx) => {
    for (const isl of islands) {
      if (wx >= isl.x0 && wx <= isl.x1) {
        if (isl.peak === 0) return 0;
        const t = (wx - isl.x0) / (isl.x1 - isl.x0);
        return isl.peak * Math.sin(t * Math.PI) ** 1.4;
      }
    }
    return 0;
  };
  // Clouds: slow drifters at three depths.
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: rng() * (WORLD_END + 2000) - 1000,
      y: -620 - rng() * 420,
      s: 0.7 + rng() * 1.6,
      depth: 0.25 + rng() * 0.5,
      wobble: rng() * Math.PI * 2,
    });
  }
  // Birds: small flocks that cross the sky.
  const birds = [];
  for (let i = 0; i < 9; i++) {
    birds.push({ x: rng() * WORLD_END, y: -260 - rng() * 260, speed: 14 + rng() * 12, phase: rng() * 6 });
  }
  return { islands, groundHeight, clouds, birds, seed };
}

/** The gusting wind at world x and time t, in ft/s (positive = tailwind). */
export function windAt(wx, t) {
  return (
    6 * Math.sin(wx * 0.0011 + t * 0.23) +
    4 * Math.sin(wx * 0.0029 - t * 0.41) +
    2.5 * Math.sin(t * 0.9)
  );
}

/** The nearest dock to world x, and how far away it is. */
export function nearestDock(world, wx) {
  let best = null;
  let bestD = Infinity;
  for (const isl of world.islands) {
    const d = Math.abs(isl.dock - wx);
    if (d < bestD) {
      bestD = d;
      best = isl;
    }
  }
  return { island: best, distance: bestD };
}

/**
 * Rings for a mission. `stops` is a list of island indexes the route
 * visits; a ring is hung between each pair of stops, plus one over
 * each stop's dock so the pilot flies the approach, not just the gap.
 */
export function buildRings(world, stops) {
  const rings = [];
  const ridge = (a, b, t) => a + (b - a) * t;
  for (let i = 0; i < stops.length - 1; i++) {
    const from = world.islands[stops[i]];
    const to = world.islands[stops[i + 1]];
    const mid = ridge(from.dock, to.dock, 0.55);
    rings.push({ x: mid, y: -210 - (i % 2) * 70, r: 56, passed: false, kind: "route" });
    rings.push({ x: ridge(from.dock, to.dock, 0.85), y: -150, r: 52, passed: false, kind: "route" });
  }
  for (const s of stops.slice(1)) {
    const isl = world.islands[s];
    rings.push({ x: isl.dock - 260, y: -120, r: 50, passed: false, kind: "approach" });
  }
  return rings.sort((a, b) => a.x - b.x);
}
