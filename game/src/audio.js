// DUSTLINE GP — audio.js
// One clear job: every sound, synthesised live with WebAudio — engine hum,
// skid, scrape, countdown beeps, lap chime, finish fanfare. No audio files,
// no network. Created lazily on the first user gesture; M toggles mute.

export function makeAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc1: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      // Engine: two detuned saws through a low-pass, pitch follows speed.
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc1.connect(filt);
      this.engineOsc2.connect(filt);
      filt.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc1.start();
      this.engineOsc2.start();
      // Skid: looped noise through a band-pass.
      const len = this.ctx.sampleRate * 1;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.master);
      noise.start();
    },
    setEngine(speed01, racing) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const f = 55 + speed01 * 165;
      this.engineOsc1.frequency.setTargetAtTime(f, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.05);
      this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0, t, 0.1);
    },
    setSkid(on) {
      if (!this.ctx) return;
      this.skidGain.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.05);
    },
    beep(freq = 440, dur = 0.12, vol = 0.25) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    chime() {
      this.beep(660, 0.1, 0.2);
      setTimeout(() => this.beep(880, 0.16, 0.2), 90);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 0.25), i * 130));
    },
    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
      return this.muted;
    },
  };
  return audio;
}
