import * as THREE from 'three'
import { PROJECTS, type Project } from '../data/projects'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import type { AssetLibrary, ModelKey } from '../highway/AssetLibrary'
import type { AudioFX } from '../highway/AudioFX'
import { createDynamicSkyDome, TIME_PRESETS, type DynamicSkyRig, type TimeOfDay } from '../highway/environment'
import { SkyLife } from '../highway/skyLife'
import { TruckRig } from '../highway/TruckRig'
import {
  ContainerDoorRig,
  createConveyorBeltTexture,
  createIntakeSignTexture,
  WorkerRig,
} from '../highway/WorkerRig'

interface ContainerSlot {
  project: Project
  homePos: THREE.Vector3
  mesh: THREE.Group
  bayRingMat: THREE.MeshBasicMaterial
  statusOrbMat: THREE.MeshStandardMaterial
  inspected: boolean
}

type CraneState =
  | 'manual'
  | 'lowering-grab'
  | 'lifting'
  | 'lowering-drop'
  | 'scanning'
  | 'auto-move-pickup'
  | 'auto-move-scanner'
  | 'auto-return-grab'
  | 'auto-return-lift'
  | 'auto-return-move'
  | 'auto-return-drop'

export interface CraneHudSnapshot {
  inspectedCount: number
  inspectedSlugs: string[]
  totalProjects: number
  carryingProject: Project | null
  hoveredProject: Project | null
  overScanner: boolean
  busy: boolean
}

export interface CraneCallbacks {
  onHudUpdate: (hud: CraneHudSnapshot) => void
  onEventToast: (text: string, tone: 'gold' | 'emerald' | 'coral') => void
  onProjectScanned: (project: Project) => void
}

const CRANE_TOP_Y = 14.2
const RAIL_X = 19.5
const SCANNER_X = 0
const SCANNER_Z = 15

function createRoofLabelTexture(project: Project): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#151020'
  ctx.fillRect(0, 0, 512, 256)

  ctx.fillStyle = project.accentHex
  ctx.fillRect(0, 0, 512, 34)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 8
  ctx.strokeRect(8, 8, 496, 240)

  ctx.fillStyle = '#fde047'
  ctx.font = '800 30px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(`BAY ${project.index} · ${project.phase.toUpperCase()}`, 256, 86)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 54px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(project.shortName.toUpperCase(), 256, 162)

  ctx.fillStyle = '#bae6fd'
  ctx.font = '700 24px "JetBrains Mono", monospace'
  ctx.fillText('GRAB → DROP ON SCANNER', 256, 218)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function createScannerPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#10212e'
  ctx.fillRect(0, 0, 512, 512)

  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 14
  ctx.strokeRect(18, 18, 476, 476)

  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 6
  ctx.setLineDash([24, 16])
  ctx.strokeRect(54, 54, 404, 404)
  ctx.setLineDash([])

  // Crosshair
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(256, 70)
  ctx.lineTo(256, 442)
  ctx.moveTo(70, 256)
  ctx.lineTo(442, 256)
  ctx.stroke()

  ctx.fillStyle = '#38bdf8'
  ctx.textAlign = 'center'
  ctx.font = '900 42px "JetBrains Mono", monospace'
  ctx.fillText('HOLOGRAPHIC', 256, 224)
  ctx.fillStyle = '#fde047'
  ctx.font = '900 46px "JetBrains Mono", monospace'
  ctx.fillText('SCANNER PAD', 256, 286)
  ctx.fillStyle = '#e0f2fe'
  ctx.font = '700 24px "JetBrains Mono", monospace'
  ctx.fillText('DROP CONTAINER HERE [SPACE]', 256, 344)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class CraneYardWorld {
  private readonly container: HTMLElement
  private readonly assets: AssetLibrary
  private readonly audio: AudioFX
  private readonly callbacks: CraneCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera

  private skyRig!: DynamicSkyRig
  private skyLife!: SkyLife
  private hemiLight!: THREE.HemisphereLight
  private sunLight!: THREE.DirectionalLight
  private lampBulbMat!: THREE.MeshStandardMaterial

  // Giant Rail-Mounted Gantry Crane hierarchy
  private readonly gantryBridge = new THREE.Group()
  private readonly trolleyGroup = new THREE.Group()
  private readonly spreaderGroup = new THREE.Group()
  private readonly cables: THREE.Mesh[] = []
  private readonly targetReticle = new THREE.Group()
  private reticleMat!: THREE.MeshBasicMaterial
  private laserBeamMat!: THREE.MeshBasicMaterial

  // Holographic Scanner Pad, sweep effect, Opening Container Doors & 3D Package Conveyor Machine
  private scannerBeamRing!: THREE.Mesh
  private scannerSweepPlane!: THREE.Mesh
  private scannerSweepMat!: THREE.MeshBasicMaterial
  private scannerDoorRig!: ContainerDoorRig
  private readonly scannerConveyor = new THREE.Group()
  private scannerBeltTex!: THREE.CanvasTexture
  private scannerIntakeLedMat!: THREE.MeshStandardMaterial
  private scannerIntakeFlash = 0
  private activeScannerParcel: { mesh: THREE.Group; progress: number; deliveredFlash: boolean } | null = null
  private queuedNextSlug: string | null = null
  private readonly workers: WorkerRig[] = []

  private readonly slots: ContainerSlot[] = []
  private readonly sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = []

  // Crane kinematics & gameplay state
  private bridgeZ = 4
  private trolleyX = 0
  private spreaderDrop = 3.2
  private minRailZ = -32
  private maxRailZ = 20

  private craneState: CraneState = 'manual'
  private carriedSlot: ContainerSlot | null = null
  private pendingTargetSlot: ContainerSlot | null = null
  private isAutoSequence = false
  private dropDestination: 'scanner' | 'home' = 'scanner'
  private scanTimer = 0
  private drawerOpen = false
  private paused = true
  private currentTime: TimeOfDay = 'sunset'
  private birdTimer = 6.0

  // Camera & input (keyboard, touch buttons & unified mouse/touch canvas drag + tap)
  private readonly camPos = new THREE.Vector3(0, 22, 34)
  private readonly camLook = new THREE.Vector3(0, 2.5, 0)
  private readonly keys = new Set<string>()
  private touchX = 0
  private touchZ = 0
  private pointerActive = false
  private pointerId = -1
  private pointerLastX = 0
  private pointerLastY = 0
  private pointerDownTime = 0
  private pointerMovedDist = 0

  // Loop
  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudEmitTimer = 0
  private disposed = false

  constructor(container: HTMLElement, assets: AssetLibrary, audio: AudioFX, callbacks: CraneCallbacks) {
    this.container = container
    this.assets = assets
    this.audio = audio
    this.callbacks = callbacks

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.5,
      540,
    )

    this.setupAtmosphere()
    this.buildTerminalYard()
    this.buildProjectContainers()
    this.buildGiantGantryCrane()
    this.buildSparkPool()
    this.setTimeOfDay('sunset')
    this.bindEvents()

    this.lastTime = performance.now()
    if (!this.paused) {
      this.rafId = requestAnimationFrame(this.tick)
    }
  }

  private setupAtmosphere(): void {
    const init = TIME_PRESETS.sunset
    this.scene.fog = new THREE.FogExp2(init.fogColor, 0.0032)
    this.scene.background = new THREE.Color(init.fogColor)

    this.skyRig = createDynamicSkyDome(init)
    this.scene.add(this.skyRig.mesh)

    this.skyLife = new SkyLife(260, 14, 10)
    this.scene.add(this.skyLife.group)

    this.hemiLight = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity)
    this.scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight(init.dirColor, init.dirIntensity)
    this.sunLight.position.set(-38, 44, -48)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    const d = 68
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)

    const fill = new THREE.DirectionalLight('#a5b4fc', 0.52)
    fill.position.set(28, 20, 36)
    this.scene.add(fill)
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTime = tod
    const p = TIME_PRESETS[tod]
    this.skyRig.applyPreset(p)
    this.skyLife.setTimeOfDay(tod)
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(p.fogColor)
      this.scene.fog.density = Math.min(p.fogDensity, 0.0034)
    }
    this.scene.background = new THREE.Color(p.fogColor)
    this.hemiLight.color.set(p.hemiSky)
    this.hemiLight.groundColor.set(p.hemiGround)
    this.hemiLight.intensity = p.hemiIntensity
    this.sunLight.color.set(p.dirColor)
    this.sunLight.intensity = p.dirIntensity
    this.sunLight.position.set(p.dirOffset[0] * 1.2, p.dirOffset[1] * 1.4, p.dirOffset[2])
    if (this.lampBulbMat) this.lampBulbMat.emissiveIntensity = p.lampBulbIntensity
    this.renderer.toneMappingExposure = p.exposure
  }

  private buildTerminalYard(): void {
    // Automatically size yard rail length to fit 6, 20, or 50+ projects cleanly!
    const rows = Math.ceil(PROJECTS.length / 3)
    const rowSpacing = 12
    const yardBackZ = -4 - rows * rowSpacing
    this.minRailZ = yardBackZ + 4
    this.maxRailZ = 18
    const yardLen = Math.max(70, 36 - yardBackZ)
    const yardCenterZ = 28 - yardLen / 2

    // Broad warm coastal terminal plain
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      new THREE.MeshStandardMaterial({ color: '#8f5d4b', roughness: 0.96 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(0, -0.18, yardCenterZ)
    ground.receiveShadow = true
    this.scene.add(ground)

    // Paved industrial concrete container terminal apron
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.24, yardLen),
      new THREE.MeshStandardMaterial({ color: '#393342', roughness: 0.85 }),
    )
    apron.position.set(0, -0.1, yardCenterZ)
    apron.receiveShadow = true
    this.scene.add(apron)

    // Twin heavy steel crane rails along left (-19.5) and right (+19.5) sides!
    const railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.28 })
    const tieMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.55 })
    for (const rx of [-RAIL_X, RAIL_X]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, yardLen - 4), railMat)
      rail.position.set(rx, 0.14, yardCenterZ)
      rail.castShadow = true
      this.scene.add(rail)

      const hazardStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.4, yardLen - 4), tieMat)
      hazardStrip.rotation.x = -Math.PI / 2
      hazardStrip.position.set(rx, 0.03, yardCenterZ)
      this.scene.add(hazardStrip)
    }

    // Holographic Project Inspection Scanner Pad (x = 0, z = +15)
    const padTex = createScannerPadTexture()
    const scanPad = new THREE.Mesh(
      new THREE.PlaneGeometry(8.4, 8.4),
      new THREE.MeshStandardMaterial({
        map: padTex,
        emissive: '#38bdf8',
        emissiveMap: padTex,
        emissiveIntensity: 0.55,
        roughness: 0.4,
      }),
    )
    scanPad.rotation.x = -Math.PI / 2
    scanPad.position.set(SCANNER_X, 0.05, SCANNER_Z)
    this.scene.add(scanPad)

    // Corner holographic emitter pylons around the Scanner Pad
    const emitterMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 2.5,
    })
    for (const sx of [-4.2, 4.2]) {
      for (const sz of [-4.2, 4.2]) {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.3, 8), emitterMat)
        pylon.position.set(SCANNER_X + sx, 0.65, SCANNER_Z + sz)
        this.scene.add(pylon)
      }
    }

    // Pulsing outer holographic scanner ring + vertical sweep plane (animates during scan!)
    this.scannerBeamRing = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 4.85, 40),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    )
    this.scannerBeamRing.rotation.x = -Math.PI / 2
    this.scannerBeamRing.position.set(SCANNER_X, 0.07, SCANNER_Z)
    this.scene.add(this.scannerBeamRing)

    this.scannerSweepMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.scannerSweepPlane = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.25, 7.6), this.scannerSweepMat)
    this.scannerSweepPlane.position.set(SCANNER_X, 0.4, SCANNER_Z)
    this.scannerSweepPlane.visible = false
    this.scene.add(this.scannerSweepPlane)

    // Articulated container doors flush against the +X face of the scanned container!
    this.scannerDoorRig = new ContainerDoorRig('#38bdf8')
    this.scannerDoorRig.group.position.set(SCANNER_X + 3.02, 0.08, SCANNER_Z)
    this.scannerDoorRig.group.rotation.y = Math.PI / 2
    this.scene.add(this.scannerDoorRig.group)

    // 3D Package Conveyor Belt & Cargo Processing Receiving Building extending +X from Scanner Pad!
    this.scannerConveyor.position.set(SCANNER_X + 3.1, 0, SCANNER_Z)
    const convFrameMat = new THREE.MeshStandardMaterial({ color: '#242030', roughness: 0.5, metalness: 0.48 })
    const convDeck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.52, 2.2), convFrameMat)
    convDeck.position.set(3.9, 0.28, 0)
    convDeck.castShadow = true
    convDeck.receiveShadow = true
    this.scannerConveyor.add(convDeck)

    // Stationary steel side rails (ZERO spinning bars!)
    const convRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.28 })
    for (const sz of [-1.05, 1.05]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 0.12), convRailMat)
      sideRail.position.set(3.9, 0.64, sz)
      this.scannerConveyor.add(sideRail)
    }

    // Smooth scrolling vulcanized rubber conveyor belt with glowing cyan directional chevrons
    this.scannerBeltTex = createConveyorBeltTexture('#38bdf8')
    const beltSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(1.94, 7.6),
      new THREE.MeshStandardMaterial({ map: this.scannerBeltTex, roughness: 0.62, metalness: 0.15 }),
    )
    beltSurface.rotation.x = -Math.PI / 2
    beltSurface.rotation.z = Math.PI / 2
    beltSurface.position.set(3.9, 0.56, 0)
    beltSurface.receiveShadow = true
    this.scannerConveyor.add(beltSurface)

    const archMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.4,
    })
    for (const sz of [-1.1, 1.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.3, 0.18), archMat)
      leg.position.set(3.7, 1.48, sz)
      this.scannerConveyor.add(leg)
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 2.4), archMat)
    archTop.position.set(3.7, 2.6, 0)
    this.scannerConveyor.add(archTop)

    const laserCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.9),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    laserCurtain.rotation.y = Math.PI / 2
    laserCurtain.position.set(3.7, 1.56, 0)
    this.scannerConveyor.add(laserCurtain)

    // Dedicated Cargo Processing & Sorting Terminal Building at the end of the belt!
    const processingBldg = this.assets.clone('building-d', { targetHeight: 5.4 })
    processingBldg.position.set(9.7, 0, 0)
    processingBldg.rotation.y = -Math.PI / 2
    this.scannerConveyor.add(processingBldg)

    const chuteHousing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.4, 2.8), convFrameMat)
    chuteHousing.position.set(8.0, 1.2, 0)
    chuteHousing.castShadow = true
    this.scannerConveyor.add(chuteHousing)

    const chuteOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.7),
      new THREE.MeshBasicMaterial({ color: '#09070f' }),
    )
    chuteOpening.rotation.y = -Math.PI / 2
    chuteOpening.position.set(7.02, 1.18, 0)
    this.scannerConveyor.add(chuteOpening)

    const intakeSignTex = createIntakeSignTexture('CARGO PROCESSING', '#38bdf8')
    const intakeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.88),
      new THREE.MeshStandardMaterial({
        map: intakeSignTex,
        emissive: '#ffffff',
        emissiveMap: intakeSignTex,
        emissiveIntensity: 0.62,
        roughness: 0.3,
      }),
    )
    intakeSign.rotation.y = -Math.PI / 2
    intakeSign.position.set(7.0, 2.95, 0)
    this.scannerConveyor.add(intakeSign)

    this.scannerIntakeLedMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
    const intakeLed = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), this.scannerIntakeLedMat)
    intakeLed.position.set(6.98, 2.25, 1.15)
    this.scannerConveyor.add(intakeLed)

    this.scene.add(this.scannerConveyor)

    // Scale-accurate 1.75 m Animated Crane Yard Crew (10 active workers across the terminal!)
    const yardCrewSpecs: {
      role: 'marshal' | 'inspector' | 'walker'
      pos?: [number, number]
      waypoints?: [number, number][]
      yaw?: number
      vest: string
      helmet: string
      phase: number
    }[] = [
      // Marshal directing crane & containers onto Holographic Scanner Pad
      { role: 'marshal', pos: [-4.8, 14.5], yaw: Math.PI * 0.48, vest: '#f97316', helmet: '#facc15', phase: 0.2 },
      // Conveyor Inspector checking every parcel entering Cargo Processing Building
      { role: 'inspector', pos: [7.6, 12.6], yaw: 0, vest: '#eab308', helmet: '#f8fafc', phase: 1.1 },
      // Second inspector near the Cargo Processing terminal entrance
      { role: 'inspector', pos: [10.4, 17.5], yaw: Math.PI, vest: '#0ea5e9', helmet: '#f8fafc', phase: 2.2 },
      // Truck supervisor beside the parked EDMAROD semi-truck
      { role: 'inspector', pos: [-8.2, 16.6], yaw: -Math.PI * 0.65, vest: '#f97316', helmet: '#f8fafc', phase: 3.1 },
      // 6 patrolling yard crew walking safely along painted corridors & warehouse aprons
      {
        role: 'walker',
        waypoints: [
          [-16.2, 11],
          [-16.2, -16],
        ],
        vest: '#84cc16',
        helmet: '#facc15',
        phase: 0.7,
      },
      {
        role: 'walker',
        waypoints: [
          [16.2, 8],
          [16.2, -18],
        ],
        vest: '#f97316',
        helmet: '#facc15',
        phase: 1.9,
      },
      {
        role: 'walker',
        waypoints: [
          [-5.2, 5.5],
          [5.2, 5.5],
        ],
        vest: '#eab308',
        helmet: '#facc15',
        phase: 2.6,
      },
      {
        role: 'walker',
        waypoints: [
          [-5.2, -8.0],
          [5.2, -8.0],
        ],
        vest: '#0ea5e9',
        helmet: '#f8fafc',
        phase: 3.8,
      },
      {
        role: 'walker',
        waypoints: [
          [-24.2, 12],
          [-24.2, -12],
        ],
        vest: '#f97316',
        helmet: '#facc15',
        phase: 4.5,
      },
      {
        role: 'walker',
        waypoints: [
          [24.2, 10],
          [24.2, -14],
        ],
        vest: '#84cc16',
        helmet: '#facc15',
        phase: 5.3,
      },
    ]

    for (const spec of yardCrewSpecs) {
      const worker = new WorkerRig({
        role: spec.role,
        vestColor: spec.vest,
        helmetColor: spec.helmet,
        waypoints: spec.waypoints,
        facingYaw: spec.yaw,
        walkSpeed: 1.6,
        phaseOffset: spec.phase,
      })
      if (spec.pos) {
        worker.group.position.set(spec.pos[0], 0, spec.pos[1])
      }
      this.scene.add(worker.group)
      this.workers.push(worker)
    }

    // Your painted EDMAROD Semi-Truck parked proudly beside the Scanner Pad!
    const parkedTruck = new TruckRig(this.assets)
    parkedTruck.group.position.set(-12.2, 0, 15.2)
    parkedTruck.group.rotation.y = Math.PI * 0.16
    this.scene.add(parkedTruck.group)

    // Perimeter industrial warehouses, floodlights, solar arrays & coastal palms framing the yard!
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a3',
      emissive: '#ffae3d',
      emissiveIntensity: 3.0,
    })
    const bldgKeys: ModelKey[] = ['building-j', 'building-o', 'building-d', 'building-s', 'building-h']
    const palmKeys: ModelKey[] = ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palmShort']

    for (let i = 0; i < 4; i++) {
      const bz = 14 - i * 16
      for (const side of [-1, 1]) {
        const b = this.assets.clone(bldgKeys[(i + (side === 1 ? 2 : 0)) % bldgKeys.length], { targetHeight: 7.4 })
        b.position.set(side * 31, 0, bz)
        b.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2
        this.scene.add(b)

        const lamp = this.assets.clone('light-curved', { targetHeight: 8.5 })
        lamp.position.set(side * 23.2, 0, bz)
        lamp.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2
        this.scene.add(lamp)

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), this.lampBulbMat)
        bulb.position.set(side * 21.8, 8.2, bz)
        this.scene.add(bulb)

        const palm = this.assets.clone(palmKeys[(i + (side === 1 ? 1 : 0)) % palmKeys.length], { targetHeight: 9.2 })
        palm.position.set(side * 26.5, 0, bz - 7.5)
        palm.rotation.y = i * 1.4
        this.scene.add(palm)
      }
    }

    const tower = this.assets.clone('water-tower', { targetHeight: 14 })
    tower.position.set(-28, 0, yardBackZ - 6)
    this.scene.add(tower)

    const solar = this.assets.clone('solar-panel-landscape-group', { targetHeight: 4.2 })
    solar.position.set(27, 0, yardBackZ - 5)
    this.scene.add(solar)

    // ==================== RICH NORTH TERMINAL SKYLINE & CARIBBEAN HARBOR BACKDROP ====================
    const yardNorthZ = yardCenterZ - yardLen / 2

    // 1. Heavy Steel Rail End-Bumpers at the north ends of both crane rails
    const bumperMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45, metalness: 0.35 })
    const bumperDark = new THREE.MeshStandardMaterial({ color: '#1f1b2b', roughness: 0.55 })
    for (const rx of [-RAIL_X, RAIL_X]) {
      const stopBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 1.6), bumperDark)
      stopBase.position.set(rx, 0.72, yardNorthZ + 1.4)
      stopBase.castShadow = true
      this.scene.add(stopBase)

      const stopCap = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.4, 0.45), bumperMat)
      stopCap.position.set(rx, 1.2, yardNorthZ + 2.15)
      this.scene.add(stopCap)
    }

    // 2. Concrete Quay Wall + Backlit Terminal Arch Signboard framing the north edge
    const northFence = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.95, 0.7),
      new THREE.MeshStandardMaterial({ color: '#474152', roughness: 0.8 }),
    )
    northFence.position.set(0, 0.45, yardNorthZ - 0.6)
    northFence.castShadow = true
    this.scene.add(northFence)

    const gateArchMat = new THREE.MeshStandardMaterial({ color: '#272334', roughness: 0.45, metalness: 0.5 })
    for (const gx of [-11.5, 11.5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.2, 0.65), gateArchMat)
      pillar.position.set(gx, 4.1, yardNorthZ - 2.2)
      pillar.castShadow = true
      this.scene.add(pillar)
    }
    const signTex = createIntakeSignTexture('EDMAROD CLOUD TERMINAL · BARRANQUILLA', '#f59e0b')
    const northSign = new THREE.Mesh(
      new THREE.BoxGeometry(23.8, 3.2, 0.35),
      [
        gateArchMat,
        gateArchMat,
        gateArchMat,
        gateArchMat,
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: 0.62,
          roughness: 0.3,
        }),
        gateArchMat,
      ],
    )
    northSign.position.set(0, 7.2, yardNorthZ - 2.2)
    northSign.castShadow = true
    this.scene.add(northSign)

    // 3. Double-Stacked Reserve Container Walls behind the north quay
    const reserveVariants: ('shipping-container-a' | 'shipping-container-b' | 'shipping-container-c')[] = [
      'shipping-container-a',
      'shipping-container-b',
      'shipping-container-c',
    ]
    const reserveColors = ['#ef5b3c', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899']
    const stackXs = [-16.5, -9.5, 9.5, 16.5]
    stackXs.forEach((sx, idx) => {
      const bottomC = this.assets.clone(reserveVariants[idx % 3], {
        targetLength: 6.0,
        tintHex: reserveColors[idx % reserveColors.length],
        tintStrength: 0.55,
      })
      bottomC.position.set(sx, 0, yardNorthZ - 7.8)
      bottomC.rotation.y = Math.PI / 2
      this.scene.add(bottomC)

      const topC = this.assets.clone(reserveVariants[(idx + 1) % 3], {
        targetLength: 6.0,
        tintHex: reserveColors[(idx + 2) % reserveColors.length],
        tintStrength: 0.55,
      })
      topC.position.set(sx, 2.38, yardNorthZ - 7.8)
      topC.rotation.y = Math.PI / 2
      this.scene.add(topC)
    })

    // 4. North Port HQ Warehouses, Solar Farms, Power Pylons & Coastal Palms
    const northBldgs: { key: ModelKey; x: number; z: number; h: number }[] = [
      { key: 'building-j', x: 0, z: yardNorthZ - 14.5, h: 10.2 },
      { key: 'building-h', x: -19, z: yardNorthZ - 16.0, h: 8.4 },
      { key: 'building-o', x: 19, z: yardNorthZ - 16.0, h: 8.8 },
      { key: 'building-s', x: -34, z: yardNorthZ - 12.0, h: 7.4 },
      { key: 'building-d', x: 34, z: yardNorthZ - 12.0, h: 7.2 },
    ]
    for (const nb of northBldgs) {
      const m = this.assets.clone(nb.key, { targetHeight: nb.h })
      m.position.set(nb.x, 0, nb.z)
      this.scene.add(m)
    }

    for (const px of [-28, 0, 28]) {
      const pylon = this.assets.clone('electricity-pole-wide', { targetHeight: 15.5 })
      pylon.position.set(px, 0, yardNorthZ - 24)
      this.scene.add(pylon)
    }

    for (const sx of [-11, 11]) {
      const northSolar = this.assets.clone('solar-panel-landscape-group', { targetHeight: 3.6 })
      northSolar.position.set(sx, 0, yardNorthZ - 21)
      this.scene.add(northSolar)
    }

    for (let p = 0; p < 7; p++) {
      const px = -36 + p * 12
      const palm = this.assets.clone(palmKeys[p % palmKeys.length], { targetHeight: 9.6 + (p % 2) * 1.8 })
      palm.position.set(px, 0, yardNorthZ - 26 - (p % 2) * 3)
      palm.rotation.y = p * 1.1
      this.scene.add(palm)
    }

    // 5. Sparkling Caribbean Harbor Water + Sculpted Coastal Mountain Ridge on the distant horizon!
    const harborSea = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 180),
      new THREE.MeshStandardMaterial({
        color: '#2c5875',
        roughness: 0.25,
        metalness: 0.45,
      }),
    )
    harborSea.rotation.x = -Math.PI / 2
    harborSea.position.set(0, -0.05, yardNorthZ - 122)
    this.scene.add(harborSea)

    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#6b3e47', roughness: 0.94, flatShading: true })
    for (let r = 0; r < 9; r++) {
      const peakH = 14 + (r % 3) * 9 + (r % 2) * 5
      const peakR = 16 + (r % 3) * 6
      const peak = new THREE.Mesh(new THREE.ConeGeometry(peakR, peakH, 5), ridgeMat)
      peak.position.set(-120 + r * 30, peakH * 0.42, yardNorthZ - 140 - (r % 2) * 18)
      peak.rotation.y = r * 0.8
      this.scene.add(peak)
    }

    // 6. North quay patrolling crew member
    const northPatrol = new WorkerRig({
      role: 'walker',
      vestColor: '#f97316',
      helmetColor: '#facc15',
      waypoints: [
        [-12, yardNorthZ + 2.6],
        [12, yardNorthZ + 2.6],
      ],
      walkSpeed: 1.55,
      phaseOffset: 2.1,
    })
    this.scene.add(northPatrol.group)
    this.workers.push(northPatrol)
  }

  /**
   * Automatically lays out every project in `PROJECTS` in a clean 3-column container yard
   * (`x = -10, 0, +10`), scaling effortlessly to 6, 20, or 50+ projects!
   */
  private buildProjectContainers(): void {
    const colX = [-10.5, 0, 10.5]
    const variants: ('shipping-container-a' | 'shipping-container-b' | 'shipping-container-c')[] = [
      'shipping-container-a',
      'shipping-container-b',
      'shipping-container-c',
    ]

    PROJECTS.forEach((project, idx) => {
      const col = idx % 3
      const row = Math.floor(idx / 3)
      const x = colX[col]
      const z = -2 - row * 12
      const homePos = new THREE.Vector3(x, 0.04, z)

      // Painted bay outline on yard concrete
      const bayRingMat = new THREE.MeshBasicMaterial({
        color: project.accentHex,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      })
      const bayOutline = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.85, 4), bayRingMat)
      bayOutline.rotation.x = -Math.PI / 2
      bayOutline.rotation.z = Math.PI / 4
      bayOutline.position.set(x, 0.04, z)
      this.scene.add(bayOutline)

      // Live Telemetry Status Beacon pillar right behind each container slot
      const statusOrbMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 2.5,
      })
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.12, 2.8, 8),
        new THREE.MeshStandardMaterial({ color: '#272334', roughness: 0.6 }),
      )
      post.position.set(x + 3.4, 1.4, z)
      this.scene.add(post)

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), statusOrbMat)
      orb.position.set(x + 3.4, 2.95, z)
      this.scene.add(orb)

      // Real full-color Kenney CC0 shipping container + crisp backlit top roof nameplate!
      const mesh = this.assets.createCargoContainer(
        variants[idx % variants.length],
        `PRJ-${project.index}`,
        project.shortName,
        project.accentHex,
      )
      // Rotate horizontally (long side along X) so all 3 columns read cleanly from operator view!
      mesh.rotation.y = Math.PI / 2

      const roofTex = createRoofLabelTexture(project)
      const roofLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 2.3),
        new THREE.MeshStandardMaterial({
          map: roofTex,
          emissive: '#ffffff',
          emissiveMap: roofTex,
          emissiveIntensity: 0.62,
          roughness: 0.3,
        }),
      )
      roofLabel.rotation.x = -Math.PI / 2
      roofLabel.rotation.z = -Math.PI / 2
      roofLabel.position.set(0, 2.52, 0)
      mesh.add(roofLabel)

      mesh.position.copy(homePos)
      this.scene.add(mesh)

      this.slots.push({
        project,
        homePos,
        mesh,
        bayRingMat,
        statusOrbMat,
        inspected: false,
      })
    })
  }

  private buildGiantGantryCrane(): void {
    const steelOrange = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.38, metalness: 0.38 })
    const steelGold = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    })
    const steelDark = new THREE.MeshStandardMaterial({ color: '#1f1b2b', roughness: 0.5, metalness: 0.5 })

    // 1. Massive Rail-Mounted Double A-Frame Gantry Bridge spanning [-19.5 .. +19.5]
    for (const side of [-1, 1]) {
      const rx = side * RAIL_X
      // Wheeled rail bogie base
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 9.6), steelDark)
      bogie.position.set(rx, 0.7, 0)
      bogie.castShadow = true
      this.gantryBridge.add(bogie)

      // Twin angled A-frame tower legs
      for (const lz of [-3.4, 3.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.85, CRANE_TOP_Y, 0.85), steelOrange)
        leg.position.set(rx, CRANE_TOP_Y / 2 + 0.5, lz)
        leg.rotation.x = lz > 0 ? 0.12 : -0.12
        leg.castShadow = true
        this.gantryBridge.add(leg)
      }

      // Top tie beam
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 6.4), steelDark)
      cap.position.set(rx, CRANE_TOP_Y, 0)
      this.gantryBridge.add(cap)
    }

    // Twin overhead steel bridge girders spanning 42m across the entire yard!
    for (const gz of [-2.1, 2.1]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(42.0, 1.15, 0.68), steelOrange)
      girder.position.set(0, CRANE_TOP_Y + 0.4, gz)
      girder.castShadow = true
      this.gantryBridge.add(girder)

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(42.2, 0.22, 0.74), steelGold)
      stripe.position.set(0, CRANE_TOP_Y + 0.9, gz)
      this.gantryBridge.add(stripe)
    }

    // 2. Sliding Overhead Trolley + Illuminated Operator Glass Cab!
    this.trolleyGroup.position.set(this.trolleyX, CRANE_TOP_Y, 0)
    const trolleyBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 4.8), steelDark)
    trolleyBody.castShadow = true
    this.trolleyGroup.add(trolleyBody)

    // Operator control cab hanging slightly forward of trolley
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.8, 2.1),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.35 }),
    )
    cab.position.set(0, -1.2, 2.6)
    this.trolleyGroup.add(cab)

    const cabWindow = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.95, 1.4),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.85,
        roughness: 0.15,
      }),
    )
    cabWindow.position.set(0, -1.15, 2.8)
    this.trolleyGroup.add(cabWindow)

    // Overhead crane worklight illuminating containers below
    const workLight = new THREE.PointLight('#ffe2a8', 24, 32, 1.4)
    workLight.position.set(0, -1.4, 0)
    this.trolleyGroup.add(workLight)

    // 4 Telescoping steel hoist cables
    const cableMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 })
    const cableGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 8)
    for (const cx of [-2.4, 2.4]) {
      for (const cz of [-1.0, 1.0]) {
        const c = new THREE.Mesh(cableGeo, cableMat)
        c.position.set(cx, -1, cz)
        this.trolleyGroup.add(c)
        this.cables.push(c)
      }
    }

    // Magnetic Container Spreader Frame (rotated horizontally to match our 3-column containers!)
    const spreaderBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.42, 2.65), steelDark)
    spreaderBody.castShadow = true
    this.spreaderGroup.add(spreaderBody)

    const spreaderTrim = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.16, 2.75), steelGold)
    spreaderTrim.position.y = 0.22
    this.spreaderGroup.add(spreaderTrim)
    this.trolleyGroup.add(this.spreaderGroup)

    this.gantryBridge.add(this.trolleyGroup)
    this.gantryBridge.position.set(0, 0, this.bridgeZ)
    this.scene.add(this.gantryBridge)
    this.applySpreaderDrop(this.spreaderDrop)

    // 3. Laser Target Reticle projected onto ground directly beneath the spreader!
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
    const reticleRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.05, 32), this.reticleMat)
    reticleRing.rotation.x = -Math.PI / 2
    reticleRing.position.y = 0.1
    this.targetReticle.add(reticleRing)

    this.laserBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.35, 11, 10, 1, true), this.laserBeamMat)
    laserBeam.position.y = 5.5
    this.targetReticle.add(laserBeam)
    this.scene.add(this.targetReticle)
  }

  private applySpreaderDrop(drop: number): void {
    this.spreaderDrop = Math.max(1.2, drop)
    this.spreaderGroup.position.y = -this.spreaderDrop
    for (const c of this.cables) {
      c.scale.set(1, this.spreaderDrop, 1)
      c.position.y = -this.spreaderDrop / 2
    }
  }

  private buildSparkPool(): void {
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24)
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047' })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 })
    }
  }

  private spawnSparks(x: number, y: number, z: number, hex = '#fde047'): void {
    let n = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
      ;(s.mesh.material as THREE.MeshBasicMaterial).color.set(hex)
      s.mesh.position.set(x, y, z)
      s.mesh.visible = true
      s.vx = (Math.random() - 0.5) * 14
      s.vy = 4 + Math.random() * 8
      s.vz = (Math.random() - 0.5) * 14
      s.life = 0.5 + Math.random() * 0.25
      n++
      if (n >= 18) break
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    if (paused) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId)
        this.rafId = 0
      }
    } else {
      this.lastTime = performance.now()
      this.onResize()
      if (!this.rafId && !this.disposed) {
        this.rafId = requestAnimationFrame(this.tick)
      }
    }
  }

  dispensePackage(accentHex: string): void {
    this.scannerDoorRig.setAccent(accentHex)
    this.scannerDoorRig.setMounted(true, true)
    if (this.activeScannerParcel) {
      this.scannerConveyor.remove(this.activeScannerParcel.mesh)
    }
    const crate = this.assets.clone('box', { targetHeight: 1.02, tintHex: accentHex, tintStrength: 0.5 })
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.15, 1.08),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.9 }),
    )
    stripe.position.y = 0.54
    crate.add(stripe)
    // Emerges straight from inside the open container doors (x = -0.8) onto the belt!
    crate.position.set(-0.8, 0.58, 0)
    this.scannerConveyor.add(crate)
    this.activeScannerParcel = { mesh: crate, progress: 0, deliveredFlash: false }
    this.audio.playPackageScan()
  }

  /**
   * Closing / deselecting a scanned container triggers the REAL reverse crane animation:
   * closes container doors -> lowers spreader -> clamps container on Scanner Pad -> lifts -> carries back to its home bay -> lowers!
   */
  setDrawerOpen(open: boolean): void {
    this.drawerOpen = open
    if (!open && this.carriedSlot && this.craneState === 'manual') {
      this.scannerDoorRig.setOpen(false)
      if (this.activeScannerParcel) {
        this.scannerConveyor.remove(this.activeScannerParcel.mesh)
        this.activeScannerParcel = null
      }
      this.trolleyX = SCANNER_X
      this.bridgeZ = SCANNER_Z
      this.craneState = 'auto-return-grab'
      this.callbacks.onEventToast(`🏗️ RETURNING ${this.carriedSlot.project.shortName.toUpperCase()} TO BAY…`, 'gold')
    }
  }

  setTouchMove(x: number, z: number): void {
    this.touchX = x
    this.touchZ = z
  }

  applyTelemetry(telemetry: EcosystemTelemetry | null): void {
    if (!telemetry) return
    for (const slot of this.slots) {
      const svc = telemetry.services[slot.project.statusId]
      if (svc) {
        const col = statusColorHex(svc.status)
        slot.statusOrbMat.color.set(col)
        slot.statusOrbMat.emissive.set(col)
      }
    }
  }

  /**
   * 1-Click Automated Port Crane (Zero Friction for Recruiters!):
   * Automatically rolls the giant crane over the selected project container, grabs it,
   * glides it to the Holographic Scanner Pad, scans it, and opens its editorial drawer!
   */
  autoGrabAndScan(slug: string): void {
    const slot = this.slots.find((s) => s.project.slug === slug)
    if (!slot) return
    this.drawerOpen = false

    // If that exact container is already on the Scanner Pad, simply re-open & dispense!
    if (this.carriedSlot && this.carriedSlot === slot) {
      this.drawerOpen = true
      this.dispensePackage(slot.project.accentHex)
      this.callbacks.onProjectScanned(slot.project)
      return
    }

    // If a different container is currently sitting on the Scanner Pad, gracefully return it first, then auto-fetch the next one!
    if (this.carriedSlot && this.carriedSlot !== slot) {
      this.scannerDoorRig.setOpen(false)
      if (this.activeScannerParcel) {
        this.scannerConveyor.remove(this.activeScannerParcel.mesh)
        this.activeScannerParcel = null
      }
      this.queuedNextSlug = slug
      this.trolleyX = SCANNER_X
      this.bridgeZ = SCANNER_Z
      this.craneState = 'auto-return-grab'
      return
    }

    this.queuedNextSlug = null
    this.pendingTargetSlot = slot
    this.isAutoSequence = true
    this.applySpreaderDrop(3.2)
    this.craneState = 'auto-move-pickup'
    this.callbacks.onEventToast(`🏗️ AUTO-CRANE FETCHING BAY ${slot.project.index} · ${slot.project.shortName.toUpperCase()}`, 'gold')
  }

  /**
   * Primary Player Action (`Space` / `E` / HUD Button): Grab container underneath OR drop onto Scanner Pad / Home Bay!
   */
  triggerGrabOrDrop(): void {
    if (this.drawerOpen || this.craneState !== 'manual') return

    if (!this.carriedSlot) {
      const hovered = this.findHoveredSlot()
      if (!hovered) {
        this.callbacks.onEventToast('ALIGN LASER RETICLE OVER ANY PROJECT CONTAINER TO GRAB', 'coral')
        return
      }
      this.pendingTargetSlot = hovered
      this.isAutoSequence = false
      // Snap trolley cleanly onto container center for crisp magnet alignment!
      this.trolleyX = hovered.homePos.x
      this.bridgeZ = hovered.homePos.z
      this.craneState = 'lowering-grab'
      this.audio.playToken()
    } else {
      const overScanner = Math.hypot(this.trolleyX - SCANNER_X, this.bridgeZ - SCANNER_Z) < 5.6
      if (overScanner) {
        this.trolleyX = SCANNER_X
        this.bridgeZ = SCANNER_Z
        this.dropDestination = 'scanner'
        this.craneState = 'lowering-drop'
      } else {
        // Release container cleanly back onto its home bay!
        this.dropDestination = 'home'
        this.craneState = 'lowering-drop'
      }
    }
  }

  private findHoveredSlot(): ContainerSlot | null {
    if (this.carriedSlot) return null
    let best: ContainerSlot | null = null
    let bestDist = Infinity
    for (const s of this.slots) {
      const d = Math.hypot(this.trolleyX - s.homePos.x, this.bridgeZ - s.homePos.z)
      if (d < 4.4 && d < bestDist) {
        bestDist = d
        best = s
      }
    }
    return best
  }

  private tick = (now: number): void => {
    if (this.disposed || this.paused) {
      this.rafId = 0
      return
    }
    this.rafId = requestAnimationFrame(this.tick)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    this.updateCraneStateMachine(dt)
    this.updateVisualEffects(dt)
    this.skyLife.update(dt, this.elapsed, this.bridgeZ)

    if (this.currentTime !== 'night') {
      this.birdTimer -= dt
      if (this.birdTimer <= 0) {
        this.birdTimer = 8.0 + Math.random() * 6.5
        this.audio.playBirdCall()
      }
    }

    this.updateCamera(dt)
    this.skyRig.mesh.position.set(0, 0, this.bridgeZ)
    this.renderer.render(this.scene, this.camera)

    this.hudEmitTimer += dt
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0
      this.emitHud()
    }
  }

  private updateCraneStateMachine(dt: number): void {
    const grabDropTarget = CRANE_TOP_Y - 2.65 // spreader sits flush on top of container roof (y=2.45)
    const carryDropTarget = 3.2

    if (this.craneState === 'manual' && !this.drawerOpen) {
      let mx = this.touchX
      let mz = this.touchZ
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1

      const spd = 16.5
      this.trolleyX = THREE.MathUtils.clamp(this.trolleyX + mx * spd * dt, -14.5, 14.5)
      this.bridgeZ = THREE.MathUtils.clamp(this.bridgeZ + mz * spd * dt, this.minRailZ, this.maxRailZ)
    } else if (this.craneState === 'auto-move-pickup' && this.pendingTargetSlot) {
      const tx = this.pendingTargetSlot.homePos.x
      const tz = this.pendingTargetSlot.homePos.z
      this.trolleyX = THREE.MathUtils.lerp(this.trolleyX, tx, Math.min(1, dt * 5.2))
      this.bridgeZ = THREE.MathUtils.lerp(this.bridgeZ, tz, Math.min(1, dt * 5.2))
      if (Math.hypot(this.trolleyX - tx, this.bridgeZ - tz) < 0.25) {
        this.trolleyX = tx
        this.bridgeZ = tz
        this.craneState = 'lowering-grab'
      }
    } else if (this.craneState === 'lowering-grab' && this.pendingTargetSlot) {
      this.applySpreaderDrop(this.spreaderDrop + 17 * dt)
      if (this.spreaderDrop >= grabDropTarget) {
        this.applySpreaderDrop(grabDropTarget)
        this.carriedSlot = this.pendingTargetSlot
        this.audio.playCraneUnload()
        this.spawnSparks(this.trolleyX, 2.6, this.bridgeZ, '#fde047')
        this.craneState = 'lifting'
      }
    } else if (this.craneState === 'lifting') {
      this.applySpreaderDrop(this.spreaderDrop - 16 * dt)
      if (this.spreaderDrop <= carryDropTarget) {
        this.applySpreaderDrop(carryDropTarget)
        if (this.isAutoSequence && this.carriedSlot) {
          this.isAutoSequence = false
          this.craneState = 'auto-move-scanner'
        } else {
          this.pendingTargetSlot = null
          this.craneState = 'manual'
          this.callbacks.onEventToast('CONTAINER LOCKED · CARRY TO SCANNER PAD (SOUTH) & PRESS [SPACE]', 'emerald')
        }
      }
    } else if (this.craneState === 'auto-move-scanner') {
      this.trolleyX = THREE.MathUtils.lerp(this.trolleyX, SCANNER_X, Math.min(1, dt * 4.8))
      this.bridgeZ = THREE.MathUtils.lerp(this.bridgeZ, SCANNER_Z, Math.min(1, dt * 4.8))
      if (Math.hypot(this.trolleyX - SCANNER_X, this.bridgeZ - SCANNER_Z) < 0.25) {
        this.trolleyX = SCANNER_X
        this.bridgeZ = SCANNER_Z
        this.dropDestination = 'scanner'
        this.pendingTargetSlot = null
        this.craneState = 'lowering-drop'
      }
    } else if (this.craneState === 'lowering-drop' && this.carriedSlot) {
      this.applySpreaderDrop(this.spreaderDrop + 18 * dt)
      if (this.spreaderDrop >= grabDropTarget) {
        this.applySpreaderDrop(grabDropTarget)
        this.audio.playCraneUnload()
        if (this.dropDestination === 'scanner') {
          this.carriedSlot.mesh.position.set(SCANNER_X, 0.08, SCANNER_Z)
          this.spawnSparks(SCANNER_X, 1.5, SCANNER_Z, '#38bdf8')
          this.scanTimer = 0.85
          this.scannerSweepPlane.visible = true
          this.craneState = 'scanning'
          this.callbacks.onEventToast(`⚡ SCANNING ${this.carriedSlot.project.name.toUpperCase()}…`, 'emerald')
        } else {
          this.carriedSlot.mesh.position.copy(this.carriedSlot.homePos)
          this.carriedSlot = null
          this.applySpreaderDrop(carryDropTarget)
          this.craneState = 'manual'
          this.callbacks.onEventToast('CONTAINER RETURNED TO BAY', 'gold')
        }
      }
    } else if (this.craneState === 'scanning' && this.carriedSlot) {
      // Lift spreader cleanly out of the way while holographic scan plane sweeps vertically across the container!
      this.applySpreaderDrop(Math.max(carryDropTarget, this.spreaderDrop - 12 * dt))
      this.scanTimer -= dt
      const p = 1 - Math.max(0, this.scanTimer / 0.85)
      this.scannerSweepPlane.position.y = 0.3 + Math.sin(p * Math.PI) * 3.2
      this.scannerSweepMat.opacity = Math.sin(p * Math.PI) * 0.65

      if (this.scanTimer <= 0) {
        this.scannerSweepPlane.visible = false
        this.carriedSlot.inspected = true
        const proj = this.carriedSlot.project
        this.craneState = 'manual'
        this.drawerOpen = true
        this.dispensePackage(proj.accentHex)
        this.callbacks.onProjectScanned(proj)
      }
    } else if (this.craneState === 'auto-return-grab' && this.carriedSlot) {
      // Phase 1 of deselection unload: lower magnetic spreader onto container on Scanner Pad
      this.applySpreaderDrop(this.spreaderDrop + 18 * dt)
      if (this.spreaderDrop >= grabDropTarget) {
        this.applySpreaderDrop(grabDropTarget)
        this.scannerDoorRig.setMounted(false)
        this.audio.playCraneUnload()
        this.spawnSparks(SCANNER_X, 2.5, SCANNER_Z, '#fde047')
        this.craneState = 'auto-return-lift'
      }
    } else if (this.craneState === 'auto-return-lift' && this.carriedSlot) {
      // Phase 2: Hoist container clear of Scanner Pad
      this.applySpreaderDrop(this.spreaderDrop - 17 * dt)
      if (this.spreaderDrop <= carryDropTarget) {
        this.applySpreaderDrop(carryDropTarget)
        this.craneState = 'auto-return-move'
      }
    } else if (this.craneState === 'auto-return-move' && this.carriedSlot) {
      // Phase 3: Roll giant bridge & trolley smoothly back to container's home bay!
      const hx = this.carriedSlot.homePos.x
      const hz = this.carriedSlot.homePos.z
      this.trolleyX = THREE.MathUtils.lerp(this.trolleyX, hx, Math.min(1, dt * 5.4))
      this.bridgeZ = THREE.MathUtils.lerp(this.bridgeZ, hz, Math.min(1, dt * 5.4))
      if (Math.hypot(this.trolleyX - hx, this.bridgeZ - hz) < 0.25) {
        this.trolleyX = hx
        this.bridgeZ = hz
        this.craneState = 'auto-return-drop'
      }
    } else if (this.craneState === 'auto-return-drop' && this.carriedSlot) {
      // Phase 4: Lower container cleanly onto its home bay pad and release!
      this.applySpreaderDrop(this.spreaderDrop + 18 * dt)
      if (this.spreaderDrop >= grabDropTarget) {
        this.carriedSlot.mesh.position.copy(this.carriedSlot.homePos)
        this.spawnSparks(this.carriedSlot.homePos.x, 0.8, this.carriedSlot.homePos.z, '#fde047')
        this.audio.playToken()
        this.carriedSlot = null
        this.applySpreaderDrop(carryDropTarget)
        this.craneState = 'manual'
        if (this.queuedNextSlug) {
          const next = this.queuedNextSlug
          this.queuedNextSlug = null
          this.autoGrabAndScan(next)
        }
      }
    }

    // Apply physical transforms to giant bridge, trolley & carried container!
    this.gantryBridge.position.z = this.bridgeZ
    this.trolleyGroup.position.x = this.trolleyX
    const containerLockedToSpreader =
      this.carriedSlot &&
      this.craneState !== 'scanning' &&
      this.craneState !== 'auto-return-grab' &&
      !(this.craneState === 'manual' && this.drawerOpen)
    if (containerLockedToSpreader && this.carriedSlot) {
      const containerBottomY = Math.max(0.08, CRANE_TOP_Y - this.spreaderDrop - 2.65)
      this.carriedSlot.mesh.position.set(this.trolleyX, containerBottomY, this.bridgeZ)
    }
  }

  private updateVisualEffects(dt: number): void {
    // Update ground laser target reticle right beneath the spreader
    this.targetReticle.position.set(this.trolleyX, 0, this.bridgeZ)
    const hovered = this.findHoveredSlot()
    const overScanner = Math.hypot(this.trolleyX - SCANNER_X, this.bridgeZ - SCANNER_Z) < 5.6

    const reticleColor = this.carriedSlot
      ? overScanner
        ? '#22c55e'
        : '#fbbf24'
      : hovered
        ? '#22c55e'
        : '#38bdf8'

    this.reticleMat.color.set(reticleColor)
    this.laserBeamMat.color.set(reticleColor)
    this.targetReticle.visible = this.craneState === 'manual'

    this.scannerDoorRig.update(dt)
    for (const w of this.workers) {
      w.update(dt, this.elapsed)
    }

    if (this.scannerIntakeFlash > 0) {
      this.scannerIntakeFlash = Math.max(0, this.scannerIntakeFlash - dt * 2.4)
      this.scannerIntakeLedMat.emissiveIntensity = 1.2 + this.scannerIntakeFlash * 4.5
    }

    // Animate 3D package emerging from the open container, passing under the cyan laser scanner,
    // and feeding straight into the Cargo Processing Terminal intake chute!
    if (this.activeScannerParcel) {
      this.activeScannerParcel.progress = Math.min(1, this.activeScannerParcel.progress + dt * 0.62)
      const p = this.activeScannerParcel.progress
      const ease = p < 0.85 ? p / 0.85 : 1
      this.activeScannerParcel.mesh.position.x = THREE.MathUtils.lerp(-0.8, 7.25, ease)

      if (p < 0.9) {
        this.scannerBeltTex.offset.y = (this.scannerBeltTex.offset.y + dt * 2.2) % 1
      }

      if (p > 0.82) {
        const intakeT = Math.min(1, (p - 0.82) / 0.18)
        const s = Math.max(0.01, 1 - intakeT * 0.96)
        this.activeScannerParcel.mesh.scale.setScalar(s)
        if (!this.activeScannerParcel.deliveredFlash) {
          this.activeScannerParcel.deliveredFlash = true
          this.scannerIntakeFlash = 1.0
          this.spawnSparks(SCANNER_X + 10.1, 1.4, SCANNER_Z, '#22c55e')
        }
      }
    }

    // Pulse scanner ring & container bays
    ;(this.scannerBeamRing.material as THREE.MeshBasicMaterial).opacity =
      0.38 + Math.sin(this.elapsed * 4.2) * 0.24
    for (const s of this.slots) {
      const isHov = hovered === s
      s.bayRingMat.opacity = isHov ? 0.95 : s.inspected ? 0.22 : 0.42
    }

    for (const s of this.sparks) {
      if (s.life <= 0) continue
      s.life -= dt
      if (s.life <= 0) {
        s.mesh.visible = false
        continue
      }
      s.vy -= 18 * dt
      s.mesh.position.x += s.vx * dt
      s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt)
      s.mesh.position.z += s.vz * dt
      s.mesh.scale.setScalar(Math.max(0.1, s.life * 2))
    }
  }

  private updateCamera(dt: number): void {
    const isMobile = (this.container.clientWidth || window.innerWidth) <= 768
    let desiredPos: THREE.Vector3
    let desiredLook: THREE.Vector3

    if (this.drawerOpen && this.carriedSlot) {
      if (isMobile) {
        // Mobile: frame open container + conveyor + Cargo Processing building in TOP 50% above bottom sheet!
        desiredPos = new THREE.Vector3(5.6, 13.6, 31.8)
        desiredLook = new THREE.Vector3(5.6, -1.6, 14.8)
      } else {
        // Desktop: shift lookAt +X so open container + conveyor + building sit squarely in LEFT 58% open canvas!
        desiredPos = new THREE.Vector3(3.2, 10.6, 29.8)
        desiredLook = new THREE.Vector3(10.6, 1.8, 14.8)
      }
    } else {
      desiredPos = new THREE.Vector3(this.trolleyX * 0.55, isMobile ? 25.5 : 22.5, this.bridgeZ + (isMobile ? 29 : 26))
      desiredLook = new THREE.Vector3(this.trolleyX * 0.45, 2.6, this.bridgeZ - 3.5)
    }

    const smooth = Math.min(1, dt * 4.5)
    this.camPos.lerp(desiredPos, smooth)
    this.camLook.lerp(desiredLook, smooth)
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
  }

  private emitHud(): void {
    const inspectedSlugs = this.slots.filter((s) => s.inspected).map((s) => s.project.slug)
    const hovered = this.findHoveredSlot()
    const overScanner = Math.hypot(this.trolleyX - SCANNER_X, this.bridgeZ - SCANNER_Z) < 5.6

    this.callbacks.onHudUpdate({
      inspectedCount: inspectedSlugs.length,
      inspectedSlugs,
      totalProjects: this.slots.length,
      carryingProject: this.carriedSlot?.project ?? null,
      hoveredProject: hovered?.project ?? null,
      overScanner,
      busy: this.craneState !== 'manual',
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && !this.drawerOpen) {
      e.preventDefault()
    }
    this.keys.add(e.code)
    if ((e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') && !this.drawerOpen) {
      this.triggerGrabOrDrop()
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space' && !this.paused) e.preventDefault()
    this.keys.delete(e.code)
  }

  private readonly onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth
    const h = Math.max(1, this.container.clientHeight || window.innerHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.paused || this.drawerOpen || this.craneState !== 'manual') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    this.audio.unlock()
    this.pointerActive = true
    this.pointerId = e.pointerId
    this.pointerLastX = e.clientX
    this.pointerLastY = e.clientY
    this.pointerDownTime = performance.now()
    this.pointerMovedDist = 0
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      // ignore if capture is unavailable
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive || e.pointerId !== this.pointerId) return
    if (this.paused || this.drawerOpen || this.craneState !== 'manual') {
      this.pointerActive = false
      this.pointerId = -1
      return
    }
    const dx = e.clientX - this.pointerLastX
    const dy = e.clientY - this.pointerLastY
    this.pointerLastX = e.clientX
    this.pointerLastY = e.clientY
    this.pointerMovedDist += Math.hypot(dx, dy)

    const spanPx = Math.max(320, Math.min(window.innerWidth, 980))
    const scale = 34 / spanPx
    this.trolleyX = THREE.MathUtils.clamp(this.trolleyX + dx * scale, -14.5, 14.5)
    this.bridgeZ = THREE.MathUtils.clamp(this.bridgeZ + dy * scale, this.minRailZ, this.maxRailZ)
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive || e.pointerId !== this.pointerId) return
    const wasTap = this.pointerMovedDist < 10 && performance.now() - this.pointerDownTime < 300
    this.pointerActive = false
    this.pointerId = -1
    if (wasTap && !this.drawerOpen && this.craneState === 'manual') {
      this.triggerGrabOrDrop()
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.onResize)
    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.onPointerDown)
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerup', this.onPointerUp)
    dom.addEventListener('pointercancel', this.onPointerUp)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.onResize)
    const dom = this.renderer.domElement
    dom.removeEventListener('pointerdown', this.onPointerDown)
    dom.removeEventListener('pointermove', this.onPointerMove)
    dom.removeEventListener('pointerup', this.onPointerUp)
    dom.removeEventListener('pointercancel', this.onPointerUp)
    this.renderer.dispose()
    dom.remove()
  }
}
