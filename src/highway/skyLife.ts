import * as THREE from 'three'
import type { TimeOfDay } from './environment'

interface BirdInstance {
  root: THREE.Group
  leftWing: THREE.Mesh
  rightWing: THREE.Mesh
  speed: number
  flapPhase: number
  flapSpeed: number
  baseY: number
  driftX: number
  zSpan: number
}

interface CloudInstance {
  group: THREE.Group
  driftSpeed: number
}

const CLOUD_COLORS: Record<TimeOfDay, { main: string; emissive: string }> = {
  sunset: { main: '#ffd2a6', emissive: '#a84b40' },
  night: { main: '#2a385e', emissive: '#0c1326' },
  sunrise: { main: '#ffdec4', emissive: '#b8687a' },
  day: { main: '#ffffff', emissive: '#cbd5e1' },
}

export class SkyLife {
  readonly group = new THREE.Group()
  private readonly cloudMat: THREE.MeshStandardMaterial
  private readonly clouds: CloudInstance[] = []
  private readonly birds: BirdInstance[] = []

  constructor(zSpan = 340, cloudCount = 16, birdCount = 14) {
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: CLOUD_COLORS.sunset.main,
      emissive: CLOUD_COLORS.sunset.emissive,
      emissiveIntensity: 0.35,
      roughness: 0.92,
      flatShading: true,
    })

    // 1. Stylized fluffy low-poly sunset clouds drifting gently across the sky
    const puffGeo = new THREE.IcosahedronGeometry(1, 1)
    for (let i = 0; i < cloudCount; i++) {
      const c = new THREE.Group()
      const puffs = 3 + (i % 3)
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat)
        const s = 3.8 + ((i * 3 + p * 2) % 4) * 1.4
        m.scale.set(s * 1.5, s * 0.65, s * 1.1)
        m.position.set((p - (puffs - 1) / 2) * 5.2, (p % 2) * 1.3, ((p * 7) % 3 - 1) * 2.1)
        c.add(m)
      }
      const x = ((i * 53) % 240) - 120
      const y = 34 + (i % 4) * 9
      const z = -((i * 31) % zSpan) + 40
      c.position.set(x, y, z)
      this.group.add(c)
      this.clouds.push({ group: c, driftSpeed: 1.4 + (i % 3) * 0.7 })
    }

    // 2. Animated soaring coastal birds (flapping V-wings!)
    const birdMat = new THREE.MeshStandardMaterial({
      color: '#fff4e6',
      emissive: '#3b2434',
      emissiveIntensity: 0.2,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
    const wingGeo = new THREE.BoxGeometry(0.95, 0.05, 0.32)
    const bodyGeo = new THREE.ConeGeometry(0.14, 0.72, 5)

    for (let i = 0; i < birdCount; i++) {
      const root = new THREE.Group()
      const body = new THREE.Mesh(bodyGeo, birdMat)
      body.rotation.x = Math.PI / 2
      root.add(body)

      const leftWing = new THREE.Mesh(wingGeo, birdMat)
      leftWing.position.set(-0.46, 0, 0)
      root.add(leftWing)

      const rightWing = new THREE.Mesh(wingGeo, birdMat)
      rightWing.position.set(0.46, 0, 0)
      root.add(rightWing)

      const flock = Math.floor(i / 4)
      const member = i % 4
      const x = -45 + flock * 28 + member * 3.4
      const baseY = 14 + flock * 4.5 + (member % 2) * 1.6
      const z = -30 - flock * 68 - member * 4.2
      root.position.set(x, baseY, z)
      root.scale.setScalar(1.15)
      this.group.add(root)

      this.birds.push({
        root,
        leftWing,
        rightWing,
        speed: 7.5 + (flock % 3) * 1.8,
        flapPhase: i * 1.1,
        flapSpeed: 5.5 + (i % 3) * 0.8,
        baseY,
        driftX: (flock % 2 === 0 ? 1 : -1) * 2.2,
        zSpan,
      })
    }
  }

  setTimeOfDay(tod: TimeOfDay): void {
    const pal = CLOUD_COLORS[tod]
    this.cloudMat.color.set(pal.main)
    this.cloudMat.emissive.set(pal.emissive)
  }

  update(dt: number, elapsed: number, anchorZ: number): void {
    this.group.position.z = anchorZ

    for (const c of this.clouds) {
      c.group.position.x += c.driftSpeed * dt
      if (c.group.position.x > 140) c.group.position.x = -140
    }

    for (const b of this.birds) {
      b.root.position.z -= b.speed * dt
      b.root.position.x += Math.sin(elapsed * 0.6 + b.flapPhase) * b.driftX * dt
      b.root.position.y = b.baseY + Math.sin(elapsed * 1.8 + b.flapPhase) * 0.8

      const flap = Math.sin(elapsed * b.flapSpeed + b.flapPhase) * 0.62
      b.leftWing.rotation.z = flap
      b.rightWing.rotation.z = -flap

      if (b.root.position.z < -b.zSpan + 30) {
        b.root.position.z += b.zSpan
      }
      if (b.root.position.x > 85) b.root.position.x = -85
      if (b.root.position.x < -85) b.root.position.x = 85
    }
  }
}
