// Ember Clash — drawing only: the match state and the current screen in,
// pixels out. The 1280x720 stage is scaled to fit the window and centred.
// Fighters are drawn as vector figures (no image files), posed by their
// state: idle sway, walk cycle, jump tuck, guard, each attack's reach,
// hitstun recoil, the KO fall and the winner's raised fist.

import { COLOURS, FONT_STACK, MATCH_RULES, STAGE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SELECT = 'select';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Two torches flank the arena; their flames flicker with the frame count. */
const TORCHES = [
  { x: 130, top: 470 },
  { x: 1150, top: 470 },
];

function ridgePath(context, baseY, amp, step, seed) {
  context.beginPath();
  context.moveTo(0, STAGE.height);
  let x = 0;
  let i = 0;
  let y = baseY;
  while (x < STAGE.width) {
    const peak = baseY - amp * (0.4 + 0.6 * Math.abs(Math.sin(seed + i * 1.7)));
    context.lineTo(x + step / 2, peak);
    context.lineTo(x + step, y);
    x += step;
    i += 1;
    y = baseY;
  }
  context.lineTo(STAGE.width, STAGE.height);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const shownHealth = [MATCH_RULES.health, MATCH_RULES.health];
  const fontCache = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / STAGE.width, height / STAGE.height);
    view.x = (width - STAGE.width * view.scale) / 2;
    view.y = (height - STAGE.height * view.scale) / 2;
  }

  function font(size, weight = 600) {
    const key = `${weight}/${size}`;
    if (!fontCache.has(key)) fontCache.set(key, `${weight} ${size}px ${FONT_STACK}`);
    return fontCache.get(key);
  }

  function text(value, x, y, size, colour, align = 'left', weight = 600) {
    context.font = font(size, weight);
    context.fillStyle = colour;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawStage(frame) {
    const sky = context.createLinearGradient(0, 0, 0, STAGE.floorY);
    sky.addColorStop(0, COLOURS.duskTop);
    sky.addColorStop(0.55, COLOURS.duskMid);
    sky.addColorStop(1, COLOURS.duskLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, STAGE.width, STAGE.floorY + 2);
    // Low sun with a halo.
    context.fillStyle = COLOURS.sunHalo;
    context.beginPath();
    context.arc(640, 470, 150, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = COLOURS.sunDisc;
    context.beginPath();
    context.arc(640, 470, 74, 0, Math.PI * 2);
    context.fill();
    // Two mountain ridges.
    context.fillStyle = COLOURS.ridgeFar;
    ridgePath(context, 560, 130, 210, 1.3);
    context.fill();
    context.fillStyle = COLOURS.ridgeNear;
    ridgePath(context, 600, 90, 160, 4.1);
    context.fill();
    // Floor: stone slabs with a warm top edge.
    context.fillStyle = COLOURS.floorBody;
    context.fillRect(0, STAGE.floorY, STAGE.width, STAGE.height - STAGE.floorY);
    context.fillStyle = COLOURS.floorTop;
    context.fillRect(0, STAGE.floorY, STAGE.width, 6);
    context.strokeStyle = COLOURS.floorSeam;
    context.lineWidth = 2;
    for (let x = 90; x < STAGE.width; x += 180) {
      context.beginPath();
      context.moveTo(x, STAGE.floorY + 6);
      context.lineTo(x - 26, STAGE.height);
      context.stroke();
    }
    // Torches: posts, bowls, flickering flames.
    for (const torch of TORCHES) {
      context.fillStyle = '#241612';
      context.fillRect(torch.x - 5, torch.top, 10, STAGE.floorY - torch.top);
      context.fillStyle = '#6b4a3a';
      context.fillRect(torch.x - 14, torch.top - 8, 28, 10);
      const flick = Math.sin(frame * 0.35 + torch.x) * 5 + Math.sin(frame * 0.9) * 3;
      const flame = context.createLinearGradient(0, torch.top - 46, 0, torch.top - 6);
      flame.addColorStop(0, '#ffe066');
      flame.addColorStop(0.6, COLOURS.flame);
      flame.addColorStop(1, '#c65a2e');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(torch.x - 11, torch.top - 8);
      context.quadraticCurveTo(torch.x + flick, torch.top - 52, torch.x + 2, torch.top - 46);
      context.quadraticCurveTo(torch.x + 12 + flick, torch.top - 20, torch.x + 11, torch.top - 8);
      context.closePath();
      context.fill();
    }
  }

  /** Draw one fighter at its feet (x, y), facing `facing`, posed by state. */
  function drawFighter(fighter, frame) {
    const c = fighter.def.palette;
    const w = fighter.def.width;
    const h = fighter.crouching || fighter.state === 'guard' ? fighter.def.crouchHeight : fighter.def.height;
    const bob = fighter.state === 'idle' || fighter.state === 'walk' ? Math.sin(frame * 0.12 + fighter.side * 2) * 2 : 0;
    const lean = fighter.state === 'hitstun' ? -0.22 * fighter.facing
      : fighter.state === 'attack' && fighter.attack && fighter.attack.dash ? 0.3 * fighter.facing
      : 0;
    const flash = fighter.flash > 0;

    context.save();
    context.translate(fighter.x, fighter.y + bob);
    if (fighter.state === 'down') {
      // Lying flat on the floor, head toward the side it fell from.
      context.rotate(-fighter.facing * 1.35);
      context.translate(0, -6);
      drawBody(c, w, h, 'down', frame, fighter);
      context.restore();
      return;
    }
    context.scale(fighter.facing, 1);
    context.rotate(lean);
    drawBody(c, w, h, poseOf(fighter), frame, fighter);
    context.restore();

    if (flash) {
      context.save();
      context.globalAlpha = 0.55;
      context.fillStyle = COLOURS.hitFlash;
      context.fillRect(fighter.x - w / 2, fighter.y - h, w, h);
      context.restore();
    }
  }

  function poseOf(fighter) {
    if (fighter.state === 'attack' && fighter.attack) return fighter.attack.button;
    if (fighter.state === 'jump') return 'jump';
    if (fighter.state === 'guard') return 'guard';
    if (fighter.state === 'hitstun') return 'hurt';
    if (fighter.state === 'blockstun') return 'guard';
    if (fighter.state === 'walk') return 'walk';
    if (fighter.state === 'win') return 'win';
    return 'idle';
  }

  /** The figure itself, drawn facing right in local space. */
  function drawBody(c, w, h, pose, frame, fighter) {
    const legH = h * 0.34;
    const torsoH = h * 0.42;
    const torsoY = -legH - torsoH;
    const headR = h * 0.115;
    const headY = torsoY - headR * 0.9;
    const stepSwing = pose === 'walk' ? Math.sin(frame * 0.45) * 9 : 0;
    const crouch = pose === 'guard' ? 10 : 0;

    // Legs.
    context.fillStyle = c.legs;
    if (pose === 'jump') {
      context.fillRect(-w * 0.32, -legH * 0.7, w * 0.22, legH * 0.7);
      context.fillRect(w * 0.1, -legH * 0.55, w * 0.22, legH * 0.55);
    } else if (pose === 'heavy' || (pose === 'special' && fighter.defId === 'granite')) {
      // Kicks / rush: front leg extended.
      context.fillRect(-w * 0.3, -legH + crouch, w * 0.2, legH - crouch);
      context.fillRect(w * 0.05, -legH * 0.55 + crouch, w * 0.62, legH * 0.32);
    } else {
      context.fillRect(-w * 0.3 + stepSwing, -legH + crouch, w * 0.2, legH - crouch);
      context.fillRect(w * 0.1 - stepSwing, -legH + crouch, w * 0.2, legH - crouch);
    }
    // Boots.
    context.fillStyle = c.boots;
    context.fillRect(-w * 0.34 + stepSwing, -12 + crouch, w * 0.28, 12);
    context.fillRect(w * 0.06 - stepSwing, -12 + crouch, w * 0.28, 12);

    // Torso.
    context.fillStyle = c.garb;
    context.fillRect(-w * 0.32, torsoY + crouch * 0.5, w * 0.64, torsoH);
    context.fillStyle = c.garbShade;
    context.fillRect(-w * 0.32, torsoY + torsoH - 10 + crouch * 0.5, w * 0.64, 10);
    // Belt / trim.
    context.fillStyle = c.trim;
    context.fillRect(-w * 0.32, torsoY + torsoH * 0.55 + crouch * 0.5, w * 0.64, 5);

    // Head.
    context.fillStyle = c.skin;
    context.beginPath();
    context.arc(w * 0.08, headY, headR, 0, Math.PI * 2);
    context.fill();
    // Hair: a swept crest.
    context.fillStyle = c.hair;
    context.beginPath();
    context.moveTo(w * 0.08 - headR, headY - headR * 0.4);
    context.quadraticCurveTo(w * 0.08 + headR * 1.6, headY - headR * 1.5, w * 0.08 + headR * 1.1, headY + headR * 0.2);
    context.quadraticCurveTo(w * 0.08 + headR * 0.4, headY - headR * 0.6, w * 0.08 - headR, headY - headR * 0.4);
    context.closePath();
    context.fill();
    // Eye.
    context.fillStyle = '#241612';
    context.fillRect(w * 0.08 + headR * 0.35, headY - headR * 0.15, 4, 4);

    // Arms, by pose.
    const shoulderY = torsoY + 12 + crouch * 0.5;
    const arm = (x0, y0, x1, y1, width, colour) => {
      context.strokeStyle = colour;
      context.lineWidth = width;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
    };
    if (pose === 'light' || pose === 'air') {
      // Front fist punched out, rear fist at the chin.
      arm(w * 0.1, shoulderY + 6, w * 0.78, shoulderY - 2, 11, c.garb);
      arm(-w * 0.1, shoulderY + 8, -w * 0.05, headY + headR * 0.7, 11, c.skin);
      context.fillStyle = c.skin;
      context.beginPath();
      context.arc(w * 0.78, shoulderY - 2, 8, 0, Math.PI * 2);
      context.fill();
    } else if (pose === 'heavy') {
      arm(w * 0.1, shoulderY + 6, w * 0.55, shoulderY + 26, 11, c.garb);
      arm(-w * 0.1, shoulderY + 8, -w * 0.02, headY + headR * 0.7, 11, c.skin);
    } else if (pose === 'special') {
      // Both palms forward, channelling.
      arm(w * 0.1, shoulderY + 6, w * 0.72, shoulderY + 4, 11, c.garb);
      arm(-w * 0.05, shoulderY + 16, w * 0.62, shoulderY + 22, 11, c.skin);
      context.fillStyle = c.glow;
      context.beginPath();
      context.arc(w * 0.78, shoulderY + 8, 9 + Math.sin(frame * 0.5) * 2, 0, Math.PI * 2);
      context.fill();
    } else if (pose === 'guard') {
      arm(w * 0.1, shoulderY + 6, w * 0.34, headY + headR * 0.5, 11, c.garb);
      arm(-w * 0.05, shoulderY + 18, w * 0.3, headY + headR * 0.9, 11, c.skin);
    } else if (pose === 'hurt') {
      arm(w * 0.1, shoulderY + 6, w * 0.3, shoulderY - 22, 11, c.garb);
      arm(-w * 0.05, shoulderY + 14, -w * 0.3, shoulderY + 30, 11, c.skin);
    } else if (pose === 'win') {
      arm(w * 0.1, shoulderY + 6, w * 0.42, shoulderY - 58, 11, c.garb);
      arm(-w * 0.05, shoulderY + 14, -w * 0.28, shoulderY + 26, 11, c.skin);
      context.fillStyle = c.skin;
      context.beginPath();
      context.arc(w * 0.42, shoulderY - 58, 8, 0, Math.PI * 2);
      context.fill();
    } else if (pose === 'down') {
      arm(w * 0.1, -legH - 8, w * 0.5, -legH - 20, 10, c.garb);
    } else {
      // Idle / walk / jump: guard up.
      const sway = pose === 'walk' ? stepSwing * 0.4 : Math.sin(frame * 0.12) * 2;
      arm(w * 0.1, shoulderY + 6, w * 0.34, headY + headR * 0.4 + sway, 11, c.garb);
      arm(-w * 0.05, shoulderY + 16, w * 0.18, headY + headR * 0.9, 11, c.skin);
    }
  }

  function drawProjectiles(match, frame) {
    for (const p of match.projectiles) {
      const glow = context.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.radius * 2.2);
      glow.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      glow.addColorStop(0.45, 'rgba(255, 120, 30, 0.75)');
      glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffe9a8';
      context.beginPath();
      context.arc(p.x, p.y, p.radius * 0.55, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSparks(match) {
    for (const s of match.sparks) {
      const left = 1 - s.age / s.life;
      context.globalAlpha = left;
      context.fillStyle = s.colour;
      context.beginPath();
      context.arc(s.x, s.y, s.size * left + 1, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawHud(match) {
    const [p1, p2] = match.fighters;
    const barW = 470;
    const barH = 26;
    const y = 26;
    // Health bars, angled toward the centre.
    context.save();
    context.fillStyle = COLOURS.panel;
    context.fillRect(24, y - 8, barW + 16, barH + 52);
    context.fillRect(STAGE.width - 40 - barW, y - 8, barW + 16, barH + 52);
    for (let i = 0; i < 2; i += 1) {
      const f = match.fighters[i];
      const target = f.health;
      shownHealth[i] += (target - shownHealth[i]) * 0.08;
      if (Math.abs(shownHealth[i] - target) < 0.4) shownHealth[i] = target;
      const x0 = i === 0 ? 32 : STAGE.width - 32 - barW;
      const back = i === 0 ? '#5c1a1a' : '#5c1a1a';
      context.fillStyle = '#2a1214';
      context.fillRect(x0, y, barW, barH);
      context.fillStyle = back;
      context.fillRect(x0, y, barW * (shownHealth[i] / MATCH_RULES.health), barH);
      const grad = context.createLinearGradient(x0, y, x0 + barW, y);
      grad.addColorStop(0, '#ffd23e');
      grad.addColorStop(1, '#ff7a1a');
      context.fillStyle = grad;
      const fillW = barW * (target / MATCH_RULES.health);
      if (i === 0) context.fillRect(x0, y, fillW, barH);
      else context.fillRect(x0 + barW - fillW, y, fillW, barH);
      context.strokeStyle = COLOURS.gold;
      context.lineWidth = 2;
      context.strokeRect(x0, y, barW, barH);
      // Name and round pips.
      text(f.def.name, x0, y + barH + 22, 20, COLOURS.ink, 'left', 800);
      for (let pip = 0; pip < MATCH_RULES.winsNeeded; pip += 1) {
        const px = i === 0 ? x0 + 130 + pip * 24 : x0 + barW - 130 - pip * 24;
        context.fillStyle = pip < f.wins ? COLOURS.gold : 'rgba(255,243,224,0.25)';
        context.beginPath();
        context.arc(px, y + barH + 15, 8, 0, Math.PI * 2);
        context.fill();
      }
      // Meter bar under the health.
      const my = y + barH + 34;
      context.fillStyle = '#1c1420';
      context.fillRect(x0, my, barW, 10);
      context.fillStyle = f.meter >= MATCH_RULES.specialCost ? COLOURS.meterFull : COLOURS.meterFill;
      const mw = barW * (f.meter / MATCH_RULES.meterMax);
      if (i === 0) context.fillRect(x0, my, mw, 10);
      else context.fillRect(x0 + barW - mw, my, mw, 10);
      if (f.meter >= MATCH_RULES.specialCost) {
        context.strokeStyle = COLOURS.meterFull;
        context.lineWidth = 1.5;
        context.strokeRect(x0, my, barW, 10);
      }
    }
    context.restore();
    // Timer in the middle.
    const seconds = Math.max(0, Math.ceil(match.timerFrames / 60));
    context.fillStyle = COLOURS.panel;
    context.beginPath();
    context.arc(STAGE.width / 2, 44, 34, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = COLOURS.gold;
    context.lineWidth = 2;
    context.stroke();
    text(String(seconds), STAGE.width / 2, 56, 32, seconds <= 10 ? '#ff6b5e' : COLOURS.ink, 'center', 800);
    text(`ROUND ${match.round}`, STAGE.width / 2, 100, 16, COLOURS.inkDim, 'center', 700);
  }

  function drawBanner(big, small, colour) {
    context.save();
    context.globalAlpha = 0.92;
    context.fillStyle = 'rgba(10, 8, 16, 0.45)';
    context.fillRect(0, 250, STAGE.width, 150);
    context.restore();
    text(big, STAGE.width / 2, 330, 84, colour || COLOURS.ink, 'center', 900);
    if (small) text(small, STAGE.width / 2, 378, 24, COLOURS.inkDim, 'center', 600);
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34 + 64;
    const x = (STAGE.width - width) / 2;
    const y = (STAGE.height - height) / 2;
    context.fillStyle = COLOURS.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || COLOURS.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, STAGE.width / 2, y + 74, 46, COLOURS.ink, 'center', 900);
    lines.forEach((line, i) => {
      text(line, STAGE.width / 2, y + 128 + i * 34, 21, COLOURS.inkDim, 'center', 500);
    });
    if (prompt) text(prompt, STAGE.width / 2, y + height - 30, 22, COLOURS.meterFill, 'center', 700);
  }

  function drawTitle(match, frame) {
    drawStage(frame);
    const [p1, p2] = match.fighters;
    p1.x = 170; p1.y = STAGE.floorY; p1.facing = 1; p1.state = 'idle';
    p2.x = 1110; p2.y = STAGE.floorY; p2.facing = -1; p2.state = 'idle';
    drawFighter(p1, frame);
    drawFighter(p2, frame);
    text('EMBER CLASH', STAGE.width / 2, 128, 92, COLOURS.ink, 'center', 900);
    text('A two-player fighting game — one keyboard, two fighters', STAGE.width / 2, 168, 24, COLOURS.inkDim, 'center', 500);
    drawPanel('How to play', [
      'P1 — A / D move · W jump · S guard · F jab · G kick · H fireball',
      'P2 — ← / → move · ↑ jump · ↓ guard · K jab · L kick · ; special',
      'First to 2 rounds wins. Hold away from your foe to guard.',
      'Meter fills as you fight; at half meter, H / ; spends it on a special.',
    ], 'Press Space to choose your fighters', COLOURS.gold);
  }

  function drawSelect(match, picks, frame) {
    drawStage(frame);
    const [p1, p2] = match.fighters;
    p1.x = 430; p1.y = STAGE.floorY; p1.facing = 1; p1.state = 'idle';
    p2.x = 850; p2.y = STAGE.floorY; p2.facing = -1; p2.state = 'idle';
    drawFighter(p1, frame);
    drawFighter(p2, frame);
    text('CHOOSE YOUR FIGHTER', STAGE.width / 2, 96, 56, COLOURS.ink, 'center', 900);
    const cards = [
      { x: 150, pick: picks[0], label: 'PLAYER 1', keys: 'A / D to pick · F to lock in', colour: COLOURS.playerOne },
      { x: 790, pick: picks[1], label: 'PLAYER 2', keys: '← / → to pick · K to lock in', colour: COLOURS.playerTwo },
    ];
    cards.forEach((card) => {
      const f = card.pick;
      context.fillStyle = COLOURS.panel;
      context.fillRect(card.x, 150, 340, 260);
      context.strokeStyle = card.colour;
      context.lineWidth = 3;
      context.strokeRect(card.x, 150, 340, 260);
      text(card.label, card.x + 170, 196, 24, card.colour, 'center', 800);
      text(f.name, card.x + 170, 248, 44, COLOURS.ink, 'center', 900);
      text(f.epithet, card.x + 170, 282, 18, COLOURS.inkDim, 'center', 500);
      text(`“${f.motto}”`, card.x + 170, 316, 18, COLOURS.meterFill, 'center', 600);
      const words = f.note.split(' ');
      let line = '';
      let ly = 344;
      for (const word of words) {
        if ((line + ' ' + word).trim().length > 38) {
          text(line.trim(), card.x + 170, ly, 15, COLOURS.inkDim, 'center', 500);
          line = word;
          ly += 19;
        } else line += ' ' + word;
      }
      if (line.trim()) text(line.trim(), card.x + 170, ly, 15, COLOURS.inkDim, 'center', 500);
      text(card.keys, card.x + 170, 448, 16, COLOURS.inkDim, 'center', 600);
    });
    text('Same fighter twice is fine — mirrors are allowed.', STAGE.width / 2, 692, 18, COLOURS.inkDim, 'center', 500);
  }

  /** Paint one frame. `screen` carries the kind and the data each screen needs. */
  function draw(match, screen, frame) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = COLOURS.duskTop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = match.shake > 0 ? (Math.random() - 0.5) * match.shake * 2 : 0;
    const shakeY = match.shake > 0 ? (Math.random() - 0.5) * match.shake * 2 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    if (screen.kind === SCREEN_TITLE) {
      drawTitle(match, frame);
      return;
    }
    if (screen.kind === SCREEN_SELECT) {
      drawSelect(match, screen.picks, frame);
      return;
    }

    drawStage(frame);
    for (const fighter of match.fighters) drawFighter(fighter, frame);
    drawProjectiles(match, frame);
    drawSparks(match);
    drawHud(match);

    if (match.phase === 'intro') {
      if (match.phaseFrame < Math.floor(MATCH_RULES.roundIntroFrames * 0.55)) {
        drawBanner(`ROUND ${match.round}`, `${match.fighters[0].def.name}  vs  ${match.fighters[1].def.name}`);
      } else {
        drawBanner('FIGHT!', null, COLOURS.meterFull);
      }
    } else if (match.phase === 'roundEnd') {
      if (match.roundWinner) drawBanner(match.phaseFrame < 40 ? 'K.O.!' : `${match.roundWinner.def.name} TAKES THE ROUND`, null, '#ff6b5e');
      else drawBanner('DRAW', 'Nobody takes the round', COLOURS.inkDim);
    } else if (match.phase === 'matchEnd' || screen.kind === SCREEN_OVER) {
      const winner = match.winner || match.roundWinner;
      if (winner) drawBanner(`${winner.def.name} WINS`, `${winner.def.epithet} — press Space for a rematch`, COLOURS.meterFull);
    }
    if (screen.kind === SCREEN_PAUSED) {
      drawPanel('Paused', ['The fight waits for you.', 'M mutes the sound.'], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
