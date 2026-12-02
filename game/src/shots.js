// Deterministic screenshot scenes behind ?shot=start|play|wave|end.
// Each scene plays the real rules forward from a fresh world, steered by a
// simple autopilot (keep clear of wisps and thorn patches, shoot the nearest
// threat, gather spores and chase power-ups), so every frame is what a real
// game looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import {
  EVENT_OVER,
  KIND_BRAMBLE,
  KIND_DART,
  KIND_SPLITTER,
  KIND_THORN,
  POWER_SPREAD,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_LIMIT = 75;
const WAVE_LIMIT = 180;
const END_LIMIT = 180;

function sceneCounts(state) {
  let wisps = 0;
  let thorns = 0;
  let darts = 0;
  let splitters = 0;
  let brambles = 0;
  for (let i = 0; i < state.wisps.length; i += 1) {
    const w = state.wisps[i];
    if (!w.on || !w.inside) continue;
    wisps += 1;
    if (w.kind === KIND_THORN) thorns += 1;
    else if (w.kind === KIND_DART) darts += 1;
    else if (w.kind === KIND_SPLITTER) splitters += 1;
    else if (w.kind === KIND_BRAMBLE) brambles += 1;
  }
  let spores = 0;
  for (let i = 0; i < state.spores.length; i += 1) if (state.spores[i].on) spores += 1;
  let shots = 0;
  for (let i = 0; i < state.shots.length; i += 1) if (state.shots[i].on) shots += 1;
  return { wisps, thorns, darts, splitters, brambles, spores, shots };
}

/**
 * Fill one autopilot frame into `out`.
 * `careful`: a wide evade radius keeps all three lives; a narrow one lets
 * late waves catch the moth, which is what the game-over scene needs.
 * `huntSpread`: chase Spread Bloom drops hard when they appear.
 */
function steer(state, out, careful, huntSpread) {
  const moth = state.moth;
  const evade = careful ? 205 : 68;
  const patchEvade = careful ? 115 : 40;

  let fx = 0;
  let fy = 0;

  // 1. Push away from wisps (and away from a Dart's lunge line, sideways).
  let nearest = null;
  let nearestDist = Infinity;
  for (let i = 0; i < state.wisps.length; i += 1) {
    const w = state.wisps[i];
    if (!w.on) continue;
    const dx = moth.x - w.x;
    const dy = moth.y - w.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = w;
    }
    const danger = evade + w.radius;
    if (dist < danger) {
      const weight = ((danger - dist) / danger) ** 2 * (careful ? 5.2 : 1.4);
      fx += (dx / dist) * weight;
      fy += (dy / dist) * weight;
      // A sideways bias makes the moth kite around a swarm instead of backing into a wall.
      fx += (-dy / dist) * weight * 0.35;
      fy += (dx / dist) * weight * 0.35;
    }
  }

  // 2. Push away from Bramble thorn patches.
  for (let i = 0; i < state.patches.length; i += 1) {
    const t = state.patches[i];
    if (!t.on) continue;
    const dx = moth.x - t.x;
    const dy = moth.y - t.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < patchEvade) {
      const weight = ((patchEvade - dist) / patchEvade) ** 2 * (careful ? 4.4 : 0.8);
      fx += (dx / dist) * weight;
      fy += (dy / dist) * weight;
    }
  }

  // 3. Soft push away from the garden walls so the moth never camps a corner.
  const margin = careful ? 120 : 65;
  if (moth.x - FIELD.left < margin) fx += ((margin - (moth.x - FIELD.left)) / margin) * 2.2;
  if (FIELD.right - moth.x < margin) fx -= ((margin - (FIELD.right - moth.x)) / margin) * 2.2;
  if (moth.y - FIELD.top < margin) fy += ((margin - (moth.y - FIELD.top)) / margin) * 2.2;
  if (FIELD.bottom - moth.y < margin) fy -= ((margin - (FIELD.bottom - moth.y)) / margin) * 2.2;

  // 4. Chase a power-up drop, else the nearest spore (risk spores first).
  let tx = FIELD.width * 0.5;
  let ty = (FIELD.top + FIELD.bottom) * 0.5;
  let seek = 0.65;
  let drop = null;
  let dropDist = Infinity;
  for (let i = 0; i < state.drops.length; i += 1) {
    const d = state.drops[i];
    if (!d.on) continue;
    if (huntSpread && state.timedPower === POWER_SPREAD && d.kind !== POWER_SPREAD) continue;
    const dist = Math.hypot(d.x - moth.x, d.y - moth.y);
    const priority = huntSpread && d.kind === POWER_SPREAD ? dist * 0.35 : dist;
    if (priority < dropDist) {
      dropDist = priority;
      drop = d;
    }
  }
  if (drop !== null) {
    tx = drop.x;
    ty = drop.y;
    seek = huntSpread && drop.kind === POWER_SPREAD ? 2.4 : 1.5;
  } else {
    let spore = null;
    let bestScore = Infinity;
    for (let i = 0; i < state.spores.length; i += 1) {
      const s = state.spores[i];
      if (!s.on) continue;
      const dist = Math.hypot(s.x - moth.x, s.y - moth.y);
      const score = s.risk ? dist * 0.78 : dist;
      if (score < bestScore) {
        bestScore = score;
        spore = s;
      }
    }
    if (spore !== null) {
      tx = spore.x;
      ty = spore.y;
      seek = 1.25;
    }
  }
  const tdx = tx - moth.x;
  const tdy = ty - moth.y;
  const td = Math.hypot(tdx, tdy) || 1;
  fx += (tdx / td) * seek;
  fy += (tdy / td) * seek;

  // Reckless mode, past wave 1: drift toward the nearest wisp as the combo
  // grows, so the moth eventually gets caught for the game-over scene.
  if (!careful && state.wave >= 2 && nearest !== null) {
    fx += ((nearest.x - moth.x) / nearestDist) * 1.15;
    fy += ((nearest.y - moth.y) / nearestDist) * 1.15;
  }

  const mag = Math.hypot(fx, fy);
  if (mag > 0.05) {
    out.moveX = fx / mag;
    out.moveY = fy / mag;
  } else {
    out.moveX = 0;
    out.moveY = 0;
  }

  // 5. Aim at the nearest wisp with a little velocity lead, and fire.
  if (nearest !== null) {
    const lead = Math.min(0.28, nearestDist / 760);
    out.aimX = nearest.x + nearest.vx * lead;
    out.aimY = nearest.y + nearest.vy * lead;
    out.fire = careful ? true : state.wave === 1 || nearestDist > 155;
  } else {
    out.aimX = FIELD.width * 0.65;
    out.aimY = FIELD.height * 0.48;
    out.fire = false;
  }
}

/**
 * Stage `world` to the named scene (start, play, wave or end; anything else
 * is start) and return the screen to draw and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const input = { moveX: 0, moveY: 0, aimX: FIELD.width * 0.65, aimY: FIELD.height * 0.5, fire: false };

  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    const steps = Math.round(START_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    const max = Math.round(PLAY_LIMIT / STEP);
    for (let i = 0; i < max; i += 1) {
      steer(world.state, input, true, false);
      if (world.step(STEP, input, false) & EVENT_OVER) break;
      const st = world.state;
      if (st.wave === 2 && st.bannerTimer === 0 && st.lives === 3 && st.score > 0 && st.combo >= 2) {
        const c = sceneCounts(st);
        if (c.wisps >= 4 && c.darts >= 1 && c.spores >= 2 && c.shots >= 2) break;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  if (name === 'wave') {
    const max = Math.round(WAVE_LIMIT / STEP);
    for (let i = 0; i < max; i += 1) {
      steer(world.state, input, true, true);
      if (world.step(STEP, input, false) & EVENT_OVER) break;
      const st = world.state;
      if (st.wave >= 4 && st.bannerTimer === 0 && st.combo >= 4 && st.timedPower === POWER_SPREAD) {
        const c = sceneCounts(st);
        if (c.brambles >= 1 && c.splitters >= 1 && c.wisps >= 5 && c.shots >= 3) break;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // `end`: a reckless pilot plays on and gets caught.
  const max = Math.round(END_LIMIT / STEP);
  for (let i = 0; i < max; i += 1) {
    steer(world.state, input, false, false);
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
