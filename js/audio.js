/**
 * Procedural Web Audio Synthesizer for Ember Astrolabe
 *
 * Generates crisp metallic clicks, harmonic alignment chimes,
 * dissonant mismatch thuds, and triumphant triangulation chords
 * with zero external audio files required.
 */
window.GameApp = window.GameApp || {};

window.GameApp.SoundEngine = class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _playTone({ freq, endFreq = null, type = "sine", duration = 0.2, gain = 0.14, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx) return;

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
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Subtle chime when a single altitude ring locks onto its star bearing.
   */
  playRingLock() {
    this._playTone({ freq: 587.33, type: "triangle", duration: 0.16, gain: 0.11 });
    this._playTone({ freq: 880, type: "sine", duration: 0.22, gain: 0.09, delay: 0.05 });
  }

  /**
   * Warm ascending chord for a verified correct star bearing alignment.
   */
  playCorrectAlignment() {
    this._playTone({ freq: 523.25, type: "triangle", duration: 0.24, gain: 0.13, delay: 0 });
    this._playTone({ freq: 659.25, type: "triangle", duration: 0.26, gain: 0.13, delay: 0.07 });
    this._playTone({ freq: 783.99, type: "sine", duration: 0.34, gain: 0.14, delay: 0.14 });
  }

  /**
   * Low dissonant iron thud for an incorrect alignment.
   */
  playIncorrectAlignment() {
    this._playTone({ freq: 155, endFreq: 95, type: "sawtooth", duration: 0.24, gain: 0.13, delay: 0 });
    this._playTone({ freq: 142, endFreq: 88, type: "square", duration: 0.22, gain: 0.08, delay: 0.03 });
  }

  /**
   * Triumphant celestial arpeggio for successful triangulation.
   */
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
};
