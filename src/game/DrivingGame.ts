import * as THREE from 'three'
import type { EcosystemTelemetry } from '../services/status'
import { DioramaWorld } from './DioramaWorld'
import { buildRallyBuggy, type BuggyParts } from './RallyBuggy'
import { WORLD_ZONES, ZONE_BY_ID, type WorldZone } from './worldZones'

export interface GameHudSnapshot {
  speedKmh: number
  boostPct: number
  x: number
  z: number
  heading: number
  starsCollected: number
  starsTotal: number
  propsKnocked: number
  propsTotal: number
  activeZone: WorldZone | null
}

interface DustPuff {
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

export class DrivingGame {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private sunLight: THREE.DirectionalLight
  private world: DioramaWorld
  private buggy: BuggyParts

  // Car kinematic state
  private carX = 0
  private carY = 0
  private carZ = 5.5
  private carVy = 0
  private heading = Math.PI // facing north (-Z) toward Start Gantry & Experience Highway
  private speed = 0
  private steerAngle = 0
  private boostEnergy = 100
  private isAirborne = false
  private paused = false

  // Inputs
  private keys = new Set<string>()
  private virtualInput = { throttle: 0, steer: 0, boost: false }

  // Dust particle pool
  private dustPool: DustPuff[] = []
  private dustSpawnAcc = 0

  // Camera tracking
  private camPos = new THREE.Vector3(0, 14, 19)
  private camLook = new THREE.Vector3(0, 0.8, 3)

  // Zone / HUD callbacks
  private activeZone: WorldZone | null = null
  private onHudUpdate: (snap: GameHudSnapshot) => void
  private onZoneEnter: (zone: WorldZone | null) => void
  private onStarCollect: (count: number, total: number) => void
  private hudTimer = 0

  private clock = new THREE.Clock()
  private rafId = 0
  private resizeObserver: ResizeObserver

  constructor(
    container: HTMLElement,
    callbacks: {
      onHudUpdate: (snap: GameHudSnapshot) => void
      onZoneEnter: (zone: WorldZone | null) => void
      onStarCollect: (count: number, total: number) => void
    },
  ) {
    this.container = container
    this.onHudUpdate = callbacks.onHudUpdate
    this.onZoneEnter = callbacks.onZoneEnter
    this.onStarCollect = callbacks.onStarCollect

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0xf7cfa6)
    this.scene.fog = new THREE.FogExp2(0xf5caa0, 0.0085)

    const w = container.clientWidth || window.innerWidth
    const h = container.clientHeight || window.innerHeight
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 220)
    this.camera.position.copy(this.camPos)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.06
    container.appendChild(this.renderer.domElement)

    // Warm Golden-Hour Lighting
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0xb86f3e, 0.92)
    this.scene.add(hemi)

    this.sunLight = new THREE.DirectionalLight(0xffe6c2, 1.85)
    this.sunLight.position.set(28, 38, 22)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.camera.near = 6
    this.sunLight.shadow.camera.far = 115
    const sBound = 36
    this.sunLight.shadow.camera.left = -sBound
    this.sunLight.shadow.camera.right = sBound
    this.sunLight.shadow.camera.top = sBound
    this.sunLight.shadow.camera.bottom = -sBound
    this.sunLight.shadow.bias = -0.0005
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    // Build sunlit diorama world & rally buggy
    this.world = new DioramaWorld()
    this.scene.add(this.world.group)

    this.buggy = buildRallyBuggy()
    this.buggy.root.position.set(this.carX, this.carY, this.carZ)
    this.buggy.root.rotation.y = this.heading
    this.scene.add(this.buggy.root)

    this.initDustPool()

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)

    this.animate()
  }

  private initDustPool(): void {
    const geo = new THREE.DodecahedronGeometry(0.24, 0)
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf7dfc4,
        transparent: true,
        opacity: 0,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.scene.add(mesh)
      this.dustPool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 })
    }
  }

  private spawnDust(x: number, y: number, z: number, boost: boolean): void {
    const slot = this.dustPool.find((d) => d.life <= 0)
    if (!slot) return
    slot.life = boost ? 0.55 : 0.42
    slot.maxLife = slot.life
    slot.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.18, z + (Math.random() - 0.5) * 0.6)
    slot.vx = (Math.random() - 0.5) * 1.4
    slot.vy = 1.2 + Math.random() * 1.1
    slot.vz = (Math.random() - 0.5) * 1.4
    ;(slot.mesh.material as THREE.MeshBasicMaterial).color.set(boost ? 0xfde68a : 0xf6dfc2)
    slot.mesh.scale.setScalar(boost ? 1.1 : 0.8)
    slot.mesh.visible = true
  }

  public setPaused(p: boolean): void {
    this.paused = p
    if (p) this.keys.clear()
  }

  public setVirtualInput(throttle: number, steer: number, boost: boolean): void {
    this.virtualInput.throttle = throttle
    this.virtualInput.steer = steer
    this.virtualInput.boost = boost
  }

  public teleportToZone(zoneId: string): void {
    const zone = ZONE_BY_ID[zoneId]
    if (!zone) return
    this.carX = zone.x
    this.carZ = zone.z
    this.carY = 0
    this.carVy = 0
    this.speed = 0
    this.heading = zone.spawnHeading
    this.isAirborne = false
    this.activeZone = zone
    this.onZoneEnter(zone)
  }

  public resetWorld(): void {
    this.carX = 0
    this.carY = 0
    this.carZ = 5.5
    this.carVy = 0
    this.heading = Math.PI
    this.speed = 0
    this.boostEnergy = 100
    this.world.resetProps()
  }

  public applyTelemetry(telemetry: EcosystemTelemetry): void {
    this.world.applyTelemetry(telemetry)
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return
    const code = e.code
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault()
    }
    this.keys.add(code)
    if (code === 'KeyR') {
      this.carX = 0
      this.carY = 0.5
      this.carZ = 5.5
      this.carVy = 0
      this.speed = 0
      this.heading = Math.PI
    }
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code)
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  }

  private updateCarPhysics(dt: number): void {
    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.virtualInput.throttle
    const steerInput =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) +
      this.virtualInput.steer
    const wantsBoost =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space') || this.virtualInput.boost) &&
      !this.paused

    const throttle = THREE.MathUtils.clamp(this.paused ? 0 : fwd, -1, 1)
    const steer = THREE.MathUtils.clamp(this.paused ? 0 : steerInput, -1, 1)
    const boosting = wantsBoost && this.boostEnergy > 4 && Math.abs(throttle) > 0.1

    if (boosting) {
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 38)
    } else {
      this.boostEnergy = Math.min(100, this.boostEnergy + dt * 22)
    }

    const maxForward = boosting ? 27.5 : 18.5
    const maxReverse = -9.5
    const accel = boosting ? 32 : 21

    if (throttle > 0.05) {
      this.speed += throttle * accel * dt
    } else if (throttle < -0.05) {
      this.speed += throttle * (this.speed > 1 ? 30 : 16) * dt
    } else {
      // Smooth rolling drag
      this.speed *= Math.pow(0.18, dt)
      if (Math.abs(this.speed) < 0.08) this.speed = 0
    }
    this.speed = THREE.MathUtils.clamp(this.speed, maxReverse, maxForward)

    // Smooth steering (proportional to speed, inverted when reversing)
    const targetSteer = steer * 0.52
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 11))
    const turnRate = 2.45 * Math.min(1, Math.abs(this.speed) / 5.5) * (this.speed >= 0 ? 1 : -1)
    if (!this.isAirborne) {
      this.heading += this.steerAngle * turnRate * dt
    } else {
      this.heading += this.steerAngle * turnRate * 0.25 * dt
    }

    // Move car in XZ
    const dirX = Math.sin(this.heading)
    const dirZ = Math.cos(this.heading)
    this.carX += dirX * this.speed * dt
    this.carZ += dirZ * this.speed * dt

    // Soft island perimeter fence (radius ~36)
    const distFromCenter = Math.hypot(this.carX, this.carZ)
    if (distFromCenter > 35.5) {
      const pull = 35.5 / distFromCenter
      this.carX *= pull
      this.carZ *= pull
      this.speed *= -0.35
    }

    // Ramp elevation & jump gravity
    const ramp = this.world.getRampHeightAt(this.carX, this.carZ)
    if (this.carY <= ramp.height + 0.06 && this.carVy <= 0) {
      this.carY = ramp.height
      if (ramp.slopeBoost > 0 && Math.abs(this.speed) > 8) {
        this.carVy = ramp.slopeBoost * (Math.abs(this.speed) / 16)
        this.isAirborne = true
      } else {
        this.carVy = 0
        this.isAirborne = false
      }
    } else {
      this.carVy -= 19.5 * dt
      this.carY += this.carVy * dt
      this.isAirborne = true
      if (this.carY <= ramp.height) {
        this.carY = ramp.height
        if (this.carVy < -5) {
          this.spawnDust(this.carX, this.carY, this.carZ, true)
        }
        this.carVy = 0
        this.isAirborne = false
      }
    }

    // Visual wheel spin, front steer, body roll/pitch, brake lights, boost flame
    this.buggy.root.position.set(this.carX, this.carY, this.carZ)
    this.buggy.root.rotation.y = this.heading
    this.buggy.frontLeftPivot.rotation.y = this.steerAngle
    this.buggy.frontRightPivot.rotation.y = this.steerAngle
    for (const w of this.buggy.wheels) {
      w.rotation.x += this.speed * dt * 2.1
    }

    const targetRoll = -this.steerAngle * (this.speed / 18) * 0.22
    const targetPitch = this.isAirborne
      ? THREE.MathUtils.clamp(-this.carVy * 0.045, -0.32, 0.32)
      : -throttle * 0.055
    this.buggy.body.rotation.z = THREE.MathUtils.lerp(this.buggy.body.rotation.z, targetRoll, Math.min(1, dt * 10))
    this.buggy.body.rotation.x = THREE.MathUtils.lerp(this.buggy.body.rotation.x, targetPitch, Math.min(1, dt * 10))

    this.buggy.brakeLightMat.emissiveIntensity = throttle < -0.05 ? 2.2 : 0.35
    for (const f of this.buggy.boostFlames) {
      f.visible = boosting
      if (boosting) {
        f.scale.set(1, 0.8 + Math.random() * 0.6, 1)
      }
    }

    // Spawn dust puffs behind rear tires
    if (!this.isAirborne && Math.abs(this.speed) > 4) {
      this.dustSpawnAcc += dt * (boosting ? 28 : 13)
      while (this.dustSpawnAcc >= 1) {
        this.dustSpawnAcc -= 1
        this.spawnDust(this.carX - dirX * 1.4, this.carY, this.carZ - dirZ * 1.4, boosting)
      }
    }

    // FOV boost kick
    const targetFov = boosting ? 51 : 44 + Math.min(3.5, Math.abs(this.speed) * 0.14)
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6))
    this.camera.updateProjectionMatrix()
  }

  private updatePropsAndStars(dt: number): void {
    const carRadius = 1.45
    const dirX = Math.sin(this.heading)
    const dirZ = Math.cos(this.heading)

    for (const p of this.world.props) {
      const dx = p.x - this.carX
      const dz = p.z - this.carZ
      const dist = Math.hypot(dx, dz)
      const minDist = carRadius + p.radius

      if (dist < minDist && dist > 0.001 && this.carY < 1.8) {
        const nx = dx / dist
        const nz = dz / dist
        const impact = Math.max(7.5, Math.abs(this.speed) * 1.15)
        p.vx = nx * impact + dirX * this.speed * 0.45
        p.vz = nz * impact + dirZ * this.speed * 0.45
        p.vy = 3.2 + Math.min(5.5, Math.abs(this.speed) * 0.25)
        p.vrx = (Math.random() - 0.5) * 12
        p.vrz = (Math.random() - 0.5) * 12
        p.knocked = true
      }

      if (Math.abs(p.vx) > 0.05 || Math.abs(p.vz) > 0.05 || p.y > p.halfHeight + 0.01 || Math.abs(p.vy) > 0.05) {
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.vy -= 18 * dt
        p.y += p.vy * dt
        p.rx += p.vrx * dt
        p.rz += p.vrz * dt

        if (p.y < p.halfHeight) {
          p.y = p.halfHeight
          p.vy = Math.abs(p.vy) > 1.8 ? -p.vy * 0.32 : 0
          p.vx *= 0.8
          p.vz *= 0.8
          p.vrx *= 0.72
          p.vrz *= 0.72
        }

        p.vx *= Math.pow(0.28, dt)
        p.vz *= Math.pow(0.28, dt)
        p.mesh.position.set(p.x, p.y, p.z)
        p.mesh.rotation.set(p.rx, 0, p.rz)
      }
    }

    // Collect stars
    for (const s of this.world.stars) {
      if (s.collected) continue
      const d = Math.hypot(s.x - this.carX, s.z - this.carZ)
      if (d < 2.25 && Math.abs(s.baseY - (this.carY + 0.9)) < 2.2) {
        s.collected = true
        s.mesh.visible = false
        for (let i = 0; i < 6; i++) this.spawnDust(s.x, s.baseY, s.z, true)
        const count = this.world.stars.filter((st) => st.collected).length
        this.onStarCollect(count, this.world.stars.length)
      }
    }

    // Update dust puffs
    for (const d of this.dustPool) {
      if (d.life <= 0) continue
      d.life -= dt
      if (d.life <= 0) {
        d.mesh.visible = false
        continue
      }
      d.mesh.position.x += d.vx * dt
      d.mesh.position.y += d.vy * dt
      d.mesh.position.z += d.vz * dt
      const t = d.life / d.maxLife
      d.mesh.scale.setScalar(0.5 + (1 - t) * 1.4)
      ;(d.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.55
    }
  }

  private checkActiveZone(): void {
    let found: WorldZone | null = null
    for (const z of WORLD_ZONES) {
      if (Math.hypot(this.carX - z.x, this.carZ - z.z) <= z.radius) {
        found = z
        break
      }
    }
    if (found?.id !== this.activeZone?.id) {
      this.activeZone = found
      this.onZoneEnter(found)
    }
  }

  private updateCameraAndShadow(dt: number): void {
    const dirX = Math.sin(this.heading)
    const dirZ = Math.cos(this.heading)

    // Warm Bruno-Simon diorama 3/4 elevated chase angle
    const desiredCam = new THREE.Vector3(
      this.carX - dirX * 9.2 + 5.5,
      this.carY + 11.2,
      this.carZ - dirZ * 9.2 + 9.5,
    )
    const desiredLook = new THREE.Vector3(
      this.carX + dirX * (2.6 + Math.abs(this.speed) * 0.14),
      this.carY + 0.9,
      this.carZ + dirZ * (2.6 + Math.abs(this.speed) * 0.14),
    )

    this.camPos.lerp(desiredCam, Math.min(1, dt * 4.2))
    this.camLook.lerp(desiredLook, Math.min(1, dt * 6.0))
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)

    // Keep crisp sun shadow frustum centered around the buggy
    this.sunLight.position.set(this.carX + 26, 36, this.carZ + 20)
    this.sunLight.target.position.set(this.carX, 0, this.carZ)
    this.sunLight.target.updateMatrixWorld()
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const elapsed = this.clock.elapsedTime

    this.updateCarPhysics(dt)
    this.updatePropsAndStars(dt)
    this.checkActiveZone()
    this.world.update(dt, elapsed, this.activeZone?.id ?? null)
    this.updateCameraAndShadow(dt)

    this.renderer.render(this.scene, this.camera)

    this.hudTimer += dt
    if (this.hudTimer >= 0.06) {
      this.hudTimer = 0
      this.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.speed) * 4.2),
        boostPct: Math.round(this.boostEnergy),
        x: this.carX,
        z: this.carZ,
        heading: this.heading,
        starsCollected: this.world.stars.filter((s) => s.collected).length,
        starsTotal: this.world.stars.length,
        propsKnocked: this.world.props.filter((p) => p.knocked).length,
        propsTotal: this.world.props.length,
        activeZone: this.activeZone,
      })
    }
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId)
    this.resizeObserver.disconnect()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.renderer.dispose()
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement)
    }
  }
}
