// render.js — everything the player sees: sunset sky, sea, islands,
// the seaplane, the HUD and the menus. Pure canvas 2D, no assets.

import { SEA_Y } from "./physics.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;
const HORIZON = 470; // screen y of the waterline when the camera is level

/** Camera: follows the plane with lookahead, lifts as the plane climbs. */
export function cameraFor(plane) {
  const camX = plane.x - 430;
  const camY = plane.y * 0.55;
  return { x: camX, y: camY };
}

function skyGradient(ctx, seaY) {
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(seaY, 120));
  g.addColorStop(0, "#1b1440");
  g.addColorStop(0.42, "#5b2a6e");
  g.addColorStop(0.72, "#c65a54");
  g.addColorStop(1, "#f2a35e");
  return g;
}

function drawSky(ctx, cam, t) {
  const seaY = -cam.y + HORIZON;
  ctx.fillStyle = skyGradient(ctx, seaY);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low sun with a warm halo, fixed in the sky's east.
  const sunX = VIEW_W * 0.72;
  const sunY = Math.min(seaY - 130, 250);
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, "rgba(255, 214, 130, 0.95)");
  halo.addColorStop(0.25, "rgba(255, 170, 90, 0.45)");
  halo.addColorStop(1, "rgba(255, 150, 80, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // A few high stars fading in at the top of the dusk sky.
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 24; i++) {
    const sx = (i * 977) % VIEW_W;
    const sy = (i * 173) % 120;
    const tw = 0.35 + 0.3 * Math.sin(t * 0.7 + i * 2.1);
    ctx.globalAlpha = tw * (sy < 90 ? 1 : 0.4);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawClouds(ctx, world, cam, t) {
  for (const c of world.clouds) {
    const sx = c.x - cam.x * c.depth;
    const sy = c.y - cam.y * 0.35 + HORIZON;
    if (sx < -260 || sx > VIEW_W + 260 || sy < -80 || sy > VIEW_H) continue;
    const wob = Math.sin(t * 0.3 + c.wobble) * 6;
    ctx.fillStyle = "rgba(255, 196, 170, 0.20)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + wob, 95 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 55 * c.s, sy + 6 + wob, 62 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(sx - 58 * c.s, sy + 8 + wob, 56 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 226, 200, 0.16)";
    ctx.beginPath();
    ctx.ellipse(sx, sy - 6 + wob, 70 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFarRidge(ctx, cam, t) {
  // A distant volcanic ridge, dark purple against the sunset.
  ctx.fillStyle = "#3a2350";
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  const base = -cam.y + HORIZON + 26;
  for (let sx = 0; sx <= VIEW_W; sx += 16) {
    const wx = sx + cam.x * 0.45;
    const h = 60 + 46 * Math.sin(wx * 0.0016 + 1.7) + 26 * Math.sin(wx * 0.004 + 0.4);
    ctx.lineTo(sx, base - h);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
  // A wisp of smoke from the far volcano, thin and drifting.
  const vx = 980 - cam.x * 0.45;
  if (vx > -40 && vx < VIEW_W + 40) {
    ctx.fillStyle = "rgba(200, 180, 200, 0.16)";
    for (let i = 0; i < 3; i++) {
      const py = base - 150 - i * 30 + Math.sin(t * 0.5 + i) * 4;
      ctx.beginPath();
      ctx.arc(vx + i * 18 - t * 3, py, 7 + i * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSea(ctx, cam, t) {
  const seaY = -cam.y + HORIZON;
  if (seaY >= VIEW_H) return;
  const g = ctx.createLinearGradient(0, seaY, 0, VIEW_H);
  g.addColorStop(0, "#e8825f");
  g.addColorStop(0.18, "#7d4a68");
  g.addColorStop(0.55, "#274b63");
  g.addColorStop(1, "#12283e");
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.max(seaY, 0), VIEW_W, VIEW_H - Math.max(seaY, 0));
  // Sun glitter: a shimmering path under the sun.
  const sunX = VIEW_W * 0.72;
  ctx.fillStyle = "rgba(255, 205, 130, 0.30)";
  for (let i = 0; i < 26; i++) {
    const yy = seaY + 12 + i * ((VIEW_H - seaY) / 26);
    const w = 26 + i * 5 + Math.sin(t * 2 + i * 1.3) * 12;
    const xx = sunX + Math.sin(t * 1.1 + i * 2.7) * (8 + i * 1.5);
    ctx.fillRect(xx - w / 2, yy, w, 2.5);
  }
  // Rolling wave lines.
  ctx.strokeStyle = "rgba(190, 230, 255, 0.20)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 5; row++) {
    const yy = seaY + 26 + row * 44;
    if (yy > VIEW_H) break;
    ctx.beginPath();
    for (let sx = 0; sx <= VIEW_W; sx += 24) {
      const wx = sx + cam.x;
      const y = yy + Math.sin(wx * 0.02 + t * 1.4 + row * 1.8) * 3.5;
      if (sx === 0) ctx.moveTo(sx, y);
      else ctx.lineTo(sx, y);
    }
    ctx.stroke();
  }
}

function drawPalm(ctx, sx, sy, s, lean) {
  ctx.strokeStyle = "#5a3a26";
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(sx + 8 * s * lean, sy - 26 * s, sx + 16 * s * lean, sy - 42 * s);
  ctx.stroke();
  ctx.strokeStyle = "#2f7d4f";
  ctx.lineWidth = 4 * s;
  const topX = sx + 16 * s * lean;
  const topY = sy - 42 * s;
  for (let i = 0; i < 6; i++) {
    const a = (-0.15 - i * 0.42) * Math.PI + (lean > 0 ? 0.25 : -0.1);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * 22 * s,
      topY + Math.sin(a) * 14 * s - 4,
      topX + Math.cos(a) * 34 * s,
      topY + Math.sin(a) * 20 * s + 12 * s
    );
    ctx.stroke();
  }
  ctx.fillStyle = "#8a5a2e";
  ctx.beginPath();
  ctx.arc(topX - 3, topY + 3, 3.4 * s, 0, Math.PI * 2);
  ctx.arc(topX + 4, topY + 4, 3 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawIslands(ctx, world, cam) {
  for (const isl of world.islands) {
    const x0 = isl.x0 - cam.x;
    const x1 = isl.x1 - cam.x;
    if (x1 < -80 || x0 > VIEW_W + 80 || isl.peak === 0) {
      if (isl.home) drawDock(ctx, isl, cam);
      continue;
    }
    // Island body: green crown, sandy waterline.
    ctx.beginPath();
    ctx.moveTo(x0, -cam.y + HORIZON);
    for (let wx = isl.x0; wx <= isl.x1; wx += 12) {
      const h = world.groundHeight(wx);
      ctx.lineTo(wx - cam.x, -h - cam.y + HORIZON);
    }
    ctx.lineTo(x1, -cam.y + HORIZON);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -isl.peak - cam.y + HORIZON, 0, -cam.y + HORIZON);
    g.addColorStop(0, "#3f9e57");
    g.addColorStop(0.6, "#2c7a44");
    g.addColorStop(0.88, "#c9a86a");
    g.addColorStop(1, "#8a6f45");
    ctx.fillStyle = g;
    ctx.fill();
    // Palms along the ridge.
    for (let i = 0; i < isl.palms; i++) {
      const px = isl.x0 + ((i + 0.7) / (isl.palms + 0.4)) * (isl.x1 - isl.x0);
      const h = world.groundHeight(px);
      drawPalm(ctx, px - cam.x, -h - cam.y + HORIZON + 2, 0.9, i % 2 === 0 ? 1 : -1);
    }
    // A tiny hut on the bigger islands.
    if (isl.peak > 180) {
      const hx = isl.x0 + (isl.x1 - isl.x0) * 0.62 - cam.x;
      const hy = -world.groundHeight(isl.x0 + (isl.x1 - isl.x0) * 0.62) - cam.y + HORIZON;
      ctx.fillStyle = "#7a4a2c";
      ctx.fillRect(hx - 14, hy - 20, 28, 20);
      ctx.fillStyle = "#c96f3f";
      ctx.beginPath();
      ctx.moveTo(hx - 18, hy - 20);
      ctx.lineTo(hx, hy - 34);
      ctx.lineTo(hx + 18, hy - 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffd98a";
      ctx.fillRect(hx - 4, hy - 12, 8, 8);
    }
    drawDock(ctx, isl, cam);
  }
}

function drawDock(ctx, isl, cam) {
  const dx = isl.dock - cam.x;
  const dy = -cam.y + HORIZON;
  if (dx < -160 || dx > VIEW_W + 160) return;
  // Wooden jetty out into the lagoon, with a windsock and a fuel drum.
  ctx.fillStyle = "#8a5f38";
  ctx.fillRect(dx - 70, dy - 10, 140, 9);
  ctx.fillStyle = "#6e4a2a";
  for (let i = 0; i < 5; i++) ctx.fillRect(dx - 66 + i * 32, dy - 2, 5, 22);
  ctx.fillStyle = "#a9743f";
  ctx.fillRect(dx + 52, dy - 34, 4, 26);
  ctx.fillStyle = "#e86a4a";
  ctx.beginPath();
  ctx.moveTo(dx + 56, dy - 34);
  ctx.lineTo(dx + 84, dy - 28);
  ctx.lineTo(dx + 56, dy - 22);
  ctx.closePath();
  ctx.fill();
  // Fuel drums at the home dock.
  if (isl.home) {
    ctx.fillStyle = "#c23b2e";
    ctx.fillRect(dx - 96, dy - 24, 16, 24);
    ctx.fillStyle = "#e8e0c8";
    ctx.fillRect(dx - 96, dy - 16, 16, 4);
    ctx.fillStyle = "#2e6db4";
    ctx.fillRect(dx - 76, dy - 24, 16, 24);
  }
  // A mooring buoy bobbing beside the dock.
  ctx.fillStyle = "#e8a13c";
  ctx.beginPath();
  ctx.arc(dx + 108, dy + 8, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawRings(ctx, rings, cam, t) {
  for (const ring of rings) {
    const sx = ring.x - cam.x;
    const sy = ring.y - cam.y + HORIZON;
    if (sx < -90 || sx > VIEW_W + 90) continue;
    const pulse = 1 + 0.06 * Math.sin(t * 3 + ring.x * 0.01);
    const r = ring.r * pulse;
    ctx.save();
    if (ring.passed) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = "#9fe8a8";
    } else {
      ctx.shadowColor = "#ffb84d";
      ctx.shadowBlur = 22;
      ctx.strokeStyle = "#ffd166";
    }
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring.passed ? "#cfe8c8" : "#fff3d0";
    ctx.beginPath();
    ctx.arc(sx, sy, r - 7, 0, Math.PI * 2);
    ctx.stroke();
    // Chevron pointing the way through.
    ctx.fillStyle = ring.passed ? "#cfe8c8" : "#ffe9a8";
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy - 14);
    ctx.lineTo(sx + 12, sy);
    ctx.lineTo(sx - 8, sy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawBirds(ctx, world, cam, t) {
  ctx.strokeStyle = "rgba(40, 20, 50, 0.85)";
  ctx.lineWidth = 2;
  for (const b of world.birds) {
    const sx = b.x + t * b.speed - cam.x * 0.9;
    const sy = b.y - cam.y * 0.4 + HORIZON + Math.sin(t * 1.3 + b.phase) * 8;
    if (sx < -30 || sx > VIEW_W + 30) continue;
    const flap = Math.sin(t * 9 + b.phase) * 6;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy - flap);
    ctx.quadraticCurveTo(sx, sy + 3, sx + 9, sy - flap);
    ctx.stroke();
  }
}

function drawPlane(ctx, plane, cam, t) {
  const sx = plane.x - cam.x;
  const sy = plane.y - cam.y + HORIZON;
  const bob = plane.airborne ? Math.sin(t * 2.2) * 1.5 : 0;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate((-plane.pitch * Math.PI) / 180);
  // Prop blur disc, then the blades at this instant's angle.
  const propA = t * 42;
  ctx.fillStyle = "rgba(220, 230, 255, 0.20)";
  ctx.beginPath();
  ctx.ellipse(46, -4, 5, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30, 30, 40, 0.75)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(46 - Math.sin(propA) * 24, -4 - Math.cos(propA) * 24);
  ctx.lineTo(46 + Math.sin(propA) * 24, -4 + Math.cos(propA) * 24);
  ctx.stroke();
  // Floats (pontoons) with struts.
  ctx.fillStyle = "#c94f38";
  ctx.beginPath();
  ctx.roundRect(-26, 16, 62, 9, 4);
  ctx.fill();
  ctx.fillStyle = "#8a2f22";
  ctx.fillRect(-14, 8, 4, 9);
  ctx.fillRect(14, 8, 4, 9);
  // Fuselage: sunset-red with a cream cheatline.
  const body = ctx.createLinearGradient(0, -22, 0, 10);
  body.addColorStop(0, "#e8703f");
  body.addColorStop(0.55, "#d94f30");
  body.addColorStop(1, "#a83222");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-42, -2);
  ctx.quadraticCurveTo(-40, -18, -12, -20);
  ctx.lineTo(26, -18);
  ctx.quadraticCurveTo(46, -14, 48, -4);
  ctx.quadraticCurveTo(40, 6, 18, 8);
  ctx.lineTo(-30, 8);
  ctx.quadraticCurveTo(-44, 6, -42, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.fillRect(-30, -8, 62, 4);
  // Cabin windows, warm and lit.
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.roundRect(-8, -17, 14, 9, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(10, -17, 12, 9, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(60, 30, 20, 0.5)";
  ctx.fillRect(-8, -17, 14, 3);
  ctx.fillRect(10, -17, 12, 3);
  // High wing and tail.
  ctx.fillStyle = "#f2e3c2";
  ctx.beginPath();
  ctx.moveTo(-18, -20);
  ctx.lineTo(6, -20);
  ctx.lineTo(14, -30);
  ctx.lineTo(-8, -30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#d94f30";
  ctx.beginPath();
  ctx.moveTo(-42, -4);
  ctx.lineTo(-50, -26);
  ctx.lineTo(-40, -26);
  ctx.lineTo(-32, -6);
  ctx.closePath();
  ctx.fill();
  // Navigation lights: red port, green starboard, blinking.
  const blink = Math.sin(t * 6) > 0;
  if (blink) {
    ctx.fillStyle = "#ff4d4d";
    ctx.beginPath();
    ctx.arc(-40, -24, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4dff88";
    ctx.beginPath();
    ctx.arc(46, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Spray and wake while on the water at speed.
  if (plane.onWater && Math.abs(plane.vx) > 30) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
    for (let i = 0; i < 8; i++) {
      const px = sx - 30 - i * 9 - Math.random() * 4;
      const py = sy + 22 + Math.sin(i * 2.1 + t * 6) * 4;
      ctx.beginPath();
      ctx.arc(px, py, 3 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, particles, cam) {
  for (const p of particles) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y + HORIZON;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * (p.type === "smoke" ? 0.5 : 0.8);
    ctx.fillStyle = p.type === "smoke" ? "#5a5a5a" : p.type === "spray" ? "#ffffff" : "#ffd166";
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- the HUD

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(12, 10, 32, 0.62)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * Math.max(0, Math.min(1, frac))), h, 4);
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 6, y + h - 4);
}

function drawHud(ctx, game) {
  const { plane, mission, hud } = game;
  ctx.textBaseline = "alphabetic";
  // Left instrument cluster: altitude, speed, heading, climb.
  panel(ctx, 14, 14, 250, 96);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "left";
  ctx.fillText("ALT", 26, 34);
  ctx.fillText("SPD", 26, 58);
  ctx.fillText("HDG", 26, 82);
  ctx.fillText("VSI", 150, 82);
  ctx.fillStyle = "#fff3d0";
  ctx.font = "bold 20px monospace";
  ctx.fillText(`${Math.round(hud.altitudeFt)}`, 70, 36);
  ctx.fillText(`${Math.round(hud.speedKt)}`, 70, 60);
  ctx.fillText(`${String(Math.round(plane.heading)).padStart(3, "0")}°`, 70, 84);
  ctx.font = "bold 14px monospace";
  const vsi = Math.round(-plane.vy * 60);
  ctx.fillStyle = vsi >= 0 ? "#9fe8a8" : "#ff9d7a";
  ctx.fillText(`${vsi >= 0 ? "+" : ""}${vsi} fpm`, 186, 84);
  ctx.fillStyle = "#ffd166";
  ctx.font = "11px monospace";
  ctx.fillText("ft", 128, 36);
  ctx.fillText("kt", 128, 60);
  // Compass strip under the cluster.
  ctx.fillStyle = "rgba(12, 10, 32, 0.62)";
  ctx.beginPath();
  ctx.roundRect(14, 116, 250, 26, 8);
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "center";
  const marks = [["N", 0], ["E", 90], ["S", 180], ["W", 270]];
  for (let deg = 0; deg < 360; deg += 30) {
    const d = ((deg - plane.heading + 540) % 360) - 180;
    if (Math.abs(d) > 70) continue;
    const cx = 139 + d * 1.5;
    ctx.fillStyle = "rgba(255, 233, 196, 0.55)";
    ctx.fillRect(cx, 122, 1, deg % 90 === 0 ? 6 : 3);
  }
  for (const [label, deg] of marks) {
    let d = ((deg - plane.heading + 540) % 360) - 180;
    if (Math.abs(d) > 70) continue;
    const cx = 139 + d * 1.5;
    ctx.fillStyle = "#ffe9c4";
    ctx.fillText(label, cx, 134);
  }
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(138, 116, 2, 26);

  // Right cluster: fuel, damage, score, time.
  panel(ctx, VIEW_W - 264, 14, 250, 96);
  ctx.textAlign = "left";
  bar(ctx, VIEW_W - 252, 26, 226, 16, plane.fuel / 100, plane.fuel < 25 ? "#ff5d4d" : "#4dd07a", `FUEL ${Math.round(plane.fuel)}%`);
  bar(ctx, VIEW_W - 252, 50, 226, 16, 1 - plane.damage / 100, plane.damage > 60 ? "#ff5d4d" : "#e8a13c", `HULL ${100 - Math.round(plane.damage)}%`);
  ctx.fillStyle = "#fff3d0";
  ctx.font = "bold 20px monospace";
  ctx.fillText(`SCORE ${mission.score}`, VIEW_W - 252, 94);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 13px monospace";
  const mm = String(Math.floor(mission.elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(mission.elapsed % 60)).padStart(2, "0");
  const tag = mission.mission.id === "mail" ? "MAIL" : mission.mission.id === "rescue" ? "RESCUE" : "RACE";
  ctx.fillText(`${mm}:${ss}  ·  ${tag}`, VIEW_W - 252, 112);

  // Objective line, top centre.
  ctx.textAlign = "center";
  ctx.font = "bold 14px monospace";
  ctx.fillStyle = "rgba(12, 10, 32, 0.62)";
  const obj = game.objective;
  const ow = ctx.measureText(obj).width + 28;
  ctx.beginPath();
  ctx.roundRect((VIEW_W - ow) / 2, 14, ow, 28, 8);
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.fillText(obj, VIEW_W / 2, 33);

  // Bottom instrument strip: throttle, flaps, artificial horizon.
  panel(ctx, 14, VIEW_H - 64, 300, 50);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "left";
  ctx.fillText("THR", 26, VIEW_H - 40);
  bar(ctx, 66, VIEW_H - 50, 150, 12, plane.throttle, "#4dd0e8", "");
  ctx.fillText(plane.flaps ? "FLAPS DOWN" : "FLAPS UP  [F]", 226, VIEW_H - 40);
  // Artificial horizon.
  const hx = VIEW_W / 2;
  const hy = VIEW_H - 39;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, 24, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#2a4d7a";
  ctx.fillRect(hx - 24, hy - 24, 48, 24);
  ctx.fillStyle = "#c96f3f";
  ctx.fillRect(hx - 24, hy, 48, 24);
  ctx.translate(hx, hy);
  ctx.rotate((-plane.pitch * Math.PI) / 180);
  ctx.strokeStyle = "#fff3d0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(hx - 5, hy - 2);
  ctx.lineTo(hx + 5, hy - 2);
  ctx.lineTo(hx, hy + 3);
  ctx.closePath();
  ctx.fill();

  // Stall warning, flashing.
  if (hud.stall && Math.sin(game.time * 10) > 0) {
    ctx.fillStyle = "#ff5d4d";
    ctx.font = "bold 26px monospace";
    ctx.textAlign = "center";
    ctx.fillText("⚠ STALL — LOWER THE NOSE, ADD POWER", VIEW_W / 2, 180);
  }

  // Toasts: recent events, fading.
  ctx.textAlign = "center";
  let ty = 210;
  for (const toast of game.toasts) {
    ctx.globalAlpha = Math.min(1, toast.life / 1.2);
    ctx.font = "bold 20px monospace";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(toast.text, VIEW_W / 2, ty);
    ty += 28;
  }
  ctx.globalAlpha = 1;

  // Low-fuel hint.
  if (plane.fuel < 25 && plane.fuel > 0) {
    ctx.fillStyle = Math.sin(game.time * 8) > 0 ? "#ff9d7a" : "#ffd166";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText("LOW FUEL — LAND AT A DOCK TO REFUEL", VIEW_W / 2, VIEW_H - 78);
  }
}

// ---------------------------------------------------------------- menus

function drawTitle(ctx, game) {
  ctx.fillStyle = "rgba(10, 8, 28, 0.45)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 64px Georgia, serif";
  ctx.fillText("EMBER ISLES", VIEW_W / 2, 118);
  ctx.fillStyle = "#fff3d0";
  ctx.font = "italic 24px Georgia, serif";
  ctx.fillText("— Seaplane Mail Run —", VIEW_W / 2, 152);
  ctx.font = "15px monospace";
  ctx.fillStyle = "#ffe9c4";
  ctx.fillText("Fly the sunset chain. Mind your fuel, mind your floats, and bring the mail home.", VIEW_W / 2, 184);

  game.menuRects = [];
  const cardW = 360;
  const cardH = 150;
  const gap = 28;
  const total = cardW * 3 + gap * 2;
  let cx = (VIEW_W - total) / 2;
  game.missions.forEach((m, i) => {
    const x = cx;
    const y = 224;
    ctx.fillStyle = "rgba(12, 10, 32, 0.78)";
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = i === game.menuIndex ? "#ffd166" : "rgba(255, 209, 102, 0.35)";
    ctx.lineWidth = i === game.menuIndex ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`[${i + 1}]  ${m.name.toUpperCase()}`, VIEW_W / 2 - total / 2 + cardW / 2 + i * (cardW + gap), y + 30);
    ctx.fillStyle = "#fff3d0";
    ctx.font = "13px monospace";
    ctx.textAlign = "left";
    wrapText(ctx, m.blurb, x + 18, y + 56, cardW - 36, 18);
    ctx.fillStyle = "#9fe8a8";
    ctx.font = "bold 12px monospace";
    ctx.fillText(`PAR ${Math.floor(m.parSeconds / 60)}:${String(m.parSeconds % 60).padStart(2, "0")}`, x + 18, y + cardH - 14);
    ctx.textAlign = "center";
    game.menuRects.push({ x, y, w: cardW, h: cardH, index: i });
    cx += cardW + gap;
  });

  ctx.fillStyle = "#ffe9c4";
  ctx.font = "13px monospace";
  ctx.fillText("↑ / ↓  throttle (hold ↓ at idle to reverse-taxi on the water)      ← / →  pitch (hold ← at speed to rotate off the water)      F  flaps", VIEW_W / 2, 428);
  ctx.fillText("SPACE  drop parcel      P  pause      M  mute      R  restart", VIEW_W / 2, 452);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 15px monospace";
  ctx.fillText("Click a mission, or press 1, 2 or 3", VIEW_W / 2, 492);
  ctx.fillStyle = "rgba(255, 233, 196, 0.6)";
  ctx.font = "11px monospace";
  ctx.fillText("An original game built for make.fun's “Make the best flight game” bounty · no network, no assets, all code and art drawn here", VIEW_W / 2, 690);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawEndPanel(ctx, game, title, color) {
  ctx.fillStyle = "rgba(10, 8, 28, 0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620;
  const h = 380;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.font = "bold 40px Georgia, serif";
  ctx.fillText(title, VIEW_W / 2, y + 62);
  ctx.fillStyle = "#fff3d0";
  ctx.font = "15px monospace";
  ctx.fillText(game.mission.endReason, VIEW_W / 2, y + 96);
  const mm = String(Math.floor(game.mission.elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(game.mission.elapsed % 60)).padStart(2, "0");
  const rows = [
    ["SCORE", `${game.mission.score}`],
    ["TIME", `${mm}:${ss}  (par ${Math.floor(game.mission.mission.parSeconds / 60)}:${String(game.mission.mission.parSeconds % 60).padStart(2, "0")})`],
    ["RINGS", `${game.mission.ringsPassed} / ${game.mission.ringsTotal}`],
    ["DELIVERIES", `${game.mission.delivered} / ${game.mission.targets.length}`],
    ["LANDINGS", `${game.mission.landings}${game.mission.bestLanding !== null ? `  ·  gentlest ${game.mission.bestLanding.toFixed(1)} ft/s` : ""}`],
    ["MEDAL", game.medal],
  ];
  ctx.textAlign = "left";
  let ry = y + 140;
  for (const [k, v] of rows) {
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 14px monospace";
    ctx.fillText(k, x + 60, ry);
    ctx.fillStyle = "#fff3d0";
    ctx.fillText(v, x + 220, ry);
    ry += 30;
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 16px monospace";
  ctx.fillText("Press R to fly again, or T for the mission list", VIEW_W / 2, y + h - 24);
}

/** Render one frame of whatever state the game is in. */
export function render(ctx, game) {
  const { plane, world, mission, time } = game;
  const cam = cameraFor(plane);
  drawSky(ctx, cam, time);
  drawClouds(ctx, world, cam, time);
  drawFarRidge(ctx, cam, time);
  drawSea(ctx, cam, time);
  drawIslands(ctx, world, cam);
  drawBirds(ctx, world, cam, time);
  if (mission) drawRings(ctx, mission.rings, cam, time);
  drawParticles(ctx, game.particles, cam);
  drawPlane(ctx, plane, cam, time);

  if (game.state === "title") {
    drawTitle(ctx, game);
  } else if (game.state === "paused") {
    drawHud(ctx, game);
    ctx.fillStyle = "rgba(10, 8, 28, 0.5)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 44px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = "#fff3d0";
    ctx.font = "15px monospace";
    ctx.fillText("Press P to keep flying · R to restart · T for the mission list", VIEW_W / 2, VIEW_H / 2 + 26);
  } else if (game.state === "complete") {
    drawHud(ctx, game);
    drawEndPanel(ctx, game, game.medal === "—" ? "MISSION COMPLETE" : `${game.medal} — MISSION COMPLETE`, "#9fe8a8");
  } else if (game.state === "wrecked") {
    drawHud(ctx, game);
    drawEndPanel(ctx, game, "DITCHED!", "#ff5d4d");
  } else {
    drawHud(ctx, game);
  }
}
