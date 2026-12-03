// DUSTLINE GP — track.js
// One clear job: the circuit itself — its centreline, its geometry helpers
// (nearest sample, curvature, checkpoints, start line) and its dressing.
// The track is a closed Catmull-Rom loop through 15 control points: a long
// main straight, a fast right sweeper, a top straight with a chicane, and a
// left hairpin back onto the straight. Nothing here touches the DOM.

import { TRACK_HALF, SECTORS } from './config.js';
import { mulberry32, range } from './random.js';

// Control points, clockwise, y down. The first point is the start/finish
// line, on the main straight, and the cars head right (+x) from it.
const CONTROL = [
  [300, 590], [1080, 590], [1150, 540], [1175, 400], [1120, 240],
  [1000, 160], [820, 140], [700, 175], [640, 265], [560, 185],
  [420, 145], [280, 175], [175, 270], [150, 420], [165, 520],
];
const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export function buildTrack() {
  const n = CONTROL.length;
  const dense = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      dense.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Resample to uniform arc-length spacing: every helper (curvature,
  // lookahead, progress, sectors) then means the same distance everywhere,
  // instead of depending on how long each control segment happened to be.
  const M = dense.length;
  const cum = [0];
  for (let i = 1; i <= M; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % M];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLen = cum[M];
  const N = 720;
  const step = totalLen / N;
  const pts = [];
  let j = 0;
  for (let i = 0; i < N; i += 1) {
    const target = i * step;
    while (j < M - 1 && cum[j + 1] < target) j += 1;
    const a = dense[j % M];
    const b = dense[(j + 1) % M];
    const segLen = cum[j + 1] - cum[j] || 1;
    const t = (target - cum[j]) / segLen;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const samples = pts.map(([x, y], i) => {
    const nx = pts[(i + 1) % N];
    const px = pts[(i - 1 + N) % N];
    const dx = nx[0] - px[0];
    const dy = nx[1] - px[1];
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, angle: Math.atan2(dy, dx), nx: dx / len, ny: dy / len };
  });
  // Curvature per sample (rad per sample step, now a uniform ~3.8 px step).
  for (let i = 0; i < N; i += 1) {
    const a = samples[i].angle;
    const b = samples[(i + 1) % N].angle;
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curv = d;
  }
  // Racing line: the centreline smoothed twice, so AI cars cut the corners
  // a little instead of hugging the middle of the road.
  const line = samples.map((s) => ({ x: s.x, y: s.y }));
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < N; i += 1) {
      const a = line[(i - 1 + N) % N];
      const b = line[i];
      const c = line[(i + 1) % N];
      b.x = (a.x + 2 * b.x + c.x) / 4;
      b.y = (a.y + 2 * b.y + c.y) / 4;
    }
  }
  return {
    samples,
    line,
    count: N,
    length: totalLen,
    halfWidth: TRACK_HALF,
    startIndex: 0,
    sectorOf(i) {
      return Math.floor(((i % N) + N) % N / (N / SECTORS));
    },
  };
}

/** Nearest centreline sample to (x, y), searching a window around `hint`. */
export function nearestSample(track, x, y, hint) {
  const N = track.count;
  const WINDOW = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (((hint + k) % N) + N) % N;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at sample `i` (left is +). */
export function lateralOffset(track, x, y, i) {
  const s = track.samples[i];
  const dx = x - s.x;
  const dy = y - s.y;
  return -dx * s.ny + dy * s.nx;
}

/** Track dressing: cacti, rocks and tufts placed outside the asphalt. */
export function buildDressing(track, seed = 20261203) {
  const rng = mulberry32(seed);
  const items = [];
  let tries = 0;
  while (items.length < 90 && tries < 3000) {
    tries += 1;
    const x = range(rng, 30, 1250);
    const y = range(rng, 30, 690);
    // Keep clear of the road (half width + margin) by scanning samples.
    let clear = true;
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < track.halfWidth + 26) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const r = rng();
    items.push({
      x,
      y,
      kind: r < 0.45 ? 'cactus' : r < 0.8 ? 'rock' : 'tuft',
      size: range(rng, 0.7, 1.5),
      rot: range(rng, 0, Math.PI * 2),
    });
  }
  return items;
}
