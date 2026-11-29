// Ember Clash — the whole game's numbers in one place.
//
// The arena is a fixed 1280x720 logical stage; the renderer scales it to fit
// the window, so nothing below depends on the screen size. All move timings
// are counted in frames at 60 frames a second.

export const STAGE = { width: 1280, height: 720, floorY: 622, wallLeft: 46, wallRight: 1234 };

/** One simulation step, in seconds: 60 ticks a second on any display. */
export const TICK = 1 / 60;

export const MATCH_RULES = {
  health: 100,
  meterMax: 100,
  specialCost: 50,
  roundSeconds: 60,
  winsNeeded: 2,
  /** How firmly two overlapping fighters push each other apart. */
  bodyPush: 30,
  /** Health a fighter slowly regains while the other is down? No: kept at 0. */
  roundIntroFrames: 100,
  roundEndFrames: 150,
};

export const MOTION = {
  gravity: 2600,
  jumpVelocity: 900,
  airDrift: 0.55,
  walkAccel: 5400,
  groundFriction: 4600,
};

/** Freeze frames and shake on a landed hit, by how heavy the hit is. */
export const IMPACT = {
  light: { stop: 4, shake: 3 },
  heavy: { stop: 7, shake: 7 },
  special: { stop: 10, shake: 10 },
  koSlow: 0.22,
  koSlowSeconds: 1.1,
};

/**
 * One attack. `reach` is how far in front of the fighter the hitbox extends,
 * `height` is the hitbox height, `startup`/`active`/`recovery` are frames,
 * `stun`/`guardStun` are the frames the victim is locked, `chip` is the
 * damage a blocking victim still takes, `push` the knockback speed.
 */
export const ATTACKS = {
  ember: {
    jab: {
      label: 'Ember Jab', button: 'light', damage: 5, reach: 80, height: 150,
      startup: 4, active: 3, recovery: 8, stun: 12, guardStun: 8,
      chip: 1, push: 95, meter: 8, impact: 'light',
    },
    kick: {
      label: 'Cinder Kick', button: 'heavy', damage: 9, reach: 104, height: 150,
      startup: 9, active: 4, recovery: 14, stun: 18, guardStun: 12,
      chip: 2, push: 195, meter: 12, impact: 'heavy',
    },
    fireball: {
      label: 'Fireball', button: 'special', damage: 12, reach: 72, height: 150,
      startup: 12, active: 2, recovery: 18, stun: 20, guardStun: 14,
      chip: 2, push: 145, meter: 0, impact: 'special', cost: 50,
      shot: { speed: 545, radius: 20, ttl: 1.6 },
    },
    air: {
      label: 'Dive Jab', button: 'air', damage: 6, reach: 82, height: 170,
      startup: 3, active: 6, recovery: 6, stun: 12, guardStun: 8,
      chip: 1, push: 115, meter: 8, impact: 'light',
    },
  },
  granite: {
    jab: {
      label: 'Hammer Fist', button: 'light', damage: 8, reach: 90, height: 150,
      startup: 7, active: 3, recovery: 12, stun: 14, guardStun: 10,
      chip: 1, push: 155, meter: 9, impact: 'heavy',
    },
    kick: {
      label: 'Quake Slam', button: 'heavy', damage: 14, reach: 106, height: 150,
      startup: 13, active: 5, recovery: 20, stun: 24, guardStun: 16,
      chip: 3, push: 305, meter: 16, impact: 'heavy',
    },
    fireball: {
      label: 'Boulder Rush', button: 'special', damage: 16, reach: 98, height: 150,
      startup: 10, active: 14, recovery: 16, stun: 26, guardStun: 18,
      chip: 3, push: 425, meter: 0, impact: 'special', cost: 50,
      dash: { speed: 790, range: 345 }, // armoured dash attack, no projectile
    },
    air: {
      label: 'Drop Fist', button: 'air', damage: 9, reach: 88, height: 170,
      startup: 4, active: 6, recovery: 8, stun: 14, guardStun: 10,
      chip: 2, push: 185, meter: 9, impact: 'light',
    },
  },
};

/** The two fighters: one skeleton, different bodies, speeds and arsenals. */
export const FIGHTERS = {
  ember: {
    id: 'ember',
    name: 'EMBER',
    epithet: 'Kai, the Ember Striker',
    motto: 'Fast fists, faster fire.',
    walkSpeed: 352,
    width: 64,
    height: 158,
    crouchHeight: 108,
    palette: {
      skin: '#f2b28c', garb: '#ff4d1f', garbShade: '#b32d0a', glow: '#ffb347',
      hair: '#ff7a1a', trim: '#ffe9a8', legs: '#3a2a26', boots: '#241612',
    },
    note: 'A street brawler who boxes with fire. Quick jabs, a spinning kick, and a fireball that crosses the arena.',
  },
  granite: {
    id: 'granite',
    name: 'GRANITE',
    epithet: 'Bram, the Granite Brawler',
    motto: 'Slow. Heavy. Unstoppable.',
    walkSpeed: 266,
    width: 84,
    height: 172,
    crouchHeight: 118,
    palette: {
      skin: '#c9b8a3', garb: '#7d8ea3', garbShade: '#46586e', glow: '#8fd6a0',
      hair: '#5c6b7a', trim: '#d8e2ea', legs: '#33404f', boots: '#1d2733',
    },
    note: 'A quarry worker who arm-wrestled a mountain and won. Every punch lands like a falling rock.',
  },
};

export const COLOURS = {
  duskTop: '#1d1033',
  duskMid: '#57203a',
  duskLow: '#c65a2e',
  sunDisc: '#ffd27a',
  sunHalo: 'rgba(255, 190, 90, 0.35)',
  ridgeFar: '#3d2340',
  ridgeNear: '#2a1830',
  floorTop: '#4a3430',
  floorBody: '#2c1f1e',
  floorSeam: '#6b4a3a',
  flame: '#ff9a2a',
  panel: 'rgba(10, 8, 16, 0.72)',
  gold: '#f5d76e',
  playerOne: '#ff4d1f',
  playerTwo: '#4f9fff',
  meterFill: '#ffb347',
  meterFull: '#ffe066',
  ink: '#fff3e0',
  inkDim: '#cbb8a6',
  spark: '#ffe9a8',
  hitFlash: '#ffffff',
};

export const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Seeded random (mulberry32): the same seed stages the same screenshot. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
export const mix = (a, b, t) => a + (b - a) * t;
