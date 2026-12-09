import * as THREE from 'three'
import type { AssetLibrary, ModelKey } from './AssetLibrary'
import type { HighwayStop } from './stops'
import { createDepotPadTexture, createHighwaySignTexture } from './textures'

export const DEPOT_BAY_X = 16.0
const PAD_DROP_X = 23.2
const CRANE_LEFT_X = 12.2
const CRANE_RIGHT_X = 27.2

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
  ctx.fillText('FREIGHT EXIT', 256, 192)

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
  ctx.fillText('EXIT OFF-RAMP · [E]', 256, 890)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function createContinuousRampRibbon(
  points: THREE.Vector3[],
  halfWidth: number,
  y: number,
  mat: THREE.Material,
  lateralOffset = 0,
  tStart = 0,
  tEnd = 1,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points)
  const samples = 32
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= samples; i++) {
    const t = THREE.MathUtils.lerp(tStart, tEnd, i / samples)
    const p = curve.getPoint(t)
    const tan = curve.getTangent(t).normalize()
    const nx = -tan.z
    const nz = tan.x

    const cx = p.x + nx * lateralOffset
    const cz = p.z + nz * lateralOffset
    positions.push(cx - nx * halfWidth, y, cz - nz * halfWidth)
    positions.push(cx + nx * halfWidth, y, cz + nz * halfWidth)
    normals.push(0, 1, 0, 0, 1, 0)

    if (i < samples) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices.push(a, b, c, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setIndex(indices)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  return mesh
}

/**
 * Builds a seamless paved asphalt triangular Gore Wedge filling the exact space between
 * the main highway right edge (x = 7.45) and the curving ramp inner edge (rampLeftX) —
 * eliminating any brown dirt showing underneath the white gore chevrons!
 */
function createGoreAsphaltWedge(
  curve: THREE.CatmullRomCurve3,
  tStart: number,
  tEnd: number,
  y: number,
  mat: THREE.Material,
): THREE.Mesh {
  const samples = 20
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= samples; i++) {
    const t = THREE.MathUtils.lerp(tStart, tEnd, i / samples)
    const p = curve.getPoint(t)
    const tan = curve.getTangent(t).normalize()
    const nx = -tan.z
    const nz = tan.x
    const rampInnerX = Math.max(7.48, p.x - nx * 3.0)
    const rampInnerZ = p.z - nz * 3.0

    positions.push(7.45, y, p.z)
    positions.push(rampInnerX, y, rampInnerZ)
    normals.push(0, 1, 0, 0, 1, 0)

    if (i < samples) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices.push(a, b, c, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setIndex(indices)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  return mesh
}

function createSeamlessOffRampSystem(accentHex: string): THREE.Group {
  const g = new THREE.Group()
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: '#2b2833',
    roughness: 0.83,
    metalness: 0.05,
    side: THREE.DoubleSide,
  })
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: '#3c343f',
    roughness: 0.88,
    side: THREE.DoubleSide,
  })
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#f8ead8', side: THREE.DoubleSide })
  const amberLineMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide })
  const accentLineMat = new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide })

  // 1. Entry Off-Ramp: branches CLEANLY outward from x = 8.4 (outside right highway lane!) -> x = 16.0
  const entryPts = [
    new THREE.Vector3(8.4, 0, 74),
    new THREE.Vector3(9.4, 0, 60),
    new THREE.Vector3(12.6, 0, 42),
    new THREE.Vector3(DEPOT_BAY_X - 0.5, 0, 26),
    new THREE.Vector3(DEPOT_BAY_X, 0, 15),
  ]
  const entryCurve = new THREE.CatmullRomCurve3(entryPts)
  g.add(createContinuousRampRibbon(entryPts, 3.8, 0.014, shoulderMat))
  g.add(createContinuousRampRibbon(entryPts, 3.2, 0.02, asphaltMat))
  // Outer white line runs full length; inner amber line starts ONLY after clearing main highway (t >= 0.34)!
  g.add(createContinuousRampRibbon(entryPts, 0.13, 0.029, whiteLineMat, 3.0, 0.05, 1))
  g.add(createContinuousRampRibbon(entryPts, 0.13, 0.029, amberLineMat, -3.0, 0.34, 1))
  // Paved gore wedge between highway right edge (x=7.45) and curving off-ramp inner edge
  g.add(createGoreAsphaltWedge(entryCurve, 0.18, 0.96, 0.017, shoulderMat))

  // 2. Exit On-Ramp: leaves straight bay (x = 16.0) -> merges cleanly into x = 8.4 (outside main lane!)
  const exitPts = [
    new THREE.Vector3(DEPOT_BAY_X, 0, -15),
    new THREE.Vector3(DEPOT_BAY_X - 0.5, 0, -26),
    new THREE.Vector3(12.6, 0, -42),
    new THREE.Vector3(9.4, 0, -60),
    new THREE.Vector3(8.4, 0, -74),
  ]
  const exitCurve = new THREE.CatmullRomCurve3(exitPts)
  g.add(createContinuousRampRibbon(exitPts, 3.8, 0.014, shoulderMat))
  g.add(createContinuousRampRibbon(exitPts, 3.2, 0.02, asphaltMat))
  g.add(createContinuousRampRibbon(exitPts, 0.13, 0.029, whiteLineMat, 3.0, 0, 0.95))
  g.add(createContinuousRampRibbon(exitPts, 0.13, 0.029, amberLineMat, -3.0, 0, 0.66))
  g.add(createGoreAsphaltWedge(exitCurve, 0.04, 0.82, 0.017, shoulderMat))

  // 3. Straight bay asphalt corridor connecting entry & exit cleanly
  const bayShoulder = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 34), shoulderMat)
  bayShoulder.rotation.x = -Math.PI / 2
  bayShoulder.position.set(DEPOT_BAY_X, 0.014, 0)
  bayShoulder.receiveShadow = true
  g.add(bayShoulder)

  const bayAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 34), asphaltMat)
  bayAsphalt.rotation.x = -Math.PI / 2
  bayAsphalt.position.set(DEPOT_BAY_X, 0.02, 0)
  bayAsphalt.receiveShadow = true
  g.add(bayAsphalt)

  for (const [xOff, mat] of [
    [3.0, whiteLineMat],
    [-3.0, amberLineMat],
  ] as const) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 34), mat)
    line.rotation.x = -Math.PI / 2
    line.position.set(DEPOT_BAY_X + xOff, 0.029, 0)
    g.add(line)
  }

  // 4. Centerline Guidance Dashes aligned 100% PARALLEL to the ramp tangent (-atan2(tan.x, -tan.z))!
  for (const [curve, mat] of [
    [entryCurve, accentLineMat],
    [exitCurve, whiteLineMat],
  ] as const) {
    for (let i = 2; i <= 11; i++) {
      const t = i / 13
      const p = curve.getPoint(t)
      const tan = curve.getTangent(t).normalize()
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.5), mat)
      dash.rotation.x = -Math.PI / 2
      dash.rotation.z = -Math.atan2(tan.x, -tan.z)
      dash.position.set(p.x, 0.031, p.z)
      g.add(dash)
    }
  }

  // 5. Crisp White Interstate Gore Chevrons sitting cleanly on top of the paved Gore Asphalt Wedge!
  for (const [curve, sign] of [
    [entryCurve, 1],
    [exitCurve, -1],
  ] as const) {
    for (let i = 0; i < 6; i++) {
      const t = sign === 1 ? 0.36 + i * 0.095 : 0.16 + i * 0.095
      const p = curve.getPoint(t)
      const rampLeftX = p.x - 3.25
      const span = rampLeftX - 7.85
      if (span < 0.6) continue
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.36), whiteLineMat)
      bar.rotation.x = -Math.PI / 2
      bar.rotation.z = sign * 0.36
      bar.position.set(7.85 + span / 2, 0.027, p.z)
      g.add(bar)
    }
  }

  // 6. Industrial yard concrete apron cleanly behind the off-ramp (x = 19.8 -> 42.5)
  const yardApron = new THREE.Mesh(
    new THREE.BoxGeometry(23, 0.14, 56),
    new THREE.MeshStandardMaterial({ color: '#453d4b', roughness: 0.88 }),
  )
  yardApron.position.set(31.2, -0.055, 0)
  yardApron.receiveShadow = true
  g.add(yardApron)

  return g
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

  private craneAnim: CraneAnim | null = null
  delivered = false

  constructor(stop: HighwayStop, assets: AssetLibrary) {
    this.stop = stop
    this.group.position.set(0, 0, stop.z)

    // 1. Seamless Continuous Highway Off-Ramp & On-Ramp System with Painted Gore Island
    this.group.add(createSeamlessOffRampSystem(stop.accentHex))

    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: stop.accentHex,
      emissive: stop.accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    })

    const backCurb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 56), accentGlowMat)
    backCurb.position.set(42.4, 0.28, 0)
    this.group.add(backCurb)

    // 2. Unloading Bay Pad CENTERED EXACTLY ON THE STOPPED TRUCK (z = -1.8, matching cab -7.1 .. trailer +3.6!)
    const padTex = createDepotPadTexture(stop.index, stop.shortLabel, stop.accentHex)
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 14.4),
      new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.76 }),
    )
    pad.rotation.x = -Math.PI / 2
    pad.position.set(DEPOT_BAY_X, 0.032, -1.8)
    pad.receiveShadow = true
    this.group.add(pad)

    this.bayGlowMat = new THREE.MeshBasicMaterial({
      color: stop.accentHex,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    })
    const bayStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 20), this.bayGlowMat)
    bayStrip.rotation.x = -Math.PI / 2
    bayStrip.position.set(12.95, 0.035, -1.8)
    this.group.add(bayStrip)

    // 3. Illuminated Backlit Vertical Depot Totem Pylon safely off to the right of the ramp
    const totemTex = createDepotTotemTexture(stop.index, stop.shortLabel, stop.subtitle, stop.accentHex)
    const totemDark = new THREE.MeshStandardMaterial({ color: '#211b2c', roughness: 0.45, metalness: 0.35 })
    const totemFace = new THREE.MeshStandardMaterial({
      map: totemTex,
      emissive: '#ffffff',
      emissiveMap: totemTex,
      emissiveIntensity: 0.48,
      roughness: 0.3,
    })
    const totem = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 7.6, 0.7),
      [totemDark, totemDark, accentGlowMat, totemDark, totemFace, totemFace],
    )
    totem.position.set(22.5, 4.9, 17.5)
    totem.rotation.y = -0.35
    totem.castShadow = true
    this.group.add(totem)

    const totemBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.1), totemDark)
    totemBase.position.set(22.5, 0.6, 17.5)
    totemBase.rotation.y = -0.35
    totemBase.castShadow = true
    this.group.add(totemBase)

    // 4. Container Drop Landing Pad (x = 23.2, aligned with crane z = 0)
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

    // 5. Color-Coded Industrial Steel Gantry Crane cleanly straddling bay (x = 12.2 .. 27.2)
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
    const legSpanX = [CRANE_LEFT_X, CRANE_RIGHT_X]
    const legSpanZ = [-4.8, 4.8]

    for (const lx of legSpanX) {
      for (const lz of legSpanZ) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.52, craneHeight, 0.52), craneAccent)
        leg.position.set(lx, craneHeight / 2, lz)
        leg.castShadow = true
        leg.receiveShadow = true
        this.group.add(leg)
      }
      const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 10.1), craneDark)
      sideBeam.position.set(lx, craneHeight - 0.2, 0)
      sideBeam.castShadow = true
      this.group.add(sideBeam)
    }

    for (const gz of [-2.5, 2.5]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.7, 0.48), craneAccent)
      girder.position.set((CRANE_LEFT_X + CRANE_RIGHT_X) / 2, craneHeight + 0.25, gz)
      girder.castShadow = true
      this.group.add(girder)
    }

    const bayLight = new THREE.PointLight('#ffd699', 18, 28, 1.5)
    bayLight.position.set(19.5, 7.6, 0)
    this.group.add(bayLight)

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

    // 6. Full-Color Kenney Industrial Warehouses & Yard Containers
    const mainBldg = assets.clone(stop.buildingModel as ModelKey, { targetHeight: 7.8 })
    mainBldg.position.set(34.8, 0, -4.5)
    mainBldg.rotation.y = -Math.PI / 2
    this.group.add(mainBldg)

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 9.5), accentGlowMat)
    fascia.position.set(30.4, 6.9, -4.5)
    this.group.add(fascia)

    const secBldg = assets.clone(stop.secondaryBuildingModel as ModelKey, { targetHeight: 5.8 })
    secBldg.position.set(34.8, 0, 12.0)
    secBldg.rotation.y = -Math.PI / 2
    this.group.add(secBldg)

    if (stop.propModel) {
      const prop = assets.clone(stop.propModel as ModelKey, {
        targetHeight: stop.propModel === 'water-tower' ? 12.0 : 4.4,
      })
      prop.position.set(32.8, 0, -18.0)
      this.group.add(prop)
    }

    const yardPalette = [stop.accentHex, '#0ea5e9', '#ef4444']
    const bgC1 = assets.clone('shipping-container-b', {
      targetLength: 5.8,
      tintHex: yardPalette[0],
      tintStrength: 0.48,
    })
    bgC1.position.set(24.0, 0, -16.0)
    bgC1.rotation.y = Math.PI / 2
    this.group.add(bgC1)

    const bgC1Top = assets.clone('shipping-container-a', {
      targetLength: 5.8,
      tintHex: yardPalette[1],
      tintStrength: 0.48,
    })
    bgC1Top.position.set(24.0, 2.35, -16.0)
    bgC1Top.rotation.y = Math.PI / 2
    this.group.add(bgC1Top)

    const bgC2 = assets.clone('shipping-container-c', {
      targetLength: 5.8,
      tintHex: yardPalette[2],
      tintStrength: 0.45,
    })
    bgC2.position.set(26.0, 0, 21.0)
    bgC2.rotation.y = Math.PI / 2
    this.group.add(bgC2)

    // Divider island safely between straight highway and straight bay (z = -12..+12)
    for (const bz of [-11, -5, 5, 11]) {
      const barrier = assets.clone('construction-barrier', { targetHeight: 1.0 })
      barrier.position.set(10.5, 0, bz)
      barrier.rotation.y = Math.PI / 2
      this.group.add(barrier)
    }

    // 7. Overhead Backlit Highway Exit Gantry placed cleanly BEFORE the off-ramp junction (z = +84)!
    const gantryGroup = new THREE.Group()
    gantryGroup.position.set(0, 0, 84)

    const portalMat = new THREE.MeshStandardMaterial({ color: '#393446', metalness: 0.55, roughness: 0.45 })
    for (const px of [-9.6, 9.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 9.4, 10), portalMat)
      post.position.set(px, 4.7, 0)
      post.castShadow = true
      gantryGroup.add(post)
    }
    const crossTruss = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.48, 0.48), portalMat)
    crossTruss.position.set(0, 9.0, 0)
    crossTruss.castShadow = true
    gantryGroup.add(crossTruss)

    const kenneySign = assets.clone('sign-highway-wide', { targetHeight: 4.5 })
    kenneySign.position.set(14.0, 0, -24)
    gantryGroup.add(kenneySign)

    const signTex = createHighwaySignTexture(stop.index, stop.title, stop.subtitle, stop.accentHex)
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(13.4, 4.0, 0.26),
      [
        portalMat,
        portalMat,
        portalMat,
        portalMat,
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: 0.62,
          roughness: 0.28,
        }),
        portalMat,
      ],
    )
    signBoard.position.set(0.4, 8.4, 0.34)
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
      duration: fast ? 1.3 : 1.95,
      onComplete,
    }
  }

  startReload(nextContainer: THREE.Group, onComplete: (loadedMesh: THREE.Group) => void): void {
    this.cancelActiveCrane()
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

  update(dt: number, elapsed: number): void {
    this.bayGlowMat.opacity = this.delivered
      ? 0.18
      : 0.28 + Math.sin(elapsed * 3.8 + this.stop.z * 0.05) * 0.14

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
