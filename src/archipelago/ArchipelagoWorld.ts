import * as THREE from 'three'
import { PROJECTS, type Project } from '../data/projects'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import type { AssetLibrary, ModelKey } from '../highway/AssetLibrary'
import type { AudioFX } from '../highway/AudioFX'
import { createDynamicSkyDome, TIME_PRESETS, type DynamicSkyRig, type TimeOfDay } from '../highway/environment'
import { SkyLife } from '../highway/skyLife'
import { TruckRig } from '../highway/TruckRig'

interface ProjectIsland {
  project: Project
  group: THREE.Group
  center: THREE.Vector3
  dockPos: THREE.Vector3
  ringMat: THREE.MeshBasicMaterial
  beaconMat: THREE.MeshStandardMaterial
  visited: boolean
}

interface AmbientVessel {
  group: THREE.Group
  orbitCenter: THREE.Vector2
  radius: number
  angle: number
  angularSpeed: number
}

interface WakePuff {
  mesh: THREE.Mesh
  life: number
  vx: number
  vz: number
}

export interface ArchipelagoHudSnapshot {
  speedKnots: number
  visitedCount: number
  visitedSlugs: string[]
  totalProjects: number
  nearestProject: Project | null
  nearestDistance: number
  nextUnvisited: Project
  nextDistance: number
  autoSailing: boolean
}

export interface ArchipelagoCallbacks {
  onHudUpdate: (hud: ArchipelagoHudSnapshot) => void
  onEventToast: (text: string, tone: 'gold' | 'emerald' | 'coral') => void
  onIslandDocked: (project: Project) => void
}

function createIslandSignTexture(project: Project): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  const bg = ctx.createLinearGradient(0, 0, 0, 256)
  bg.addColorStop(0, '#0f2d38')
  bg.addColorStop(1, '#0b1c26')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 768, 256)

  ctx.fillStyle = project.accentHex
  ctx.fillRect(10, 10, 748, 20)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 10
  ctx.strokeRect(10, 10, 748, 236)

  ctx.fillStyle = '#fde047'
  ctx.font = '800 28px "JetBrains Mono", monospace'
  ctx.fillText(`ISLAND ${project.index} · ${project.phase.toUpperCase()}`, 34, 72)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 56px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(project.name.toUpperCase(), 34, 148)

  ctx.fillStyle = '#bae6fd'
  ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(project.stack.slice(0, 4).join(' · '), 34, 206)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export class ArchipelagoWorld {
  private readonly container: HTMLElement
  private readonly assets: AssetLibrary
  private readonly audio: AudioFX
  private readonly callbacks: ArchipelagoCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera

  private skyRig!: DynamicSkyRig
  private skyLife!: SkyLife
  private hemiLight!: THREE.HemisphereLight
  private sunLight!: THREE.DirectionalLight
  private oceanMat!: THREE.MeshStandardMaterial

  private readonly shipRoot = new THREE.Group()
  private readonly shipHull = new THREE.Group()
  private readonly islands: ProjectIsland[] = []
  private readonly ambientVessels: AmbientVessel[] = []
  private readonly buoys: THREE.Object3D[] = []
  private readonly wakes: WakePuff[] = []
  private readonly sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = []

  // Ship physics state
  private shipX = 0
  private shipZ = 2
  private shipYaw = 0 // 0 = sailing toward -Z (north into the archipelago!)
  private shipSpeed = 0
  private rudder = 0
  private wakeTimer = 0
  private foghornCooldown = 0
  private birdTimer = 5.5
  private currentTime: TimeOfDay = 'sunset'

  // Auto-sail & docking state
  private autoTargetIsland: ProjectIsland | null = null
  private lastDockedSlug: string | null = null
  private dockCooldown = 0
  private drawerOpen = false
  private paused = true

  // Camera & input
  private readonly camPos = new THREE.Vector3(0, 14, 24)
  private readonly camLook = new THREE.Vector3(0, 2, -10)
  private readonly keys = new Set<string>()
  private touchSteer = 0
  private touchThrottle = 0
  private touchBoost = false

  // Loop
  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudEmitTimer = 0
  private disposed = false

  constructor(container: HTMLElement, assets: AssetLibrary, audio: AudioFX, callbacks: ArchipelagoCallbacks) {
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
      48,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.5,
      620,
    )

    this.setupAtmosphere()
    this.buildOceanAndHomePort()
    this.buildProjectIslands()
    this.buildCargoShip()
    this.buildAmbientVessels()
    this.buildWakeAndSparkPools()
    this.setTimeOfDay('sunset')
    this.bindEvents()

    this.lastTime = performance.now()
    this.tick(this.lastTime)
  }

  private setupAtmosphere(): void {
    const init = TIME_PRESETS.sunset
    this.scene.fog = new THREE.FogExp2(init.fogColor, 0.0028)
    this.scene.background = new THREE.Color(init.fogColor)

    this.skyRig = createDynamicSkyDome(init)
    this.scene.add(this.skyRig.mesh)

    this.skyLife = new SkyLife(280, 16, 12)
    this.scene.add(this.skyLife.group)

    this.hemiLight = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity)
    this.scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight(init.dirColor, init.dirIntensity)
    this.sunLight.position.set(-45, 42, -65)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    const d = 95
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)

    const fill = new THREE.DirectionalLight('#a5b4fc', 0.48)
    fill.position.set(35, 22, 45)
    this.scene.add(fill)
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.currentTime = tod
    const p = TIME_PRESETS[tod]
    this.skyRig.applyPreset(p)
    this.skyLife.setTimeOfDay(tod)
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(p.fogColor)
      this.scene.fog.density = Math.min(p.fogDensity, 0.0032)
    }
    this.scene.background = new THREE.Color(p.fogColor)
    this.hemiLight.color.set(p.hemiSky)
    this.hemiLight.groundColor.set(p.hemiGround)
    this.hemiLight.intensity = p.hemiIntensity
    this.sunLight.color.set(p.dirColor)
    this.sunLight.intensity = p.dirIntensity
    this.sunLight.position.set(p.dirOffset[0] * 1.4, p.dirOffset[1] * 1.5, p.dirOffset[2] * 1.1)
    if (this.oceanMat) {
      this.oceanMat.color.set(p.oceanColor)
      this.oceanMat.emissive.set(p.oceanEmissive)
    }
    this.renderer.toneMappingExposure = p.exposure
  }

  private buildOceanAndHomePort(): void {
    // Broad shimmering Caribbean sea
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: '#1b6d85',
      emissive: '#14334a',
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.68,
    })
    const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), this.oceanMat)
    oceanMesh.rotation.x = -Math.PI / 2
    oceanMesh.position.set(0, 0, -45)
    oceanMesh.receiveShadow = true
    this.scene.add(oceanMesh)

    // Mainland Home Pier Island behind the starting ship (z = +26) with your parked semi-truck!
    const homeGroup = new THREE.Group()
    homeGroup.position.set(0, 0, 28)

    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 21, 2.8, 12),
      new THREE.MeshStandardMaterial({ color: '#e2b47c', roughness: 0.92, flatShading: true }),
    )
    sand.position.y = 0.2
    sand.receiveShadow = true
    homeGroup.add(sand)

    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 14.5, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: '#4c945c', roughness: 0.88, flatShading: true }),
    )
    grass.position.y = 1.9
    grass.receiveShadow = true
    homeGroup.add(grass)

    // Wooden pier extending north toward the starting cargo ship
    const dock = this.assets.clone('structure-platform-dock', { targetHeight: 3.4 })
    dock.position.set(0, -0.3, -15.5)
    homeGroup.add(dock)

    // Your painted EDMAROD Semi-Truck parked right on the Home Terminal island!
    const truck = new TruckRig(this.assets)
    truck.group.position.set(0, 2.8, 1.5)
    truck.group.rotation.y = Math.PI / 2
    homeGroup.add(truck.group)

    const pile = this.assets.clone('cargo-pile-b', { targetHeight: 3.2 })
    pile.position.set(-7.5, 2.7, -3.5)
    homeGroup.add(pile)

    for (const [px, pz] of [
      [-9.5, 5],
      [9.2, 4.5],
      [8.5, -5],
    ]) {
      const palm = this.assets.clone('tree_palmDetailedTall', { targetHeight: 8.2 })
      palm.position.set(px, 2.6, pz)
      homeGroup.add(palm)
    }

    this.scene.add(homeGroup)
  }

  /**
   * Lays out every project in `PROJECTS` as a handcrafted Caribbean Island along a
   * graceful golden-angle spiral archipelago — scales cleanly whether there are 6, 20, or 50 projects!
   */
  private buildProjectIslands(): void {
    const bldgCycle: ModelKey[] = ['building-j', 'building-s', 'building-h', 'building-d', 'building-o']
    const palmCycle: ModelKey[] = ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palmShort']

    PROJECTS.forEach((project, idx) => {
      // Alternating crescent / expanding archipelago arcs around the northern sea (-Z)
      const ring = Math.floor(idx / 3)
      const slot = idx % 3
      const spreadAngles = [-0.88, 0, 0.88]
      const angle = spreadAngles[slot] + (ring % 2 === 1 ? 0.34 : 0)
      const radius = 56 + ring * 52
      const ix = Math.sin(angle) * radius
      const iz = -Math.cos(angle) * radius - 6

      const group = new THREE.Group()
      group.position.set(ix, 0, iz)

      // 1. Tropical Island Sand Base + Lush Emerald Mound
      const sandBase = new THREE.Mesh(
        new THREE.CylinderGeometry(12.2, 16.5, 2.8, 11),
        new THREE.MeshStandardMaterial({ color: '#e6ba82', roughness: 0.92, flatShading: true }),
      )
      sandBase.position.y = 0.25
      sandBase.receiveShadow = true
      group.add(sandBase)

      const lushTop = new THREE.Mesh(
        new THREE.CylinderGeometry(8.8, 11.4, 2.0, 9),
        new THREE.MeshStandardMaterial({ color: '#3f8f59', roughness: 0.88, flatShading: true }),
      )
      lushTop.position.y = 2.1
      lushTop.receiveShadow = true
      group.add(lushTop)

      // 2. Real Kenney Industrial Project Building + Lighthouse Tower + Cargo Pile
      const bldg = this.assets.clone(bldgCycle[idx % bldgCycle.length], { targetHeight: 6.2 })
      bldg.position.set(0, 3.0, -1.5)
      group.add(bldg)

      const lighthouse = this.assets.clone('tower-complete-large', { targetHeight: 11.5 })
      lighthouse.position.set(5.4, 2.8, -3.5)
      group.add(lighthouse)

      // Live Telemetry Beacon Orb glowing atop the island lighthouse!
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 3.0,
      })
      const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 16), beaconMat)
      beaconOrb.position.set(5.4, 15.0, -3.5)
      group.add(beaconOrb)

      const cargo = this.assets.clone(idx % 2 === 0 ? 'cargo-pile-a' : 'cargo-pile-b', {
        targetHeight: 2.6,
        tintHex: project.accentHex,
        tintStrength: 0.45,
      })
      cargo.position.set(-5.2, 2.8, 1.8)
      group.add(cargo)

      // Coastal palms & rocks framing the island
      for (let p = 0; p < 4; p++) {
        const a = p * 1.55 + 0.5
        const palm = this.assets.clone(palmCycle[(idx + p) % palmCycle.length], { targetHeight: 7.4 + (p % 2) * 1.8 })
        palm.position.set(Math.cos(a) * 8.6, 2.6, Math.sin(a) * 7.8)
        palm.rotation.y = a
        group.add(palm)
      }
      const rock = this.assets.clone(idx % 2 === 0 ? 'rock_largeA' : 'rock_largeB', { targetHeight: 2.4 })
      rock.position.set(-8.5, 1.0, -5.2)
      group.add(rock)

      // 3. Wooden Harbor Dock Pier + Floating Harbor Gate facing toward the origin sea!
      const dirToSea = new THREE.Vector2(-ix, 2 - iz).normalize()
      const dockAngle = Math.atan2(dirToSea.x, dirToSea.y)

      const pier = this.assets.clone('structure-platform-dock', { targetHeight: 3.0 })
      pier.position.set(dirToSea.x * 13.5, -0.35, dirToSea.y * 13.5)
      pier.rotation.y = dockAngle
      group.add(pier)

      const gate = this.assets.clone('gate', { targetHeight: 4.5, tintHex: project.accentHex, tintStrength: 0.5 })
      gate.position.set(dirToSea.x * 18.5, 0, dirToSea.y * 18.5)
      gate.rotation.y = dockAngle
      group.add(gate)

      // Glowing floating buoy beside each harbor entrance
      const buoy = this.assets.clone(idx % 2 === 0 ? 'buoy' : 'buoy-flag', { targetHeight: 2.6 })
      buoy.position.set(ix + dirToSea.x * 20 - dirToSea.y * 4.5, 0, iz + dirToSea.y * 20 + dirToSea.x * 4.5)
      this.scene.add(buoy)
      this.buoys.push(buoy)

      // 4. High-Contrast Backlit Island Nameplate Signboard facing the approaching ship!
      const signTex = createIslandSignTexture(project)
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.58,
        roughness: 0.3,
      })
      const backMat = new THREE.MeshStandardMaterial({ color: '#181322', roughness: 0.5 })
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 3.2, 0.3),
        [backMat, backMat, backMat, backMat, signMat, signMat],
      )
      sign.position.set(dirToSea.x * 6.5, 11.4, dirToSea.y * 6.5)
      sign.rotation.y = dockAngle
      group.add(sign)

      // 5. Glowing Water Mooring Ring right outside the wooden dock!
      const dockWorldX = ix + dirToSea.x * 19.5
      const dockWorldZ = iz + dirToSea.y * 19.5
      const ringMat = new THREE.MeshBasicMaterial({
        color: project.accentHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
      const mooringRing = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 36), ringMat)
      mooringRing.rotation.x = -Math.PI / 2
      mooringRing.position.set(dockWorldX, 0.08, dockWorldZ)
      this.scene.add(mooringRing)

      this.scene.add(group)
      this.islands.push({
        project,
        group,
        center: new THREE.Vector3(ix, 0, iz),
        dockPos: new THREE.Vector3(dockWorldX, 0, dockWorldZ),
        ringMat,
        beaconMat,
        visited: false,
      })
    })
  }

  private buildCargoShip(): void {
    // Kenney ship-cargo-a.glb faces -Z naturally (cargo holds forward, bridge aft)!
    const shipModel = this.assets.clone('ship-cargo-a', { targetLength: 10.5 })
    shipModel.position.y = -0.35
    this.shipHull.add(shipModel)

    // Maritime Navigation Lights (Port Red, Starboard Green, Warm Bow Searchlight)
    const portMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 3.0 })
    const stbdMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 3.0 })
    const bowMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 3.2 })

    const portLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), portMat)
    portLamp.position.set(-1.55, 2.2, 2.2)
    const stbdLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), stbdMat)
    stbdLamp.position.set(1.55, 2.2, 2.2)
    const bowLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bowMat)
    bowLamp.position.set(0, 1.5, -5.1)
    this.shipHull.add(portLamp, stbdLamp, bowLamp)

    const shipSpot = new THREE.PointLight('#ffe099', 14, 28, 1.4)
    shipSpot.position.set(0, 4.5, -3.2)
    this.shipHull.add(shipSpot)

    this.shipRoot.add(this.shipHull)
    this.shipRoot.position.set(this.shipX, 0, this.shipZ)
    this.scene.add(this.shipRoot)
  }

  private buildAmbientVessels(): void {
    const specs: { key: ModelKey; cx: number; cz: number; r: number; speed: number; len: number }[] = [
      { key: 'boat-sail-a', cx: -28, cz: -44, r: 22, speed: 0.14, len: 5.2 },
      { key: 'boat-tug-a', cx: 36, cz: -38, r: 24, speed: -0.12, len: 5.8 },
      { key: 'boat-speed-a', cx: 0, cz: -92, r: 34, speed: 0.19, len: 4.5 },
    ]
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i]
      const g = new THREE.Group()
      const m = this.assets.clone(s.key, { targetLength: s.len })
      m.position.y = -0.2
      g.add(m)
      this.scene.add(g)
      this.ambientVessels.push({
        group: g,
        orbitCenter: new THREE.Vector2(s.cx, s.cz),
        radius: s.r,
        angle: i * 2.1,
        angularSpeed: s.speed,
      })
    }
  }

  private buildWakeAndSparkPools(): void {
    const wakeGeo = new THREE.RingGeometry(0.35, 0.85, 14)
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(wakeGeo, mat)
      mesh.rotation.x = -Math.PI / 2
      mesh.visible = false
      this.scene.add(mesh)
      this.wakes.push({ mesh, life: 0, vx: 0, vz: 0 })
    }

    const sparkGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24)
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' })
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 })
    }
  }

  private spawnSparks(x: number, y: number, z: number): void {
    let n = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
      s.mesh.position.set(x, y, z)
      s.mesh.visible = true
      s.vx = (Math.random() - 0.5) * 14
      s.vy = 4 + Math.random() * 8
      s.vz = (Math.random() - 0.5) * 14
      s.life = 0.55 + Math.random() * 0.25
      n++
      if (n >= 18) break
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    if (!paused) {
      this.lastTime = performance.now()
      this.onResize()
    }
  }

  setDrawerOpen(open: boolean): void {
    this.drawerOpen = open
    if (!open) {
      this.dockCooldown = 2.6
    }
  }

  setTouchInput(steer: number, throttle: number, boost: boolean): void {
    this.touchSteer = steer
    this.touchThrottle = throttle
    this.touchBoost = boost
  }

  honkFoghorn(): void {
    this.audio.unlock()
    if (this.foghornCooldown > 0) return
    this.foghornCooldown = 1.2
    this.audio.playFoghorn()
    this.callbacks.onEventToast('🚢 CARGO SHIP FOGHORN!', 'gold')
  }

  applyTelemetry(telemetry: EcosystemTelemetry | null): void {
    if (!telemetry) return
    for (const isle of this.islands) {
      const svc = telemetry.services[isle.project.statusId]
      if (svc) {
        const col = statusColorHex(svc.status)
        isle.beaconMat.color.set(col)
        isle.beaconMat.emissive.set(col)
      }
    }
  }

  /**
   * Auto-sails the cargo ship smoothly straight to any chosen project island and docks!
   */
  sailToProjectIsland(slug: string): void {
    const isle = this.islands.find((i) => i.project.slug === slug)
    if (!isle) return
    this.drawerOpen = false
    this.dockCooldown = 0
    this.lastDockedSlug = null
    this.autoTargetIsland = isle
    this.callbacks.onEventToast(`🧭 AUTO-SAILING TO ISLAND ${isle.project.index} · ${isle.project.shortName.toUpperCase()}`, 'gold')
  }

  dockNearestIsland(): void {
    const near = this.findNearestIsland()
    if (near && near.dist < 12) {
      this.triggerIslandDock(near.island)
    }
  }

  private triggerIslandDock(isle: ProjectIsland): void {
    this.autoTargetIsland = null
    this.shipSpeed = 0
    this.drawerOpen = true
    this.lastDockedSlug = isle.project.slug
    isle.visited = true
    this.audio.playFoghorn()
    this.spawnSparks(isle.dockPos.x, 1.8, isle.dockPos.z)
    this.callbacks.onEventToast(`⚓ DOCKED AT ISLAND ${isle.project.index} · ${isle.project.name.toUpperCase()}`, 'emerald')
    this.callbacks.onIslandDocked(isle.project)
  }

  private findNearestIsland(): { island: ProjectIsland; dist: number } | null {
    let best: ProjectIsland | null = null
    let bestDist = Infinity
    for (const isle of this.islands) {
      const d = Math.hypot(this.shipX - isle.dockPos.x, this.shipZ - isle.dockPos.z)
      if (d < bestDist) {
        bestDist = d
        best = isle
      }
    }
    return best ? { island: best, dist: bestDist } : null
  }

  private tick = (now: number): void => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.tick)
    if (this.paused) return

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    if (this.dockCooldown > 0) this.dockCooldown = Math.max(0, this.dockCooldown - dt)
    if (this.foghornCooldown > 0) this.foghornCooldown = Math.max(0, this.foghornCooldown - dt)

    this.updateShip(dt)
    this.updateAmbientSea(dt)
    this.updateWakesAndSparks(dt)
    this.skyLife.update(dt, this.elapsed, this.shipZ)

    if (this.currentTime !== 'night') {
      this.birdTimer -= dt
      if (this.birdTimer <= 0) {
        this.birdTimer = 7.5 + Math.random() * 6.5
        this.audio.playBirdCall()
      }
    }

    this.updateCamera(dt)
    this.skyRig.mesh.position.set(this.shipX, 0, this.shipZ)
    this.renderer.render(this.scene, this.camera)

    this.hudEmitTimer += dt
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0
      this.emitHud()
    }
  }

  private updateShip(dt: number): void {
    if (this.drawerOpen) {
      this.shipSpeed = THREE.MathUtils.lerp(this.shipSpeed, 0, Math.min(1, dt * 4))
      this.shipHull.position.y = Math.sin(this.elapsed * 2.2) * 0.14
      this.shipHull.rotation.z = Math.sin(this.elapsed * 1.6) * 0.035
      return
    }

    let steerIn = this.touchSteer
    let throttleIn = this.touchThrottle
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerIn -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerIn += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttleIn += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttleIn -= 1

    const boost = this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost

    if (Math.abs(steerIn) > 0.1 || Math.abs(throttleIn) > 0.1) {
      this.autoTargetIsland = null
    }

    if (this.autoTargetIsland) {
      const dx = this.autoTargetIsland.dockPos.x - this.shipX
      const dz = this.autoTargetIsland.dockPos.z - this.shipZ
      const dist = Math.hypot(dx, dz)
      if (dist < 4.8) {
        this.triggerIslandDock(this.autoTargetIsland)
        return
      }
      const desiredYaw = Math.atan2(-dx, -dz)
      let diff = desiredYaw - this.shipYaw
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      steerIn = THREE.MathUtils.clamp(-diff * 1.8, -1, 1)
      throttleIn = dist > 14 ? 1.15 : 0.65
    }

    // Smooth maritime rudder & throttle momentum
    this.rudder = THREE.MathUtils.lerp(this.rudder, steerIn, Math.min(1, dt * 5.2))
    const maxSpd = boost ? 26 : 18
    const targetSpeed = throttleIn > 0 ? throttleIn * maxSpd : throttleIn < 0 ? throttleIn * 8 : 0
    this.shipSpeed = THREE.MathUtils.lerp(this.shipSpeed, targetSpeed, Math.min(1, dt * 2.6))

    const turnRate = (0.8 + Math.min(1, Math.abs(this.shipSpeed) / 12) * 0.9) * (this.shipSpeed < -1 ? -1 : 1)
    this.shipYaw -= this.rudder * turnRate * dt

    const fwdX = -Math.sin(this.shipYaw)
    const fwdZ = -Math.cos(this.shipYaw)
    let nextX = THREE.MathUtils.clamp(this.shipX + fwdX * this.shipSpeed * dt, -155, 155)
    let nextZ = THREE.MathUtils.clamp(this.shipZ + fwdZ * this.shipSpeed * dt, -195, 16)

    // Soft sandy island hull collision (keeps boat gracefully in the water around each island!)
    for (const isle of this.islands) {
      const dx = nextX - isle.center.x
      const dz = nextZ - isle.center.z
      const d = Math.hypot(dx, dz)
      const minR = 16.2
      if (d < minR && d > 0.01) {
        nextX = isle.center.x + (dx / d) * minR
        nextZ = isle.center.z + (dz / d) * minR
        this.shipSpeed *= 0.85
      }
    }

    this.shipX = nextX
    this.shipZ = nextZ
    this.shipRoot.position.set(this.shipX, 0, this.shipZ)
    this.shipRoot.rotation.y = this.shipYaw

    // Organic buoyant hull bob, wave pitch, and banking heel into turns!
    this.shipHull.position.y = Math.sin(this.elapsed * 2.8) * 0.14
    this.shipHull.rotation.z = THREE.MathUtils.lerp(
      this.shipHull.rotation.z,
      this.rudder * 0.11 + Math.sin(this.elapsed * 1.9) * 0.03,
      Math.min(1, dt * 6),
    )
    this.shipHull.rotation.x = THREE.MathUtils.lerp(
      this.shipHull.rotation.x,
      Math.min(0.06, this.shipSpeed * 0.0025),
      Math.min(1, dt * 5),
    )

    // Spawn white foaming wake rings behind stern while moving!
    this.wakeTimer -= dt
    if (this.wakeTimer <= 0 && Math.abs(this.shipSpeed) > 3.5) {
      this.wakeTimer = boost ? 0.06 : 0.11
      const puff = this.wakes.find((w) => w.life <= 0)
      if (puff) {
        puff.mesh.position.set(this.shipX - fwdX * 5.2, 0.07, this.shipZ - fwdZ * 5.2)
        puff.mesh.scale.setScalar(0.85)
        puff.mesh.visible = true
        puff.life = 1.15
        puff.vx = (Math.random() - 0.5) * 0.6
        puff.vz = (Math.random() - 0.5) * 0.6
      }
    }

    // Clear lastDockedSlug once ship sails clear of that island's dock
    const near = this.findNearestIsland()
    if (this.lastDockedSlug && (!near || near.island.project.slug !== this.lastDockedSlug || near.dist > 14)) {
      this.lastDockedSlug = null
    }

    // Auto-dock cleanly when sailing directly into any island's glowing mooring ring!
    if (
      this.dockCooldown <= 0 &&
      near &&
      near.dist < 5.0 &&
      near.island.project.slug !== this.lastDockedSlug
    ) {
      this.triggerIslandDock(near.island)
    }
  }

  private updateAmbientSea(dt: number): void {
    for (const isle of this.islands) {
      isle.ringMat.opacity = isle.visited ? 0.28 : 0.52 + Math.sin(this.elapsed * 3.6 + isle.center.z) * 0.24
    }
    for (let i = 0; i < this.buoys.length; i++) {
      const b = this.buoys[i]
      b.position.y = Math.sin(this.elapsed * 2.5 + i) * 0.18
      b.rotation.z = Math.sin(this.elapsed * 1.8 + i) * 0.12
    }
    for (const v of this.ambientVessels) {
      v.angle += v.angularSpeed * dt
      const x = v.orbitCenter.x + Math.cos(v.angle) * v.radius
      const z = v.orbitCenter.y + Math.sin(v.angle) * v.radius
      const tx = -Math.sin(v.angle) * Math.sign(v.angularSpeed)
      const tz = Math.cos(v.angle) * Math.sign(v.angularSpeed)
      v.group.position.set(x, Math.sin(this.elapsed * 2.4 + v.angle) * 0.12, z)
      v.group.rotation.y = Math.atan2(-tx, -tz)
    }
  }

  private updateWakesAndSparks(dt: number): void {
    for (const w of this.wakes) {
      if (w.life <= 0) continue
      w.life -= dt
      if (w.life <= 0) {
        w.mesh.visible = false
        continue
      }
      w.mesh.position.x += w.vx * dt
      w.mesh.position.z += w.vz * dt
      w.mesh.scale.addScalar(dt * 2.2)
      ;(w.mesh.material as THREE.MeshBasicMaterial).opacity = (w.life / 1.15) * 0.42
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
    const fwdX = -Math.sin(this.shipYaw)
    const fwdZ = -Math.cos(this.shipYaw)
    const desiredPos = new THREE.Vector3(
      this.shipX - fwdX * 22,
      13.5,
      this.shipZ - fwdZ * 22,
    )
    const desiredLook = new THREE.Vector3(
      this.shipX + fwdX * 14,
      2.2,
      this.shipZ + fwdZ * 14,
    )

    const smooth = Math.min(1, dt * 4.2)
    this.camPos.lerp(desiredPos, smooth)
    this.camLook.lerp(desiredLook, smooth)
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
  }

  private emitHud(): void {
    const near = this.findNearestIsland()
    const visitedSlugs = this.islands.filter((i) => i.visited).map((i) => i.project.slug)
    const nextUnvisited =
      this.islands.find((i) => !i.visited) ?? this.islands[0]
    const nextDist = Math.round(
      Math.hypot(this.shipX - nextUnvisited.dockPos.x, this.shipZ - nextUnvisited.dockPos.z),
    )

    this.callbacks.onHudUpdate({
      speedKnots: Math.round(Math.abs(this.shipSpeed) * 1.45),
      visitedCount: visitedSlugs.length,
      visitedSlugs,
      totalProjects: this.islands.length,
      nearestProject: near && near.dist < 13 ? near.island.project : null,
      nearestDistance: near ? Math.round(near.dist) : 999,
      nextUnvisited: nextUnvisited.project,
      nextDistance: nextDist,
      autoSailing: this.autoTargetIsland !== null,
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && !this.drawerOpen) {
      e.preventDefault()
    }
    this.keys.add(e.code)
    if ((e.code === 'KeyE' || e.code === 'Enter') && !this.drawerOpen) {
      this.dockNearestIsland()
    } else if (e.code === 'KeyH' && !this.drawerOpen) {
      this.honkFoghorn()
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
