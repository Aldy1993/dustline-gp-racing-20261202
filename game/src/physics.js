// DUSTLINE GP — physics.js
// One clear job: how a car moves — throttle, braking, steering, grip,
// handbrake drift, sand drag, wall scrapes, slipstream — plus lap and
// position bookkeeping. Pure functions over plain state; no DOM, no canvas.

import { PHYS, LAPS, SECTORS } from './config.js';
import { nearestSample } from './track.js';

export function makeCar(track, def, gridIndex) {
  // Grid slots sit just behind the start line, staggered left/right.
  const N = track.count;
  const back = 26 + gridIndex * 16;
  const idx = (((-back) % N) + N) % N;
  const s = track.samples[idx];
  const x = s.x - s.ny * def.offset;
  const y = s.y + s.nx * def.offset;
  return {
    def,
    x,
    y,
    angle: s.angle,
    vx: 0,
    vy: 0,
    speed: 0, // signed forward speed, px/s
    drift: false,
    drifting: false,
    driftTime: 0,
    boost: 0, // px/s of drift-exit boost still to spend
    offTrack: false,
    scraping: false,
    slipstream: false,
    sample: idx,
    progress: -(N - idx), // distance (px along the line) from the start line
    lap: 0,
    sectors: 0, // bitmask of checkpoint sectors visited this lap
    finished: false,
    finishMs: 0,
    lapTimes: [],
    lapStartMs: 0,
    sparks: 0,
    smoke: 0,
  };
}

/** One physics step for a car. `input` is {throttle, brake, steer, drift}. */
export function stepCar(car, input, track, dt, nowMs, others = []) {
  const N = track.count;
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const dist = near.dist;
  car.offTrack = dist > track.halfWidth;
  car.scraping = false;

  // --- longitudinal: throttle / brake / drag, with sand and boost caps ---
  let top = PHYS.topSpeed + car.boost;
  if (car.offTrack) top = Math.min(top, PHYS.sandTopSpeed);
  if (input.throttle) {
    car.speed += PHYS.accel * dt;
    if (input.drift && car.speed > PHYS.driftMinSpeed) car.speed += 24 * dt;
  }
  if (input.brake) {
    car.speed -= (car.speed > 20 ? PHYS.brake : PHYS.accel * 0.55) * dt;
    if (car.speed < -PHYS.reverseMax) car.speed = -PHYS.reverseMax;
  }
  const drag = PHYS.drag + (car.offTrack ? PHYS.sandDrag : 0);
  car.speed -= car.speed * drag * dt;
  if (car.speed > top) car.speed = top;
  if (!input.throttle && !input.brake && Math.abs(car.speed) < 4) car.speed = 0;

  // --- steering: authority grows with speed; drifting loosens the rear ---
  car.drifting = input.drift && Math.abs(car.speed) > PHYS.driftMinSpeed;
  if (car.drifting) car.driftTime += dt;
  else {
    if (car.driftTime > 0.45 && Math.abs(car.speed) > 120) {
      car.boost = PHYS.driftBoost; // clean drift exit pays a small boost
    }
    car.driftTime = 0;
  }
  if (car.boost > 0) car.boost = Math.max(0, car.boost - 90 * dt);
  const steerAuthority =
    PHYS.steerLowSpeed + (1 - PHYS.steerLowSpeed) * Math.min(1, Math.abs(car.speed) / 260);
  const grip = car.drifting ? PHYS.driftGrip : PHYS.grip;
  car.angle += input.steer * PHYS.steerRate * steerAuthority * dt * Math.sign(car.speed || 1);

  // --- velocity: blend toward heading, loosely while drifting ---
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const k = 1 - Math.exp(-grip * dt);
  car.vx += (fx * car.speed - car.vx) * k;
  car.vy += (fy * car.speed - car.vy) * k;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- slipstream: tucked behind a rival, gain a little top speed ---
  car.slipstream = false;
  for (const o of others) {
    if (o === car) continue;
    const dx = o.x - car.x;
    const dy = o.y - car.y;
    const ahead = dx * fx + dy * fy;
    const side = Math.abs(-dx * fy + dy * fx);
    if (ahead > 12 && ahead < PHYS.slipstreamRange && side < 30) {
      car.slipstream = true;
      car.speed = Math.min(car.speed + PHYS.slipstreamBoost * dt, top + 30);
      break;
    }
  }

  // --- walls: clamp to the asphalt edge, scrape speed, spark ---
  // Only when the car just crossed the edge from the road: a car deep in
  // the sand (teleported, or cut across the infield) is left in the sand,
  // where the drag handles it, instead of being yanked onto the road.
  const near2 = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near2.index;
  const s = track.samples[near2.index];
  const edge = track.halfWidth - 8; // car centre may go this far from the line
  const prevDist = car.prevDist ?? near2.dist;
  car.prevDist = near2.dist;
  if (near2.dist > edge && prevDist <= edge + 30) {
    const dx = car.x - s.x;
    const dy = car.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const ox = dx / d;
    const oy = dy / d;
    car.x = s.x + ox * edge;
    car.y = s.y + oy * edge;
    // Kill the outward velocity; keep the along-track part.
    const out = car.vx * ox + car.vy * oy;
    if (out > 0) {
      car.vx -= ox * out;
      car.vy -= oy * out;
      car.speed *= PHYS.scrapeLoss;
      car.scraping = true;
      car.sparks = 1;
      // A slow car wedged on the wall slides back onto the road instead of
      // crawling along the edge forever.
      if (Math.abs(car.speed) < 120) {
        car.x -= ox * 1.5;
        car.y -= oy * 1.5;
      }
    }
  }

  // --- progress along the line (unwrapped) and checkpoint sectors ---
  let delta = car.sample - (car.prevSample ?? car.sample);
  if (delta < -N / 2) delta += N;
  if (delta > N / 2) delta -= N;
  car.prevSample = car.sample;
  car.progress += delta;
  const sector = track.sectorOf(car.sample);
  car.sectors |= 1 << sector;

  // --- lap: crossing the line with every sector visited counts ---
  return car;
}

/** Call once per car per frame after stepCar: handles lap completion. */
export function checkLap(car, track, nowMs) {
  const N = track.count;
  const fullSectors = (1 << SECTORS) - 1;
  // A lap completes when the car passes the start line (progress crosses a
  // multiple of the track length) having visited every sector.
  const lapLine = car.lap * N + N;
  if (car.progress >= lapLine && car.sectors === fullSectors) {
    car.lap += 1;
    car.sectors = 1 << track.sectorOf(car.sample);
    const lapMs = nowMs - car.lapStartMs;
    car.lapTimes.push(lapMs);
    car.lapStartMs = nowMs;
    if (car.lap >= LAPS) {
      car.finished = true;
      car.finishMs = nowMs;
    }
    return true;
  }
  return false;
}

/** Live positions (1..4) by unwrapped progress along the line. */
export function positions(cars) {
  const order = [...cars].sort((a, b) => b.progress - a.progress);
  const pos = new Map();
  order.forEach((c, i) => pos.set(c, i + 1));
  return pos;
}

/** Simple car-vs-car push-apart so rivals cannot overlap the player. */
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ox = (dx / d) * push;
        const oy = (dy / d) * push;
        a.x -= ox;
        a.y -= oy;
        b.x += ox;
        b.y += oy;
      }
    }
  }
}
