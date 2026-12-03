// DUSTLINE GP — render.js
// One clear job: everything the eye sees — the canyon backdrop, the track,
// the cars, smoke/sparks/skids, the HUD and every screen. Canvas 2D only,
// all art drawn in code, system fonts only (no webfont, no network).

import { CANVAS_W, CANVAS_H, TRACK_HALF, CAR_LENGTH, CAR_WIDTH } from './config.js';

const ASPHALT = '#3a3630';
const ASPHALT_EDGE = '#241f1a';
const SAND_A = '#c98f4e';
const SAND_B = '#a86f35';

function pathThrough(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** The static backdrop: sand, track, curbs, start line, dressing. Drawn once. */
export function createBackdrop(track, dressing) {
  const cv = document.createElement('canvas');
  cv.width = CANVAS_W;
  cv.height = CANVAS_H;
  const ctx = cv.getContext('2d');
  // Sand.
  const g = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  g.addColorStop(0, SAND_A);
  g.addColorStop(1, SAND_B);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Sand speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 7919) % CANVAS_W;
    const y = (i * 104729) % CANVAS_H;
    ctx.fillRect(x, y, 2, 2);
  }
  // Runoff tint hugging the road.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = 'rgba(120,72,30,0.55)';
  ctx.lineWidth = TRACK_HALF * 2 + 26;
  ctx.stroke();
  // Asphalt.
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = TRACK_HALF * 2 + 6;
  ctx.stroke();
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([26, 30]);
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs where the road bends hard.
  for (let i = 0; i < track.count; i += 1) {
    if (Math.abs(track.samples[i].curv) < 0.018) continue;
    const s = track.samples[i];
    const s2 = track.samples[(i + 4) % track.count];
    const red = Math.floor(i / 4) % 2 === 0;
    ctx.strokeStyle = red ? '#d33' : '#f5f0e6';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(s.x - s.ny * (TRACK_HALF + 1), s.y + s.nx * (TRACK_HALF + 1));
    ctx.lineTo(s2.x - s2.ny * (TRACK_HALF + 1), s2.y + s2.nx * (TRACK_HALF + 1));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x + s.ny * (TRACK_HALF + 1), s.y - s.nx * (TRACK_HALF + 1));
    ctx.lineTo(s2.x + s2.ny * (TRACK_HALF + 1), s2.y - s2.nx * (TRACK_HALF + 1));
    ctx.stroke();
  }
  // Start/finish: checkered band across the road at sample 0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const rows = 2;
  const cols = 8;
  const w = (TRACK_HALF * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-14 + r * 14, -TRACK_HALF + c * w, 14, w);
    }
  }
  ctx.restore();
  // Dressing: cacti, rocks, tufts.
  for (const it of dressing) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    ctx.scale(it.size, it.size);
    if (it.kind === 'cactus') {
      ctx.fillStyle = '#3f7d3a';
      ctx.fillRect(-3, -16, 6, 22);
      ctx.fillRect(-11, -8, 6, 4);
      ctx.fillRect(-11, -8, 4, 10);
      ctx.fillRect(5, -12, 6, 4);
      ctx.fillRect(7, -12, 4, 12);
      ctx.fillStyle = '#57a04e';
      ctx.fillRect(-1, -16, 2, 22);
    } else if (it.kind === 'rock') {
      ctx.fillStyle = '#8a6a4a';
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.lineTo(-6, -7);
      ctx.lineTo(4, -9);
      ctx.lineTo(11, 2);
      ctx.lineTo(6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(-6, -7);
      ctx.lineTo(4, -9);
      ctx.lineTo(7, -2);
      ctx.lineTo(-2, -3);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = '#7a5a2e';
      ctx.lineWidth = 2;
      for (let k = -2; k <= 2; k += 1) {
        ctx.beginPath();
        ctx.moveTo(k * 3, 0);
        ctx.lineTo(k * 4, -9 - Math.abs(k));
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Soft vignette so the road reads at a glance.
  const v = ctx.createRadialGradient(640, 360, 320, 640, 360, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(40,20,0,0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  return cv;
}

function drawCar(ctx, car, isPlayer) {
  const { def } = car;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, CAR_LENGTH / 2 + 5, CAR_WIDTH / 2 + 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR_LENGTH / 2, CAR_WIDTH / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: silhouette differs by nose shape.
  ctx.fillStyle = def.dark;
  ctx.beginPath();
  if (def.nose === 'wedge') {
    ctx.moveTo(CAR_LENGTH / 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 8, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 4, -CAR_WIDTH / 2);
    ctx.lineTo(-CAR_LENGTH / 2, 0);
    ctx.lineTo(-CAR_LENGTH / 2 + 4, CAR_WIDTH / 2);
    ctx.lineTo(CAR_LENGTH / 2 - 8, CAR_WIDTH / 2);
  } else if (def.nose === 'round') {
    ctx.ellipse(0, 0, CAR_LENGTH / 2, CAR_WIDTH / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = def.color;
  ctx.beginPath();
  if (def.nose === 'wedge') {
    ctx.moveTo(CAR_LENGTH / 2 - 2, 0);
    ctx.lineTo(CAR_LENGTH / 2 - 9, -CAR_WIDTH / 2 + 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 5, -CAR_WIDTH / 2 + 2);
    ctx.lineTo(-CAR_LENGTH / 2 + 2, 0);
    ctx.lineTo(-CAR_LENGTH / 2 + 5, CAR_WIDTH / 2 - 2);
    ctx.lineTo(CAR_LENGTH / 2 - 9, CAR_WIDTH / 2 - 2);
  } else if (def.nose === 'round') {
    ctx.ellipse(-1, 0, CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 2, CAR_LENGTH - 4, CAR_WIDTH - 4);
  }
  ctx.closePath();
  ctx.fill();
  // Windshield + roof + rear wing.
  ctx.fillStyle = '#101418';
  ctx.fillRect(2, -CAR_WIDTH / 2 + 4, 9, CAR_WIDTH - 8);
  ctx.fillStyle = def.accent;
  ctx.fillRect(-8, -CAR_WIDTH / 2 + 4, 8, CAR_WIDTH - 8);
  ctx.fillStyle = def.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 1, 4, CAR_WIDTH + 2);
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 2, 2, 3);
  ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 5, 2, 3);
  ctx.restore();
}

function fmtTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.max(0, ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = Math.floor(total % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

function drawMinimap(ctx, world) {
  const W = 208;
  const H = 108;
  const X = CANVAS_W - W - 14;
  const Y = 14;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of world.track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  const sc = Math.min((W - 16) / (maxX - minX), (H - 16) / (maxY - minY));
  const ox = X + 8 + ((W - 16) - (maxX - minX) * sc) / 2;
  const oy = Y + 8 + ((H - 16) - (maxY - minY) * sc) / 2;
  const px = (x) => ox + (x - minX) * sc;
  const py = (y) => oy + (y - minY) * sc;
  ctx.fillStyle = 'rgba(10,10,12,0.72)';
  ctx.fillRect(X, Y, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
  ctx.beginPath();
  world.track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(px(s.x), py(s.y));
    else ctx.lineTo(px(s.x), py(s.y));
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car === world.player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === world.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, world) {
  const p = world.player;
  const pos = world.positions.get(p) ?? 4;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  ctx.fillStyle = 'rgba(10,10,12,0.72)';
  ctx.fillRect(14, 14, 230, 64);
  ctx.fillStyle = '#fff';
  ctx.font = '700 26px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap + 1, 3)}/3`, 26, 42);
  ctx.font = '700 22px Arial, sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
  ctx.fillText(`P${pos}/4`, 168, 40);
  ctx.font = '400 13px Arial, sans-serif';
  ctx.fillStyle = '#cfc8b8';
  ctx.fillText(`${p.def.name} • DUSTLINE LOOP`, 26, 66);
  // Top-centre: race time + best lap.
  ctx.fillStyle = 'rgba(10,10,12,0.72)';
  ctx.fillRect(CANVAS_W / 2 - 130, 14, 260, 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '700 24px Arial, sans-serif';
  ctx.fillText(fmtTime(world.raceMs), CANVAS_W / 2, 42);
  ctx.font = '400 13px Arial, sans-serif';
  ctx.fillStyle = '#cfc8b8';
  ctx.fillText(`BEST ${fmtTime(world.bestLapMs)}`, CANVAS_W / 2, 66);
  // Minimap top-right.
  drawMinimap(ctx, world);
  // Bottom-right: speed.
  const kmh = Math.round(Math.abs(p.speed) * 0.5);
  ctx.fillStyle = 'rgba(10,10,12,0.72)';
  ctx.fillRect(CANVAS_W - 214, CANVAS_H - 84, 200, 70);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = '700 40px Arial, sans-serif';
  ctx.fillText(String(kmh), CANVAS_W - 66, CANVAS_H - 30);
  ctx.font = '400 14px Arial, sans-serif';
  ctx.fillStyle = '#cfc8b8';
  ctx.fillText('km/h', CANVAS_W - 26, CANVAS_H - 30);
  // Speed bar.
  ctx.fillStyle = '#33302a';
  ctx.fillRect(CANVAS_W - 200, CANVAS_H - 22, 172, 8);
  ctx.fillStyle = p.drifting ? '#ffb020' : '#19c2b8';
  ctx.fillRect(CANVAS_W - 200, CANVAS_H - 22, 172 * Math.min(1, Math.abs(p.speed) / 430), 8);
  // Drift / slipstream tags.
  ctx.textAlign = 'right';
  ctx.font = '700 15px Arial, sans-serif';
  if (p.drifting) {
    ctx.fillStyle = '#ffb020';
    ctx.fillText('DRIFT!', CANVAS_W - 26, CANVAS_H - 96);
  } else if (p.slipstream) {
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('SLIPSTREAM', CANVAS_W - 26, CANVAS_H - 96);
  }
  // Centre message.
  if (world.message) {
    ctx.textAlign = 'center';
    ctx.font = '700 44px Arial, sans-serif';
    ctx.fillStyle = world.messageColor || '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(world.message, CANVAS_W / 2, 250);
    ctx.shadowBlur = 0;
    if (world.messageSub) {
      ctx.font = '400 20px Arial, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(world.messageSub, CANVAS_W / 2, 284);
    }
  }
  // Countdown lights.
  if (world.phase === 'countdown') {
    const lit = 3 - Math.floor(world.countdownMs / 1000);
    for (let i = 0; i < 3; i += 1) {
      const x = CANVAS_W / 2 - 70 + i * 70;
      const y = 330;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.font = '700 30px Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('GET READY', CANVAS_W / 2, 390);
  }
  ctx.textAlign = 'left';
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(12,8,4,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb020';
  ctx.font = '900 84px Arial, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('DUSTLINE GP', CANVAS_W / 2, 190);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = '700 30px Arial, sans-serif';
  ctx.fillText('CANYON RUSH  •  3 LAPS  •  4 CARS', CANVAS_W / 2, 238);
  ctx.font = '400 19px Arial, sans-serif';
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText('Out-brake the field into the hairpin. Drift the chicane. Mind the sand.', CANVAS_W / 2, 276);
  // Controls card.
  ctx.fillStyle = 'rgba(10,10,12,0.78)';
  ctx.fillRect(CANVAS_W / 2 - 260, 310, 520, 148);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(CANVAS_W / 2 - 260, 310, 520, 148);
  ctx.fillStyle = '#fff';
  ctx.font = '400 18px Arial, sans-serif';
  ctx.fillText('↑ / W — accelerate      ↓ / S — brake / reverse', CANVAS_W / 2, 344);
  ctx.fillText('← → / A D — steer      SPACE — handbrake drift', CANVAS_W / 2, 374);
  ctx.fillText('P — pause      R — restart      M — mute', CANVAS_W / 2, 404);
  ctx.fillStyle = '#cfc8b8';
  ctx.font = '400 16px Arial, sans-serif';
  ctx.fillText('Slipstream a rival to gain speed. A clean drift exit gives a boost.', CANVAS_W / 2, 436);
  // Start button.
  ctx.fillStyle = '#19c2b8';
  ctx.fillRect(CANVAS_W / 2 - 150, 490, 300, 62);
  ctx.fillStyle = '#062a28';
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillText('START RACE', CANVAS_W / 2, 530);
  ctx.fillStyle = '#fff';
  ctx.font = '400 17px Arial, sans-serif';
  ctx.fillText('or press ENTER', CANVAS_W / 2, 584);
  if (world.bestTotalMs) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillText(`YOUR BEST RACE: ${fmtTime(world.bestTotalMs)}`, CANVAS_W / 2, 622);
  }
  ctx.textAlign = 'left';
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,10,12,0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '700 54px Arial, sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, 340);
  ctx.font = '400 20px Arial, sans-serif';
  ctx.fillText('P — resume      R — restart', CANVAS_W / 2, 384);
  ctx.textAlign = 'left';
}

function drawResults(ctx, world) {
  const p = world.player;
  const pos = world.positions.get(p) ?? 4;
  ctx.fillStyle = 'rgba(12,8,4,0.62)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = 'rgba(10,10,12,0.88)';
  ctx.fillRect(CANVAS_W / 2 - 300, 110, 600, 470);
  ctx.strokeStyle = pos === 1 ? '#ffd34d' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  ctx.strokeRect(CANVAS_W / 2 - 300, 110, 600, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
  ctx.font = '900 56px Arial, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — FINISH`, CANVAS_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '400 20px Arial, sans-serif';
  ctx.fillText('DUSTLINE LOOP  •  3 LAPS', CANVAS_W / 2, 226);
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillText(`TOTAL  ${fmtTime(p.finishMs - world.raceStartMs)}`, CANVAS_W / 2, 276);
  ctx.font = '400 20px Arial, sans-serif';
  ctx.fillText(`BEST LAP  ${fmtTime(world.bestLapMs)}`, CANVAS_W / 2, 310);
  // Standings.
  const order = [...world.cars].sort((a, b) => b.progress - a.progress);
  ctx.font = '400 19px Arial, sans-serif';
  order.forEach((c, i) => {
    const y = 352 + i * 32;
    ctx.fillStyle = c.def.color;
    ctx.fillRect(CANVAS_W / 2 - 230, y - 15, 14, 14);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${c.def.name}`, CANVAS_W / 2 - 205, y);
    ctx.textAlign = 'right';
    ctx.fillText(c.finished ? fmtTime(c.finishMs - world.raceStartMs) : `LAP ${Math.min(c.lap + 1, 3)}/3`, CANVAS_W / 2 + 230, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#19c2b8';
  ctx.fillRect(CANVAS_W / 2 - 150, 500, 300, 54);
  ctx.fillStyle = '#062a28';
  ctx.font = '700 24px Arial, sans-serif';
  ctx.fillText('RACE AGAIN', CANVAS_W / 2, 536);
  ctx.fillStyle = '#fff';
  ctx.font = '400 17px Arial, sans-serif';
  ctx.fillText('or press ENTER', CANVAS_W / 2, 566);
  ctx.textAlign = 'left';
}

/** Draw one frame of the world onto ctx. */
export function drawFrame(ctx, world) {
  ctx.drawImage(world.backdrop, 0, 0);
  // Skid marks (fading dark tyre lines).
  for (const s of world.skids) {
    ctx.strokeStyle = `rgba(20,16,12,${(s.life * 0.45).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  // Particles: smoke, dust, sparks.
  for (const pt of world.particles) {
    const t = pt.life / pt.maxLife;
    if (pt.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,215,205,${(t * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.6 - t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'dust') {
      ctx.fillStyle = `rgba(190,140,80,${(t * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.4 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,${Math.floor(140 + 80 * t)},40,${t.toFixed(3)})`;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
  }
  // Cars: rivals first, player on top.
  const ordered = [...world.cars].sort((a, b) => (a === world.player ? 1 : 0) - (b === world.player ? 1 : 0));
  for (const car of ordered) {
    drawCar(ctx, car, car === world.player);
  }
  drawHud(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  else if (world.phase === 'pause') drawPause(ctx);
  else if (world.phase === 'results') drawResults(ctx, world);
}

export { fmtTime };
