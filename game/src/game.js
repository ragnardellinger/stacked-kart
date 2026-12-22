// STACKED! — One more crate?
// A kart racer where every crate you pick up stacks onto a wobbling tower on
// your kart: taller tower, higher top speed, worse handling, and one bad
// drift away from toppling a crate into a rival's path. 3 tracks, 3 laps,
// 8 racers, a 12-crate tower and 5 items. Keyboard + mouse, fully offline.

import { TRACKS, RACER_NAMES, RACER_COLORS, ITEM_KINDS } from './tracks.js';
import { drawKart, drawCrate, drawItem, drawProp, drawGantry } from './art.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const SEG_LEN = 200;
const RUMBLE = 3;
const ROAD_W = 2100;
const CAM_H = 1150;
const CAM_DEPTH = 0.84;
const PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 115;
const MAX_TOWER = 12;
const BASE_MAX_SPEED = 11800;

let seed = 1234567;
function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }
function overlap(x1, w1, x2, w2, pct = 1) {
  const h1 = w1 * pct / 2, h2 = w2 * pct / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
}

// ---------------------------------------------------------------- audio
let audioCtx = null, muted = false;
function beep(freq, dur, type = 'square', gain = 0.05, slide = 0) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is decoration */ }
}
const sfx = {
  pickup: () => { beep(660, 0.09); setTimeout(() => beep(990, 0.12), 60); },
  boost: () => beep(220, 0.35, 'sawtooth', 0.04, 660),
  topple: () => beep(300, 0.3, 'triangle', 0.08, -220),
  crash: () => beep(120, 0.25, 'sawtooth', 0.07, -60),
  count: (go) => beep(go ? 880 : 440, go ? 0.4 : 0.15, 'square', 0.06),
  fanfare: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.07), i * 140)),
};

// ---------------------------------------------------------------- road
let segments = [], trackLen = 0, track = TRACKS[0];

function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

function addSegment(curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y: y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    curve, items: [], props: [], boost: null,
    color: Math.floor(n / RUMBLE) % 2,
    fog: 0, clip: 0, looped: false, visible: false,
  });
}

function addRoad(enter, hold, leave, curve, hill) {
  const startY = lastY();
  const endY = startY + hill * 55;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function buildRoad(def) {
  segments = [];
  seed = 987654 + def.id.length * 131;
  for (const [e, h, l, c, hill] of def.script) addRoad(e, h, l, c, hill);
  // Flatten the wrap seam so the start/finish line is level.
  const finalY = lastY();
  segments.forEach((s, i) => {
    s.p1.world.y -= finalY * i / segments.length;
    s.p2.world.y -= finalY * (i + 1) / segments.length;
  });
  trackLen = segments.length * SEG_LEN;
  // Roadside props, deterministic per segment.
  segments.forEach((s, i) => {
    if (i % 4 === 0) {
      const side = (i / 4) % 2 === 0 ? -1 : 1;
      s.props.push({ kind: def.props[Math.floor(rand() * def.props.length)], offset: side * (2.1 + rand() * 1.3), seed: i });
    }
    if (i % 9 === 5) {
      const side = (i % 18 === 5) ? 1 : -1;
      s.props.push({ kind: def.props[Math.floor(rand() * def.props.length)], offset: side * (2.6 + rand() * 1.6), seed: i + 40 });
    }
  });
  // Item rows: mostly crate rows (the decision), sometimes a held item.
  const specials = ['chili', 'oil', 'spring', 'magnet'];
  let row = 0;
  for (let i = 36; i < segments.length - 10; i += 17) {
    if (row % 3 === 2) {
      segments[i].items.push({ kind: specials[Math.floor(row / 3) % 4], x: (row % 2 ? -0.45 : 0.45), taken: false, respawn: 0 });
      segments[i].items.push({ kind: 'crate', x: row % 2 ? 0.5 : -0.5, taken: false, respawn: 0 });
    } else {
      for (const x of [-0.58, 0, 0.58]) segments[i].items.push({ kind: 'crate', x, taken: false, respawn: 0 });
    }
    row++;
  }
  for (let i = 55; i < segments.length - 10; i += 47) {
    segments[i].boost = { x: (i % 94 < 47) ? 0.55 : -0.55 };
    segments[i + 1].boost = segments[i].boost;
  }
}

function findSegment(z) {
  const zz = ((z % trackLen) + trackLen) % trackLen;
  return segments[Math.floor(zz / SEG_LEN) % segments.length];
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

// ---------------------------------------------------------------- state
const game = {
  state: 'menu', // menu | countdown | race | finish | results
  time: 0,
  trackIndex: 0,
  grandPrix: true,
  gpPoints: new Array(8).fill(0),
  countdown: 0,
  shake: 0,
  skyOffset: 0,
  hillOffset: 0,
  message: '',
  messageT: 0,
  shot: null,
};

const player = {
  progress: 0, x: 0, speed: 0, tower: 0, wobble: 0, wobbleV: 0,
  held: null, boostT: 0, hopT: 0, spinT: 0, driftCharge: 0, drifting: false,
  finished: false, finishPos: 0, squashT: 0, magnetT: 0,
};

let rivals = [];
let hazards = [];
let particles = [];
let floaters = [];
let buttons = [];

function makeRivals() {
  rivals = [];
  for (let i = 1; i < 8; i++) {
    rivals.push({
      idx: i, name: RACER_NAMES[i], colors: RACER_COLORS[i],
      progress: -1850 + Math.floor((i - 1) / 2) * 820,
      x: (i % 2 ? -0.45 : 0.45),
      baseSpeed: 0.90 + rand() * 0.085,
      tower: 0, wobble: 0, spinT: 0, finished: false,
      wander: rand() * Math.PI * 2,
    });
  }
}

function startRace(trackIndex) {
  game.trackIndex = trackIndex;
  track = TRACKS[trackIndex];
  buildRoad(track);
  makeRivals();
  hazards = []; particles = []; floaters = [];
  Object.assign(player, {
    progress: -2750, x: 0, speed: 0, tower: 0, wobble: 0, wobbleV: 0,
    held: null, boostT: 0, hopT: 0, spinT: 0, driftCharge: 0,
    finished: false, finishPos: 0, squashT: 0, magnetT: 0,
  });
  game.state = 'countdown';
  game.countdown = 3.4;
  game.message = track.name.toUpperCase();
  game.messageT = 2.2;
}

function racePosition() {
  let pos = 1;
  for (const r of rivals) if (r.progress > player.progress) pos++;
  return pos;
}
function playerLap() {
  return clamp(Math.floor(player.progress / trackLen) + 1, 1, track.laps);
}

function floater(text, x, y, color = '#ffd97a', size = 34) {
  floaters.push({ text, x, y, color, size, t: 0, life: 1.5 });
}
function burst(x, y, n, colors, speed = 260, size = 5, gravity = 500) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, v = speed * (0.3 + rand() * 0.9);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4,
      life: 0.5 + rand() * 0.7, t: 0, size: size * (0.5 + rand()),
      color: colors[Math.floor(rand() * colors.length)], gravity,
    });
  }
}

// ---------------------------------------------------------------- items
function gainCrate(fromMagnet) {
  if (player.tower >= MAX_TOWER) {
    player.boostT = Math.max(player.boostT, 0.8);
    floater('TOWER FULL — BOOST!', W / 2, H * 0.34, '#ffb347', 30);
    return;
  }
  player.tower++;
  player.wobbleV += (rand() - 0.5) * 0.9;
  floater(`+1 CRATE  (${player.tower}/${MAX_TOWER})`, W / 2, H * 0.34, '#ffd97a', 32);
  burst(W / 2 + 90, H - 260 - player.tower * 26, 14, ['#ffd97a', '#f2b234', '#fff3c4'], 200, 5);
  sfx.pickup();
  if (fromMagnet) floater('MAGNET!', W / 2, H * 0.27, '#ff4fa3', 28);
}

function toppleCrate(reason) {
  if (player.tower <= 0) return;
  player.tower--;
  hazards.push({ z: ((player.progress - 500) % trackLen + trackLen) % trackLen, x: player.x, kind: 'crate', grace: 1.2 });
  floater(reason || 'TOPPLE!', W / 2, H * 0.30, '#ff6a4d', 40);
  game.shake = Math.max(game.shake, 7);
  sfx.topple();
}

function useItem() {
  if (game.state !== 'race' || player.finished) return;
  if (player.held === 'chili') {
    player.boostT = 2.2; player.held = null;
    floater('CHILI BOOST!', W / 2, H * 0.34, '#ff6a4d', 36); sfx.boost();
  } else if (player.held === 'oil') {
    hazards.push({ z: ((player.progress - 600) % trackLen + trackLen) % trackLen, x: player.x, kind: 'oil', grace: 1.2 });
    player.held = null;
    floater('OIL DROPPED!', W / 2, H * 0.34, '#8b90ff', 32); sfx.pickup();
  } else if (player.held === 'spring') {
    player.hopT = 0.62; player.held = null;
    floater('SPRING HOP!', W / 2, H * 0.34, '#37e0d4', 36); sfx.boost();
  } else if (player.held === 'magnet') {
    player.magnetT = 2.5; player.held = null;
    floater('MAGNET ON!', W / 2, H * 0.34, '#ff4fa3', 36); sfx.pickup();
  } else if (player.tower > 0) {
    // Spend the top crate: lob it behind as a hazard, take the burst.
    player.tower--;
    hazards.push({ z: ((player.progress - 700) % trackLen + trackLen) % trackLen, x: player.x, kind: 'crate', grace: 1.2 });
    player.boostT = Math.max(player.boostT, 0.9);
    floater('CRATE LOBBED!', W / 2, H * 0.34, '#ffd97a', 34); sfx.boost();
  }
}

// ---------------------------------------------------------------- input
const keys = {};
let mouseSteer = 0, mouseDown = false;
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') useItem();
  if (e.key.toLowerCase() === 'm') muted = !muted;
  if (e.key.toLowerCase() === 'r' && game.state !== 'menu') startRace(game.trackIndex);
  if (e.key === 'Escape' && game.state !== 'menu') game.state = 'menu';
  if (e.key === 'Enter' && game.state === 'menu') { game.gpPoints = new Array(8).fill(0); startRace(game.trackIndex); }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * W;
  const my = (e.clientY - rect.top) / rect.height * H;
  mouseDown = true;
  mouseSteer = mx < W / 2 ? -1 : 1;
  for (const b of buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { b.action(); return; }
  }
  if (game.state === 'race' && my > H * 0.8) useItem();
});
window.addEventListener('pointerup', () => { mouseDown = false; mouseSteer = 0; });

function input() {
  return {
    left: keys['arrowleft'] || keys['a'] || (mouseDown && mouseSteer < 0),
    right: keys['arrowright'] || keys['d'] || (mouseDown && mouseSteer > 0),
    up: keys['arrowup'] || keys['w'],
    down: keys['arrowdown'] || keys['s'],
    drift: keys['shift'],
  };
}

// ---------------------------------------------------------------- update
function updatePlayer(dt) {
  const inp = input();
  const seg = findSegment(player.progress);
  const speedPct = player.speed / BASE_MAX_SPEED;
  const towerBonus = 1 + player.tower * 0.024;
  let maxSpeed = BASE_MAX_SPEED * towerBonus;
  if (player.boostT > 0) maxSpeed *= 1.42;
  if (player.spinT > 0) maxSpeed *= 0.25;

  const steerPower = 2.35 * (1 - player.tower * 0.018);
  const dx = dt * steerPower * clamp(speedPct * 1.6, 0, 1);
  let steer = 0;
  if (inp.left) steer -= 1;
  if (inp.right) steer += 1;
  player.steerVis = lerp(player.steerVis || 0, steer, dt * 10);

  const drifting = inp.drift && steer !== 0 && speedPct > 0.35 && player.hopT <= 0;
  if (drifting) {
    player.driftCharge = Math.min(1.6, player.driftCharge + dt);
    player.wobbleV += steer * dt * (1.1 + player.tower * 0.16);
    if (rand() < 0.85) {
      particles.push({
        x: W / 2 - steer * 150 + (rand() - 0.5) * 60, y: H - 58,
        vx: -steer * (140 + rand() * 220), vy: -60 - rand() * 160,
        life: 0.35 + rand() * 0.3, t: 0, size: 3 + rand() * 4,
        color: rand() < 0.5 ? '#ffd97a' : '#ff9a3d', gravity: 700,
      });
    }
    if (rand() < 0.5) {
      particles.push({
        x: W / 2 - steer * 130, y: H - 66, vx: -steer * 60, vy: -40 - rand() * 60,
        life: 0.7, t: 0, size: 12 + rand() * 16, color: 'rgba(240,235,255,0.35)', gravity: -60,
      });
    }
  } else if (player.drifting && player.driftCharge > 0.55) {
    player.boostT = Math.max(player.boostT, 0.5 + player.driftCharge * 0.5);
    floater('DRIFT BOOST!', W / 2, H * 0.38, '#37e0d4', 30);
    sfx.boost();
    player.driftCharge = 0;
  } else if (!inp.drift) player.driftCharge = 0;
  player.drifting = drifting;

  player.x += steer * dx * (drifting ? 1.45 : 1);
  player.x -= dx * speedPct * seg.curve * 0.32; // centrifugal push

  if (inp.up || game.shot) player.speed += BASE_MAX_SPEED * 0.42 * dt * (player.boostT > 0 ? 1.7 : 1);
  else if (inp.down) player.speed -= BASE_MAX_SPEED * 0.9 * dt;
  else player.speed -= BASE_MAX_SPEED * 0.16 * dt;
  if (Math.abs(player.x) > 1 && player.hopT <= 0) {
    if (player.speed > BASE_MAX_SPEED * 0.38) player.speed -= BASE_MAX_SPEED * 0.85 * dt;
    if (speedPct > 0.3 && rand() < 0.6) {
      particles.push({
        x: W / 2 + (rand() - 0.5) * 260, y: H - 52, vx: (rand() - 0.5) * 160, vy: -80 - rand() * 120,
        life: 0.6, t: 0, size: 8 + rand() * 14, color: 'rgba(190,150,110,0.5)', gravity: 300,
      });
    }
    player.wobbleV += (rand() - 0.5) * dt * 3;
  }
  player.speed = clamp(player.speed, 0, maxSpeed);
  player.x = clamp(player.x, -2.4, 2.4);
  player.progress += player.speed * dt;

  // Tower wobble: a spring that gets lazier and wilder as the pile grows.
  const stiffness = 26 - player.tower * 1.15;
  const damping = 4.6 - player.tower * 0.16;
  player.wobbleV += (-stiffness * player.wobble - damping * player.wobbleV) * dt;
  player.wobbleV += steer * dt * player.tower * 0.22;
  player.wobble += player.wobbleV * dt;
  if (Math.abs(player.wobble) > 1.05 && player.tower > 0) {
    toppleCrate('TOO WOBBLY — TOPPLE!');
    player.wobble *= 0.35; player.wobbleV *= 0.3;
  }

  if (player.boostT > 0) player.boostT -= dt;
  if (player.spinT > 0) player.spinT -= dt;
  if (player.squashT > 0) player.squashT -= dt;
  if (player.hopT > 0) {
    player.hopT -= dt;
    if (player.hopT <= 0) { player.squashT = 0.22; game.shake = Math.max(game.shake, 3); }
  }
  if (player.magnetT > 0) {
    player.magnetT -= dt;
    if (rand() < dt * 1.4) gainCrate(true);
  }

  // Pickups on the player's segment and the next.
  for (const s of [seg, segments[(seg.index + 1) % segments.length]]) {
    for (const item of s.items) {
      if (!item.taken && player.hopT <= 0.35 && overlap(player.x, 0.62, item.x, 0.5)) {
        item.taken = true; item.respawn = 14;
        if (item.kind === 'crate') gainCrate(false);
        else {
          player.held = item.kind;
          floater(ITEM_KINDS[item.kind].label + '!', W / 2, H * 0.34, ITEM_KINDS[item.kind].color, 34);
          sfx.pickup();
        }
      }
    }
    if (s.boost && overlap(player.x, 0.6, s.boost.x, 0.55) && player.boostT <= 0) {
      player.boostT = 1.1;
      floater('BOOST PAD!', W / 2, H * 0.38, '#37e0d4', 28);
      sfx.boost();
    }
  }
  for (const s of segments) for (const item of s.items) {
    if (item.taken && item.respawn > 0) { item.respawn -= dt; if (item.respawn <= 0) item.taken = false; }
  }

  // Hazards.
  const pz = ((player.progress % trackLen) + trackLen) % trackLen;
  for (const hz of hazards) {
    if (hz.grace > 0) { hz.grace -= dt; continue; }
    let dz = Math.abs(hz.z - pz); dz = Math.min(dz, trackLen - dz);
    if (dz < 170 && overlap(player.x, 0.6, hz.x, 0.5) && player.hopT <= 0.2) {
      hz.dead = true;
      if (hz.kind === 'oil') {
        player.spinT = 1.1; player.wobbleV += 2.4;
        floater('OIL! SPIN OUT!', W / 2, H * 0.32, '#8b90ff', 38);
      } else {
        player.speed *= 0.45; player.wobbleV += (rand() < 0.5 ? -1 : 1) * 2.0;
        floater('CRATE IN THE ROAD!', W / 2, H * 0.32, '#ff6a4d', 36);
        if (player.tower >= 8) toppleCrate('CRASH — TOPPLE!');
      }
      game.shake = Math.max(game.shake, 9);
      sfx.crash();
    }
  }
  hazards = hazards.filter(h => !h.dead);

  // Rival contact: a nudge that threatens the tower.
  for (const r of rivals) {
    const dz = r.progress - player.progress;
    if (Math.abs(dz) < 260 && overlap(player.x, 0.66, r.x, 0.66) && player.hopT <= 0.2) {
      player.wobbleV += (player.x < r.x ? -1 : 1) * dt * 9;
      player.speed = Math.min(player.speed, BASE_MAX_SPEED * 0.82);
      if (rand() < dt * 2) floater('BUMP!', W / 2 + (player.x < r.x ? -220 : 220), H * 0.42, '#fff3c4', 26);
    }
  }

  // Finish.
  if (!player.finished && player.progress >= track.laps * trackLen) {
    player.finished = true;
    player.finishPos = racePosition();
    game.state = 'finish';
    game.finishT = 0;
    const pts = [10, 8, 6, 5, 4, 3, 2, 1][player.finishPos - 1] || 1;
    game.gpPoints[0] += pts;
    for (const r of rivals) game.gpPoints[r.idx] += [10, 8, 6, 5, 4, 3, 2, 1][clamp(1 + rivals.filter(o => o !== r && o.progress > r.progress).length + (player.progress > r.progress ? 1 : 0), 1, 8) - 1] || 1;
    burst(W / 2, H * 0.3, 130, ['#ffd97a', '#ff4fa3', '#37e0d4', '#f59b23', '#f4f1ff'], 420, 6, 420);
    sfx.fanfare();
  }
}

function updateRivals(dt) {
  for (const r of rivals) {
    if (r.finished) { r.progress += BASE_MAX_SPEED * 0.5 * dt; continue; }
    const gap = r.progress - player.progress;
    const rubber = clamp(1 - gap / 90000, 0.90, 1.10);
    let speed = BASE_MAX_SPEED * r.baseSpeed * rubber * (1 + r.tower * 0.02);
    if (r.spinT > 0) { r.spinT -= dt; speed *= 0.22; }
    r.progress += speed * dt;
    r.wander += dt * 0.7;
    const seg = findSegment(r.progress);
    const targetX = Math.sin(r.wander) * 0.55 - seg.curve * 0.06;
    r.x = lerp(r.x, clamp(targetX, -0.8, 0.8), dt * 0.8);
    r.wobble = Math.sin(game.time * 2.4 + r.idx * 1.7) * (0.12 + r.tower * 0.05);
    // Rivals stack too, and occasionally shed a crate.
    if (rand() < dt * 0.10 && r.tower < 10) r.tower++;
    if (rand() < dt * 0.016 && r.tower > 2) {
      r.tower--;
      hazards.push({ z: ((r.progress - 500) % trackLen + trackLen) % trackLen, x: r.x, kind: 'crate', grace: 0.4 });
    }
    const rz = ((r.progress % trackLen) + trackLen) % trackLen;
    for (const hz of hazards) {
      if (hz.grace > 0) continue;
      let dz = Math.abs(hz.z - rz); dz = Math.min(dz, trackLen - dz);
      if (dz < 160 && overlap(r.x, 0.6, hz.x, 0.5) && r.spinT <= 0) {
        hz.dead = true; r.spinT = 1.3;
        if (r.tower > 0) r.tower--;
        const ahead = r.progress - player.progress;
        if (ahead > 0 && ahead < 9000) floater(r.name + ' SPIN OUT!', W / 2 + r.x * 260, H * 0.36, '#37e0d4', 30);
      }
    }
    if (r.progress >= track.laps * trackLen) r.finished = true;
  }
  hazards = hazards.filter(h => !h.dead);
}

function updateFx(dt) {
  for (const p of particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt;
  }
  particles = particles.filter(p => p.t < p.life);
  for (const f of floaters) { f.t += dt; f.y -= dt * 46; }
  floaters = floaters.filter(f => f.t < f.life);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 26);
  if (game.messageT > 0) game.messageT -= dt;
}

// ---------------------------------------------------------------- render
function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function renderSky() {
  const horizon = H * 0.52;
  const g = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  track.sky.forEach((c, i) => g.addColorStop(i / (track.sky.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, horizon + 60);
  // sun / moon with glow
  const sunX = W * 0.72 - game.skyOffset * 0.4;
  const sunY = horizon - 120;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  sg.addColorStop(0, track.sun); sg.addColorStop(0.25, track.sun + 'cc'); sg.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = track.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, track.id === 'neon' ? 34 : 52, 0, Math.PI * 2); ctx.fill();
  if (track.id === 'neon') {
    ctx.fillStyle = track.sky[1];
    ctx.beginPath(); ctx.arc(sunX + 16, sunY - 10, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173) % W, sy = (i * 97) % (horizon - 90);
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  // drifting clouds
  ctx.fillStyle = track.id === 'neon' ? 'rgba(90,80,160,0.35)' : 'rgba(255,235,220,0.5)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 337 + game.time * (6 + i * 2) - game.skyOffset * (0.2 + i * 0.05)) % (W + 320)) - 160;
    const cy = 46 + i * 34;
    for (const [ox, oy, r] of [[0, 0, 44], [38, 6, 32], [-40, 8, 30], [8, -14, 30]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r * 1.5, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // far silhouette ridge / skyline
  ctx.fillStyle = track.far;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= W; x += 32) {
    const wx = x + game.skyOffset * 0.7;
    let y;
    if (track.id === 'neon') y = horizon - 40 - Math.abs(Math.sin(Math.floor(wx / 64) * 2.7)) * 130;
    else if (track.id === 'canyon') y = horizon - 46 - Math.abs(Math.sin(wx * 0.004)) * 92 - Math.sin(wx * 0.013) * 16;
    else y = horizon - 34 - Math.abs(Math.sin(wx * 0.0035)) * 74 - Math.sin(wx * 0.011) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, horizon); ctx.closePath(); ctx.fill();
  // harbour cranes / mid layer
  ctx.fillStyle = track.mid;
  if (track.id === 'harbor') {
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 430 - game.skyOffset * 1.1) % (W + 500) + W + 500) % (W + 500) - 250;
      ctx.fillRect(cx, horizon - 150, 14, 150);
      ctx.fillRect(cx + 90, horizon - 150, 14, 150);
      ctx.fillRect(cx - 30, horizon - 164, 210, 16);
      ctx.fillRect(cx + 130, horizon - 148, 5, 52);
      ctx.fillRect(cx + 112, horizon - 96, 42, 26);
    }
    // container stacks along the quay
    const cols = ['#7c3a4a', '#2a5a6b', '#8c5a2a', '#3a4a7c'];
    for (let i = 0; i < 14; i++) {
      const cx = ((i * 150 - game.skyOffset * 1.5) % (W + 300) + W + 300) % (W + 300) - 150;
      ctx.fillStyle = cols[i % 4];
      ctx.fillRect(cx, horizon - 34 - (i % 3) * 22, 110, 24 + (i % 3) * 22);
    }
    ctx.fillStyle = track.mid;
  }
  ctx.beginPath();
  ctx.moveTo(0, horizon + 4);
  for (let x = 0; x <= W; x += 32) {
    const wx = x + game.skyOffset * 1.4;
    ctx.lineTo(x, horizon - 8 - Math.abs(Math.sin(wx * 0.006 + 2)) * 40);
  }
  ctx.lineTo(W, horizon + 4); ctx.closePath(); ctx.fill();
  // birds
  if (track.id !== 'neon') {
    ctx.strokeStyle = 'rgba(30,20,50,0.8)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 281 + game.time * 26) % (W + 160)) - 80;
      const by = 92 + i * 26 + Math.sin(game.time * 2 + i) * 7;
      const flap = Math.sin(game.time * 9 + i * 2) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
      ctx.stroke();
    }
  }
  // ground base below horizon
  ctx.fillStyle = track.groundB;
  ctx.fillRect(0, horizon, W, H - horizon);
  if (track.id === 'harbor') {
    ctx.fillStyle = track.water;
    ctx.fillRect(0, horizon, W, 26);
    ctx.fillStyle = 'rgba(255,190,110,0.5)';
    for (let i = 0; i < 26; i++) {
      const gx = (i * 211 + Math.sin(game.time * 3 + i) * 18 - game.skyOffset * 2) % W;
      ctx.fillRect(((gx % W) + W) % W, horizon + 4 + (i % 4) * 6, 26 + (i % 3) * 14, 2.4);
    }
  }
}

function renderRoad() {
  const cameraZ = ((player.progress - PLAYER_Z) % trackLen + trackLen) % trackLen;
  const base = findSegment(cameraZ);
  const basePct = (cameraZ % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(player.progress);
  const playerPct = (((player.progress % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  game.skyOffset += playerSeg.curve * (player.speed / BASE_MAX_SPEED) * 0.016 * 14;

  let maxy = H;
  let x = 0, dx = -(base.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(base.index + n) % segments.length];
    seg.looped = seg.index < base.index;
    seg.fog = Math.pow(n / DRAW_DIST, 1.6) * 0.82;
    seg.clip = maxy;
    const camZ = cameraZ - (seg.looped ? trackLen : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAM_H, camZ);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAM_H, camZ);
    x += dx; dx += seg.curve;
    seg.visible = false;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    seg.visible = true;
    drawn.push(seg);

    const c = seg.color;
    const x1 = seg.p1.screen.x, y1 = seg.p1.screen.y, w1 = seg.p1.screen.w;
    const x2 = seg.p2.screen.x, y2 = seg.p2.screen.y, w2 = seg.p2.screen.w;
    // ground with mow / strata stripes
    ctx.fillStyle = c ? track.groundA : track.groundB;
    ctx.fillRect(0, y2, W, y1 - y2);
    if (track.id === 'harbor' && seg.index % 6 < 3) {
      ctx.fillStyle = 'rgba(39,75,115,0.55)';
      ctx.fillRect(0, y2, Math.max(0, x1 - w1 * 1.7), y1 - y2);
      ctx.fillRect(x1 + w1 * 1.7, y2, W, y1 - y2);
    }
    const r1 = w1 / 7, r2 = w2 / 7;
    polygon(x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, c ? track.rumbleA : track.rumbleB);
    polygon(x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, c ? track.rumbleA : track.rumbleB);
    polygon(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, c ? track.roadA : track.roadB);
    // asphalt speckle sheen
    if (seg.index % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(x1 - w1 * 0.6, y2, w1 * 1.2, Math.max(1, y1 - y2));
    }
    // lane dashes
    if (c) {
      const lw1 = w1 * 0.018, lw2 = w2 * 0.018;
      for (const laneX of [-1 / 3, 1 / 3]) {
        polygon(x1 + laneX * w1 - lw1, y1, x1 + laneX * w1 + lw1, y1,
          x2 + laneX * w2 + lw2, y2, x2 + laneX * w2 - lw2, y2, track.lane);
      }
    }
    // boost pad
    if (seg.boost) {
      const bx1 = x1 + seg.boost.x * w1, bx2 = x2 + seg.boost.x * w2;
      const pulse = 0.65 + Math.sin(game.time * 7) * 0.3;
      ctx.fillStyle = `rgba(55,224,212,${pulse})`;
      polygon(bx1 - w1 * 0.2, y1, bx1 + w1 * 0.2, y1, bx2 + w2 * 0.2, y2, bx2 - w2 * 0.2, y2, ctx.fillStyle);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      polygon(bx1 - w1 * 0.1, y1, bx1, y1 - (y1 - y2) * 0.9, bx1 + w1 * 0.1, y1, bx1, y1, ctx.fillStyle);
    }
    // start/finish chequers
    if (seg.index < 2) {
      const sq = 8;
      for (let i = 0; i < sq; i++) {
        ctx.fillStyle = (i + seg.index) % 2 ? '#14101f' : '#f4f1ff';
        const fx1 = x1 - w1 + (2 * w1 * i) / sq, fx2 = x1 - w1 + (2 * w1 * (i + 1)) / sq;
        const gx1 = x2 - w2 + (2 * w2 * i) / sq, gx2 = x2 - w2 + (2 * w2 * (i + 1)) / sq;
        polygon(fx1, y1, fx2, y1, gx2, y2, gx1, y2, ctx.fillStyle);
      }
    }
    if (seg.fog > 0.02) {
      ctx.fillStyle = track.fog + seg.fog.toFixed(3) + ')';
      ctx.fillRect(0, y2, W, y1 - y2);
    }
    maxy = y1;
  }

  // Sprites far to near: props, gantry, items, hazards, rivals.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    const scale = seg.p1.screen.scale;
    const sx = seg.p1.screen.x, sy = seg.p1.screen.y;
    for (const prop of seg.props) {
      const px = sx + scale * prop.offset * ROAD_W * W / 2;
      const ph = scale * 1180 * W / 2;
      if (ph < 6 || px < -ph || px > W + ph) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip + 4); ctx.clip();
      drawProp(ctx, px, sy, ph, prop.kind, game.time, prop.seed);
      ctx.restore();
    }
    if (seg.index === 0) {
      const halfW = seg.p1.screen.w;
      const gh = scale * 1550 * W / 2;
      if (gh > 30) {
        drawGantry(ctx, sx, sy, halfW, gh, game.state === 'countdown' ? 'START' : 'FINISH',
          game.state === 'countdown' ? clamp(Math.floor(3.4 - game.countdown), 0, 3) : undefined);
      }
    }
    for (const item of seg.items) {
      if (item.taken) continue;
      const ix = sx + scale * item.x * ROAD_W * W / 2;
      const iw = scale * 310 * W / 2;
      if (iw < 5) continue;
      drawItem(ctx, ix, sy - iw * 0.72, iw, item.kind, game.time);
    }
    for (const hz of hazards) {
      const hzSeg = Math.floor(hz.z / SEG_LEN) % segments.length;
      if (hzSeg !== seg.index) continue;
      const hx = sx + scale * hz.x * ROAD_W * W / 2;
      if (hz.kind === 'oil') {
        ctx.fillStyle = 'rgba(18,18,34,0.88)';
        ctx.beginPath();
        ctx.ellipse(hx, sy, scale * 620 * W / 2, scale * 150 * W / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(139,144,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(hx - scale * 180 * W / 2, sy - 2, scale * 200 * W / 2, scale * 44 * W / 2, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawCrate(ctx, hx, sy - scale * 300 * W / 2, scale * 620 * W / 2, 0.4, false);
      }
    }
    for (const r of rivals) {
      const rz = ((r.progress % trackLen) + trackLen) % trackLen;
      if (Math.floor(rz / SEG_LEN) % segments.length !== seg.index) continue;
      const pct = (rz % SEG_LEN) / SEG_LEN;
      const rx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) +
        lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct) * r.x * ROAD_W * W / 2;
      const ry = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const rw = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct) * 980 * W / 2;
      if (rw < 8) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip + rw * 0.1); ctx.clip();
      const spinAngle = r.spinT > 0 ? Math.sin(game.time * 14 + r.idx) * 0.8 : 0;
      drawKart(ctx, rx, ry, rw, r.colors, {
        tower: r.tower, wobble: r.wobble, time: game.time + r.idx,
        lean: spinAngle, spin: game.time * 300,
        bounce: Math.sin(game.time * 17 + r.idx * 3) * rw * 0.006,
      });
      ctx.restore();
      if (rw > 90 && rw < 205 && game.state !== 'countdown') {
        ctx.font = `800 ${clamp(rw * 0.11, 11, 20)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(10,6,20,0.55)';
        const label = r.name;
        const tw = ctx.measureText(label).width + 16;
        ctx.beginPath(); ctx.roundRect(rx - tw / 2, ry - rw * 1.02 - r.tower * rw * 0.09, tw, 24, 12); ctx.fill();
        ctx.fillStyle = '#f4f1ff';
        ctx.fillText(label, rx, ry - rw * 1.02 - r.tower * rw * 0.09 + 17);
      }
    }
  }
}

function renderPlayer() {
  const hopY = player.hopT > 0 ? -Math.sin((0.62 - player.hopT) / 0.62 * Math.PI) * 120 : 0;
  const bounce = Math.sin(game.time * 19) * 2.2 * clamp(player.speed / BASE_MAX_SPEED, 0, 1);
  const squash = player.squashT > 0 ? 0.88 : 1;
  const spinAngle = player.spinT > 0 ? Math.sin(game.time * 13) * 0.7 : 0;
  // speed lines at boost
  if (player.boostT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + game.time * 2;
      const r1 = 330 + (i % 3) * 60, r2 = r1 + 90;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * r2, H / 2 + Math.sin(a) * r2 * 0.62);
      ctx.stroke();
    }
  }
  drawKart(ctx, W / 2, H - 26 + hopY + bounce, 440, RACER_COLORS[0], {
    tower: player.tower,
    wobble: player.wobble,
    steer: player.steerVis || 0,
    time: game.time,
    lean: spinAngle + (player.drifting ? (player.steerVis || 0) * 0.10 : 0),
    flame: player.boostT > 0,
    spin: player.progress * 0.6,
    squash,
  });
}

function renderHud() {
  ctx.fillStyle = 'rgba(16,12,32,0.62)';
  ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = 'rgba(255,217,122,0.9)';
  ctx.fillRect(0, 46, W, 2);
  ctx.textBaseline = 'middle';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(`LAP ${playerLap()}/${track.laps}`, 22, 24);
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(`POS ${racePosition()}/8`, 168, 24);
  // tower meter: twelve crate pips + wobble bar
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText('TOWER', 318, 24);
  for (let i = 0; i < MAX_TOWER; i++) {
    ctx.fillStyle = i < player.tower ? '#f2b234' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(386 + i * 17, 13, 13, 20);
    ctx.strokeStyle = 'rgba(90,50,10,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(386 + i * 17, 13, 13, 20);
  }
  const wob = clamp(Math.abs(player.wobble), 0, 1.1) / 1.1;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(606, 17, 110, 12);
  ctx.fillStyle = wob > 0.75 ? '#e23b3b' : wob > 0.45 ? '#ffb347' : '#3fae4a';
  ctx.fillRect(606, 17, 110 * wob, 12);
  ctx.fillStyle = '#f4f1ff';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('WOBBLE', 606, 39);
  // held item
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('ITEM [SPACE]', 748, 24);
  if (player.held) drawItem(ctx, 872, 22, 30, player.held, game.time);
  else if (player.tower > 0) drawCrate(ctx, 872, 23, 30, 0.05, false);
  else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('—', 866, 24);
  }
  ctx.textAlign = 'right';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(`${Math.round(player.speed / BASE_MAX_SPEED * 148)} km/h`, W - 22, 24);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,241,255,0.75)';
  ctx.fillText(track.name, W - 190, 24);
}

function renderFx() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of floaters) {
    const scale = 1 + Math.max(0, 0.25 - f.t) * 1.6;
    ctx.globalAlpha = clamp(1.6 - f.t / f.life, 0, 1);
    ctx.font = `900 ${f.size * scale}px system-ui, sans-serif`;
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(16,12,32,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  if (game.messageT > 0 && game.state !== 'menu') {
    ctx.globalAlpha = clamp(game.messageT, 0, 1);
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(16,12,32,0.85)';
    ctx.strokeText(game.message, W / 2, H * 0.20);
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(game.message, W / 2, H * 0.20);
    ctx.globalAlpha = 1;
  }
}

function button(x, y, w, h, label, action, primary) {
  buttons.push({ x, y, w, h, action });
  ctx.fillStyle = primary ? '#e23b3b' : 'rgba(244,241,255,0.12)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = primary ? '#ffd97a' : 'rgba(244,241,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
  ctx.fillStyle = '#f4f1ff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

function renderMenu() {
  track = TRACKS[game.trackIndex];
  if (!segments.length) { buildRoad(track); makeRivals(); }
  renderSky();
  renderRoad();
  ctx.fillStyle = 'rgba(14,10,30,0.38)';
  ctx.fillRect(0, 0, W, H);
  // hero kart with a proud tower
  drawKart(ctx, W * 0.30, H - 70, 520, RACER_COLORS[0], {
    tower: 9, wobble: Math.sin(game.time * 1.7) * 0.34, time: game.time,
    steer: Math.sin(game.time * 0.9) * 0.4, flame: false, spin: game.time * 120,
  });
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 104px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(16,12,32,0.9)';
  ctx.strokeText('STACKED!', 56, 108);
  const tg = ctx.createLinearGradient(0, 50, 0, 160);
  tg.addColorStop(0, '#ffe9b0'); tg.addColorStop(0.55, '#ffb347'); tg.addColorStop(1, '#e2603f');
  ctx.fillStyle = tg;
  ctx.fillText('STACKED!', 56, 108);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText('One more crate? Taller tower, faster kart,', 60, 182);
  ctx.fillText('one bad drift from disaster.', 60, 220);
  // track cards
  buttons = [];
  TRACKS.forEach((t, i) => {
    const x = 700, y = 120 + i * 104, w = 500, h = 88;
    const sel = i === game.trackIndex;
    buttons.push({ x, y, w, h, action: () => { game.trackIndex = i; track = t; buildRoad(t); } });
    ctx.fillStyle = sel ? 'rgba(226,59,59,0.88)' : 'rgba(20,16,44,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd97a' : 'rgba(244,241,255,0.35)';
    ctx.lineWidth = sel ? 3 : 1.5;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.stroke();
    const sg = ctx.createLinearGradient(x, y, x + w, y);
    t.sky.forEach((c, j) => sg.addColorStop(j / (t.sky.length - 1), c));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(x + 14, y + 14, 92, h - 28, 10); ctx.fill();
    ctx.fillStyle = '#f4f1ff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${t.name}`, x + 126, y + 32);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,241,255,0.85)';
    ctx.fillText(t.tagline, x + 126, y + 62);
  });
  button(700, 448, 240, 64, game.grandPrix ? 'GRAND PRIX: 3' : 'SINGLE RACE', () => { game.grandPrix = !game.grandPrix; }, false);
  button(960, 448, 240, 64, 'START ▶', () => { game.gpPoints = new Array(8).fill(0); startRace(game.trackIndex); }, true);
  ctx.textAlign = 'left';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,241,255,0.92)';
  ctx.fillText('↑/W drive · ←→ steer · SHIFT drift · SPACE item / lob crate · M mute · R restart', 60, H - 34);
  renderFx();
}

function renderCountdown() {
  renderSky(); renderRoad(); renderPlayer(); renderHud(); renderFx();
  const n = Math.ceil(game.countdown - 0.4);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 120px system-ui, sans-serif';
  ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(16,12,32,0.9)';
  const label = game.countdown <= 0.4 ? 'GO!' : String(clamp(n, 1, 3));
  ctx.strokeText(label, W / 2, H * 0.34);
  ctx.fillStyle = game.countdown <= 0.4 ? '#3fae4a' : '#ffd97a';
  ctx.fillText(label, W / 2, H * 0.34);
  ctx.font = '800 23px system-ui, sans-serif';
  const hint = 'Grab crates to stack your tower — taller is faster, and wobblier!';
  const hw = ctx.measureText(hint).width + 36;
  ctx.fillStyle = 'rgba(16,12,32,0.72)';
  ctx.beginPath(); ctx.roundRect(W / 2 - hw / 2, H * 0.115, hw, 40, 20); ctx.fill();
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(hint, W / 2, H * 0.115 + 21);
}

function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th'); }

function renderFinish() {
  renderSky(); renderRoad(); renderPlayer(); renderHud(); renderFx();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = player.finishPos === 1 ? '🏁 1ST PLACE!' : `FINISH — ${ordinal(player.finishPos).toUpperCase()}!`;
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.lineWidth = 13; ctx.strokeStyle = 'rgba(16,12,32,0.9)';
  ctx.strokeText(label, W / 2, H * 0.22);
  ctx.fillStyle = player.finishPos === 1 ? '#ffd97a' : '#f4f1ff';
  ctx.fillText(label, W / 2, H * 0.22);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(`Tower standing: ${player.tower}/${MAX_TOWER} crates`, W / 2, H * 0.315);
}

function renderResults() {
  renderSky(); renderRoad(); renderPlayer();
  ctx.fillStyle = 'rgba(14,10,30,0.66)';
  ctx.fillRect(0, 0, W, H);
  const order = [{ name: 'YOU', pts: game.gpPoints[0], idx: 0 },
    ...rivals.map(r => ({ name: r.name, pts: game.gpPoints[r.idx], idx: r.idx }))]
    .sort((a, b) => b.pts - a.pts);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(game.grandPrix ? 'GRAND PRIX STANDINGS' : 'RESULTS', W / 2, 92);
  order.forEach((row, i) => {
    const y = 158 + i * 52;
    ctx.fillStyle = row.idx === 0 ? 'rgba(226,59,59,0.85)' : 'rgba(244,241,255,0.10)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 320, y - 22, 640, 44, 12); ctx.fill();
    drawKart(ctx, W / 2 - 262, y + 20, 74, RACER_COLORS[row.idx], { tower: row.idx === 0 ? player.tower : 3, time: game.time });
    ctx.textAlign = 'left';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillStyle = '#f4f1ff';
    ctx.fillText(`${i + 1}. ${row.name}`, W / 2 - 200, y);
    ctx.textAlign = 'right';
    ctx.fillText(`${row.pts} pts`, W / 2 + 290, y);
  });
  buttons = [];
  const lastTrack = game.trackIndex >= TRACKS.length - 1;
  if (game.grandPrix && !lastTrack) {
    button(W / 2 - 260, H - 96, 240, 60, 'NEXT TRACK ▶', () => startRace(game.trackIndex + 1), true);
  } else {
    button(W / 2 - 260, H - 96, 240, 60, 'RACE AGAIN', () => { game.gpPoints = new Array(8).fill(0); startRace(game.grandPrix ? 0 : game.trackIndex); }, true);
  }
  button(W / 2 + 20, H - 96, 240, 60, 'MENU', () => { game.state = 'menu'; }, false);
  renderFx();
}

function render() {
  ctx.save();
  if (game.shake > 0) ctx.translate((rand() - 0.5) * game.shake, (rand() - 0.5) * game.shake);
  if (game.state === 'menu') renderMenu();
  else if (game.state === 'countdown') renderCountdown();
  else if (game.state === 'finish') renderFinish();
  else if (game.state === 'results') renderResults();
  else { renderSky(); renderRoad(); renderPlayer(); renderHud(); renderFx(); }
  ctx.restore();
}

// ---------------------------------------------------------------- loop
let lastTs = 0, countBeep = 4;
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000 || 0.016, 0, 0.05);
  lastTs = ts;
  game.time += dt;
  if (game.shot) { /* staged screenshot scene: physics frozen, fx alive */ }
  else if (game.state === 'countdown') {
    game.countdown -= dt;
    const n = Math.ceil(game.countdown - 0.4);
    if (n !== countBeep && n >= 0) { countBeep = n; sfx.count(n === 0); }
    if (game.countdown <= 0) { game.state = 'race'; game.message = 'GO!'; game.messageT = 0.9; }
  } else if (game.state === 'race' || game.state === 'finish') {
    updatePlayer(dt);
    updateRivals(dt);
    if (game.state === 'finish') {
      game.finishT = (game.finishT || 0) + dt;
      if (rand() < 0.5) burst(rand() * W, H * 0.2, 8, ['#ffd97a', '#ff4fa3', '#37e0d4'], 260, 5, 380);
      if (game.finishT > 3.4 && !game.shot) game.state = 'results';
    }
  }
  updateFx(dt);
  render();
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=cover|grid|chaos|finish sets a real race scene
// (same renderer, same physics state) so the maker can capture the game.
function stageShot(name) {
  game.shot = name;
  startRace(0);
  game.messageT = 0;
  if (name === 'grid') {
    game.state = 'countdown';
    game.countdown = 2.4;
    player.progress = -2750;
    rivals.forEach((r, i) => { r.progress = -1850 + Math.floor(i / 2) * 820; r.x = i % 2 ? 0.45 : -0.45; r.tower = 0; });
    return;
  }
  game.state = 'race';
  player.speed = BASE_MAX_SPEED * 0.92;
  if (name === 'cover') {
    player.progress = trackLen + trackLen - 4300; // lap 2, gantry ahead
    player.tower = 7; player.wobble = 0.52; player.steerVis = -0.7; player.drifting = true;
    player.x = 0.30;
    rivals.forEach((r, i) => {
      r.progress = player.progress - 2600 - i * 900;
      r.tower = 2 + (i % 5);
    });
    rivals[0].progress = player.progress + 1500; rivals[0].x = 0.52; rivals[0].tower = 5;
    rivals[1].progress = player.progress - 1400; rivals[1].x = -0.3; rivals[1].tower = 8;
    const seg = findSegment(player.progress + 1500);
    seg.items = [
      { kind: 'crate', x: -0.62, taken: false, respawn: 0 },
      { kind: 'crate', x: -0.18, taken: false, respawn: 0 },
    ];
    const seg2 = findSegment(player.progress + 2400);
    seg2.boost = { x: 0.58 };
    segments[(seg2.index + 1) % segments.length].boost = seg2.boost;
    floater('ONE MORE?', W * 0.36, H * 0.30, '#ffd97a', 44);
    for (let i = 0; i < 26; i++) {
      particles.push({
        x: W / 2 + 120 + rand() * 130, y: H - 56 - rand() * 26,
        vx: 120 + rand() * 220, vy: -50 - rand() * 150,
        life: 0.6, t: rand() * 0.3, size: 3 + rand() * 4,
        color: rand() < 0.5 ? '#ffd97a' : '#ff9a3d', gravity: 700,
      });
    }
  } else if (name === 'chaos') {
    player.progress = trackLen * 2 + trackLen * 0.45;
    player.tower = 10; player.wobble = 0.88; player.held = 'chili'; player.steerVis = 0.8;
    rivals.forEach((r, i) => { r.progress = player.progress - 1800 - i * 1100; r.tower = 3 + (i % 6); });
    rivals[0].progress = player.progress + 2100; rivals[0].x = -0.42; rivals[0].tower = 6; rivals[0].spinT = 1.2;
    rivals[1].progress = player.progress - 1200; rivals[1].x = 0.5; rivals[1].tower = 9;
    const pz = ((player.progress % trackLen) + trackLen) % trackLen;
    hazards = [
      { z: (pz + 1750) % trackLen, x: -0.58, kind: 'oil', grace: 9 },
      { z: (pz + 3100) % trackLen, x: -0.55, kind: 'crate', grace: 9 },
    ];
    const seg = findSegment(player.progress + 1700);
    seg.items = [{ kind: 'spring', x: 0.62, taken: false, respawn: 0 }];
    floater('TEAL TERROR SPIN OUT!', W * 0.42, H * 0.30, '#37e0d4', 36);
    floater('TOWER 10 — HOLD IT!', W * 0.62, H * 0.40, '#ffb347', 30);
  } else if (name === 'finish') {
    player.progress = trackLen * 3 - 2700;
    player.tower = 11; player.wobble = 0.3; player.boostT = 2;
    player.finished = true; player.finishPos = 1;
    game.state = 'finish'; game.finishT = 0;
    rivals.forEach((r, i) => { r.progress = player.progress - 900 - i * 800; r.tower = 4 + (i % 6); });
    rivals[0].progress = player.progress - 650; rivals[0].x = 0.62; rivals[0].tower = 7;
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: rand() * W, y: rand() * H * 0.55, vx: (rand() - 0.5) * 160, vy: 40 + rand() * 130,
        life: 1.6, t: rand() * 0.5, size: 4 + rand() * 5,
        color: ['#ffd97a', '#ff4fa3', '#37e0d4', '#f59b23', '#f4f1ff'][i % 5], gravity: 260,
      });
    }
  }
}

const params = new URLSearchParams(location.search);
if (params.get('shot')) stageShot(params.get('shot'));
else { buildRoad(TRACKS[0]); makeRivals(); }
requestAnimationFrame(frame);

// Exposed for automated QA in a real browser.
window.STACKED = { game, player, startRace, useItem, racePosition, playerLap, get rivals() { return rivals; }, get trackLen() { return trackLen; } };
