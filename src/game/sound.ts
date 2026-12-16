// Procedural Web Audio API pixel-medieval SFX synthesizer (zero external assets)

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainVal = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  click(): void {
    this.tone(520, 320, 0.04, 'square', 0.04);
  }

  coin(): void {
    this.tone(987, 1318, 0.07, 'square', 0.06, 0);
    this.tone(1318, 1760, 0.11, 'square', 0.05, 0.06);
  }

  horn(): void {
    this.tone(196, 220, 0.25, 'sawtooth', 0.07, 0);
    this.tone(293, 293, 0.35, 'sawtooth', 0.07, 0.18);
  }

  sword(): void {
    this.tone(740, 180, 0.09, 'sawtooth', 0.07, 0);
    this.tone(420, 120, 0.08, 'triangle', 0.06, 0.03);
  }

  arrow(): void {
    this.tone(900, 340, 0.12, 'triangle', 0.05, 0);
  }

  ram(): void {
    this.tone(140, 48, 0.26, 'sawtooth', 0.11, 0);
    this.tone(90, 40, 0.22, 'square', 0.08, 0.04);
  }

  wave(): void {
    this.tone(260, 180, 0.18, 'sine', 0.05, 0);
    this.tone(190, 140, 0.22, 'sine', 0.04, 0.1);
  }

  victory(): void {
    this.tone(392, 392, 0.14, 'square', 0.06, 0);
    this.tone(494, 494, 0.14, 'square', 0.06, 0.13);
    this.tone(587, 587, 0.14, 'square', 0.06, 0.26);
    this.tone(784, 784, 0.32, 'square', 0.07, 0.39);
  }

  defeat(): void {
    this.tone(330, 293, 0.2, 'sawtooth', 0.06, 0);
    this.tone(261, 196, 0.35, 'sawtooth', 0.06, 0.2);
  }
}

export const sfx = new SoundEngine();
