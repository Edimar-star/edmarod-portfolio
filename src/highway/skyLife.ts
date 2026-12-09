import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { TimeOfDay } from './environment'

interface BirdInstance {
  root: THREE.Group
  mixer: THREE.AnimationMixer | null
  speed: number
  phase: number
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
  private readonly zSpan: number
  private readonly birdCount: number

  constructor(zSpan = 340, cloudCount = 16, birdCount = 12) {
    this.zSpan = zSpan
    this.birdCount = birdCount

    this.cloudMat = new THREE.MeshStandardMaterial({
      color: CLOUD_COLORS.sunset.main,
      emissive: CLOUD_COLORS.sunset.emissive,
      emissiveIntensity: 0.35,
      roughness: 0.92,
      flatShading: true,
    })

    // 1. Fluffy stylized low-poly drifting clouds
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

    // 2. Load real morph-target animated 3D Stork.glb coastal birds!
    void this.loadAnimatedBirds()
  }

  private async loadAnimatedBirds(): Promise<void> {
    try {
      const loader = new GLTFLoader()
      const gltf = await loader.loadAsync('/models/nature/Stork.glb')
      const baseScene = gltf.scene
      const clip = gltf.animations[0] ?? null

      baseScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh
          m.castShadow = false
          m.receiveShadow = false
          if (m.material instanceof THREE.MeshStandardMaterial) {
            m.material.roughness = 0.65
            m.material.metalness = 0.05
          }
        }
      })

      for (let i = 0; i < this.birdCount; i++) {
        const birdMesh = baseScene.clone(true)
        // Stork.glb spans ~197 units across wings -> 0.0155 scale gives crisp ~3m coastal seabird!
        birdMesh.scale.setScalar(0.014 + (i % 3) * 0.0022)
        // Stork beak faces +Z; rotate PI so it flies forward along -Z
        birdMesh.rotation.y = Math.PI

        const root = new THREE.Group()
        root.add(birdMesh)

        const flock = Math.floor(i / 4)
        const member = i % 4
        const x = -46 + flock * 30 + member * 4.2
        const baseY = 15 + flock * 4.2 + (member % 2) * 1.8
        const z = -34 - flock * 74 - member * 5.0
        root.position.set(x, baseY, z)
        this.group.add(root)

        let mixer: THREE.AnimationMixer | null = null
        if (clip) {
          mixer = new THREE.AnimationMixer(birdMesh)
          const action = mixer.clipAction(clip)
          action.timeScale = 0.85 + (i % 4) * 0.1
          action.play()
          // Offset phase so every bird flaps naturally out of sync
          mixer.setTime((i * 0.37) % Math.max(0.1, clip.duration))
        }

        this.birds.push({
          root,
          mixer,
          speed: 8.5 + (flock % 3) * 2.0,
          phase: i * 1.15,
          baseY,
          driftX: (flock % 2 === 0 ? 1 : -1) * 3.2,
          zSpan: this.zSpan,
        })
      }
    } catch (err) {
      console.warn('[SkyLife] Could not load Stork.glb:', err)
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
      if (b.mixer) b.mixer.update(dt)

      const vx = Math.cos(elapsed * 0.5 + b.phase) * b.driftX
      const vz = -b.speed
      b.root.position.x += vx * dt
      b.root.position.z += vz * dt
      b.root.position.y = b.baseY + Math.sin(elapsed * 1.5 + b.phase) * 0.9

      // Gently bank bird into its actual lateral glide direction
      b.root.rotation.y = Math.atan2(-vx, -vz)
      b.root.rotation.z = THREE.MathUtils.clamp(-vx * 0.06, -0.25, 0.25)

      if (b.root.position.z < -b.zSpan + 30) b.root.position.z += b.zSpan
      if (b.root.position.x > 95) b.root.position.x = -95
      if (b.root.position.x < -95) b.root.position.x = 95
    }
  }
}
