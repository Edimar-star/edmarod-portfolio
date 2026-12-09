import * as THREE from 'three'
import { PROJECTS, type Project } from '../data/projects'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import type { AssetLibrary, ModelKey } from '../highway/AssetLibrary'
import type { AudioFX } from '../highway/AudioFX'
import { createDynamicSkyDome, TIME_PRESETS, type DynamicSkyRig, type TimeOfDay } from '../highway/environment'
import { SkyLife } from '../highway/skyLife'
import { TruckRig } from '../highway/TruckRig'

interface PortStation {
  project: Project
  group: THREE.Group
  dropCenter: THREE.Vector3
  pedestalAnchor: THREE.Group
  ringMat: THREE.MeshBasicMaterial
  statusOrbMat: THREE.MeshStandardMaterial
  delivered: boolean
}

export interface PortHudSnapshot {
  deliveredCount: number
  deliveredSlugs: string[]
  totalProjects: number
  carryingPackage: boolean
  nearestProject: Project | null
  atDispatchDock: boolean
}

export interface PortCallbacks {
  onHudUpdate: (hud: PortHudSnapshot) => void
  onEventToast: (text: string, tone: 'gold' | 'emerald' | 'coral') => void
  onProjectDelivered: (project: Project) => void
}

function createStationArchTexture(project: Project): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#181224'
  ctx.fillRect(0, 0, 768, 256)

  ctx.fillStyle = project.accentHex
  ctx.fillRect(0, 0, 768, 24)
  ctx.strokeStyle = project.accentHex
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, 748, 236)

  ctx.fillStyle = '#fde68a'
  ctx.font = '700 26px "JetBrains Mono", monospace'
  ctx.fillText(`PIER ${project.index} · ${project.phase.toUpperCase()}`, 34, 72)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(project.name.toUpperCase(), 34, 146)

  ctx.fillStyle = '#d7efe7'
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(project.stack.slice(0, 4).join(' · '), 34, 206)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function createBoardwalkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!

  // Warm sunset harbor concrete pavers
  ctx.fillStyle = '#4a4152'
  ctx.fillRect(0, 0, 512, 512)

  ctx.strokeStyle = 'rgba(255, 224, 190, 0.12)'
  ctx.lineWidth = 3
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  // Center golden pedestrian guide corridor
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)'
  ctx.fillRect(216, 0, 80, 512)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 6)
  return tex
}

export class ProjectsPortWorld {
  private readonly container: HTMLElement
  private readonly assets: AssetLibrary
  private readonly audio: AudioFX
  private readonly callbacks: PortCallbacks
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera

  private skyRig!: DynamicSkyRig
  private skyLife!: SkyLife
  private hemiLight!: THREE.HemisphereLight
  private sunLight!: THREE.DirectionalLight
  private waterMat!: THREE.MeshStandardMaterial
  private lampBulbMat!: THREE.MeshStandardMaterial

  private readonly stations: PortStation[] = []
  private readonly courierRoot = new THREE.Group()
  private readonly heldPackageAnchor = new THREE.Group()
  private heldPackageMesh: THREE.Group | null = null
  private mixer: THREE.AnimationMixer | null = null
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private activeAnim = ''

  // Sparks & pickup beacon
  private readonly sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = []
  private dispatchRingMat!: THREE.MeshBasicMaterial
  private dispatchCenter = new THREE.Vector3(0, 0, 14)

  // Courier movement & delivery state
  private courierX = 0
  private courierZ = 9
  private courierYaw = Math.PI
  private carryingPackage = true
  private autoTarget: { x: number; z: number; deliverStation?: PortStation } | null = null
  private celebrateTimer = 0
  private drawerOpen = false
  private paused = true
  private pierMinZ = -48
  private pierMaxZ = 22

  // Input & camera
  private readonly keys = new Set<string>()
  private touchMoveX = 0
  private touchMoveZ = 0
  private readonly camPos = new THREE.Vector3(0, 14, 24)
  private readonly camLook = new THREE.Vector3(0, 1.5, 4)

  // Loop
  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudEmitTimer = 0
  private disposed = false

  constructor(container: HTMLElement, assets: AssetLibrary, audio: AudioFX, callbacks: PortCallbacks) {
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
      460,
    )

    this.setupLighting()
    this.buildPortEnvironment()
    this.buildProjectStations()
    this.buildSparkPool()
    void this.initCourier()
    this.bindEvents()

    this.lastTime = performance.now()
    this.tick(this.lastTime)
  }

  private setupLighting(): void {
    const init = TIME_PRESETS.sunset
    this.scene.fog = new THREE.FogExp2(init.fogColor, init.fogDensity)
    this.scene.background = new THREE.Color(init.fogColor)
    this.skyRig = createDynamicSkyDome(init)
    this.scene.add(this.skyRig.mesh)

    this.skyLife = new SkyLife(220, 12, 10)
    this.scene.add(this.skyLife.group)

    this.hemiLight = new THREE.HemisphereLight(init.hemiSky, init.hemiGround, init.hemiIntensity)
    this.scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight(init.dirColor, init.dirIntensity)
    this.sunLight.position.set(-28, 34, -46)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    const d = 58
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)

    const fill = new THREE.DirectionalLight('#a5b4fc', 0.5)
    fill.position.set(22, 16, 32)
    this.scene.add(fill)
  }

  setTimeOfDay(tod: TimeOfDay): void {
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
    this.sunLight.position.set(...p.dirOffset)
    if (this.waterMat) {
      this.waterMat.color.set(p.oceanColor)
      this.waterMat.emissive.set(p.oceanEmissive)
    }
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = p.lampBulbIntensity
    }
    this.renderer.toneMappingExposure = p.exposure
  }

  private buildPortEnvironment(): void {
    // Compute scalable pier length automatically from PROJECTS.length (works for 6, 20, or 50!)
    const rows = Math.ceil(PROJECTS.length / 2)
    const rowSpacing = 17
    const pierLength = Math.max(66, rows * rowSpacing + 34)
    const pierCenterZ = 24 - pierLength / 2
    this.pierMinZ = 24 - pierLength + 6
    this.pierMaxZ = 20

    // Shimmering harbor water surrounding the port pier
    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#6b3e5a',
      emissive: '#4d2336',
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.72,
    })
    const water = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), this.waterMat)
    water.rotation.x = -Math.PI / 2
    water.position.set(0, -1.1, pierCenterZ)
    this.scene.add(water)

    // Raised concrete port boardwalk plaza
    const deckTex = createBoardwalkTexture()
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(44, 1.4, pierLength),
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.8 }),
    )
    pierDeck.position.set(0, -0.7, pierCenterZ)
    pierDeck.receiveShadow = true
    this.scene.add(pierDeck)

    // Amber harbor safety edge curbs along left & right water borders
    const curbMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 })
    for (const side of [-21.8, 21.8]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, pierLength), curbMat)
      curb.position.set(side, 0.18, pierCenterZ)
      this.scene.add(curb)
    }

    // Coastal palms & warm streetlights flanking the pier (FIXED arm orientation inward!)
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a3',
      emissive: '#ffae3d',
      emissiveIntensity: 3.0,
    })
    const palmKeys: ModelKey[] = ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palmShort']
    for (let z = 18; z > this.pierMinZ - 4; z -= 16) {
      for (const side of [-1, 1]) {
        const lamp = this.assets.clone('light-curved', { targetHeight: 6.2 })
        lamp.position.set(side * 20.6, 0, z)
        lamp.rotation.y = side === -1 ? -Math.PI / 2 : Math.PI / 2
        this.scene.add(lamp)

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.lampBulbMat)
        bulb.position.set(side * 19.65, 5.98, z)
        this.scene.add(bulb)

        const palm = this.assets.clone(palmKeys[Math.abs(Math.round(z)) % palmKeys.length], { targetHeight: 7.4 })
        palm.position.set(side * 19.4, 0, z - 6)
        palm.rotation.y = z * 0.4
        this.scene.add(palm)
      }
    }

    // South Dispatch Dock: Your painted EDMAROD Semi-Truck parked with cargo ready!
    const parkedTruck = new TruckRig(this.assets)
    parkedTruck.group.position.set(0, 0, 19.2)
    parkedTruck.group.rotation.y = Math.PI / 2
    this.scene.add(parkedTruck.group)

    // Dispatch Pickup Pad right in front of the semi-truck
    this.dispatchRingMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
    const dispatchRing = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.45, 32), this.dispatchRingMat)
    dispatchRing.rotation.x = -Math.PI / 2
    dispatchRing.position.set(this.dispatchCenter.x, 0.04, this.dispatchCenter.z)
    this.scene.add(dispatchRing)

    // Stack of waiting cargo crates next to the truck
    for (let i = 0; i < 3; i++) {
      const crate = this.assets.clone('box', { targetHeight: 0.95 })
      crate.position.set(-4.2 + i * 1.15, 0, 15.5)
      crate.rotation.y = i * 0.35
      this.scene.add(crate)
    }

    // Distant port skyline landmarks (water tower + stacked containers at north pier head)
    const northZ = this.pierMinZ - 2
    const tower = this.assets.clone('water-tower', { targetHeight: 13.5 })
    tower.position.set(-12, 0, northZ)
    this.scene.add(tower)

    const solar = this.assets.clone('solar-panel-landscape-group', { targetHeight: 3.6 })
    solar.position.set(11, 0, northZ)
    this.scene.add(solar)

    const c1 = this.assets.clone('shipping-container-a', { targetLength: 6.2, tintHex: '#f59e0b', tintStrength: 0.55 })
    c1.position.set(0, 0, northZ - 1.5)
    this.scene.add(c1)
  }

  private buildProjectStations(): void {
    const buildingCycle: ModelKey[] = ['building-j', 'building-s', 'building-h', 'building-d', 'building-o']
    const containerCycle: ModelKey[] = ['shipping-container-a', 'shipping-container-b', 'shipping-container-c']

    PROJECTS.forEach((project, idx) => {
      const isLeft = idx % 2 === 0
      const row = Math.floor(idx / 2)
      const side = isLeft ? -1 : 1
      const z = -2 - row * 17
      const stationX = side * 13.5
      const dropX = side * 6.8

      const group = new THREE.Group()
      group.position.set(stationX, 0, z)

      const accentMat = new THREE.MeshStandardMaterial({
        color: project.accentHex,
        emissive: project.accentHex,
        emissiveIntensity: 0.65,
        roughness: 0.35,
      })

      // Full-color Kenney industrial building facing the central boardwalk
      const bldg = this.assets.clone(buildingCycle[idx % buildingCycle.length], { targetHeight: 6.0 })
      bldg.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2
      group.add(bldg)

      // Colored shipping container beside each project pavilion
      const cont = this.assets.clone(containerCycle[idx % containerCycle.length], {
        targetLength: 4.8,
        tintHex: project.accentHex,
        tintStrength: 0.55,
      })
      cont.position.set(side * 1.4, 0, 5.2)
      cont.rotation.y = Math.PI / 2
      group.add(cont)

      // Overhead illuminated Pier Arch Sign facing the courier avenue
      const signTex = createStationArchTexture(project)
      const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1526', roughness: 0.45 })
      const faceMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.32,
        emissive: project.accentHex,
        emissiveIntensity: 0.14,
      })
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 2.2, 6.2),
        [isLeft ? faceMat : darkMat, isLeft ? darkMat : faceMat, accentMat, darkMat, darkMat, darkMat],
      )
      sign.position.set(-side * 3.8, 5.6, 0)
      sign.castShadow = true
      group.add(sign)

      // Support posts for sign
      for (const pz of [-2.8, 2.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.6, 8), accentMat)
        post.position.set(-side * 3.8, 2.8, pz)
        post.castShadow = true
        group.add(post)
      }

      // Live Telemetry Status Orb mounted atop sign
      const statusOrbMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 2.2,
      })
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 14), statusOrbMat)
      orb.position.set(-side * 3.8, 7.1, 0)
      group.add(orb)

      this.scene.add(group)

      // Glowing Delivery Drop Zone Pad right on the boardwalk in front of the station!
      const ringMat = new THREE.MeshBasicMaterial({
        color: project.accentHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.25, 32), ringMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.set(dropX, 0.04, z)
      this.scene.add(ring)

      // Pedestal where delivered package crates sit permanently!
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.25, 0.35, 16),
        new THREE.MeshStandardMaterial({ color: '#241d30', roughness: 0.6 }),
      )
      pedestal.position.set(dropX + side * 2.4, 0.18, z)
      pedestal.receiveShadow = true
      this.scene.add(pedestal)

      const pedestalAnchor = new THREE.Group()
      pedestalAnchor.position.set(dropX + side * 2.4, 0.36, z)
      this.scene.add(pedestalAnchor)

      this.stations.push({
        project,
        group,
        dropCenter: new THREE.Vector3(dropX, 0, z),
        pedestalAnchor,
        ringMat,
        statusOrbMat,
        delivered: false,
      })
    })
  }

  private async initCourier(): Promise<void> {
    try {
      const { scene, animations } = await this.assets.loadCourierCharacter()
      scene.scale.setScalar(2.2)
      this.courierRoot.add(scene)

      this.mixer = new THREE.AnimationMixer(scene)
      for (const clip of animations) {
        this.actions.set(clip.name, this.mixer.clipAction(clip))
      }
      this.playAnim('idle')
    } catch (err) {
      console.warn('[ProjectsPortWorld] Fallback courier:', err)
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.45, 1.0, 6, 12),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }),
      )
      body.position.y = 1.0
      body.castShadow = true
      this.courierRoot.add(body)
    }

    // Held package anchor right in front of the courier's chest/hands!
    this.heldPackageAnchor.position.set(0, 1.18, 0.82)
    this.courierRoot.add(this.heldPackageAnchor)
    this.equipHeldPackage('#f59e0b')

    this.courierRoot.position.set(this.courierX, 0, this.courierZ)
    this.courierRoot.rotation.y = this.courierYaw
    this.scene.add(this.courierRoot)
  }

  private playAnim(name: string): void {
    if (!this.mixer || this.activeAnim === name) return
    const next = this.actions.get(name) ?? this.actions.get('idle')
    if (!next) return
    const prev = this.actions.get(this.activeAnim)
    if (prev && prev !== next) {
      prev.fadeOut(0.16)
    }
    next.reset().fadeIn(0.16).play()
    this.activeAnim = name
  }

  private equipHeldPackage(accentHex: string): void {
    if (this.heldPackageMesh) {
      this.heldPackageAnchor.remove(this.heldPackageMesh)
    }
    const pkg = this.assets.clone('box', { targetHeight: 0.82, tintHex: accentHex, tintStrength: 0.42 })
    // Golden ribbon accent band so package pops warmly in the courier's hands
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.14, 0.88),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.65,
      }),
    )
    band.position.y = 0.42
    pkg.add(band)
    this.heldPackageAnchor.add(pkg)
    this.heldPackageMesh = pkg
    this.carryingPackage = true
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

  private spawnSparks(x: number, y: number, z: number): void {
    let n = 0
    for (const s of this.sparks) {
      if (s.life > 0) continue
      s.mesh.position.set(x, y, z)
      s.mesh.visible = true
      s.vx = (Math.random() - 0.5) * 10
      s.vy = 3.5 + Math.random() * 6
      s.vz = (Math.random() - 0.5) * 10
      s.life = 0.48 + Math.random() * 0.25
      n++
      if (n >= 16) break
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
    if (!open && !this.carryingPackage) {
      // Automatically hand courier the next undelivered package color so flow stays joyful!
      const next = this.stations.find((s) => !s.delivered) ?? this.stations[0]
      this.equipHeldPackage(next.project.accentHex)
    }
  }

  setTouchMove(x: number, z: number): void {
    this.touchMoveX = x
    this.touchMoveZ = z
  }

  applyTelemetry(telemetry: EcosystemTelemetry | null): void {
    if (!telemetry) return
    for (const st of this.stations) {
      const svc = telemetry.services[st.project.statusId]
      if (svc) {
        const col = statusColorHex(svc.status)
        st.statusOrbMat.color.set(col)
        st.statusOrbMat.emissive.set(col)
      }
    }
  }

  /**
   * Auto-walks the animated courier straight to a chosen Project Station and delivers the crate!
   * Guarantees zero friction for recruiters even when there are 20+ projects.
   */
  walkToAndDeliverProject(slug: string): void {
    const st = this.stations.find((s) => s.project.slug === slug)
    if (!st) return
    this.drawerOpen = false
    if (!this.carryingPackage) {
      this.equipHeldPackage(st.project.accentHex)
    }
    this.autoTarget = { x: st.dropCenter.x, z: st.dropCenter.z, deliverStation: st }
    this.callbacks.onEventToast(`COURIER HEADING TO PIER ${st.project.index} · ${st.project.shortName.toUpperCase()}`, 'gold')
  }

  interactNearest(): void {
    const nearest = this.findNearestStation()
    if (nearest && nearest.dist < 4.2) {
      this.deliverToStation(nearest.station)
    }
  }

  private deliverToStation(st: PortStation): void {
    this.autoTarget = null
    this.celebrateTimer = 0.85
    this.playAnim('emote-yes')
    this.audio.playCraneUnload()
    this.spawnSparks(st.dropCenter.x, 1.2, st.dropCenter.z)

    // Stack delivered package crate permanently on the station's pedestal!
    if (this.heldPackageMesh) {
      this.heldPackageAnchor.remove(this.heldPackageMesh)
      this.heldPackageMesh = null
    }
    this.carryingPackage = false

    const stackCount = st.pedestalAnchor.children.length
    if (stackCount < 3) {
      const deliveredBox = this.assets.clone('box', {
        targetHeight: 0.9,
        tintHex: st.project.accentHex,
        tintStrength: 0.45,
      })
      deliveredBox.position.set(0, stackCount * 0.86, 0)
      deliveredBox.rotation.y = stackCount * 0.3
      st.pedestalAnchor.add(deliveredBox)
    }

    st.delivered = true
    this.drawerOpen = true
    this.callbacks.onEventToast(`PACKAGE DELIVERED → ${st.project.name.toUpperCase()}!`, 'emerald')
    this.callbacks.onProjectDelivered(st.project)
  }

  private findNearestStation(): { station: PortStation; dist: number } | null {
    let best: PortStation | null = null
    let bestDist = Infinity
    for (const st of this.stations) {
      const d = Math.hypot(this.courierX - st.dropCenter.x, this.courierZ - st.dropCenter.z)
      if (d < bestDist) {
        bestDist = d
        best = st
      }
    }
    return best ? { station: best, dist: bestDist } : null
  }

  private tick = (now: number): void => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.tick)
    if (this.paused) return

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
    this.lastTime = now
    this.elapsed += dt

    if (this.mixer) this.mixer.update(dt)
    this.updateCourier(dt)
    this.updateSparks(dt)
    this.skyLife.update(dt, this.elapsed, this.courierZ)
    this.updateVisualPulses()
    this.updateCamera(dt)

    this.renderer.render(this.scene, this.camera)

    this.hudEmitTimer += dt
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0
      this.emitHud()
    }
  }

  private updateCourier(dt: number): void {
    if (this.celebrateTimer > 0) {
      this.celebrateTimer -= dt
      return
    }
    if (this.drawerOpen) {
      this.playAnim('idle')
      return
    }

    let mx = this.touchMoveX
    let mz = this.touchMoveZ
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1

    const manualMoving = Math.hypot(mx, mz) > 0.1
    if (manualMoving) {
      this.autoTarget = null
    }

    let sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')

    if (!manualMoving && this.autoTarget) {
      const dx = this.autoTarget.x - this.courierX
      const dz = this.autoTarget.z - this.courierZ
      const dist = Math.hypot(dx, dz)
      if (dist < 1.1) {
        const targetStation = this.autoTarget.deliverStation
        this.autoTarget = null
        if (targetStation) {
          this.deliverToStation(targetStation)
        }
        return
      }
      mx = dx / dist
      mz = dz / dist
      sprinting = true
    }

    const mag = Math.hypot(mx, mz)
    if (mag > 0.05) {
      const nx = mx / mag
      const nz = mz / mag
      const speed = sprinting ? 14.5 : 9.4
      this.courierX = THREE.MathUtils.clamp(this.courierX + nx * speed * dt, -9.8, 9.8)
      this.courierZ = THREE.MathUtils.clamp(this.courierZ + nz * speed * dt, this.pierMinZ, this.pierMaxZ)

      const targetYaw = Math.atan2(nx, nz)
      let diff = targetYaw - this.courierYaw
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.courierYaw += diff * Math.min(1, dt * 12)

      this.playAnim(sprinting ? 'sprint' : 'walk')
    } else {
      this.playAnim('idle')
    }

    // Subtle package bob while walking
    this.heldPackageAnchor.position.y = 1.18 + (mag > 0.05 ? Math.sin(this.elapsed * 12) * 0.08 : 0)

    this.courierRoot.position.set(this.courierX, 0, this.courierZ)
    this.courierRoot.rotation.y = this.courierYaw

    // Check Dispatch Truck pickup pad
    const distDispatch = Math.hypot(this.courierX - this.dispatchCenter.x, this.courierZ - this.dispatchCenter.z)
    if (!this.carryingPackage && distDispatch < 2.8) {
      const next = this.stations.find((s) => !s.delivered) ?? this.stations[0]
      this.equipHeldPackage(next.project.accentHex)
      this.audio.playToken()
      this.spawnSparks(this.courierX, 1.2, this.courierZ)
      this.callbacks.onEventToast('PICKED UP NEW PROJECT PACKAGE!', 'gold')
    }

    // Auto-deliver when walking straight onto a station's glowing drop pad while holding a package!
    if (this.carryingPackage && !this.autoTarget) {
      const near = this.findNearestStation()
      if (near && near.dist < 2.15 && !near.station.delivered) {
        this.deliverToStation(near.station)
      }
    }
  }

  private updateVisualPulses(): void {
    this.dispatchRingMat.opacity = 0.45 + Math.sin(this.elapsed * 4) * 0.25
    for (const st of this.stations) {
      st.ringMat.opacity = st.delivered ? 0.22 : 0.45 + Math.sin(this.elapsed * 3.8 + st.dropCenter.z) * 0.25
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
      s.vy -= 16 * dt
      s.mesh.position.x += s.vx * dt
      s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt)
      s.mesh.position.z += s.vz * dt
      s.mesh.scale.setScalar(Math.max(0.1, s.life * 2))
    }
  }

  private updateCamera(dt: number): void {
    // Warm isometric-chase Golden-Hour Port camera following the courier smoothly
    const desiredPos = new THREE.Vector3(this.courierX * 0.55, 14.5, this.courierZ + 17.5)
    const desiredLook = new THREE.Vector3(this.courierX * 0.4, 1.8, this.courierZ - 4.5)
    const smooth = Math.min(1, dt * 5.2)
    this.camPos.lerp(desiredPos, smooth)
    this.camLook.lerp(desiredLook, smooth)
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
  }

  private emitHud(): void {
    const near = this.findNearestStation()
    const deliveredSlugs = this.stations.filter((s) => s.delivered).map((s) => s.project.slug)
    const distDispatch = Math.hypot(this.courierX - this.dispatchCenter.x, this.courierZ - this.dispatchCenter.z)

    this.callbacks.onHudUpdate({
      deliveredCount: deliveredSlugs.length,
      deliveredSlugs,
      totalProjects: this.stations.length,
      carryingPackage: this.carryingPackage,
      nearestProject: near && near.dist < 4.2 ? near.station.project : null,
      atDispatchDock: distDispatch < 3.5,
    })
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !this.drawerOpen) {
      e.preventDefault()
    }
    this.keys.add(e.code)
    if ((e.code === 'KeyE' || e.code === 'Enter') && !this.drawerOpen) {
      this.interactNearest()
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
