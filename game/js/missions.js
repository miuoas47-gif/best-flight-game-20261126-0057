// missions.js — the three jobs a pilot can fly, and the scoring.
//
// Every mission is a route along the island chain with its own goal:
// deliver parcels, rescue a sailor, or race the rings against the
// clock. Scoring rewards smooth flying: ring bonuses, gentle water
// landings, fast deliveries — and docks damage and wasted fuel.

import { buildRings } from "./world.js";

export const MISSIONS = [
  {
    id: "mail",
    name: "Island Mail Run",
    blurb: "Deliver 3 parcels to Palm Cay, Gull Point and Coral Bay. Land on the water by each dock and press SPACE to drop the parcel.",
    parSeconds: 240,
    seed: 11,
    stops: [0, 1, 3, 4],
  },
  {
    id: "rescue",
    name: "Sailor Rescue",
    blurb: "A sailor is stranded on Turtle Rock. Fly out, land by the dock to pick them up, then fly them on to the clinic at Coral Bay.",
    parSeconds: 200,
    seed: 23,
    stops: [0, 2, 4],
  },
  {
    id: "race",
    name: "Sunset Ring Race",
    blurb: "Thread all 8 rings along the chain as fast as you can. Every ring is worth points; every second over par costs you.",
    parSeconds: 150,
    seed: 37,
    stops: [0, 1, 2, 3, 4, 5],
  },
];

/** Build a mission's runtime state: its rings, targets and score. */
export function newMissionState(mission, world) {
  const rings = buildRings(world, mission.stops);
  // Race threads every ring; the other jobs thread the route rings and
  // land at the stops instead. A race has no stops to land at.
  const targets =
    mission.id === "race"
      ? []
      : mission.stops.slice(1).map((islandIndex) => ({
          islandIndex,
          done: false,
          delivered: false,
        }));
  return {
    mission,
    rings,
    ringsTotal: mission.id === "race" ? rings.length : rings.filter((r) => r.kind === "route").length,
    targets,
    delivered: 0,
    score: 0,
    ringsPassed: 0,
    bestLanding: null, // gentlest landing sink rate, ft/s
    landings: 0,
    status: "flying", // flying | complete | wrecked
    endReason: "",
    elapsed: 0,
  };
}

/** Points for threading a ring: tighter and faster is worth more. */
export function ringScore(speedKt, ring) {
  const base = ring.kind === "approach" ? 60 : 100;
  const speedBonus = Math.max(0, Math.min(40, (speedKt - 60) * 0.8));
  return Math.round(base + speedBonus);
}

/** Points for a water landing: gentle is everything. `sinkFts` is ft/s. */
export function landingScore(sinkFts, speedKt) {
  if (sinkFts > 9) return 0;
  const gentle = Math.max(0, 9 - sinkFts) * 12;
  const slow = Math.max(0, 80 - speedKt);
  return Math.round(gentle + slow);
}

/**
 * Check the plane against the mission's rings and targets. Called every
 * frame; returns a list of events for the game loop to announce.
 */
export function updateMission(state, plane, world, dt, hud) {
  const events = [];
  if (state.status !== "flying") return events;
  state.elapsed += dt;

  // Rings: passed when the plane's nose crosses the ring's circle.
  for (const ring of state.rings) {
    if (ring.passed) continue;
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    if (Math.hypot(dx, dy) < ring.r) {
      ring.passed = true;
      state.ringsPassed++;
      const pts = ringScore(hud.speedKt, ring);
      state.score += pts;
      events.push({ type: "ring", points: pts, ring });
    }
  }

  // Targets: close to the dock, slow, on the water = a stop.
  const next = state.targets.find((t) => !t.done);
  if (next) {
    const isl = world.islands[next.islandIndex];
    const near = Math.abs(plane.x - isl.dock) < 130;
    const slow = hud.speedKt < 25;
    if (plane.onWater && near && slow) {
      next.done = true;
      state.delivered++;
      if (state.mission.id === "mail") {
        state.score += 250;
        events.push({ type: "deliver", points: 250, island: isl.name });
      } else if (state.mission.id === "rescue") {
        if (state.delivered === 1) {
          state.score += 300;
          events.push({ type: "pickup", points: 300, island: isl.name });
        } else {
          state.score += 400;
          events.push({ type: "rescue", points: 400, island: isl.name });
        }
      }
    }
  }

  // Landings: record the gentlest one for the debrief.
  if (hud.justLanded) {
    state.landings++;
    const sink = hud.landingSinkKt ?? 99;
    if (state.bestLanding === null || sink < state.bestLanding) state.bestLanding = sink;
    const pts = landingScore(sink, hud.speedKt);
    state.score += pts;
    if (pts > 0) events.push({ type: "landing", points: pts, sink });
  }

  // Completion.
  if (state.mission.id === "race") {
    if (state.ringsPassed >= state.ringsTotal) {
      finishMission(state, "All rings threaded — race complete!");
      events.push({ type: "complete" });
    }
  } else if (state.delivered >= state.targets.length) {
    finishMission(state, state.mission.id === "mail" ? "All parcels delivered!" : "Sailor safe at the clinic!");
    events.push({ type: "complete" });
  }

  // Out of fuel over open water with no speed left = a long swim home.
  if (plane.fuel <= 0 && plane.onWater && hud.speedKt < 8 && state.elapsed > 5) {
    const dock = world.islands[0];
    if (Math.abs(plane.x - dock.dock) > 200) {
      state.status = "wrecked";
      state.endReason = "Out of fuel, adrift far from any dock.";
      events.push({ type: "wrecked" });
    }
  }
  return events;
}

/** Close a mission out and apply the time bonus against par. */
export function finishMission(state, reason) {
  state.status = "complete";
  state.endReason = reason;
  const over = Math.max(0, state.elapsed - state.mission.parSeconds);
  const timeBonus = Math.max(0, Math.round(300 - over * 2));
  state.score += timeBonus;
  state.timeBonus = timeBonus;
}

/** Wreck the mission (crash, terrain hit, damage). */
export function wreckMission(state, reason) {
  if (state.status !== "flying") return;
  state.status = "wrecked";
  state.endReason = reason;
}

/** Medal for a finished mission, by time against par. */
export function medalFor(state) {
  if (state.status !== "complete") return "—";
  if (state.elapsed <= state.mission.parSeconds * 0.8) return "GOLD";
  if (state.elapsed <= state.mission.parSeconds) return "SILVER";
  return "BRONZE";
}

/** A one-line objective for the HUD. */
export function objectiveLine(state, world) {
  if (state.status === "complete") return "Mission complete — press R to fly again";
  if (state.status === "wrecked") return "Press R to try again";
  const next = state.targets.find((t) => !t.done);
  if (state.mission.id === "race") {
    return `Thread the rings: ${state.ringsPassed}/${state.ringsTotal}`;
  }
  if (!next) return "Fly on east — the chain runs that way";
  const isl = world.islands[next.islandIndex];
  if (state.mission.id === "mail") return `Deliver parcel ${state.delivered + 1}/${state.targets.length} — ${isl.name}`;
  if (state.delivered === 0) return `Pick up the sailor — ${isl.name}`;
  return `Fly the sailor to the clinic — ${isl.name}`;
}
