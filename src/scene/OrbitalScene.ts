import * as THREE from 'three'
import type { Project } from '../data/projects'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'
import { buildProjectSatellite, type SatelliteRig } from './nodeGeometries'
import {
  CORE_FRAGMENT_SHADER,
  CORE_VERTEX_SHADER,
  STAR_FRAGMENT_SHADER,
  STAR_VERTEX_SHADER,
} from './shaders'

export interface ScreenAnchor {
  slug: string
  x: number
  y: number
  visible: boolean
  distance: number
}

interface ConduitRig {
  slug: string
  curve: THREE.QuadraticBezierCurve3
  line: THREE.Line
  lineMat: THREE.LineBasicMaterial
  packets: Array<{ mesh: THREE.Mesh; offset: number; speed: number }>
}

export interface OrbitalSceneCallbacks {
  onHoverChange: (slug: string | null) => void
  onSelectProject: (slug: string | null) => void
  onAnchorsUpdate: (anchors: ScreenAnchor[]) => void
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    )
  } catch {
    return false
  }
}

export class OrbitalScene {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private callbacks: OrbitalSceneCallbacks

  private satellites: SatelliteRig[] = []
  private conduits: ConduitRig[] = []
  private hitMeshes: THREE.Object3D[] = []

  private coreShaderMat: THREE.ShaderMaterial
  private starShaderMat: THREE.ShaderMaterial
  private coreWireShell: THREE.Mesh
  private coreRingA: THREE.Mesh
  private coreRingB: THREE.Mesh

  private raycaster = new THREE.Raycaster()
  private pointerNdc = new THREE.Vector2(-99, -99)
  private hoveredSlug: string | null = null
  private focusedSlug: string | null = null
  private reducedMotion = false

  // Camera spherical orbit state (Overview mode)
  private orbitAzimuth = 0.55
  private orbitPolar = 1.18
  private orbitDistance = 15.8
  private isDragging = false
  private pointerDownPos = { x: 0, y: 0 }
  private lastPointer = { x: 0, y: 0 }
  private mouseParallax = { x: 0, y: 0 }

  private currentLookAt = new THREE.Vector3(0, 0, 0)
  private targetLookAt = new THREE.Vector3(0, 0, 0)
  private targetCamPos = new THREE.Vector3(0, 5, 16)

  private clock = new THREE.Clock()
  private rafId = 0
  private resizeObserver: ResizeObserver

  constructor(
    container: HTMLElement,
    projects: Project[],
    callbacks: OrbitalSceneCallbacks,
    reducedMotion = false,
  ) {
    this.container = container
    this.callbacks = callbacks
    this.reducedMotion = reducedMotion

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x04070f)
    this.scene.fog = new THREE.FogExp2(0x04070f, 0.022)

    const width = container.clientWidth || window.innerWidth
    const height = container.clientHeight || window.innerHeight
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160)
    this.camera.position.set(8.2, 5.4, 13.5)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(width, height)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    container.appendChild(this.renderer.domElement)

    // Lighting
    this.scene.add(new THREE.AmbientLight(0x94a3b8, 0.65))
    const keyLight = new THREE.PointLight(0x38bdf8, 42, 40, 1.6)
    keyLight.position.set(0, 3.5, 0)
    this.scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x22c55e, 1.35)
    rimLight.position.set(12, 10, 8)
    this.scene.add(rimLight)

    const fillLight = new THREE.DirectionalLight(0x6366f1, 0.85)
    fillLight.position.set(-14, -6, -10)
    this.scene.add(fillLight)

    // Central Platform Core (Custom GLSL Fresnel shader)
    this.coreShaderMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(0x38bdf8) },
        uColorB: { value: new THREE.Color(0x10b981) },
      },
      transparent: true,
    })
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 5), this.coreShaderMat)
    this.scene.add(coreMesh)

    this.coreWireShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.88, 2),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
      }),
    )
    this.scene.add(this.coreWireShell)

    this.coreRingA = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.018, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 }),
    )
    this.coreRingA.rotation.x = Math.PI * 0.42
    this.scene.add(this.coreRingA)

    this.coreRingB = new THREE.Mesh(
      new THREE.TorusGeometry(2.9, 0.014, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 }),
    )
    this.coreRingB.rotation.set(Math.PI * 0.58, 0.45, 0)
    this.scene.add(this.coreRingB)

    // Architectural Polar Radar Floor
    this.buildRadarFloor()

    // Deep-Space Starfield Shader
    this.starShaderMat = this.buildStarfield()

    // Satellites & Energy Conduits
    for (const project of projects) {
      const rig = buildProjectSatellite(project)
      this.scene.add(rig.root)
      this.satellites.push(rig)
      this.hitMeshes.push(rig.hitMesh)
      this.buildConduit(rig)
    }

    // Bind events
    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    dom.addEventListener('wheel', this.onWheel, { passive: false })

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)

    this.animate()
  }

  private buildRadarFloor(): void {
    const floorGroup = new THREE.Group()
    floorGroup.position.y = -3.8
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x162744,
      transparent: true,
      opacity: 0.55,
    })

    for (const radius of [3.2, 6.2, 8.8, 12.2]) {
      const pts: THREE.Vector3[] = []
      const segments = 96
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius))
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts)
      floorGroup.add(new THREE.Line(geo, lineMat))
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2),
        new THREE.Vector3(Math.cos(a) * 12.2, 0, Math.sin(a) * 12.2),
      ])
      floorGroup.add(new THREE.Line(geo, lineMat))
    }
    this.scene.add(floorGroup)
  }

  private buildStarfield(): THREE.ShaderMaterial {
    const count = 900
    const positions = new Float32Array(count * 3)
    const scales = new Float32Array(count)
    const phases = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      const r = 16 + Math.random() * 48
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.7
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      scales[i] = 0.7 + Math.random() * 1.9
      phases[i] = Math.random() * Math.PI * 2
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))

    const mat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uColor: { value: new THREE.Color(0x93c5fd) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    this.scene.add(new THREE.Points(geo, mat))
    return mat
  }

  private buildConduit(rig: SatelliteRig): void {
    const start = new THREE.Vector3(0, 0, 0)
    const end = rig.root.position.clone()
    const mid = start.clone().lerp(end, 0.5)
    mid.y += rig.project.orbitHeight >= 0 ? 1.45 : -1.25

    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    const points = curve.getPoints(48)
    const geo = new THREE.BufferGeometry().setFromPoints(points)
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(rig.project.accentHex),
      transparent: true,
      opacity: 0.24,
    })
    const line = new THREE.Line(geo, lineMat)
    this.scene.add(line)

    const packetGeo = new THREE.SphereGeometry(0.065, 8, 8)
    const packetMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(rig.project.accentHex) })
    const packets: ConduitRig['packets'] = []
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(packetGeo, packetMat)
      this.scene.add(mesh)
      packets.push({ mesh, offset: i / 3, speed: 0.18 + i * 0.03 })
    }

    this.conduits.push({ slug: rig.project.slug, curve, line, lineMat, packets })
  }

  public setReducedMotion(value: boolean): void {
    this.reducedMotion = value
  }

  public focusProject(slug: string | null): void {
    this.focusedSlug = slug
  }

  public setHoveredFromUI(slug: string | null): void {
    this.hoveredSlug = slug
  }

  public applyTelemetry(telemetry: EcosystemTelemetry): void {
    for (const rig of this.satellites) {
      const svc = telemetry.services[rig.project.statusId]
      const status = svc?.status ?? (rig.project.statusId === 'platform' ? 'operational' : 'unknown')
      rig.statusHaloMaterial.color.set(statusColorHex(status))
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true
    this.pointerDownPos = { x: e.clientX, y: e.clientY }
    this.lastPointer = { x: e.clientX, y: e.clientY }
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1
    this.pointerNdc.set(nx, ny)
    this.mouseParallax.x = nx
    this.mouseParallax.y = ny

    if (this.isDragging && !this.focusedSlug) {
      const dx = e.clientX - this.lastPointer.x
      const dy = e.clientY - this.lastPointer.y
      this.orbitAzimuth -= dx * 0.0055
      this.orbitPolar = THREE.MathUtils.clamp(this.orbitPolar - dy * 0.0045, 0.52, 1.55)
      this.lastPointer = { x: e.clientX, y: e.clientY }
    }

    this.updateRaycastHover()
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return
    this.isDragging = false

    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y)
    if (moved < 6) {
      const rect = this.renderer.domElement.getBoundingClientRect()
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1
      this.pointerNdc.set(nx, ny)
      this.raycaster.setFromCamera(this.pointerNdc, this.camera)
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false)
      if (hits.length > 0) {
        const slug = String(hits[0].object.userData.projectSlug || '')
        if (slug) {
          this.callbacks.onSelectProject(slug)
        }
      }
    }
  }

  private onWheel = (e: WheelEvent): void => {
    if (this.focusedSlug) return
    e.preventDefault()
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + e.deltaY * 0.009, 10.5, 22.5)
  }

  private updateRaycastHover(): void {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false)
    const nextSlug = hits.length > 0 ? String(hits[0].object.userData.projectSlug || '') : null
    if (nextSlug !== this.hoveredSlug) {
      this.hoveredSlug = nextSlug
      this.renderer.domElement.style.cursor = nextSlug ? 'pointer' : this.isDragging ? 'grabbing' : 'grab'
      this.callbacks.onHoverChange(nextSlug)
    }
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth
    const height = this.container.clientHeight || window.innerHeight
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
    const pr = Math.min(window.devicePixelRatio, 2)
    this.renderer.setPixelRatio(pr)
    this.starShaderMat.uniforms.uPixelRatio.value = pr
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime
    const motionScale = this.reducedMotion ? 0.12 : 1.0

    this.coreShaderMat.uniforms.uTime.value = elapsed * motionScale
    this.starShaderMat.uniforms.uTime.value = elapsed * motionScale

    this.coreWireShell.rotation.y += dt * 0.12 * motionScale
    this.coreWireShell.rotation.x += dt * 0.05 * motionScale
    this.coreRingA.rotation.z += dt * 0.2 * motionScale
    this.coreRingB.rotation.z -= dt * 0.15 * motionScale

    // Animate satellites
    for (let i = 0; i < this.satellites.length; i++) {
      const rig = this.satellites[i]
      const isFocused = this.focusedSlug === rig.project.slug
      const isHovered = this.hoveredSlug === rig.project.slug

      // Gentle vertical bobbing
      rig.root.position.y =
        rig.project.orbitHeight + Math.sin(elapsed * 0.9 + i * 1.3) * 0.18 * motionScale

      const targetScale = isFocused ? 1.24 : isHovered ? 1.14 : 1.0
      rig.sculpture.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08)

      rig.accentMaterial.emissiveIntensity = THREE.MathUtils.lerp(
        rig.accentMaterial.emissiveIntensity,
        isFocused ? 0.85 : isHovered ? 0.72 : 0.42,
        0.08,
      )
      rig.wireMaterial.opacity = THREE.MathUtils.lerp(
        rig.wireMaterial.opacity,
        isFocused || isHovered ? 0.65 : 0.3,
        0.08,
      )

      const spinBoost = isFocused || isHovered ? 1.65 : 1.0
      for (const part of rig.animatedParts) {
        part.mesh.rotation.x += dt * part.speedX * spinBoost * motionScale
        part.mesh.rotation.y += dt * part.speedY * spinBoost * motionScale
        part.mesh.rotation.z += dt * part.speedZ * spinBoost * motionScale
      }

      for (const ring of rig.pulseRings) {
        const t = ((elapsed * 0.75 * motionScale + Number(ring.userData.phase || 0)) % (Math.PI * 2)) / (Math.PI * 2)
        const s = 0.85 + t * 0.8
        ring.scale.set(s, s, 1)
        const mat = ring.material as THREE.MeshBasicMaterial
        mat.opacity = (1.0 - t) * 0.65
      }

      const haloPulse = 1.0 + Math.sin(elapsed * 2.2 + i) * 0.04 * motionScale
      rig.statusHalo.scale.set(haloPulse, haloPulse, 1)
      rig.statusHaloMaterial.opacity = isFocused || isHovered ? 0.95 : 0.55
    }

    // Animate conduits & flowing telemetry packets
    for (const conduit of this.conduits) {
      const isActive =
        conduit.slug === this.focusedSlug || conduit.slug === this.hoveredSlug
      const dimmed = Boolean(this.focusedSlug && conduit.slug !== this.focusedSlug)
      conduit.lineMat.opacity = THREE.MathUtils.lerp(
        conduit.lineMat.opacity,
        isActive ? 0.78 : dimmed ? 0.09 : 0.24,
        0.08,
      )

      const speedMult = isActive ? 2.1 : 1.0
      for (const pkt of conduit.packets) {
        const u = (elapsed * pkt.speed * speedMult * motionScale + pkt.offset) % 1.0
        conduit.curve.getPointAt(u, pkt.mesh.position)
        pkt.mesh.visible = !dimmed
      }
    }

    // Camera choreography
    if (this.focusedSlug) {
      const rig = this.satellites.find((s) => s.project.slug === this.focusedSlug)
      if (rig) {
        const pos = rig.root.position.clone()
        const outward = pos.clone().normalize()
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), outward).normalize()
        // Frame satellite cleanly on the left side of viewport while Inspector drawer opens on right
        this.targetCamPos
          .copy(pos)
          .addScaledVector(outward, 4.7)
          .addScaledVector(right, 1.35)
          .add(new THREE.Vector3(0, 0.85, 0))
        this.targetLookAt.copy(pos).addScaledVector(right, 1.15)
      }
    } else {
      if (!this.isDragging && !this.reducedMotion) {
        this.orbitAzimuth += dt * 0.055
      }
      const az = this.orbitAzimuth + this.mouseParallax.x * 0.12
      const pol = THREE.MathUtils.clamp(this.orbitPolar - this.mouseParallax.y * 0.08, 0.52, 1.55)
      this.targetCamPos.set(
        this.orbitDistance * Math.sin(pol) * Math.cos(az),
        this.orbitDistance * Math.cos(pol),
        this.orbitDistance * Math.sin(pol) * Math.sin(az),
      )
      this.targetLookAt.set(0, 0.1, 0)
    }

    this.camera.position.lerp(this.targetCamPos, 0.06)
    this.currentLookAt.lerp(this.targetLookAt, 0.075)
    this.camera.lookAt(this.currentLookAt)

    this.renderer.render(this.scene, this.camera)
    this.emitScreenAnchors()
  }

  private emitScreenAnchors(): void {
    const width = this.container.clientWidth || window.innerWidth
    const height = this.container.clientHeight || window.innerHeight
    const anchors: ScreenAnchor[] = []
    const proj = new THREE.Vector3()

    for (const rig of this.satellites) {
      proj.copy(rig.root.position)
      proj.y += 1.48
      const dist = this.camera.position.distanceTo(rig.root.position)
      proj.project(this.camera)
      const visible = proj.z >= -1 && proj.z <= 1
      anchors.push({
        slug: rig.project.slug,
        x: (proj.x * 0.5 + 0.5) * width,
        y: (-proj.y * 0.5 + 0.5) * height,
        visible,
        distance: dist,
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
    this.renderer.dispose()
    if (dom.parentElement) dom.parentElement.removeChild(dom)
  }
}
