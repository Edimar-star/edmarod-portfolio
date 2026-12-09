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
  private headSpotLight: THREE.SpotLight | null = null
  private headBeamMat: THREE.MeshBasicMaterial | null = null
  private headLensMat: THREE.MeshStandardMaterial | null = null
  private roofAmberMat: THREE.MeshStandardMaterial | null = null
  private rearAmberLeftMat: THREE.MeshStandardMaterial | null = null
  private rearAmberRightMat: THREE.MeshStandardMaterial | null = null
  private hornRingMesh: THREE.Mesh | null = null
  private hornRingLife = 0
  private baseHeadSpot = 4.5
  private baseHeadBeam = 0.15
  headlightsOn = true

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
    const cab = this.assets.clone('truck-flat', { targetHeight: 2.68 })
    cab.rotation.y = Math.PI
    cab.position.set(0, 0, -2.55)

    // Paint the tractor body in bold metallic Freight Crimson-Coral while keeping wheels dark rubber!
    const paintColor = new THREE.Color('#d94624')
    cab.traverse((obj) => {
      const n = obj.name.toLowerCase()
      if (n.includes('wheel-front')) {
        this.cabSteerWheels.push(obj)
        this.cabSpinWheels.push(obj)
      } else if (n.includes('wheel-back')) {
        this.cabSpinWheels.push(obj)
      } else if ((obj as THREE.Mesh).isMesh && !n.includes('wheel')) {
        const mesh = obj as THREE.Mesh
        if (mesh.material instanceof THREE.MeshStandardMaterial) {
          const mat = mesh.material.clone()
          mat.color.lerp(paintColor, 0.58)
          mat.roughness = 0.36
          mat.metalness = 0.28
          mesh.material = mat
        }
      }
    })
    this.tractorGroup.add(cab)

    // Custom sculpted front semi-truck livery: hood accent, aero roof deflector, chrome grille & visor!
    const liveryRed = new THREE.MeshStandardMaterial({
      color: '#c93818',
      roughness: 0.3,
      metalness: 0.35,
    })
    const liveryGold = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#d97706',
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.45,
    })
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.86,
      roughness: 0.18,
    })
    const darkGlassMat = new THREE.MeshStandardMaterial({
      color: '#171324',
      roughness: 0.12,
      metalness: 0.65,
    })

    // Sculpted aero roof wind-deflector fairing on top of cab
    const aeroFairing = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.52, 1.55), liveryRed)
    aeroFairing.position.set(0, 2.74, -2.75)
    aeroFairing.rotation.x = 0.22
    aeroFairing.castShadow = true
    this.tractorGroup.add(aeroFairing)

    // Golden racing stripe wrapping hood nose & fairing
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.6), liveryGold)
    goldBand.position.set(0, 2.52, -2.78)
    this.tractorGroup.add(goldBand)

    // Bold front chrome radiator grille + painted front bumper + sun visor
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 0.16), chromeMat)
    grilleFrame.position.set(0, 1.16, -4.64)
    grilleFrame.castShadow = true
    this.tractorGroup.add(grilleFrame)

    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.19), darkGlassMat)
      slat.position.set(0, 1.16 + i * 0.12, -4.65)
      this.tractorGroup.add(slat)
    }

    // Heavy chrome front highway bull-bumper
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.28, 0.24), chromeMat)
    frontBumper.position.set(0, 0.54, -4.7)
    frontBumper.castShadow = true
    this.tractorGroup.add(frontBumper)

    // Front emblem badge on nose
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.21), liveryGold)
    emblem.position.set(0, 1.62, -4.62)
    this.tractorGroup.add(emblem)

    // Sun visor above windshield + side mirrors
    const visor = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.12, 0.34), liveryRed)
    visor.position.set(0, 2.48, -3.92)
    visor.rotation.x = -0.25
    this.tractorGroup.add(visor)

    for (const side of [-1, 1]) {
      const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), chromeMat)
      mirrorArm.position.set(side * 1.18, 1.98, -3.55)
      this.tractorGroup.add(mirrorArm)

      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.18), chromeMat)
      mirrorHead.position.set(side * 1.32, 1.98, -3.55)
      this.tractorGroup.add(mirrorHead)

      // Dual vertical chrome exhaust stacks behind cab
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 2.45, 10), chromeMat)
      stack.position.set(side * 1.18, 2.02, -1.72)
      stack.castShadow = true
      this.tractorGroup.add(stack)
    }

    // Golden-hour warm headlights + volumetric light cones
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fff8dc',
      emissive: '#ffdf88',
      emissiveIntensity: 3.2,
    })
    this.headLensMat = headMat
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#ffe299',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.headBeamMat = coneMat
    for (const side of [-0.78, 0.78]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.1), headMat)
      lamp.position.set(side, 0.92, -4.66)
      this.tractorGroup.add(lamp)

      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.65, 11.5, 16, 1, true), coneMat)
      beam.rotation.x = -Math.PI / 2
      beam.position.set(side, 0.72, -10.3)
      this.tractorGroup.add(beam)
    }

    const headLight = new THREE.SpotLight('#ffd88a', 4.4, 46, Math.PI / 4.0, 0.55, 1.1)
    headLight.position.set(0, 1.4, -4.3)
    const target = new THREE.Object3D()
    target.position.set(0, 0, -20)
    this.tractorGroup.add(target)
    headLight.target = target
    this.tractorGroup.add(headLight)
    this.headSpotLight = headLight

    // Visual acoustic wave ring expanding from cab when player blasts the Air Horn!
    const hornRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 32),
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    hornRing.rotation.x = -Math.PI / 2
    hornRing.position.set(0, 2.2, -3.8)
    hornRing.visible = false
    this.tractorGroup.add(hornRing)
    this.hornRingMesh = hornRing

    // Amber cab roof clearance markers
    const amberMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 2.4,
    })
    this.roofAmberMat = amberMat
    for (const x of [-0.7, 0, 0.7]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), amberMat)
      m.position.set(x, 3.04, -3.45)
      this.tractorGroup.add(m)
    }
  }

  private buildTrailer(): void {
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

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 6.75), steelMat)
    deck.position.set(0, 0.94, 3.25)
    deck.castShadow = true
    deck.receiveShadow = true
    this.trailerPivot.add(deck)

    for (const side of [-1.31, 1.31]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 6.3), deckTrimMat)
      strip.position.set(side, 0.94, 3.25)
      this.trailerPivot.add(strip)
    }

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.24, 0.18), steelMat)
    bumper.position.set(0, 0.62, 6.58)
    bumper.castShadow = true
    this.trailerPivot.add(bumper)

    // Inner pair: Ruby-red brake lights; Outer pair: Glowing amber-yellow turn/marker lights!
    const brakeMat = new THREE.MeshStandardMaterial({
      color: '#ff2b45',
      emissive: '#ff1f3d',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
    this.brakeLightMats.push(brakeMat)
    for (const x of [-0.6, 0.6]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), brakeMat)
      tail.position.set(x, 0.88, 6.64)
      this.trailerPivot.add(tail)
    }

    this.rearAmberLeftMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
    this.rearAmberRightMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
    const amberLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), this.rearAmberLeftMat)
    amberLeft.position.set(-0.96, 0.88, 6.64)
    this.trailerPivot.add(amberLeft)

    const amberRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), this.rearAmberRightMat)
    amberRight.position.set(0.96, 0.88, 6.64)
    this.trailerPivot.add(amberRight)

    for (const zPos of [4.65, 5.75]) {
      for (const xPos of [-1.18, 1.18]) {
        const wheelHolder = new THREE.Group()
        wheelHolder.position.set(xPos, 0.46, zPos)
        const wheelMesh = this.assets.clone('wheel-truck', { targetHeight: 0.92 })
        wheelMesh.position.y = -0.46
        if (xPos > 0) wheelMesh.rotation.y = Math.PI
        wheelHolder.add(wheelMesh)
        this.trailerPivot.add(wheelHolder)
        this.trailerWheels.push(wheelHolder)
      }
    }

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

  /**
   * Attaches a container that was physically lowered onto the deck by the gantry crane!
   */
  attachContainerFromCrane(mesh: THREE.Group, stopId: string): void {
    if (this.activeContainer) {
      this.cargoSocket.remove(this.activeContainer)
    }
    mesh.position.set(0, 0, 0)
    mesh.rotation.set(0, 0, 0)
    this.cargoSocket.add(mesh)
    this.activeContainer = mesh
    this.activeContainerStopId = stopId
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

  setHeadlightStrength(spotIntensity: number, beamOpacity: number): void {
    this.baseHeadSpot = spotIntensity
    this.baseHeadBeam = beamOpacity
    this.applyHeadlightsVisual()
  }

  setHeadlightsEnabled(on: boolean): void {
    this.headlightsOn = on
    this.applyHeadlightsVisual()
  }

  private applyHeadlightsVisual(): void {
    const active = this.headlightsOn
    // Even in Daytime, turning lights manually ON gives crisp visible headlights!
    const spot = active ? Math.max(this.baseHeadSpot, 5.2) : 0
    const beam = active ? Math.max(this.baseHeadBeam, 0.14) : 0
    if (this.headSpotLight) this.headSpotLight.intensity = spot
    if (this.headBeamMat) this.headBeamMat.opacity = beam
    if (this.headLensMat) this.headLensMat.emissiveIntensity = active ? 3.6 : 0.08
    if (this.roofAmberMat) this.roofAmberMat.emissiveIntensity = active ? 2.4 : 0.15
  }

  triggerHornPulse(): void {
    this.hornRingLife = 0.55
    if (this.hornRingMesh) {
      this.hornRingMesh.visible = true
      this.hornRingMesh.scale.setScalar(1)
    }
  }

  resetPose(): void {
    this.trailerYaw = 0
    this.group.rotation.set(0, 0, 0)
    this.trailerPivot.rotation.set(0, 0, 0)
    this.tractorGroup.rotation.set(0, 0, 0)
    this.tractorGroup.position.set(0, 0, 0)
  }

  update(
    dt: number,
    speed: number,
    lateralVelocity: number,
    isBraking: boolean,
    isBoosting: boolean,
    elapsed: number,
  ): void {
    // Realistic kinematic cab steering, suspension body roll, and trailing articulated trailer sway!
    const targetSteer = THREE.MathUtils.clamp(-lateralVelocity * 0.052, -0.38, 0.38)
    const cabRoll = THREE.MathUtils.clamp(lateralVelocity * 0.0072, -0.065, 0.065)
    this.tractorGroup.rotation.z = THREE.MathUtils.lerp(this.tractorGroup.rotation.z, cabRoll, Math.min(1, dt * 8))
    // Keep tractor local yaw subtle because HighwayGame now rotates the full rig smoothly along the real heading!
    this.tractorGroup.rotation.y = THREE.MathUtils.lerp(
      this.tractorGroup.rotation.y,
      -lateralVelocity * 0.006,
      Math.min(1, dt * 8),
    )

    const vib = Math.sin(elapsed * 26) * (0.008 + Math.min(speed, 40) * 0.0005)
    this.tractorGroup.position.y = vib

    // Articulated 5th-wheel trailer lags realistically behind cab turns (true semi-truck follow!)
    const desiredTrailerYaw = THREE.MathUtils.clamp(lateralVelocity * 0.024, -0.22, 0.22)
    this.trailerYaw = THREE.MathUtils.lerp(this.trailerYaw, desiredTrailerYaw, Math.min(1, dt * 3.4))
    this.trailerPivot.rotation.y = this.trailerYaw
    this.trailerPivot.rotation.z = cabRoll * 0.45

    const wheelDelta = speed * dt * 1.15
    for (const w of this.cabSpinWheels) w.rotation.x += wheelDelta
    for (const w of this.cabSteerWheels) w.rotation.y = targetSteer
    for (const w of this.trailerWheels) w.rotation.x -= wheelDelta

    const brakeIntensity = isBraking ? 4.4 : 1.25
    for (const mat of this.brakeLightMats) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, brakeIntensity, Math.min(1, dt * 14))
    }

    // Amber turn signals flash dynamically when steering left/right!
    const blinkWave = Math.sin(elapsed * 18) > 0 ? 4.8 : 0.45
    if (this.rearAmberLeftMat) {
      this.rearAmberLeftMat.emissiveIntensity = lateralVelocity < -2.2 ? blinkWave : 1.35
    }
    if (this.rearAmberRightMat) {
      this.rearAmberRightMat.emissiveIntensity = lateralVelocity > 2.2 ? blinkWave : 1.35
    }

    this.exhaustTimer -= dt
    if (this.exhaustTimer <= 0 && speed > 4) {
      this.exhaustTimer = isBoosting ? 0.045 : 0.14
      const puff = this.exhaustPuffs.find((p) => p.life <= 0)
      if (puff) {
        const side = Math.random() > 0.5 ? 1.18 : -1.18
        puff.mesh.position.set(side, 3.28, -1.72)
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

    // Animate visual acoustic horn shockwave ring
    if (this.hornRingLife > 0 && this.hornRingMesh) {
      this.hornRingLife -= dt
      if (this.hornRingLife <= 0) {
        this.hornRingMesh.visible = false
      } else {
        const progress = 1 - this.hornRingLife / 0.55
        this.hornRingMesh.scale.setScalar(1 + progress * 5.8)
        const mat = this.hornRingMesh.material as THREE.MeshBasicMaterial
        mat.opacity = (1 - progress) * 0.72
      }
    }
  }
}
