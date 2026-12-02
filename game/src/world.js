// Pure simulation for Lumen Moth: no canvas, no DOM, no audio.
// Every pool is allocated once in createWorld(), so step() allocates nothing
// per frame. step(dt, input, harmless) advances one fixed 1/60 s tick and
// returns bit flags for the gameplay events of that tick.
import {
  FIELD,
  LIVES,
  MOTH,
  POOL,
  POWERUP,
  SCORING,
  SPORE,
  THORN_PATCH,
  WAVE,
  WAVE_TABLE,
  WISP,
} from './config.js';

export const KIND_THORN = 0;
export const KIND_DART = 1;
export const KIND_SPLITTER = 2;
export const KIND_SPLINTER = 3;
export const KIND_BRAMBLE = 4;

export const POWER_NONE = 0;
export const POWER_SPREAD = 1;
export const POWER_SHIELD = 2;
export const POWER_SLOW = 3;

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_SPORE = 4;
export const EVENT_RISK = 8;
export const EVENT_GRAZE = 16;
export const EVENT_HIT = 32;
export const EVENT_SHIELD = 64;
export const EVENT_CLEAR = 128;
export const EVENT_POWER = 256;
export const EVENT_OVER = 512;

export const INK_GOLD = 0;
export const INK_TEAL = 1;
export const INK_PINK = 2;
export const INK_RISK = 3;
export const INK_VIOLET = 4;
export const INK_BLUE = 5;
export const INK_WHITE = 6;

const STATS = [WISP.thorn, WISP.dart, WISP.splitter, WISP.splinter, WISP.bramble];
const PATTERNS = ['ring', 'pincer', 'line', 'spiral'];
const MAX_QUEUE = 40;

// Popup text per combo level, prebuilt so popups never allocate strings.
const KILL_TEXT = ['', '+25', '+50', '+75', '+100', '+125'];
const SPORE_TEXT = ['', '+10', '+20', '+30', '+40', '+50'];
const RISK_TEXT = ['', '+30 RISK', '+60 RISK', '+90 RISK', '+120 RISK', '+150 RISK'];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const trail = [];
  for (let i = 0; i < MOTH.trailLength; i += 1) trail.push({ x: 0, y: 0, on: false });

  const moth = {
    x: FIELD.width / 2, y: FIELD.height / 2 + 20,
    vx: 0, vy: 0, angle: -Math.PI / 2, wing: 0,
    radius: MOTH.radius, cooldown: 0, invulnerable: 0,
    shield: false, flash: 0, trail, trailClock: 0,
    aimX: FIELD.width * 0.65, aimY: FIELD.height * 0.5,
  };

  const shots = [];
  for (let i = 0; i < POOL.shots; i += 1) {
    shots.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: MOTH.shotLife, wide: false });
  }
  const wisps = [];
  for (let i = 0; i < POOL.wisps; i += 1) {
    wisps.push({
      on: false, kind: KIND_THORN, x: 0, y: 0, vx: 0, vy: 0,
      radius: 16, hp: 1, maxHp: 1, speed: 100, phase: 0, flash: 0,
      grazeClock: 0, inside: false,
      dartMode: 0, dartClock: 0, dartX: 1, dartY: 0, patchClock: 0,
    });
  }
  const patches = [];
  for (let i = 0; i < POOL.patches; i += 1) {
    patches.push({ on: false, x: 0, y: 0, radius: THORN_PATCH.radius, life: 0, max: THORN_PATCH.lifetime });
  }
  const spores = [];
  for (let i = 0; i < POOL.spores; i += 1) {
    spores.push({ on: false, x: 0, y: 0, radius: SPORE.radius, risk: false, life: 0, max: SPORE.lifetime, phase: 0 });
  }
  const drops = [];
  for (let i = 0; i < POOL.drops; i += 1) {
    drops.push({ on: false, kind: POWER_SPREAD, x: 0, y: 0, life: 0, max: POWERUP.lifetime, phase: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) {
    particles.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, max: 0.4, ink: INK_GOLD, ring: false });
  }
  const popups = [];
  for (let i = 0; i < POOL.popups; i += 1) {
    popups.push({ on: false, x: 0, y: 0, vy: -42, life: 0, max: 0.85, text: '', ink: INK_GOLD });
  }
  const fireflies = [];
  for (let i = 0; i < POOL.fireflies; i += 1) {
    fireflies.push({
      x: random() * FIELD.width, y: random() * FIELD.height,
      vx: (random() - 0.5) * 24, vy: (random() - 0.5) * 18,
      phase: random() * Math.PI * 2, size: 1.6 + random() * 2.2,
      teal: random() < 0.42,
    });
  }
  const queue = [];
  for (let i = 0; i < MAX_QUEUE; i += 1) queue.push({ kind: KIND_THORN, x: 0, y: 0, delay: 0 });

  const state = {
    moth, shots, wisps, patches, spores, drops, particles, popups, fireflies,
    score: 0, lives: LIVES, wave: 1, pattern: 'ring', waveLeft: 0,
    queueLen: 0, queueAt: 0, spawnClock: 0,
    bannerTimer: 0, bannerWave: 0, bannerBonus: 0,
    combo: 1, chain: 0, comboClock: 0,
    timedPower: POWER_NONE, powerClock: 0, powerMax: 1,
    cause: '', elapsed: 0, shake: 0, sporeClock: 0,
    titleSeeded: false,
  };

  function speedGain() {
    return Math.min(WAVE.maxSpeedGain, 1 + (state.wave - 1) * WAVE.speedPerWave);
  }

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].on) return pool[i];
    return null;
  }

  function liveCount(pool) {
    let n = 0;
    for (let i = 0; i < pool.length; i += 1) if (pool[i].on) n += 1;
    return n;
  }

  function burstParticle(x, y, vx, vy, size, life, ink, ring) {
    const p = free(particles);
    if (p === null) return;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.size = size; p.life = life; p.max = life; p.ink = ink; p.ring = ring;
  }

  function burst(x, y, n, slow, fast, ink, ringSize) {
    if (ringSize > 0) burstParticle(x, y, 0, 0, ringSize, 0.34, ink, true);
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n + (random() - 0.5) * 0.45;
      const sp = slow + random() * (fast - slow);
      burstParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 2.5 + random() * 3.2, 0.32 + random() * 0.28, ink, false);
    }
  }

  function popup(x, y, text, ink) {
    const p = free(popups);
    if (p === null) return;
    p.on = true;
    p.x = clamp(x, 64, FIELD.width - 64);
    p.y = clamp(y, FIELD.top + 18, FIELD.bottom - 16);
    p.vy = -44; p.life = 0.85; p.max = 0.85; p.text = text; p.ink = ink;
  }

  function addChain() {
    state.chain += 1;
    state.comboClock = SCORING.comboWindow;
    let level = 1;
    const steps = SCORING.comboSteps;
    for (let i = 1; i < steps.length; i += 1) {
      if (state.chain >= steps[i]) level = i + 1;
    }
    state.combo = Math.min(SCORING.maxCombo, level);
  }

  function spawnWisp(kind, x, y, inside) {
    const w = free(wisps);
    if (w === null) return null;
    const s = STATS[kind];
    w.on = true; w.kind = kind; w.x = x; w.y = y; w.vx = 0; w.vy = 0;
    w.radius = s.radius; w.hp = s.hp; w.maxHp = s.hp;
    w.speed = s.speed * speedGain();
    w.phase = random() * Math.PI * 2; w.flash = 0; w.grazeClock = 0;
    w.inside = inside; w.dartMode = 0; w.dartClock = 0.65 + random() * 0.55;
    w.dartX = 1; w.dartY = 0;
    w.patchClock = THORN_PATCH.dropEvery * (0.6 + random() * 0.5);
    return w;
  }

  function placeSpore(x, y, risk) {
    const s = free(spores);
    if (s === null) return null;
    s.on = true;
    s.x = clamp(x, FIELD.left + 26, FIELD.right - 26);
    s.y = clamp(y, FIELD.top + 26, FIELD.bottom - 26);
    s.radius = SPORE.radius; s.risk = risk;
    s.life = SPORE.lifetime; s.max = SPORE.lifetime;
    s.phase = random() * Math.PI * 2;
    return s;
  }

  function spawnSpore(allowRisk) {
    if (liveCount(spores) >= SPORE.maxCount) return;
    // A risk spore blooms near a wisp already inside the garden: worth 3x.
    if (allowRisk && random() < SPORE.riskChance) {
      let chosen = null;
      let seen = 0;
      for (let i = 0; i < wisps.length; i += 1) {
        const w = wisps[i];
        if (!w.on || !w.inside) continue;
        seen += 1;
        if (random() * seen < 1) chosen = w;
      }
      if (chosen !== null) {
        const a = random() * Math.PI * 2;
        const d = SPORE.riskNear + random() * (SPORE.riskFar - SPORE.riskNear);
        const rx = clamp(chosen.x + Math.cos(a) * d, FIELD.left + 34, FIELD.right - 34);
        const ry = clamp(chosen.y + Math.sin(a) * d, FIELD.top + 34, FIELD.bottom - 34);
        if (Math.hypot(rx - moth.x, ry - moth.y) > 80) {
          placeSpore(rx, ry, true);
          return;
        }
      }
    }
    // Ordinary starspore, somewhere open and not on top of the moth.
    for (let tries = 0; tries < 6; tries += 1) {
      const sx = FIELD.left + 60 + random() * (FIELD.right - FIELD.left - 120);
      const sy = FIELD.top + 48 + random() * (FIELD.bottom - FIELD.top - 96);
      if (Math.hypot(sx - moth.x, sy - moth.y) > 95 || tries === 5) {
        placeSpore(sx, sy, false);
        return;
      }
    }
  }

  function spawnDrop(x, y) {
    if (liveCount(drops) >= 3) return;
    const d = free(drops);
    if (d === null) return;
    const roll = random();
    d.on = true;
    d.kind = roll < 0.38 ? POWER_SPREAD : roll < 0.7 ? POWER_SHIELD : POWER_SLOW;
    d.x = clamp(x, FIELD.left + 36, FIELD.right - 36);
    d.y = clamp(y, FIELD.top + 36, FIELD.bottom - 36);
    d.life = POWERUP.lifetime; d.max = POWERUP.lifetime;
    d.phase = random() * Math.PI * 2;
  }

  function spawnPatch(x, y) {
    const t = free(patches);
    if (t === null) return;
    t.on = true;
    t.x = clamp(x, FIELD.left + 14, FIELD.right - 14);
    t.y = clamp(y, FIELD.top + 14, FIELD.bottom - 14);
    t.radius = THORN_PATCH.radius;
    t.life = THORN_PATCH.lifetime; t.max = THORN_PATCH.lifetime;
  }

  function fireShot(angle, wide) {
    const p = free(shots);
    if (p === null) return;
    p.on = true;
    p.x = moth.x + Math.cos(angle) * (moth.radius + 6);
    p.y = moth.y + Math.sin(angle) * (moth.radius + 6);
    p.vx = Math.cos(angle) * MOTH.shotSpeed;
    p.vy = Math.sin(angle) * MOTH.shotSpeed;
    p.life = MOTH.shotLife; p.max = MOTH.shotLife; p.wide = wide;
  }

  /** A point just outside the garden edge in the given direction. */
  function edgePoint(angle) {
    const cx = FIELD.width / 2;
    const cy = (FIELD.top + FIELD.bottom) / 2;
    const rx = FIELD.width / 2 + 22;
    const ry = (FIELD.bottom - FIELD.top) / 2 + 28;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const k = 1 / Math.max(Math.abs(cos), Math.abs(sin), 0.001);
    return {
      x: clamp(cx + cos * rx * Math.min(k, 1.35), -26, FIELD.width + 26),
      y: clamp(cy + sin * ry * Math.min(k, 1.35), FIELD.top - 24, FIELD.height + 24),
    };
  }

  function waveRecipe(n) {
    if (n <= WAVE_TABLE.length) return WAVE_TABLE[n - 1];
    const extra = n - WAVE_TABLE.length;
    return {
      pattern: PATTERNS[(n - 1) % PATTERNS.length],
      counts: {
        thorn: Math.min(8, 4 + Math.floor(extra * 0.7)),
        dart: Math.min(6, 3 + Math.floor(extra * 0.55)),
        splitter: Math.min(5, 3 + Math.floor(extra * 0.4)),
        bramble: Math.min(4, 2 + Math.floor(extra * 0.35)),
      },
    };
  }

  function beginWave(n) {
    const recipe = waveRecipe(n);
    state.wave = n;
    state.pattern = recipe.pattern;
    state.queueLen = 0;
    state.queueAt = 0;
    state.spawnClock = 0.25;

    // Interleave the kinds so a mixed wave feels mixed from the first second.
    let thorn = recipe.counts.thorn;
    let dart = recipe.counts.dart;
    let split = recipe.counts.splitter;
    let bramble = recipe.counts.bramble;
    const total = Math.min(MAX_QUEUE, thorn + dart + split + bramble);

    for (let i = 0; i < total; i += 1) {
      let kind = KIND_THORN;
      if (i % 4 === 3 && bramble > 0) { kind = KIND_BRAMBLE; bramble -= 1; }
      else if (i % 3 === 2 && split > 0) { kind = KIND_SPLITTER; split -= 1; }
      else if (i % 2 === 1 && dart > 0) { kind = KIND_DART; dart -= 1; }
      else if (thorn > 0) { kind = KIND_THORN; thorn -= 1; }
      else if (dart > 0) { kind = KIND_DART; dart -= 1; }
      else if (split > 0) { kind = KIND_SPLITTER; split -= 1; }
      else if (bramble > 0) { kind = KIND_BRAMBLE; bramble -= 1; }

      const slot = queue[state.queueLen];
      slot.kind = kind;
      if (recipe.pattern === 'ring') {
        const pt = edgePoint((Math.PI * 2 * i) / total - Math.PI / 2);
        slot.x = pt.x; slot.y = pt.y;
        slot.delay = i === 0 ? 0.12 : 0.16;
      } else if (recipe.pattern === 'pincer') {
        const leftSide = i % 2 === 0;
        const row = Math.floor(i / 2);
        const rows = Math.max(1, Math.ceil(total / 2));
        const t = rows === 1 ? 0.5 : row / (rows - 1);
        slot.x = leftSide ? -20 : FIELD.width + 20;
        slot.y = FIELD.top + 44 + t * (FIELD.bottom - FIELD.top - 88);
        slot.delay = leftSide ? 0.24 : 0.06;
      } else if (recipe.pattern === 'line') {
        const topEdge = i % 2 === 0;
        const col = Math.floor(i / 2);
        const cols = Math.max(1, Math.ceil(total / 2));
        const t = cols === 1 ? 0.5 : col / (cols - 1);
        slot.x = FIELD.left + 80 + t * (FIELD.right - FIELD.left - 160);
        slot.y = topEdge ? FIELD.top - 20 : FIELD.height + 20;
        slot.delay = 0.22;
      } else {
        // Spiral: walk clockwise around the garden rim.
        const pt = edgePoint(i * 0.78 - Math.PI / 4);
        slot.x = pt.x; slot.y = pt.y;
        slot.delay = WAVE.spawnGap;
      }
      state.queueLen += 1;
    }
    state.waveLeft = state.queueLen;
  }

  function hurtMoth(cause) {
    if (moth.invulnerable > 0) return 0;
    if (moth.shield) {
      moth.shield = false;
      moth.invulnerable = MOTH.shieldInvulnerable;
      state.shake = 7;
      burst(moth.x, moth.y, 16, 80, 210, INK_TEAL, 46);
      popup(moth.x, moth.y - 22, 'SHIELD BROKEN', INK_TEAL);
      return EVENT_SHIELD;
    }
    state.lives = Math.max(0, state.lives - 1);
    state.cause = cause;
    moth.invulnerable = MOTH.invulnerable;
    moth.flash = 0.28;
    state.shake = 12;
    burst(moth.x, moth.y, 20, 75, 220, INK_PINK, 48);
    if (state.lives === 0) return EVENT_HIT | EVENT_OVER;
    return EVENT_HIT;
  }

  function killWisp(w) {
    w.on = false;
    addChain();
    state.score += SCORING.wispKill * state.combo;
    const ink = w.kind === KIND_SPLITTER ? INK_VIOLET : w.kind === KIND_DART ? INK_RISK : INK_PINK;
    burst(w.x, w.y, w.kind === KIND_BRAMBLE ? 18 : 12, 55, 195, ink, w.radius + 14);
    popup(w.x, w.y - 12, KILL_TEXT[state.combo], INK_GOLD);
    // A Splitter bursts into two fast Splinters that chase the moth.
    if (w.kind === KIND_SPLITTER) {
      for (let side = -1; side <= 1; side += 2) {
        const a = Math.atan2(moth.y - w.y, moth.x - w.x) + side * 0.95;
        const sx = clamp(w.x + Math.cos(a) * 20, FIELD.left + 12, FIELD.right - 12);
        const sy = clamp(w.y + Math.sin(a) * 20, FIELD.top + 12, FIELD.bottom - 12);
        spawnWisp(KIND_SPLINTER, sx, sy, true);
      }
    }
    // A killed wisp sometimes drops a rare garden power-up.
    if (random() < POWERUP.dropChance) spawnDrop(w.x, w.y);
  }

  function driftFireflies(dt) {
    for (let i = 0; i < fireflies.length; i += 1) {
      const f = fireflies[i];
      f.phase += dt * 1.9;
      f.x += (f.vx + Math.sin(f.phase * 0.7) * 9) * dt;
      f.y += (f.vy + Math.cos(f.phase * 0.5) * 7) * dt;
      if (f.x < -12) f.x = FIELD.width + 12;
      else if (f.x > FIELD.width + 12) f.x = -12;
      if (f.y < -12) f.y = FIELD.height + 12;
      else if (f.y > FIELD.height + 12) f.y = -12;
    }
  }

  function ageParticles(dt) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      if (!p.ring) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.94; p.vy *= 0.94;
      }
    }
    for (let i = 0; i < popups.length; i += 1) {
      const p = popups[i];
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.y += p.vy * dt;
      p.vy *= 0.95;
    }
  }

  function pushTrail(dt) {
    moth.trailClock -= dt;
    if (moth.trailClock > 0) return;
    moth.trailClock = 0.025;
    for (let i = trail.length - 1; i > 0; i -= 1) {
      trail[i].x = trail[i - 1].x;
      trail[i].y = trail[i - 1].y;
      trail[i].on = trail[i - 1].on;
    }
    trail[0].x = moth.x; trail[0].y = moth.y; trail[0].on = true;
  }

  /** Title-screen garden: a few spores and wisps drifting, moth circling. */
  function seedTitleScene() {
    if (state.titleSeeded) return;
    state.titleSeeded = true;
    for (let i = 0; i < spores.length; i += 1) spores[i].on = false;
    placeSpore(175, 225, false);
    placeSpore(210, 485, true);
    placeSpore(1105, 235, false);
    placeSpore(1070, 500, true);
    placeSpore(640, 108, false);
    placeSpore(640, 646, false);
    spawnWisp(KIND_THORN, 120, 355, true);
    spawnWisp(KIND_THORN, 1160, 370, true);
    spawnWisp(KIND_DART, 1085, 165, true);
    spawnWisp(KIND_SPLITTER, 185, 585, true);
  }

  function reset() {
    moth.x = FIELD.width / 2;
    moth.y = FIELD.height / 2 + 24;
    moth.vx = 0; moth.vy = 0;
    moth.angle = -Math.PI / 2; moth.wing = 0;
    moth.cooldown = 0; moth.invulnerable = 0;
    moth.shield = false; moth.flash = 0; moth.trailClock = 0;
    moth.aimX = FIELD.width * 0.68; moth.aimY = FIELD.height * 0.45;
    for (let i = 0; i < trail.length; i += 1) {
      trail[i].on = false; trail[i].x = moth.x; trail[i].y = moth.y;
    }
    for (let i = 0; i < shots.length; i += 1) shots[i].on = false;
    for (let i = 0; i < wisps.length; i += 1) wisps[i].on = false;
    for (let i = 0; i < patches.length; i += 1) patches[i].on = false;
    for (let i = 0; i < spores.length; i += 1) spores[i].on = false;
    for (let i = 0; i < drops.length; i += 1) drops[i].on = false;
    for (let i = 0; i < particles.length; i += 1) particles[i].on = false;
    for (let i = 0; i < popups.length; i += 1) popups[i].on = false;

    state.score = 0; state.lives = LIVES; state.wave = 1;
    state.bannerTimer = 0; state.bannerWave = 0; state.bannerBonus = 0;
    state.combo = 1; state.chain = 0; state.comboClock = 0;
    state.timedPower = POWER_NONE; state.powerClock = 0; state.powerMax = 1;
    state.cause = ''; state.elapsed = 0; state.shake = 0;
    state.sporeClock = 1.2; state.titleSeeded = false;

    beginWave(1);
    for (let i = 0; i < 3; i += 1) spawnSpore(false);
  }

  /**
   * Advance one fixed step `dt`. `input` is { moveX, moveY, aimX, aimY, fire }
   * (null on the title screen). `harmless` runs the living title garden:
   * no scoring, no damage, the moth just circles.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    moth.wing += dt * 26;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
    if (moth.flash > 0) moth.flash = Math.max(0, moth.flash - dt);
    driftFireflies(dt);
    ageParticles(dt);

    if (harmless) {
      seedTitleScene();
      const t = state.elapsed * 0.55;
      const tx = FIELD.width / 2 + Math.cos(t) * 475;
      const ty = FIELD.height / 2 + Math.sin(t) * 235;
      moth.vx = (tx - moth.x) * 3.8;
      moth.vy = (ty - moth.y) * 3.8;
      moth.x += moth.vx * dt;
      moth.y += moth.vy * dt;
      moth.angle = Math.atan2(moth.vy, moth.vx);
      pushTrail(dt);
      for (let i = 0; i < spores.length; i += 1) {
        if (spores[i].on) spores[i].phase += dt * 3;
      }
      for (let i = 0; i < wisps.length; i += 1) {
        const w = wisps[i];
        if (!w.on) continue;
        w.phase += dt * 2.2;
        w.x += Math.cos(w.phase * 0.5 + i) * 28 * dt;
        w.y += Math.sin(w.phase * 0.6 + i) * 22 * dt;
        w.x = clamp(w.x, FIELD.left + 30, FIELD.right - 30);
        w.y = clamp(w.y, FIELD.top + 30, FIELD.bottom - 30);
      }
      return 0;
    }

    // 1. Move and aim. Velocity is set directly: same-frame response.
    const mx = input ? input.moveX : 0;
    const my = input ? input.moveY : 0;
    moth.vx = mx * MOTH.speed;
    moth.vy = my * MOTH.speed;
    moth.x = clamp(moth.x + moth.vx * dt, FIELD.left, FIELD.right);
    moth.y = clamp(moth.y + moth.vy * dt, FIELD.top, FIELD.bottom);
    if (input) {
      moth.aimX = input.aimX;
      moth.aimY = input.aimY;
    }
    const ax = moth.aimX - moth.x;
    const ay = moth.aimY - moth.y;
    if (ax * ax + ay * ay > 4) moth.angle = Math.atan2(ay, ax);
    pushTrail(dt);

    // Golden pollen sparkles while the moth flies.
    if ((mx !== 0 || my !== 0) && random() < 0.35) {
      burstParticle(
        moth.x - Math.cos(moth.angle) * 10 + (random() - 0.5) * 10,
        moth.y - Math.sin(moth.angle) * 10 + (random() - 0.5) * 10,
        -moth.vx * 0.14 + (random() - 0.5) * 24,
        -moth.vy * 0.14 + (random() - 0.5) * 24,
        2.1, 0.32, random() < 0.7 ? INK_GOLD : INK_TEAL, false,
      );
    }
    if (moth.invulnerable > 0) moth.invulnerable = Math.max(0, moth.invulnerable - dt);

    // 2. Combo and timed power-up clocks.
    if (state.comboClock > 0) {
      state.comboClock -= dt;
      if (state.comboClock <= 0) {
        state.comboClock = 0; state.chain = 0; state.combo = 1;
      }
    }
    if (state.timedPower !== POWER_NONE) {
      state.powerClock -= dt;
      if (state.powerClock <= 0) {
        state.timedPower = POWER_NONE; state.powerClock = 0;
      }
    }

    // 3. Fire light-shots toward the cursor.
    if (moth.cooldown > 0) moth.cooldown = Math.max(0, moth.cooldown - dt);
    if (input && input.fire && moth.cooldown <= 0) {
      if (state.timedPower === POWER_SPREAD) {
        fireShot(moth.angle - MOTH.spreadAngle, true);
        fireShot(moth.angle, true);
        fireShot(moth.angle + MOTH.spreadAngle, true);
      } else {
        fireShot(moth.angle, false);
      }
      moth.cooldown = MOTH.fireInterval;
      events |= EVENT_SHOOT;
    }

    // 4. Wave banner countdown, then feed the spawn queue in.
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) {
        state.bannerTimer = 0;
        beginWave(state.wave + 1);
      }
    } else if (state.queueAt < state.queueLen) {
      if (liveCount(wisps) < WAVE.maxWispsOnScreen) {
        state.spawnClock -= dt;
        if (state.spawnClock <= 0) {
          const slot = queue[state.queueAt];
          spawnWisp(slot.kind, slot.x, slot.y, false);
          state.queueAt += 1;
          state.spawnClock = state.queueAt < state.queueLen ? queue[state.queueAt].delay : 0;
        }
      }
    }

    // 5. Starspores keep blooming while the garden is sparse.
    state.sporeClock -= dt;
    const sporeCount = liveCount(spores);
    if (state.sporeClock <= 0 || sporeCount < SPORE.minCount) {
      if (sporeCount < SPORE.maxCount) spawnSpore(true);
      state.sporeClock = SPORE.spawnEvery;
    }

    // 6. Shots fly, and kill the first wisp each one touches.
    for (let i = 0; i < shots.length; i += 1) {
      const p = shots[i];
      if (!p.on) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0 || p.x < -16 || p.x > FIELD.width + 16 || p.y < FIELD.hudHeight - 12 || p.y > FIELD.height + 16) {
        p.on = false;
        continue;
      }
      for (let j = 0; j < wisps.length; j += 1) {
        const w = wisps[j];
        if (!w.on) continue;
        const dx = p.x - w.x;
        const dy = p.y - w.y;
        const r = w.radius + MOTH.shotRadius;
        if (dx * dx + dy * dy <= r * r) {
          p.on = false;
          w.hp -= 1;
          w.flash = 0.14;
          burst(p.x, p.y, 5, 45, 130, INK_GOLD, 0);
          if (w.hp <= 0) {
            killWisp(w);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }

    // 7. Wisps move, graze, and collide with the moth.
    const slow = state.timedPower === POWER_SLOW ? POWERUP.slowFactor : 1;
    let wispsAlive = 0;
    for (let i = 0; i < wisps.length; i += 1) {
      const w = wisps[i];
      if (!w.on) continue;
      wispsAlive += 1;
      w.phase += dt * 4.5;
      if (w.flash > 0) w.flash = Math.max(0, w.flash - dt);
      if (w.grazeClock > 0) w.grazeClock = Math.max(0, w.grazeClock - dt);

      const dx = moth.x - w.x;
      const dy = moth.y - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;

      if (w.kind === KIND_DART) {
        if (w.dartMode === 0) {
          // Stalk the moth until the lunge timer is ready and it is close.
          w.vx = ux * w.speed * slow;
          w.vy = uy * w.speed * slow;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
          w.dartClock -= dt * slow;
          if (w.inside && w.dartClock <= 0 && dist < WISP.dart.triggerRange) {
            w.dartMode = 1;
            w.dartClock = WISP.dart.telegraph;
            w.dartX = ux; w.dartY = uy;
            w.vx = 0; w.vy = 0;
          }
        } else if (w.dartMode === 1) {
          // Telegraph flash: the lunge direction is locked in now.
          w.dartClock -= dt * slow;
          if (w.dartClock <= 0) {
            w.dartMode = 2;
            w.dartClock = WISP.dart.lungeTime;
          }
        } else {
          // Straight fast lunge; stop at the garden wall or when time is up.
          const lunge = WISP.dart.lungeSpeed * speedGain() * slow;
          w.vx = w.dartX * lunge;
          w.vy = w.dartY * lunge;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
          w.dartClock -= dt;
          if (
            w.x <= FIELD.left + 8 || w.x >= FIELD.right - 8 ||
            w.y <= FIELD.top + 8 || w.y >= FIELD.bottom - 8 ||
            w.dartClock <= 0
          ) {
            w.dartMode = 0;
            w.dartClock = WISP.dart.cooldown;
          }
        }
      } else {
        // Thorn, Splitter, Splinter and Bramble steer at the moth, wobbling.
        const wob = w.kind === KIND_SPLINTER ? Math.sin(w.phase * 2.2) * 0.28 : Math.sin(w.phase * 0.8) * 0.08;
        const c = Math.cos(wob);
        const s = Math.sin(wob);
        const sx = ux * c - uy * s;
        const sy = ux * s + uy * c;
        w.vx = sx * w.speed * slow;
        w.vy = sy * w.speed * slow;
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        // A Bramble sows a fading thorn patch behind it while inside.
        if (w.kind === KIND_BRAMBLE && w.inside) {
          w.patchClock -= dt * slow;
          if (w.patchClock <= 0) {
            w.patchClock = THORN_PATCH.dropEvery;
            spawnPatch(w.x - ux * 14, w.y - uy * 14);
          }
        }
      }

      // Wisps enter once and stay inside the garden after that.
      if (!w.inside) {
        if (w.x >= FIELD.left + 4 && w.x <= FIELD.right - 4 && w.y >= FIELD.top + 4 && w.y <= FIELD.bottom - 4) {
          w.inside = true;
        }
      } else {
        w.x = clamp(w.x, FIELD.left + 4, FIELD.right - 4);
        w.y = clamp(w.y, FIELD.top + 4, FIELD.bottom - 4);
      }

      // Touching a wisp hurts; a near miss is a graze worth points.
      const mx2 = w.x - moth.x;
      const my2 = w.y - moth.y;
      const md = Math.hypot(mx2, my2);
      const touch = moth.radius + w.radius - 3;
      if (md < touch) {
        const hit = hurtMoth(STATS[w.kind].cause);
        if (hit !== 0) {
          events |= hit;
          // Shove the wisp off the moth so it cannot sit on top of it.
          const push = md > 0.1 ? 38 / md : 0;
          w.x = clamp(w.x + mx2 * push, FIELD.left + 6, FIELD.right - 6);
          w.y = clamp(w.y + my2 * push, FIELD.top + 6, FIELD.bottom - 6);
          if (hit & EVENT_OVER) return events;
        }
      } else if (moth.invulnerable === 0 && w.grazeClock <= 0 && md < moth.radius + w.radius + MOTH.grazeDistance) {
        w.grazeClock = MOTH.grazeCooldown;
        state.score += SCORING.graze;
        state.comboClock = Math.min(SCORING.comboWindow, state.comboClock + SCORING.grazeComboBoost);
        burst((moth.x + w.x) * 0.5, (moth.y + w.y) * 0.5, 7, 35, 115, INK_TEAL, 20);
        popup(moth.x, moth.y - 24, '+5 GRAZE', INK_TEAL);
        events |= EVENT_GRAZE;
      }
    }

    // 8. Thorn patches fade, and hurt on touch.
    for (let i = 0; i < patches.length; i += 1) {
      const t = patches[i];
      if (!t.on) continue;
      t.life -= dt;
      if (t.life <= 0) { t.on = false; continue; }
      const dx = t.x - moth.x;
      const dy = t.y - moth.y;
      const r = moth.radius + t.radius - 3;
      if (dx * dx + dy * dy < r * r) {
        const hit = hurtMoth(WISP.bramble.cause);
        if (hit !== 0) {
          t.on = false;
          events |= hit;
          if (hit & EVENT_OVER) return events;
        }
      }
    }

    // 9. Spores drift, fade, and pay out when the moth gathers them.
    for (let i = 0; i < spores.length; i += 1) {
      const s = spores[i];
      if (!s.on) continue;
      s.phase += dt * 4.2;
      s.life -= dt;
      if (s.life <= 0) { s.on = false; continue; }
      const dx = s.x - moth.x;
      const dy = s.y - moth.y;
      if (dx * dx + dy * dy <= SPORE.pickupRadius * SPORE.pickupRadius) {
        s.on = false;
        addChain();
        const base = s.risk ? SCORING.riskSpore : SCORING.spore;
        state.score += base * state.combo;
        burst(s.x, s.y, s.risk ? 14 : 9, 45, 155, s.risk ? INK_RISK : INK_GOLD, s.risk ? 28 : 18);
        popup(s.x, s.y - 10, s.risk ? RISK_TEXT[state.combo] : SPORE_TEXT[state.combo], s.risk ? INK_RISK : INK_GOLD);
        events |= s.risk ? EVENT_RISK : EVENT_SPORE;
      }
    }

    // 10. Power-up drops: fly over one to take it.
    for (let i = 0; i < drops.length; i += 1) {
      const d = drops[i];
      if (!d.on) continue;
      d.phase += dt * 3.8;
      d.life -= dt;
      if (d.life <= 0) { d.on = false; continue; }
      const dx = d.x - moth.x;
      const dy = d.y - moth.y;
      if (dx * dx + dy * dy <= POWERUP.pickupRadius * POWERUP.pickupRadius) {
        d.on = false;
        if (d.kind === POWER_SPREAD) {
          state.timedPower = POWER_SPREAD;
          state.powerClock = POWERUP.spreadSeconds;
          state.powerMax = POWERUP.spreadSeconds;
          burst(d.x, d.y, 16, 60, 175, INK_GOLD, 34);
          popup(d.x, d.y - 16, 'SPREAD BLOOM!', INK_GOLD);
        } else if (d.kind === POWER_SHIELD) {
          moth.shield = true;
          burst(d.x, d.y, 16, 60, 175, INK_TEAL, 34);
          popup(d.x, d.y - 16, 'LANTERN SHIELD!', INK_TEAL);
        } else {
          state.timedPower = POWER_SLOW;
          state.powerClock = POWERUP.slowSeconds;
          state.powerMax = POWERUP.slowSeconds;
          burst(d.x, d.y, 16, 60, 175, INK_BLUE, 34);
          popup(d.x, d.y - 16, 'SLOW DEW!', INK_BLUE);
        }
        events |= EVENT_POWER;
      }
    }

    // 11. Wave clear: queue empty, garden empty, banner up, bonus paid.
    const queued = state.queueLen - state.queueAt;
    if (state.bannerTimer <= 0 && state.queueAt >= state.queueLen && wispsAlive === 0) {
      const bonus = SCORING.waveBonus * state.wave;
      state.score += bonus;
      state.bannerWave = state.wave;
      state.bannerBonus = bonus;
      state.bannerTimer = WAVE.bannerSeconds;
      const n = SPORE.burstMin + Math.floor(random() * (SPORE.burstMax - SPORE.burstMin + 1));
      for (let k = 0; k < n; k += 1) spawnSpore(false);
      events |= EVENT_CLEAR;
    }
    // Keep the HUD's remaining count honest for the renderer.
    state.waveLeft = wispsAlive + queued;

    return events;
  }

  reset();
  return { state, reset, step };
}
