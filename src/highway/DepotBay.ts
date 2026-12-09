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

function createDepotTotemTexture(index: string, shortLabel: string, subtitle: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#181322'
  ctx.fillRect(0, 0, 512, 1024)

  // Vibrant colored top accent header
  ctx.fillStyle = accentHex
  ctx.fillRect(0, 0, 512, 230)

  ctx.fillStyle = '#14101c'
  ctx.textAlign = 'center'
  ctx.font = '800 96px "JetBrains Mono", monospace'
  ctx.fillText(index, 256, 130)
  ctx.font = '800 32px "JetBrains Mono", monospace'
  ctx.fillText('FREIGHT DEPOT', 256, 192)

  // Glowing accent border
  ctx.strokeStyle = accentHex
  ctx.lineWidth = 14
  ctx.strokeRect(18, 252, 476, 750)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(shortLabel.toUpperCase(), 256, 430)

  // Wrap subtitle cleanly across 2-3 lines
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

  // Bottom bay prompt badge
  ctx.fillStyle = accentHex
  ctx.fillRect(54, 830, 404, 96)
  ctx.fillStyle = '#14101c'
  ctx.font = '800 30px "JetBrains Mono", monospace'
  ctx.fillText('UNLOAD ZONE · [E]', 256, 890)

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

  private unloadAnim: UnloadAnim | null = null
  delivered = false

  constructor(stop: HighwayStop, assets: AssetLibrary) {
    this.stop = stop
    this.group.position.set(0, 0, stop.z)

    // 1. Concrete pull-in bay apron + tapered entry/exit ramps on the right side (+X)
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#3f3846',
      roughness: 0.86,
    })
    const apron = new THREE.Mesh(new THREE.BoxGeometry(30, 0.14, 60), apronMat)
    apron.position.set(23.2, -0.05, 0)
    apron.receiveShadow = true
    this.group.add(apron)

    for (const sign of [1, -1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 18), apronMat)
      ramp.position.set(11.6, -0.05, sign * 36)
      ramp.rotation.y = sign * -0.32
      ramp.receiveShadow = true
      this.group.add(ramp)
    }

    // Colored architectural perimeter curb around the depot yard
    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      emissive: stop.accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    })
    const backCurb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 58), accentGlowMat)
    backCurb.position.set(37.8, 0.28, 0)
    this.group.add(backCurb)

    // 2. Hazard-striped Pull-In Bay Pad right under the crane
    const padTex = createDepotPadTexture(stop.index, stop.shortLabel, stop.accentHex)
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 15.5),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.76 }),
    )
    pad.rotation.x = -Math.PI / 2
    pad.position.set(DEPOT_BAY_X, 0.035, 0)
    pad.receiveShadow = true
    this.group.add(pad)

    this.bayGlowMat = new THREE.MeshBasicMaterial({
      color: stop.accentHex,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    })
    const bayStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 18), this.bayGlowMat)
    bayStrip.rotation.x = -Math.PI / 2
    bayStrip.position.set(9.0, 0.04, 0)
    this.group.add(bayStrip)

    // 3. Illuminated Vertical Depot Totem Pylon (signature color landmark!)
    const totemTex = createDepotTotemTexture(stop.index, stop.shortLabel, stop.subtitle, stop.accentHex)
    const totemDark = new THREE.MeshStandardMaterial({ color: '#211b2c', roughness: 0.45, metalness: 0.35 })
    const totemFace = new THREE.MeshStandardMaterial({
      map: totemTex,
      roughness: 0.32,
      emissive: stop.accentHex,
      emissiveIntensity: 0.14,
    })
    const totem = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 7.6, 0.7),
      [totemDark, totemDark, accentGlowMat, totemDark, totemFace, totemFace],
    )
    totem.position.set(16.8, 4.9, 13.5)
    totem.rotation.y = -0.35
    totem.castShadow = true
    this.group.add(totem)

    const totemBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.1), totemDark)
    totemBase.position.set(16.8, 0.6, 13.5)
    totemBase.rotation.y = -0.35
    totemBase.castShadow = true
    this.group.add(totemBase)

    // 4. Container Drop Landing Pad (where gantry crane deposits the unloaded container!)
    const dropPad = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.18, 8.4),
      new THREE.MeshStandardMaterial({ color: '#241e2e', roughness: 0.72 }),
    )
    dropPad.position.set(PAD_DROP_X, 0.06, 0)
    dropPad.receiveShadow = true
    this.group.add(dropPad)

    // Accent border bars around landing pad
    const dropBorder = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.08, 8.6), accentGlowMat)
    dropBorder.position.set(PAD_DROP_X, 0.04, 0)
    this.group.add(dropBorder)

    this.deliveredAnchor.position.set(PAD_DROP_X, 0.15, 0)
    this.group.add(this.deliveredAnchor)

    // 5. Color-Coded Industrial Steel Gantry Crane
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
    const craneHeight = 8.8
    const legSpanX = [9.2, 22.4]
    const legSpanZ = [-4.2, 4.2]

    for (const lx of legSpanX) {
      for (const lz of legSpanZ) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, craneHeight, 0.5), craneAccent)
        leg.position.set(lx, craneHeight / 2, lz)
        leg.castShadow = true
        leg.receiveShadow = true
        this.group.add(leg)
      }
      const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 8.9), craneDark)
      sideBeam.position.set(lx, craneHeight - 0.2, 0)
      sideBeam.castShadow = true
      this.group.add(sideBeam)
    }

    for (const gz of [-2.4, 2.4]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.7, 0.48), craneAccent)
      girder.position.set(15.8, craneHeight + 0.25, gz)
      girder.castShadow = true
      this.group.add(girder)
    }

    // Warm overhead depot worklight illuminating the bay & buildings!
    const bayLight = new THREE.PointLight('#ffd699', 16, 26, 1.5)
    bayLight.position.set(16.5, 7.4, 0)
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

    // 6. Real Full-Color Kenney Industrial Buildings (with Textures/colormap.png) + Accent Roof Fascia
    const mainBldg = assets.clone(stop.buildingModel as ModelKey, { targetHeight: 7.6 })
    mainBldg.position.set(29.8, 0, -4.5)
    mainBldg.rotation.y = -Math.PI / 2
    this.group.add(mainBldg)

    // Glowing architectural accent banner on the main warehouse facade
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 9.5), accentGlowMat)
    fascia.position.set(25.4, 6.8, -4.5)
    this.group.add(fascia)

    const secBldg = assets.clone(stop.secondaryBuildingModel as ModelKey, { targetHeight: 5.6 })
    secBldg.position.set(29.8, 0, 11.5)
    secBldg.rotation.y = -Math.PI / 2
    this.group.add(secBldg)

    if (stop.propModel) {
      const prop = assets.clone(stop.propModel as ModelKey, {
        targetHeight: stop.propModel === 'water-tower' ? 11.8 : 4.4,
      })
      prop.position.set(27.8, 0, -17.5)
      this.group.add(prop)
    }

    // Colorful stacked maritime shipping containers in the depot yard
    const yardPalette = [stop.accentHex, '#0ea5e9', '#ef4444', '#10b981']
    const bgC1 = assets.clone('shipping-container-b', {
      targetLength: 5.8,
      tintHex: yardPalette[0],
      tintStrength: 0.48,
    })
    bgC1.position.set(19.5, 0, -15.5)
    bgC1.rotation.y = Math.PI / 2
    this.group.add(bgC1)

    const bgC1Top = assets.clone('shipping-container-a', {
      targetLength: 5.8,
      tintHex: yardPalette[1],
      tintStrength: 0.48,
    })
    bgC1Top.position.set(19.5, 2.35, -15.5)
    bgC1Top.rotation.y = Math.PI / 2
    this.group.add(bgC1Top)

    const bgC2 = assets.clone('shipping-container-c', {
      targetLength: 5.8,
      tintHex: yardPalette[2],
      tintStrength: 0.45,
    })
    bgC2.position.set(20.5, 0, 19.2)
    bgC2.rotation.y = Math.PI / 2
    this.group.add(bgC2)

    // Safety barriers separating highway shoulder from depot front
    for (const bz of [-22, -16, 16, 22]) {
      const barrier = assets.clone('construction-barrier', { targetHeight: 1.05 })
      barrier.position.set(9.1, 0, bz)
      barrier.rotation.y = Math.PI / 2
      this.group.add(barrier)
    }

    // 7. Overhead Highway Exit Gantry 44m BEFORE the depot
    const gantryGroup = new THREE.Group()
    gantryGroup.position.set(0, 0, 44)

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

    const kenneySign = assets.clone('sign-highway-wide', { targetHeight: 4.5 })
    kenneySign.position.set(11.4, 0, 1.5)
    gantryGroup.add(kenneySign)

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

  cancelActiveUnload(): void {
    if (this.unloadAnim) {
      this.group.remove(this.unloadAnim.container)
      this.unloadAnim = null
    }
    this.trolley.position.set(DEPOT_BAY_X, 8.8, 0.05)
    this.setSpreaderDrop(1.6)
  }

  startUnload(container: THREE.Group, fast: boolean, onComplete: () => void): void {
    // Prevent any duplicate container if triggered twice
    this.cancelActiveUnload()
    while (this.deliveredAnchor.children.length > 0) {
      this.deliveredAnchor.remove(this.deliveredAnchor.children[0])
    }

    container.position.set(DEPOT_BAY_X, 1.08, 0.05)
    container.rotation.set(0, 0, 0)
    this.group.add(container)

    this.trolley.position.x = DEPOT_BAY_X
    this.trolley.position.z = 0.05
    this.setSpreaderDrop(1.6)

    this.unloadAnim = {
      container,
      elapsed: 0,
      duration: fast ? 1.35 : 2.1,
      startLocalX: DEPOT_BAY_X,
      startLocalY: 1.08,
      onComplete,
    }
  }

  update(dt: number, elapsed: number): void {
    this.bayGlowMat.opacity = this.delivered
      ? 0.18
      : 0.28 + Math.sin(elapsed * 3.8 + this.stop.z * 0.05) * 0.14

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
      const u = ease(t / 0.24)
      this.trolley.position.x = a.startLocalX
      this.setSpreaderDrop(THREE.MathUtils.lerp(1.6, latchDrop, u))
    } else if (t < 0.5) {
      const u = ease((t - 0.24) / 0.26)
      const drop = THREE.MathUtils.lerp(latchDrop, carryDrop, u)
      this.setSpreaderDrop(drop)
      a.container.position.x = a.startLocalX
      a.container.position.y = craneTopY - drop - containerHeight
    } else if (t < 0.78) {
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
