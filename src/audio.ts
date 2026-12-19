type Tone = { frequency: number; duration: number; type?: OscillatorType; volume?: number };

export class AudioEngine {
  private context: AudioContext | null = null;
  private muted = false;
  private combo = 0;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.context) this.context.resume().catch(() => undefined);
  }

  isMuted() { return this.muted; }

  async resume() {
    if (this.muted) return;
    try {
      this.context ??= new AudioContext();
      await this.context.resume();
    } catch { /* Audio is optional in restricted browsers. */ }
  }

  private tone({ frequency, duration, type = 'sine', volume = 0.08 }: Tone) {
    if (this.muted || !this.context) return;
    try {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
      gain.gain.setValueAtTime(volume, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start();
      oscillator.stop(this.context.currentTime + duration);
    } catch { /* Never let an audio device stall the simulation. */ }
  }

  bank() { this.tone({ frequency: 520 + Math.min(this.combo, 8) * 55, duration: 0.09, type: 'triangle', volume: 0.045 }); }
  delivery(combo: number) {
    this.combo = combo;
    this.tone({ frequency: 560 + Math.min(combo, 8) * 68, duration: 0.22, type: 'sine', volume: 0.1 });
    if (combo > 1) setTimeout(() => this.tone({ frequency: 800 + combo * 40, duration: 0.2, type: 'triangle', volume: 0.07 }), 85);
  }
  warn() { this.tone({ frequency: 160, duration: 0.16, type: 'sawtooth', volume: 0.035 }); }
  blast() { this.tone({ frequency: 72, duration: 0.34, type: 'triangle', volume: 0.13 }); }
}