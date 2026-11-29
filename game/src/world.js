// Ember Clash — the match itself: two fighters, their states, the hits, the
// rounds. No drawing and no browser in here: step() advances one fixed tick
// and drops what happened into `state.events`, so the caller can play sounds
// and announce without the world knowing about screens or speakers.
//
// A fighter's `x` is the centre of its feet, `y` the height of its feet
// (the floor is y = floorY; jumping makes y smaller). `facing` is +1 toward
// the right, -1 toward the left. An attack runs startup -> active -> recovery
// frames; during its active frames its hitbox is live once per victim.

import { ATTACKS, clamp, FIGHTERS, IMPACT, MATCH_RULES, MOTION, STAGE, TICK } from './config.js';

export const EVENT_HIT = 'hit';
export const EVENT_HEAVY = 'heavy';
export const EVENT_SPECIAL_HIT = 'specialHit';
export const EVENT_BLOCK = 'block';
export const EVENT_WHIFF = 'whiff';
export const EVENT_FIREBALL = 'fireball';
export const EVENT_RUSH = 'rush';
export const EVENT_JUMP = 'jump';
export const EVENT_KO = 'ko';
export const EVENT_ROUND = 'round';
export const EVENT_FIGHT = 'fight';
export const EVENT_TIMEOUT = 'timeout';
export const EVENT_DRAW = 'draw';

const PHASE_INTRO = 'intro';
const PHASE_FIGHT = 'fight';
const PHASE_ROUND_END = 'roundEnd';
const PHASE_MATCH_END = 'matchEnd';

function makeFighter(defId, side) {
  const def = FIGHTERS[defId];
  return {
    defId,
    def,
    side,
    x: 0,
    y: STAGE.floorY,
    vx: 0,
    vy: 0,
    facing: side === 0 ? 1 : -1,
    health: MATCH_RULES.health,
    meter: 0,
    wins: 0,
    state: 'idle',
    frame: 0,
    attack: null, // the ATTACKS row in progress, or null
    attackLanded: false,
    crouching: false,
    guarding: false,
    onGround: true,
    armour: false, // boulder rush ploughs through hits
    flash: 0, // white flash frames after being hit
  };
}

function hurtHeight(fighter) {
  return fighter.crouching ? fighter.def.crouchHeight : fighter.def.height;
}

function hurtBox(fighter) {
  const h = hurtHeight(fighter);
  return { x: fighter.x - fighter.def.width / 2, y: fighter.y - h, w: fighter.def.width, h };
}

function attackBox(fighter) {
  const a = fighter.attack;
  const front = fighter.x + (fighter.facing * fighter.def.width) / 2;
  return {
    x: fighter.facing > 0 ? front : front - a.reach,
    y: fighter.y - a.height,
    w: a.reach,
    h: a.height,
  };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createMatch() {
  const state = {
    phase: PHASE_INTRO,
    phaseFrame: 0,
    round: 1,
    timerFrames: MATCH_RULES.roundSeconds * 60,
    fighters: [makeFighter('ember', 0), makeFighter('granite', 1)],
    projectiles: [],
    sparks: [],
    hitstop: 0,
    shake: 0,
    slowmo: 0,
    slowmoScale: 1,
    events: [],
    winner: null,
    roundWinner: null,
    announced: false,
  };

  function emit(event) {
    state.events.push(event);
  }

  function placeFighters() {
    const [a, b] = state.fighters;
    a.x = STAGE.width / 2 - 220;
    b.x = STAGE.width / 2 + 220;
    for (const f of state.fighters) {
      f.y = STAGE.floorY;
      f.vx = 0;
      f.vy = 0;
      f.state = 'idle';
      f.frame = 0;
      f.attack = null;
      f.attackLanded = false;
      f.crouching = false;
      f.guarding = false;
      f.onGround = true;
      f.armour = false;
      f.flash = 0;
      f.facing = f.side === 0 ? 1 : -1;
    }
    state.projectiles.length = 0;
  }

  function resetRound() {
    for (const f of state.fighters) f.health = MATCH_RULES.health;
    state.timerFrames = MATCH_RULES.roundSeconds * 60;
    state.phase = PHASE_INTRO;
    state.phaseFrame = 0;
    state.roundWinner = null;
    state.announced = false;
    placeFighters();
  }

  function resetMatch(p1Id, p2Id) {
    state.fighters = [makeFighter(p1Id, 0), makeFighter(p2Id, 1)];
    state.round = 1;
    state.winner = null;
    resetRound();
  }

  function addSpark(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      state.sparks.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 60,
        life: 0.28 + Math.random() * 0.22,
        age: 0,
        colour,
        size: 2 + Math.random() * 4,
      });
    }
  }

  function startAttack(fighter, attackId) {
    const attack = ATTACKS[fighter.defId][attackId];
    if (!attack) return false;
    if (attack.cost && fighter.meter < attack.cost) return false;
    if (attack.cost) fighter.meter -= attack.cost;
    fighter.attack = attack;
    fighter.attackLanded = false;
    fighter.state = 'attack';
    fighter.frame = 0;
    fighter.vx = 0;
    if (attackId === 'fireball' && fighter.defId === 'ember') emit(EVENT_FIREBALL);
    if (attackId === 'fireball' && fighter.defId === 'granite') emit(EVENT_RUSH);
    return true;
  }

  function spawnFireball(fighter) {
    const shot = fighter.attack.shot;
    const front = fighter.x + (fighter.facing * fighter.def.width) / 2;
    state.projectiles.push({
      owner: fighter,
      x: front + fighter.facing * shot.radius,
      y: fighter.y - 110,
      vx: fighter.facing * shot.speed,
      radius: shot.radius,
      ttl: shot.ttl,
      damage: fighter.attack.damage,
      chip: fighter.attack.chip,
      stun: fighter.attack.stun,
      guardStun: fighter.attack.guardStun,
      push: fighter.attack.push,
      impact: fighter.attack.impact,
    });
  }

  function applyHit(attacker, victim, attack) {
    const blocked = victim.guarding && victim.onGround && victim.state !== 'attack';
    const impact = IMPACT[attack.impact];
    const hitX = victim.x + victim.facing * (victim.def.width / 2);
    const hitY = victim.y - hurtHeight(victim) * 0.6;
    if (blocked) {
      victim.health = Math.max(1, victim.health - attack.chip);
      victim.state = 'blockstun';
      victim.frame = 0;
      victim.stunFrames = attack.guardStun;
      victim.vx = victim.facing * -attack.push * 0.35;
      attacker.meter = clamp(attacker.meter + attack.meter * 0.5, 0, MATCH_RULES.meterMax);
      addSpark(hitX, hitY, '#9fc4ff', 6, 260);
      emit(EVENT_BLOCK);
      state.hitstop = Math.max(state.hitstop, 2);
      state.shake = Math.max(state.shake, 2);
      return;
    }
    if (victim.armour) {
      // Boulder rush armour: the hit lands for half damage, no stun.
      victim.health = Math.max(0, victim.health - Math.ceil(attack.damage / 2));
      addSpark(hitX, hitY, '#cbb8a6', 5, 220);
    } else {
      victim.health = Math.max(0, victim.health - attack.damage);
      victim.state = 'hitstun';
      victim.frame = 0;
      victim.stunFrames = attack.stun;
      victim.vx = victim.facing * -attack.push;
      victim.flash = 4;
      attacker.meter = clamp(attacker.meter + attack.meter, 0, MATCH_RULES.meterMax);
      victim.meter = clamp(victim.meter + attack.meter * 0.4, 0, MATCH_RULES.meterMax);
      addSpark(hitX, hitY, attack.impact === 'special' ? '#ffb347' : '#ffe9a8', attack.impact === 'light' ? 8 : 14, 420);
      emit(attack.impact === 'light' ? EVENT_HIT : attack.impact === 'heavy' ? EVENT_HEAVY : EVENT_SPECIAL_HIT);
      state.hitstop = Math.max(state.hitstop, impact.stop);
      state.shake = Math.max(state.shake, impact.shake);
    }
    if (victim.health <= 0) endRound(attacker, victim);
  }

  function endRound(winner, loser) {
    if (state.phase !== PHASE_FIGHT) return;
    winner.wins += 1;
    state.roundWinner = winner;
    loser.state = 'down';
    loser.frame = 0;
    loser.attack = null;
    winner.state = 'win';
    winner.frame = 0;
    winner.attack = null;
    winner.vx = 0;
    state.phase = PHASE_ROUND_END;
    state.phaseFrame = 0;
    state.slowmo = IMPACT.koSlowSeconds;
    state.slowmoScale = IMPACT.koSlow;
    emit(EVENT_KO);
  }

  function endRoundTimeout() {
    const [a, b] = state.fighters;
    emit(EVENT_TIMEOUT);
    if (a.health === b.health) {
      state.roundWinner = null;
      emit(EVENT_DRAW);
    } else {
      const winner = a.health > b.health ? a : b;
      const loser = winner === a ? b : a;
      winner.wins += 1;
      state.roundWinner = winner;
      loser.state = 'down';
      loser.frame = 0;
      winner.state = 'win';
      winner.frame = 0;
    }
    state.phase = PHASE_ROUND_END;
    state.phaseFrame = 0;
  }

  function stepFighter(fighter, foe, controls) {
    const axis = controls.moveAxis();
    const toward = axis * fighter.facing; // +1 toward the foe, -1 away
    // Guard by holding away from the foe, or by holding the guard key.
    const guardKey = typeof controls.guardHeld === 'function' && controls.guardHeld();
    const wantGuard = (toward < 0 || guardKey) && fighter.onGround;
    fighter.guarding = wantGuard && fighter.state !== 'attack' && fighter.state !== 'hitstun' && fighter.state !== 'blockstun';
    fighter.crouching = false;

    switch (fighter.state) {
      case 'idle':
      case 'walk': {
        // Face the foe whenever both are standing.
        if (foe.onGround && fighter.onGround) fighter.facing = foe.x >= fighter.x ? 1 : -1;
        if (controls.jumpTapped() && fighter.onGround) {
          fighter.vy = -MOTION.jumpVelocity;
          fighter.onGround = false;
          fighter.state = 'jump';
          fighter.frame = 0;
          emit(EVENT_JUMP);
          break;
        }
        if (wantGuard) {
          fighter.state = 'guard';
          fighter.vx = 0;
          break;
        }
        if (axis !== 0) {
          fighter.state = 'walk';
          fighter.vx = axis * fighter.def.walkSpeed;
          fighter.x = clamp(fighter.x + fighter.vx * TICK, STAGE.wallLeft + fighter.def.width / 2, STAGE.wallRight - fighter.def.width / 2);
        } else {
          fighter.state = 'idle';
          fighter.vx = 0;
        }
        if (controls.lightTapped()) startAttack(fighter, fighter.onGround ? 'jab' : 'air');
        else if (controls.heavyTapped() && fighter.onGround) startAttack(fighter, 'kick');
        else if (controls.specialTapped() && fighter.onGround) {
          if (!startAttack(fighter, 'fireball')) emit(EVENT_WHIFF);
        }
        break;
      }
      case 'guard': {
        fighter.vx = 0;
        if (!wantGuard) fighter.state = 'idle';
        else if (controls.jumpTapped()) {
          fighter.vy = -MOTION.jumpVelocity;
          fighter.onGround = false;
          fighter.state = 'jump';
          fighter.frame = 0;
          emit(EVENT_JUMP);
        }
        break;
      }
      case 'jump': {
        fighter.vx = axis * fighter.def.walkSpeed * MOTION.airDrift;
        fighter.x = clamp(fighter.x + fighter.vx * TICK, STAGE.wallLeft + fighter.def.width / 2, STAGE.wallRight - fighter.def.width / 2);
        if (controls.lightTapped() && !fighter.attack) startAttack(fighter, 'air');
        break;
      }
      case 'attack': {
        fighter.frame += 1;
        const a = fighter.attack;
        if (!a) { fighter.state = 'idle'; break; }
        if (a.dash && fighter.frame >= a.startup && fighter.frame < a.startup + a.active) {
          fighter.armour = true;
          fighter.x = clamp(fighter.x + fighter.facing * a.dash.speed * TICK, STAGE.wallLeft + fighter.def.width / 2, STAGE.wallRight - fighter.def.width / 2);
        }
        if (fighter.frame === a.startup && a.shot) spawnFireball(fighter);
        if (fighter.frame >= a.startup && fighter.frame < a.startup + a.active && !fighter.attackLanded) {
          if (boxesOverlap(attackBox(fighter), hurtBox(foe)) && foe.state !== 'down') {
            fighter.attackLanded = true;
            applyHit(fighter, foe, a);
          }
        }
        if (fighter.frame >= a.startup + a.active + a.recovery) {
          fighter.attack = null;
          fighter.armour = false;
          fighter.state = fighter.onGround ? 'idle' : 'jump';
          fighter.frame = 0;
          if (!fighter.attackLanded && !a.shot && !a.dash) emit(EVENT_WHIFF);
        }
        break;
      }
      case 'hitstun':
      case 'blockstun': {
        fighter.frame += 1;
        const stun = fighter.stunFrames || 12;
        fighter.x = clamp(fighter.x + fighter.vx * TICK, STAGE.wallLeft + fighter.def.width / 2, STAGE.wallRight - fighter.def.width / 2);
        fighter.vx *= 0.86;
        if (fighter.frame >= stun) {
          fighter.state = 'idle';
          fighter.frame = 0;
          fighter.vx = 0;
        }
        break;
      }
      case 'down':
      case 'win':
        fighter.frame += 1;
        break;
      default:
        break;
    }

    // Gravity and landing.
    if (!fighter.onGround) {
      fighter.vy += MOTION.gravity * TICK;
      fighter.y += fighter.vy * TICK;
      if (fighter.y >= STAGE.floorY) {
        fighter.y = STAGE.floorY;
        fighter.vy = 0;
        fighter.onGround = true;
        if (fighter.state === 'jump') {
          fighter.state = 'idle';
          fighter.frame = 0;
          fighter.attack = null;
          fighter.armour = false;
        }
      }
    }
    if (fighter.flash > 0) fighter.flash -= 1;
  }

  function separateBodies() {
    const [a, b] = state.fighters;
    const minGap = (a.def.width + b.def.width) / 2 - 6;
    const overlap = minGap - Math.abs(a.x - b.x);
    if (overlap > 0 && a.onGround && b.onGround && Math.abs(a.y - b.y) < 40) {
      const push = (overlap / 2 + MATCH_RULES.bodyPush * TICK) * (a.x < b.x ? -1 : 1);
      a.x = clamp(a.x + push, STAGE.wallLeft + a.def.width / 2, STAGE.wallRight - a.def.width / 2);
      b.x = clamp(b.x - push, STAGE.wallLeft + b.def.width / 2, STAGE.wallRight - b.def.width / 2);
    }
  }

  function stepProjectiles() {
    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const p = state.projectiles[i];
      p.x += p.vx * TICK;
      p.ttl -= TICK;
      let dead = p.ttl <= 0 || p.x < STAGE.wallLeft || p.x > STAGE.wallRight;
      if (!dead) {
        const foe = p.owner.side === 0 ? state.fighters[1] : state.fighters[0];
        const box = hurtBox(foe);
        const dx = Math.max(box.x - p.x, 0, p.x - (box.x + box.w));
        const dy = Math.max(box.y - p.y, 0, p.y - (box.y + box.h));
        if (dx * dx + dy * dy < p.radius * p.radius && foe.state !== 'down') {
          applyHit(p.owner, foe, {
            damage: p.damage, chip: p.chip, stun: p.stun, guardStun: p.guardStun,
            push: p.push, meter: 6, impact: p.impact,
          });
          dead = true;
        }
        // Fireballs clash and cancel each other.
        for (let j = 0; j < state.projectiles.length; j += 1) {
          const q = state.projectiles[j];
          if (q !== p && q.owner !== p.owner && Math.abs(q.x - p.x) < p.radius + q.radius && Math.abs(q.y - p.y) < 40) {
            addSpark((p.x + q.x) / 2, (p.y + q.y) / 2, '#ffb347', 10, 320);
            q.ttl = 0;
            dead = true;
          }
        }
      }
      if (dead) state.projectiles.splice(i, 1);
    }
  }

  function stepSparks() {
    for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
      const s = state.sparks[i];
      s.age += TICK;
      s.x += s.vx * TICK;
      s.y += s.vy * TICK;
      s.vy += 500 * TICK;
      if (s.age >= s.life) state.sparks.splice(i, 1);
    }
  }

  /**
   * One fixed tick. `controls` is [p1, p2] FighterControls (or autopilots
   * with the same moveAxis/jumpTapped/lightTapped/heavyTapped/specialTapped
   * shape). Returns nothing; read and clear `state.events` after the call.
   */
  function step(controls) {
    state.events.length = 0;
    if (state.hitstop > 0) {
      state.hitstop -= 1;
      stepSparks();
      return;
    }
    if (state.slowmo > 0) {
      state.slowmo -= TICK;
      if (state.slowmo <= 0) state.slowmoScale = 1;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.6);

    switch (state.phase) {
      case PHASE_INTRO: {
        state.phaseFrame += 1;
        if (state.phaseFrame === 1) emit(EVENT_ROUND);
        if (state.phaseFrame === Math.floor(MATCH_RULES.roundIntroFrames * 0.55)) emit(EVENT_FIGHT);
        if (state.phaseFrame >= MATCH_RULES.roundIntroFrames) {
          state.phase = PHASE_FIGHT;
          state.phaseFrame = 0;
        }
        stepSparks();
        return;
      }
      case PHASE_ROUND_END: {
        state.phaseFrame += 1;
        stepSparks();
        if (state.phaseFrame >= MATCH_RULES.roundEndFrames) {
          const winner = state.roundWinner;
          if (winner && winner.wins >= MATCH_RULES.winsNeeded) {
            state.winner = winner;
            state.phase = PHASE_MATCH_END;
            state.phaseFrame = 0;
          } else {
            state.round += 1;
            resetRound();
          }
        }
        return;
      }
      case PHASE_MATCH_END:
        state.phaseFrame += 1;
        stepSparks();
        return;
      default:
        break;
    }

    // PHASE_FIGHT
    state.timerFrames -= 1;
    if (state.timerFrames <= 0) {
      endRoundTimeout();
      stepSparks();
      return;
    }
    const [a, b] = state.fighters;
    stepFighter(a, b, controls[0]);
    if (state.phase === PHASE_FIGHT) stepFighter(b, a, controls[1]);
    separateBodies();
    stepProjectiles();
    stepSparks();
  }

  function drainEvents() {
    const taken = state.events.slice();
    state.events.length = 0;
    return taken;
  }

  resetMatch('ember', 'granite');
  return { state, step, resetMatch, resetRound, drainEvents, PHASE_INTRO, PHASE_FIGHT, PHASE_ROUND_END, PHASE_MATCH_END };
}
