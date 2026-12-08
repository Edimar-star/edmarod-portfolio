import * as THREE from 'three'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import { buildStationAssembly, type StationRig } from './machines'
import { createCampusGroundMaterial, createFoundryPalette, type FoundryPalette } from './materials'
import { FOUNDRY_STATIONS, TOTAL_GRID_KW, type FoundryStation } from './stations'

export interface StationAnchor {
  id: string
  x: number
  y: number
  visible: boolean
  energized: boolean
}

export interface GridProgress {
  energizedCount: number
  totalCount: number
  activeKw: number
  totalKw: number
  overdrive: boolean
}

interface RailConduit {
  stationId: string
  curve: THREE.LineCurve3
  railMat: THREE.MeshStandardMaterial
  idleIngots: Array<{ mesh: THREE.Mesh; offset: number }>
}

interface DispatchedBillet {
  mesh: THREE.Mesh
  stationId: string
  curve: THREE.LineCurve3
  t: number
}

interface SolarSpark {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
}

export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export class SolarFoundryScene {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private palette: FoundryPalette

  private stations: StationRig[] = []
  private stationMap = new Map<string, StationRig>()
  private hitMeshes: THREE.Object3D[] = []
  private rails: RailConduit[] = []
  private activeBillets: DispatchedBillet[] = []
  private sparks: SolarSpark[] = []

  // Autonomous / Pilotable Mag-Lev Solar Drone
  private droneRoot = new THREE.Group()
  private droneRotors: THREE.Mesh[] = []
  private dronePos = new THREE.Vector3(0, 4.6, 4.2)
  private droneTarget: THREE.Vector3 | null = null
  private droneVel = new THREE.Vector3()
  private keys = new Set<string>()
  private paused = false
  private proximityStationId: string | null = null

  // Camera spherical orbit & smooth focus
  private orbitAzimuth = 0.68
  private orbitPolar = 0.96
  private orbitDistance = 30
  private isDragging = false
  private pointerDown = { x: 0, y: 0 }
  private lastPointer = { x: 0, y: 0 }
  private pointerNdc = new THREE.Vector2(-99, -99)
  private raycaster = new THREE.Raycaster()

  private hoveredId: string | null = null
  private focusedId: string | null = null
  private currentLookAt = new THREE.Vector3(0, 1.2, 1.5)
  private targetLookAt = new THREE.Vector3(0, 1.2, 1.5)
  private targetCamPos = new THREE.Vector3(18, 18, 22)

  // Callbacks
  private callbacks: {
    onHoverChange: (id: string | null) => void
    onSelectStation: (station: FoundryStation) => void
    onProximityChange: (station: FoundryStation | null) => void
    onGridProgress: (progress: GridProgress) => void
    onAnchorsUpdate: (anchors: StationAnchor[]) => void
  }

  private clock = new THREE.Clock()
  private rafId = 0
  private resizeObserver: ResizeObserver

  constructor(
    container: HTMLElement,
    callbacks: SolarFoundryScene['callbacks'],
  ) {
    this.container = container
    this.callbacks = callbacks
    this.palette = createFoundryPalette()

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0xdceaf2)
    this.scene.fog = new THREE.FogExp2(0xdceaf2, 0.0105)

    const w = container.clientWidth || window.innerWidth
    const h = container.clientHeight || window.innerHeight
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 220)
    this.camera.position.copy(this.targetCamPos)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.04
    container.appendChild(this.renderer.domElement)

    // Crisp sunlit architectural lighting (warm daylight + cool sky bounce)
    const hemi = new THREE.HemisphereLight(0xf8fcff, 0xd8c3a5, 0.95)
    this.scene.add(hemi)

    const sun = new THREE.DirectionalLight(0xfff1dc, 1.75)
    sun.position.set(28, 42, 22)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 10
    sun.shadow.camera.far = 120
    const b = 32
    sun.shadow.camera.left = -b
    sun.shadow.camera.right = b
    sun.shadow.camera.top = b
    sun.shadow.camera.bottom = -b
    sun.shadow.bias = -0.0005
    this.scene.add(sun)

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.45)
    fill.position.set(-22, 16, -18)
    this.scene.add(fill)

    this.buildCampusEnvironment()
    this.buildStationsAndRails()
    this.buildSolarDrone()
    this.initSparkPool()

    // Bind input events
    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)

    this.emitGridProgress()
    this.animate()
  }

  private buildCampusEnvironment(): void {
    // Wide sunlit ceramic limestone terrace ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), createCampusGroundMaterial())
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.scene.add(ground)

    // Circular sunken reflecting water canal ringing the central hub (Solarpunk oasis!)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x5ab8d4,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.85,
    })
    const canal = new THREE.Mesh(new THREE.RingGeometry(5.1, 7.2, 64), waterMat)
    canal.rotation.x = -Math.PI / 2
    canal.position.y = 0.025
    canal.receiveShadow = true
    this.scene.add(canal)

    // Outer architectural limestone curb around campus
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(23.5, 0.35, 8, 72),
      this.palette.limestoneDark,
    )
    outerRing.rotation.x = Math.PI / 2
    outerRing.position.y = 0.16
    outerRing.receiveShadow = true
    this.scene.add(outerRing)

    // Perimeter Solar Farm Banks + Stylized Solarpunk Trees
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + 0.12
      const dist = 25.5 + (i % 3) * 2.4
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * dist

      if (i % 3 === 0) {
        // Cobalt photovoltaic solar panel bank
        const bank = new THREE.Group()
        bank.position.set(x, 0, z)
        bank.rotation.y = -angle + Math.PI / 2
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 8), this.palette.brass)
        stand.position.y = 0.55
        stand.castShadow = true
        const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.5), this.palette.solarPanel)
        panel.position.y = 1.25
        panel.rotation.x = 0.45
        panel.castShadow = true
        bank.add(stand, panel)
        this.scene.add(bank)
      } else {
        // Sculpted Solarpunk botanical cypress / umbrella tree
        const tree = new THREE.Group()
        tree.position.set(x, 0, z)
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 7), this.palette.copper)
        trunk.position.y = 0.9
        trunk.castShadow = true
        const canopy1 = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.15 + (i % 2) * 0.28, 0),
          i % 2 === 0 ? this.palette.sageLeaf : this.palette.emeraldLeaf,
        )
        canopy1.position.y = 2.25
        canopy1.scale.set(1.15, 0.85, 1.15)
        canopy1.castShadow = true
        tree.add(trunk, canopy1)
        this.scene.add(tree)
      }
    }
  }

  private buildStationsAndRails(): void {
    for (const st of FOUNDRY_STATIONS) {
      const rig = buildStationAssembly(st, this.palette)
      this.scene.add(rig.root)
      this.stations.push(rig)
      this.stationMap.set(st.id, rig)
      this.hitMeshes.push(rig.hitMesh)
    }

    // Build elevated limestone & copper energy rails from Central Solar Core (0,0) to each outer station
    const core = this.stationMap.get('about')!
    const billetGeo = new THREE.BoxGeometry(0.46, 0.22, 0.34)
    const idleMat = this.palette.moltenGold

    for (const rig of this.stations) {
      if (rig.station.id === 'about') continue
      const p0 = new THREE.Vector3(0, core.station.elevation * 0.6, 0)
      const p1 = new THREE.Vector3(rig.station.x, rig.station.elevation * 0.6, rig.station.z)
      const dir = p1.clone().sub(p0)
      const len = dir.length()
      const mid = p0.clone().add(p1).multiplyScalar(0.5)

      // Walkway bridge deck
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, len), this.palette.limestoneDark)
      bridge.position.copy(mid)
      bridge.lookAt(p1)
      bridge.receiveShadow = true
      bridge.castShadow = true
      this.scene.add(bridge)

      // Central copper power rail strip
      const railMat = new THREE.MeshStandardMaterial({
        color: 0xc87d4b,
        emissive: new THREE.Color(rig.station.accent),
        emissiveIntensity: 0.08,
        metalness: 0.72,
        roughness: 0.3,
      })
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, len - 4.2), railMat)
      rail.position.copy(mid)
      rail.position.y += 0.06
      rail.lookAt(p1.x, p1.y + 0.06, p1.z)
      this.scene.add(rail)

      const curve = new THREE.LineCurve3(
        new THREE.Vector3(0, core.station.elevation + 0.35, 0),
        new THREE.Vector3(rig.station.x, rig.station.elevation + 0.35, rig.station.z),
      )

      const idleIngots: RailConduit['idleIngots'] = []
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(billetGeo, idleMat)
        m.visible = false
        m.castShadow = true
        this.scene.add(m)
        idleIngots.push({ mesh: m, offset: i * 0.5 })
      }

      this.rails.push({ stationId: rig.station.id, curve, railMat, idleIngots })
    }
  }

  private buildSolarDrone(): void {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.32, 8), this.palette.limestone)
    body.castShadow = true
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 0.16, 8), this.palette.copper)
    cap.position.y = 0.22
    const coreLight = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), this.palette.moltenGold)
    coreLight.position.y = -0.14
    this.droneRoot.add(body, cap, coreLight)

    const armOffsets = [
      [0.65, 0.65], [-0.65, 0.65], [0.65, -0.65], [-0.65, -0.65],
    ]
    const rotorMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
    for (const [ax, az] of armOffsets) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.55), this.palette.brass)
      arm.position.set(ax * 0.65, 0.06, az * 0.65)
      arm.rotation.y = Math.atan2(ax, az)
      this.droneRoot.add(arm)

      const rotor = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.36, 16), rotorMat)
      rotor.rotation.x = -Math.PI / 2
      rotor.position.set(ax, 0.16, az)
      this.droneRoot.add(rotor)
      this.droneRotors.push(rotor)
    }

    this.droneRoot.position.copy(this.dronePos)
    this.scene.add(this.droneRoot)
  }

  private initSparkPool(): void {
    const geo = new THREE.OctahedronGeometry(0.16, 0)
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7 })
    }
  }

  private burstSparks(x: number, y: number, z: number, colorHex: string): void {
    let spawned = 0
    for (const sp of this.sparks) {
      if (sp.life > 0) continue
      sp.life = 0.65 + Math.random() * 0.35
      sp.maxLife = sp.life
      sp.mesh.position.set(x, y, z)
      sp.vx = (Math.random() - 0.5) * 6.5
      sp.vy = 3.2 + Math.random() * 4.5
      sp.vz = (Math.random() - 0.5) * 6.5
      ;(sp.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex)
      sp.mesh.visible = true
      spawned++
      if (spawned >= 12) break
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p
    if (p) this.keys.clear()
  }

  public focusStation(id: string | null): void {
    this.focusedId = id
    if (id) {
      const rig = this.stationMap.get(id)
      if (rig) {
        this.droneTarget = new THREE.Vector3(rig.station.x, rig.station.elevation + 3.9, rig.station.z)
        this.dispatchBilletTo(id)
      }
    }
  }

  public dispatchBilletTo(stationId: string): void {
    const rig = this.stationMap.get(stationId)
    if (!rig) return
    if (stationId === 'about') {
      this.energizeStation(stationId)
      return
    }
    const rail = this.rails.find((r) => r.stationId === stationId)
    if (!rail) return

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.44), this.palette.moltenGold)
    mesh.castShadow = true
    this.scene.add(mesh)
    this.activeBillets.push({ mesh, stationId, curve: rail.curve, t: 0 })
  }

  public energizeAll(): void {
    for (const st of FOUNDRY_STATIONS) {
      const rig = this.stationMap.get(st.id)
      if (rig && !rig.energized) {
        this.dispatchBilletTo(st.id)
      }
    }
  }

  private energizeStation(stationId: string): void {
    const rig = this.stationMap.get(stationId)
    if (!rig || rig.energized) return
    rig.energized = true
    this.burstSparks(rig.station.x, rig.station.elevation + 1.8, rig.station.z, rig.station.accent)
    this.emitGridProgress()
  }

  private emitGridProgress(): void {
    let energizedCount = 0
    let activeKw = 0
    for (const rig of this.stations) {
      if (rig.energized) {
        energizedCount++
        activeKw += rig.station.kw
      }
    }
    this.callbacks.onGridProgress({
      energizedCount,
      totalCount: this.stations.length,
      activeKw,
      totalKw: TOTAL_GRID_KW,
      overdrive: energizedCount === this.stations.length,
    })
  }

  public applyTelemetry(telemetry: EcosystemTelemetry): void {
    for (const rig of this.stations) {
      const slug = rig.station.projectSlug
      if (!slug) {
        rig.beaconMaterial.color.set('#10b981')
        rig.beaconMaterial.emissive.set('#10b981')
        continue
      }
      const key = slug === 'engineering-platform' ? 'platform' : slug
      const svc = telemetry.services[key]
      const hex = statusColorHex(svc?.status ?? 'operational')
      rig.beaconMaterial.color.set(hex)
      rig.beaconMaterial.emissive.set(hex)
      rig.beaconMaterial.emissiveIntensity = 0.85
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault()
    }
    this.keys.add(e.code)
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code)
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true
    this.pointerDown = { x: e.clientX, y: e.clientY }
    this.lastPointer = { x: e.clientX, y: e.clientY }
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    )

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointer.x
      const dy = e.clientY - this.lastPointer.y
      this.orbitAzimuth -= dx * 0.0055
      this.orbitPolar = THREE.MathUtils.clamp(this.orbitPolar - dy * 0.0045, 0.52, 1.3)
      this.lastPointer = { x: e.clientX, y: e.clientY }
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false)
    const nextHover = hits.length > 0 ? String(hits[0].object.userData.stationId || '') : null
    if (nextHover !== this.hoveredId) {
      this.hoveredId = nextHover
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : this.isDragging ? 'grabbing' : 'grab'
      this.callbacks.onHoverChange(nextHover)
    }
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return
    this.isDragging = false
    const moved = Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y)
    if (moved < 6) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera)
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false)
      if (hits.length > 0) {
        const id = String(hits[0].object.userData.stationId || '')
        const rig = this.stationMap.get(id)
        if (rig) {
          this.focusStation(id)
          this.callbacks.onSelectStation(rig.station)
        }
      }
    }
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + e.deltaY * 0.015, 16, 44)
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  }

  private updateDrone(dt: number, elapsed: number): void {
    const manualX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0)
    const manualZ =
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0)

    if (!this.paused && (manualX !== 0 || manualZ !== 0)) {
      // Pilot relative to current camera azimuth!
      this.droneTarget = null
      this.focusedId = null
      const sinA = Math.sin(this.orbitAzimuth)
      const cosA = Math.cos(this.orbitAzimuth)
      const worldMoveX = manualX * cosA + manualZ * sinA
      const worldMoveZ = -manualX * sinA + manualZ * cosA
      const vLen = Math.hypot(worldMoveX, worldMoveZ) || 1
      this.droneVel.x = THREE.MathUtils.lerp(this.droneVel.x, (worldMoveX / vLen) * 14, Math.min(1, dt * 7))
      this.droneVel.z = THREE.MathUtils.lerp(this.droneVel.z, (worldMoveZ / vLen) * 14, Math.min(1, dt * 7))
    } else if (this.droneTarget) {
      const diff = this.droneTarget.clone().sub(this.dronePos)
      this.droneVel.x = diff.x * 3.8
      this.droneVel.z = diff.z * 3.8
      if (Math.hypot(diff.x, diff.z) < 0.25) {
        this.droneTarget = null
      }
    } else {
      this.droneVel.multiplyScalar(Math.pow(0.08, dt))
    }

    this.dronePos.x = THREE.MathUtils.clamp(this.dronePos.x + this.droneVel.x * dt, -22, 22)
    this.dronePos.z = THREE.MathUtils.clamp(this.dronePos.z + this.droneVel.z * dt, -22, 24)
    this.dronePos.y = 4.4 + Math.sin(elapsed * 2.6) * 0.22

    this.droneRoot.position.copy(this.dronePos)
    this.droneRoot.rotation.z = THREE.MathUtils.clamp(-this.droneVel.x * 0.025, -0.25, 0.25)
    this.droneRoot.rotation.x = THREE.MathUtils.clamp(this.droneVel.z * 0.025, -0.25, 0.25)
    for (const rotor of this.droneRotors) {
      rotor.rotation.z += dt * 18
    }

    // Check drone proximity to any station (auto-energizes when flying over!)
    let nearest: FoundryStation | null = null
    for (const rig of this.stations) {
      const d = Math.hypot(this.dronePos.x - rig.station.x, this.dronePos.z - rig.station.z)
      if (d <= rig.station.platformRadius + 0.6) {
        nearest = rig.station
        if (!rig.energized) {
          this.dispatchBilletTo(rig.station.id)
        }
        break
      }
    }
    if (nearest?.id !== this.proximityStationId) {
      this.proximityStationId = nearest?.id ?? null
      this.callbacks.onProximityChange(nearest)
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime

    this.updateDrone(dt, elapsed)

    // Update dispatched golden billets traveling along copper rails
    for (let i = this.activeBillets.length - 1; i >= 0; i--) {
      const b = this.activeBillets[i]
      b.t += dt * 1.45
      if (b.t >= 1) {
        this.scene.remove(b.mesh)
        this.activeBillets.splice(i, 1)
        this.energizeStation(b.stationId)
      } else {
        b.curve.getPointAt(b.t, b.mesh.position)
        b.mesh.rotation.y += dt * 4
      }
    }

    // Update stations & continuous rails
    for (const rig of this.stations) {
      const targetPower = rig.energized ? 1 : 0
      rig.energyLevel = THREE.MathUtils.lerp(rig.energyLevel, targetPower, Math.min(1, dt * 3.5))
      rig.updateMachine(dt, elapsed, rig.energyLevel)

      const isFocusOrHover = rig.station.id === this.focusedId || rig.station.id === this.hoveredId
      rig.ringMaterial.opacity = isFocusOrHover
        ? 0.95
        : rig.energized
          ? 0.65 + Math.sin(elapsed * 2.5) * 0.15
          : 0.22
    }

    for (const rail of this.rails) {
      const rig = this.stationMap.get(rail.stationId)!
      rail.railMat.emissiveIntensity = THREE.MathUtils.lerp(
        rail.railMat.emissiveIntensity,
        rig.energized ? 0.55 : 0.05,
        Math.min(1, dt * 4),
      )
      for (const ingot of rail.idleIngots) {
        ingot.mesh.visible = rig.energized
        if (rig.energized) {
          const u = (elapsed * 0.22 + ingot.offset) % 1
          rail.curve.getPointAt(u, ingot.mesh.position)
          ingot.mesh.rotation.y = elapsed * 2
        }
      }
    }

    // Update golden solar sparks
    for (const sp of this.sparks) {
      if (sp.life <= 0) continue
      sp.life -= dt
      if (sp.life <= 0) {
        sp.mesh.visible = false
        continue
      }
      sp.mesh.position.x += sp.vx * dt
      sp.vy -= 11 * dt
      sp.mesh.position.y += sp.vy * dt
      sp.mesh.position.z += sp.vz * dt
      sp.mesh.rotation.y += dt * 6
      ;(sp.mesh.material as THREE.MeshBasicMaterial).opacity = sp.life / sp.maxLife
    }

    // Smooth architectural camera
    if (this.focusedId) {
      const rig = this.stationMap.get(this.focusedId)
      if (rig) {
        const sx = rig.station.x
        const sz = rig.station.z
        // Offset camera nicely so the focused machine sits in the left viewport beside the drawer
        this.targetLookAt.set(sx + 2.2, rig.station.elevation + 1.4, sz)
        this.targetCamPos.set(sx + 10.5, rig.station.elevation + 9.2, sz + 11.5)
      }
    } else {
      const followX = this.dronePos.x * 0.35
      const followZ = this.dronePos.z * 0.35 + 1.5
      this.targetLookAt.set(followX, 1.1, followZ)
      this.targetCamPos.set(
        followX + this.orbitDistance * Math.sin(this.orbitPolar) * Math.sin(this.orbitAzimuth),
        this.orbitDistance * Math.cos(this.orbitPolar),
        followZ + this.orbitDistance * Math.sin(this.orbitPolar) * Math.cos(this.orbitAzimuth),
      )
    }

    this.camera.position.lerp(this.targetCamPos, Math.min(1, dt * 4.5))
    this.currentLookAt.lerp(this.targetLookAt, Math.min(1, dt * 5.5))
    this.camera.lookAt(this.currentLookAt)

    this.renderer.render(this.scene, this.camera)
    this.emitAnchors()
  }

  private emitAnchors(): void {
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    const anchors: StationAnchor[] = []
    const proj = new THREE.Vector3()

    for (const rig of this.stations) {
      proj.set(rig.station.x, rig.station.elevation + 3.55, rig.station.z)
      proj.project(this.camera)
      anchors.push({
        id: rig.station.id,
        x: (proj.x * 0.5 + 0.5) * w,
        y: (-proj.y * 0.5 + 0.5) * h,
        visible: proj.z >= -1 && proj.z <= 1,
        energized: rig.energized,
      })
    }
    this.callbacks.onAnchorsUpdate(anchors)
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId)
    this.resizeObserver.disconnect()
    const dom = this.renderer.domElement
    dom.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    dom.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.renderer.dispose()
    if (dom.parentElement) dom.parentElement.removeChild(dom)
  }
}
