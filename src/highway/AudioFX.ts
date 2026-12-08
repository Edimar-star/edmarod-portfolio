/**
 * Lightweight procedural Web Audio synthesizer (zero audio assets needed).
 * Starts silent until user interacts; can be muted anytime from the HUD.
 */
export class AudioFX {
  private ctx: AudioContext | null = null
  muted = false

  private ensureContext(): AudioContext | null {
    if (this.muted) return null
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AC) {
        this.ctx = new AC()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private beep(freq: number, dur: number, type: OscillatorType, gainVal: number, slideTo?: number): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur)
    }
    gain.gain.setValueAtTime(gainVal, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + dur)
  }

  playNearMiss(combo: number): void {
    const base = 440 + Math.min(combo, 8) * 55
    this.beep(base, 0.11, 'triangle', 0.08, base * 1.35)
  }

  playToken(): void {
    this.beep(660, 0.09, 'sine', 0.07, 990)
  }

  playBump(): void {
    this.beep(130, 0.16, 'sawtooth', 0.09, 58)
  }

  playCraneUnload(): void {
    this.beep(310, 0.14, 'triangle', 0.07, 465)
    window.setTimeout(() => this.beep(520, 0.18, 'sine', 0.07, 695), 140)
  }
}
