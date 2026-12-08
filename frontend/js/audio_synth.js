/**
 * 《澄怀阁夜雨》 - Procedural Pentatonic WebAudio Synthesizer
 * Zero-dependency guzheng/piano pentatonic motif engine + soft SFX + heartbeat pulse
 */
(function (global) {
  'use strict';

  const MOOD_PRESETS = {
    title_osmanthus: {
      tempoMs: 680,
      scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
      pattern: [4, 2, 3, 5, 4, 2, 1, 0, 2, 4, 5, 3, 2, 1, 2, 4],
      wave: 'triangle',
      padFreq: 130.81,
      gainScale: 0.72,
    },
    rain_ink: {
      tempoMs: 760,
      scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
      pattern: [0, 2, 4, 3, 2, 1, 0, -1, 4, 3, 2, 4, 5, 3, 2, 0],
      wave: 'sine',
      padFreq: 110.0,
      gainScale: 0.65,
    },
    market_morning: {
      tempoMs: 460,
      scale: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
      pattern: [0, 2, 3, 4, 5, 4, 3, 2, 1, 3, 4, 6, 5, 3, 2, 1],
      wave: 'triangle',
      padFreq: 146.83,
      gainScale: 0.74,
    },
    tension_debate: {
      tempoMs: 420,
      scale: [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
      pattern: [0, 0, 3, 2, 0, 4, 3, 1, 0, 2, 5, 4, 3, 2, 1, 0],
      wave: 'sawtooth',
      padFreq: 98.0,
      gainScale: 0.42,
    },
    intimate_pulse: {
      tempoMs: 720,
      scale: [261.63, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
      pattern: [1, 3, 4, 6, 5, 4, 3, 1, 0, 2, 4, 5, 4, 3, 2, 1],
      wave: 'sine',
      padFreq: 130.81,
      gainScale: 0.68,
    },
    whisper_intimate: {
      tempoMs: 840,
      scale: [293.66, 329.63, 440.0, 493.88, 587.33, 659.25],
      pattern: [0, 2, 3, 5, 4, 2, 1, 0, -1, 2, 3, 4, 2, 1, 0, -1],
      wave: 'sine',
      padFreq: 146.83,
      gainScale: 0.54,
    },
    mentor_rain: {
      tempoMs: 780,
      scale: [220.0, 246.94, 293.66, 329.63, 392.0, 440.0],
      pattern: [0, 1, 3, 4, 3, 2, 1, 0, 2, 4, 5, 3, 2, 1, 0, -1],
      wave: 'sine',
      padFreq: 110.0,
      gainScale: 0.58,
    },
    finale_fireworks: {
      tempoMs: 520,
      scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25, 783.99],
      pattern: [2, 4, 5, 7, 6, 5, 4, 2, 3, 5, 6, 7, 5, 4, 2, 0],
      wave: 'triangle',
      padFreq: 130.81,
      gainScale: 0.78,
    },
  };

  class AudioSynth {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
      this.currentMood = 'title_osmanthus';
      this.muted = false;
      this.bgmVolume = 0.5;
      this.sfxEnabled = true;
      this.stepIndex = 0;
      this.bgmTimer = null;
      this.heartbeatTimer = null;
      this.isHeartbeatActive = false;
      this.padOsc = null;
      this.padGain = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.bgmGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyVolumes();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    unlock() {
      if (this.ensureContext()) {
        if (!this.bgmTimer) {
          this.startBgmLoop();
        }
      }
    }

    applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const masterTarget = this.muted ? 0 : 1;
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
      this.bgmGain.gain.setTargetAtTime(this.bgmVolume * 0.36, now, 0.08);
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.55 : 0, now, 0.04);
    }

    setVolume(val) {
      this.bgmVolume = Math.max(0, Math.min(1, Number(val)));
      this.applyVolumes();
    }

    setSfxEnabled(enabled) {
      this.sfxEnabled = Boolean(enabled);
      this.applyVolumes();
    }

    toggleMute() {
      this.muted = !this.muted;
      this.applyVolumes();
      return !this.muted;
    }

    setMood(moodName) {
      const target = MOOD_PRESETS[moodName] ? moodName : 'rain_ink';
      if (this.currentMood === target && this.bgmTimer) return;
      this.currentMood = target;
      this.stepIndex = 0;
      if (this.ctx) {
        this.startBgmLoop();
      }
    }

    startBgmLoop() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (!this.ctx) return;

      const preset = MOOD_PRESETS[this.currentMood] || MOOD_PRESETS.rain_ink;
      this.updatePad(preset.padFreq);

      this.bgmTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.bgmVolume <= 0.01) return;
        const p = MOOD_PRESETS[this.currentMood] || MOOD_PRESETS.rain_ink;
        const idx = p.pattern[this.stepIndex % p.pattern.length];
        this.stepIndex += 1;
        if (idx >= 0 && p.scale[idx]) {
          this.pluckString(p.scale[idx], p.wave, p.gainScale);
          // Occasional harmonic octave shimmer
          if (this.stepIndex % 4 === 0 && p.scale[idx + 2]) {
            setTimeout(() => {
              this.pluckString(p.scale[idx + 2], 'sine', p.gainScale * 0.45);
            }, 95);
          }
        }
      }, preset.tempoMs);
    }

    updatePad(freq) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (!this.padOsc) {
        this.padOsc = this.ctx.createOscillator();
        this.padGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;
        this.padOsc.type = 'sine';
        this.padOsc.frequency.value = freq;
        this.padGain.gain.value = 0.05;
        this.padOsc.connect(filter);
        filter.connect(this.padGain);
        this.padGain.connect(this.bgmGain);
        this.padOsc.start();
      } else {
        this.padOsc.frequency.setTargetAtTime(freq, now, 0.6);
      }
    }

    pluckString(freq, waveType = 'triangle', gainScale = 0.65) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = waveType;
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 4.2, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.15), now + 1.1);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18 * gainScale, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);

      osc.start(now);
      osc.stop(now + 1.5);
    }

    playClick() {
      if (!this.ensureContext() || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.exponentialRampToValueAtTime(587, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playHover() {
      if (!this.ensureContext() || !this.sfxEnabled || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1046.5, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playChime() {
      if (!this.ensureContext() || !this.sfxEnabled || this.muted) return;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        setTimeout(() => {
          if (!this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.48);
        }, i * 65);
      });
    }

    setHeartbeat(active) {
      const next = Boolean(active);
      if (next === this.isHeartbeatActive) return;
      this.isHeartbeatActive = next;
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      if (next) {
        this.triggerHeartbeatThump();
        this.heartbeatTimer = setInterval(() => this.triggerHeartbeatThump(), 1350);
      }
    }

    triggerHeartbeatThump() {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxEnabled) return;
      [0, 210].forEach((offset, idx) => {
        setTimeout(() => {
          if (!this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 64 : 54, now);
          osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
          gain.gain.setValueAtTime(idx === 0 ? 0.22 : 0.15, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain);
          gain.connect(this.sfxGain);
          osc.start(now);
          osc.stop(now + 0.2);
        }, offset);
      });
    }
  }

  global.GalAudioSynth = new AudioSynth();
})(window);
