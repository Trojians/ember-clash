// Ember Clash — the screenshot scenes behind ?shot=start|play|end.
//
// Each scene plays the real rules forward from a fresh match, steered by a
// simple autopilot per fighter (close the distance, strike in range, guard
// when the foe winds up), so the frame is what a real bout looks like and
// the same seed always stages the same frame. The 'end' scene's second
// fighter is reckless, so the bout ends in a K.O. instead of a staring
// contest.

import { MATCH_RULES, seededRandom, TICK } from './config.js';
import { SCREEN_FIGHT, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 16;
const END_LIMIT_SECONDS = 240;
const DECIDE_EVERY_TICKS = 10;

/** One autopilot: decides, once per tick, what its fighter does this tick. */
class ShotPilot {
  constructor(random, reckless) {
    this.random = random;
    this.reckless = reckless;
    this.cooldown = 0;
    this.axis = 0;
    this.jump = false;
    this.light = false;
    this.heavy = false;
    this.special = false;
  }

  decide(me, foe) {
    this.axis = 0;
    this.jump = false;
    this.light = false;
    this.heavy = false;
    this.special = false;
    if (me.state === 'hitstun' || me.state === 'blockstun' || me.state === 'down' || me.state === 'win') return;
    if (this.cooldown > 0) {
      this.cooldown -= 1;
      // Keep walking toward the foe while deciding.
      this.axis = foe.x > me.x ? 1 : -1;
      return;
    }
    const distance = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 1 : -1;
    const foeAttacking = foe.state === 'attack';

    if (foeAttacking && distance < 190 && !this.reckless && this.random() < 0.55) {
      // Hold away: guard.
      this.axis = -toward;
      this.cooldown = DECIDE_EVERY_TICKS;
      return;
    }
    if (distance > 150) {
      this.axis = toward;
      if (this.random() < 0.02) this.jump = true;
      this.cooldown = DECIDE_EVERY_TICKS;
      return;
    }
    // In range: throw something.
    const roll = this.random();
    if (me.meter >= MATCH_RULES.specialCost && roll < 0.16) this.special = true;
    else if (roll < 0.55) this.light = true;
    else if (roll < 0.85) this.heavy = true;
    else this.special = me.meter >= MATCH_RULES.specialCost;
    if (!this.reckless && this.random() < 0.12) this.axis = -toward; // step back sometimes
    this.cooldown = DECIDE_EVERY_TICKS + Math.floor(this.random() * 8);
  }

  moveAxis() {
    return this.axis;
  }

  jumpTapped() {
    const tapped = this.jump;
    this.jump = false;
    return tapped;
  }

  lightTapped() {
    const tapped = this.light;
    this.light = false;
    return tapped;
  }

  heavyTapped() {
    const tapped = this.heavy;
    this.heavy = false;
    return tapped;
  }

  specialTapped() {
    const tapped = this.special;
    this.special = false;
    return tapped;
  }
}

/**
 * Set `match` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, match, seed) {
  const random = seededRandom(seed);
  if (name !== 'play' && name !== 'end') {
    match.resetMatch('ember', 'granite');
    return { screen: { kind: SCREEN_TITLE } };
  }
  match.resetMatch('ember', 'granite');
  const reckless = name === 'end';
  const pilotA = new ShotPilot(random, false);
  const pilotB = new ShotPilot(random, reckless);
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / TICK);
  for (let i = 0; i < steps; i += 1) {
    const [a, b] = match.state.fighters;
    pilotA.decide(a, b);
    pilotB.decide(b, a);
    match.step([pilotA, pilotB]);
    match.drainEvents();
    if (name === 'end' && (match.state.phase === 'roundEnd' || match.state.phase === 'matchEnd')) {
      // Let the K.O. banner settle for a beat.
      for (let j = 0; j < 30; j += 1) {
        pilotA.decide(a, b);
        pilotB.decide(b, a);
        match.step([pilotA, pilotB]);
        match.drainEvents();
      }
      break;
    }
    if (name === 'play' && match.state.phase === 'fight' && match.state.fighters.some((f) => f.health < 55)) {
      // A mid-fight frame with a visibly dented health bar reads better.
      break;
    }
  }
  return { screen: { kind: SCREEN_FIGHT } };
}
