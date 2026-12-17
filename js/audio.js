/**
 * Web Audio API Procedural Arcade Sound & Music Engine
 * Generates metallic impacts, throws, UI clicks, fanfares, and a cheerful carnival loop.
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const AudioEngine = {
    ctx: null,
    sfxEnabled: true,
    musicEnabled: true,
    _musicTimer: null,
    _musicStep: 0,
    _lastCanHitTime: 0,
    _lastClatterTime: 0,
    _lastStretchTick: 0,

    init(settings) {
      if (settings) {
        this.sfxEnabled = settings.sfx !== false;
        this.musicEnabled = settings.music !== false;
      }
    },

    _ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    unlock() {
      const ctx = this._ensureContext();
      if (ctx && this.musicEnabled && !this._musicTimer) {
        this.startMusic();
      }
    },

    setSfxEnabled(enabled) {
      this.sfxEnabled = Boolean(enabled);
    },

    setMusicEnabled(enabled) {
      this.musicEnabled = Boolean(enabled);
      if (this.musicEnabled) {
        this._ensureContext();
        this.startMusic();
      } else {
        this.stopMusic();
      }
    },

    /**
     * Play crisp button pop sound
     */
    playClick() {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.06);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    },

    /**
     * Subtle slingshot stretch tick as power builds
     */
    playStretchTick(powerRatio) {
      if (!this.sfxEnabled) return;
      const nowMs = performance.now();
      if (nowMs - this._lastStretchTick < 75) return;
      this._lastStretchTick = nowMs;

      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220 + powerRatio * 240, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    },

    /**
     * Ball launch whoosh
     */
    playLaunch(powerRatio = 0.7) {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Swoosh noise burst
      const bufferSize = Math.floor(ctx.sampleRate * 0.16);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(350 + powerRatio * 450, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);

      // Punchy elastic snap
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
      oscGain.gain.setValueAtTime(0.14, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    },

    /**
     * Metallic clang when ball strikes a can
     */
    playBallHitCan(intensity = 0.8) {
      if (!this.sfxEnabled) return;
      const nowMs = performance.now();
      if (nowMs - this._lastCanHitTime < 35) return;
      this._lastCanHitTime = nowMs;

      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const vol = Math.min(0.28, 0.08 + intensity * 0.18);
      const baseFreq = 580 + Math.random() * 140;

      // Dual inharmonic metallic partials
      [1, 1.53, 2.38].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(baseFreq * mult, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * mult * 0.92, now + 0.18);

        gain.gain.setValueAtTime(vol / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 - idx * 0.03);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      });
    },

    /**
     * Lighter metallic rattle when cans hit each other or the floor
     */
    playCanClatter(intensity = 0.5) {
      if (!this.sfxEnabled) return;
      const nowMs = performance.now();
      if (nowMs - this._lastClatterTime < 48) return;
      this._lastClatterTime = nowMs;

      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const freq = 760 + Math.random() * 320;
      const vol = Math.min(0.14, 0.03 + intensity * 0.09);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.09);

      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    },

    /**
     * Score / Knockdown chime
     */
    playKnockdown(combo = 1) {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const pitch = 523.25 * Math.pow(1.06, Math.min(combo - 1, 8));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.09);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    },

    /**
     * Celebratory fanfare on level clear
     */
    playWin() {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = ctx.currentTime;

      notes.forEach((freq, i) => {
        const start = now + i * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.34);
      });
    },

    /**
     * Game over arcade cue
     */
    playLose() {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      const notes = [392.0, 349.23, 311.13, 261.63];
      const now = ctx.currentTime;

      notes.forEach((freq, i) => {
        const start = now + i * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;

        gain.gain.setValueAtTime(0.09, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    },

    /**
     * Gentle upbeat carnival background melody loop
     */
    startMusic() {
      if (!this.musicEnabled || this._musicTimer) return;
      const ctx = this._ensureContext();
      if (!ctx) return;

      // Cheerful C-major carnival waltz/march pattern (frequencies in Hz, 0 = rest)
      const melody = [
        523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 659.25,
        523.25, 0, 392.00, 440.00, 523.25, 0, 587.33, 0,
        659.25, 0, 783.99, 880.00, 783.99, 0, 659.25, 587.33,
        523.25, 587.33, 659.25, 0, 392.00, 0, 523.25, 0
      ];
      const bass = [
        130.81, 0, 196.00, 0, 164.81, 0, 196.00, 0,
        130.81, 0, 196.00, 0, 146.83, 0, 196.00, 0,
        164.81, 0, 196.00, 0, 174.61, 0, 196.00, 0,
        130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0
      ];

      const stepMs = 210;
      this._musicTimer = global.setInterval(() => {
        if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const idx = this._musicStep % melody.length;
        this._musicStep++;

        const mFreq = melody[idx];
        if (mFreq > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(mFreq, now);
          gain.gain.setValueAtTime(0.025, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.19);
        }

        const bFreq = bass[idx];
        if (bFreq > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(bFreq, now);
          gain.gain.setValueAtTime(0.022, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.18);
        }
      }, stepMs);
    },

    stopMusic() {
      if (this._musicTimer) {
        global.clearInterval(this._musicTimer);
        this._musicTimer = null;
      }
    }
  };

  CanSmash.Audio = AudioEngine;
})(window);
