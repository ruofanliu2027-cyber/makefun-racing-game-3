// All sound is synthesised with the Web Audio API: an engine hum that
// follows the player's speed, plus short blips for the countdown, coins,
// laps, crashes and the finish. No audio files anywhere.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  /** Create the context on the first user gesture (browsers require it). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineOsc.connect(this.engineGain);
    this.engineGain.connect(filter);
    filter.connect(this.master);
    this.engineOsc.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** Engine pitch and volume follow speed, 0..1. */
  setSpeed(frac) {
    if (!this.ctx || !this.engineOsc) return;
    const f = Math.max(0, Math.min(1, frac));
    this.engineOsc.frequency.setTargetAtTime(55 + f * 165, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.02 + f * 0.05, this.ctx.currentTime, 0.08);
  }

  blip(freq, dur, type = 'sine', vol = 0.22) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  count() { this.blip(440, 0.12, 'square', 0.16); }
  go() { this.blip(880, 0.3, 'square', 0.2); }
  coin() { this.blip(1320, 0.09, 'sine', 0.2); this.blip(1760, 0.12, 'sine', 0.14); }
  lap() { this.blip(660, 0.14, 'triangle', 0.2); this.blip(990, 0.2, 'triangle', 0.18); }
  crash() { this.blip(140, 0.22, 'sawtooth', 0.26); }
  scrape() { this.blip(220, 0.07, 'sawtooth', 0.08); }
  finish() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.22, 'triangle', 0.2), i * 110);
    });
  }
}
