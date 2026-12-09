import * as THREE from 'three'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import { AssetLibrary, TRAFFIC_CAR_KEYS, type ModelKey } from './AssetLibrary'
import { AudioFX } from './AudioFX'
import { DEPOT_BAY_X, DepotBay } from './DepotBay'
import { HIGHWAY_STOPS, ROUTE_LOOP_LENGTH, type HighwayStop } from './stops'
import { createGoldenHourSkyDome, createHighwayAsphaltTexture } from './textures'
import { TruckRig } from './TruckRig'

const LANE_X = [-4.2, 0, 4.2] as const

export type GameMode = 'driving' | 'docking' | 'unloading' | 'drawer' | 'exiting' | 'crashed'

interface TrafficCar {
  group: THREE.Group
  wheels: THREE.Object3D[]
  lane: number
  baseSpeed: number
  speed: number
  halfW: number
  halfL: number
  passedByPlayer: boolean
}

interface DeployToken {
  mesh: THREE.Mesh
  collected: boolean
  lane: number
}

interface SparkParticle {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  life: number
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
  deliveredCount: number
  deliveredIds: string[]
  nearestStop: HighwayStop | null
  nearestDistance: number
  nextStop: HighwayStop
  nextStopDistance: number
  mode: GameMode
  autopilot: boolean
  boosting: boolean
  muted: boolean
}

export interface HighwayCallbacks {
  onLoadProgress: (ratio: number) => void
  onReady: () => void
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

export class HighwayGame {
  private readonly container: HTMLElement
  private readonly callbacks: HighwayCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly assets = new AssetLibrary()
  private readonly audio = new AudioFX()

  private sunLight!: THREE.DirectionalLight
  private skyDome!: THREE.Mesh
  private truck!: TruckRig
  private readonly depots: DepotBay[] = []

  // Pooled highway & coastal sunset scenery
  private readonly roadChunks: THREE.Mesh[] = []
  private readonly sceneryChunks: THREE.Group[] = []
  private readonly windmillBlades: THREE.Object3D[] = []
  private readonly traffic: TrafficCar[] = []
  private readonly tokens: DeployToken[] = []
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
  private shakeTime = 0
  private autopilot = false
  private activeDepot: DepotBay | null = null
  private lastDockedStopId: string | null = null
  private dockCooldown = 0
  private dockTargetZ = 0
  private dockFast = false
  private exitTargetZ = 0

  // Camera state
  private readonly camPos = new THREE.Vector3(0, 8.2, 2)
  private readonly camLook = new THREE.Vector3(0, 2.2, -32)

  // Input state
  private readonly keys = new Set<string>()
  private touchSteer = 0
  private touchBoost = false
  private touchBrake = false

  // Loop & housekeeping
  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudEmitTimer = 0
  private disposed = false

  constructor(container: HTMLElement, callbacks: HighwayCallbacks) {
    this.container = container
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
      540,
    )

    this.setupGoldenHourAtmosphere()
    this.bindEvents()
    void this.bootstrap()
  }

  private setupGoldenHourAtmosphere(): void {
    this.scene.fog = new THREE.FogExp2('#df8b5c', 0.0042)
    this.scene.background = new THREE.Color('#df8b5c')

    this.skyDome = createGoldenHourSkyDome()
    this.scene.add(this.skyDome)

    const hemi = new THREE.HemisphereLight('#ffe0b2', '#52344c', 1.15)
    this.scene.add(hemi)

    this.sunLight = new THREE.DirectionalLight('#ffbe73', 2.5)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.camera.near = 5
    this.sunLight.shadow.camera.far = 180
    const d = 48
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    const rim = new THREE.DirectionalLight('#a5b4fc', 0.5)
    rim.position.set(25, 18, 35)
    this.scene.add(rim)
  }

  private async bootstrap(): Promise<void> {
    await this.assets.loadAll((ratio) => {
      if (!this.disposed) this.callbacks.onLoadProgress(ratio)
    })
    if (this.disposed) return

    this.buildHighwayWorld()
    this.buildDepots()
    this.buildTruck()
    this.buildTrafficPool()
    this.buildTokenPool()
    this.buildSparkPool()

    this.callbacks.onReady()
    this.lastTime = performance.now()
    this.tick(this.lastTime)
  }

  private buildHighwayWorld(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(520, ROUTE_LOOP_LENGTH + 700),
      new THREE.MeshStandardMaterial({ color: '#8f5a4a', roughness: 0.96 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(0, -0.18, -ROUTE_LOOP_LENGTH / 2)
    ground.receiveShadow = true
    this.scene.add(ground)

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(240, ROUTE_LOOP_LENGTH + 700),
      new THREE.MeshStandardMaterial({
        color: '#b85e54',
        emissive: '#6e2d2c',
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.65,
      }),
    )
    ocean.rotation.x = -Math.PI / 2
    ocean.position.set(-158, -0.12, -ROUTE_LOOP_LENGTH / 2)
    this.scene.add(ocean)

    const asphaltTex = createHighwayAsphaltTexture()
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.82,
      metalness: 0.06,
    })
    const roadGeo = new THREE.PlaneGeometry(16.4, 40)
    for (let i = 0; i < 14; i++) {
      const chunk = new THREE.Mesh(roadGeo, roadMat)
      chunk.rotation.x = -Math.PI / 2
      chunk.position.set(0, 0.01, 40 - i * 40)
      chunk.receiveShadow = true
      this.scene.add(chunk)
      this.roadChunks.push(chunk)
    }

    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a3',
      emissive: '#ffae3d',
      emissiveIntensity: 3.0,
    })
    const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.45 })
    const palmKeys: ModelKey[] = ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palmShort', 'tree_oak']
    const rockKeys: ModelKey[] = ['rock_largeA', 'rock_largeB']

    for (let i = 0; i < 12; i++) {
      const chunk = new THREE.Group()
      chunk.position.set(0, 0, 40 - i * 40)

      const leftLamp = this.assets.clone('light-curved', { targetHeight: 7.4 })
      leftLamp.position.set(-9.1, 0, 0)
      leftLamp.rotation.y = Math.PI / 2
      chunk.add(leftLamp)

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lampBulbMat)
      bulb.position.set(-7.6, 7.05, 0)
      chunk.add(bulb)

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 39.6), railMat)
      rail.position.set(-8.65, 0.55, 0)
      rail.castShadow = true
      chunk.add(rail)

      for (let p = 0; p < 3; p++) {
        const pk = palmKeys[(i * 3 + p) % palmKeys.length]
        const palm = this.assets.clone(pk, { targetHeight: pk === 'tree_oak' ? 6.2 : 8.5 + (p % 2) * 2.2 })
        palm.position.set(-13.5 - p * 5.2 - (i % 2) * 2.5, 0, -14 + p * 13)
        palm.rotation.y = (i * 1.3 + p * 2.1) % (Math.PI * 2)
        chunk.add(palm)
      }

      const rock = this.assets.clone(rockKeys[i % rockKeys.length], { targetHeight: 2.2 + (i % 3) * 0.6 })
      rock.position.set(-22 - (i % 3) * 4, 0, i % 2 === 0 ? -8 : 10)
      rock.rotation.y = i * 0.9
      chunk.add(rock)

      if (i % 3 === 0) {
        const mill = this.assets.clone('windmill', { targetHeight: 24 })
        mill.position.set(-48 - (i % 2) * 14, 0, -6)
        mill.rotation.y = Math.PI * 0.35
        chunk.add(mill)
        this.windmillBlades.push(mill)
      }

      const farRightTree = this.assets.clone(palmKeys[(i + 1) % palmKeys.length], { targetHeight: 9.5 })
      farRightTree.position.set(46 + (i % 3) * 5, 0, -8 + (i % 2) * 16)
      farRightTree.rotation.y = i * 1.7
      chunk.add(farRightTree)

      this.scene.add(chunk)
      this.sceneryChunks.push(chunk)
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

      const tailZ = isDelivery ? 2.45 : 2.02
      for (const side of [-0.62, 0.62]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), tailMat)
        tail.position.set(side, 0.68, tailZ)
        wrapper.add(tail)
      }

      const wheels: THREE.Object3D[] = []
      model.traverse((obj) => {
        if (obj.name.toLowerCase().includes('wheel')) wheels.push(obj)
      })

      const lane = i % 3
      const z = this.truckZ - 82 - i * 40
      const baseSpeed = 13 + (i % 3) * 2.6
      wrapper.position.set(LANE_X[lane], 0, z)
      this.scene.add(wrapper)

      this.traffic.push({
        group: wrapper,
        wheels,
        lane,
        baseSpeed,
        speed: baseSpeed,
        halfW: 1.0,
        halfL: isDelivery ? 2.55 : 2.15,
        passedByPlayer: false,
      })
    }
  }

  private buildTokenPool(): void {
    const geo = new THREE.OctahedronGeometry(0.68, 0)
    const mat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.6,
      metalness: 0.45,
      roughness: 0.2,
    })

    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(geo, mat)
      const lane = (i * 2 + 1) % 3
      mesh.position.set(LANE_X[lane], 1.35, this.truckZ - 55 - i * 44)
      mesh.castShadow = true
      this.scene.add(mesh)
      this.tokens.push({ mesh, collected: false, lane })
    }
  }

  private buildSparkPool(): void {
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22)
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047' })
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 })
    }
  }

  private spawnSparks(x: number, y: number, z: number, count = 16): void {
    let spawned = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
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

  applyTelemetry(telemetry: EcosystemTelemetry | null): void {
    if (!telemetry) return
    for (const bay of this.depots) {
      const sid = bay.stop.statusId
      if (!sid) continue
      const svc = telemetry.services[sid]
      if (svc) bay.setTelemetryColor(statusColorHex(svc.status))
    }
  }

  toggleAutopilot(): boolean {
    this.autopilot = !this.autopilot
    this.callbacks.onEventToast(
      this.autopilot ? 'AUTO-PILOT ENGAGED · ADAPTIVE CRUISE & AVOIDANCE' : 'MANUAL DRIVING · A/D TO STEER',
      'gold',
    )
    return this.autopilot
  }

  toggleMute(): boolean {
    this.audio.muted = !this.audio.muted
    return this.audio.muted
  }

  setTouchInput(steer: number, boost: boolean, brake: boolean): void {
    this.touchSteer = steer
    this.touchBoost = boost
    this.touchBrake = brake
  }

  /**
   * Restarts cleanly after a Game Over crash.
   */
  retryRun(): void {
    if (this.activeDepot) {
      this.activeDepot.cancelActiveUnload()
      this.activeDepot = null
    }
    this.score = 0
    this.combo = 1
    this.bestCombo = 1
    this.comboTimer = 0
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

  /**
   * Instant recruiter Fast-Forward to any depot (works from driving, drawer, or even crashed!).
   */
  fastForwardToStop(stopId: string): void {
    const bay = this.depots.find((d) => d.stop.id === stopId)
    if (!bay) return

    if (this.activeDepot) {
      this.activeDepot.cancelActiveUnload()
    }
    this.activeDepot = bay
    this.lastDockedStopId = bay.stop.id
    this.dockCooldown = 0
    this.dockFast = true
    this.truck.resetPose()
    this.truck.loadContainerForStop(bay.stop)
    this.truckX = 4.6
    this.truckZ = bay.stop.z + 24
    this.speed = 24
    this.lateralVel = 0
    this.dockTargetZ = bay.stop.z - 2.4
    this.mode = 'docking'
    this.repositionWorldAroundTruck()
    this.callbacks.onEventToast(`FAST-FORWARD → BAY ${bay.stop.index} · ${bay.stop.shortLabel.toUpperCase()}`, 'gold')
  }

  dockNearestStop(): boolean {
    if (this.mode !== 'driving' || this.dockCooldown > 0) return false
    const { bay, dist } = this.findNearestBay()
    if (!bay || dist > 68) return false
    if (bay.stop.id === this.lastDockedStopId && dist < 42) return false
    this.beginDocking(bay, false)
    return true
  }

  private beginDocking(bay: DepotBay, fast: boolean): void {
    if (this.activeDepot && this.activeDepot !== bay) {
      this.activeDepot.cancelActiveUnload()
    }
    this.activeDepot = bay
    this.lastDockedStopId = bay.stop.id
    this.dockFast = fast
    this.dockTargetZ = bay.stop.z - 2.4
    this.truck.loadContainerForStop(bay.stop)
    this.mode = 'docking'
  }

  /**
   * Cleanly merges the semi-truck OUT of the depot bay back onto the 3-lane highway,
   * eliminating the re-docking loop, duplicate containers, and speedometer glitches.
   */
  resumeHighway(): void {
    if (this.mode === 'crashed') {
      this.retryRun()
      return
    }
    if (this.mode === 'driving' || this.mode === 'exiting') return

    const departingBay = this.activeDepot
    if (departingBay) {
      // If user closed drawer mid-unload, cancel crane cleanly so no orphaned container remains
      departingBay.cancelActiveUnload()
      this.lastDockedStopId = departingBay.stop.id
      this.exitTargetZ = departingBay.stop.z - 38
    } else {
      this.exitTargetZ = this.truckZ - 34
    }

    this.activeDepot = null
    this.dockCooldown = 3.8
    this.speed = 14
    this.lateralVel = 0

    // Load the NEXT upcoming stop's container strictly ahead of the exiting bay
    const nextStop = this.getNextUpcomingStop(36)
    this.truck.loadContainerForStop(nextStop)

    // Clear any traffic cars near the merge ramp so pulling back onto the highway is always safe!
    for (const car of this.traffic) {
      if (Math.abs(car.group.position.z - this.truckZ) < 68) {
        this.respawnTrafficCar(car)
      }
    }

    this.mode = 'exiting'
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

  private getNextUpcomingStop(minAhead = 20): HighwayStop {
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
      this.sceneryChunks[i].position.z = baseZ + 80 - i * 40
    }
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i]
      car.lane = i % 3
      car.speed = car.baseSpeed
      car.group.position.set(LANE_X[car.lane], 0, this.truckZ - 85 - i * 40)
      car.passedByPlayer = false
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.tick)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    if (this.dockCooldown > 0) this.dockCooldown = Math.max(0, this.dockCooldown - dt)
    if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) this.combo = 1
    }
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt)

    if (this.mode === 'driving') {
      this.updateDriving(dt)
    } else if (this.mode === 'docking') {
      this.updateDocking(dt)
    } else if (this.mode === 'exiting') {
      this.updateExiting(dt)
    } else {
      // Unloading, drawer, or crashed: stationary truck (speed = 0 cleanly!)
      this.speed = 0
      this.lateralVel = 0
      this.truck.update(dt, 0, 0, true, false, this.elapsed)
    }

    this.updatePooledCorridor()
    this.updateTraffic(dt)
    this.updateTokens(dt)
    this.updateSparks(dt)
    for (const bay of this.depots) bay.update(dt, this.elapsed)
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

  private updateDriving(dt: number): void {
    let manualSteer = this.touchSteer
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) manualSteer -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) manualSteer += 1

    const accelPressed = this.keys.has('KeyW') || this.keys.has('ArrowUp')
    const brakePressed = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake
    const boostPressed =
      this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost

    if (Math.abs(manualSteer) > 0.1 && this.autopilot) {
      this.autopilot = false
    }

    let steerInput = manualSteer
    let targetSpeed = 26
    let autoBraking = false

    if (this.autopilot) {
      const plan = this.computeAutopilotPlan()
      steerInput = plan.steer
      targetSpeed = plan.targetSpeed
      autoBraking = plan.braking
    } else {
      if (boostPressed) targetSpeed = 42
      else if (accelPressed) targetSpeed = 34
      else if (brakePressed) targetSpeed = 11
    }

    const isBraking = brakePressed || autoBraking
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * (isBraking ? 6.0 : 3.2)))

    // Clear lastDockedStopId once well past that depot
    const { bay: nearBay, dist: nearDist } = this.findNearestBay()
    if (this.lastDockedStopId && (!nearBay || nearBay.stop.id !== this.lastDockedStopId || nearDist > 48)) {
      this.lastDockedStopId = null
    }

    const canEnterBay =
      this.dockCooldown <= 0 &&
      nearBay !== null &&
      nearDist < 30 &&
      nearBay.stop.id !== this.lastDockedStopId
    const maxRightX = canEnterBay ? DEPOT_BAY_X + 0.3 : 5.15

    const desiredLatVel = steerInput * (boostPressed ? 14.0 : 12.2)
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, desiredLatVel, Math.min(1, dt * 13))
    this.truckX = THREE.MathUtils.clamp(this.truckX + this.lateralVel * dt, -5.15, maxRightX)
    this.truckZ -= this.speed * dt

    if (this.truckZ < -ROUTE_LOOP_LENGTH) {
      this.truckZ += ROUTE_LOOP_LENGTH
      this.lastDockedStopId = null
      this.repositionWorldAroundTruck()
      this.callbacks.onEventToast('HIGHWAY LOOP COMPLETED · NEW FREIGHT RUN!', 'emerald')
    }

    // Ensure truck carries the next upcoming stop's container
    const nextStop = this.getNextUpcomingStop(24)
    this.truck.loadContainerForStop(nextStop)

    // Auto-dock ONLY when player steers deliberately into an eligible pull-in bay!
    if (canEnterBay && nearBay && nearDist < 17 && this.truckX > 7.6) {
      this.beginDocking(nearBay, false)
    }

    this.score += this.speed * dt * 0.85

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.update(dt, this.speed, this.lateralVel, isBraking, boostPressed && !this.autopilot, this.elapsed)
  }

  /**
   * Smart Auto-Pilot with full tractor+trailer side-clearance checking,
   * intermediate lane checking, and adaptive cruise emergency braking.
   */
  private computeAutopilotPlan(): { steer: number; targetSpeed: number; braking: boolean } {
    const currentLane = this.truckX < -2.1 ? 0 : this.truckX > 2.1 ? 2 : 1

    const isLaneSideSafe = (lane: number): boolean => {
      for (const car of this.traffic) {
        if (car.lane !== lane) continue
        // relZ > 0 means car is AHEAD of truck; relZ < 0 means car is BEHIND truck
        const relZ = this.truckZ - car.group.position.z
        // Cover full semi-truck cab (-4.7m) + trailer (+6.0m) + generous buffer!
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

    // Only look to switch lanes if current lane has a car within 56m ahead
    if (curClear.dist < 56) {
      let bestScore = curClear.dist
      for (const lane of [0, 1, 2]) {
        if (lane === currentLane) continue
        if (!isLaneSideSafe(lane)) continue
        // Never cross middle lane (1) if middle lane is currently side-blocked!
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

    // Adaptive cruise / emergency braking if trapped behind a slower car
    let targetSpeed = 28
    let braking = false
    if (chosenLane === currentLane && curClear.dist < 38) {
      targetSpeed = Math.max(8, curClear.leadSpeed - 2.5)
      braking = true
    } else if (chosenLane !== currentLane && curClear.dist < 24) {
      targetSpeed = Math.max(10, curClear.leadSpeed - 1.5)
      braking = true
    }

    return { steer, targetSpeed, braking }
  }

  /**
   * Smoothly drives the semi-truck diagonally out of the depot pull-in bay
   * back onto the right lane of the highway (x = +4.2), completely preventing re-dock loops!
   */
  private updateExiting(dt: number): void {
    const targetLaneX = LANE_X[2] // Right lane (+4.2)
    this.speed = THREE.MathUtils.lerp(this.speed, 25, Math.min(1, dt * 3.8))
    const prevX = this.truckX
    this.truckX = THREE.MathUtils.lerp(this.truckX, targetLaneX, Math.min(1, dt * 3.4))
    this.truckZ -= this.speed * dt
    this.lateralVel = (this.truckX - prevX) / Math.max(dt, 0.001)

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.update(dt, this.speed, this.lateralVel, false, false, this.elapsed)

    if (Math.abs(this.truckX - targetLaneX) < 0.45 && this.truckZ <= this.exitTargetZ) {
      this.truckX = targetLaneX
      this.mode = 'driving'
    }
  }

  private updateDocking(dt: number): void {
    if (!this.activeDepot) {
      this.mode = 'driving'
      return
    }

    const dx = DEPOT_BAY_X - this.truckX
    const dz = this.dockTargetZ - this.truckZ
    const factor = this.dockFast ? 5.6 : 4.2

    const prevX = this.truckX
    const prevZ = this.truckZ
    this.truckX = THREE.MathUtils.lerp(this.truckX, DEPOT_BAY_X, Math.min(1, dt * factor))
    this.truckZ = THREE.MathUtils.lerp(this.truckZ, this.dockTargetZ, Math.min(1, dt * factor))
    const latVel = (this.truckX - prevX) / Math.max(dt, 0.001)
    const fwdSpeed = Math.min(28, Math.abs(prevZ - this.truckZ) / Math.max(dt, 0.001))
    this.speed = fwdSpeed

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.update(dt, fwdSpeed, latVel * 0.45, true, false, this.elapsed)

    if (Math.hypot(dx, dz) < 0.45) {
      this.truckX = DEPOT_BAY_X
      this.truckZ = this.dockTargetZ
      this.speed = 0
      this.lateralVel = 0
      this.truck.group.position.set(this.truckX, 0, this.truckZ)
      this.mode = 'unloading'

      const bay = this.activeDepot
      const detached = this.truck.detachActiveContainer()
      this.audio.playCraneUnload()
      this.callbacks.onEventToast(`GANTRY CRANE UNLOADING · ${bay.stop.code}`, 'emerald')

      if (detached) {
        bay.startUnload(detached, this.dockFast, () => {
          this.score += 300
          this.spawnSparks(19.2, 0.6, bay.stop.z, 14)
          this.mode = 'drawer'
          this.callbacks.onStopUnloaded(bay.stop)
        })
      } else {
        this.mode = 'drawer'
        this.callbacks.onStopUnloaded(bay.stop)
      }
    }
  }

  private updatePooledCorridor(): void {
    const chunkLen = 40
    const roadSpan = this.roadChunks.length * chunkLen
    for (const r of this.roadChunks) {
      if (r.position.z > this.truckZ + 90) r.position.z -= roadSpan
      else if (r.position.z < this.truckZ - roadSpan + 90) r.position.z += roadSpan
    }

    const scenerySpan = this.sceneryChunks.length * chunkLen
    for (const s of this.sceneryChunks) {
      if (s.position.z > this.truckZ + 90) s.position.z -= scenerySpan
      else if (s.position.z < this.truckZ - scenerySpan + 90) s.position.z += scenerySpan
    }
  }

  private updateTraffic(dt: number): void {
    // 1. Lane-following AI so NPC cars NEVER clip through each other!
    for (const car of this.traffic) {
      let desiredSpeed = this.mode === 'crashed' ? 0 : car.baseSpeed
      let closestLeadGap = Infinity
      let closestLeadSpeed = car.baseSpeed

      for (const other of this.traffic) {
        if (other === car || other.lane !== car.lane) continue
        // Car ahead has smaller Z (since driving toward -Z)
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

      // Hard physical separation in same lane (zero overlap guaranteed!)
      if (closestLeadGap < 10.5) {
        car.group.position.z += (10.5 - closestLeadGap) * 0.5
      }

      for (const w of car.wheels) {
        w.rotation.x += car.speed * dt * 1.35
      }

      const relZ = this.truckZ - car.group.position.z
      if (this.mode !== 'crashed' && (relZ < -36 || relZ > 330)) {
        this.respawnTrafficCar(car)
        continue
      }

      if (this.mode !== 'driving') continue

      // 2. Exact Dual-Box Collision: Tractor Cab + Articulated Trailer vs NPC Car!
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

      // 3. Clean Near-Miss Overtake Bonus
      const dx = Math.abs(this.truckX - carX)
      if (!car.passedByPlayer && this.truckZ < carZ - 5.2 && dx < 5.3 && dx >= 2.2) {
        car.passedByPlayer = true
        this.combo = Math.min(8, this.combo + 1)
        this.bestCombo = Math.max(this.bestCombo, this.combo)
        this.comboTimer = 5.5
        const pts = 150 * this.combo
        this.score += pts
        this.audio.playNearMiss(this.combo)
        this.callbacks.onEventToast(`NEAR MISS! +${pts}  (×${this.combo})`, 'gold')
      }
    }
  }

  private triggerCrash(car: TrafficCar): void {
    this.mode = 'crashed'
    this.autopilot = false
    this.speed = 0
    this.lateralVel = 0
    this.shakeTime = 0.55
    this.audio.playBump()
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

    // Guarantee: never spawn within 28m of another car in the same lane AND always leave >= 1 lane clear!
    const blockedLanes = new Set<number>()
    const crowdedNearZ = new Set<number>()

    for (const other of this.traffic) {
      if (other === car) continue
      const dz = Math.abs(other.group.position.z - spawnZ)
      if (dz < 28) blockedLanes.add(other.lane)
      if (dz < 34) crowdedNearZ.add(other.lane)
    }

    let candidates = [0, 1, 2].filter((l) => !blockedLanes.has(l))
    // If picking a lane would create a 3-lane wall, push spawnZ further forward!
    if (candidates.length === 0 || (crowdedNearZ.size >= 2 && candidates.length === 1)) {
      const safeLane = Math.floor(Math.random() * 3)
      car.lane = safeLane
      car.baseSpeed = 12.5 + Math.random() * 7.5
      car.speed = car.baseSpeed
      car.group.position.set(LANE_X[safeLane], 0, spawnZ - 48)
      car.passedByPlayer = false
      return
    }

    const chosenLane = candidates[Math.floor(Math.random() * candidates.length)]
    car.lane = chosenLane
    car.baseSpeed = 12.5 + Math.random() * 7.5
    car.speed = car.baseSpeed
    car.group.position.set(LANE_X[chosenLane], 0, spawnZ)
    car.passedByPlayer = false
  }

  private updateTokens(dt: number): void {
    for (const tok of this.tokens) {
      tok.mesh.rotation.y += dt * 2.4
      tok.mesh.position.y = 1.35 + Math.sin(this.elapsed * 3.5 + tok.mesh.position.z * 0.1) * 0.25

      if (!tok.collected && this.mode === 'driving') {
        const dx = Math.abs(this.truckX - tok.mesh.position.x)
        const dz = Math.abs(this.truckZ - tok.mesh.position.z)
        if (dx < 2.25 && dz < 4.8) {
          tok.collected = true
          tok.mesh.visible = false
          const pts = 100 * this.combo
          this.score += pts
          this.audio.playToken()
          this.spawnSparks(tok.mesh.position.x, 1.4, tok.mesh.position.z, 10)
          this.callbacks.onEventToast(`DEPLOY TOKEN +${pts}`, 'emerald')
        }
      }

      if (tok.mesh.position.z > this.truckZ + 22) {
        tok.lane = Math.floor(Math.random() * 3)
        tok.mesh.position.set(LANE_X[tok.lane], 1.35, this.truckZ - 190 - Math.random() * 110)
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

    if ((this.mode === 'unloading' || this.mode === 'drawer') && this.activeDepot) {
      const stopZ = this.activeDepot.stop.z
      desiredPos.set(3.0, 7.6, stopZ + 17.5)
      desiredLook.set(17.0, 3.2, stopZ - 0.5)
    } else if (this.mode === 'docking' && this.activeDepot) {
      desiredPos.set(this.truckX - 5.5, 7.2, this.truckZ + 17.5)
      desiredLook.set(15.2, 2.8, this.activeDepot.stop.z)
    } else if (this.mode === 'crashed') {
      desiredPos.set(this.truckX + 7.5, 6.2, this.truckZ + 12.5)
      desiredLook.set(this.truckX, 1.8, this.truckZ - 1.5)
    } else {
      const boostFactor = Math.max(0, (this.speed - 28) / 14)
      desiredPos.set(this.truckX * 0.72, 6.9 + boostFactor * 0.6, this.truckZ + 15.8 + boostFactor * 2.2)
      desiredLook.set(this.truckX * 0.45, 2.35, this.truckZ - 26)
    }

    const smooth = Math.min(1, dt * (this.mode === 'driving' || this.mode === 'exiting' ? 5.5 : 3.6))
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
    this.skyDome.position.set(0, 0, this.truckZ)
    this.sunLight.position.set(this.truckX - 24, 24, this.truckZ - 75)
    this.sunLight.target.position.set(this.truckX, 0, this.truckZ - 16)
    this.sunLight.target.updateMatrixWorld()
  }

  private emitHud(): void {
    const { bay: nearestBay, dist: nearestDistance } = this.findNearestBay()
    const nextStop = this.getNextUpcomingStop(24)
    const nextStopDistance = Math.max(0, Math.round(this.truckZ - nextStop.z))
    const deliveredIds = this.depots.filter((d) => d.delivered).map((d) => d.stop.id)
    const eligibleNear =
      this.dockCooldown <= 0 &&
      nearestBay !== null &&
      nearestDistance < 68 &&
      nearestBay.stop.id !== this.lastDockedStopId

    const rawKmh =
      this.mode === 'driving' || this.mode === 'exiting' || this.mode === 'docking'
        ? Math.round(THREE.MathUtils.clamp(this.speed * 3.1, 0, 155))
        : 0

    this.callbacks.onHudUpdate({
      speedKmh: rawKmh,
      score: Math.round(this.score),
      combo: this.combo,
      deliveredCount: deliveredIds.length,
      deliveredIds,
      nearestStop: eligibleNear ? nearestBay!.stop : null,
      nearestDistance: Math.round(nearestDistance),
      nextStop,
      nextStopDistance,
      mode: this.mode,
      autopilot: this.autopilot,
      boosting: this.mode === 'driving' && this.speed > 35,
      muted: this.audio.muted,
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.mode === 'driving' || this.mode === 'crashed') e.preventDefault()
    }
    this.keys.add(e.code)

    if ((e.code === 'KeyE' || e.code === 'Enter') && this.mode === 'driving') {
      this.dockNearestStop()
    } else if (e.code === 'KeyP' && this.mode === 'driving') {
      this.toggleAutopilot()
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code)
  }

  private readonly onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth
    const h = Math.max(1, this.container.clientHeight || window.innerHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('resize', this.onResize)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('resize', this.onResize)
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
