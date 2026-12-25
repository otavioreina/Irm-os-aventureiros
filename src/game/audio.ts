import type { SurfaceType } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private surfaceNoiseGain: GainNode | null = null;
  private surfaceFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private active = false;
  private unlocked = false;
  private comboPitchStep = 0;
  private lastPickupTime = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // White noise buffer for splashes, dirt crunch, wood rattle, turbo hiss
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // RC electric motor dual oscillators
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'bandpass';
      engFilter.frequency.value = 520;
      engFilter.Q.value = 2.2;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 110;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 222;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Looping surface texture noise
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = buf;
      surfSrc.loop = true;

      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'bandpass';
      surfFilter.frequency.value = 700;
      surfFilter.Q.value = 0.8;

      const surfGain = ctx.createGain();
      surfGain.gain.value = 0;

      surfSrc.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(master);
      surfSrc.start();

      this.surfaceFilter = surfFilter;
      this.surfaceNoiseGain = surfGain;

      this.unlocked = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public setDrivingActive(on: boolean): void {
    this.active = on;
    if (!on && this.ctx && this.engineGain && this.surfaceNoiseGain) {
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.surfaceNoiseGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public update(speedRatio: number, airborne: boolean, surface: SurfaceType, boosting: boolean): void {
    if (!this.unlocked || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.surfaceNoiseGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const r = Math.min(1.4, Math.max(0, speedRatio));
    const baseFreq = 95 + r * 285 + (boosting ? 95 : 0) + (airborne ? 65 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(420 + r * 1100 + (boosting ? 600 : 0), now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.055 + r * 0.095 + (boosting ? 0.04 : 0), now, 0.06);

    if (this.surfaceFilter && this.surfaceNoiseGain) {
      if (airborne || r < 0.08) {
        this.surfaceNoiseGain.gain.setTargetAtTime(0, now, 0.05);
      } else if (surface === 'water') {
        this.surfaceFilter.type = 'bandpass';
        this.surfaceFilter.frequency.setTargetAtTime(1650, now, 0.04);
        this.surfaceFilter.Q.setTargetAtTime(0.6, now, 0.04);
        this.surfaceNoiseGain.gain.setTargetAtTime(Math.min(0.24, r * 0.22), now, 0.04);
      } else if (surface === 'mud') {
        this.surfaceFilter.type = 'lowpass';
        this.surfaceFilter.frequency.setTargetAtTime(520 + r * 350, now, 0.05);
        this.surfaceFilter.Q.setTargetAtTime(1.2, now, 0.05);
        this.surfaceNoiseGain.gain.setTargetAtTime(Math.min(0.16, r * 0.14), now, 0.05);
      } else if (surface === 'bridge') {
        this.surfaceFilter.type = 'bandpass';
        this.surfaceFilter.frequency.setTargetAtTime(340, now, 0.05);
        this.surfaceFilter.Q.setTargetAtTime(2.0, now, 0.05);
        this.surfaceNoiseGain.gain.setTargetAtTime(Math.min(0.11, r * 0.1), now, 0.05);
      } else {
        this.surfaceFilter.type = 'bandpass';
        this.surfaceFilter.frequency.setTargetAtTime(860, now, 0.06);
        this.surfaceFilter.Q.setTargetAtTime(1.1, now, 0.06);
        this.surfaceNoiseGain.gain.setTargetAtTime(Math.min(0.045, r * 0.045), now, 0.06);
      }
    }
  }

  public playSplash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.34);
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  public playJump(isRamp: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isRamp ? 190 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(isRamp ? 560 : 390, now + (isRamp ? 0.24 : 0.14));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isRamp ? 0.28 : 0.16));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playLanding(clean: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    if (clean) {
      const chime = this.ctx.createOscillator();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(523.25, now);
      chime.frequency.setValueAtTime(659.25, now + 0.06);
      chime.frequency.setValueAtTime(783.99, now + 0.12);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.16, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(now);
      chime.stop(now + 0.36);
    }
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPickupTime < 1.8) {
      this.comboPitchStep = Math.min(7, this.comboPitchStep + 1);
    } else {
      this.comboPitchStep = 0;
    }
    this.lastPickupTime = now;

    const semitones = [0, 2, 4, 7, 9, 12, 14, 16][this.comboPitchStep];
    const freq = 587.33 * Math.pow(2, semitones / 12);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.48, now + 0.12);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playTurbo(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.18);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playBonk(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.15);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playCountdown(go: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(go ? 784 : 440, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.42 : 0.18));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (go ? 0.45 : 0.2));
  }

  public playLapFanfare(finalFinish: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = finalFinish ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(f, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playBubblePop(combo = 1, special = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const step = Math.min(10, Math.max(0, combo - 1));
    const baseFreq = (special ? 460 : 320) * Math.pow(1.06, step);

    // Quick soap-membrane pitch sweep pop
    const osc = this.ctx.createOscillator();
    osc.type = special ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 2.15, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.1, now + 0.11);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(special ? 0.24 : 0.2, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (special ? 0.19 : 0.12));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (special ? 0.2 : 0.13));

    if (special) {
      const shimmer = this.ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(baseFreq * 2.5, now + 0.02);
      shimmer.frequency.exponentialRampToValueAtTime(baseFreq * 3.2, now + 0.16);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.11, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      shimmer.connect(sg);
      sg.connect(this.masterGain);
      shimmer.start(now + 0.02);
      shimmer.stop(now + 0.21);
    }
  }

  public playVillainAlert(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [290, 415];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      const gain = this.ctx.createGain();
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.075);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playVillainStun(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.34);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 14;
    lfoGain.gain.value = 42;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.4);
    lfo.stop(now + 0.4);
  }

  public playVillainCatch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.28);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  private lastArrowTime = 0;
  private lastCoinTime = 0;

  public playArrowShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastArrowTime < 0.055) return;
    this.lastArrowTime = now;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.055);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playCoinCollect(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinTime < 0.06) return;
    this.lastCoinTime = now;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 1040 + Math.random() * 240;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.32, now + 0.035);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playBuildTurret(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(170, now);
    thud.frequency.exponentialRampToValueAtTime(65, now + 0.12);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.22, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.15);

    const ping = this.ctx.createOscillator();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(660, now + 0.04);
    ping.frequency.exponentialRampToValueAtTime(990, now + 0.16);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.14, now + 0.04);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    ping.connect(pg);
    pg.connect(this.masterGain);
    ping.start(now + 0.04);
    ping.stop(now + 0.25);
  }

  public playMortarBoom(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      if (this.ctx) {
        void this.ctx.close();
      }
    } catch {
      // Ignore dispose errors
    }
    this.ctx = null;
  }
}
