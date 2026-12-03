# DUSTLINE GP — Canyon Rush

A top-down 2D canvas racing game for the make.fun best-racing-game bounty.
Race 3 laps of the Dustline Loop — a golden-hour desert canyon circuit with
a long main straight, a fast sweeper, a chicane and a hairpin — against 3 AI
rivals. Out-brake the field, drift the chicane, slipstream down the straight.

## Play

```sh
node serve.ts        # then open http://localhost:8080 in desktop Chrome
```

- **↑ / W** accelerate, **↓ / S** brake / reverse, **← → / A D** steer
- **SPACE** handbrake drift (a clean drift exit gives a small boost)
- **P** pause, **R** restart, **M** mute, **ENTER** start / race again
- Click **START RACE** / **RACE AGAIN** with the mouse

## Rules of the race

- 3 laps, 4 cars. Lap counts only after every checkpoint sector is visited.
- Off the asphalt the sand drags you down; the wall scrapes speed off.
- Tuck behind a rival to slipstream. Jumping the lights costs +3 s.
- Position, lap, race time, best lap, speed (km/h) and a minimap are always
  on screen; the results panel shows the standings and lap times.

## Files

- `game/index.html` — the page; `game/src/main.js` — loop + state machine
- `game/src/track.js` — circuit geometry; `game/src/physics.js` — car physics
- `game/src/ai.js` — rival drivers; `game/src/audio.js` — WebAudio synth
- `game/src/render.js` — canvas drawing; `game/src/shots.js` — screenshot scenes
- `game/src/config.js` — all tuning; `game/src/random.js` — seeded RNG
- `main.ts` — hands the game in (`MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts` — local static server; `shots.json` — the 4 screenshot scenes

All art is drawn in code and all sound is synthesised live; the game loads
nothing over the network and runs from static files. Original work: its own
idea, art, sounds and names.

## License

MIT — see LICENSE.
