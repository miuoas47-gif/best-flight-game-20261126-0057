// Particles for Skymark Ridge: prop wash, exhaust puffs, crash smoke and
// sparks, and the confetti that rains on a completed mission. All of it is
// drawn in canvas and driven by the same clock as the game.

import { clamp } from './random.js';

export function createParticles() {
  return [];
}

export function spawnSmoke(particles, x, y, count, color = 'rgba(60,60,66,0.55)') {
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 30,
      y: y + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 40 - 20,
      vy: -20 - Math.random() * 30,
      life: 0,
      maxLife: 1.2 + Math.random() * 0.8,
      size: 8 + Math.random() * 14,
      color,
    });
  }
}

export function spawnSparks(particles, x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 160;
    particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: 0,
      maxLife: 0.4 + Math.random() * 0.4,
      size: 2 + Math.random() * 2,
      color: '#ffd76a',
    });
  }
}

export function spawnConfetti(particles, x, y, count) {
  const colors = ['#ffcf5c', '#7dffa8', '#7ec8ff', '#ff6b5e', '#f6ead2'];
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * 500,
      y: y - Math.random() * 80,
      vx: (Math.random() - 0.5) * 60,
      vy: 40 + Math.random() * 80,
      life: 0,
      maxLife: 2.5 + Math.random() * 1.5,
      size: 4 + Math.random() * 5,
      color: colors[i % colors.length],
      spin: Math.random() * Math.PI * 2,
    });
  }
}

export function spawnExhaust(particles, x, y, throttle) {
  if (throttle < 20 || Math.random() > 0.4) return;
  particles.push({
    kind: 'smoke',
    x,
    y,
    vx: -30 - Math.random() * 20,
    vy: -4 + Math.random() * 8,
    life: 0,
    maxLife: 0.5 + Math.random() * 0.3,
    size: 3 + Math.random() * 4,
    color: 'rgba(120,120,125,0.35)',
  });
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke') {
      p.vy -= 12 * dt;
      p.size += 14 * dt;
    }
    if (p.kind === 'spark') p.vy += 220 * dt;
    if (p.kind === 'confetti') {
      p.spin += dt * 6;
      p.vx += Math.sin(p.life * 5 + p.spin) * 20 * dt;
    }
  }
  if (particles.length > 400) particles.splice(0, particles.length - 400);
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const frac = clamp(1 - p.life / p.maxLife, 0, 1);
    if (p.kind === 'smoke') {
      ctx.globalAlpha = frac * 0.6;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.globalAlpha = frac;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else {
      ctx.globalAlpha = frac;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
