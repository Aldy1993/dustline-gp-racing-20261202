// DUSTLINE GP — ai.js
// One clear job: drive a rival car — follow the racing line, brake for
// corners, keep the field close with a mild rubber-band, stay off the
// player. Also drives the player car in demo/autopilot mode.

import { AI } from './config.js';

export function makeDriver(car, paceJitter = 0) {
  return { car, paceJitter, steer: 0, throttle: false, brake: false };
}

/** Target speed for a point on the line: slow where the road bends. */
export function cornerSpeedAt(track, index, ahead = 90) {
  let worst = 0;
  for (let k = 0; k < ahead; k += 1) {
    const c = Math.abs(track.samples[(index + k) % track.count].curv);
    if (c > worst) worst = c;
  }
  // Curvature ~0.026 on the sweeper, ~0.043 on the hairpin (per ~3.8 px step).
  const t = Math.min(1, worst / 0.045);
  return AI.baseSpeed - t * (AI.baseSpeed - AI.cornerSpeed);
}

export function driveAI(driver, track, player, dt) {
  const { car } = driver;
  const N = track.count;
  // Aim at the racing line ahead, with this car's lateral offset.
  const look = Math.round(AI.lookahead * (0.5 + Math.abs(car.speed) / 500));
  const ti = (car.sample + look) % N;
  const target = track.line[ti];
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  driver.steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Pace: base speed by corner, jitter per car, rubber-band vs the player.
  let targetSpeed = cornerSpeedAt(track, car.sample);
  targetSpeed *= 1 + driver.paceJitter;
  if (player && player !== car) {
    const gap = player.progress - car.progress;
    const band = Math.max(-1, Math.min(1, gap / AI.maxRubberGap)) * AI.rubberBand;
    targetSpeed *= 1 + band;
  }
  driver.throttle = car.speed < targetSpeed;
  driver.brake = car.speed > targetSpeed + 60;
  driver.drift = false;
  return { throttle: driver.throttle, brake: driver.brake, steer: driver.steer, drift: false };
}
