// Keyboard and mouse input, mapped into logical 1280x720 garden coordinates.
// Held controls (WASD/arrows, fire) are sampled every fixed step; one-shot
// actions (confirm, pause, mute, restart) are queued as bit flags, so a tap
// between two frames is never lost and never counted twice.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const UP_KEYS = new Set(['ArrowUp', 'KeyW']);
const DOWN_KEYS = new Set(['ArrowDown', 'KeyS']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);

export function createInput(canvas, view, onFirstGesture) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let spaceHeld = false;
  let mouseHeld = false;
  let aimX = FIELD.width * 0.65;
  let aimY = FIELD.height * 0.5;
  let queued = 0;
  let gestured = false;

  // One reused frame object, so sampling allocates nothing.
  const frame = { moveX: 0, moveY: 0, aimX, aimY, fire: false };

  function gesture() {
    if (!gestured) {
      gestured = true;
      if (onFirstGesture) onFirstGesture();
    }
  }

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleX;
    const fx = (px - view.x) / Math.max(0.0001, view.scale);
    const fy = (py - view.y) / Math.max(0.0001, view.scale);
    aimX = Math.max(0, Math.min(FIELD.width, fx));
    aimY = Math.max(0, Math.min(FIELD.height, fy));
  }

  function releaseAll() {
    left = false;
    right = false;
    up = false;
    down = false;
    spaceHeld = false;
    mouseHeld = false;
  }

  window.addEventListener('keydown', (event) => {
    gesture();
    const code = event.code;
    if (LEFT_KEYS.has(code)) left = true;
    else if (RIGHT_KEYS.has(code)) right = true;
    else if (UP_KEYS.has(code)) up = true;
    else if (DOWN_KEYS.has(code)) down = true;
    else if (code === 'Space') {
      spaceHeld = true;
      if (!event.repeat) queued |= ACTION_CONFIRM;
    } else if (code === 'Enter') {
      if (!event.repeat) queued |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(code)) {
      if (!event.repeat) queued |= ACTION_PAUSE;
    } else if (code === 'KeyM') {
      if (!event.repeat) queued |= ACTION_MUTE;
    } else if (code === 'KeyR') {
      if (!event.repeat) queued |= ACTION_RESTART;
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (LEFT_KEYS.has(code)) left = false;
    else if (RIGHT_KEYS.has(code)) right = false;
    else if (UP_KEYS.has(code)) up = false;
    else if (DOWN_KEYS.has(code)) down = false;
    else if (code === 'Space') spaceHeld = false;
  });

  window.addEventListener('blur', releaseAll);

  canvas.addEventListener('pointermove', trackPointer);

  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    trackPointer(event);
    if (event.button === 0) {
      mouseHeld = true;
      queued |= ACTION_CONFIRM;
    }
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouseHeld = false;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    /** Current held state: normalised move vector, aim point, fire held. */
    sample() {
      let mx = (right ? 1 : 0) - (left ? 1 : 0);
      let my = (down ? 1 : 0) - (up ? 1 : 0);
      if (mx !== 0 && my !== 0) {
        mx *= 0.70710678;
        my *= 0.70710678;
      }
      frame.moveX = mx;
      frame.moveY = my;
      frame.aimX = aimX;
      frame.aimY = aimY;
      frame.fire = spaceHeld || mouseHeld;
      return frame;
    },
    /** Drain the one-shot presses queued since the last frame. */
    takeActions() {
      const taken = queued;
      queued = 0;
      return taken;
    },
    clearHeld: releaseAll,
  };
}
