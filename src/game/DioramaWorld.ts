import * as THREE from 'three'
import { WORLD_ZONES, type WorldZone } from './worldZones'
import type { EcosystemTelemetry } from '../services/status'
import { statusColorHex } from '../services/status'

export interface RampDef {
  x: number
  z: number
  heading: number // direction the ramp ascends toward
  length: number
  width: number
  height: number
}

export interface DynamicProp {
  mesh: THREE.Object3D
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  rz: number
  vrx: number
  vrz: number
  radius: number
  halfHeight: number
  knocked: boolean
  initialPos: THREE.Vector3
}

export interface CollectibleStar {
  mesh: THREE.Group
  x: number
  z: number
  baseY: number
  collected: boolean
}

export interface ZoneVisual {
  zone: WorldZone
  padRing: THREE.Mesh
  padMaterial: THREE.MeshBasicMaterial
  beaconMat?: THREE.MeshStandardMaterial
  animatedMesh?: THREE.Object3D
}

function createGroundTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#e6aa71'
  ctx.fillRect(0, 0, size, size)

  // Subtle warm sand & terracotta speckles
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const r = 0.8 + Math.random() * 2.4
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(210, 134, 72, 0.28)'
        : i % 3 === 1
          ? 'rgba(255, 224, 184, 0.25)'
          : 'rgba(186, 112, 58, 0.16)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(22, 22)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createSignTexture(
  title: string,
  subtitle: string,
  accent: string,
  darkBg = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const ctx = canvas.getContext('2d')!

  // Cream editorial card with crisp accent bar
  ctx.fillStyle = darkBg ? '#1e2433' : '#fffaf2'
  ctx.fillRect(0, 0, 512, 192)

  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 512, 22)

  ctx.strokeStyle = darkBg ? '#334155' : '#e5d4be'
  ctx.lineWidth = 8
  ctx.strokeRect(4, 4, 504, 184)

  ctx.fillStyle = darkBg ? '#fff7eb' : '#18181b'
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(title, 256, 98)

  ctx.fillStyle = darkBg ? '#cbd5e1' : '#57534e'
  ctx.font = '600 22px "JetBrains Mono", monospace'
  ctx.fillText(subtitle.slice(0, 34), 256, 146)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createFloorDecalTexture(text: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 256)

  ctx.fillStyle = 'rgba(255, 248, 236, 0.88)'
  ctx.font = '800 108px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(text, 512, 128)

  ctx.fillStyle = 'rgba(130, 68, 28, 0.72)'
  ctx.font = '700 34px "JetBrains Mono", monospace'
  ctx.fillText(sub, 512, 190)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const sq = 16
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#fff8ee' : '#1f2430'
      ctx.fillRect(x, y, sq, sq)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class DioramaWorld {
  public readonly group = new THREE.Group()
  public readonly ramps: RampDef[] = []
  public readonly props: DynamicProp[] = []
  public readonly stars: CollectibleStar[] = []
  public readonly zoneVisuals: ZoneVisual[] = []

  constructor() {
    this.buildTerrainAndCircuit()
    this.buildStartGantry()
    this.buildZonesAndLandmarks()
    this.buildRamps()
    this.buildDynamicProps()
    this.buildCollectibleStars()
    this.buildScenery()
  }

  private buildTerrainAndCircuit(): void {
    // Warm sunlit terracotta desert/island base
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.MeshStandardMaterial({
        map: createGroundTexture(),
        roughness: 0.94,
        metalness: 0.02,
      }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.group.add(ground)

    // Raised oval asphalt circuit (rX=27, rZ=25) built cleanly as a ribbon
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x3b3f4a,
      roughness: 0.88,
      metalness: 0.05,
    })
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfef3e2 })
    const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xe5534b, roughness: 0.7 })
    const curbCreamMat = new THREE.MeshStandardMaterial({ color: 0xfff7eb, roughness: 0.7 })

    const segments = 72
    const rx = 27
    const rz = 25
    const trackWidth = 6.4

    const positions: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * Math.PI * 2
      const cx = Math.cos(t) * rx
      const cz = Math.sin(t) * rz
      const nx = Math.cos(t) / rx
      const nz = Math.sin(t) / rz
      const nLen = Math.hypot(nx, nz)
      const ux = nx / nLen
      const uz = nz / nLen

      const ix = cx - ux * (trackWidth * 0.5)
      const iz = cz - uz * (trackWidth * 0.5)
      const ox = cx + ux * (trackWidth * 0.5)
      const oz = cz + uz * (trackWidth * 0.5)

      positions.push(ix, 0.025, iz, ox, 0.025, oz)
      if (i < segments) {
        const a = i * 2
        const b = a + 1
        const c = a + 2
        const d = a + 3
        indices.push(a, c, b, b, c, d)
      }

      // Dashed centerline & alternating racing curbs
      if (i < segments) {
        const angle = Math.atan2(-Math.sin(t) * rx, Math.cos(t) * rz)
        if (i % 2 === 0) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.35), dashMat)
          dash.rotation.x = -Math.PI / 2
          dash.rotation.z = -angle
          dash.position.set(cx, 0.04, cz)
          this.group.add(dash)
        }
        // Corner curbs
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.12, 1.75),
          i % 2 === 0 ? curbRedMat : curbCreamMat,
        )
        curb.position.set(cx + ux * (trackWidth * 0.5 + 0.25), 0.06, cz + uz * (trackWidth * 0.5 + 0.25))
        curb.rotation.y = angle
        curb.receiveShadow = true
        curb.castShadow = true
        this.group.add(curb)
      }
    }

    const trackGeo = new THREE.BufferGeometry()
    trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    trackGeo.setIndex(indices)
    trackGeo.computeVertexNormals()
    const trackMesh = new THREE.Mesh(trackGeo, asphaltMat)
    trackMesh.receiveShadow = true
    this.group.add(trackMesh)

    // Central North-South Boulevard connecting Start Plaza <-> Experience Highway <-> Infield
    const boulevard = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.04, 48), asphaltMat)
    boulevard.position.set(0, 0.018, 0)
    boulevard.receiveShadow = true
    this.group.add(boulevard)

    // Central circular Start Plaza apron
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(8.2, 8.4, 0.05, 48),
      new THREE.MeshStandardMaterial({ color: 0x484d59, roughness: 0.86 }),
    )
    plaza.position.set(0, 0.02, 2)
    plaza.receiveShadow = true
    this.group.add(plaza)

    // Painted ground decal: EDILBERTO RODRIGUEZ
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 3.8),
      new THREE.MeshBasicMaterial({
        map: createFloorDecalTexture('EDMAROD', 'DRIVE AROUND · USE WASD OR CLICK MAP'),
        transparent: true,
      }),
    )
    decal.rotation.x = -Math.PI / 2
    decal.position.set(0, 0.055, -7.5)
    this.group.add(decal)
  }

  private buildStartGantry(): void {
    const gantry = new THREE.Group()
    gantry.position.set(0, 0, -2.5)

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.55 })
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xef5b3c, roughness: 0.5 })

    for (const sx of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.6, 0.45), pillarMat)
      p.position.set(sx, 2.3, 0)
      p.castShadow = true
      gantry.add(p)

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), accentMat)
      base.position.set(sx, 0.25, 0)
      base.castShadow = true
      gantry.add(base)
    }

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 1.35, 0.35),
      new THREE.MeshStandardMaterial({
        map: createSignTexture('EDILBERTO RODRÍGUEZ', 'SOFTWARE & PLATFORM ENGINEER', '#ef5b3c', true),
        roughness: 0.6,
      }),
    )
    banner.position.set(0, 4.1, 0)
    banner.castShadow = true
    gantry.add(banner)

    // Checkered finish stripe on ground right under gantry
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.4),
      new THREE.MeshBasicMaterial({ map: createCheckeredTexture() }),
    )
    stripe.rotation.x = -Math.PI / 2
    stripe.position.set(0, 0.05, 0)
    gantry.add(stripe)

    this.group.add(gantry)
  }

  private buildZonesAndLandmarks(): void {
    for (const zone of WORLD_ZONES) {
      const color = new THREE.Color(zone.accent)

      // Glowing tactile parking pad on ground
      const padMaterial = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
      const padRing = new THREE.Mesh(new THREE.RingGeometry(zone.radius - 0.35, zone.radius, 48), padMaterial)
      padRing.rotation.x = -Math.PI / 2
      padRing.position.set(zone.x, 0.06, zone.z)
      this.group.add(padRing)

      const padFill = new THREE.Mesh(
        new THREE.CircleGeometry(zone.radius - 0.35, 48),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14 }),
      )
      padFill.rotation.x = -Math.PI / 2
      padFill.position.set(zone.x, 0.052, zone.z)
      this.group.add(padFill)

      // Place physical billboard & miniature landmark just outside the parking circle
      const outward = new THREE.Vector2(zone.x, zone.z)
      if (outward.lengthSq() < 1) outward.set(0, 1)
      outward.normalize()

      const landmarkX = zone.x + outward.x * (zone.radius + 2.8)
      const landmarkZ = zone.z + outward.y * (zone.radius + 2.8)
      const faceCenter = Math.atan2(-outward.x, -outward.y)

      // Physical 3D Billboard Sign
      if (zone.id !== 'about') {
        const signGroup = new THREE.Group()
        signGroup.position.set(landmarkX, 0, landmarkZ)
        signGroup.rotation.y = faceCenter

        const postMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.8 })
        for (const px of [-2.1, 2.1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 8), postMat)
          post.position.set(px, 1.8, 0)
          post.castShadow = true
          signGroup.add(post)
        }

        const board = new THREE.Mesh(
          new THREE.BoxGeometry(5.4, 2.0, 0.24),
          new THREE.MeshStandardMaterial({
            map: createSignTexture(zone.label, zone.subtitle, zone.accent),
            roughness: 0.55,
          }),
        )
        board.position.set(0, 2.8, 0)
        board.castShadow = true
        signGroup.add(board)

        // Live status beacon orb atop project signs
        let beaconMat: THREE.MeshStandardMaterial | undefined
        if (zone.kind === 'project') {
          beaconMat = new THREE.MeshStandardMaterial({
            color: 0x22c55e,
            emissive: 0x22c55e,
            emissiveIntensity: 0.75,
            roughness: 0.3,
          })
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), beaconMat)
          orb.position.set(2.3, 4.05, 0)
          orb.castShadow = true
          signGroup.add(orb)
        }

        // Miniature stylized 3D sculpture beside the billboard
        const mini = this.buildZoneMiniLandmark(zone, color)
        mini.position.set(-3.7, 0, 0.5)
        signGroup.add(mini)

        this.group.add(signGroup)
        this.zoneVisuals.push({
          zone,
          padRing,
          padMaterial,
          beaconMat,
          animatedMesh: mini,
        })
      } else {
        this.zoneVisuals.push({ zone, padRing, padMaterial })
      }
    }

    // Extra roadside Career Milestones along Experience Highway
    const milestones = [
      { x: -5.5, z: -13, title: 'ENERGÍA SOLAR', sub: '2026 · ERP ALUTIONS', color: '#f59e0b' },
      { x: 5.5, z: -13, title: 'COLURS', sub: '2025-26 · FINTECH BRE-B', color: '#10b981' },
      { x: -5.5, z: -19, title: 'INDEPENDENT', sub: '2024-25 · AWS & ML', color: '#ef5b3c' },
      { x: 5.5, z: -19, title: 'APPALANCA', sub: '2023 · DJANGO', color: '#3b82f6' },
    ]
    for (const m of milestones) {
      const post = new THREE.Group()
      post.position.set(m.x, 0, m.z)
      post.rotation.y = m.x < 0 ? Math.PI * 0.25 : -Math.PI * 0.25
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.8 }),
      )
      pole.position.y = 1.1
      pole.castShadow = true
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.2, 0.16),
        new THREE.MeshStandardMaterial({ map: createSignTexture(m.title, m.sub, m.color), roughness: 0.6 }),
      )
      plaque.position.y = 2.0
      plaque.castShadow = true
      post.add(pole, plaque)
      this.group.add(post)
    }
  }

  private buildZoneMiniLandmark(zone: WorldZone, color: THREE.Color): THREE.Group {
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.12 })
    const cream = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.6 })

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.4, 16), cream)
    plinth.position.y = 0.2
    plinth.castShadow = true
    plinth.receiveShadow = true
    g.add(plinth)

    const top = new THREE.Group()
    top.position.y = 1.55
    if (zone.id === 'data-platform') {
      const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), mat)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 8, 24), cream)
      ring.rotation.x = Math.PI * 0.35
      globe.castShadow = true
      top.add(globe, ring)
    } else if (zone.id === 'wegotyou') {
      const octa = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), mat)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 8, 28), mat)
      octa.castShadow = true
      top.add(octa, ring)
    } else if (zone.id === 'support-platform') {
      const bubble = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.45), mat)
      const dot1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), cream)
      const dot2 = dot1.clone()
      dot1.position.set(-0.25, 0, 0.26)
      dot2.position.set(0.25, 0, 0.26)
      bubble.castShadow = true
      top.add(bubble, dot1, dot2)
    } else {
      const prism = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), mat)
      prism.castShadow = true
      top.add(prism)
    }

    g.add(top)
    g.userData.spinTarget = top
    return g
  }

  private buildRamps(): void {
    const defs: RampDef[] = [
      { x: 11, z: 10, heading: Math.PI * 0.5, length: 6.4, width: 4.4, height: 1.55 },
      { x: -11, z: 10, heading: -Math.PI * 0.5, length: 6.4, width: 4.4, height: 1.55 },
    ]

    const rampMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 })
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfff7eb, roughness: 0.6 })

    for (const r of defs) {
      this.ramps.push(r)
      // Wedge geometry ascending along local +Z from -length/2 (y=0) to +length/2 (y=height)
      const shape = new THREE.Shape()
      shape.moveTo(-r.length / 2, 0)
      shape.lineTo(r.length / 2, 0)
      shape.lineTo(r.length / 2, r.height)
      shape.closePath()

      const geo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false })
      geo.translate(0, 0, -r.width / 2)
      // Rotate so +X (ramp climb) aligns with local +Z
      geo.rotateY(-Math.PI / 2)

      const mesh = new THREE.Mesh(geo, rampMat)
      mesh.position.set(r.x, 0, r.z)
      mesh.rotation.y = r.heading
      mesh.castShadow = true
      mesh.receiveShadow = true

      // Decorative chevron rails
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, r.length), stripeMat)
      railL.position.set(-r.width / 2 + 0.12, r.height * 0.52, 0)
      railL.rotation.x = -Math.atan2(r.height, r.length)
      const railR = railL.clone()
      railR.position.x = r.width / 2 - 0.12
      mesh.add(railL, railR)

      this.group.add(mesh)
    }
  }

  private buildDynamicProps(): void {
    // 1. 6-Pin Bowling Alley in Central Infield (0, 14..18)
    const pinWhite = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.45 })
    const pinRed = new THREE.MeshStandardMaterial({ color: 0xe5534b, roughness: 0.45 })

    const bowlingCoords = [
      [0, 14.0],
      [-0.9, 15.4], [0.9, 15.4],
      [-1.8, 16.8], [0, 16.8], [1.8, 16.8],
    ]
    for (const [bx, bz] of bowlingCoords) {
      const pin = new THREE.Group()
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.05, 10), pinWhite)
      body.position.y = 0.52
      body.castShadow = true
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.16, 10), pinRed)
      stripe.position.y = 0.85
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), pinWhite)
      head.position.y = 1.15
      head.castShadow = true
      pin.add(body, stripe, head)
      pin.position.set(bx, 0, bz)
      this.group.add(pin)
      this.props.push({
        mesh: pin,
        x: bx, y: 0, z: bz,
        vx: 0, vy: 0, vz: 0,
        rx: 0, rz: 0, vrx: 0, vrz: 0,
        radius: 0.42,
        halfHeight: 0.65,
        knocked: false,
        initialPos: new THREE.Vector3(bx, 0, bz),
      })
    }

    // 2. Traffic Cones along curves & Start Plaza
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.55 })
    const coneStripe = new THREE.MeshStandardMaterial({ color: 0xfff7eb, roughness: 0.5 })
    const coneCoords = [
      [-5.2, 6], [5.2, 6], [22, -4], [22, 17],
      [-22, 4], [-22, -16], [8, 23], [-8, -21],
      [14, -19], [-14, 21],
    ]
    for (const [cx, cz] of coneCoords) {
      const cone = new THREE.Group()
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.7), coneMat)
      base.position.y = 0.05
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 10), coneMat)
      tip.position.y = 0.48
      tip.castShadow = true
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.18, 10), coneStripe)
      band.position.y = 0.48
      cone.add(base, tip, band)
      cone.position.set(cx, 0, cz)
      this.group.add(cone)
      this.props.push({
        mesh: cone,
        x: cx, y: 0, z: cz,
        vx: 0, vy: 0, vz: 0,
        rx: 0, rz: 0, vrx: 0, vrz: 0,
        radius: 0.45,
        halfHeight: 0.45,
        knocked: false,
        initialPos: new THREE.Vector3(cx, 0, cz),
      })
    }

    // 3. Wooden Crates near Skills & Excel
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb97a45, roughness: 0.85 })
    const crateCoords = [
      [15, -10], [16.3, -10], [15.65, -8.8],
      [-17, 13], [-18.3, 13], [-17.65, 14.2],
      [6, 17], [-6, 17],
    ]
    for (const [kx, kz] of crateCoords) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), crateMat)
      box.position.set(kx, 0.525, kz)
      box.castShadow = true
      box.receiveShadow = true
      this.group.add(box)
      this.props.push({
        mesh: box,
        x: kx, y: 0.525, z: kz,
        vx: 0, vy: 0, vz: 0,
        rx: 0, rz: 0, vrx: 0, vrz: 0,
        radius: 0.65,
        halfHeight: 0.525,
        knocked: false,
        initialPos: new THREE.Vector3(kx, 0.525, kz),
      })
    }
  }

  private buildCollectibleStars(): void {
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 0.45,
      roughness: 0.2,
    })

    const spots = [
      [15.5, 10, 2.3],   // airborne off East Ramp!
      [-15.5, 10, 2.3],  // airborne off West Ramp!
      [0, -15, 1.3],     // Experience Highway
      [27, -4, 1.3],     // East Straight
      [22, 20, 1.3],     // SE Curve
      [2, 27, 1.3],      // South Curve
      [-26, 4, 1.3],     // West Straight
      [-21, -18, 1.3],   // NW Curve
    ]

    for (const [x, z, y] of spots) {
      const g = new THREE.Group()
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), starMat)
      gem.scale.set(1, 1.25, 0.55)
      gem.castShadow = true
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.05, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.7 }),
      )
      g.add(gem, halo)
      g.position.set(x, y, z)
      this.group.add(g)
      this.stars.push({ mesh: g, x, z, baseY: y, collected: false })
    }
  }

  private buildScenery(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.9 })
    const leafGreenA = new THREE.MeshStandardMaterial({ color: 0x4d9a62, roughness: 0.8 })
    const leafGreenB = new THREE.MeshStandardMaterial({ color: 0x3b7d54, roughness: 0.8 })
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xc97b4b, roughness: 0.92 })

    // Ring of stylized low-poly trees & boulders framing the sunlit island
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2 + (i % 3) * 0.04
      const dist = 37 + (i % 4) * 3.8
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * (dist * 0.92)

      const tree = new THREE.Group()
      tree.position.set(x, 0, z)
      const scale = 0.85 + (i % 5) * 0.16

      if (i % 3 === 0) {
        // Stylized Caribbean Palm
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.6, 7), trunkMat)
        trunk.position.y = 2.3
        trunk.rotation.z = 0.12
        trunk.castShadow = true
        tree.add(trunk)

        for (let f = 0; f < 5; f++) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 5), leafGreenA)
          const fa = (f / 5) * Math.PI * 2
          frond.position.set(Math.cos(fa) * 0.8 + 0.25, 4.5, Math.sin(fa) * 0.8)
          frond.rotation.z = Math.cos(fa) * -1.05
          frond.rotation.x = Math.sin(fa) * 1.05
          frond.castShadow = true
          tree.add(frond)
        }
      } else {
        // Stylized Layered Diorama Pine
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.4, 7), trunkMat)
        trunk.position.y = 0.7
        trunk.castShadow = true
        const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.3, 7), leafGreenB)
        tier1.position.y = 2.2
        tier1.castShadow = true
        const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.9, 7), leafGreenA)
        tier2.position.y = 3.5
        tier2.castShadow = true
        tree.add(trunk, tier1, tier2)
      }

      tree.scale.setScalar(scale)
      this.group.add(tree)

      if (i % 2 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (i % 3) * 0.45, 0), rockMat)
        rock.position.set(x * 0.94 + 1.8, 0.45, z * 0.94 - 1.2)
        rock.scale.set(1.2, 0.65, 1.0)
        rock.rotation.y = i
        rock.castShadow = true
        rock.receiveShadow = true
        this.group.add(rock)
      }
    }
  }

  public getRampHeightAt(x: number, z: number): { height: number; slopeBoost: number } {
    for (const r of this.ramps) {
      const dx = x - r.x
      const dz = z - r.z
      const cos = Math.cos(-r.heading)
      const sin = Math.sin(-r.heading)
      const localX = dx * cos - dz * sin
      const localZ = dx * sin + dz * cos
      if (Math.abs(localX) <= r.width * 0.55 && Math.abs(localZ) <= r.length * 0.52) {
        const t = THREE.MathUtils.clamp((localZ + r.length * 0.5) / r.length, 0, 1)
        return { height: t * r.height, slopeBoost: t > 0.72 ? 5.6 : 0 }
      }
    }
    return { height: 0, slopeBoost: 0 }
  }

  public applyTelemetry(telemetry: EcosystemTelemetry): void {
    for (const zv of this.zoneVisuals) {
      if (!zv.beaconMat || !zv.zone.projectSlug) continue
      const svc = telemetry.services[zv.zone.projectSlug === 'engineering-platform' ? 'platform' : zv.zone.projectSlug]
      if (!svc) continue
      const hex = statusColorHex(svc.status)
      zv.beaconMat.color.set(hex)
      zv.beaconMat.emissive.set(hex)
    }
  }

  public resetProps(): void {
    for (const p of this.props) {
      p.x = p.initialPos.x
      p.y = p.initialPos.y
      p.z = p.initialPos.z
      p.vx = p.vy = p.vz = 0
      p.rx = p.rz = p.vrx = p.vrz = 0
      p.knocked = false
      p.mesh.position.copy(p.initialPos)
      p.mesh.rotation.set(0, 0, 0)
    }
    for (const s of this.stars) {
      s.collected = false
      s.mesh.visible = true
      s.mesh.scale.setScalar(1)
    }
  }

  public update(dt: number, elapsed: number, activeZoneId: string | null): void {
    for (const zv of this.zoneVisuals) {
      const isAct = zv.zone.id === activeZoneId
      const pulse = 1.0 + Math.sin(elapsed * 3.0) * (isAct ? 0.06 : 0.02)
      zv.padRing.scale.set(pulse, pulse, 1)
      zv.padMaterial.opacity = isAct ? 1.0 : 0.72
      const spin = zv.animatedMesh?.userData.spinTarget as THREE.Object3D | undefined
      if (spin) {
        spin.rotation.y += dt * (isAct ? 1.8 : 0.7)
      }
    }

    for (const s of this.stars) {
      if (s.collected) continue
      s.mesh.rotation.y += dt * 2.1
      s.mesh.position.y = s.baseY + Math.sin(elapsed * 2.8 + s.x) * 0.22
    }
  }
}
