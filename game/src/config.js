// DUSTLINE GP — config.js
// One clear job: every tunable number of the game in one place.
// Canvas is fixed 1280x720 (the screenshots are taken at this size).

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const LAPS = 3;
export const RIVALS = 3; // player + 3 rivals = 4 cars on the grid
export const SECTORS = 8; // checkpoint sectors per lap

// Track: half-width of the asphalt in px, and the car size.
export const TRACK_HALF = 56;
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// Physics (px, seconds). Top speed 430 px/s reads as ~215 km/h on the HUD.
export const PHYS = {
  accel: 280, // px/s^2 at full throttle
  brake: 520, // px/s^2
  reverseMax: 140, // px/s
  topSpeed: 430, // px/s
  drag: 0.22, // 1/s when coasting on asphalt
  sandDrag: 1.6, // 1/s extra on sand
  sandTopSpeed: 170, // px/s cap on sand
  steerRate: 2.9, // rad/s at full lock and full speed
  steerLowSpeed: 0.35, // steering authority kept at standstill
  grip: 8.0, // 1/s: how fast velocity aligns to heading
  driftGrip: 2.2, // grip while handbraking
  driftBoost: 60, // px/s added on a clean drift exit
  driftMinSpeed: 180, // px/s needed to start a drift
  scrapeLoss: 0.86, // speed kept per wall scrape tick
  slipstreamRange: 90, // px behind a rival to catch the slipstream
  slipstreamBoost: 26, // px/s added while slipstreaming
};

// Countdown and race timing.
export const COUNTDOWN_MS = 3000; // 3 x 1s lights, then GO
export const FALSE_START_PENALTY_MS = 3000; // jumping the lights adds 3 s

// Cars: name, body colour, accent, silhouette (nose shape), lateral offset.
export const CARS = [
  { name: 'DELL', color: '#19c2b8', dark: '#0d7d78', accent: '#e8fffb', nose: 'wedge', offset: -26 },
  { name: 'EMBER', color: '#ff7a1a', dark: '#a34a00', accent: '#fff3e0', nose: 'round', offset: 26 },
  { name: 'VIOLET', color: '#8b5cf6', dark: '#4c1d95', accent: '#f3e8ff', nose: 'flat', offset: -26 },
  { name: 'LIME', color: '#a3e635', dark: '#4d7c0f', accent: '#f7fee7', nose: 'wedge', offset: 26 },
];

// AI: how the rivals drive. Rubber-band keeps the field close all race.
export const AI = {
  lookahead: 90, // px ahead on the racing line to aim at
  baseSpeed: 390, // px/s on a straight (player top is 430: player can win)
  cornerSpeed: 195, // px/s through the hairpin
  speedJitter: 0.05, // per-car pace spread
  rubberBand: 0.07, // +/- pace vs the player, by gap
  maxRubberGap: 150, // samples of gap that maxes the rubber-band (~575 px)
  separation: 46, // px: rivals push apart when closer than this
};
