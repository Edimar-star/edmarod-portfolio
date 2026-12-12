/**
 * Hybrid Audio Engine for EDMAROD FREIGHT:
 * - Real CC0 MP3 driving music tracks (`/audio/*.mp3`) with seamless track switcher
 * - Procedural Web Audio SFX: RPM-driven semi-truck diesel hum, turbo spool + blow-off,
 *   dual-tone air horn, passing car Doppler whoosh, coastal bird calls & conveyor package chimes.
 */
export interface MusicTrackInfo {
  id: string
  name: string
  url: string
}

export const MUSIC_TRACKS: MusicTrackInfo[] = [
  { id: 'chill-lofi', name: 'Chill Lo-Fi', url: '/audio/chill-lofi.mp3' },
  { id: 'night-prowler', name: 'Night Prowler', url: '/audio/night-prowler.mp3' },
  { id: 'cyberpunk', name: 'Cyberpunk Moonlight', url: '/audio/cyberpunk.mp3' },
]

export class AudioFX {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null

  // Real MP3 music player
  private bgAudio: HTMLAudioElement | null = null
  private trackIndex = 0
  private audioUnlocked = false

  // Continuous engine & turbo nodes
  private engineOsc1: OscillatorNode | null = null
  private engineOsc2: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private turboNoise: AudioBufferSourceNode | null = null
  private turboFilter: BiquadFilterNode | null = null
  private turboGain: GainNode | null = null
  private wasBoosting = false

  sfxMuted = false
  musicEnabled = true

  private ensureMusicElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null
    if (!this.bgAudio) {
      const el = new Audio(MUSIC_TRACKS[this.trackIndex].url)
      el.loop = true
      el.volume = 0.42
      el.preload = 'auto'
      this.bgAudio = el
    }
    return this.bgAudio
  }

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
    return this.ctx
  }

  unlock(): void {
    this.audioUnlocked = true
    this.ensureContext()
    if (this.musicEnabled) {
      const el = this.ensureMusicElement()
      if (el && el.paused) {
        void el.play().catch(() => {})
      }
    }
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

    const targetGain = speed < 1 ? 0.015 : 0.024 + Math.min(0.022, rpmNorm * 0.018) + (boosting ? 0.012 : 0)
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.1)

    if (this.turboGain && this.turboFilter) {
      if (boosting && speed > 15) {
        this.turboFilter.frequency.setTargetAtTime(1150 + rpmNorm * 650, now, 0.12)
        this.turboGain.gain.setTargetAtTime(0.04, now, 0.12)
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
    gain.gain.setValueAtTime(0.055, now)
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
    master.gain.linearRampToValueAtTime(0.12, now + 0.04)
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
    this.beep(base, 0.11, 'triangle', 0.08, base * 1.35)
  }

  playToken(): void {
    this.beep(660, 0.09, 'sine', 0.08, 990)
  }

  playTurboToken(): void {
    this.beep(520, 0.1, 'triangle', 0.085, 1040)
    window.setTimeout(() => this.beep(880, 0.14, 'sine', 0.085, 1480), 80)
  }

  playPackageScan(): void {
    this.beep(587.33, 0.08, 'triangle', 0.075, 880)
    window.setTimeout(() => this.beep(1046.5, 0.11, 'sine', 0.065), 75)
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
    this.beep(310, 0.14, 'triangle', 0.075, 465)
    window.setTimeout(() => this.beep(520, 0.18, 'sine', 0.075, 695), 140)
  }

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
      gain.gain.linearRampToValueAtTime(0.02, start + 0.04)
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
    const el = this.ensureMusicElement()
    if (!el) return this.musicEnabled

    if (this.musicEnabled) {
      this.audioUnlocked = true
      void el.play().catch(() => {})
    } else {
      el.pause()
    }
    return this.musicEnabled
  }

  nextTrack(): MusicTrackInfo {
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length
    this.musicEnabled = true
    this.audioUnlocked = true
    const track = MUSIC_TRACKS[this.trackIndex]
    const el = this.ensureMusicElement()
    if (el) {
      el.pause()
      el.src = track.url
      el.currentTime = 0
      void el.play().catch(() => {})
    }
    return track
  }

  isUnlocked(): boolean {
    return this.audioUnlocked
  }

  suspendAll(): void {
    this.updateEngine(0, false, false)
    if (this.bgAudio && !this.bgAudio.paused) {
      this.bgAudio.pause()
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {})
    }
  }

  resumeIfEnabled(): void {
    if (!this.audioUnlocked) return
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    if (this.musicEnabled && this.bgAudio && this.bgAudio.paused) {
      void this.bgAudio.play().catch(() => {})
    }
  }

  dispose(): void {
    try {
      this.bgAudio?.pause()
      this.engineOsc1?.stop()
      this.engineOsc2?.stop()
      this.turboNoise?.stop()
      void this.ctx?.close()
    } catch {
      // ignore close errors
    }
  }
}
