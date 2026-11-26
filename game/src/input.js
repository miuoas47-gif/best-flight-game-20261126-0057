// Input for Skymark Ridge: keyboard, mouse steering and touch.
// The game reads a single frame of intent each tick: pitch and throttle
// deltas, brake, flaps, pause and the menu keys.

import { CONTROLS } from './config.js';

export function createInput() {
  return {
    keys: new Set(),
    pitchDelta: 0,
    throttleDelta: 0,
    brake: false,
    mouseSteer: null,
    mouseX: 0,
    mouseY: 0,
    pressed: new Set(), // keys pressed since the last frame was consumed
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseSteer = null;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 720;
    // Steering: hold the mouse button to steer toward the pointer's height.
    if (event.buttons & 1) {
      input.mouseSteer = ((360 - input.mouseY) / 360) * 0.9 - 0.45;
    }
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 720;
    input.mouseSteer = ((360 - input.mouseY) / 360) * 0.9 - 0.45;
  });
  window.addEventListener('mouseup', () => {
    input.mouseSteer = null;
  });
  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const t = event.touches[0];
    input.mouseY = ((t.clientY - rect.top) / rect.height) * 720;
    input.mouseSteer = ((360 - input.mouseY) / 360) * 0.9 - 0.45;
  }, { passive: false });
  canvas.addEventListener('touchend', () => {
    input.mouseSteer = null;
  });
}

export function pollInput(input) {
  const down = (codes) => codes.some((c) => input.keys.has(c));
  input.pitchDelta = (down(CONTROLS.pitchUp) ? 1 : 0) - (down(CONTROLS.pitchDown) ? 1 : 0);
  input.throttleDelta = (down(CONTROLS.throttleUp) ? 1 : 0) - (down(CONTROLS.throttleDown) ? 1 : 0);
  input.brake = down(CONTROLS.brake);
  return input;
}

export function consumePress(input, codes) {
  for (const code of codes) {
    if (input.pressed.has(code)) {
      input.pressed.delete(code);
      return code;
    }
  }
  return null;
}

export function endFrameInput(input) {
  input.pressed.clear();
}
