import * as THREE from 'three'

export type WorkerRole = 'marshal' | 'inspector' | 'walker' | 'pedestrian'

export interface WorkerOptions {
  role: WorkerRole
  vestColor?: string
  helmetColor?: string
  pantsColor?: string
  skinColor?: string
  waypoints?: [number, number][]
  walkSpeed?: number
  facingYaw?: number
  phaseOffset?: number
}

const SKIN_TONES = ['#f2c9a0', '#e0ac7d', '#c68a5c', '#8d5524']
const VEST_COLORS = ['#f97316', '#eab308', '#84cc16', '#0ea5e9']
const CASUAL_TOPS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6']

/**
 * Scale-accurate 1.75 m tall articulated low-poly 3D human figure
 * matching the 1 unit = 1 meter scale of the semi-truck (2.95 m),
 * shipping containers (2.42 m), and sedans (1.45 m).
 */
export class WorkerRig {
  readonly group = new THREE.Group()

  private readonly role: WorkerRole
  private readonly leftLeg = new THREE.Group()
  private readonly rightLeg = new THREE.Group()
  private readonly leftArm = new THREE.Group()
  private readonly rightArm = new THREE.Group()
  private readonly headGroup = new THREE.Group()
  private readonly torsoGroup = new THREE.Group()

  private readonly waypoints: THREE.Vector2[]
  private wpIndex = 1
  private readonly walkSpeed: number
  private readonly phaseOffset: number

  constructor(opts: WorkerOptions) {
    this.role = opts.role
    this.walkSpeed = opts.walkSpeed ?? (opts.role === 'pedestrian' ? 1.35 : 1.65)
    this.phaseOffset = opts.phaseOffset ?? Math.random() * Math.PI * 2
    this.waypoints = (opts.waypoints ?? []).map(([x, z]) => new THREE.Vector2(x, z))

    const hash = Math.abs(Math.floor(this.phaseOffset * 100))
    const skinHex = opts.skinColor ?? SKIN_TONES[hash % SKIN_TONES.length]
    const isWorker = opts.role !== 'pedestrian'
    const topHex =
      opts.vestColor ??
      (isWorker ? VEST_COLORS[hash % VEST_COLORS.length] : CASUAL_TOPS[hash % CASUAL_TOPS.length])
    const pantsHex = opts.pantsColor ?? (isWorker ? '#1e293b' : '#334155')
    const helmetHex = opts.helmetColor ?? (opts.role === 'inspector' ? '#f8fafc' : '#facc15')

    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72 })
    const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.55 })
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.78 })
    const bootMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 })
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#cbd5e1',
      emissiveIntensity: 0.35,
      roughness: 0.3,
    })

    // Legs (hip pivot at y = 0.82 -> feet touch y = 0.00)
    const legGeo = new THREE.BoxGeometry(0.15, 0.68, 0.17)
    const bootGeo = new THREE.BoxGeometry(0.16, 0.14, 0.24)
    for (const [pivot, xOff] of [
      [this.leftLeg, -0.11],
      [this.rightLeg, 0.11],
    ] as const) {
      pivot.position.set(xOff, 0.82, 0)
      const leg = new THREE.Mesh(legGeo, pantsMat)
      leg.position.y = -0.34
      leg.castShadow = true
      pivot.add(leg)

      const boot = new THREE.Mesh(bootGeo, bootMat)
      boot.position.set(0, -0.75, 0.03)
      boot.castShadow = true
      pivot.add(boot)

      this.group.add(pivot)
    }

    // Torso (y = 0.82 .. 1.38)
    this.torsoGroup.position.set(0, 1.1, 0)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), topMat)
    torso.castShadow = true
    this.torsoGroup.add(torso)

    if (isWorker) {
      // Reflective hi-vis vest bands
      const bandLow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.26), stripeMat)
      bandLow.position.y = -0.14
      this.torsoGroup.add(bandLow)

      const bandHigh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.26), stripeMat)
      bandHigh.position.y = 0.04
      this.torsoGroup.add(bandHigh)
    }
    this.group.add(this.torsoGroup)

    // Arms (shoulder pivot at y = 1.33)
    const armGeo = new THREE.BoxGeometry(0.12, 0.46, 0.13)
    const handGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1)
    for (const [pivot, xOff] of [
      [this.leftArm, -0.28],
      [this.rightArm, 0.28],
    ] as const) {
      pivot.position.set(xOff, 1.33, 0)
      const arm = new THREE.Mesh(armGeo, topMat)
      arm.position.y = -0.21
      arm.castShadow = true
      pivot.add(arm)

      const hand = new THREE.Mesh(handGeo, skinMat)
      hand.position.y = -0.47
      pivot.add(hand)

      this.group.add(pivot)
    }

    // Role-specific tools / props
    if (this.role === 'marshal') {
      const wandMat = new THREE.MeshStandardMaterial({
        color: '#ff6b35',
        emissive: '#ff4500',
        emissiveIntensity: 2.2,
        roughness: 0.25,
      })
      const wandGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.36, 8)
      for (const arm of [this.leftArm, this.rightArm]) {
        const wand = new THREE.Mesh(wandGeo, wandMat)
        wand.position.set(0, -0.64, 0.08)
        wand.rotation.x = Math.PI * 0.25
        arm.add(wand)
      }
    } else if (this.role === 'inspector') {
      // Glowing cargo scanner tablet held in left hand
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.03, 0.3),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }),
      )
      board.position.set(0.06, -0.46, 0.16)
      this.leftArm.add(board)

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.22),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      )
      screen.rotation.x = -Math.PI / 2
      screen.position.set(0.06, -0.44, 0.16)
      this.leftArm.add(screen)
    }

    // Head (y = 1.50) + Hard Hat / Hair -> Total exact height = 1.75 m!
    this.headGroup.position.set(0, 1.51, 0)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.24), skinMat)
    head.castShadow = true
    this.headGroup.add(head)

    if (isWorker) {
      const hatMat = new THREE.MeshStandardMaterial({ color: helmetHex, roughness: 0.35 })
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), hatMat)
      dome.position.y = 0.14
      dome.castShadow = true
      this.headGroup.add(dome)

      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.34), hatMat)
      brim.position.set(0, 0.09, 0.03)
      this.headGroup.add(brim)
    } else {
      const hair = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.09, 0.26),
        new THREE.MeshStandardMaterial({ color: '#27202b', roughness: 0.85 }),
      )
      hair.position.y = 0.13
      this.headGroup.add(hair)
    }
    this.group.add(this.headGroup)

    if (this.waypoints.length > 0) {
      this.group.position.set(this.waypoints[0].x, 0, this.waypoints[0].y)
    }
    if (opts.facingYaw !== undefined) {
      this.group.rotation.y = opts.facingYaw
    }
  }

  update(dt: number, elapsed: number): void {
    const t = elapsed + this.phaseOffset

    if (this.waypoints.length >= 2) {
      const target = this.waypoints[this.wpIndex]
      const dx = target.x - this.group.position.x
      const dz = target.y - this.group.position.z
      const dist = Math.hypot(dx, dz)

      if (dist < 0.25) {
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length
      } else {
        const step = Math.min(dist, this.walkSpeed * dt)
        this.group.position.x += (dx / dist) * step
        this.group.position.z += (dz / dist) * step
        const desiredYaw = Math.atan2(dx, dz)
        let diff = desiredYaw - this.group.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        this.group.rotation.y += diff * Math.min(1, dt * 8)
      }

      const swing = Math.sin(t * this.walkSpeed * 3.8)
      this.leftLeg.rotation.x = swing * 0.52
      this.rightLeg.rotation.x = -swing * 0.52
      this.leftArm.rotation.x = -swing * 0.42
      this.rightArm.rotation.x = swing * 0.42
      this.torsoGroup.position.y = 1.1 + Math.abs(swing) * 0.025
      return
    }

    if (this.role === 'marshal') {
      // Rhythmic ground-crew aircraft/crane marshaling signal with twin glowing wands!
      const wave = Math.sin(t * 4.4)
      this.leftArm.rotation.z = -2.35 + wave * 0.48
      this.rightArm.rotation.z = 2.35 - wave * 0.48
      this.leftArm.rotation.x = -0.35
      this.rightArm.rotation.x = -0.35
      this.headGroup.rotation.y = Math.sin(t * 1.4) * 0.22
    } else if (this.role === 'inspector') {
      // Holds glowing scanner tablet in left hand, checks packages & nods!
      this.leftArm.rotation.x = -0.78
      this.leftArm.rotation.z = -0.15
      this.rightArm.rotation.x = -0.45 + Math.sin(t * 2.6) * 0.25
      this.headGroup.rotation.x = 0.14 + Math.sin(t * 2.0) * 0.1
      this.headGroup.rotation.y = Math.sin(t * 1.1) * 0.3
    } else {
      // Idle standing crew subtly shifting weight & scanning area
      this.leftArm.rotation.x = Math.sin(t * 1.5) * 0.08
      this.rightArm.rotation.x = -Math.sin(t * 1.5) * 0.08
      this.headGroup.rotation.y = Math.sin(t * 0.9) * 0.35
    }
  }
}

/**
 * Generates a scrolling rubber conveyor-belt texture with metallic slat bars
 * and glowing amber directional chevrons (replaces spinning cylinders!).
 */
export function createConveyorBeltTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#181520'
  ctx.fillRect(0, 0, 256, 256)

  // Raised rubber belt treads / steel slats
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = '#2d293a'
    ctx.fillRect(10, y + 2, 236, 10)
    ctx.fillStyle = '#475569'
    ctx.fillRect(10, y + 12, 236, 3)
  }

  // Center directional chevron pointing along conveyor travel (+V)
  ctx.strokeStyle = accentHex
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const cy of [64, 192]) {
    ctx.beginPath()
    ctx.moveTo(86, cy - 18)
    ctx.lineTo(128, cy + 16)
    ctx.lineTo(170, cy - 18)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 3.6)
  return tex
}

/**
 * Creates a crisp backlit sign texture for the Conveyor Receiving / Sorting Building.
 */
export function createIntakeSignTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#14101d'
  ctx.fillRect(0, 0, 512, 160)

  ctx.strokeStyle = accentHex
  ctx.lineWidth = 10
  ctx.strokeRect(8, 8, 496, 144)

  ctx.fillStyle = accentHex
  ctx.fillRect(8, 8, 496, 34)

  ctx.fillStyle = '#14101d'
  ctx.font = '800 22px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('AUTOMATED PACKAGE INTAKE', 256, 32)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 44px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(label.toUpperCase(), 256, 114)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Articulated twin rear shipping-container doors with vertical locking bars
 * and an illuminated interior cargo recess. Mount flush against the unload
 * face of a docked/scanned container (+Z local normal).
 */
export class ContainerDoorRig {
  readonly group = new THREE.Group()
  private readonly leftPivot = new THREE.Group()
  private readonly rightPivot = new THREE.Group()
  private readonly doorMat: THREE.MeshStandardMaterial
  private readonly interiorGlowMat: THREE.MeshStandardMaterial
  private openAmount = 0
  private targetOpen = 0

  constructor(accentHex = '#f59e0b') {
    this.doorMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.44,
      metalness: 0.28,
    })
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1f1b2b', roughness: 0.52, metalness: 0.5 })
    const rodMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.8 })
    this.interiorGlowMat = new THREE.MeshStandardMaterial({
      color: '#1b1626',
      emissive: accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.7,
    })

    // Illuminated interior bay backing (visible when doors swing open!)
    const bayInterior = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 2.16), this.interiorGlowMat)
    bayInterior.position.set(0, 1.21, -0.02)
    this.group.add(bayInterior)

    // Outer steel doorframe
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.14, 0.14), frameMat)
    topBar.position.set(0, 2.35, 0.02)
    this.group.add(topBar)

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.12, 0.14), frameMat)
    botBar.position.set(0, 0.07, 0.02)
    this.group.add(botBar)

    for (const sx of [-1.18, 1.18]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.38, 0.14), frameMat)
      jamb.position.set(sx, 1.21, 0.02)
      this.group.add(jamb)
    }

    // Left hinged door leaf (hinge at x = -1.14)
    this.leftPivot.position.set(-1.14, 1.21, 0.06)
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.18, 0.08), this.doorMat)
    leftLeaf.position.set(0.56, 0, 0)
    leftLeaf.castShadow = true
    this.leftPivot.add(leftLeaf)

    for (const rx of [0.32, 0.84]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.08, 6), rodMat)
      rod.position.set(rx, 0, 0.06)
      this.leftPivot.add(rod)
    }
    this.group.add(this.leftPivot)

    // Right hinged door leaf (hinge at x = +1.14)
    this.rightPivot.position.set(1.14, 1.21, 0.06)
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.18, 0.08), this.doorMat)
    rightLeaf.position.set(-0.56, 0, 0)
    rightLeaf.castShadow = true
    this.rightPivot.add(rightLeaf)

    for (const rx of [-0.32, -0.84]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.08, 6), rodMat)
      rod.position.set(rx, 0, 0.06)
      this.rightPivot.add(rod)
    }
    this.group.add(this.rightPivot)

    this.group.visible = false
  }

  setAccent(hex: string): void {
    this.doorMat.color.set(hex)
    this.interiorGlowMat.emissive.set(hex)
  }

  setMounted(visible: boolean, openImmediately = false): void {
    this.group.visible = visible
    if (!visible) {
      this.openAmount = 0
      this.targetOpen = 0
      this.applyAngles()
    } else if (openImmediately) {
      this.targetOpen = 1
    }
  }

  setOpen(open: boolean): void {
    this.targetOpen = open ? 1 : 0
  }

  update(dt: number): void {
    if (!this.group.visible) return
    const speed = this.targetOpen > this.openAmount ? 2.4 : 3.4
    this.openAmount = THREE.MathUtils.lerp(this.openAmount, this.targetOpen, Math.min(1, dt * speed))
    if (Math.abs(this.openAmount - this.targetOpen) < 0.005) {
      this.openAmount = this.targetOpen
    }
    this.applyAngles()
  }

  private applyAngles(): void {
    // Swing outward 118 deg so doors frame the open container cleanly without clipping the conveyor!
    const angle = this.openAmount * 2.06
    this.leftPivot.rotation.y = -angle
    this.rightPivot.rotation.y = angle
  }
}
