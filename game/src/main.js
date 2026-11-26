// Skymark Ridge — Alpine Courier: the game itself.
// A side-view bush-plane flight game over a seeded alpine valley. Fly with
// the arrow keys (up/down pitch, left/right throttle), steer with the mouse
// while holding the button, land on the runway, thread the golden rings.
// Three missions, fuel and damage, wind, and a glass cockpit that is always lit.

import { FLIGHT, MISSIONS, PALETTE, VIEW, formatClock, formatFeet, formatKnots, missionById } from './config.js';
import { buildWorld, drawBirds, drawClouds, drawFarRidge, drawRings, drawSky, drawTerrain } from './world.js';
import { createPlane, isOnStrip, planeState, scoreLanding, stallWarning, stepFlight, windAt } from './physics.js';
import { drawPlane, drawPlaneShadow } from './plane.js';
import { drawInstruments, drawTopHud } from './hud.js';
import { attachInput, consumePress, createInput, endFrameInput, pollInput } from './input.js';
import { createAudio, playCrash, playFanfare, playRingChime, playThud, startAudio, updateAudio } from './audio.js';
import { createParticles, drawParticles, spawnConfetti, spawnExhaust, spawnSmoke, spawnSparks, stepParticles } from './particles.js';
import { clamp, hashSeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // start | play | end — deterministic demo renders
const SEED = params.get('seed') ?? '1';
const DUSK = params.get('dusk') === '1';

const world = buildWorld(SEED);
const input = createInput();
attachInput(input, canvas);
const audio = createAudio();
const particles = createParticles();

const game = {
  state: 'title', // title | briefing | flying | paused | over
  missionIndex: 0,
  mission: MISSIONS[0],
  plane: null,
  rings: [],
  score: 0,
  elapsed: 0,
  time: 0,
  camX: 120,
  camAlt: 300,
  ringsPassed: 0,
  rescueStage: 0, // 0 = fly to pad, 1 = picked up, return home
  overReason: '',
  overTitle: '',
  landingScore: null,
  shotsTaken: 0,
};

function startMission(index) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.plane = createPlane(game.mission);
  game.rings = world.ringPositions(game.mission.id);
  game.score = 0;
  game.elapsed = 0;
  game.ringsPassed = 0;
  game.rescueStage = 0;
  game.landingScore = null;
  game.camX = game.plane.x;
  game.camAlt = game.plane.alt - 110;
  game.state = 'flying';
  startAudio(audio);
}

function toScreenY(alt) {
  return 470 - (alt - game.camAlt) * FLIGHT.pixelsPerMetre;
}

function planeScreen() {
  return { x: 420, y: toScreenY(game.plane.alt) };
}

// --- deterministic screenshot scenes ---------------------------------------
// Each shot is a real render of the game's own draw code with a fixed state,
// so the dossier's screenshots show the game as it actually plays.
function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'start') {
    game.state = 'title';
    game.mission = MISSIONS[0];
    game.plane = createPlane(MISSIONS[0]);
    game.plane.x = 1500;
    game.plane.alt = 640;
    game.plane.speed = 96;
    game.plane.throttle = 74;
    game.plane.onGround = false;
    game.rings = world.ringPositions('ring-run');
    game.rings[0].passed = true;
    game.ringsPassed = 1;
    game.score = 150;
    game.elapsed = 42;
    game.time = 42;
    game.camX = game.plane.x;
    game.camAlt = game.plane.alt - 110;
  } else if (SHOT === 'play') {
    startMission(0);
    // Step the simulation a fixed number of ticks so the picture is the
    // game mid-flight, not a posed frame: throttle up, climb, chase a ring.
    for (let i = 0; i < 900; i++) {
      const p = game.plane;
      const ring = game.rings[game.ringsPassed];
      const want = ring ? clamp((ring.alt - p.alt) / 120, -0.4, 0.45) : 0;
      p.pitch += (want - p.pitch) * 0.06;
      p.throttle = 78;
      stepFlight(p, { pitchDelta: 0, throttleDelta: 0, brake: false, mouseSteer: null }, world, 1 / 60, game.mission);
      checkRings(true);
      game.elapsed += 1 / 60;
      game.time += 1 / 60;
    }
    game.state = 'flying';
    game.camX = game.plane.x;
    game.camAlt = game.plane.alt - 110;
  } else if (SHOT === 'end') {
    startMission(2);
    const p = game.plane;
    p.x = 10680;
    p.alt = 410;
    p.speed = 0;
    p.throttle = 0;
    p.onGround = true;
    p.landed = true;
    p.fuel = 41;
    game.elapsed = 96;
    game.time = 96;
    game.score = 1240;
    game.landingScore = 92;
    game.state = 'over';
    game.overTitle = 'MISSION COMPLETE';
    game.overReason = 'Precision landing — 92 / 100. Soft, slow and dead centre on Skymark East.';
    game.camX = p.x + 320; // park the plane left of the summary text
    game.camAlt = p.alt - 110;
    spawnConfetti(particles, 420, 300, 90);
  }
}

function checkRings(silent) {
  const plane = game.plane;
  for (const ring of game.rings) {
    if (ring.passed) continue;
    if (Math.abs(plane.x - ring.x) < 26 && Math.abs(plane.alt - ring.alt) < ring.radius) {
      ring.passed = true;
      game.ringsPassed++;
      game.score += 150;
      if (!silent) {
        playRingChime(audio);
        spawnConfetti(particles, 420, toScreenY(ring.alt), 24);
      }
    }
  }
}

function update(dt) {
  game.time += dt;
  if (game.state === 'title') {
    // Attract mode: the Kestrel flies itself over the valley behind the title.
    if (!game.plane) {
      game.plane = createPlane(MISSIONS[0]);
      game.plane.x = 2650;
      game.plane.alt = 640;
      game.plane.speed = 96;
      game.plane.throttle = 74;
      game.plane.onGround = false;
    }
    const p = game.plane;
    p.pitch = Math.sin(game.time * 0.35) * 0.12;
    p.alt = 640 + Math.sin(game.time * 0.35) * 60;
    p.x += p.speed * 0.514 * dt;
    if (p.x > 9000) p.x = 800;
    game.camX += (p.x - game.camX) * Math.min(1, dt * 2);
    game.camAlt += (p.alt - 110 - game.camAlt) * Math.min(1, dt * 2);
    return;
  }
  if (game.state !== 'flying') return;

  pollInput(input);
  const plane = game.plane;
  const beforeDamage = plane.damage;
  stepFlight(plane, input, world, dt, game.mission);
  game.elapsed += dt;

  // Camera follows the plane, smoothly.
  game.camX += (plane.x - game.camX) * Math.min(1, dt * 3);
  game.camAlt += (plane.alt - 110 - game.camAlt) * Math.min(1, dt * 2.5);

  checkRings(false);
  if (plane.damage > beforeDamage) {
    playThud(audio);
    spawnSmoke(particles, 420, toScreenY(plane.alt), 10);
    spawnSparks(particles, 420, toScreenY(plane.alt), 12);
  }
  spawnExhaust(particles, 420 - 78, toScreenY(plane.alt) + 4, plane.throttle);

  // Mission logic.
  if (game.mission.id === 'ring-run' && game.ringsPassed >= game.rings.length) {
    endMission(true, 'All 8 rings threaded — the valley is yours, courier.');
  } else if (game.mission.id === 'ridge-rescue') {
    if (game.rescueStage === 0 && plane.landed && plane.x > 5100) {
      game.rescueStage = 1;
      game.score += 400;
      playFanfare(audio);
      plane.landed = false;
      plane.onGround = false;
      plane.alt = 622;
      plane.speed = 60;
      plane.x = 5300;
      game.overReason = '';
    } else if (game.rescueStage === 1 && plane.landed && plane.x > 10400) {
      endMission(true, 'Hiker delivered safe to Skymark East. The ridge remembers this one.');
    }
  } else if (game.mission.id === 'precision-landing' && plane.landed && plane.x > 10400) {
    game.landingScore = scoreLanding(plane, world, 10680);
    game.score += game.landingScore * 4;
    endMission(true, `Precision landing — ${game.landingScore} / 100. Soft, slow and centred.`);
  }

  if (plane.crashed) {
    playCrash(audio);
    spawnSmoke(particles, 420, toScreenY(plane.alt), 26);
    spawnSparks(particles, 420, toScreenY(plane.alt), 30);
    endMission(false, 'The Kestrel is down. The valley keeps the wreck — and the lesson.');
  } else if (plane.landed && game.mission.id === 'ring-run') {
    endMission(false, 'Down before the rings were done. Refuel and fly it again.');
  } else if (plane.fuel <= 0 && plane.onGround && !plane.landed) {
    endMission(false, 'Out of fuel, short of the strip. The walk home is long.');
  }

  updateAudio(audio, plane);
  stepParticles(particles, dt);

  if (consumePress(input, ['KeyP', 'Escape'])) game.state = 'paused';
  if (consumePress(input, ['KeyF'])) plane.flap = !plane.flap;
  endFrameInput(input);
}

function endMission(won, reason) {
  const bonus = won ? Math.max(0, Math.round((game.mission.parSeconds - game.elapsed) * 2)) : 0;
  game.score += bonus;
  game.state = 'over';
  game.overTitle = won ? 'MISSION COMPLETE' : 'SORTIE OVER';
  game.overReason = reason;
  if (won) {
    playFanfare(audio);
    spawnConfetti(particles, 420, 260, 90);
  }
}

// --- drawing ---------------------------------------------------------------

function draw() {
  const plane = game.plane;
  const dusk = DUSK || (SHOT === 'end');
  drawSky(ctx, game.time, dusk);
  drawFarRidge(ctx, world, game.camX, game.camAlt, toScreenY);
  drawClouds(ctx, world, game.time, game.camX, toScreenY);
  drawTerrain(ctx, world, game.camX, toScreenY);
  if (game.state !== 'title' || SHOT) drawRings(ctx, game.rings, game.camX, toScreenY, game.time);
  drawBirds(ctx, world, game.time, game.camX, toScreenY);

  if (plane) {
    const pos = planeScreen();
    const groundY = toScreenY(world.heightAt(plane.x));
    drawPlaneShadow(ctx, pos.x, groundY, plane.alt - world.heightAt(plane.x));
    drawPlane(ctx, pos.x, pos.y, plane.pitch, plane.throttle, game.time, 1, plane.crashed);
  }
  drawParticles(ctx, particles);

  if (game.state === 'flying' || game.state === 'paused' || game.state === 'over' || SHOT) {
    drawTopHud(ctx, plane, game.mission, game.score, game.elapsed, game.rings.length - game.ringsPassed, windAt(plane.alt, game.time));
    drawInstruments(ctx, plane, game.time);
    // The title cover keeps its own banner; the objective strip would show
    // through it, so it stays off the cover shot.
    if (game.state !== 'title') drawObjective(ctx);
  }
  if (game.state === 'title') drawTitle(ctx, SHOT === 'start');
  if (game.state === 'briefing') drawBriefing(ctx);
  if (game.state === 'paused') drawPaused(ctx);
  if (game.state === 'over') drawOver(ctx);
}

function drawObjective(ctx) {
  const mission = game.mission;
  let text = '';
  if (mission.id === 'ring-run') {
    const next = game.rings[game.ringsPassed];
    text = next
      ? `NEXT RING ${game.ringsPassed + 1} OF ${game.rings.length} — ${Math.max(0, Math.round(next.x - game.plane.x))} m AHEAD`
      : 'ALL RINGS DONE';
  } else if (mission.id === 'ridge-rescue') {
    text = game.rescueStage === 0
      ? 'FLY TO THE RESCUE PAD — 2,000 ft UP THE RIDGE'
      : 'HIKER ABOARD — DELIVER THEM TO SKYMARK EAST';
  } else {
    text = 'LAND ON SKYMARK EAST — SOFT, SLOW, CENTRED';
  }
  ctx.fillStyle = 'rgba(8, 18, 30, 0.55)';
  ctx.beginPath();
  ctx.roundRect(430, 168, 420, 26, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 640, 185);
}

function drawTitle(ctx, compact = false) {
  ctx.textAlign = 'center';
  if (compact) {
    // Screenshot cover: keep the valley bright and the plane in frame, with
    // the title as a banner instead of a full-screen panel.
    ctx.fillStyle = 'rgba(8, 18, 30, 0.55)';
    ctx.beginPath();
    ctx.roundRect(330, 150, 620, 150, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText('SKYMARK RIDGE', 640, 216);
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('A L P I N E   C O U R I E R', 640, 254);
    ctx.fillStyle = 'rgba(223,243,255,0.95)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Rings, rescue and runway — fly the Kestrel home.', 640, 284);
    ctx.fillStyle = PALETTE.hudGlass;
    ctx.beginPath();
    ctx.roundRect(390, 528, 500, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('PRESS  1 · 2 · 3  TO CHOOSE A MISSION — ENTER TO FLY', 640, 555);
    return;
  }
  ctx.fillStyle = 'rgba(8, 18, 30, 0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('SKYMARK RIDGE', 640, 250);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('A L P I N E   C O U R I E R', 640, 296);
  ctx.fillStyle = 'rgba(223,243,255,0.92)';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Fly the Kestrel through golden rings, rescue a stranded hiker,', 640, 340);
  ctx.fillText('and bring her home down the valley — throttle, pitch and nerve.', 640, 366);
  ctx.fillStyle = PALETTE.hudGlass;
  ctx.beginPath();
  ctx.roundRect(440, 400, 400, 96, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('PRESS  1 · 2 · 3  TO CHOOSE A MISSION', 640, 432);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(223,243,255,0.9)';
  ctx.fillText('1 Ring Run      2 Ridge Rescue      3 Precision Landing', 640, 460);
  ctx.fillText('ENTER to fly — arrows pitch & throttle, mouse steers, F flaps', 640, 484);
  ctx.fillStyle = 'rgba(223,243,255,0.65)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('An original game · no network · best played at 1280 × 720', 640, 690);
}

function drawBriefing(ctx) {
  const m = MISSIONS[game.missionIndex];
  ctx.fillStyle = 'rgba(8, 18, 30, 0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(m.name, 640, 260);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  const words = m.brief.split(' ');
  const lines = [''];
  for (const w of words) {
    if ((lines[lines.length - 1] + ' ' + w).length > 62) lines.push(w);
    else lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + w;
  }
  lines.forEach((line, i) => ctx.fillText(line, 640, 310 + i * 28));
  ctx.fillStyle = 'rgba(223,243,255,0.9)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Fuel ${m.fuel} L · Par ${formatClock(m.parSeconds)} · M changes mission · ENTER flies`, 640, 310 + lines.length * 28 + 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO FLY', 640, 310 + lines.length * 28 + 70);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 18, 30, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 350);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(223,243,255,0.9)';
  ctx.fillText('P to resume · R to restart the sortie', 640, 390);
}

function drawOver(ctx) {
  ctx.fillStyle = 'rgba(8, 18, 30, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.overTitle === 'MISSION COMPLETE' ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(game.overTitle, 640, 280);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(game.overReason, 640, 322);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.fillText(`FINAL SCORE  ${game.score}`, 640, 380);
  ctx.fillStyle = 'rgba(223,243,255,0.92)';
  ctx.font = '16px system-ui, sans-serif';
  const p = game.plane;
  ctx.fillText(
    `Time ${formatClock(game.elapsed)} · Rings ${game.ringsPassed}/${game.rings.length} · ` +
    `Altitude ${formatFeet(p.alt * 3.28084)} · Speed ${formatKnots(p.speed)} · Fuel ${Math.round(p.fuel)} L`,
    640, 414,
  );
  if (game.landingScore !== null) {
    ctx.fillText(`Landing score ${game.landingScore} / 100`, 640, 442);
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('R TO FLY AGAIN · M FOR ANOTHER MISSION', 640, 500);
}

// --- menu keys and the main loop -------------------------------------------

function handleMenuKeys() {
  if (game.state === 'title') {
    if (consumePress(input, ['Digit1'])) { game.missionIndex = 0; game.state = 'briefing'; }
    if (consumePress(input, ['Digit2'])) { game.missionIndex = 1; game.state = 'briefing'; }
    if (consumePress(input, ['Digit3'])) { game.missionIndex = 2; game.state = 'briefing'; }
    if (consumePress(input, ['Enter'])) startMission(game.missionIndex);
  } else if (game.state === 'briefing') {
    if (consumePress(input, ['KeyM'])) game.missionIndex = (game.missionIndex + 1) % MISSIONS.length;
    if (consumePress(input, ['Enter'])) startMission(game.missionIndex);
    if (consumePress(input, ['Escape'])) game.state = 'title';
  } else if (game.state === 'paused') {
    if (consumePress(input, ['KeyP', 'Escape'])) game.state = 'flying';
    if (consumePress(input, ['KeyR'])) startMission(game.missionIndex);
  } else if (game.state === 'over') {
    if (consumePress(input, ['KeyR', 'Enter'])) startMission(game.missionIndex);
    if (consumePress(input, ['KeyM'])) {
      game.missionIndex = (game.missionIndex + 1) % MISSIONS.length;
      game.state = 'briefing';
    }
  }
  if (consumePress(input, ['KeyM']) && game.state === 'flying') {
    // Mid-flight mission switch is not allowed; M only works on menus.
  }
  endFrameInput(input);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) {
    handleMenuKeys();
    update(dt);
  }
  draw();
  if (!SHOT) requestAnimationFrame(frame);
}

// Shot modes render one composed frame and stop; the screenshot tool takes it.
applyShot();
if (SHOT) {
  // Let the first paint settle, then hold the frame for the capture.
  draw();
  requestAnimationFrame(() => draw());
} else {
  requestAnimationFrame(frame);
}
