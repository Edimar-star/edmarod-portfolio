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

interface TrafficCar {
  group: THREE.Group
  wheels: THREE.Object3D[]
  lane: number
  speed: number
  passedByPlayer: boolean
  bumpedCooldown: number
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
  mode: 'driving' | 'docking' | 'unloading' | 'drawer'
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
  private mode: 'driving' | 'docking' | 'unloading' | 'drawer' = 'driving'
  private truckX = 0
  private truckZ = -20
  private lateralVel = 0
  private speed = 26
  private score = 0
  private combo = 1
  private comboTimer = 0
  private shakeTime = 0
  private autopilot = false
  private activeDepot: DepotBay | null = null
  private dockTargetZ = 0
  private dockFast = false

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
    this.renderer.toneMappingExposure = 1.12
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
    // Warm golden-amber sunset haze blending distant palms & hills smoothly
    this.scene.fog = new THREE.FogExp2('#df8b5c', 0.0044)
    this.scene.background = new THREE.Color('#df8b5c')

    this.skyDome = createGoldenHourSkyDome()
    this.scene.add(this.skyDome)

    // Warm sunset sky + twilight violet ground bounce
    const hemi = new THREE.HemisphereLight('#ffd49e', '#4d3048', 1.08)
    this.scene.add(hemi)

    // Low molten-gold directional sunset sun casting dramatic long shadows
    this.sunLight = new THREE.DirectionalLight('#ffb76b', 2.55)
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

    // Subtle cool twilight rim fill from behind-right so dark truck surfaces read crisply
    const rim = new THREE.DirectionalLight('#9aa6ff', 0.45)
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
    // Broad warm golden-sand coastal plain stretching out from the highway
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(520, ROUTE_LOOP_LENGTH + 700),
      new THREE.MeshStandardMaterial({ color: '#8f5a4a', roughness: 0.96 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(0, -0.18, -ROUTE_LOOP_LENGTH / 2)
    ground.receiveShadow = true
    this.scene.add(ground)

    // Shimmering golden-sunset ocean strip on the far left (-X = Caribbean coast!)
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

    // Pooled 3-lane highway asphalt segments (each 40m long × 14 chunks = 560m rolling carpet)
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

    // Pooled scenic roadside chunks (each 40m long × 12 chunks = 480m rolling corridor)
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

      // Left curved highway streetlight + glowing warm sunset bulb
      const leftLamp = this.assets.clone('light-curved', { targetHeight: 7.4 })
      leftLamp.position.set(-9.1, 0, 0)
      leftLamp.rotation.y = Math.PI / 2
      chunk.add(leftLamp)

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lampBulbMat)
      bulb.position.set(-7.6, 7.05, 0)
      chunk.add(bulb)

      // Left highway steel guardrail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 39.6), railMat)
      rail.position.set(-8.65, 0.55, 0)
      rail.castShadow = true
      chunk.add(rail)

      // Caribbean coastal palms & rocks on the left (-X) facing the golden sunset ocean
      for (let p = 0; p < 3; p++) {
        const pk = palmKeys[(i * 3 + p) % palmKeys.length]
        const palm = this.assets.clone(pk, { targetHeight: pk === 'tree_oak' ? 6.2 : 8.5 + (p % 2) * 2.2 })
        palm.position.set(-13.5 - p * 5.2 - (i % 2) * 2.5, 0, -14 + p * 13)
        palm.rotation.y = (i * 1.3 + p * 2.1) % (Math.PI * 2)
        chunk.add(palm)
      }

      const rock = this.assets.clone(rockKeys[i % rockKeys.length], { targetHeight: 2.2 + (i % 3) * 0.6 })
      rock.position.set(-22 - (i % 3) * 4, 0, (i % 2 === 0 ? -8 : 10))
      rock.rotation.y = i * 0.9
      chunk.add(rock)

      // Far-left silhouette wind turbines every 3 chunks (golden-hour coastal skyline!)
      if (i % 3 === 0) {
        const mill = this.assets.clone('windmill', { targetHeight: 24 })
        mill.position.set(-48 - (i % 2) * 14, 0, -6)
        mill.rotation.y = Math.PI * 0.35
        chunk.add(mill)
        this.windmillBlades.push(mill)
      }

      // Far-right palms/oaks well behind depots (+46m to +65m) so they never block depot bays!
      const farRightTree = this.assets.clone(palmKeys[(i + 1) % palmKeys.length], { targetHeight: 9.5 })
      farRightTree.position.set(44 + (i % 3) * 5, 0, -8 + (i % 2) * 16)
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
      const targetH = key === 'delivery' ? 2.5 : key === 'van' || key === 'suv' ? 1.95 : 1.55
      const model = this.assets.clone(key, { targetHeight: targetH })
      // Rotate PI so Kenney vehicles drive forward along -Z
      model.rotation.y = Math.PI
      wrapper.add(model)

      // Glowing taillights so NPC cars pop warmly against golden-hour sunset
      for (const side of [-0.62, 0.62]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), tailMat)
        tail.position.set(side, 0.68, 2.05)
        wrapper.add(tail)
      }

      const wheels: THREE.Object3D[] = []
      model.traverse((obj) => {
        if (obj.name.toLowerCase().includes('wheel')) wheels.push(obj)
      })

      const lane = i % 3
      const z = this.truckZ - 65 - i * 36
      wrapper.position.set(LANE_X[lane], 0, z)
      this.scene.add(wrapper)

      this.traffic.push({
        group: wrapper,
        wheels,
        lane,
        speed: 12 + (i % 4) * 2.8,
        passedByPlayer: false,
        bumpedCooldown: 0,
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
      mesh.position.set(LANE_X[lane], 1.35, this.truckZ - 48 - i * 44)
      mesh.castShadow = true
      this.scene.add(mesh)
      this.tokens.push({ mesh, collected: false, lane })
    }
  }

  private buildSparkPool(): void {
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18)
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047' })
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 })
    }
  }

  private spawnSparks(x: number, y: number, z: number, count = 12): void {
    let spawned = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
      s.mesh.position.set(x, y, z)
      s.mesh.visible = true
      s.vx = (Math.random() - 0.5) * 14
      s.vy = 3 + Math.random() * 7
      s.vz = (Math.random() - 0.5) * 14
      s.life = 0.45 + Math.random() * 0.25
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
      if (svc) {
        bay.setTelemetryColor(statusColorHex(svc.status))
      }
    }
  }

  toggleAutopilot(): boolean {
    this.autopilot = !this.autopilot
    this.callbacks.onEventToast(
      this.autopilot ? 'AUTO-PILOT ENGAGED · DODGING TRAFFIC' : 'MANUAL DRIVING · A/D TO STEER',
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
   * Instant recruiter Fast-Forward: jumps the semi-truck right outside the chosen depot,
   * glides cleanly into its bay, unloads the container with the gantry crane, and opens the drawer.
   */
  fastForwardToStop(stopId: string): void {
    const bay = this.depots.find((d) => d.stop.id === stopId)
    if (!bay) return

    this.activeDepot = bay
    this.dockFast = true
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
    if (this.mode !== 'driving') return false
    const { bay, dist } = this.findNearestBay()
    if (!bay || dist > 70) return false
    this.beginDocking(bay, false)
    return true
  }

  private beginDocking(bay: DepotBay, fast: boolean): void {
    this.activeDepot = bay
    this.dockFast = fast
    this.dockTargetZ = bay.stop.z - 2.4
    this.truck.loadContainerForStop(bay.stop)
    this.mode = 'docking'
  }

  resumeHighway(): void {
    if (this.mode !== 'drawer' && this.mode !== 'unloading') return
    this.mode = 'driving'
    this.speed = 22
    // Load the next upcoming stop's container onto the flatbed!
    const nextStop = this.getNextUpcomingStop()
    this.truck.loadContainerForStop(nextStop)
    this.activeDepot = null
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

  private getNextUpcomingStop(): HighwayStop {
    // Find first stop ahead of truck (-Z is forward, so stop.z < truckZ)
    for (const stop of HIGHWAY_STOPS) {
      if (stop.z < this.truckZ - 14) return stop
    }
    return HIGHWAY_STOPS[0]
  }

  private repositionWorldAroundTruck(): void {
    // Re-center pooled road & scenery chunks immediately after a fast-forward teleport
    const baseZ = Math.floor(this.truckZ / 40) * 40
    for (let i = 0; i < this.roadChunks.length; i++) {
      this.roadChunks[i].position.z = baseZ + 120 - i * 40
    }
    for (let i = 0; i < this.sceneryChunks.length; i++) {
      this.sceneryChunks[i].position.z = baseZ + 80 - i * 40
    }
    // Keep traffic safely clear of the truck on teleport
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i]
      car.lane = i % 3
      car.group.position.set(LANE_X[car.lane], 0, this.truckZ - 75 - i * 38)
      car.passedByPlayer = false
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.tick)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) this.combo = 1
    }
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt)

    if (this.mode === 'driving') {
      this.updateDriving(dt)
    } else if (this.mode === 'docking') {
      this.updateDocking(dt)
    } else {
      // Unloading or reading drawer: gentle idle hum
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
    let steerInput = this.touchSteer
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput += 1

    const accelPressed = this.keys.has('KeyW') || this.keys.has('ArrowUp')
    const brakePressed = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake
    const boostPressed = this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost

    // If user manually steers while autopilot is on, disengage autopilot seamlessly
    if (Math.abs(steerInput) > 0.1 && this.autopilot) {
      this.autopilot = false
    }

    // Smart Auto-Pilot lane selection
    if (this.autopilot) {
      const bestLaneX = this.chooseAutopilotTargetX()
      const diff = bestLaneX - this.truckX
      steerInput = THREE.MathUtils.clamp(diff * 0.45, -1, 1)
    }

    // Target speed
    let targetSpeed = 26
    if (boostPressed) targetSpeed = 43
    else if (accelPressed) targetSpeed = 35
    else if (brakePressed) targetSpeed = 12

    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * (brakePressed ? 5.2 : 3.2)))

    // Check if player is near a depot bay so they can steer right into the pull-in bay (+X up to 12.2)!
    const { bay: nearBay, dist: nearDist } = this.findNearestBay()
    const insideBayCorridor = nearBay !== null && nearDist < 32
    const maxRightX = insideBayCorridor ? DEPOT_BAY_X + 0.3 : 5.4

    const desiredLatVel = steerInput * (boostPressed ? 13.5 : 11.2)
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, desiredLatVel, Math.min(1, dt * 11))
    this.truckX = THREE.MathUtils.clamp(this.truckX + this.lateralVel * dt, -5.4, maxRightX)
    this.truckZ -= this.speed * dt

    // Seamless highway route loop after passing all 9 depots (endless driving!)
    if (this.truckZ < -ROUTE_LOOP_LENGTH) {
      this.truckZ += ROUTE_LOOP_LENGTH
      this.repositionWorldAroundTruck()
      this.callbacks.onEventToast('HIGHWAY LOOP COMPLETED · NEW FREIGHT RUN!', 'emerald')
    }

    // Load next stop's container onto truck if truck currently carries nothing
    const nextStop = this.getNextUpcomingStop()
    this.truck.loadContainerForStop(nextStop)

    // Auto-dock if player physically steers into the right pull-in bay!
    if (nearBay && nearDist < 19 && this.truckX > 7.4) {
      this.beginDocking(nearBay, false)
    }

    // Passive cruising distance score
    this.score += this.speed * dt * 0.85

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.update(dt, this.speed, this.lateralVel, brakePressed, boostPressed, this.elapsed)
  }

  private chooseAutopilotTargetX(): number {
    // Score each of the 3 lanes based on nearest car ahead
    let bestLane = 1
    let bestClearance = -1
    for (let lane = 0; lane < 3; lane++) {
      let minDist = 120
      for (const car of this.traffic) {
        if (car.lane !== lane) continue
        const ahead = this.truckZ - car.group.position.z
        if (ahead > -9 && ahead < minDist) {
          minDist = ahead
        }
      }
      // Small preference for staying close to current lane to avoid jitter
      const stayBonus = Math.abs(LANE_X[lane] - this.truckX) < 2.2 ? 6 : 0
      if (minDist + stayBonus > bestClearance) {
        bestClearance = minDist + stayBonus
        bestLane = lane
      }
    }
    return LANE_X[bestLane]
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
    this.truckX = THREE.MathUtils.lerp(this.truckX, DEPOT_BAY_X, Math.min(1, dt * factor))
    this.truckZ = THREE.MathUtils.lerp(this.truckZ, this.dockTargetZ, Math.min(1, dt * factor))
    const latVel = (this.truckX - prevX) / Math.max(dt, 0.001)
    this.speed = Math.abs(dz) * factor

    this.truck.group.position.set(this.truckX, 0, this.truckZ)
    this.truck.update(dt, Math.min(20, this.speed), latVel * 0.5, true, false, this.elapsed)

    if (Math.hypot(dx, dz) < 0.45) {
      this.truckX = DEPOT_BAY_X
      this.truckZ = this.dockTargetZ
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
      if (r.position.z > this.truckZ + 90) {
        r.position.z -= roadSpan
      } else if (r.position.z < this.truckZ - roadSpan + 90) {
        r.position.z += roadSpan
      }
    }

    const scenerySpan = this.sceneryChunks.length * chunkLen
    for (const s of this.sceneryChunks) {
      if (s.position.z > this.truckZ + 90) {
        s.position.z -= scenerySpan
      } else if (s.position.z < this.truckZ - scenerySpan + 90) {
        s.position.z += scenerySpan
      }
    }
  }

  private updateTraffic(dt: number): void {
    for (const car of this.traffic) {
      car.group.position.z -= car.speed * dt
      if (car.bumpedCooldown > 0) car.bumpedCooldown -= dt

      // Spin NPC wheels
      for (const w of car.wheels) {
        w.rotation.x += car.speed * dt * 1.35
      }

      // Recycle cars that fall behind the truck or get too far ahead
      const relZ = this.truckZ - car.group.position.z
      if (relZ < -32 || relZ > 320) {
        this.respawnTrafficCar(car)
        continue
      }

      if (this.mode !== 'driving') continue

      // Collision & Near-Miss detection (only when truck is on the 3-lane highway)
      const dx = Math.abs(this.truckX - car.group.position.x)
      const dz = Math.abs(this.truckZ - car.group.position.z)

      if (dx < 2.05 && dz < 5.6 && car.bumpedCooldown <= 0) {
        // Soft arcade bump: sparks, gentle camera shake, push NPC aside (zero game-over frustration!)
        car.bumpedCooldown = 1.4
        this.speed = Math.max(12, this.speed * 0.62)
        this.combo = 1
        this.shakeTime = 0.28
        this.audio.playBump()
        this.spawnSparks(
          (this.truckX + car.group.position.x) / 2,
          1.1,
          (this.truckZ + car.group.position.z) / 2,
          14,
        )
        // Push car cleanly away laterally
        car.group.position.x += this.truckX < car.group.position.x ? 1.6 : -1.6
        this.callbacks.onEventToast('GLANCING BUMP · KEEP ROLLING!', 'coral')
      } else if (!car.passedByPlayer && this.truckZ < car.group.position.z - 4.5 && dx < 5.4 && dx >= 2.05) {
        // Clean overtake / Near Miss bonus!
        car.passedByPlayer = true
        this.combo = Math.min(8, this.combo + 1)
        this.comboTimer = 5.5
        const pts = 150 * this.combo
        this.score += pts
        this.audio.playNearMiss(this.combo)
        this.callbacks.onEventToast(`NEAR MISS! +${pts}  (×${this.combo})`, 'gold')
      }
    }
  }

  private respawnTrafficCar(car: TrafficCar): void {
    // Pick a lane that leaves safe weaving space (never block all 3 lanes at the same Z!)
    const spawnZ = this.truckZ - 175 - Math.random() * 115
    const busyLanes = new Set<number>()
    for (const other of this.traffic) {
      if (other === car) continue
      if (Math.abs(other.group.position.z - spawnZ) < 28) {
        busyLanes.add(other.lane)
      }
    }

    const candidates = [0, 1, 2].filter((l) => !busyLanes.has(l))
    const chosenLane =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : Math.floor(Math.random() * 3)

    car.lane = chosenLane
    car.group.position.set(LANE_X[chosenLane], 0, spawnZ)
    car.speed = 11.5 + Math.random() * 9.5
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
      // Dramatic 3/4 lateral cinematic golden-hour crane angle!
      const stopZ = this.activeDepot.stop.z
      desiredPos.set(3.2, 7.6, stopZ + 17.5)
      desiredLook.set(16.8, 3.2, stopZ - 0.5)
    } else if (this.mode === 'docking' && this.activeDepot) {
      desiredPos.set(this.truckX - 5.5, 7.2, this.truckZ + 17.5)
      desiredLook.set(15.2, 2.8, this.activeDepot.stop.z)
    } else {
      // Dynamic highway chase camera (pulls slightly wider on boost!)
      const boostFactor = Math.max(0, (this.speed - 28) / 15)
      desiredPos.set(this.truckX * 0.72, 6.9 + boostFactor * 0.6, this.truckZ + 15.8 + boostFactor * 2.2)
      desiredLook.set(this.truckX * 0.45, 2.35, this.truckZ - 26)
    }

    const smooth = Math.min(1, dt * (this.mode === 'driving' ? 5.5 : 3.6))
    this.camPos.lerp(desiredPos, smooth)
    this.camLook.lerp(desiredLook, smooth)

    // Subtle arcade impact shake
    let shakeX = 0
    let shakeY = 0
    if (this.shakeTime > 0) {
      const mag = this.shakeTime * 0.9
      shakeX = (Math.random() - 0.5) * mag
      shakeY = (Math.random() - 0.5) * mag
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z)
    this.camera.lookAt(this.camLook)
  }

  private updateLightingAndSky(): void {
    // Keep sunset sky dome & directional shadow frustum centered around the truck
    this.skyDome.position.set(0, 0, this.truckZ)
    this.sunLight.position.set(this.truckX - 24, 24, this.truckZ - 75)
    this.sunLight.target.position.set(this.truckX, 0, this.truckZ - 16)
    this.sunLight.target.updateMatrixWorld()
  }

  private emitHud(): void {
    const { bay: nearestBay, dist: nearestDistance } = this.findNearestBay()
    const nextStop = this.getNextUpcomingStop()
    const nextStopDistance = Math.max(0, Math.round(this.truckZ - nextStop.z))
    const deliveredIds = this.depots.filter((d) => d.delivered).map((d) => d.stop.id)

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(this.speed * 3.1),
      score: Math.round(this.score),
      combo: this.combo,
      deliveredCount: deliveredIds.length,
      deliveredIds,
      nearestStop: nearestBay && nearestDistance < 68 ? nearestBay.stop : null,
      nearestDistance: Math.round(nearestDistance),
      nextStop,
      nextStopDistance,
      mode: this.mode,
      autopilot: this.autopilot,
      boosting: this.speed > 36,
      muted: this.audio.muted,
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.mode === 'driving') e.preventDefault()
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
