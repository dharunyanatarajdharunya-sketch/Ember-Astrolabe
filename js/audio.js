/**
 * Procedural Web Audio Synthesizer & Ambience Engine for Ember Astrolabe
 *
 * Generates:
 * - Atmospheric dark-fantasy background music & workshop drone
 * - Continuous warm furnace roar/crackle ambience
 * - Ring rotation brass ticks, jump whoosh, hammer/anvil clang & steam hiss
 * - Harmonic alignment chimes, victory fanfare & defeat chord
 */
window.GameApp = window.GameApp || {};

window.GameApp.SoundEngine = class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambienceStarted = false;
    this.masterGain = null;
    this.furnaceGain = null;
    this.musicTimer = null;
    this.lastRotateTime = 0;
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  /**
   * Start continuous workshop furnace roar + dark-fantasy background music.
   */
  startAmbience() {
    const ctx = this._ensureContext();
    if (!ctx || this.ambienceStarted) return;
    this.ambienceStarted = true;

    // 1. Continuous warm furnace roar (filtered brown/pink-ish noise)
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 210;

    this.furnaceGain = ctx.createGain();
    this.furnaceGain.gain.value = 0.14;

    noise.connect(filter);
    filter.connect(this.furnaceGain);
    this.furnaceGain.connect(this.masterGain);
    noise.start();

    // 2. Subtle dark-fantasy Dorian background music loop
    const scale = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66]; // D Dorian
    let step = 0;
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      const freq = scale[(step * 2 + (step % 3)) % scale.length];
      this._playTone({ freq, type: "sine", duration: 1.4, gain: 0.035 });
      if (step % 4 === 0) {
        this._playTone({ freq: 73.42, type: "triangle", duration: 2.4, gain: 0.045 }); // Deep D2 drone
      }
      step += 1;
    }, 1600);
  }

  _playTone({ freq, endFreq = null, type = "sine", duration = 0.2, gain = 0.14, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Crisp throttled brass gear tick when rotating/dragging an astrolabe ring.
   */
  playRingRotate() {
    const now = performance.now();
    if (now - this.lastRotateTime < 65) return;
    this.lastRotateTime = now;
    this._playTone({ freq: 420 + Math.random() * 60, endFreq: 320, type: "triangle", duration: 0.045, gain: 0.05 });
  }

  /**
   * Light upward whoosh when the player jumps.
   */
  playJump() {
    this._playTone({ freq: 180, endFreq: 360, type: "sine", duration: 0.12, gain: 0.08 });
  }

  /**
   * Metallic anvil clang when hammering or stoking the forge.
   */
  playHammerStrike() {
    this._playTone({ freq: 880, endFreq: 620, type: "triangle", duration: 0.22, gain: 0.14 });
    this._playTone({ freq: 1320, endFreq: 990, type: "sine", duration: 0.28, gain: 0.08, delay: 0.01 });
  }

  /**
   * Pressurized steam hiss for quenching trough or boiler valve.
   */
  playSteamHiss() {
    this._playTone({ freq: 620, endFreq: 240, type: "sawtooth", duration: 0.26, gain: 0.05 });
  }

  playRingLock() {
    this._playTone({ freq: 587.33, type: "triangle", duration: 0.16, gain: 0.11 });
    this._playTone({ freq: 880, type: "sine", duration: 0.22, gain: 0.09, delay: 0.05 });
  }

  playCorrectAlignment() {
    this._playTone({ freq: 523.25, type: "triangle", duration: 0.24, gain: 0.13, delay: 0 });
    this._playTone({ freq: 659.25, type: "triangle", duration: 0.26, gain: 0.13, delay: 0.07 });
    this._playTone({ freq: 783.99, type: "sine", duration: 0.34, gain: 0.14, delay: 0.14 });
  }

  playIncorrectAlignment() {
    this._playTone({ freq: 155, endFreq: 95, type: "sawtooth", duration: 0.24, gain: 0.13, delay: 0 });
    this._playTone({ freq: 142, endFreq: 88, type: "square", duration: 0.22, gain: 0.08, delay: 0.03 });
  }

  playTriangulationSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      this._playTone({
        freq,
        type: idx % 2 === 0 ? "triangle" : "sine",
        duration: 0.42,
        gain: 0.14,
        delay: idx * 0.075,
      });
    });
  }

  playDefeat() {
    const notes = [220, 196, 164.81, 130.81];
    notes.forEach((freq, idx) => {
      this._playTone({
        freq,
        type: "sawtooth",
        duration: 0.38,
        gain: 0.11,
        delay: idx * 0.12,
      });
    });
  }
};
