import * as THREE from 'three'
import type { EcosystemTelemetry } from '../services/status'
import { AssetLibrary, TRAFFIC_CAR_KEYS, type ModelKey } from './AssetLibrary'
import type { AudioFX } from './AudioFX'
import { DEPOT_BAY_X, DepotBay } from './DepotBay'
import {
  createDynamicSkyDome,
  TIME_PRESETS,
  type DynamicSkyRig,
  type TimeOfDay,
} from './environment'
import { SkyLife } from './skyLife'
import { HIGHWAY_STOPS, ROUTE_LOOP_LENGTH, type HighwayStop } from './stops'
import { createHighwayAsphaltTexture } from './textures'
import { TruckRig } from './TruckRig'
import { WorkerRig } from './WorkerRig'

const LANE_X = [-4.2, 0, 4.2] as const

export type GameMode =
  | 'driving'
  | 'docking-curve'
  | 'unloading'
  | 'drawer'
  | 'reloading'
  | 'exiting-curve'
  | 'crashed'

interface TrafficCar {
  group: THREE.Group
  wheels: THREE.Object3D[]
  blinkerMat: THREE.MeshStandardMaterial
  lane: number
  targetX: number
  baseSpeed: number
  speed: number
  halfW: number
  halfL: number
  passedByPlayer: boolean
  yieldingTimer: number
}

interface HighwayToken {
  kind: 'score' | 'turbo'
  mesh: THREE.Group
  collected: boolean
  lane: number
}

interface SceneryChunkEntry {
  group: THREE.Group
  rightRoadside: THREE.Group
}

interface SparkParticle {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  life: number
}

interface SplineTravel {
  curve: THREE.CatmullRomCurve3
  progress: number
  duration: number
  prevYaw: number
}

export interface CrashSummary {
  score: number
  bestCombo: number
  deliveredCount: number
}

export interface HighwayHudSnapshot {
  speedKmh: number
  score: number
  combo: number
  turboFuel: number
  turboCooling: boolean
  headlightsOn: boolean
  deliveredCount: number
  deliveredIds: string[]
  nearestStop: HighwayStop | null
  nearestDistance: number
  nextStop: HighwayStop
  nextStopDistance: number
  mode: GameMode
  autopilot: boolean
  boosting: boolean
  sfxMuted: boolean
  musicEnabled: boolean
  trackName: string
  timeOfDay: TimeOfDay
}

export interface HighwayCallbacks {
  onHudUpdate: (hud: HighwayHudSnapshot) => void
  onEventToast: (text: string, tone: 'gold' | 'emerald' | 'coral') => void
  onStopUnloaded: (stop: HighwayStop) => void
  onGameOver: (summary: CrashSummary) => void
}

function boxesOverlap(
  ax: number,
  az: number,
  aHalfW: number,
  aHalfL: number,
  bx: number,
  bz: number,
  bHalfW: number,
  bHalfL: number,
): boolean {
  return Math.abs(ax - bx) < aHalfW + bHalfW && Math.abs(az - bz) < aHalfL + bHalfL
}

function createCoastalRidgeChunk(side: -1 | 1, seed: number): THREE.Group {
  const g = new THREE.Group()
  const palette =
    side === 1
      ? ['#9d584b', '#7b414c', '#5b304b']
      : ['#c98a5b', '#a8674e']

  for (let i = 0; i < 3; i++) {
    const rad = side === 1 ? 15 + ((seed * 5 + i * 7) % 8) : 11 + ((seed * 3 + i * 5) % 6)
    const height = (side === 1 ? 16 : 5.5) + ((seed * 5 + i * 9) % (side === 1 ? 16 : 4.5))
    const geo = new THREE.ConeGeometry(rad, height, 7)
    const mat = new THREE.MeshStandardMaterial({
      color: palette[i % palette.length],
      roughness: 0.94,
      flatShading: true,
    })
    const hill = new THREE.Mesh(geo, mat)
    const xBase = side === 1 ? 88 + i * 24 : -58 - i * 14
    hill.position.set(xBase + ((seed + i) % 3) * 4 * side, height * 0.4 - 1.0, -16 + i * 16)
    hill.rotation.y = (seed + i) * 0.8
    hill.scale.set(1.0, 1, 1.45)
    hill.receiveShadow = true
    g.add(hill)
  }
  return g
}

export class HighwayGame {
  private readonly container: HTMLElement
  private readonly assets: AssetLibrary
  private readonly audio: AudioFX
  private readonly callbacks: HighwayCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera

  private skyRig!: DynamicSkyRig
  private skyLife!: SkyLife
  private hemiLight!: THREE.HemisphereLight
  private sunLight!: THREE.DirectionalLight
  private rimLight!: THREE.DirectionalLight
  private oceanMat!: THREE.MeshStandardMaterial
  private sunReflectionMat!: THREE.MeshBasicMaterial
  private sunReflectionStrip!: THREE.Mesh
  private lampBulbMat!: THREE.MeshStandardMaterial
  private currentTime: TimeOfDay = 'sunset'
  private dirOffset = new THREE.Vector3(-24, 24, -75)

  private truck!: TruckRig
  private readonly depots: DepotBay[] = []

  // Pooled highway & scenery
  private readonly roadChunks: THREE.Mesh[] = []
  private readonly sceneryChunks: SceneryChunkEntry[] = []
  private readonly windmillBlades: THREE.Object3D[] = []
  private readonly roadsidePeople: WorkerRig[] = []
  private readonly traffic: TrafficCar[] = []
  private readonly tokens: HighwayToken[] = []
  private readonly sparks: SparkParticle[] = []

  // Gameplay & physics state
  private mode: GameMode = 'driving'
  private truckX = 0
  private truckZ = -20
  private lateralVel = 0
  private speed = 25
  private score = 0
  private combo = 1
  private bestCombo = 1
  private comboTimer = 0
  private turboFuel = 100
  private turboCooldown = 0
  private shakeTime = 0
  private hornCooldown = 0
  private birdSoundTimer = 6.5
  private autopilot = false
  private activeDepot: DepotBay | null = null
  private lastDockedStopId: string | null = null
  private dockCooldown = 0
  private dockFast = false
  private activeSpline: SplineTravel | null = null
  private paused = false
  private userPaused = false

  // Camera state
  private readonly camPos = new THREE.Vector3(0, 8.2, 2)
  private readonly camLook = new THREE.Vector3(0, 2.2, -32)

  // Input state (keyboard, touch buttons & unified mouse/touch canvas drag/hold)
  private readonly keys = new Set<string>()
  private touchSteer = 0
  private touchBoost = false
  private touchBrake = false
  private pointerActive = false
  private pointerId = -1
  private pointerStartX = 0
  private pointerStartY = 0
  private pointerLastX = 0
  private pointerTargetX = 0
  private pointerDownTime = 0
  private lastPointerTapTime = 0
  private pointerDragged = false
  private pointerDoubleBoost = false
  private pointerBraking = false

  // Loop & housekeeping
  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudEmitTimer = 0
  private disposed = false

  constructor(container: HTMLElement, assets: AssetLibrary, audio: AudioFX, callbacks: HighwayCallbacks) {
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
    this.renderer.toneMappingExposure = 1.1
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.5,
      560,
    )

    this.setupAtmosphere()
    this.buildHighwayWorld()
    this.buildDepots()
    this.buildTruck()
    this.buildTrafficPool()
    this.buildTokenPool()
    this.buildSparkPool()
    this.setTimeOfDay('sunset')
    this.syncRightRoadsideVisibility()
    this.bindEvents()

    this.lastTime = performance.now()
    this.tick(this.lastTime)
  }

  private setupAtmosphere(): void {
    const init = TIME_PRESETS.sunset
    this.scene.fog = new THREE.FogExp2(init.fogColor, init.fogDensity)
    this.scene.background = new THREE.Color(init.fogColor)

    this.skyRig = createDynamicSkyDome(init)
    this.scene.add(this.skyRig.mesh)

    this.skyLife = new SkyLife(360, 18, 14)
    this.scene.add(this.skyLife.group)

    this.hemiLight = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity)
    this.scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight(init.dirColor, init.dirIntensity)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.camera.near = 5
    this.sunLight.shadow.camera.far = 200
    const d = 52
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    this.rimLight = new THREE.DirectionalLight(init.rimColor, init.rimIntensity)
    this.rimLight.position.set(25, 18, 35)
    this.scene.add(this.rimLight)
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTime = tod
    const p = TIME_PRESETS[tod]
    this.skyRig.applyPreset(p)
    this.skyLife.setTimeOfDay(tod)

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(p.fogColor)
      this.scene.fog.density = p.fogDensity
    }
    this.scene.background = new THREE.Color(p.fogColor)
    this.hemiLight.color.set(p.hemiSky)
    this.hemiLight.groundColor.set(p.hemiGround)
    this.hemiLight.intensity = p.hemiIntensity

    this.sunLight.color.set(p.dirColor)
    this.sunLight.intensity = p.dirIntensity
    this.dirOffset.set(...p.dirOffset)

    this.rimLight.color.set(p.rimColor)
    this.rimLight.intensity = p.rimIntensity

    if (this.oceanMat) {
      this.oceanMat.color.set(p.oceanColor)
      this.oceanMat.emissive.set(p.oceanEmissive)
    }
    if (this.sunReflectionMat) this.sunReflectionMat.opacity = p.reflectionOpacity
    if (this.lampBulbMat) this.lampBulbMat.emissiveIntensity = p.lampBulbIntensity
    if (this.truck) {
      this.truck.setHeadlightStrength(p.headlightIntensity, p.headlightBeamOpacity)
      this.truck.setHeadlightsEnabled(tod !== 'day')
    }
    this.renderer.toneMappingExposure = p.exposure
  }

  toggleHeadlights(): boolean {
    const next = !this.truck.headlightsOn
    this.truck.setHeadlightsEnabled(next)
    this.callbacks.onEventToast(next ? '💡 TRUCK HEADLIGHTS ON' : '💡 TRUCK HEADLIGHTS OFF', 'gold')
    return next
  }

  dispenseActiveDepotPackage(accentHex: string): void {
    if (this.activeDepot) {
      this.activeDepot.dispensePackage(accentHex)
      this.audio.playPackageScan()
    }
  }

  private buildHighwayWorld(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(560, ROUTE_LOOP_LENGTH + 1100),
      new THREE.MeshStandardMaterial({ color: '#9c644d', roughness: 0.96 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(90, -0.22, -ROUTE_LOOP_LENGTH / 2)
    ground.receiveShadow = true
    this.scene.add(ground)

    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(42, ROUTE_LOOP_LENGTH + 1100),
      new THREE.MeshStandardMaterial({ color: '#d49d6a', roughness: 0.92 }),
    )
    beach.rotation.x = -Math.PI / 2
    beach.position.set(-31, -0.17, -ROUTE_LOOP_LENGTH / 2)
    beach.receiveShadow = true
    this.scene.add(beach)

    this.oceanMat = new THREE.MeshStandardMaterial({
      color: '#6b3e5a',
      emissive: '#4d2336',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.72,
    })
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(290, ROUTE_LOOP_LENGTH + 1100), this.oceanMat)
    ocean.rotation.x = -Math.PI / 2
    ocean.position.set(-196, -0.14, -ROUTE_LOOP_LENGTH / 2)
    this.scene.add(ocean)

    this.sunReflectionMat = new THREE.MeshBasicMaterial({
      color: '#ffb76b',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
    this.sunReflectionStrip = new THREE.Mesh(new THREE.PlaneGeometry(24, 340), this.sunReflectionMat)
    this.sunReflectionStrip.rotation.x = -Math.PI / 2
    this.sunReflectionStrip.position.set(-84, -0.1, -140)
    this.scene.add(this.sunReflectionStrip)

    const asphaltTex = createHighwayAsphaltTexture()
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.82,
      metalness: 0.06,
    })
    const roadGeo = new THREE.PlaneGeometry(21.0, 40)
    for (let i = 0; i < 14; i++) {
      const chunk = new THREE.Mesh(roadGeo, roadMat)
      chunk.rotation.x = -Math.PI / 2
      // Centered at x = +2.1 so the 4 lanes sit cleanly at -4.2, 0.0, +4.2, and +8.4 (EXIT LANE)!
      chunk.position.set(2.1, 0.01, 40 - i * 40)
      chunk.receiveShadow = true
      this.scene.add(chunk)
      this.roadChunks.push(chunk)
    }

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a3',
      emissive: '#ffae3d',
      emissiveIntensity: 3.0,
    })
    const railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.55, roughness: 0.4 })
    const postMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.6 })
    const palmKeys: ModelKey[] = ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palmShort', 'tree_oak']
    const rockKeys: ModelKey[] = ['rock_largeA', 'rock_largeB']

    for (let i = 0; i < 12; i++) {
      const chunk = new THREE.Group()
      chunk.position.set(0, 0, 40 - i * 40)

      // Left highway streetlight arm pointing INWARD over road (-PI/2)
      const leftLamp = this.assets.clone('light-curved', { targetHeight: 7.4 })
      leftLamp.position.set(-9.3, 0, 0)
      leftLamp.rotation.y = -Math.PI / 2
      chunk.add(leftLamp)

      const bulbL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), this.lampBulbMat)
      bulbL.position.set(-8.15, 7.12, 0)
      chunk.add(bulbL)

      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 39.6), railMat)
      railL.position.set(-8.65, 0.55, 0)
      railL.castShadow = true
      chunk.add(railL)

      for (const pz of [-15, 5]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), postMat)
        bollard.position.set(-8.9, 0.48, pz)
        chunk.add(bollard)
      }

      // Left coastal palms & rocks snug to left shoulder
      for (let p = 0; p < 4; p++) {
        const pk = palmKeys[(i * 3 + p) % palmKeys.length]
        const palm = this.assets.clone(pk, { targetHeight: pk === 'tree_oak' ? 6.4 : 8.5 + (p % 3) * 2.1 })
        palm.position.set(-13.6 - p * 4.6 - (i % 2) * 1.8, 0, -16 + p * 10.5)
        palm.rotation.y = (i * 1.3 + p * 2.1) % (Math.PI * 2)
        chunk.add(palm)
      }

      for (let r = 0; r < 2; r++) {
        const rock = this.assets.clone(rockKeys[(i + r) % rockKeys.length], { targetHeight: 2.0 + ((i + r) % 3) * 0.7 })
        rock.position.set(-28 - r * 7, 0, r === 0 ? -9 : 11)
        rock.rotation.y = (i + r) * 1.1
        chunk.add(rock)
      }

      if (i % 3 === 0) {
        const mill = this.assets.clone('windmill', { targetHeight: 25 })
        mill.position.set(-54 - (i % 2) * 10, 0, -6)
        mill.rotation.y = Math.PI * 0.35
        chunk.add(mill)
        this.windmillBlades.push(mill)
      }
      chunk.add(createCoastalRidgeChunk(-1, i))

      // Scale-accurate 1.75 m coastal pedestrians strolling outside the left guardrail (x = -12.6 .. -14.8)
      if (i % 2 === 0) {
        const ped = new WorkerRig({
          role: 'pedestrian',
          waypoints: [
            [-12.9 - (i % 3) * 0.7, -11],
            [-12.9 - (i % 3) * 0.7, 11],
          ],
          walkSpeed: 1.35,
          phaseOffset: i * 1.1,
        })
        chunk.add(ped.group)
        this.roadsidePeople.push(ped)
      }

      // Snug RIGHT-SIDE roadside trees, rocks, guardrail & streetlight outside Lane 4 (hidden inside depots!)
      const rightRoadside = new THREE.Group()
      const rightLamp = this.assets.clone('light-curved', { targetHeight: 7.4 })
      rightLamp.position.set(13.4, 0, 20)
      rightLamp.rotation.y = Math.PI / 2
      rightRoadside.add(rightLamp)

      const bulbR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), this.lampBulbMat)
      bulbR.position.set(12.25, 7.12, 20)
      rightRoadside.add(bulbR)

      const railR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 39.6), railMat)
      railR.position.set(12.75, 0.55, 0)
      railR.castShadow = true
      rightRoadside.add(railR)

      for (let p = 0; p < 4; p++) {
        const pk = palmKeys[(i + p + 1) % palmKeys.length]
        const tree = this.assets.clone(pk, { targetHeight: pk === 'tree_oak' ? 6.8 : 8.8 + (p % 2) * 2.2 })
        tree.position.set(16.8 + p * 4.8 + (i % 2) * 1.6, 0, -15 + p * 10.5)
        tree.rotation.y = (i + p) * 1.4
        rightRoadside.add(tree)
      }
      const rRock = this.assets.clone(rockKeys[i % rockKeys.length], { targetHeight: 2.3 })
      rRock.position.set(19.5 + (i % 3) * 3, 0, i % 2 === 0 ? -8 : 10)
      rightRoadside.add(rRock)

      // Scale-accurate 1.75 m roadside maintenance crew / hikers outside Lane 4 (auto-hidden inside depots!)
      if (i % 3 === 1) {
        const crew = new WorkerRig({
          role: 'walker',
          vestColor: i % 2 === 0 ? '#f97316' : '#eab308',
          helmetColor: '#facc15',
          waypoints: [
            [15.2, -10],
            [15.2, 10],
          ],
          walkSpeed: 1.5,
          phaseOffset: i * 1.7,
        })
        rightRoadside.add(crew.group)
        this.roadsidePeople.push(crew)
      }
      chunk.add(rightRoadside)

      // Distant background ridges & power pylons behind depots
      chunk.add(createCoastalRidgeChunk(1, i + 5))
      if (i % 2 === 0) {
        const pole = this.assets.clone('electricity-pole-wide', { targetHeight: 16.5 })
        pole.position.set(56, 0, 0)
        pole.rotation.y = Math.PI / 2
        chunk.add(pole)
      }

      this.scene.add(chunk)
      this.sceneryChunks.push({ group: chunk, rightRoadside })
    }
  }

  private syncRightRoadsideVisibility(): void {
    for (const sc of this.sceneryChunks) {
      const cz = sc.group.position.z
      const nearAnyDepot = HIGHWAY_STOPS.some((stop) => Math.abs(cz - stop.z) < 86)
      sc.rightRoadside.visible = !nearAnyDepot
    }
  }

  private buildDepots(): void {
    for (const stop of HIGHWAY_STOPS) {
      const bay = new DepotBay(stop, this.assets)
      this.depots.push(bay)
      this.scene.add(bay.group)
    }
  }

  private buildTruck(): void {
    this.truck = new TruckRig(this.assets)
    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.loadContainerForStop(HIGHWAY_STOPS[0])
    this.scene.add(this.truck.group)
  }

  private buildTrafficPool(): void {
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ff2b45',
      emissive: '#ff1f3d',
      emissiveIntensity: 2.2,
    })

    for (let i = 0; i < 8; i++) {
      const key = TRAFFIC_CAR_KEYS[i % TRAFFIC_CAR_KEYS.length]
      const wrapper = new THREE.Group()
      const isDelivery = key === 'delivery'
      const targetH = isDelivery ? 2.45 : key === 'van' || key === 'suv' ? 1.92 : 1.56
      const model = this.assets.clone(key, { targetHeight: targetH })
      model.rotation.y = Math.PI
      wrapper.add(model)

      // Compute EXACT scaled bounding box so taillights & blinkers sit FLUSH on every car size!
      wrapper.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(model)
      const size = new THREE.Vector3()
      box.getSize(size)
      const flushZ = box.max.z - 0.03
      const lampY = Math.max(0.45, size.y * 0.4)
      const innerX = Math.max(0.32, (size.x * 0.5) * 0.56)
      const outerX = Math.max(0.48, (size.x * 0.5) * 0.8)

      for (const side of [-innerX, innerX]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), tailMat)
        tail.position.set(side, lampY, flushZ)
        wrapper.add(tail)
      }

      const blinkerMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0,
      })
      for (const side of [-outerX, outerX]) {
        const blink = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), blinkerMat)
        blink.position.set(side, lampY, flushZ)
        wrapper.add(blink)
      }

      // Strictly collect ONLY the 4 real axle wheels (exclude SUV's rear-door spare tire `wheel-back`!)
      const wheels: THREE.Object3D[] = []
      model.traverse((obj) => {
        const n = obj.name.toLowerCase()
        if (
          n === 'wheel-front-left' ||
          n === 'wheel-front-right' ||
          n === 'wheel-back-left' ||
          n === 'wheel-back-right'
        ) {
          wheels.push(obj)
        }
      })

      const lane = i % 3
      const z = this.truckZ - 85 - i * 42
      const baseSpeed = 13 + (i % 3) * 2.6
      wrapper.position.set(LANE_X[lane], 0, z)
      this.scene.add(wrapper)

      this.traffic.push({
        group: wrapper,
        wheels,
        blinkerMat,
        lane,
        targetX: LANE_X[lane],
        baseSpeed,
        speed: baseSpeed,
        halfW: Math.min(1.05, size.x * 0.48),
        halfL: Math.min(2.65, size.z * 0.48),
        passedByPlayer: false,
        yieldingTimer: 0,
      })
    }
  }

  private buildTokenPool(): void {
    const scoreGeo = new THREE.OctahedronGeometry(0.66, 0)
    const scoreMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.65,
      metalness: 0.45,
      roughness: 0.2,
    })

    const turboCoreGeo = new THREE.OctahedronGeometry(0.56, 0)
    const turboRingGeo = new THREE.TorusGeometry(0.82, 0.1, 8, 20)
    const turboMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#06b6d4',
      emissiveIntensity: 2.2,
      metalness: 0.4,
      roughness: 0.15,
    })

    // 7 Gold Score Tokens + 2 Cyan Turbo Refill Tokens (~78% Score / ~22% Turbo!)
    for (let i = 0; i < 9; i++) {
      const isTurbo = i === 3 || i === 7
      const holder = new THREE.Group()
      if (isTurbo) {
        const core = new THREE.Mesh(turboCoreGeo, turboMat)
        core.scale.set(0.85, 1.35, 0.85)
        const ring = new THREE.Mesh(turboRingGeo, turboMat)
        holder.add(core, ring)
      } else {
        const mesh = new THREE.Mesh(scoreGeo, scoreMat)
        mesh.castShadow = true
        holder.add(mesh)
      }

      const lane = (i * 2 + 1) % 3
      holder.position.set(LANE_X[lane], 1.38, this.truckZ - 55 - i * 40)
      this.scene.add(holder)
      this.tokens.push({ kind: isTurbo ? 'turbo' : 'score', mesh: holder, collected: false, lane })
    }
  }

  private buildSparkPool(): void {
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22)
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047' })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 })
    }
  }

  private spawnSparks(x: number, y: number, z: number, count = 16, hex = '#fde047'): void {
    let spawned = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
      ;(s.mesh.material as THREE.MeshBasicMaterial).color.set(hex)
      s.mesh.position.set(x, y, z)
      s.mesh.visible = true
      s.vx = (Math.random() - 0.5) * 16
      s.vy = 3.5 + Math.random() * 8
      s.vz = (Math.random() - 0.5) * 16
      s.life = 0.5 + Math.random() * 0.3
      spawned += 1
      if (spawned >= count) break
    }
  }

  honkHorn(): void {
    this.audio.unlock()
    if (this.hornCooldown > 0) return
    this.hornCooldown = 0.65
    this.audio.playHorn()
    this.truck.triggerHornPulse()

    if (this.mode !== 'driving') return

    let yieldedAny = false
    for (const car of this.traffic) {
      const ahead = this.truckZ - car.group.position.z
      const dx = Math.abs(this.truckX - car.group.position.x)
      if (ahead > 2 && ahead < 70 && dx < 3.0) {
        const candidates: number[] = []
        if (car.lane > 0) candidates.push(car.lane - 1)
        if (car.lane < 2) candidates.push(car.lane + 1)

        let chosen: number | null = null
        for (const cand of candidates) {
          const blocked = this.traffic.some(
            (other) => other !== car && other.lane === cand && Math.abs(other.group.position.z - car.group.position.z) < 22,
          )
          if (!blocked) {
            chosen = cand
            break
          }
        }

        if (chosen !== null) {
          car.lane = chosen
          car.targetX = LANE_X[chosen]
          car.yieldingTimer = 1.4
          yieldedAny = true
        } else {
          car.speed = Math.min(car.baseSpeed + 7, 25)
          car.yieldingTimer = 1.0
        }
      }
    }

    if (yieldedAny) {
      this.callbacks.onEventToast('📯 AIR HORN! TRAFFIC YIELDING LANE', 'gold')
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    if (paused) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId)
        this.rafId = 0
      }
      this.audio.updateEngine(0, false, false)
    } else {
      this.lastTime = performance.now()
      this.onResize()
      if (!this.rafId && !this.disposed) {
        this.rafId = requestAnimationFrame(this.tick)
      }
    }
  }

  toggleUserPause(): boolean {
    if (this.mode === 'crashed' || this.mode === 'drawer') return false
    this.userPaused = !this.userPaused
    if (this.userPaused) {
      this.audio.updateEngine(0, false, false)
    } else {
      this.lastTime = performance.now()
    }
    return this.userPaused
  }

  setUserPaused(paused: boolean): void {
    this.userPaused = paused
    if (paused) {
      this.audio.updateEngine(0, false, false)
    } else {
      this.lastTime = performance.now()
    }
  }

  isUserPaused(): boolean {
    return this.userPaused
  }

  applyTelemetry(telemetry: EcosystemTelemetry | null): void {
    if (!telemetry) return
    const allOk = Object.values(telemetry.services).every((s) => s.status === 'operational')
    const portBay = this.depots.find((d) => d.stop.opensWorld === 'port')
    if (portBay) portBay.setTelemetryColor(allOk ? '#22c55e' : '#f59e0b')
  }

  toggleAutopilot(): boolean {
    this.autopilot = !this.autopilot
    this.callbacks.onEventToast(
      this.autopilot ? 'AUTO-PILOT ENGAGED · ADAPTIVE CRUISE & AVOIDANCE' : 'MANUAL DRIVING · A/D TO STEER',
      'gold',
    )
    return this.autopilot
  }

  setTouchInput(steer: number, boost: boolean, brake: boolean): void {
    this.touchSteer = steer
    this.touchBoost = boost
    this.touchBrake = brake
  }

  retryRun(): void {
    if (this.activeDepot) {
      this.activeDepot.cancelActiveCrane()
      this.activeDepot = null
    }
    this.activeSpline = null
    this.score = 0
    this.combo = 1
    this.bestCombo = 1
    this.comboTimer = 0
    this.turboFuel = 100
    this.turboCooldown = 0
    this.shakeTime = 0
    this.dockCooldown = 2.0
    this.lastDockedStopId = null
    this.truckX = 0
    this.lateralVel = 0
    this.speed = 24
    this.truck.resetPose()
    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.loadContainerForStop(this.getNextUpcomingStop(35))
    this.mode = 'driving'
    this.repositionWorldAroundTruck()
    this.callbacks.onEventToast('FRESH FREIGHT RUN · DODGE TRAFFIC!', 'emerald')
  }

  fastForwardToStop(stopId: string): void {
    const bay = this.depots.find((d) => d.stop.id === stopId)
    if (!bay) return

    if (this.activeDepot) this.activeDepot.cancelActiveCrane()
    this.activeDepot = bay
    this.lastDockedStopId = bay.stop.id
    this.dockCooldown = 0
    this.dockFast = true
    this.truck.resetPose()
    this.truck.loadContainerForStop(bay.stop)
    // Drop straight into dedicated Lane 4 (`DEPOT_BAY_X = +8.4`) 38m ahead of the crane!
    this.truckX = DEPOT_BAY_X
    this.truckZ = bay.stop.z + 38
    this.speed = 24
    this.lateralVel = 0
    this.repositionWorldAroundTruck()
    this.startEntrySpline(bay, true)
    this.callbacks.onEventToast(`LANE 4 → EXIT ${bay.stop.index} · ${bay.stop.shortLabel.toUpperCase()}`, 'gold')
  }

  dockNearestStop(): boolean {
    if (this.mode !== 'driving' || this.dockCooldown > 0) return false
    const { bay, dist } = this.findNearestBay()
    if (!bay || dist > 86) return false
    if (bay.stop.id === this.lastDockedStopId && dist < 50) return false
    this.beginDocking(bay, false)
    return true
  }

  private beginDocking(bay: DepotBay, fast: boolean): void {
    if (this.activeDepot && this.activeDepot !== bay) {
      this.activeDepot.cancelActiveCrane()
    }
    this.activeDepot = bay
    this.lastDockedStopId = bay.stop.id
    this.dockFast = fast
    this.truck.loadContainerForStop(bay.stop)
    if (this.truckZ < bay.stop.z + 8) {
      this.truckZ = bay.stop.z + 24
    }
    this.startEntrySpline(bay, fast)
  }

  private startEntrySpline(bay: DepotBay, fast: boolean): void {
    const sz = bay.stop.z
    const startZ = Math.max(this.truckZ, sz + 22)
    // Smooth natural glide right into Lane 4 (straight if already in Lane 4, gentle lane change if pressing [E] from Lanes 1-3!)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(this.truckX, 0, startZ),
      new THREE.Vector3(THREE.MathUtils.lerp(this.truckX, DEPOT_BAY_X, 0.45), 0, THREE.MathUtils.lerp(startZ, sz + 8, 0.45)),
      new THREE.Vector3(DEPOT_BAY_X, 0, sz + 8),
      new THREE.Vector3(DEPOT_BAY_X, 0, sz - 2.4),
    ])
    this.activeSpline = {
      curve,
      progress: 0,
      duration: fast ? 1.85 : 2.15,
      prevYaw: this.truck.group.rotation.y,
    }
    this.mode = 'docking-curve'
  }

  /**
   * 100% straight acceleration forward down Lane 4 (`x = +8.4`) after the cantilever crane
   * reloads the container — zero forced lateral turn, player can merge left whenever they like!
   */
  private startExitSpline(bay: DepotBay): void {
    const sz = bay.stop.z
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(DEPOT_BAY_X, 0, sz - 2.4),
      new THREE.Vector3(DEPOT_BAY_X, 0, sz - 12),
      new THREE.Vector3(DEPOT_BAY_X, 0, sz - 26),
      new THREE.Vector3(DEPOT_BAY_X, 0, sz - 42),
    ])
    this.activeSpline = {
      curve,
      progress: 0,
      duration: 1.8,
      prevYaw: 0,
    }
    this.mode = 'exiting-curve'
  }

  resumeHighway(): void {
    if (this.mode === 'crashed') {
      this.retryRun()
      return
    }
    if (this.mode === 'driving' || this.mode === 'reloading' || this.mode === 'exiting-curve') {
      return
    }

    const bay = this.activeDepot
    const nextStop = this.getNextUpcomingStop(45)

    for (const car of this.traffic) {
      if (Math.abs(car.group.position.z - this.truckZ) < 100) {
        this.respawnTrafficCar(car)
      }
    }

    if (bay && (this.mode === 'drawer' || this.mode === 'unloading')) {
      this.mode = 'reloading'
      this.lastDockedStopId = bay.stop.id
      this.dockCooldown = 4.6

      const freshContainer = this.assets.createCargoContainer(
        nextStop.containerVariant,
        nextStop.code,
        nextStop.shortLabel,
        nextStop.accentHex,
      )
      this.audio.playCraneUnload()
      this.callbacks.onEventToast(`CRANE RELOADING CONTAINER · ${nextStop.code}`, 'gold')

      bay.startReload(freshContainer, (loadedMesh) => {
        this.truck.attachContainerFromCrane(loadedMesh, nextStop.id)
        this.spawnSparks(DEPOT_BAY_X, 1.35, bay.stop.z, 12)
        this.startExitSpline(bay)
      })
    } else {
      this.activeDepot = null
      this.dockCooldown = 3.5
      this.mode = 'driving'
    }
  }

  private findNearestBay(): { bay: DepotBay | null; dist: number } {
    let best: DepotBay | null = null
    let bestDist = Infinity
    for (const bay of this.depots) {
      const dist = Math.abs(this.truckZ - bay.stop.z)
      if (dist < bestDist) {
        bestDist = dist
        best = bay
      }
    }
    return { bay: best, dist: bestDist }
  }

  private getNextUpcomingStop(minAhead = 25): HighwayStop {
    for (const stop of HIGHWAY_STOPS) {
      if (stop.z < this.truckZ - minAhead) return stop
    }
    return HIGHWAY_STOPS[0]
  }

  private repositionWorldAroundTruck(): void {
    const baseZ = Math.floor(this.truckZ / 40) * 40
    for (let i = 0; i < this.roadChunks.length; i++) {
      this.roadChunks[i].position.z = baseZ + 120 - i * 40
    }
    for (let i = 0; i < this.sceneryChunks.length; i++) {
      this.sceneryChunks[i].group.position.z = baseZ + 80 - i * 40
    }
    this.syncRightRoadsideVisibility()
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i]
      car.lane = i % 3
      car.targetX = LANE_X[car.lane]
      car.speed = car.baseSpeed
      car.group.position.set(car.targetX, 0, this.truckZ - 95 - i * 42)
      car.passedByPlayer = false
      car.yieldingTimer = 0
    }
  }

  private seamlessWrapRoute(): void {
    const shift = ROUTE_LOOP_LENGTH
    this.truckZ += shift
    this.camPos.z += shift
    this.camLook.z += shift
    for (const r of this.roadChunks) r.position.z += shift
    for (const s of this.sceneryChunks) s.group.position.z += shift
    for (const c of this.traffic) c.group.position.z += shift
    for (const t of this.tokens) t.mesh.position.z += shift
    this.lastDockedStopId = null
    this.syncRightRoadsideVisibility()
  }

  private tick = (now: number): void => {
    if (this.disposed || this.paused) {
      this.rafId = 0
      return
    }
    this.rafId = requestAnimationFrame(this.tick)
    if (this.userPaused) {
      this.lastTime = now
      this.audio.updateEngine(0, false, false)
      this.renderer.render(this.scene, this.camera)
      return
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    if (this.dockCooldown > 0) this.dockCooldown = Math.max(0, this.dockCooldown - dt)
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt)
    if (this.turboCooldown > 0) this.turboCooldown = Math.max(0, this.turboCooldown - dt)
    if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) this.combo = 1
    }
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt)

    let boosting = false
    if (this.mode !== 'driving' && this.pointerActive) {
      this.resetPointerState()
    }
    switch (this.mode) {
      case 'driving':
        boosting = this.updateDriving(dt)
        break
      case 'docking-curve':
        this.updateDockingCurve(dt)
        break
      case 'exiting-curve':
        this.updateExitingCurve(dt)
        break
      default:
        this.speed = 0
        this.lateralVel = 0
        this.truck.update(dt, 0, 0, true, false, this.elapsed)
        break
    }

    this.audio.updateEngine(this.speed, boosting, !this.paused && this.mode !== 'crashed')

    this.updatePooledCorridor()
    this.updateTraffic(dt)
    this.updateTokens(dt)
    this.updateSparks(dt)
    this.skyLife.update(dt, this.elapsed, this.truckZ)

    // Periodic gentle coastal bird ambience (quiet during night)
    if (this.currentTime !== 'night') {
      this.birdSoundTimer -= dt
      if (this.birdSoundTimer <= 0) {
        this.birdSoundTimer = 8.5 + Math.random() * 7.5
        this.audio.playBirdCall()
      }
    }

    for (const bay of this.depots) bay.update(dt, this.elapsed)
    for (const person of this.roadsidePeople) person.update(dt, this.elapsed)
    for (const mill of this.windmillBlades) mill.rotation.y += dt * 0.14

    this.updateCamera(dt)
    this.updateLightingAndSky()

    this.renderer.render(this.scene, this.camera)

    this.hudEmitTimer += dt
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0
      this.emitHud()
    }
  }

  private updateDriving(dt: number): boolean {
    let manualSteer = this.touchSteer
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) manualSteer -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) manualSteer += 1

    // Unified canvas Mouse + Touch pointer control:
    // - Drag horizontally -> smooth 4-lane truck steering
    // - Single press & hold (stationary or pull down) -> BRAKE
    // - Double-tap / double-click & hold -> TURBO (while still able to steer!)
    let pointerBrake = false
    let pointerBoost = false
    if (this.pointerActive) {
      if (this.pointerDoubleBoost) {
        pointerBoost = true
      } else if (this.pointerBraking || (!this.pointerDragged && performance.now() - this.pointerDownTime > 150)) {
        pointerBrake = true
      }
      if (this.pointerDragged) {
        const diffX = this.pointerTargetX - this.truckX
        if (Math.abs(diffX) > 0.08) {
          manualSteer += THREE.MathUtils.clamp(diffX * 0.85, -1, 1)
        }
      }
    }
    manualSteer = THREE.MathUtils.clamp(manualSteer, -1, 1)

    const accelPressed = this.keys.has('KeyW') || this.keys.has('ArrowUp')
    const brakePressed = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake || pointerBrake
    const wantsBoost =
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchBoost ||
      pointerBoost

    if (Math.abs(manualSteer) > 0.1 && this.autopilot) {
      this.autopilot = false
    }

    // Smart Auto-Pilot can now engage Nitro Turbo on open stretches AND blast the Air Horn to clear slower cars!
    let autoPlan: { steer: number; targetSpeed: number; braking: boolean; wantsNitro: boolean; wantsHorn: boolean } | null = null
    if (this.autopilot) {
      autoPlan = this.computeAutopilotPlan()
      if (autoPlan.wantsHorn && this.hornCooldown <= 0) {
        this.honkHorn()
      }
    }

    const boostRequested = this.autopilot ? Boolean(autoPlan?.wantsNitro) : wantsBoost
    const canBoost = boostRequested && this.turboCooldown <= 0 && this.turboFuel > 1
    if (canBoost) {
      this.turboFuel = Math.max(0, this.turboFuel - 32 * dt)
      if (this.turboFuel <= 0) {
        this.turboCooldown = 1.9
        if (!this.autopilot) {
          this.callbacks.onEventToast('TURBO RECHARGING · GRAB CYAN CELLS ⚡', 'coral')
        }
      }
    } else if (this.turboCooldown <= 0 && this.turboFuel < 100) {
      this.turboFuel = Math.min(100, this.turboFuel + 10.5 * dt)
    }

    let steerInput = manualSteer
    let targetSpeed = 26
    let autoBraking = false

    if (this.autopilot && autoPlan) {
      steerInput = autoPlan.steer
      targetSpeed = canBoost ? 41 : autoPlan.targetSpeed
      autoBraking = autoPlan.braking
    } else {
      if (canBoost) targetSpeed = 43
      else if (accelPressed) targetSpeed = 33
      else if (brakePressed) targetSpeed = 11
    }

    const isBraking = brakePressed || autoBraking
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * (isBraking ? 6.0 : 3.2)))

    const { bay: nearBay, dist: nearDist } = this.findNearestBay()
    if (this.lastDockedStopId && (!nearBay || nearBay.stop.id !== this.lastDockedStopId || nearDist > 75)) {
      this.lastDockedStopId = null
    }

    // Player can freely cruise all 4 lanes (-5.15 .. +8.85)!
    // Staying in Lane 4 (`truckX > 6.35`) automatically glides straight into every approaching Depot Bay!
    const desiredLatVel = steerInput * (canBoost ? 11.8 : 10.2)
    const steerResponsiveness = Math.abs(steerInput) > 0.05 ? 6.4 : 8.5
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, desiredLatVel, Math.min(1, dt * steerResponsiveness))
    const prevX = this.truckX
    this.truckX = THREE.MathUtils.clamp(this.truckX + this.lateralVel * dt, -5.15, 8.85)
    const actualLatVel = (this.truckX - prevX) / Math.max(dt, 0.001)
    this.truckZ -= this.speed * dt

    if (this.truckZ < -ROUTE_LOOP_LENGTH) {
      this.seamlessWrapRoute()
    }

    const nextStop = this.getNextUpcomingStop(30)
    this.truck.loadContainerForStop(nextStop)

    const inLane4Approach =
      this.dockCooldown <= 0 &&
      nearBay !== null &&
      nearBay.stop.id !== this.lastDockedStopId &&
      this.truckX > 6.35 &&
      this.truckZ <= nearBay.stop.z + 30 &&
      this.truckZ >= nearBay.stop.z + 2

    if (inLane4Approach && nearBay) {
      this.beginDocking(nearBay, false)
    }

    this.score += this.speed * dt * 0.85

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    // Rotate truck smoothly into its real velocity heading vector so lane changes feel natural!
    const targetHeadingYaw = THREE.MathUtils.clamp(
      Math.atan2(-actualLatVel, Math.max(this.speed, 16)) * 0.72,
      -0.26,
      0.26,
    )
    this.truck.group.rotation.y = THREE.MathUtils.lerp(
      this.truck.group.rotation.y,
      targetHeadingYaw,
      Math.min(1, dt * 7.5),
    )
    this.truck.update(dt, this.speed, actualLatVel, isBraking, canBoost, this.elapsed)
    return canBoost
  }

  private updateDockingCurve(dt: number): void {
    if (!this.activeDepot || !this.activeSpline) {
      this.mode = 'driving'
      return
    }
    const sp = this.activeSpline
    sp.progress = Math.min(1, sp.progress + dt / sp.duration)
    // Silky smoothstep-blended deceleration matching the smoothness of the exit curve!
    const smooth = sp.progress * sp.progress * (3 - 2 * sp.progress)
    const decel = 1 - Math.pow(1 - sp.progress, 1.65)
    const u = smooth * 0.45 + decel * 0.55

    const pos = sp.curve.getPoint(u)
    const tangent = sp.curve.getTangent(u).normalize()
    const headingYaw = Math.atan2(-tangent.x, -tangent.z)
    const yawRate = (headingYaw - sp.prevYaw) / Math.max(dt, 0.001)
    sp.prevYaw = headingYaw

    const dx = pos.x - this.truckX
    const dz = pos.z - this.truckZ
    this.speed = THREE.MathUtils.lerp(
      this.speed,
      Math.min(26, Math.hypot(dx, dz) / Math.max(dt, 0.001)),
      Math.min(1, dt * 8),
    )
    this.truckX = pos.x
    this.truckZ = pos.z

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.group.rotation.y = headingYaw
    this.truck.update(dt, this.speed, -yawRate * 8, sp.progress > 0.65, false, this.elapsed)

    if (sp.progress >= 1) {
      this.activeSpline = null
      this.truckX = DEPOT_BAY_X
      this.truckZ = this.activeDepot.stop.z - 2.4
      this.truck.group.position.set(this.truckX, 0, this.truckZ)
      this.truck.group.rotation.y = 0
      this.speed = 0
      this.mode = 'unloading'

      const bay = this.activeDepot
      const detached = this.truck.detachActiveContainer()
      this.audio.playCraneUnload()
      this.callbacks.onEventToast(`GANTRY CRANE UNLOADING · ${bay.stop.code}`, 'emerald')

      if (detached) {
        bay.startUnload(detached, this.dockFast, () => {
          this.score += 300
          this.spawnSparks(17.4, 0.6, bay.stop.z, 14)
          this.mode = 'drawer'
          this.callbacks.onStopUnloaded(bay.stop)
        })
      } else {
        this.mode = 'drawer'
        this.callbacks.onStopUnloaded(bay.stop)
      }
    }
  }

  private updateExitingCurve(dt: number): void {
    if (!this.activeSpline) {
      this.activeDepot = null
      this.mode = 'driving'
      return
    }
    const sp = this.activeSpline
    sp.progress = Math.min(1, sp.progress + dt / sp.duration)
    // Smooth ease-in-out acceleration ending at cruise velocity with 0.00° collinear heading!
    const u = sp.progress * sp.progress * (3 - 2 * sp.progress) * 0.35 + sp.progress * 0.65

    const pos = sp.curve.getPoint(u)
    const tangent = sp.curve.getTangent(u).normalize()
    const headingYaw = Math.atan2(-tangent.x, -tangent.z)
    const yawRate = (headingYaw - sp.prevYaw) / Math.max(dt, 0.001)
    sp.prevYaw = headingYaw

    const dx = pos.x - this.truckX
    const dz = pos.z - this.truckZ
    this.speed = THREE.MathUtils.lerp(this.speed, Math.min(26, Math.hypot(dx, dz) / Math.max(dt, 0.001)), Math.min(1, dt * 8))
    this.truckX = pos.x
    this.truckZ = pos.z

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.group.rotation.y = headingYaw
    this.truck.update(dt, this.speed, -yawRate * 8, false, false, this.elapsed)

    if (sp.progress >= 1) {
      this.activeSpline = null
      this.truckX = DEPOT_BAY_X
      this.speed = 25
      this.lateralVel = 0
      this.activeDepot = null
      this.mode = 'driving'
    }
  }

  private computeAutopilotPlan(): {
    steer: number
    targetSpeed: number
    braking: boolean
    wantsNitro: boolean
    wantsHorn: boolean
  } {
    const currentLane = this.truckX < -2.1 ? 0 : this.truckX > 2.1 ? 2 : 1

    const isLaneSideSafe = (lane: number): boolean => {
      for (const car of this.traffic) {
        if (car.lane !== lane) continue
        const relZ = this.truckZ - car.group.position.z
        if (relZ > -13.5 && relZ < 19.5) return false
      }
      return true
    }

    const forwardClearance = (lane: number): { dist: number; leadSpeed: number } => {
      let minDist = 160
      let leadSpeed = 28
      for (const car of this.traffic) {
        if (car.lane !== lane) continue
        const relZ = this.truckZ - car.group.position.z
        if (relZ >= 0 && relZ < minDist) {
          minDist = relZ
          leadSpeed = car.speed
        }
      }
      return { dist: minDist, leadSpeed }
    }

    const curClear = forwardClearance(currentLane)
    let chosenLane = currentLane

    if (curClear.dist < 56) {
      let bestScore = curClear.dist
      for (const lane of [0, 1, 2]) {
        if (lane === currentLane) continue
        if (!isLaneSideSafe(lane)) continue
        if (Math.abs(lane - currentLane) === 2 && !isLaneSideSafe(1)) continue
        const c = forwardClearance(lane)
        if (c.dist > bestScore + 12) {
          bestScore = c.dist
          chosenLane = lane
        }
      }
    }

    const targetX = LANE_X[chosenLane]
    const diffX = targetX - this.truckX
    const steer = Math.abs(diffX) < 0.12 ? 0 : THREE.MathUtils.clamp(diffX * 0.95, -1, 1)

    let targetSpeed = 28
    let braking = false
    let wantsHorn = false
    if (chosenLane === currentLane && curClear.dist < 44) {
      targetSpeed = Math.max(9, curClear.leadSpeed - 2.2)
      braking = curClear.dist < 36
      // Blast air horn when approaching a slower car so it yields the lane!
      if (curClear.dist < 42 && curClear.dist > 14) wantsHorn = true
    } else if (chosenLane !== currentLane && curClear.dist < 24) {
      targetSpeed = Math.max(10, curClear.leadSpeed - 1.5)
      braking = true
    }

    // Engage Nitro Turbo cleanly on wide-open straight stretches!
    const wantsNitro =
      !braking &&
      chosenLane === currentLane &&
      Math.abs(diffX) < 0.6 &&
      curClear.dist > 82 &&
      this.turboFuel > 24

    return { steer, targetSpeed, braking, wantsNitro, wantsHorn }
  }

  private updatePooledCorridor(): void {
    const chunkLen = 40
    const roadSpan = this.roadChunks.length * chunkLen
    for (const r of this.roadChunks) {
      if (r.position.z > this.truckZ + 90) r.position.z -= roadSpan
      else if (r.position.z < this.truckZ - roadSpan + 90) r.position.z += roadSpan
    }

    const scenerySpan = this.sceneryChunks.length * chunkLen
    let sceneryMoved = false
    for (const s of this.sceneryChunks) {
      if (s.group.position.z > this.truckZ + 90) {
        s.group.position.z -= scenerySpan
        sceneryMoved = true
      } else if (s.group.position.z < this.truckZ - scenerySpan + 90) {
        s.group.position.z += scenerySpan
        sceneryMoved = true
      }
    }
    if (sceneryMoved) this.syncRightRoadsideVisibility()
  }

  private updateTraffic(dt: number): void {
    for (const car of this.traffic) {
      const dxTarget = car.targetX - car.group.position.x
      if (Math.abs(dxTarget) > 0.04) {
        const stepX = Math.sign(dxTarget) * Math.min(Math.abs(dxTarget), dt * 6.8)
        car.group.position.x += stepX
        car.group.rotation.y = THREE.MathUtils.lerp(car.group.rotation.y, -Math.sign(dxTarget) * 0.14, Math.min(1, dt * 8))
      } else {
        car.group.position.x = car.targetX
        car.group.rotation.y = THREE.MathUtils.lerp(car.group.rotation.y, 0, Math.min(1, dt * 10))
      }

      if (car.yieldingTimer > 0) {
        car.yieldingTimer -= dt
        car.blinkerMat.emissiveIntensity = Math.sin(this.elapsed * 22) > 0 ? 4.5 : 0.2
      } else {
        car.blinkerMat.emissiveIntensity = 0
      }

      let desiredSpeed = this.mode === 'crashed' ? 0 : car.baseSpeed
      let closestLeadGap = Infinity
      let closestLeadSpeed = car.baseSpeed

      for (const other of this.traffic) {
        if (other === car || other.lane !== car.lane) continue
        const gap = car.group.position.z - other.group.position.z
        if (gap > 0 && gap < closestLeadGap) {
          closestLeadGap = gap
          closestLeadSpeed = other.speed
        }
      }

      if (closestLeadGap < 22) {
        desiredSpeed = Math.min(desiredSpeed, Math.max(4, closestLeadSpeed - (closestLeadGap < 12 ? 4 : 0.5)))
      }

      car.speed = THREE.MathUtils.lerp(car.speed, desiredSpeed, Math.min(1, dt * 6))
      car.group.position.z -= car.speed * dt

      if (closestLeadGap < 10.5) {
        car.group.position.z += (10.5 - closestLeadGap) * 0.5
      }

      for (const w of car.wheels) w.rotation.x += car.speed * dt * 1.35

      const relZ = this.truckZ - car.group.position.z
      if (this.mode !== 'crashed' && (relZ < -36 || relZ > 330)) {
        this.respawnTrafficCar(car)
        continue
      }

      if (this.mode !== 'driving') continue

      const carX = car.group.position.x
      const carZ = car.group.position.z
      const cabHit = boxesOverlap(this.truckX, this.truckZ - 2.4, 1.14, 2.1, carX, carZ, car.halfW, car.halfL)
      const trailerOffsetX = Math.sin(this.truck.getTrailerYaw()) * 2.5
      const trailerHit = boxesOverlap(
        this.truckX + trailerOffsetX,
        this.truckZ + 2.45,
        1.16,
        3.15,
        carX,
        carZ,
        car.halfW,
        car.halfL,
      )

      if (cabHit || trailerHit) {
        this.triggerCrash(car)
        return
      }

      const dx = Math.abs(this.truckX - carX)
      if (!car.passedByPlayer && this.truckZ < carZ - 5.2) {
        car.passedByPlayer = true
        if (dx < 5.3 && dx >= 2.2) {
          this.combo = Math.min(8, this.combo + 1)
          this.bestCombo = Math.max(this.bestCombo, this.combo)
          this.comboTimer = 5.5
          const pts = 150 * this.combo
          this.score += pts
          this.audio.playNearMiss(this.combo)
          this.callbacks.onEventToast(`NEAR MISS! +${pts}  (×${this.combo})`, 'gold')
        } else {
          this.audio.playPassWhoosh()
        }
      }
    }
  }

  private triggerCrash(car: TrafficCar): void {
    this.mode = 'crashed'
    this.autopilot = false
    this.speed = 0
    this.lateralVel = 0
    this.shakeTime = 0.55
    this.audio.playCrash()
    this.spawnSparks(
      (this.truckX + car.group.position.x) / 2,
      1.2,
      (this.truckZ + car.group.position.z) / 2,
      28,
    )
    const deliveredCount = this.depots.filter((d) => d.delivered).length
    this.callbacks.onGameOver({
      score: Math.round(this.score),
      bestCombo: this.bestCombo,
      deliveredCount,
    })
  }

  private respawnTrafficCar(car: TrafficCar): void {
    const spawnZ = this.truckZ - 185 - Math.random() * 125
    const blockedLanes = new Set<number>()
    const crowdedNearZ = new Set<number>()

    for (const other of this.traffic) {
      if (other === car) continue
      const dz = Math.abs(other.group.position.z - spawnZ)
      if (dz < 28) blockedLanes.add(other.lane)
      if (dz < 34) crowdedNearZ.add(other.lane)
    }

    const candidates = [0, 1, 2].filter((l) => !blockedLanes.has(l))
    const chosenLane =
      candidates.length === 0 || (crowdedNearZ.size >= 2 && candidates.length === 1)
        ? Math.floor(Math.random() * 3)
        : candidates[Math.floor(Math.random() * candidates.length)]

    const finalZ = candidates.length === 0 || (crowdedNearZ.size >= 2 && candidates.length === 1) ? spawnZ - 48 : spawnZ
    car.lane = chosenLane
    car.targetX = LANE_X[chosenLane]
    car.baseSpeed = 12.5 + Math.random() * 7.5
    car.speed = car.baseSpeed
    car.group.position.set(car.targetX, 0, finalZ)
    car.group.rotation.y = 0
    car.passedByPlayer = false
    car.yieldingTimer = 0
  }

  private updateTokens(dt: number): void {
    for (const tok of this.tokens) {
      tok.mesh.rotation.y += dt * (tok.kind === 'turbo' ? 3.4 : 2.4)
      tok.mesh.position.y = 1.38 + Math.sin(this.elapsed * 3.5 + tok.mesh.position.z * 0.1) * 0.25

      if (!tok.collected && this.mode === 'driving') {
        const dx = Math.abs(this.truckX - tok.mesh.position.x)
        const dz = Math.abs(this.truckZ - tok.mesh.position.z)
        if (dx < 2.25 && dz < 4.8) {
          tok.collected = true
          tok.mesh.visible = false
          if (tok.kind === 'turbo') {
            this.turboFuel = Math.min(100, this.turboFuel + 45)
            this.turboCooldown = 0
            this.score += 50
            this.audio.playTurboToken()
            this.spawnSparks(tok.mesh.position.x, 1.4, tok.mesh.position.z, 14, '#38bdf8')
            this.callbacks.onEventToast('⚡ TURBO CELL +45% FUEL!', 'emerald')
          } else {
            const pts = 100 * this.combo
            this.score += pts
            this.audio.playToken()
            this.spawnSparks(tok.mesh.position.x, 1.4, tok.mesh.position.z, 10, '#fde047')
            this.callbacks.onEventToast(`DEPLOY TOKEN +${pts}`, 'gold')
          }
        }
      }

      if (tok.mesh.position.z > this.truckZ + 22) {
        tok.lane = Math.floor(Math.random() * 3)
        tok.mesh.position.set(LANE_X[tok.lane], 1.38, this.truckZ - 190 - Math.random() * 115)
        tok.collected = false
        tok.mesh.visible = true
      }
    }
  }

  private updateSparks(dt: number): void {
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
    const desiredPos = new THREE.Vector3()
    const desiredLook = new THREE.Vector3()

    const isMobile = (this.container.clientWidth || window.innerWidth) <= 768

    if ((this.mode === 'unloading' || this.mode === 'drawer' || this.mode === 'reloading') && this.activeDepot) {
      const stopZ = this.activeDepot.stop.z
      if (isMobile) {
        // Mobile: frame truck, open container, conveyor & receiving building in TOP 50% above bottom sheet!
        desiredPos.set(9.8, 9.8, stopZ + 24.0)
        desiredLook.set(15.2, -1.2, stopZ + 5.2)
      } else {
        // Desktop: shift lookAt +X so truck, crane, open container, conveyor & sorting building sit in LEFT 58% open canvas!
        desiredPos.set(4.8, 8.6, stopZ + 22.8)
        desiredLook.set(20.6, 2.1, stopZ + 4.8)
      }
    } else if (this.mode === 'docking-curve' && this.activeDepot) {
      desiredPos.set(this.truckX - 3.5, 7.6, this.truckZ + 16.5)
      desiredLook.set(DEPOT_BAY_X + 1.5, 2.6, this.activeDepot.stop.z)
    } else if (this.mode === 'exiting-curve' && this.activeDepot) {
      desiredPos.set(this.truckX * 0.88, 7.1, this.truckZ + 15.8)
      desiredLook.set(this.truckX * 0.72, 2.35, this.truckZ - 26)
    } else if (this.mode === 'crashed') {
      desiredPos.set(this.truckX + 7.5, 6.2, this.truckZ + 12.5)
      desiredLook.set(this.truckX, 1.8, this.truckZ - 1.5)
    } else {
      const boostFactor = Math.max(0, (this.speed - 28) / 14)
      desiredPos.set(this.truckX * 0.72, 6.9 + boostFactor * 0.6, this.truckZ + 15.8 + boostFactor * 2.2)
      desiredLook.set(this.truckX * 0.45, 2.35, this.truckZ - 26)
    }

    const smooth = Math.min(1, dt * (this.mode === 'driving' || this.mode === 'exiting-curve' ? 5.5 : 3.8))
    this.camPos.lerp(desiredPos, smooth)
    this.camLook.lerp(desiredLook, smooth)

    let shakeX = 0
    let shakeY = 0
    if (this.shakeTime > 0) {
      const mag = this.shakeTime * 1.15
      shakeX = (Math.random() - 0.5) * mag
      shakeY = (Math.random() - 0.5) * mag
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z)
    this.camera.lookAt(this.camLook)
  }

  private updateLightingAndSky(): void {
    this.skyRig.mesh.position.set(0, 0, this.truckZ)
    this.sunReflectionStrip.position.z = this.truckZ - 130
    this.sunLight.position.set(
      this.truckX + this.dirOffset.x,
      this.dirOffset.y,
      this.truckZ + this.dirOffset.z,
    )
    this.sunLight.target.position.set(this.truckX, 0, this.truckZ - 16)
    this.sunLight.target.updateMatrixWorld()
  }

  private emitHud(): void {
    const { bay: nearestBay, dist: nearestDistance } = this.findNearestBay()
    const nextStop = this.getNextUpcomingStop(30)
    const nextStopDistance = Math.max(0, Math.round(this.truckZ - nextStop.z))
    const deliveredIds = this.depots.filter((d) => d.delivered).map((d) => d.stop.id)
    const eligibleNear =
      this.dockCooldown <= 0 &&
      nearestBay !== null &&
      nearestDistance < 82 &&
      nearestBay.stop.id !== this.lastDockedStopId

    const isMovingMode = this.mode === 'driving' || this.mode === 'docking-curve' || this.mode === 'exiting-curve'
    const rawKmh = isMovingMode ? Math.round(THREE.MathUtils.clamp(this.speed * 3.1, 0, 155)) : 0

    this.callbacks.onHudUpdate({
      speedKmh: rawKmh,
      score: Math.round(this.score),
      combo: this.combo,
      turboFuel: Math.round(this.turboFuel),
      turboCooling: this.turboCooldown > 0,
      headlightsOn: this.truck.headlightsOn,
      deliveredCount: deliveredIds.length,
      deliveredIds,
      nearestStop: eligibleNear ? nearestBay!.stop : null,
      nearestDistance: Math.round(nearestDistance),
      nextStop,
      nextStopDistance,
      mode: this.mode,
      autopilot: this.autopilot,
      boosting: this.mode === 'driving' && this.speed > 35,
      sfxMuted: this.audio.sfxMuted,
      musicEnabled: this.audio.musicEnabled,
      trackName: this.audio.getCurrentTrack().name,
      timeOfDay: this.currentTime,
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock()
    if (this.paused) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.mode === 'driving' || this.mode === 'crashed') e.preventDefault()
    }
    this.keys.add(e.code)

    if ((e.code === 'KeyE' || e.code === 'Enter') && this.mode === 'driving') {
      this.dockNearestStop()
    } else if (e.code === 'KeyP' && this.mode === 'driving') {
      this.toggleAutopilot()
    } else if (e.code === 'KeyH') {
      this.honkHorn()
    } else if (e.code === 'KeyL') {
      this.toggleHeadlights()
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
    if (this.paused || this.userPaused || this.mode !== 'driving') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    this.audio.unlock()
    const now = performance.now()
    const isDoublePress = now - this.lastPointerTapTime < 340
    this.lastPointerTapTime = now

    this.pointerActive = true
    this.pointerId = e.pointerId
    this.pointerStartX = e.clientX
    this.pointerStartY = e.clientY
    this.pointerLastX = e.clientX
    this.pointerTargetX = this.truckX
    this.pointerDownTime = now
    this.pointerDragged = false
    this.pointerDoubleBoost = isDoublePress
    this.pointerBraking = false

    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch {
      // ignore if capture is unavailable
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive || e.pointerId !== this.pointerId) return
    if (this.mode !== 'driving') {
      this.resetPointerState()
      return
    }
    const dxTotal = e.clientX - this.pointerStartX
    const dyTotal = e.clientY - this.pointerStartY
    const dxStep = e.clientX - this.pointerLastX
    this.pointerLastX = e.clientX

    if (Math.abs(dxTotal) > 10) {
      this.pointerDragged = true
    }

    const spanPx = Math.max(300, Math.min(window.innerWidth, 920))
    const worldPerPx = 15.5 / spanPx
    this.pointerTargetX = THREE.MathUtils.clamp(this.pointerTargetX + dxStep * worldPerPx, -5.0, DEPOT_BAY_X + 0.35)

    // Pulling down while holding engages brake even during slight steering (unless in double-hold turbo)
    this.pointerBraking = !this.pointerDoubleBoost && dyTotal > 32
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive || e.pointerId !== this.pointerId) return
    this.resetPointerState()
  }

  private resetPointerState(): void {
    this.pointerActive = false
    this.pointerId = -1
    this.pointerDragged = false
    this.pointerDoubleBoost = false
    this.pointerBraking = false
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
