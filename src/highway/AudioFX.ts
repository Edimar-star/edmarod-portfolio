/**
 * Procedural Web Audio Engine for EDMAROD FREIGHT:
 * - Continuous RPM-driven semi-truck diesel engine hum
 * - Turbo boost turbine whistle + blow-off valve release
 * - Dual-tone freight air horn (H)
 * - Passing NPC traffic Doppler whoosh
 * - 3 selectable driving music tracks (Sunset Synthwave / Caribbean Lo-Fi / Night Electro)
 */
export interface MusicTrackInfo {
  id: string
  name: string
  stepMs: number
}

export const MUSIC_TRACKS: MusicTrackInfo[] = [
  { id: 'synthwave', name: 'Sunset Synthwave', stepMs: 268 },
  { id: 'lofi', name: 'Caribbean Lo-Fi', stepMs: 315 },
  { id: 'electro', name: 'Night Electro', stepMs: 238 },
]

export class AudioFX {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private musicBus: GainNode | null = null

  // Continuous engine & turbo nodes
  private engineOsc1: OscillatorNode | null = null
  private engineOsc2: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private turboNoise: AudioBufferSourceNode | null = null
  private turboFilter: BiquadFilterNode | null = null
  private turboGain: GainNode | null = null
  private wasBoosting = false

  // Music scheduler
  private musicTimer: number | null = null
  private musicStep = 0
  private trackIndex = 0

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

      this.musicBus = this.ctx.createGain()
      this.musicBus.gain.value = 0.72
      this.musicBus.connect(this.ctx.destination)

      this.initContinuousEngine(this.ctx)
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.musicEnabled && this.musicTimer === null) {
          this.startMusicLoop()
        }
      }).catch(() => {})
    }

    if (this.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop()
    }
    return this.ctx
  }

  unlock(): void {
    this.ensureContext()
  }

  private createNoiseBuffer(ctx: AudioContext): void {
    const length = ctx.sampleRate * 2
    const buf = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    this.noiseBuffer = buf
  }

  private initContinuousEngine(ctx: AudioContext): void {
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
    this.engineFilter.frequency.setTargetAtTime(145 + rpmNorm * 230 + (boosting ? 175 : 0), now, 0.08)

    const targetGain = speed < 1 ? 0.018 : 0.028 + Math.min(0.026, rpmNorm * 0.02) + (boosting ? 0.014 : 0)
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.1)

    if (this.turboGain && this.turboFilter) {
      if (boosting && speed > 15) {
        this.turboFilter.frequency.setTargetAtTime(1150 + rpmNorm * 650, now, 0.12)
        this.turboGain.gain.setTargetAtTime(0.042, now, 0.12)
      } else {
        this.turboGain.gain.setTargetAtTime(0, now, 0.09)
        if (this.wasBoosting) this.playTurboBlowOff()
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
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.ctx.destination)
    src.start(now)
    src.stop(now + 0.25)
  }

  playHorn(): void {
    if (this.sfxMuted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [185, 233.08, 370]

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1180

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.001, now)
    master.gain.linearRampToValueAtTime(0.13, now + 0.04)
    master.gain.setValueAtTime(0.11, now + 0.42)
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

  /**
   * Deep resonant maritime cargo-ship foghorn (H in World 2 Archipelago!).
   */
  playFoghorn(): void {
    if (this.sfxMuted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [92.5, 138.59, 185.0] // Deep F#2 + C#3 maritime horn chord

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 520

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.001, now)
    master.gain.linearRampToValueAtTime(0.15, now + 0.12)
    master.gain.setValueAtTime(0.14, now + 0.72)
    master.gain.exponentialRampToValueAtTime(0.001, now + 1.15)

    filter.connect(master)
    master.connect(ctx.destination)

    for (const f of freqs) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(f, now)
      osc.connect(filter)
      osc.start(now)
      osc.stop(now + 1.18)
    }
  }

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
    gain.gain.linearRampToValueAtTime(0.06, now + 0.06)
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
    this.beep(base, 0.11, 'triangle', 0.085, base * 1.35)
  }

  playToken(): void {
    this.beep(660, 0.09, 'sine', 0.085, 990)
  }

  playTurboToken(): void {
    this.beep(520, 0.1, 'triangle', 0.09, 1040)
    window.setTimeout(() => this.beep(880, 0.14, 'sine', 0.09, 1480), 80)
  }

  playCrash(): void {
    this.beep(125, 0.26, 'sawtooth', 0.13, 42)
    if (!this.sfxMuted && this.ctx && this.noiseBuffer) {
      const now = this.ctx.currentTime
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const f = this.ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 620
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.15, now)
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
      src.connect(f)
      f.connect(g)
      g.connect(this.ctx.destination)
      src.start(now)
      src.stop(now + 0.36)
    }
  }

  playCraneUnload(): void {
    this.beep(310, 0.14, 'triangle', 0.08, 465)
    window.setTimeout(() => this.beep(520, 0.18, 'sine', 0.08, 695), 140)
  }

  /**
   * Subtle ambient coastal seabird / seagull call (2-note gentle melodic sweep).
   */
  playBirdCall(): void {
    if (this.sfxMuted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const base = 1750 + Math.random() * 520

    for (let k = 0; k < 2; k++) {
      const start = now + k * 0.22
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(base * (k === 0 ? 1.0 : 0.92), start)
      osc.frequency.exponentialRampToValueAtTime(base * (k === 0 ? 1.24 : 1.12), start + 0.06)
      osc.frequency.exponentialRampToValueAtTime(base * 0.78, start + 0.18)

      gain.gain.setValueAtTime(0.0005, start)
      gain.gain.linearRampToValueAtTime(0.022, start + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.19)

      osc.connect(gain)
      gain.connect(this.ctx.destination)
      osc.start(start)
      osc.stop(start + 0.2)
    }
  }

  toggleSfxMute(): boolean {
    this.sfxMuted = !this.sfxMuted
    return this.sfxMuted
  }

  getCurrentTrack(): MusicTrackInfo {
    return MUSIC_TRACKS[this.trackIndex]
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled
    if (this.musicEnabled) {
      this.ensureContext()
      this.restartMusicLoop()
    } else {
      this.stopMusicLoop()
    }
    return this.musicEnabled
  }

  nextTrack(): MusicTrackInfo {
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length
    this.musicEnabled = true
    this.ensureContext()
    this.restartMusicLoop()
    return this.getCurrentTrack()
  }

  private restartMusicLoop(): void {
    this.stopMusicLoop()
    this.musicStep = 0
    this.startMusicLoop()
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return
    const track = MUSIC_TRACKS[this.trackIndex]

    const triggerNote = () => {
      if (!this.musicEnabled || !this.ctx || !this.musicBus) return
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
        return
      }
      if (this.ctx.state !== 'running') return

      const now = this.ctx.currentTime
      const step = this.musicStep % 32
      const bar = Math.floor(step / 8)
      const beatInBar = step % 8

      if (track.id === 'synthwave') {
        this.playSynthwaveStep(this.ctx, this.musicBus, now, step, bar, beatInBar)
      } else if (track.id === 'lofi') {
        this.playLofiStep(this.ctx, this.musicBus, now, step, bar, beatInBar)
      } else {
        this.playElectroStep(this.ctx, this.musicBus, now, step, bar, beatInBar)
      }
      this.musicStep += 1
    }

    // Play first beat immediately so toggling/switching tracks gives instant audible feedback!
    triggerNote()
    this.musicTimer = window.setInterval(triggerNote, track.stepMs)
  }

  private playSynthwaveStep(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    step: number,
    bar: number,
    beatInBar: number,
  ): void {
    const bassNotes = [73.42, 73.42, 116.54, 116.54, 98.0, 98.0, 110.0, 110.0]
    const chords = [
      [293.66, 349.23, 440.0, 523.25],
      [233.08, 293.66, 349.23, 440.0],
      [196.0, 233.08, 293.66, 349.23],
      [220.0, 293.66, 329.63, 440.0],
    ]
    const arpScale = [587.33, 659.25, 698.46, 880.0, 698.46, 659.25, 587.33, 523.25]

    // Driving warm OutRun bass
    const bass = ctx.createOscillator()
    const bf = ctx.createBiquadFilter()
    const bg = ctx.createGain()
    bass.type = 'sawtooth'
    bass.frequency.value = bassNotes[Math.floor(step / 4) % bassNotes.length]
    bf.type = 'lowpass'
    bf.frequency.setValueAtTime(520, now)
    bf.frequency.exponentialRampToValueAtTime(160, now + 0.22)
    bg.gain.setValueAtTime(0.11, now)
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    bass.connect(bf)
    bf.connect(bg)
    bg.connect(dest)
    bass.start(now)
    bass.stop(now + 0.25)

    // Lush electric piano chord pad
    if (beatInBar === 0) {
      for (const freq of chords[bar % chords.length]) {
        const pad = ctx.createOscillator()
        const pg = ctx.createGain()
        pad.type = 'triangle'
        pad.frequency.value = freq
        pg.gain.setValueAtTime(0.001, now)
        pg.gain.linearRampToValueAtTime(0.048, now + 0.1)
        pg.gain.exponentialRampToValueAtTime(0.001, now + 1.9)
        pad.connect(pg)
        pg.connect(dest)
        pad.start(now)
        pad.stop(now + 1.95)
      }
    }

    // Bright melodic arpeggio
    if (beatInBar === 1 || beatInBar === 3 || beatInBar === 5 || beatInBar === 7) {
      const arp = ctx.createOscillator()
      const ag = ctx.createGain()
      arp.type = 'sine'
      arp.frequency.value = arpScale[step % arpScale.length]
      ag.gain.setValueAtTime(0.042, now)
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      arp.connect(ag)
      ag.connect(dest)
      arp.start(now)
      arp.stop(now + 0.24)
    }

    // Punchy kick & crisp retro snare
    if (beatInBar === 0 || beatInBar === 4) this.triggerKick(ctx, dest, now, 0.14)
    if (beatInBar === 2 || beatInBar === 6) this.triggerHat(ctx, dest, now, 0.05, 1600)
  }

  private playLofiStep(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    step: number,
    bar: number,
    beatInBar: number,
  ): void {
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
    ]
    const sub = [65.41, 55.0, 73.42, 98.0]
    const marimba = [523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0, 493.88]

    if (beatInBar === 0 || beatInBar === 3) {
      const b = ctx.createOscillator()
      const bg = ctx.createGain()
      b.type = 'sine'
      b.frequency.value = sub[bar % sub.length]
      bg.gain.setValueAtTime(0.14, now)
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
      b.connect(bg)
      bg.connect(dest)
      b.start(now)
      b.stop(now + 0.58)
    }

    if (beatInBar === 0 || beatInBar === 5) {
      for (const freq of chords[bar % chords.length]) {
        const ep = ctx.createOscillator()
        const eg = ctx.createGain()
        ep.type = 'sine'
        ep.frequency.value = freq
        eg.gain.setValueAtTime(0.001, now)
        eg.gain.linearRampToValueAtTime(0.044, now + 0.04)
        eg.gain.exponentialRampToValueAtTime(0.001, now + 1.1)
        ep.connect(eg)
        eg.connect(dest)
        ep.start(now)
        ep.stop(now + 1.15)
      }
    }

    if (beatInBar === 2 || beatInBar === 6 || beatInBar === 7) {
      const m = ctx.createOscillator()
      const mg = ctx.createGain()
      m.type = 'triangle'
      m.frequency.value = marimba[step % marimba.length]
      mg.gain.setValueAtTime(0.055, now)
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
      m.connect(mg)
      mg.connect(dest)
      m.start(now)
      m.stop(now + 0.22)
    }

    if (beatInBar === 0) this.triggerKick(ctx, dest, now, 0.12)
    if (beatInBar === 4) this.triggerHat(ctx, dest, now, 0.045, 2200)
  }

  private playElectroStep(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    step: number,
    bar: number,
    beatInBar: number,
  ): void {
    const bassSeq = [82.41, 82.41, 98.0, 82.41, 110.0, 98.0, 73.42, 82.41] // E minor driving riff
    const leadSeq = [329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 440.0]

    const b = ctx.createOscillator()
    const bf = ctx.createBiquadFilter()
    const bg = ctx.createGain()
    b.type = 'sawtooth'
    b.frequency.value = bassSeq[step % bassSeq.length] * (bar === 2 ? 1.122 : 1)
    bf.type = 'lowpass'
    bf.frequency.setValueAtTime(760, now)
    bf.frequency.exponentialRampToValueAtTime(180, now + 0.18)
    bg.gain.setValueAtTime(0.115, now)
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.21)
    b.connect(bf)
    bf.connect(bg)
    bg.connect(dest)
    b.start(now)
    b.stop(now + 0.22)

    if (beatInBar % 2 === 0) this.triggerKick(ctx, dest, now, 0.15)
    if (beatInBar % 2 === 1) this.triggerHat(ctx, dest, now, 0.045, 5200)

    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) {
      const lead = ctx.createOscillator()
      const lg = ctx.createGain()
      lead.type = 'square'
      lead.frequency.value = leadSeq[(step + bar) % leadSeq.length]
      lg.gain.setValueAtTime(0.028, now)
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.19)
      lead.connect(lg)
      lg.connect(dest)
      lead.start(now)
      lead.stop(now + 0.2)
    }
  }

  private triggerKick(ctx: AudioContext, dest: AudioNode, now: number, vol: number): void {
    const kick = ctx.createOscillator()
    const kg = ctx.createGain()
    kick.type = 'sine'
    kick.frequency.setValueAtTime(125, now)
    kick.frequency.exponentialRampToValueAtTime(42, now + 0.12)
    kg.gain.setValueAtTime(vol, now)
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    kick.connect(kg)
    kg.connect(dest)
    kick.start(now)
    kick.stop(now + 0.17)
  }

  private triggerHat(ctx: AudioContext, dest: AudioNode, now: number, vol: number, freq: number): void {
    if (!this.noiseBuffer) return
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const f = ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07)
    src.connect(f)
    f.connect(g)
    g.connect(dest)
    src.start(now)
    src.stop(now + 0.08)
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
