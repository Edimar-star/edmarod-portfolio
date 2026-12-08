import * as THREE from 'three'
import type { AssetLibrary, ModelKey } from './AssetLibrary'
import type { HighwayStop } from './stops'
import { createDepotPadTexture, createHighwaySignTexture } from './textures'

export const DEPOT_BAY_X = 12.2
const PAD_DROP_X = 19.2

interface UnloadAnim {
  container: THREE.Group
  elapsed: number
  duration: number
  startLocalX: number
  startLocalY: number
  onComplete: () => void
}

export class DepotBay {
  readonly stop: HighwayStop
  readonly group = new THREE.Group()

  private readonly trolley = new THREE.Group()
  private readonly spreader = new THREE.Group()
  private readonly cableLeft: THREE.Mesh
  private readonly cableRight: THREE.Mesh
  private readonly statusBeaconMat: THREE.MeshStandardMaterial
  private readonly bayGlowMat: THREE.MeshBasicMaterial
  private readonly deliveredAnchor = new THREE.Group()

  private unloadAnim: UnloadAnim | null = null
  delivered = false

  constructor(stop: HighwayStop, assets: AssetLibrary) {
    this.stop = stop
    this.group.position.set(0, 0, stop.z)

    // 1. Concrete pull-in bay apron + tapered entry/exit ramps on the right side (+X)
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#3f3842',
      roughness: 0.88,
    })
    const apron = new THREE.Mesh(new THREE.BoxGeometry(28, 0.14, 58), apronMat)
    apron.position.set(22.2, -0.05, 0)
    apron.receiveShadow = true
    this.group.add(apron)

    // Entry & exit triangular tapers connecting highway right edge (x=+8.2) to bay (x=+15.5)
    for (const sign of [1, -1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.12, 16), apronMat)
      ramp.position.set(11.6, -0.05, sign * 35)
      ramp.rotation.y = sign * -0.32
      ramp.receiveShadow = true
      this.group.add(ramp)
    }

    // 2. Hazard-striped Pull-In Bay Pad right under the crane
    const padTex = createDepotPadTexture(stop.index, stop.shortLabel, stop.accentHex)
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 15.5),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.78 }),
    )
    pad.rotation.x = -Math.PI / 2
    pad.position.set(DEPOT_BAY_X, 0.035, 0)
    pad.receiveShadow = true
    this.group.add(pad)

    // Subtle pulsing guide ring on bay entry so players immediately spot pull-in bays
    this.bayGlowMat = new THREE.MeshBasicMaterial({
      color: stop.accentHex,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    })
    const bayStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 16), this.bayGlowMat)
    bayStrip.rotation.x = -Math.PI / 2
    bayStrip.position.set(9.1, 0.04, 0)
    this.group.add(bayStrip)

    // 3. Container Drop Landing Pad (where gantry crane deposits the unloaded container!)
    const dropPad = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.16, 8.2),
      new THREE.MeshStandardMaterial({ color: '#2b2530', roughness: 0.72 }),
    )
    dropPad.position.set(PAD_DROP_X, 0.06, 0)
    dropPad.receiveShadow = true
    this.group.add(dropPad)

    this.deliveredAnchor.position.set(PAD_DROP_X, 0.14, 0)
    this.group.add(this.deliveredAnchor)

    // 4. Industrial Steel Gantry Crane straddling truck bay (x=9.2) to drop pad (x=22.4)
    const craneOrange = new THREE.MeshStandardMaterial({
      color: '#e8682c',
      roughness: 0.42,
      metalness: 0.42,
    })
    const craneDark = new THREE.MeshStandardMaterial({
      color: '#23202c',
      roughness: 0.55,
      metalness: 0.5,
    })
    const craneHeight = 8.8
    const legSpanX = [9.2, 22.4]
    const legSpanZ = [-4.2, 4.2]

    for (const lx of legSpanX) {
      for (const lz of legSpanZ) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.48, craneHeight, 0.48), craneOrange)
        leg.position.set(lx, craneHeight / 2, lz)
        leg.castShadow = true
        leg.receiveShadow = true
        this.group.add(leg)
      }
      // Side cross-brace beam
      const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 8.9), craneOrange)
      sideBeam.position.set(lx, craneHeight - 0.2, 0)
      sideBeam.castShadow = true
      this.group.add(sideBeam)
    }

    // Twin overhead bridge girders spanning across both bay and landing pad
    for (const gz of [-2.4, 2.4]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.65, 0.45), craneOrange)
      girder.position.set(15.8, craneHeight + 0.25, gz)
      girder.castShadow = true
      this.group.add(girder)
    }

    // Sliding trolley + telescoping cables + magnetic spreader
    this.trolley.position.set(DEPOT_BAY_X, craneHeight, 0)
    const trolleyBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 5.2), craneDark)
    trolleyBody.castShadow = true
    this.trolley.add(trolleyBody)

    const cableMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 })
    const cableGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 8)
    this.cableLeft = new THREE.Mesh(cableGeo, cableMat)
    this.cableRight = new THREE.Mesh(cableGeo, cableMat)
    this.trolley.add(this.cableLeft, this.cableRight)

    // Spreader frame (latches onto shipping container top)
    const spreaderFrame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.28, 6.1), craneDark)
    spreaderFrame.castShadow = true
    this.spreader.add(spreaderFrame)
    const spreaderAccent = new THREE.Mesh(
      new THREE.BoxGeometry(2.72, 0.12, 5.6),
      new THREE.MeshStandardMaterial({
        color: stop.accentHex,
        emissive: stop.accentHex,
        emissiveIntensity: 0.65,
      }),
    )
    spreaderAccent.position.y = 0.16
    this.spreader.add(spreaderAccent)
    this.trolley.add(this.spreader)
    this.group.add(this.trolley)
    this.setSpreaderDrop(1.6)

    // 5. Real Kenney CC0 Industrial Buildings, Stacked Containers & Landmarks
    const mainBldg = assets.clone(stop.buildingModel as ModelKey, { targetHeight: 7.4 })
    mainBldg.position.set(29.5, 0, -4.5)
    mainBldg.rotation.y = -Math.PI / 2
    this.group.add(mainBldg)

    const secBldg = assets.clone(stop.secondaryBuildingModel as ModelKey, { targetHeight: 5.4 })
    secBldg.position.set(29.5, 0, 11.5)
    secBldg.rotation.y = -Math.PI / 2
    this.group.add(secBldg)

    if (stop.propModel) {
      const prop = assets.clone(stop.propModel as ModelKey, { targetHeight: stop.propModel === 'water-tower' ? 11.5 : 4.2 })
      prop.position.set(27.5, 0, -17.5)
      this.group.add(prop)
    }

    // Background stacked Kenney shipping containers
    const bgC1 = assets.clone('shipping-container-b', { targetLength: 5.8 })
    bgC1.position.set(19.5, 0, -15.5)
    bgC1.rotation.y = Math.PI / 2
    this.group.add(bgC1)

    const bgC2 = assets.clone('shipping-container-c', { targetLength: 5.8 })
    bgC2.position.set(19.5, 0, 15.5)
    bgC2.rotation.y = Math.PI / 2
    this.group.add(bgC2)

    // Safety barriers separating highway shoulder from depot front
    for (const bz of [-22, -16, 16, 22]) {
      const barrier = assets.clone('construction-barrier', { targetHeight: 1.05 })
      barrier.position.set(9.1, 0, bz)
      barrier.rotation.y = Math.PI / 2
      this.group.add(barrier)
    }

    // 6. Overhead Highway Exit Gantry 44m BEFORE the depot (z = +44 in local coords)
    const gantryGroup = new THREE.Group()
    gantryGroup.position.set(0, 0, 44)

    // Twin steel portal towers spanning the 3-lane highway
    const portalMat = new THREE.MeshStandardMaterial({ color: '#393446', metalness: 0.55, roughness: 0.45 })
    for (const px of [-9.4, 9.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 9.2, 10), portalMat)
      post.position.set(px, 4.6, 0)
      post.castShadow = true
      gantryGroup.add(post)
    }
    const crossTruss = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.45, 0.45), portalMat)
    crossTruss.position.set(0, 8.8, 0)
    crossTruss.castShadow = true
    gantryGroup.add(crossTruss)

    // Authentic Kenney highway sign detail mounted beside the gantry
    const kenneySign = assets.clone('sign-highway-wide', { targetHeight: 4.5 })
    kenneySign.position.set(11.4, 0, 1.5)
    gantryGroup.add(kenneySign)

    // High-DPI reflective highway exit sign facing oncoming truck (+Z)
    const signTex = createHighwaySignTexture(stop.index, stop.title, stop.subtitle, stop.accentHex)
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 3.6, 0.24),
      [
        portalMat,
        portalMat,
        portalMat,
        portalMat,
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35, emissive: '#10241e', emissiveIntensity: 0.25 }),
        portalMat,
      ],
    )
    signBoard.position.set(0.6, 8.2, 0.32)
    signBoard.castShadow = true
    gantryGroup.add(signBoard)

    // Live Telemetry Status Beacon orb on the gantry right shoulder
    this.statusBeaconMat = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      emissive: stop.accentHex,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    })
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), this.statusBeaconMat)
    beacon.position.set(7.6, 8.2, 0.5)
    gantryGroup.add(beacon)

    this.group.add(gantryGroup)
  }

  private setSpreaderDrop(dropMeters: number): void {
    const clamped = Math.max(0.6, dropMeters)
    this.spreader.position.set(0, -clamped, 0)
    for (const [cable, zOff] of [
      [this.cableLeft, -2.1],
      [this.cableRight, 2.1],
    ] as const) {
      cable.scale.set(1, clamped, 1)
      cable.position.set(0, -clamped / 2, zOff)
    }
  }

  setTelemetryColor(hex: string): void {
    this.statusBeaconMat.color.set(hex)
    this.statusBeaconMat.emissive.set(hex)
  }

  /**
   * Starts the physical multi-phase Gantry Crane unloading choreography:
   * 0.00 - 0.24: Spreader drops down onto the truck's container
   * 0.24 - 0.50: Container latches & lifts clear off flatbed
   * 0.50 - 0.78: Trolley slides laterally over the Depot Landing Pad
   * 0.78 - 1.00: Container lowers cleanly onto pad & remains delivered!
   */
  startUnload(container: THREE.Group, fast: boolean, onComplete: () => void): void {
    // Remove any previously delivered container if revisiting same depot
    while (this.deliveredAnchor.children.length > 0) {
      this.deliveredAnchor.remove(this.deliveredAnchor.children[0])
    }

    // Place container inside depot local coords right above truck trailer deck
    container.position.set(DEPOT_BAY_X, 1.08, 0.05)
    container.rotation.set(0, 0, 0)
    this.group.add(container)

    this.trolley.position.x = DEPOT_BAY_X
    this.trolley.position.z = 0.05
    this.setSpreaderDrop(1.6)

    this.unloadAnim = {
      container,
      elapsed: 0,
      duration: fast ? 1.35 : 2.15,
      startLocalX: DEPOT_BAY_X,
      startLocalY: 1.08,
      onComplete,
    }
  }

  update(dt: number, elapsed: number): void {
    // Subtle pulse on the bay pull-in guide line
    this.bayGlowMat.opacity = this.delivered
      ? 0.16
      : 0.26 + Math.sin(elapsed * 3.8 + this.stop.z * 0.05) * 0.14

    if (!this.unloadAnim) return

    const a = this.unloadAnim
    a.elapsed += dt
    const t = Math.min(1, a.elapsed / a.duration)

    const craneTopY = 8.8
    const containerHeight = 2.45
    const latchDrop = craneTopY - (a.startLocalY + containerHeight)
    const carryDrop = 2.15
    const landDrop = craneTopY - (0.16 + containerHeight)

    const ease = (u: number): number => u * u * (3 - 2 * u)

    if (t < 0.24) {
      // Phase 1: Descend spreader onto container roof
      const u = ease(t / 0.24)
      this.trolley.position.x = a.startLocalX
      this.setSpreaderDrop(THREE.MathUtils.lerp(1.6, latchDrop, u))
    } else if (t < 0.5) {
      // Phase 2: Lift container off trailer deck
      const u = ease((t - 0.24) / 0.26)
      const drop = THREE.MathUtils.lerp(latchDrop, carryDrop, u)
      this.setSpreaderDrop(drop)
      a.container.position.x = a.startLocalX
      a.container.position.y = craneTopY - drop - containerHeight
    } else if (t < 0.78) {
      // Phase 3: Slide trolley laterally to depot landing pad
      const u = ease((t - 0.5) / 0.28)
      const x = THREE.MathUtils.lerp(a.startLocalX, PAD_DROP_X, u)
      const z = THREE.MathUtils.lerp(0.05, 0, u)
      this.trolley.position.x = x
      this.trolley.position.z = z
      this.setSpreaderDrop(carryDrop)
      a.container.position.x = x
      a.container.position.z = z
      a.container.position.y = craneTopY - carryDrop - containerHeight
    } else {
      // Phase 4: Lower container cleanly onto depot landing pad
      const u = ease((t - 0.78) / 0.22)
      const drop = THREE.MathUtils.lerp(carryDrop, landDrop, u)
      this.trolley.position.x = PAD_DROP_X
      this.trolley.position.z = 0
      this.setSpreaderDrop(drop)
      a.container.position.x = PAD_DROP_X
      a.container.position.z = 0
      a.container.position.y = craneTopY - drop - containerHeight
    }

    if (t >= 1) {
      // Finalize container parked permanently on the landing pad
      this.group.remove(a.container)
      a.container.position.set(0, 0, 0)
      this.deliveredAnchor.add(a.container)
      this.delivered = true
      const cb = a.onComplete
      this.unloadAnim = null
      cb()
    }
  }
}
