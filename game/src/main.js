// DUSTLINE GP — main.js
// One clear job: run the game — the loop, the state machine (title,
// countdown, play, pause, results), keyboard + mouse input, race timing,
// particles, and the hooks the screenshot driver and play-tests read
// (window.__world, window.__shotReady). No network, no storage.

import { CANVAS_W, CANVAS_H, LAPS, CARS, COUNTDOWN_MS, FALSE_START_PENALTY_MS } from './config.js';
import { buildTrack, buildDressing } from './track.js';
import { makeCar, stepCar, checkLap, positions, separateCars } from './physics.js';
import { makeDriver, driveAI } from './ai.js';
import { makeAudio } from './audio.js';
import { createBackdrop, drawFrame } from './render.js';
import { buildShotScene } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const DEMO = params.get('demo') === '1';
const SEED = Number(params.get('seed') || 20261203);

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const audio = makeAudio();
const track = buildTrack();
const dressing = buildDressing(track, SEED);
const backdrop = createBackdrop(track, dressing);

const world = {
  track,
  dressing,
  backdrop,
  cars: [],
  drivers: [],
  player: null,
  positions: new Map(),
  particles: [],
  skids: [],
  phase: 'title',
  nowMs: 0,
  raceMs: 0,
  raceStartMs: 0,
  countdownMs: COUNTDOWN_MS,
  countdownBeep: -1,
  bestLapMs: null,
  bestTotalMs: null,
  falseStart: false,
  penaltyMs: 0,
  message: null,
  messageSub: null,
  messageUntil: 0,
  resultsAt: 0,
};

function showMessage(text, sub, ms = 1600) {
  world.message = text;
  world.messageSub = sub || null;
  world.messageUntil = world.nowMs + ms;
}

function resetRace() {
  world.cars = CARS.map((def, i) => makeCar(track, def, i));
  world.player = world.cars[0];
  world.drivers = world.cars.map((car, i) =>
    makeDriver(car, [-0.04, 0.02, 0.05, -0.01][i]),
  );
  world.particles = [];
  world.skids = [];
  world.positions = positions(world.cars);
  world.raceMs = 0;
  world.bestLapMs = null;
  world.falseStart = false;
  world.penaltyMs = 0;
  world.message = null;
  world.messageSub = null;
  world.countdownMs = COUNTDOWN_MS;
  world.countdownBeep = -1;
  for (const car of world.cars) car.lapStartMs = 0;
}

function startCountdown() {
  audio.ensure();
  resetRace();
  world.phase = 'countdown';
}

function startRace() {
  world.phase = 'play';
  world.raceStartMs = world.nowMs;
  for (const car of world.cars) car.lapStartMs = world.nowMs;
  showMessage('GO!', null, 900);
  audio.beep(880, 0.25, 0.3);
}

// --- input ---
const keys = new Set();
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
};
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.ensure();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Enter') {
    if (world.phase === 'title' || world.phase === 'results') startCountdown();
    else if (world.phase === 'pause') world.phase = 'play';
  }
  if (e.code === 'KeyP' && (world.phase === 'play' || world.phase === 'pause' || world.phase === 'countdown')) {
    world.phase = world.phase === 'pause' ? 'play' : 'pause';
  }
  if (e.code === 'KeyR' && world.phase !== 'title') startCountdown();
  if (e.code === 'KeyM') audio.toggleMute();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

function readInput() {
  return {
    throttle: keys.has('ArrowUp') || keys.has('KeyW'),
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    steer: (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) +
      (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0),
    drift: keys.has('Space'),
  };
}

canvas.addEventListener('click', (e) => {
  audio.ensure();
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (CANVAS_W / r.width);
  const y = (e.clientY - r.top) * (CANVAS_H / r.height);
  if (world.phase === 'title' && x >= CANVAS_W / 2 - 150 && x <= CANVAS_W / 2 + 150 && y >= 490 && y <= 552) {
    startCountdown();
  } else if (world.phase === 'results' && x >= CANVAS_W / 2 - 150 && x <= CANVAS_W / 2 + 150 && y >= 500 && y <= 554) {
    startCountdown();
  }
});

// --- particles ---
function spawnEffects(car, dt) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (car.drifting) {
    for (const side of [-1, 1]) {
      const bx = car.x - fx * 14 - fy * side * 8;
      const by = car.y - fy * 14 + fx * side * 8;
      world.particles.push({
        x: bx, y: by,
        vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
        life: 0.8, maxLife: 0.8, kind: 'smoke', size: 8 + Math.random() * 5,
      });
      world.skids.push({ x1: bx, y1: by, x2: bx - car.vx * dt, y2: by - car.vy * dt, life: 1 });
    }
  }
  if (car.offTrack && Math.abs(car.speed) > 60) {
    world.particles.push({
      x: car.x - fx * 14 + (Math.random() - 0.5) * 10,
      y: car.y - fy * 14 + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 25, vy: (Math.random() - 0.5) * 25,
      life: 0.6, maxLife: 0.6, kind: 'dust', size: 6 + Math.random() * 4,
    });
  }
  if (car.scraping) {
    for (let i = 0; i < 3; i += 1) {
      world.particles.push({
        x: car.x + (Math.random() - 0.5) * 20,
        y: car.y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
        life: 0.35, maxLife: 0.35, kind: 'spark', size: 2,
      });
    }
  }
}

function updateParticles(dt) {
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
  for (const s of world.skids) s.life -= dt * 0.12;
  world.skids = world.skids.filter((s) => s.life > 0);
  if (world.skids.length > 500) world.skids.splice(0, world.skids.length - 500);
}

// --- the loop ---
let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0.001, (now - last) / 1000));
  last = now;
  world.nowMs += dt * 1000;
  frames += 1;

  if (world.phase === 'countdown' && !SHOT) {
    world.countdownMs -= dt * 1000;
    const sec = Math.ceil(world.countdownMs / 1000);
    if (sec !== world.countdownBeep && sec >= 1) {
      world.countdownBeep = sec;
      audio.beep(440, 0.12, 0.25);
    }
    const input = readInput();
    if (input.throttle && !world.falseStart) {
      world.falseStart = true;
      world.penaltyMs = FALSE_START_PENALTY_MS;
      showMessage('FALSE START', '+3 seconds', 1600);
    }
    if (world.countdownMs <= 0) startRace();
  } else if (world.phase === 'play' && !SHOT) {
    // Staged screenshot scenes carry their own race time; a live race times
    // from the GO lights.
    if (!SHOT) world.raceMs = world.nowMs - world.raceStartMs + world.penaltyMs;
    const playerInput = DEMO
      ? driveAI(world.drivers[0], track, world.player, dt)
      : readInput();
    for (let i = 0; i < world.cars.length; i += 1) {
      const car = world.cars[i];
      const input = i === 0 ? playerInput : driveAI(world.drivers[i], track, world.player, dt);
      const lapBefore = car.lap;
      stepCar(car, input, track, dt, world.nowMs, world.cars);
      if (checkLap(car, track, world.nowMs)) {
        if (car === world.player) {
          world.bestLapMs = world.bestLapMs == null
            ? car.lapTimes[car.lapTimes.length - 1]
            : Math.min(world.bestLapMs, car.lapTimes[car.lapTimes.length - 1]);
          audio.chime();
          if (car.lap === LAPS - 1) showMessage('FINAL LAP', 'One more loop of the canyon');
          else if (car.lap < LAPS) showMessage(`LAP ${car.lap + 1}/3`, null, 1200);
        }
      }
      void lapBefore;
      spawnEffects(car, dt);
    }
    separateCars(world.cars);
    world.positions = positions(world.cars);
    const p = world.player;
    audio.setEngine(Math.min(1, Math.abs(p.speed) / 430), true);
    audio.setSkid(p.drifting || p.scraping);
    if (p.finished && world.phase === 'play') {
      world.phase = 'results';
      world.resultsAt = world.nowMs;
      audio.fanfare();
      audio.setEngine(0, false);
      audio.setSkid(false);
      const total = p.finishMs - world.raceStartMs + world.penaltyMs;
      if (world.bestTotalMs == null || total < world.bestTotalMs) world.bestTotalMs = total;
    }
  } else if (world.phase === 'title' || world.phase === 'results' || world.phase === 'pause') {
    audio.setEngine(0, false);
    audio.setSkid(false);
  }

  if (world.message && world.nowMs > world.messageUntil) {
    world.message = null;
    world.messageSub = null;
  }
  updateParticles(dt);
  drawFrame(ctx, world);
  if (SHOT && frames >= 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// --- boot ---
resetRace();
if (SHOT) {
  buildShotScene(world, SHOT);
  world.positions = positions(world.cars);
  world.raceStartMs = 0;
} else if (DEMO) {
  startCountdown();
}
window.__world = world;
window.__track = track;
requestAnimationFrame(frame);
