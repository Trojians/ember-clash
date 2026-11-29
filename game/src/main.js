// Ember Clash — boot and the one loop: input is read every frame, the match
// advances in fixed 1/60 s ticks (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between five
// screens: title, fighter select, fight, paused and match over.
//
// ?seed=N fixes the screenshot staging. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { FIGHTERS, IMPACT, TICK } from './config.js';
import { FighterControls, Keyboard, MENU_KEYS, P1_BINDINGS, P2_BINDINGS } from './input.js';
import { SoundBank } from './audio.js';
import { createMatch } from './world.js';
import {
  createRenderer,
  SCREEN_FIGHT,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_SELECT,
  SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const FIGHTER_IDS = ['ember', 'granite'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch();
const renderer = createRenderer(canvas);
const sounds = new SoundBank();
const keyboard = new Keyboard();

function runShot(name) {
  const staged = stageShot(name, match, seed);
  let painted = 0;
  let frame = 0;
  function paint() {
    renderer.draw(match.state, staged.screen, frame);
    frame += 1;
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const p1 = new FighterControls(keyboard, P1_BINDINGS);
  const p2 = new FighterControls(keyboard, P2_BINDINGS);
  let screen = { kind: SCREEN_TITLE };
  let picks = [FIGHTERS.ember, FIGHTERS.granite];
  let locked = [false, false];
  let accumulator = 0;
  let last = performance.now();
  let frame = 0;
  let muted = false;

  // Sound starts on the first gesture: browsers block audio before one.
  keyboard.onFirstPress = () => {
    sounds.unlock();
    sounds.startMusic();
  };

  // Screen readers (and anyone watching the page's text) hear screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startFight() {
    match.resetMatch(picks[0].id, picks[1].id);
    screen = { kind: SCREEN_FIGHT };
    announce(`Fight! ${picks[0].name} versus ${picks[1].name}.`);
  }

  function cyclePick(player, direction) {
    if (locked[player]) return;
    const current = FIGHTER_IDS.indexOf(picks[player].id);
    const next = (current + direction + FIGHTER_IDS.length) % FIGHTER_IDS.length;
    picks[player] = FIGHTERS[FIGHTER_IDS[next]];
    sounds.select();
  }

  function handleSelectKeys() {
    if (keyboard.wasTapped(P1_BINDINGS.left)) cyclePick(0, -1);
    if (keyboard.wasTapped(P1_BINDINGS.right)) cyclePick(0, 1);
    if (keyboard.wasTapped(P2_BINDINGS.left)) cyclePick(1, -1);
    if (keyboard.wasTapped(P2_BINDINGS.right)) cyclePick(1, 1);
    if (keyboard.wasTapped(P1_BINDINGS.light) && !locked[0]) {
      locked[0] = true;
      sounds.select();
    }
    if (keyboard.wasTapped(P2_BINDINGS.light) && !locked[1]) {
      locked[1] = true;
      sounds.select();
    }
    if (locked[0] && locked[1]) startFight();
    else if (keyboard.anyTapped(MENU_KEYS.back)) {
      screen = { kind: SCREEN_TITLE };
      announce('Ember Clash. Press Space to choose your fighters.');
    }
  }

  function playEventSounds(events) {
    for (const event of events) {
      switch (event) {
        case 'hit': sounds.punch(false); break;
        case 'heavy': sounds.punch(true); break;
        case 'specialHit': sounds.kick(); break;
        case 'block': sounds.guardHit(); break;
        case 'whiff': sounds.whiff(); break;
        case 'fireball': sounds.fireball(); break;
        case 'rush': sounds.rush(); break;
        case 'jump': sounds.jump(); break;
        case 'ko': sounds.knockout(); break;
        case 'fight': sounds.roundStart(); break;
        case 'timeout': sounds.knockout(); break;
        default: break;
      }
    }
  }

  function handleMenuKeys() {
    if (keyboard.anyTapped(MENU_KEYS.mute)) {
      muted = sounds.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (screen.kind === SCREEN_TITLE) {
      if (keyboard.anyTapped(MENU_KEYS.confirm)) {
        picks = [FIGHTERS.ember, FIGHTERS.granite];
        locked = [false, false];
        screen = { kind: SCREEN_SELECT, picks };
        announce('Choose your fighter. Player 1 picks with A and D, locks in with F. Player 2 picks with the arrow keys, locks in with K.');
      }
      return;
    }
    if (screen.kind === SCREEN_SELECT) {
      handleSelectKeys();
      return;
    }
    if (screen.kind === SCREEN_FIGHT) {
      if (keyboard.anyTapped(MENU_KEYS.pause)) {
        screen = { kind: SCREEN_PAUSED };
        announce('Paused.');
      }
      return;
    }
    if (screen.kind === SCREEN_PAUSED) {
      if (keyboard.anyTapped(MENU_KEYS.pause) || keyboard.anyTapped(MENU_KEYS.confirm)) {
        screen = { kind: SCREEN_FIGHT };
        announce('Fight!');
      }
      return;
    }
    if (screen.kind === SCREEN_OVER) {
      if (keyboard.anyTapped(MENU_KEYS.confirm)) startFight();
      else if (keyboard.anyTapped(MENU_KEYS.back)) {
        screen = { kind: SCREEN_TITLE };
        announce('Ember Clash. Press Space to choose your fighters.');
      }
    }
  }

  function step() {
    if (screen.kind !== SCREEN_FIGHT) return;
    match.step([p1, p2]);
    const events = match.drainEvents();
    playEventSounds(events);
    if (match.state.phase === 'matchEnd' && screen.kind === SCREEN_FIGHT) {
      screen = { kind: SCREEN_OVER };
      const winner = match.state.winner;
      if (winner) {
        sounds.winJingle();
        announce(`${winner.def.name} wins the match. Press Space for a rematch.`);
      }
    }
  }

  function frameLoop(now) {
    requestAnimationFrame(frameLoop);
    frame += 1;
    const rawDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleMenuKeys();
    if (screen.kind === SCREEN_FIGHT) {
      // K.O. slow motion: the match itself runs slower for a beat.
      const scale = match.state.slowmo > 0 ? IMPACT.koSlow : 1;
      accumulator += rawDt * scale;
      while (accumulator >= TICK && screen.kind === SCREEN_FIGHT) {
        step();
        accumulator -= TICK;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match.state, screen, frame);
  }

  // Leaving the tab pauses a running fight rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen.kind === SCREEN_FIGHT) {
      screen = { kind: SCREEN_PAUSED };
      announce('Paused.');
    }
  });

  announce('Ember Clash. Press Space to choose your fighters.');
  requestAnimationFrame(frameLoop);
}

if (shot) runShot(shot);
else runGame();
