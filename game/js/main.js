// main.js — Ember Isles: game loop, input, states and staged shots.
//
// States: title → flying ⇄ paused → complete | wrecked. The loop runs
// at a fixed 1/60 s step so the flight model behaves the same on every
// machine. `?shot=<name>` stages one frozen moment of the game for a
// screenshot: the render is still the game's own code, mid-flight.

import { newPlane, stepPlane, refuelRate, SEA_Y } from "./physics.js";
import { buildWorld, windAt, nearestDock } from "./world.js";
import { MISSIONS, newMissionState, updateMission, wreckMission, medalFor, objectiveLine } from "./missions.js";
import { render, VIEW_W, VIEW_H } from "./render.js";
import { ensureAudio, setFlightAudio, ringChime, splashSound, successJingle, warningBuzz, toggleMute } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shotName = params.get("shot");

const game = {
  state: "title",
  missions: MISSIONS,
  menuIndex: 0,
  menuRects: [],
  time: 0,
  plane: null,
  world: null,
  mission: null,
  particles: [],
  toasts: [],
  objective: "",
  medal: "—",
  hud: { speedKt: 0, altitudeFt: 0, stall: false, justLanded: false, landingSinkKt: 0 },
  frozen: false,
  input: { throttleUp: false, throttleDown: false, pitchUp: false, pitchDown: false },
};

function toast(text) {
  game.toasts.push({ text, life: 2.4 });
  if (game.toasts.length > 4) game.toasts.shift();
}

function spawnSpray(x, y, n, spread) {
  for (let i = 0; i < n; i++) {
    game.particles.push({
      x: x + (Math.random() - 0.5) * 30,
      y: y - Math.random() * 6,
      vx: -40 - Math.random() * 60,
      vy: -30 - Math.random() * spread,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: 2 + Math.random() * 3.5,
      type: "spray",
    });
  }
}

function spawnSmoke(x, y, n) {
  for (let i = 0; i < n; i++) {
    game.particles.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y - 8 - Math.random() * 10,
      vx: -12 - Math.random() * 20,
      vy: -26 - Math.random() * 22,
      life: 1 + Math.random() * 0.8,
      maxLife: 1.8,
      size: 4 + Math.random() * 5,
      type: "smoke",
    });
  }
}

/** Start a mission from the title screen. */
function startMission(index) {
  const def = MISSIONS[index];
  game.world = buildWorld(def.seed);
  game.plane = newPlane(320);
  game.mission = newMissionState(def, game.world);
  game.particles = [];
  game.toasts = [];
  game.medal = "—";
  game.state = "flying";
  toast(`${def.name} — ${def.stops.length - 1} stop${def.stops.length - 1 > 1 ? "s" : ""} ahead`);
  ensureAudio();
}

function restart() {
  if (game.mission) startMission(MISSIONS.indexOf(game.mission.mission));
}

function backToTitle() {
  game.state = "title";
  game.mission = null;
  game.plane = newPlane(320);
  game.world = buildWorld(MISSIONS[0].seed);
}

/** One fixed step while flying. */
function stepFlying(dt) {
  const plane = game.plane;
  const wasAirborne = plane.airborne;
  const wasOnWater = plane.onWater;
  const wind = windAt(plane.x, game.time);
  const res = stepPlane(plane, game.input, wind, dt);
  game.hud.speedKt = res.speedKt;
  game.hud.altitudeFt = res.altitudeFt;
  game.hud.stall = res.event === "stall";
  game.hud.justLanded = false;
  // Track how long this flight has been airborne: only a real flight's
  // touchdown counts as a landing, not a bounce on the water.
  if (plane.airborne && !wasAirborne) game.airborneSince = game.time;

  // Terrain collision: flying into an island is a crash.
  const ground = game.world.groundHeight(plane.x);
  if (ground > 0 && -plane.y < ground - 4 && res.speedKt > 40) {
    wreckMission(game.mission, `Flew into ${nearestDock(game.world, plane.x).island.name} at ${Math.round(res.speedKt)} kt.`);
    game.state = "wrecked";
    game.medal = "—";
    warningBuzz();
    return;
  }

  if (res.event === "crash") {
    wreckMission(game.mission, "Hit the water too hard — the floats gave way.");
    game.state = "wrecked";
    game.medal = "—";
    splashSound(true);
    warningBuzz();
    return;
  }
  if (res.event === "splash") {
    const sink = res.landingSink; // ft/s, as the debrief shows it
    // A touchdown counts once per landing, and only after a real flight:
    // a bounce on the water must not farm landing points.
    const realFlight = game.time - (game.airborneSince ?? game.time) > 1.5;
    if (realFlight && game.time - (game.lastLandingAt ?? -99) > 1.5) {
      game.lastLandingAt = game.time;
      game.hud.justLanded = true;
      game.hud.landingSinkKt = sink;
      splashSound(sink > 6);
      spawnSpray(plane.x - 20, SEA_Y, 26, 70);
      if (wasAirborne) toast(sink > 6 ? "Hard landing — the hull felt that" : "Smooth landing");
    }
  }
  if (res.event === "stall" && Math.random() < 0.02) warningBuzz();

  // Spray while skimming the water at speed; smoke while damaged.
  if (plane.onWater && Math.abs(plane.vx) > 45) spawnSpray(plane.x - 30, SEA_Y, 3, 46);
  if (plane.damage > 45 && plane.airborne && Math.random() < 0.3) spawnSmoke(plane.x, plane.y - 6, 1);

  // Refuel at a dock.
  const dock = nearestDock(game.world, plane.x);
  const rate = refuelRate(plane, dock.distance < 130);
  if (rate > 0 && plane.fuel < 100) {
    plane.fuel = Math.min(100, plane.fuel + rate * dt);
    if (Math.random() < 0.01) toast("Refuelling at the dock…");
  }

  // Mission progress.
  const events = updateMission(game.mission, plane, game.world, dt, game.hud);
  for (const ev of events) {
    if (ev.type === "ring") {
      ringChime();
      toast(`Ring threaded  +${ev.points}`);
    } else if (ev.type === "deliver") {
      successJingle();
      toast(`Parcel delivered at ${ev.island}  +${ev.points}`);
    } else if (ev.type === "pickup") {
      successJingle();
      toast(`Sailor aboard! Now bring them home  +${ev.points}`);
    } else if (ev.type === "rescue") {
      successJingle();
      toast(`Sailor home safe  +${ev.points}`);
    } else if (ev.type === "landing" && ev.points > 0) {
      toast(`Gentle landing  +${ev.points}`);
    } else if (ev.type === "complete") {
      game.state = "complete";
      game.medal = medalFor(game.mission);
      successJingle();
    } else if (ev.type === "wrecked") {
      game.state = "wrecked";
      game.medal = "—";
      warningBuzz();
    }
  }
  game.objective = objectiveLine(game.mission, game.world);
  // If the pilot flew past the next dock, say so: land and reverse-taxi.
  const nextStop = game.mission.targets.find((t) => !t.done);
  if (nextStop && game.mission.mission.id !== "race") {
    const behind = game.world.islands[nextStop.islandIndex].dock - plane.x;
    if (behind < -200) game.objective += " — overshot! Land and hold ↓ to reverse-taxi back";
  }
  setFlightAudio(plane.throttle, res.speedKt, plane.airborne, plane.onWater);
}

/** Advance particles and toasts. */
function stepFx(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.type === "smoke" ? -14 : 60) * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const t of game.toasts) t.life -= dt;
  game.toasts = game.toasts.filter((t) => t.life > 0);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) {
    game.time += dt;
    if (game.state === "flying") stepFlying(dt);
    stepFx(dt);
  }
  render(ctx, game);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input

const KEYMAP = {
  ArrowUp: "throttleUp",
  KeyW: "throttleUp",
  ArrowDown: "throttleDown",
  KeyS: "throttleDown",
  ArrowLeft: "pitchUp",
  KeyA: "pitchUp",
  ArrowRight: "pitchDown",
  KeyD: "pitchDown",
};

window.addEventListener("keydown", (e) => {
  ensureAudio();
  if (e.code === "KeyF" && game.state === "flying") {
    game.plane.flaps = !game.plane.flaps;
    toast(game.plane.flaps ? "Flaps down — more lift, more drag" : "Flaps up");
    return;
  }
  if (e.code === "KeyM") {
    toast(toggleMute() ? "Sound off" : "Sound on");
    return;
  }
  if (e.code === "KeyP" && (game.state === "flying" || game.state === "paused")) {
    game.state = game.state === "flying" ? "paused" : "flying";
    return;
  }
  if (e.code === "KeyR" && game.state !== "title") {
    restart();
    return;
  }
  if (e.code === "KeyT" && game.state !== "title") {
    backToTitle();
    return;
  }
  if (game.state === "title" && ["Digit1", "Digit2", "Digit3"].includes(e.code)) {
    startMission(Number(e.code.slice(-1)) - 1);
    return;
  }
  if (game.state === "title" && (e.code === "ArrowLeft" || e.code === "ArrowUp")) {
    game.menuIndex = (game.menuIndex + 2) % 3;
    return;
  }
  if (game.state === "title" && (e.code === "ArrowRight" || e.code === "ArrowDown")) {
    game.menuIndex = (game.menuIndex + 1) % 3;
    return;
  }
  if (game.state === "title" && e.code === "Enter") {
    startMission(game.menuIndex);
    return;
  }
  const key = KEYMAP[e.code];
  if (key) {
    game.input[key] = true;
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  const key = KEYMAP[e.code];
  if (key) game.input[key] = false;
});

canvas.addEventListener("click", (e) => {
  ensureAudio();
  if (game.state !== "title") return;
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  for (const r of game.menuRects) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      startMission(r.index);
      return;
    }
  }
});

// ---------------------------------------------------------------- staged shots

/**
 * Stage one frozen moment for a screenshot. The scene is built by the
 * same code paths as play (real mission, real plane, real render) and
 * then frozen so the capture is stable.
 */
function stageShot(name) {
  const def = MISSIONS[0]; // Island Mail Run
  game.world = buildWorld(def.seed);
  game.mission = newMissionState(def, game.world);
  game.plane = newPlane(320);
  game.frozen = true;
  game.time = 42.7; // a fixed moment: sun low, sea glitter settled

  if (name === "cover") {
    // Banking through the first ring over the lagoon, HUD lit.
    const ring = game.mission.rings[0];
    game.plane.x = ring.x - 60;
    game.plane.y = ring.y + 30;
    game.plane.vx = 150;
    game.plane.vy = -6;
    game.plane.pitch = 7;
    game.plane.throttle = 0.72;
    game.plane.fuel = 82;
    game.plane.airborne = true;
    game.plane.onWater = false;
    game.state = "flying";
    game.objective = objectiveLine(game.mission, game.world);
    game.hud.speedKt = 88;
    game.hud.altitudeFt = 240;
    game.mission.score = 340;
    game.mission.elapsed = 47;
  } else if (name === "takeoff") {
    // Full throttle on the water, spray flying, dock behind.
    game.plane.x = 560;
    game.plane.y = SEA_Y;
    game.plane.vx = 96;
    game.plane.throttle = 1;
    game.plane.fuel = 96;
    game.plane.onWater = true;
    game.state = "flying";
    game.objective = objectiveLine(game.mission, game.world);
    game.hud.speedKt = 57;
    game.hud.altitudeFt = 0;
    game.mission.elapsed = 12;
    spawnSpray(540, SEA_Y, 30, 80);
    spawnSpray(500, SEA_Y, 20, 60);
  } else if (name === "approach") {
    // On final to Palm Cay: flaps down, approach ring ahead, dock below.
    const isl = game.world.islands[1];
    game.plane.x = isl.dock - 620;
    game.plane.y = -190;
    game.plane.vx = 108;
    game.plane.vy = 8;
    game.plane.pitch = -4;
    game.plane.throttle = 0.38;
    game.plane.flaps = true;
    game.plane.fuel = 61;
    game.plane.airborne = true;
    game.plane.onWater = false;
    game.state = "flying";
    game.objective = `Deliver parcel 1/3 — ${isl.name}`;
    game.hud.speedKt = 64;
    game.hud.altitudeFt = 190;
    game.mission.score = 210;
    game.mission.elapsed = 96;
    game.mission.rings[0].passed = true;
  } else if (name === "complete") {
    // Mission complete: the debrief panel over the lagoon at dusk.
    game.plane.x = 420;
    game.plane.y = SEA_Y;
    game.plane.vx = 0;
    game.plane.throttle = 0;
    game.plane.fuel = 34;
    game.plane.onWater = true;
    game.mission.status = "complete";
    game.mission.endReason = "All parcels delivered!";
    game.mission.score = 1840;
    game.mission.elapsed = 187;
    game.mission.ringsPassed = 4;
    game.mission.delivered = 3;
    game.mission.targets.forEach((t) => (t.done = true));
    game.mission.landings = 3;
    game.mission.bestLanding = 4.2;
    game.mission.timeBonus = 106;
    game.state = "complete";
    game.medal = "GOLD";
    game.objective = "Mission complete — press R to fly again";
    game.hud.speedKt = 0;
    game.hud.altitudeFt = 0;
  } else {
    game.frozen = false;
  }
  render(ctx, game);
}

// ---------------------------------------------------------------- boot

if (shotName) {
  stageShot(shotName);
  // Keep rendering the frozen frame so a headless capture sees it.
  requestAnimationFrame(frame);
} else {
  backToTitle();
  game.state = "title";
  requestAnimationFrame(frame);
}
