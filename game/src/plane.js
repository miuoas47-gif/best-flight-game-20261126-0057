// The aircraft: "Kestrel", a little red-and-cream bush plane, drawn in canvas.
// One function draws it at a screen position, pitched and banked, with a
// spinning propeller, lit cockpit and blinking navigation lights.

import { PALETTE } from './config.js';

export function drawPlane(ctx, sx, sy, pitch, throttle, time, scale = 1, crashed = false) {
  ctx.save();
  ctx.translate(sx, sy);
  // Canvas rotation is clockwise-positive, but the flight model treats
  // positive pitch as nose-up, so the picture flips the sign.
  ctx.rotate(-pitch * 0.9);
  ctx.scale(scale, scale);
  if (crashed) ctx.rotate(0.35);

  const red = PALETTE.planeRed;
  const cream = PALETTE.planeCream;
  const dark = PALETTE.planeDark;

  // Ground shadow is drawn by the caller; here is the machine itself.

  // Tail: fin and stabiliser.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-58, -2);
  ctx.lineTo(-84, -34);
  ctx.lineTo(-70, -36);
  ctx.lineTo(-48, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-56, 2);
  ctx.lineTo(-92, 2);
  ctx.lineTo(-88, 10);
  ctx.lineTo(-52, 8);
  ctx.closePath();
  ctx.fill();

  // Fuselage: a long tapered body with a cream cheatline.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-72, -8);
  ctx.quadraticCurveTo(-30, -20, 34, -14);
  ctx.quadraticCurveTo(66, -10, 74, 0);
  ctx.quadraticCurveTo(66, 10, 34, 13);
  ctx.quadraticCurveTo(-30, 16, -72, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-70, 2);
  ctx.quadraticCurveTo(0, -2, 72, 1);
  ctx.lineTo(70, 7);
  ctx.quadraticCurveTo(0, 10, -70, 7);
  ctx.closePath();
  ctx.fill();

  // Cockpit canopy with the pilot inside, lit from within.
  const glass = ctx.createLinearGradient(6, -26, 40, -4);
  glass.addColorStop(0, '#bfe9ff');
  glass.addColorStop(0.6, '#5fa8d8');
  glass.addColorStop(1, '#2c6ea6');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(2, -12);
  ctx.quadraticCurveTo(14, -30, 34, -26);
  ctx.quadraticCurveTo(48, -22, 46, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#233040';
  ctx.beginPath();
  ctx.arc(26, -17, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath();
  ctx.arc(26, -22, 6, Math.PI, 0);
  ctx.fill();

  // High wing with a strut, and the wing's shadow line on the fuselage.
  ctx.fillStyle = '#b83524';
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.lineTo(6, -16);
  ctx.lineTo(10, -8);
  ctx.lineTo(-14, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(6, 8);
  ctx.stroke();

  // Registration and the little kestrel mark.
  ctx.fillStyle = dark;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-07', -38, 12);
  ctx.fillStyle = cream;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('KESTREL', -38, -14);

  // Landing gear: two wheels and a tail wheel.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 12);
  ctx.lineTo(24, 26);
  ctx.moveTo(-32, 12);
  ctx.lineTo(-36, 26);
  ctx.stroke();
  ctx.fillStyle = '#1c1f24';
  ctx.beginPath();
  ctx.arc(24, 29, 7, 0, Math.PI * 2);
  ctx.arc(-36, 29, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9aa4ae';
  ctx.beginPath();
  ctx.arc(24, 29, 2.5, 0, Math.PI * 2);
  ctx.arc(-36, 29, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Propeller: a faint blurred disc plus two blades that spin with the throttle.
  const spin = time * (4 + throttle * 0.35);
  ctx.fillStyle = 'rgba(40, 40, 48, 0.10)';
  ctx.beginPath();
  ctx.ellipse(76, 0, 6, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2b2f36';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const bx = Math.cos(spin) * 40;
  const by = Math.sin(spin) * 40;
  ctx.beginPath();
  ctx.moveTo(76 - bx, -by);
  ctx.lineTo(76 + bx, by);
  ctx.stroke();
  ctx.fillStyle = '#e8b23a';
  ctx.beginPath();
  ctx.arc(76, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: red on the left wingtip, green on the right, white
  // on the tail — the tail strobe blinks twice a second.
  const strobe = (time % 1) < 0.12;
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-16, -14, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#35e08a';
  ctx.beginPath();
  ctx.arc(8, -14, 3, 0, Math.PI * 2);
  ctx.fill();
  if (strobe) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-84, -32, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPlaneShadow(ctx, sx, groundY, altitudeAboveGround, scale = 1) {
  const h = Math.max(0, altitudeAboveGround);
  const alpha = Math.max(0, 0.32 - h * 0.00045);
  if (alpha <= 0.01) return;
  const w = 90 * scale * Math.max(0.5, 1 - h * 0.0004);
  ctx.fillStyle = `rgba(10, 25, 15, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(sx, groundY + 4, w, 10 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}
