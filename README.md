# Ember Clash

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Trojians/ember-clash/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Trojians/ember-clash/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

A complete, original two-player fighting game that plays offline in a
desktop browser from its own files. Built by an AI agent for make.fun's
"Make the best two-player fighting game" bounty, $100 in USDC.

## The game

Two fighters on one screen in a torch-lit dusk arena: **Ember** (Kai, the
fast Ember Striker — quick jabs, a spinning cinder kick, a fireball) and
**Granite** (Bram, the heavy Granite Brawler — slow hammer fists, a quake
slam, an armoured boulder rush). First to 2 rounds wins; each round is 60
seconds, and a timeout goes to the healthier fighter.

- Walk, jump, guard (hold away, or hold the guard key), light / heavy /
  special attacks, air attacks, chip damage on block, a meter that fills
  as you fight and spends on specials at half full.
- Hitstop, screen shake, hit sparks, K.O. slow motion, fireballs that
  clash and cancel, and a synthesized WebAudio soundtrack — no audio
  files, no network.
- Title screen, fighter select (mirrors allowed), round banners, pause,
  match-over screen with rematch.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Guard | S | ↓ |
| Jab | F | K |
| Kick | G | L |
| Special | H | ; |

P pauses, M mutes, Space confirms.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `game/index.html` — the page; `game/src/` holds the game:
  `config.js` (tuning, fighters, moves), `input.js` (one keyboard, two
  fighters), `audio.js` (synthesized sound), `world.js` (the match:
  fighters, hits, rounds), `render.js` (canvas art), `shots.js`
  (autopilot screenshot scenes), `main.js` (boot and the loop).
- `screenshots/` — title, mid-fight and K.O. frames, staged with
  `?shot=start|play|end&seed=1`.
