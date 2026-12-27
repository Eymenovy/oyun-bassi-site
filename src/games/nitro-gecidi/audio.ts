/**
 * Pure Web Audio API procedural sports car engine + nitro roar + wind/near-miss audio synthesizer.
 * Zero external audio files required.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscLow: OscillatorNode | null = null;
  private oscMid: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private muted = false;
  private running = false;

  public start(): void {
    if (this.running) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.28;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Engine harmonic stack
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;
    engFilter.Q.value = 2.6;

    const engGain = ctx.createGain();
    engGain.gain.value = 0.08;

    const oscLow = ctx.createOscillator();
    oscLow.type = 'sawtooth';
    oscLow.frequency.value = 55;

    const oscMid = ctx.createOscillator();
    oscMid.type = 'triangle';
    oscMid.frequency.value = 110;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'square';
    oscSub.frequency.value = 27.5;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.28;

    oscLow.connect(engFilter);
    oscMid.connect(engFilter);
    oscSub.connect(subGain);
    subGain.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);

    oscLow.start();
    oscMid.start();
    oscSub.start();

    this.oscLow = oscLow;
    this.oscMid = oscMid;
    this.oscSub = oscSub;
    this.engineFilter = engFilter;
    this.engineGain = engGain;

    // Shared white noise buffer for nitro roar & wind rush
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;

    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 0.9;

    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0;

    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(master);
    nitroSrc.start();

    this.nitroFilter = nitroFilter;
    this.nitroGain = nitroGain;

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 950;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    this.windGain = windGain;
    this.running = true;
  }

  public update(speedRatio: number, isBoosting: boolean, active: boolean): void {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.5, speedRatio));

    if (!active) {
      this.engineGain?.gain.setTargetAtTime(0.025, now, 0.1);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.1);
      this.windGain?.gain.setTargetAtTime(0, now, 0.1);
      this.oscLow?.frequency.setTargetAtTime(48, now, 0.12);
      this.oscMid?.frequency.setTargetAtTime(96, now, 0.12);
      this.oscSub?.frequency.setTargetAtTime(24, now, 0.12);
      return;
    }

    // Virtual 6-gear RPM simulation
    const gearFreqMod = ((clamped * 4.5) % 1) * 0.42;
    const baseHz = 56 + clamped * 115 + gearFreqMod * 48 + (isBoosting ? 42 : 0);

    this.oscLow?.frequency.setTargetAtTime(baseHz, now, 0.05);
    this.oscMid?.frequency.setTargetAtTime(baseHz * 2.01, now, 0.05);
    this.oscSub?.frequency.setTargetAtTime(baseHz * 0.5, now, 0.05);

    this.engineFilter?.frequency.setTargetAtTime(
      260 + clamped * 880 + (isBoosting ? 900 : 0),
      now,
      0.06
    );
    this.engineGain?.gain.setTargetAtTime(0.09 + clamped * 0.075, now, 0.06);

    this.nitroGain?.gain.setTargetAtTime(isBoosting ? 0.36 : 0, now, 0.08);
    this.nitroFilter?.frequency.setTargetAtTime(isBoosting ? 720 + clamped * 500 : 420, now, 0.08);
    this.windGain?.gain.setTargetAtTime(Math.max(0, clamped - 0.15) * 0.11, now, 0.1);
  }

  public playNearMiss(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.18);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.running = false;
  }
}
