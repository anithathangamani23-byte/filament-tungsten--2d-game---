(function (global) {
  "use strict";

  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.humOsc = null;
      this.humHarm = null;
      this.humGain = null;
      this.ratchetAccum = 0;
    }

    unlock() {
      if (this.muted) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this._initHum();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    _initHum() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(58, now);

      const harm = this.ctx.createOscillator();
      harm.type = "sine";
      harm.frequency.setValueAtTime(116, now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(280, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      osc.connect(filter);
      harm.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      harm.start(now);

      this.humOsc = osc;
      this.humHarm = harm;
      this.humFilter = filter;
      this.humGain = gain;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    updateHum(tension, active, dt) {
      if (!this.ctx || !this.humGain || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (!active) {
        this.humGain.gain.setTargetAtTime(0.0001, now, 0.08);
        return;
      }

      const clamped = Math.max(0, Math.min(1, tension));
      const baseFreq = 58 + clamped * 112;
      this.humOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.humHarm.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.04);
      this.humFilter.frequency.setTargetAtTime(260 + clamped * 920, now, 0.05);
      this.humGain.gain.setTargetAtTime(0.012 + clamped * 0.045, now, 0.05);

      if (clamped > 0.08) {
        this.ratchetAccum += dt * (4 + clamped * 16);
        if (this.ratchetAccum >= 1) {
          this.ratchetAccum -= 1;
          this.playRatchet(clamped);
        }
      } else {
        this.ratchetAccum = 0;
      }
    }

    playRatchet(tension) {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(620 + tension * 520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.022);
      gain.gain.setValueAtTime(0.014 + tension * 0.018, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.026);
    }

    playBulbIgnite(combo) {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const idx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo || 1) - 1));
      const freq = PENTATONIC[idx];

      // Glass chime partial + warm body
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.04, now);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(this.ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.58);
      osc2.stop(now + 0.28);
    }

    playMote() {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1080, now + 0.09);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playSnap(power) {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const p = Math.max(0.25, Math.min(1, power));

      // Elastic metallic twang
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190 + p * 340, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.26);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(900 + p * 1200, now);
      filter.Q.setValueAtTime(2.6, now);

      gain.gain.setValueAtTime(0.14 * (0.65 + p * 0.45), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);

      // High electric crack
      this._playNoiseBurst(0.08, 2200, 0.08 * p);
    }

    playWispShatter() {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.15);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      this._playNoiseBurst(0.06, 1400, 0.045);
    }

    playDamage() {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.32);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
      this._playNoiseBurst(0.18, 600, 0.11);
    }

    playWaveClear() {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const notes = [261.63, 329.63, 392.0, 523.25];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        const t = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.76);
      });
    }

    _playNoiseBurst(duration, cutoff, volume) {
      if (!this.ctx) return;
      const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();
    }
  }

  global.TGC_Audio = SoundEngine;
})(window);
