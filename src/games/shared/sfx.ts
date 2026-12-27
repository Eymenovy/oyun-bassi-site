/**
 * Lightweight zero-dependency Web Audio sound synthesizer shared across Oyun Bassı mini-games.
 */
class GameSfx {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public tone(
    freq: number,
    duration = 0.12,
    type: OscillatorType = 'sine',
    volume = 0.16,
    endFreq?: number
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click() {
    this.tone(520, 0.06, 'triangle', 0.12, 340);
  }

  public coin() {
    this.tone(880, 0.09, 'sine', 0.14, 1320);
    setTimeout(() => this.tone(1320, 0.14, 'sine', 0.12, 1760), 55);
  }

  public error() {
    this.tone(210, 0.18, 'sawtooth', 0.14, 115);
  }

  public success() {
    this.tone(523, 0.1, 'triangle', 0.14);
    setTimeout(() => this.tone(659, 0.1, 'triangle', 0.14), 85);
    setTimeout(() => this.tone(784, 0.22, 'triangle', 0.16), 170);
  }

  public jump() {
    this.tone(240, 0.14, 'triangle', 0.13, 560);
  }

  public hit() {
    this.tone(130, 0.26, 'sawtooth', 0.22, 42);
  }
}

export const sfx = new GameSfx();
