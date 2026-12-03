// DUSTLINE GP — shots.js
// One clear job: the four staged screenshot scenes (?shot=title|race|drift
// |finish). Each builds a deterministic world state — same seed, same cars,
// same HUD — so the screenshots are real renders of the game's own code.

import { makeCar, stepCar, checkLap } from './physics.js';
import { driveAI, makeDriver } from './ai.js';
import { CARS } from './config.js';

function placeOnTrack(track, car, sampleIndex, lateral) {
  const s = track.samples[((sampleIndex % track.count) + track.count) % track.count];
  car.x = s.x - s.ny * lateral;
  car.y = s.y + s.nx * lateral;
  car.angle = s.angle;
  car.sample = ((sampleIndex % track.count) + track.count) % track.count;
  car.prevSample = car.sample;
  car.progress = sampleIndex;
  car.vx = Math.cos(car.angle) * car.speed;
  car.vy = Math.sin(car.angle) * car.speed;
}

/** Run the world forward `steps` frames with every car AI-driven. */
function simulate(world, steps, dt = 1 / 60) {
  for (let i = 0; i < steps; i += 1) {
    for (let j = 0; j < world.cars.length; j += 1) {
      const car = world.cars[j];
      const input = driveAI(world.drivers[j], world.track, world.player, dt);
      stepCar(car, input, world.track, dt, world.nowMs, world.cars);
      checkLap(car, world.track, world.nowMs);
    }
    world.nowMs += dt * 1000;
  }
}

export function buildShotScene(world, name) {
  const { track } = world;
  const N = track.count;
  world.cars = CARS.map((def, i) => makeCar(track, def, i));
  world.player = world.cars[0];
  world.drivers = world.cars.map((car, i) => makeDriver(car, [-0.04, 0.02, 0.05, -0.01][i]));
  world.nowMs = 0;
  world.raceMs = 0;
  world.phase = 'play';
  world.message = null;
  world.messageSub = null;
  world.particles = [];
  world.skids = [];

  if (name === 'title') {
    world.phase = 'title';
    // Cars parked on the grid behind the line, as the title shows them.
    return world;
  }

  if (name === 'race') {
    // Lap 2, flat out down the main straight: the pack tight behind the
    // leader, checkered line just behind, speed near the top.
    world.player.lap = 1;
    world.player.lapStartMs = 0;
    world.raceMs = 24500;
    world.bestLapMs = 12366;
    world.message = null;
    const spots = [
      { car: 0, sample: 58, lat: -18, speed: 385 },
      { car: 1, sample: 70, lat: 20, speed: 390 },
      { car: 2, sample: 46, lat: 24, speed: 378 },
      { car: 3, sample: 38, lat: -22, speed: 380 },
    ];
    for (const s of spots) {
      const car = world.cars[s.car];
      car.speed = s.speed;
      car.lap = 1;
      placeOnTrack(track, car, s.sample, s.lat);
    }
    simulate(world, 25);
    world.raceMs = 24500 + 25 * 16;
    return world;
  }

  if (name === 'drift') {
    // Fast sweeper: player handbrake-drifting at speed with a smoke trail,
    // rival tight behind.
    const sweeper = 175;
    world.player.lap = 1;
    world.raceMs = 20000;
    world.bestLapMs = 12366;
    const spots = [
      { car: 0, sample: sweeper, lat: 8, speed: 380 },
      { car: 1, sample: sweeper - 45, lat: -16, speed: 372 },
      { car: 2, sample: sweeper - 110, lat: 20, speed: 375 },
      { car: 3, sample: sweeper + 70, lat: -20, speed: 360 },
    ];
    for (const s of spots) {
      const car = world.cars[s.car];
      car.speed = s.speed;
      car.lap = 1;
      placeOnTrack(track, car, s.sample, s.lat);
    }
    // Drift steps: the AI brakes and steers through the sweeper while the
    // handbrake is held, so the car slides through the corner at speed.
    for (let i = 0; i < 25; i += 1) {
      const input = driveAI(world.drivers[0], track, world.player, 1 / 60);
      input.drift = true;
      stepCar(world.player, input, track, 1 / 60, world.nowMs, world.cars);
      world.player.drifting = true;
      spawnShotSmoke(world, world.player);
      for (let j = 1; j < world.cars.length; j += 1) {
        const inp = driveAI(world.drivers[j], track, world.player, 1 / 60);
        stepCar(world.cars[j], inp, track, 1 / 60, world.nowMs, world.cars);
      }
      world.nowMs += 16;
    }
    world.raceMs = 20000 + 25 * 16;
    return world;
  }

  if (name === 'finish') {
    // Results screen: player P1, race done, standings filled in.
    world.phase = 'results';
    world.raceMs = 38100;
    world.bestLapMs = 12366;
    const spots = [
      { car: 0, sample: 40, lat: -18, speed: 0 },
      { car: 1, sample: 5, lat: 20, speed: 0 },
      { car: 2, sample: N - 60, lat: 24, speed: 0 },
      { car: 3, sample: N - 140, lat: -22, speed: 0 },
    ];
    for (const s of spots) {
      const car = world.cars[s.car];
      car.speed = 0;
      car.lap = 3;
      placeOnTrack(track, car, s.sample, s.lat);
    }
    // Standings sort by unwrapped progress: finished cars sit past 3 laps.
    world.player.progress = 3 * N + 40;
    world.cars[1].progress = 3 * N + 5;
    world.cars[2].progress = 3 * N - 60;
    world.cars[3].progress = 3 * N - 140;
    world.player.finished = true;
    world.player.finishMs = 38100;
    world.player.lap = 3;
    world.cars[1].finished = true;
    world.cars[1].finishMs = 39400;
    world.cars[1].lap = 3;
    world.cars[2].lap = 2;
    world.cars[3].lap = 2;
    world.raceStartMs = 0;
    return world;
  }
  return world;
}

function spawnShotSmoke(world, car) {
  const bx = car.x - Math.cos(car.angle) * 14;
  const by = car.y - Math.sin(car.angle) * 14;
  world.particles.push({
    x: bx + (Math.random() - 0.5) * 8,
    y: by + (Math.random() - 0.5) * 8,
    vx: (Math.random() - 0.5) * 20,
    vy: (Math.random() - 0.5) * 20,
    life: 0.9,
    maxLife: 0.9,
    kind: 'smoke',
    size: 9 + Math.random() * 5,
  });
}
