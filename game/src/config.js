// Lumen Moth — every tuning number, wave recipe and colour in one place.
// The garden is a fixed 1280x720 logical field. The renderer scales it to
// fit the window, so no rule below ever depends on the screen size.

export const FIELD = {
  width: 1280,
  height: 720,
  hudHeight: 68,
  left: 32,
  right: 1248,
  top: 76,
  bottom: 688,
};

/** Fixed simulation step, in seconds: 60 ticks a second on any display. */
export const STEP = 1 / 60;

/** Moth-lights the player starts with. */
export const LIVES = 3;

export const MOTH = {
  radius: 15,
  speed: 355,
  fireInterval: 0.16,
  shotSpeed: 760,
  shotRadius: 5.5,
  shotLife: 1.45,
  spreadAngle: 0.22,
  invulnerable: 1.5,
  shieldInvulnerable: 0.65,
  grazeDistance: 40,
  grazeCooldown: 0.85,
  trailLength: 16,
};

export const SCORING = {
  spore: 10,
  riskSpore: 30,
  wispKill: 25,
  graze: 5,
  waveBonus: 50,
  comboWindow: 4.0,
  grazeComboBoost: 0.75,
  maxCombo: 5,
  // Chain counts that lift the multiplier through x1, x2, x3, x4, x5.
  comboSteps: [0, 3, 7, 12, 18],
};

export const SPORE = {
  radius: 11,
  pickupRadius: 28,
  minCount: 3,
  maxCount: 7,
  spawnEvery: 2.35,
  riskChance: 0.42,
  riskNear: 68,
  riskFar: 128,
  burstMin: 3,
  burstMax: 5,
  lifetime: 16,
};

export const POWERUP = {
  dropChance: 0.15,
  radius: 16,
  pickupRadius: 34,
  lifetime: 11,
  spreadSeconds: 12,
  slowSeconds: 6,
  slowFactor: 0.5,
};

export const THORN_PATCH = {
  radius: 13,
  lifetime: 3.0,
  dropEvery: 0.58,
};

export const WAVE = {
  bannerSeconds: 1.5,
  maxWispsOnScreen: 14,
  spawnGap: 0.34,
  speedPerWave: 0.055,
  maxSpeedGain: 1.55,
};

/** Wisp kinds, introduced one per wave across waves 1-4, then mixed. */
export const WISP = {
  thorn: { hp: 1, radius: 16, speed: 118, cause: 'Caught by a Thorn Wisp' },
  dart: {
    hp: 1, radius: 14, speed: 145,
    lungeSpeed: 430, telegraph: 0.58, lungeTime: 0.52,
    cooldown: 1.45, triggerRange: 340,
    cause: 'Run down by a Dart',
  },
  splitter: { hp: 2, radius: 24, speed: 88, cause: 'Overwhelmed by Splinters' },
  splinter: { hp: 1, radius: 11, speed: 205, cause: 'Overwhelmed by Splinters' },
  bramble: { hp: 3, radius: 26, speed: 74, cause: 'Swallowed by the Bramble' },
};

/**
 * First five waves, so every wisp kind gets a readable debut and every spawn
 * formation (ring, pincer, line, spiral) shows up early. Past wave 5 the
 * recipe scales procedurally instead.
 */
export const WAVE_TABLE = [
  { pattern: 'ring', counts: { thorn: 6, dart: 0, splitter: 0, bramble: 0 } },
  { pattern: 'pincer', counts: { thorn: 5, dart: 3, splitter: 0, bramble: 0 } },
  { pattern: 'line', counts: { thorn: 4, dart: 3, splitter: 2, bramble: 0 } },
  { pattern: 'spiral', counts: { thorn: 3, dart: 3, splitter: 2, bramble: 2 } },
  { pattern: 'ring', counts: { thorn: 4, dart: 3, splitter: 3, bramble: 2 } },
];

/** Pool sizes: every entity is allocated once at boot, never per frame. */
export const POOL = {
  shots: 72,
  wisps: 36,
  patches: 56,
  spores: 24,
  drops: 10,
  particles: 220,
  popups: 28,
  fireflies: 42,
};

export const PALETTE = {
  backdrop: '#0b0820',
  indigo: '#14102e',
  indigoMid: '#1d1744',
  indigoLight: '#28205a',
  moss: '#17233f',
  teal: '#2dd4bf',
  tealDark: '#1b8a82',
  gold: '#f2c94c',
  goldBright: '#fff4b8',
  wispPink: '#e5538b',
  wispHot: '#ff7db3',
  dartRed: '#ff6b6b',
  dartWarn: '#ffd166',
  splitViolet: '#c060ff',
  brambleRed: '#d93870',
  riskOrange: '#ff7a59',
  slowBlue: '#60c8ff',
  panelBg: 'rgba(15, 11, 38, 0.88)',
  panelEdge: 'rgba(45, 212, 191, 0.45)',
  hudBar: 'rgba(12, 9, 32, 0.72)',
  text: '#f5f3ff',
  muted: '#a7a4cb',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-moth.best';
