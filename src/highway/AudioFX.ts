/**
 * Procedural Web Audio Engine for EDMAROD FREIGHT:
 * - Continuous RPM-driven semi-truck diesel engine hum
 * - Turbo boost turbine whistle + blow-off valve release
 * - Dual-tone freight air horn (H)
 * - Passing NPC traffic Doppler whoosh
 * - Toggleable Golden-Hour Synthwave/Lo-Fi driving music
 * Zero external audio files needed — 100% Web Audio API.
 */
export class AudioFX {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null

  // Continuous engine & turbo nodes
  private engineOsc1: OscillatorNode | null = null
  private engineOsc2: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private turboNoise: AudioBufferSourceNode | null = null
  private turboFilter: BiquadFilterNode | null = null
  private turboGain: GainNode | null = null
  private wasBoosting = false

  // Chill synthwave driving music scheduler
  private musicTimer: number | null = null
  private musicStep = 0

  sfxMuted = false
  musicEnabled = true

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.createNoiseBuffer(this.ctx)
      this.initContinuousEngine(this.ctx)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    if (this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop()
    }
    return this.ctx
  }

  /** Call on first user click/keypress to unlock browser Web Audio smoothly */
  unlock(): void {
    this.ensureContext()
  }

  private createNoiseBuffer(ctx: AudioContext): void {
    const length = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    this.noiseBuffer = buf
  }

  private initContinuousEngine(ctx: AudioContext): void {
    // Dual detuned low-pass oscillators for warm diesel semi-truck idle & cruise rumble
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc2.type = 'triangle'
    osc1.frequency.value = 46
    osc2.frequency.value = 92

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 180
    filter.Q.value = 2.4

    const gain = ctx.createGain()
    gain.gain.value = 0

    osc1.connect(filter)
    osc2.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    osc1.start()
    osc2.start()

    this.engineOsc1 = osc1
    this.engineOsc2 = osc2
    this.engineFilter = filter
    this.engineGain = gain

    // Continuous filtered white noise for turbo spool whistle
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource()
      noise.buffer = this.noiseBuffer
      noise.loop = true

      const tFilter = ctx.createBiquadFilter()
      tFilter.type = 'bandpass'
      tFilter.frequency.value = 900
      tFilter.Q.value = 3.5

      const tGain = ctx.createGain()
      tGain.gain.value = 0

      noise.connect(tFilter)
      tFilter.connect(tGain)
      tGain.connect(ctx.destination)
      noise.start()

      this.turboNoise = noise
      this.turboFilter = tFilter
      this.turboGain = tGain
    }
  }

  updateEngine(speed: number, boosting: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.engineFilter) return
    const now = this.ctx.currentTime

    if (!active || this.sfxMuted || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12)
      if (this.turboGain) this.turboGain.gain.setTargetAtTime(0, now, 0.1)
      this.wasBoosting = false
      return
    }

    const rpmNorm = Math.min(1.4, Math.max(0, speed / 34))
    const baseFreq = 42 + rpmNorm * 46 + (boosting ? 16 : 0)
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08)
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.08)
    this.engineFilter.frequency.setTargetAtTime(150 + rpmNorm * 240 + (boosting ? 180 : 0), now, 0.08)

    const targetGain = speed < 1 ? 0.022 : 0.032 + Math.min(0.032, rpmNorm * 0.022) + (boosting ? 0.015 : 0)
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.1)

    // Turbo spool whistle + blow-off valve on release
    if (this.turboGain && this.turboFilter) {
      if (boosting && speed > 15) {
        this.turboFilter.frequency.setTargetAtTime(1150 + rpmNorm * 650, now, 0.12)
        this.turboGain.gain.setTargetAtTime(0.035, now, 0.12)
      } else {
        this.turboGain.gain.setTargetAtTime(0, now, 0.09)
        if (this.wasBoosting) {
          this.playTurboBlowOff()
        }
      }
    }
    this.wasBoosting = boosting && speed > 15
  }

  private playTurboBlowOff(): void {
    if (this.sfxMuted || !this.ctx || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(2400, now)
    filter.frequency.exponentialRampToValueAtTime(650, now + 0.22)
    filter.Q.value = 2.2
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.055, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.ctx.destination)
    src.start(now)
    src.stop(now + 0.25)
  }

  /**
   * Classic dual-tone semi-truck air horn (F#3 + A#3 brass chord)!
   */
  playHorn(): void {
    if (this.sfxMuted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [185, 233.08, 370]

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1150

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.001, now)
    master.gain.linearRampToValueAtTime(0.11, now + 0.04)
    master.gain.setValueAtTime(0.1, now + 0.42)
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.62)

    filter.connect(master)
    master.connect(ctx.destination)

    for (const f of freqs) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(f, now)
      osc.connect(filter)
      osc.start(now)
      osc.stop(now + 0.65)
    }
  }

  /** Subtle Doppler air whoosh when overtaking NPC traffic cars */
  playPassWhoosh(): void {
    if (this.sfxMuted || !this.ctx || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(780, now)
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.24)
    filter.Q.value = 1.6

    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(0.055, now + 0.06)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25)

    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.ctx.destination)
    src.start(now)
    src.stop(now + 0.26)
  }

  private beep(freq: number, dur: number, type: OscillatorType, gainVal: number, slideTo?: number): void {
    if (this.sfxMuted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur)
    gain.gain.setValueAtTime(gainVal, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + dur)
  }

  playNearMiss(combo: number): void {
    this.playPassWhoosh()
    const base = 440 + Math.min(combo, 8) * 55
    this.beep(base, 0.11, 'triangle', 0.075, base * 1.35)
  }

  playToken(): void {
    this.beep(660, 0.09, 'sine', 0.07, 990)
  }

  playCrash(): void {
    this.beep(125, 0.26, 'sawtooth', 0.12, 42)
    if (!this.sfxMuted && this.ctx && this.noiseBuffer) {
      const now = this.ctx.currentTime
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const f = this.ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 620
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.14, now)
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
      src.connect(f)
      f.connect(g)
      g.connect(this.ctx.destination)
      src.start(now)
      src.stop(now + 0.36)
    }
  }

  playCraneUnload(): void {
    this.beep(310, 0.14, 'triangle', 0.07, 465)
    window.setTimeout(() => this.beep(520, 0.18, 'sine', 0.07, 695), 140)
  }

  toggleSfxMute(): boolean {
    this.sfxMuted = !this.sfxMuted
    return this.sfxMuted
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled
    if (this.musicEnabled) {
      this.ensureContext()
      this.startMusicLoop()
    } else {
      this.stopMusicLoop()
    }
    return this.musicEnabled
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return
    // Warm Golden-Hour Lo-Fi Synthwave progression (108 BPM => 8th note ~ 278ms)
    const bassNotes = [73.42, 73.42, 116.54, 116.54, 98.0, 98.0, 110.0, 110.0] // D2 -> Bb2 -> G2 -> A2
    const chords = [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [220.0, 293.66, 329.63, 440.0], // A7sus4
    ]
    const arpScale = [587.33, 659.25, 698.46, 880.0, 698.46, 659.25, 587.33, 523.25]

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return
      const now = this.ctx.currentTime
      const step = this.musicStep % 32
      const bar = Math.floor(step / 8)
      const beatInBar = step % 8

      // Soft warm synthwave bass pulse on every 8th note
      const bassOsc = this.ctx.createOscillator()
      const bassFilter = this.ctx.createBiquadFilter()
      const bassGain = this.ctx.createGain()
      bassOsc.type = 'sawtooth'
      bassOsc.frequency.value = bassNotes[Math.floor(step / 4) % bassNotes.length]
      bassFilter.type = 'lowpass'
      bassFilter.frequency.setValueAtTime(340, now)
      bassFilter.frequency.exponentialRampToValueAtTime(140, now + 0.2)
      bassGain.gain.setValueAtTime(0.032, now)
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
      bassOsc.connect(bassFilter)
      bassFilter.connect(bassGain)
      bassGain.connect(this.ctx.destination)
      bassOsc.start(now)
      bassOsc.stop(now + 0.25)

      // Lush warm electric-piano chord pad on beat 0 of each bar
      if (beatInBar === 0) {
        const chord = chords[bar % chords.length]
        for (const freq of chord) {
          const pad = this.ctx.createOscillator()
          const padGain = this.ctx.createGain()
          pad.type = 'triangle'
          pad.frequency.value = freq
          padGain.gain.setValueAtTime(0.001, now)
          padGain.gain.linearRampToValueAtTime(0.014, now + 0.12)
          padGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.95)
          pad.connect(padGain)
          padGain.connect(this.ctx.destination)
          pad.start(now)
          pad.stop(now + 2.0)
        }
      }

      // Soft melodic sunset arpeggio sparkle on off-beats
      if (beatInBar === 2 || beatInBar === 5 || beatInBar === 7) {
        const arp = this.ctx.createOscillator()
        const arpGain = this.ctx.createGain()
        arp.type = 'sine'
        arp.frequency.value = arpScale[step % arpScale.length]
        arpGain.gain.setValueAtTime(0.012, now)
        arpGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22)
        arp.connect(arpGain)
        arpGain.connect(this.ctx.destination)
        arp.start(now)
        arp.stop(now + 0.24)
      }

      // Gentle chill kick on beats 0 & 4
      if (beatInBar === 0 || beatInBar === 4) {
        const kick = this.ctx.createOscillator()
        const kickGain = this.ctx.createGain()
        kick.type = 'sine'
        kick.frequency.setValueAtTime(110, now)
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.12)
        kickGain.gain.setValueAtTime(0.055, now)
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
        kick.connect(kickGain)
        kickGain.connect(this.ctx.destination)
        kick.start(now)
        kick.stop(now + 0.17)
      }

      this.musicStep += 1
    }, 275)
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer)
      this.musicTimer = null
    }
  }

  dispose(): void {
    this.stopMusicLoop()
    try {
      this.engineOsc1?.stop()
      this.engineOsc2?.stop()
      this.turboNoise?.stop()
      void this.ctx?.close()
    } catch {
      // ignore close errors
    }
  }
}
