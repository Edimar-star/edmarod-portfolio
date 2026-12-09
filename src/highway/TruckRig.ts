import * as THREE from 'three'
import type { AssetLibrary } from './AssetLibrary'
import type { HighwayStop } from './stops'

export class TruckRig {
  readonly group = new THREE.Group()
  readonly tractorGroup = new THREE.Group()
  readonly trailerPivot = new THREE.Group()
  readonly cargoSocket = new THREE.Group()

  private readonly cabSpinWheels: THREE.Object3D[] = []
  private readonly cabSteerWheels: THREE.Object3D[] = []
  private readonly trailerWheels: THREE.Object3D[] = []
  private readonly brakeLightMats: THREE.MeshStandardMaterial[] = []
  private readonly exhaustPuffs: { mesh: THREE.Mesh; life: number; vx: number; vy: number }[] = []

  private activeContainer: THREE.Group | null = null
  private activeContainerStopId: string | null = null
  private trailerYaw = 0
  private exhaustTimer = 0
  private readonly assets: AssetLibrary

  constructor(assets: AssetLibrary) {
    this.assets = assets
    this.buildTractor()
    this.buildTrailer()
    this.buildExhaustPool()
    this.group.add(this.tractorGroup)
    this.group.add(this.trailerPivot)
  }

  private buildTractor(): void {
    // Kenney truck-flat faces +Z; rotate PI so tractor drives cleanly toward -Z!
    const cab = this.assets.clone('truck-flat', { targetHeight: 2.65 })
    cab.rotation.y = Math.PI
    cab.position.set(0, 0, -2.55)
    this.tractorGroup.add(cab)

    // Collect real Kenney wheel nodes for realistic rotation + front steering
    cab.traverse((obj) => {
      const n = obj.name.toLowerCase()
      if (n.includes('wheel-front')) {
        this.cabSteerWheels.push(obj)
        this.cabSpinWheels.push(obj)
      } else if (n.includes('wheel-back')) {
        this.cabSpinWheels.push(obj)
      }
    })

    // Chrome dual vertical exhaust stacks behind cab
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.82,
      roughness: 0.22,
    })
    for (const side of [-1, 1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.3, 10), chromeMat)
      stack.position.set(side * 1.16, 1.95, -1.7)
      stack.castShadow = true
      this.tractorGroup.add(stack)
    }

    // Golden-hour warm headlights (lens + volumetric light cones + real SpotLight)
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fff8dc',
      emissive: '#ffdf88',
      emissiveIntensity: 3.2,
    })
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#ffe299',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    for (const side of [-0.74, 0.74]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat)
      lamp.position.set(side, 0.88, -4.55)
      this.tractorGroup.add(lamp)

      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.65, 11.5, 16, 1, true), coneMat)
      beam.rotation.x = -Math.PI / 2
      beam.position.set(side, 0.72, -10.2)
      this.tractorGroup.add(beam)
    }

    // Subtle warm headlight SpotLight illuminating road ahead
    const headLight = new THREE.SpotLight('#ffd88a', 4.2, 34, Math.PI / 4.2, 0.55, 1.2)
    headLight.position.set(0, 1.4, -4.2)
    const target = new THREE.Object3D()
    target.position.set(0, 0, -18)
    this.tractorGroup.add(target)
    headLight.target = target
    this.tractorGroup.add(headLight)

    // Amber cab roof clearance markers
    const amberMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.2,
    })
    for (const x of [-0.7, 0, 0.7]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), amberMat)
      m.position.set(x, 2.72, -3.5)
      this.tractorGroup.add(m)
    }
  }

  private buildTrailer(): void {
    // Fifth-wheel hitch pivot behind the cab
    this.trailerPivot.position.set(0, 0, -0.8)

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#282633',
      roughness: 0.58,
      metalness: 0.45,
    })
    const deckTrimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      roughness: 0.4,
    })

    // Main skeletal container flatbed deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 6.75), steelMat)
    deck.position.set(0, 0.94, 3.25)
    deck.castShadow = true
    deck.receiveShadow = true
    this.trailerPivot.add(deck)

    // Corner twist-lock rails & reflective amber side strips
    for (const side of [-1.31, 1.31]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 6.3), deckTrimMat)
      strip.position.set(side, 0.94, 3.25)
      this.trailerPivot.add(strip)
    }

    // Rear underrun bumper + bright ruby brake lights
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.24, 0.18), steelMat)
    bumper.position.set(0, 0.62, 6.58)
    bumper.castShadow = true
    this.trailerPivot.add(bumper)

    const brakeMat = new THREE.MeshStandardMaterial({
      color: '#ff2b45',
      emissive: '#ff1f3d',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
    this.brakeLightMats.push(brakeMat)
    for (const x of [-0.94, -0.62, 0.62, 0.94]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), brakeMat)
      tail.position.set(x, 0.88, 6.64)
      this.trailerPivot.add(tail)
    }

    // Tandem rear trailer wheels using real Kenney CC0 wheel-truck.glb!
    for (const zPos of [4.65, 5.75]) {
      for (const xPos of [-1.18, 1.18]) {
        const wheelHolder = new THREE.Group()
        wheelHolder.position.set(xPos, 0.46, zPos)
        const wheelMesh = this.assets.clone('wheel-truck', { targetHeight: 0.92 })
        // Center wheel vertically around its axle so rotation.x spins cleanly
        wheelMesh.position.y = -0.46
        if (xPos > 0) wheelMesh.rotation.y = Math.PI
        wheelHolder.add(wheelMesh)
        this.trailerPivot.add(wheelHolder)
        this.trailerWheels.push(wheelHolder)
      }
    }

    // Cargo socket sits cleanly on top of the trailer deck (y = 1.08, z = 3.25)
    this.cargoSocket.position.set(0, 1.08, 3.25)
    this.trailerPivot.add(this.cargoSocket)
  }

  private buildExhaustPool(): void {
    const geo = new THREE.SphereGeometry(0.18, 8, 8)
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe2c2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      this.tractorGroup.add(mesh)
      this.exhaustPuffs.push({ mesh, life: 0, vx: 0, vy: 0 })
    }
  }

  loadContainerForStop(stop: HighwayStop): void {
    if (this.activeContainerStopId === stop.id && this.activeContainer) return
    if (this.activeContainer) {
      this.cargoSocket.remove(this.activeContainer)
    }
    const mesh = this.assets.createCargoContainer(
      stop.containerVariant,
      stop.code,
      stop.shortLabel,
      stop.accentHex,
    )
    this.cargoSocket.add(mesh)
    this.activeContainer = mesh
    this.activeContainerStopId = stop.id
  }

  detachActiveContainer(): THREE.Group | null {
    const c = this.activeContainer
    if (!c) return null
    this.cargoSocket.remove(c)
    this.activeContainer = null
    this.activeContainerStopId = null
    return c
  }

  getTrailerYaw(): number {
    return this.trailerYaw
  }

  resetPose(): void {
    this.trailerYaw = 0
    this.trailerPivot.rotation.set(0, 0, 0)
    this.tractorGroup.rotation.set(0, 0, 0)
    this.tractorGroup.position.set(0, 0, 0)
  }

  getActiveContainerWorldCenter(out = new THREE.Vector3()): THREE.Vector3 {
    this.cargoSocket.updateMatrixWorld(true)
    out.set(0, 1.22, 0)
    return this.cargoSocket.localToWorld(out)
  }

  update(
    dt: number,
    speed: number,
    lateralVelocity: number,
    isBraking: boolean,
    isBoosting: boolean,
    elapsed: number,
  ): void {
    // Cab steering & gentle body roll
    const targetSteer = THREE.MathUtils.clamp(-lateralVelocity * 0.055, -0.35, 0.35)
    const cabRoll = THREE.MathUtils.clamp(lateralVelocity * 0.0085, -0.075, 0.075)
    this.tractorGroup.rotation.z = THREE.MathUtils.lerp(this.tractorGroup.rotation.z, cabRoll, Math.min(1, dt * 10))
    this.tractorGroup.rotation.y = THREE.MathUtils.lerp(
      this.tractorGroup.rotation.y,
      -lateralVelocity * 0.018,
      Math.min(1, dt * 10),
    )

    // Subtle diesel suspension hum
    const vib = Math.sin(elapsed * 26) * (0.008 + Math.min(speed, 40) * 0.0005)
    this.tractorGroup.position.y = vib

    // Articulated trailer yaw lags behind cab lateral movement (realistic semi-truck sway!)
    const desiredTrailerYaw = THREE.MathUtils.clamp(lateralVelocity * 0.026, -0.24, 0.24)
    this.trailerYaw = THREE.MathUtils.lerp(this.trailerYaw, desiredTrailerYaw, Math.min(1, dt * 4.5))
    this.trailerPivot.rotation.y = this.trailerYaw
    this.trailerPivot.rotation.z = cabRoll * 0.55

    // Spin wheels proportionally to speed
    const wheelDelta = speed * dt * 1.15
    for (const w of this.cabSpinWheels) {
      w.rotation.x += wheelDelta
    }
    for (const w of this.cabSteerWheels) {
      w.rotation.y = targetSteer
    }
    for (const w of this.trailerWheels) {
      w.rotation.x -= wheelDelta
    }

    // Brake light glow
    const brakeIntensity = isBraking ? 4.4 : 1.25
    for (const mat of this.brakeLightMats) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, brakeIntensity, Math.min(1, dt * 14))
    }

    // Subtle golden-lit exhaust puffs while driving / boosting
    this.exhaustTimer -= dt
    if (this.exhaustTimer <= 0 && speed > 4) {
      this.exhaustTimer = isBoosting ? 0.045 : 0.14
      const puff = this.exhaustPuffs.find((p) => p.life <= 0)
      if (puff) {
        const side = Math.random() > 0.5 ? 1.16 : -1.16
        puff.mesh.position.set(side, 3.18, -1.7)
        puff.mesh.scale.setScalar(isBoosting ? 1.15 : 0.72)
        puff.mesh.visible = true
        puff.life = 0.65
        puff.vx = (Math.random() - 0.5) * 0.6
        puff.vy = 1.6 + Math.random() * 0.7
      }
    }

    for (const puff of this.exhaustPuffs) {
      if (puff.life <= 0) continue
      puff.life -= dt
      if (puff.life <= 0) {
        puff.mesh.visible = false
        continue
      }
      puff.mesh.position.x += puff.vx * dt
      puff.mesh.position.y += puff.vy * dt
      puff.mesh.position.z += (speed * 0.24 + 2.5) * dt
      puff.mesh.scale.addScalar(dt * 1.65)
      const mat = puff.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, (puff.life / 0.65) * (isBoosting ? 0.34 : 0.18))
    }
  }
}
