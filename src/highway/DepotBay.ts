import * as THREE from 'three'
import type { AssetLibrary, ModelKey } from './AssetLibrary'
import type { HighwayStop } from './stops'
import { createDepotPadTexture, createHighwaySignTexture } from './textures'
import {
  ContainerDoorRig,
  createConveyorBeltTexture,
  createIntakeSignTexture,
  WorkerRig,
} from './WorkerRig'

/**
 * Lane 4 (Dedicated EXIT / DEPOT LANE) centerline is x = +8.4!
 * Cantilever Gantry Crane support towers stand strictly on the right yard side
 * (x = +12.4 and x = +22.4) so ZERO pillars EVER sit between Lane 3 & Lane 4
 * or block the chase camera!
 */
export const DEPOT_BAY_X = 8.4
const PAD_DROP_X = 17.4
const CRANE_INNER_LEG_X = 12.6
const CRANE_OUTER_LEG_X = 22.6

interface CraneAnim {
  kind: 'unload' | 'reload'
  container: THREE.Group
  elapsed: number
  duration: number
  onComplete: () => void
}

function createDepotTotemTexture(index: string, shortLabel: string, subtitle: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#181322'
  ctx.fillRect(0, 0, 512, 1024)

  ctx.fillStyle = accentHex
  ctx.fillRect(0, 0, 512, 230)

  ctx.fillStyle = '#14101c'
  ctx.textAlign = 'center'
  ctx.font = '800 96px "JetBrains Mono", monospace'
  ctx.fillText(index, 256, 130)
  ctx.font = '800 32px "JetBrains Mono", monospace'
  ctx.fillText('LANE 4 DEPOT', 256, 192)

  ctx.strokeStyle = accentHex
  ctx.lineWidth = 14
  ctx.strokeRect(18, 252, 476, 750)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(shortLabel.toUpperCase(), 256, 430)

  ctx.fillStyle = '#fde68a'
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif'
  const words = subtitle.split(' ')
  let line = ''
  let y = 540
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > 420) {
      ctx.fillText(line, 256, y)
      line = w
      y += 42
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, 256, y)

  ctx.fillStyle = accentHex
  ctx.fillRect(54, 830, 404, 96)
  ctx.fillStyle = '#14101c'
  ctx.font = '800 30px "JetBrains Mono", monospace'
  ctx.fillText('STAY IN LANE 4 · [E]', 256, 890)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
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
  private readonly doorRig: ContainerDoorRig
  private readonly conveyorGroup = new THREE.Group()
  private readonly beltTexture: THREE.CanvasTexture
  private readonly intakeLedMat: THREE.MeshStandardMaterial
  private intakeFlash = 0
  private activeParcel: { mesh: THREE.Group; progress: number; deliveredFlash: boolean } | null = null
  private readonly workers: WorkerRig[] = []
  private readonly assets: AssetLibrary

  private craneAnim: CraneAnim | null = null
  delivered = false

  constructor(stop: HighwayStop, assets: AssetLibrary) {
    this.stop = stop
    this.assets = assets
    this.group.position.set(0, 0, stop.z)

    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      emissive: stop.accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    })

    // 1. Industrial Yard Concrete Apron cleanly flush to the right edge of Lane 4 (x = 12.6 .. 36.6)
    const yardApron = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.14, 56),
      new THREE.MeshStandardMaterial({ color: '#453d4b', roughness: 0.88 }),
    )
    yardApron.position.set(24.6, -0.055, 0)
    yardApron.receiveShadow = true
    this.group.add(yardApron)

    const backCurb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 56), accentGlowMat)
    backCurb.position.set(36.6, 0.28, 0)
    this.group.add(backCurb)

    // 2. Unloading Bay Pad painted cleanly ON LANE 4 (x = +8.4, centered on stopped truck at z = -1.8)
    const padTex = createDepotPadTexture(stop.index, stop.shortLabel, stop.accentHex)
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(4.1, 14.4),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.76 }),
    )
    pad.rotation.x = -Math.PI / 2
    pad.position.set(DEPOT_BAY_X, 0.025, -1.8)
    pad.receiveShadow = true
    this.group.add(pad)

    // Glowing Lane-4 guide strip along the right shoulder edge
    this.bayGlowMat = new THREE.MeshBasicMaterial({
      color: stop.accentHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
    const bayStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 34), this.bayGlowMat)
    bayStrip.rotation.x = -Math.PI / 2
    bayStrip.position.set(10.75, 0.028, 0)
    this.group.add(bayStrip)

    // 3. Illuminated Backlit Vertical Depot Totem Pylon on the right yard edge
    const totemTex = createDepotTotemTexture(stop.index, stop.shortLabel, stop.subtitle, stop.accentHex)
    const totemDark = new THREE.MeshStandardMaterial({ color: '#211b2c', roughness: 0.45, metalness: 0.35 })
    const totemFace = new THREE.MeshStandardMaterial({
      map: totemTex,
      emissive: '#ffffff',
      emissiveMap: totemTex,
      emissiveIntensity: 0.52,
      roughness: 0.3,
    })
    const totem = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 7.6, 0.7),
      [totemDark, totemDark, accentGlowMat, totemDark, totemFace, totemFace],
    )
    totem.position.set(16.2, 4.9, 17.5)
    totem.rotation.y = -0.32
    totem.castShadow = true
    this.group.add(totem)

    const totemBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.1), totemDark)
    totemBase.position.set(16.2, 0.6, 17.5)
    totemBase.rotation.y = -0.32
    totemBase.castShadow = true
    this.group.add(totemBase)

    // 4. Container Drop Landing Pad (x = 17.4, directly under right half of cantilever bridge)
    const dropPad = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.18, 8.4),
      new THREE.MeshStandardMaterial({ color: '#241e2e', roughness: 0.72 }),
    )
    dropPad.position.set(PAD_DROP_X, 0.06, 0)
    dropPad.receiveShadow = true
    this.group.add(dropPad)

    const dropBorder = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.08, 8.6), accentGlowMat)
    dropBorder.position.set(PAD_DROP_X, 0.04, 0)
    this.group.add(dropBorder)

    this.deliveredAnchor.position.set(PAD_DROP_X, 0.15, 0)
    this.group.add(this.deliveredAnchor)

    // Articulated container doors flush against the +Z face of the docked container
    this.doorRig = new ContainerDoorRig(stop.accentHex)
    this.doorRig.group.position.set(PAD_DROP_X, 0.15, 3.02)
    this.group.add(this.doorRig.group)

    // 4B. 3D Package Conveyor Belt & Receiving Sorting Building extending +Z from the open container!
    this.conveyorGroup.position.set(PAD_DROP_X, 0, 3.1)
    const convFrameMat = new THREE.MeshStandardMaterial({ color: '#272334', roughness: 0.55, metalness: 0.45 })
    const convDeck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 7.6), convFrameMat)
    convDeck.position.set(0, 0.28, 3.8)
    convDeck.castShadow = true
    convDeck.receiveShadow = true
    this.conveyorGroup.add(convDeck)

    // Stationary steel side guide rails (never spin or wobble!)
    const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.28 })
    for (const sx of [-1.02, 1.02]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 7.6), railMat)
      sideRail.position.set(sx, 0.64, 3.8)
      this.conveyorGroup.add(sideRail)
    }

    // Smooth scrolling vulcanized rubber conveyor belt texture with directional chevrons
    this.beltTexture = createConveyorBeltTexture(stop.accentHex)
    const beltSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(1.88, 7.5),
      new THREE.MeshStandardMaterial({ map: this.beltTexture, roughness: 0.62, metalness: 0.15 }),
    )
    beltSurface.rotation.x = -Math.PI / 2
    beltSurface.position.set(0, 0.56, 3.8)
    beltSurface.receiveShadow = true
    this.conveyorGroup.add(beltSurface)

    // Glowing holographic arch scanner straddling the middle of the package conveyor
    for (const sx of [-1.06, 1.06]) {
      const archLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.24), accentGlowMat)
      archLeg.position.set(sx, 1.45, 3.6)
      this.conveyorGroup.add(archLeg)
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.24, 0.32), accentGlowMat)
    archTop.position.set(0, 2.55, 3.6)
    this.conveyorGroup.add(archTop)

    const laserCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({
        color: stop.accentHex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    laserCurtain.position.set(0, 1.55, 3.6)
    this.conveyorGroup.add(laserCurtain)

    // Dedicated Receiving & Sorting Station Building at the far end of the conveyor (local z = +8.6)
    const intakeStation = assets.clone('building-e', { targetHeight: 4.8 })
    intakeStation.position.set(0, 0, 9.4)
    intakeStation.rotation.y = Math.PI
    this.conveyorGroup.add(intakeStation)

    // Steel intake tunnel / chute receiving packages straight off the belt!
    const chuteHousing = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.35, 1.8), convFrameMat)
    chuteHousing.position.set(0, 1.18, 7.8)
    chuteHousing.castShadow = true
    this.conveyorGroup.add(chuteHousing)

    const chuteOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(1.92, 1.65),
      new THREE.MeshBasicMaterial({ color: '#09070f' }),
    )
    chuteOpening.position.set(0, 1.15, 6.88)
    chuteOpening.rotation.y = Math.PI
    this.conveyorGroup.add(chuteOpening)

    const intakeSignTex = createIntakeSignTexture(`${stop.shortLabel} SORTING`, stop.accentHex)
    const intakeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 0.85),
      new THREE.MeshStandardMaterial({
        map: intakeSignTex,
        emissive: '#ffffff',
        emissiveMap: intakeSignTex,
        emissiveIntensity: 0.58,
        roughness: 0.3,
      }),
    )
    intakeSign.position.set(0, 2.86, 6.86)
    intakeSign.rotation.y = Math.PI
    this.conveyorGroup.add(intakeSign)

    this.intakeLedMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
    const intakeLed = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), this.intakeLedMat)
    intakeLed.position.set(1.12, 2.2, 6.85)
    this.conveyorGroup.add(intakeLed)

    this.group.add(this.conveyorGroup)

    // 4C. Scale-accurate 1.75 m Animated Depot Crew (Marshal, Conveyor Inspector & Patrolling Tech)
    const marshal = new WorkerRig({
      role: 'marshal',
      vestColor: '#f97316',
      helmetColor: '#facc15',
      facingYaw: -Math.PI * 0.42,
      phaseOffset: 0.4,
    })
    marshal.group.position.set(13.6, 0, 5.4)
    this.group.add(marshal.group)
    this.workers.push(marshal)

    const inspector = new WorkerRig({
      role: 'inspector',
      vestColor: '#eab308',
      helmetColor: '#f8fafc',
      facingYaw: Math.PI * 0.5,
      phaseOffset: 1.7,
    })
    inspector.group.position.set(15.2, 0, 8.2)
    this.group.add(inspector.group)
    this.workers.push(inspector)

    const yardTech = new WorkerRig({
      role: 'walker',
      vestColor: '#84cc16',
      helmetColor: '#facc15',
      waypoints: [
        [23.8, -9.5],
        [23.8, 7.5],
      ],
      walkSpeed: 1.55,
      phaseOffset: 2.8,
    })
    this.group.add(yardTech.group)
    this.workers.push(yardTech)

    // 5. CANTILEVER PORTAL GANTRY CRANE:
    // Heavy legs stand strictly in the right yard (x = 12.6 and x = 22.6) while the massive
    // twin bridge girders cantilever cleanly out over Lane 4 (x = 6.2 .. 23.6) — ZERO pillars on road!
    const craneAccent = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      roughness: 0.38,
      metalness: 0.35,
    })
    const craneDark = new THREE.MeshStandardMaterial({
      color: '#231f2e',
      roughness: 0.52,
      metalness: 0.45,
    })
    const craneHeight = 9.0

    for (const lx of [CRANE_INNER_LEG_X, CRANE_OUTER_LEG_X]) {
      for (const lz of [-4.8, 4.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.56, craneHeight, 0.56), craneAccent)
        leg.position.set(lx, craneHeight / 2, lz)
        leg.castShadow = true
        leg.receiveShadow = true
        this.group.add(leg)
      }
      const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 10.2), craneDark)
      sideBeam.position.set(lx, craneHeight - 0.2, 0)
      sideBeam.castShadow = true
      this.group.add(sideBeam)
    }

    // Cantilever bridge girders extending cleanly over Lane 4 (x = 6.2 -> 23.8)
    for (const gz of [-2.5, 2.5]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.72, 0.48), craneAccent)
      girder.position.set(15.0, craneHeight + 0.25, gz)
      girder.castShadow = true
      this.group.add(girder)
    }

    // Diagonal structural tension stays supporting the cantilever boom from the tower apex
    for (const gz of [-2.5, 2.5]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), craneDark)
      mast.position.set(CRANE_INNER_LEG_X, craneHeight + 1.8, gz)
      this.group.add(mast)

      const stayLeft = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.16, 0.16), craneDark)
      stayLeft.position.set(9.6, craneHeight + 1.8, gz)
      stayLeft.rotation.z = 0.44
      this.group.add(stayLeft)

      const stayRight = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 0.16), craneDark)
      stayRight.position.set(17.2, craneHeight + 1.8, gz)
      stayRight.rotation.z = -0.3
      this.group.add(stayRight)
    }

    const bayLight = new THREE.PointLight('#ffd699', 18, 28, 1.5)
    bayLight.position.set(13.0, 7.6, 0)
    this.group.add(bayLight)

    // Sliding trolley + telescoping cables + magnetic spreader
    this.trolley.position.set(DEPOT_BAY_X, craneHeight, 0.05)
    const trolleyBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 5.2), craneDark)
    trolleyBody.castShadow = true
    this.trolley.add(trolleyBody)

    const cableMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.25 })
    const cableGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 8)
    this.cableLeft = new THREE.Mesh(cableGeo, cableMat)
    this.cableRight = new THREE.Mesh(cableGeo, cableMat)
    this.trolley.add(this.cableLeft, this.cableRight)

    const spreaderFrame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.28, 6.1), craneDark)
    spreaderFrame.castShadow = true
    this.spreader.add(spreaderFrame)
    const spreaderAccent = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 5.7), accentGlowMat)
    spreaderAccent.position.y = 0.16
    this.spreader.add(spreaderAccent)
    this.trolley.add(this.spreader)
    this.group.add(this.trolley)
    this.setSpreaderDrop(1.6)

    // 6. Full-Color Kenney Industrial Warehouses & Yard Containers behind the crane (x = 29+)
    const mainBldg = assets.clone(stop.buildingModel as ModelKey, { targetHeight: 7.8 })
    mainBldg.position.set(29.2, 0, -4.5)
    mainBldg.rotation.y = -Math.PI / 2
    this.group.add(mainBldg)

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 9.5), accentGlowMat)
    fascia.position.set(24.8, 6.9, -4.5)
    this.group.add(fascia)

    const secBldg = assets.clone(stop.secondaryBuildingModel as ModelKey, { targetHeight: 5.8 })
    secBldg.position.set(29.2, 0, 12.0)
    secBldg.rotation.y = -Math.PI / 2
    this.group.add(secBldg)

    if (stop.propModel) {
      const prop = assets.clone(stop.propModel as ModelKey, {
        targetHeight: stop.propModel === 'water-tower' ? 12.0 : 4.4,
      })
      prop.position.set(27.2, 0, -18.0)
      this.group.add(prop)
    }

    const yardPalette = [stop.accentHex, '#0ea5e9', '#ef4444']
    const bgC1 = assets.clone('shipping-container-b', {
      targetLength: 5.8,
      tintHex: yardPalette[0],
      tintStrength: 0.48,
    })
    bgC1.position.set(18.5, 0, -16.0)
    bgC1.rotation.y = Math.PI / 2
    this.group.add(bgC1)

    const bgC1Top = assets.clone('shipping-container-a', {
      targetLength: 5.8,
      tintHex: yardPalette[1],
      tintStrength: 0.48,
    })
    bgC1Top.position.set(18.5, 2.35, -16.0)
    bgC1Top.rotation.y = Math.PI / 2
    this.group.add(bgC1Top)

    const bgC2 = assets.clone('shipping-container-c', {
      targetLength: 5.8,
      tintHex: yardPalette[2],
      tintStrength: 0.45,
    })
    bgC2.position.set(20.5, 0, 21.0)
    bgC2.rotation.y = Math.PI / 2
    this.group.add(bgC2)

    // 7. Full-Span 4-Lane Overhead Backlit Highway Sign Gantry (z = +64, pillars strictly outside [-9.6, +13.6]!)
    const gantryGroup = new THREE.Group()
    gantryGroup.position.set(0, 0, 64)

    const portalMat = new THREE.MeshStandardMaterial({ color: '#393446', metalness: 0.55, roughness: 0.45 })
    for (const px of [-9.6, 13.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 9.4, 10), portalMat)
      post.position.set(px, 4.7, 0)
      post.castShadow = true
      gantryGroup.add(post)
    }
    const crossTruss = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.48, 0.48), portalMat)
    crossTruss.position.set(2.1, 9.0, 0)
    crossTruss.castShadow = true
    gantryGroup.add(crossTruss)

    const kenneySign = assets.clone('sign-highway-wide', { targetHeight: 4.5 })
    kenneySign.position.set(15.2, 0, -14)
    gantryGroup.add(kenneySign)

    const signTex = createHighwaySignTexture(stop.index, stop.title, stop.subtitle, stop.accentHex)
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(13.8, 4.1, 0.26),
      [
        portalMat,
        portalMat,
        portalMat,
        portalMat,
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: 0.65,
          roughness: 0.28,
        }),
        portalMat,
      ],
    )
    signBoard.position.set(2.8, 8.4, 0.34)
    signBoard.castShadow = true
    gantryGroup.add(signBoard)

    this.statusBeaconMat = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      emissive: stop.accentHex,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 16), this.statusBeaconMat)
    beacon.position.set(10.8, 8.4, 0.5)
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

  cancelActiveCrane(): void {
    if (this.craneAnim) {
      this.group.remove(this.craneAnim.container)
      this.craneAnim = null
    }
    this.trolley.position.set(DEPOT_BAY_X, 9.0, 0.05)
    this.setSpreaderDrop(1.6)
  }

  startUnload(container: THREE.Group, fast: boolean, onComplete: () => void): void {
    this.cancelActiveCrane()
    this.doorRig.setMounted(false)
    while (this.deliveredAnchor.children.length > 0) {
      this.deliveredAnchor.remove(this.deliveredAnchor.children[0])
    }

    container.position.set(DEPOT_BAY_X, 1.08, 0.05)
    container.rotation.set(0, 0, 0)
    this.group.add(container)

    this.trolley.position.set(DEPOT_BAY_X, 9.0, 0.05)
    this.setSpreaderDrop(1.6)

    this.craneAnim = {
      kind: 'unload',
      container,
      elapsed: 0,
      duration: fast ? 1.3 : 1.9,
      onComplete,
    }
  }

  startReload(nextContainer: THREE.Group, onComplete: (loadedMesh: THREE.Group) => void): void {
    this.cancelActiveCrane()
    this.doorRig.setMounted(false)
    if (this.activeParcel) {
      this.conveyorGroup.remove(this.activeParcel.mesh)
      this.activeParcel = null
    }
    while (this.deliveredAnchor.children.length > 0) {
      this.deliveredAnchor.remove(this.deliveredAnchor.children[0])
    }

    nextContainer.position.set(PAD_DROP_X, 0.16, 0)
    nextContainer.rotation.set(0, 0, 0)
    this.group.add(nextContainer)

    this.trolley.position.set(PAD_DROP_X, 9.0, 0)
    this.setSpreaderDrop(1.8)

    this.craneAnim = {
      kind: 'reload',
      container: nextContainer,
      elapsed: 0,
      duration: 1.25,
      onComplete: () => {
        this.group.remove(nextContainer)
        this.setSpreaderDrop(1.4)
        onComplete(nextContainer)
      },
    }
  }

  dispensePackage(accentHex: string): void {
    this.doorRig.setAccent(accentHex)
    this.doorRig.setMounted(true, true)
    if (this.activeParcel) {
      this.conveyorGroup.remove(this.activeParcel.mesh)
    }
    const crate = this.assets.clone('box', { targetHeight: 1.02, tintHex: accentHex, tintStrength: 0.5 })
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.15, 1.08),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.9 }),
    )
    stripe.position.y = 0.54
    crate.add(stripe)
    // Emerges right from inside the open container doors (z = -0.8) onto the belt!
    crate.position.set(0, 0.58, -0.8)
    this.conveyorGroup.add(crate)
    this.activeParcel = { mesh: crate, progress: 0, deliveredFlash: false }
  }

  update(dt: number, elapsed: number): void {
    this.bayGlowMat.opacity = this.delivered
      ? 0.2
      : 0.3 + Math.sin(elapsed * 3.8 + this.stop.z * 0.05) * 0.16

    this.doorRig.update(dt)
    for (const w of this.workers) {
      w.update(dt, elapsed)
    }

    if (this.intakeFlash > 0) {
      this.intakeFlash = Math.max(0, this.intakeFlash - dt * 2.4)
      this.intakeLedMat.emissiveIntensity = 1.2 + this.intakeFlash * 4.5
    }

    // Animate 3D package emerging from the open container, passing under the laser scanner,
    // and feeding straight into the Receiving Sorting Building intake chute!
    if (this.activeParcel) {
      this.activeParcel.progress = Math.min(1, this.activeParcel.progress + dt * 0.62)
      const p = this.activeParcel.progress
      const ease = p < 0.85 ? p / 0.85 : 1
      this.activeParcel.mesh.position.z = THREE.MathUtils.lerp(-0.8, 7.15, ease)

      // Smoothly scroll rubber conveyor belt forward while parcel is moving
      if (p < 0.9) {
        this.beltTexture.offset.y = (this.beltTexture.offset.y + dt * 2.2) % 1
      }

      // Shrink cleanly as it passes inside the building's dark receiving intake tunnel
      if (p > 0.82) {
        const intakeT = Math.min(1, (p - 0.82) / 0.18)
        const s = Math.max(0.01, 1 - intakeT * 0.96)
        this.activeParcel.mesh.scale.setScalar(s)
        if (!this.activeParcel.deliveredFlash) {
          this.activeParcel.deliveredFlash = true
          this.intakeFlash = 1.0
        }
      }
    }

    if (!this.craneAnim) return

    const a = this.craneAnim
    a.elapsed += dt
    const t = Math.min(1, a.elapsed / a.duration)

    const craneTopY = 9.0
    const containerHeight = 2.45
    const truckDeckDrop = craneTopY - (1.08 + containerHeight)
    const padDrop = craneTopY - (0.16 + containerHeight)
    const carryDrop = 2.15
    const ease = (u: number): number => u * u * (3 - 2 * u)

    if (a.kind === 'unload') {
      if (t < 0.24) {
        const u = ease(t / 0.24)
        this.trolley.position.set(DEPOT_BAY_X, craneTopY, 0.05)
        this.setSpreaderDrop(THREE.MathUtils.lerp(1.6, truckDeckDrop, u))
      } else if (t < 0.5) {
        const u = ease((t - 0.24) / 0.26)
        const drop = THREE.MathUtils.lerp(truckDeckDrop, carryDrop, u)
        this.setSpreaderDrop(drop)
        a.container.position.set(DEPOT_BAY_X, craneTopY - drop - containerHeight, 0.05)
      } else if (t < 0.78) {
        const u = ease((t - 0.5) / 0.28)
        const x = THREE.MathUtils.lerp(DEPOT_BAY_X, PAD_DROP_X, u)
        const z = THREE.MathUtils.lerp(0.05, 0, u)
        this.trolley.position.set(x, craneTopY, z)
        this.setSpreaderDrop(carryDrop)
        a.container.position.set(x, craneTopY - carryDrop - containerHeight, z)
      } else {
        const u = ease((t - 0.78) / 0.22)
        const drop = THREE.MathUtils.lerp(carryDrop, padDrop, u)
        this.trolley.position.set(PAD_DROP_X, craneTopY, 0)
        this.setSpreaderDrop(drop)
        a.container.position.set(PAD_DROP_X, craneTopY - drop - containerHeight, 0)
      }

      if (t >= 1) {
        this.group.remove(a.container)
        a.container.position.set(0, 0, 0)
        this.deliveredAnchor.add(a.container)
        this.doorRig.setAccent(this.stop.accentHex)
        this.doorRig.setMounted(true, true)
        this.delivered = true
        const cb = a.onComplete
        this.craneAnim = null
        cb()
      }
    } else {
      if (t < 0.22) {
        const u = ease(t / 0.22)
        this.trolley.position.set(PAD_DROP_X, craneTopY, 0)
        this.setSpreaderDrop(THREE.MathUtils.lerp(1.8, padDrop, u))
      } else if (t < 0.46) {
        const u = ease((t - 0.22) / 0.24)
        const drop = THREE.MathUtils.lerp(padDrop, carryDrop, u)
        this.setSpreaderDrop(drop)
        a.container.position.set(PAD_DROP_X, craneTopY - drop - containerHeight, 0)
      } else if (t < 0.74) {
        const u = ease((t - 0.46) / 0.28)
        const x = THREE.MathUtils.lerp(PAD_DROP_X, DEPOT_BAY_X, u)
        const z = THREE.MathUtils.lerp(0, 0.05, u)
        this.trolley.position.set(x, craneTopY, z)
        this.setSpreaderDrop(carryDrop)
        a.container.position.set(x, craneTopY - carryDrop - containerHeight, z)
      } else {
        const u = ease((t - 0.74) / 0.26)
        const drop = THREE.MathUtils.lerp(carryDrop, truckDeckDrop, u)
        this.trolley.position.set(DEPOT_BAY_X, craneTopY, 0.05)
        this.setSpreaderDrop(drop)
        a.container.position.set(DEPOT_BAY_X, craneTopY - drop - containerHeight, 0.05)
      }

      if (t >= 1) {
        const cb = a.onComplete
        this.craneAnim = null
        cb()
      }
    }
  }
}
