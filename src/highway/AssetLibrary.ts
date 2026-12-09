import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { createContainerDecalTexture } from './textures'

export const MODEL_PATHS = {
  // Car Kit (resolves /models/cars/Textures/colormap.png)
  'truck-flat': '/models/cars/truck-flat.glb',
  'wheel-truck': '/models/cars/wheel-truck.glb',
  sedan: '/models/cars/sedan.glb',
  'sedan-sports': '/models/cars/sedan-sports.glb',
  taxi: '/models/cars/taxi.glb',
  suv: '/models/cars/suv.glb',
  van: '/models/cars/van.glb',
  'hatchback-sports': '/models/cars/hatchback-sports.glb',
  police: '/models/cars/police.glb',
  delivery: '/models/cars/delivery.glb',
  cone: '/models/cars/cone.glb',
  box: '/models/cars/box.glb',

  // City Kit Industrial (resolves /models/industrial/Textures/colormap.png)
  'shipping-container-a': '/models/industrial/shipping-container-a.glb',
  'shipping-container-b': '/models/industrial/shipping-container-b.glb',
  'shipping-container-c': '/models/industrial/shipping-container-c.glb',
  'building-d': '/models/industrial/building-d.glb',
  'building-h': '/models/industrial/building-h.glb',
  'building-j': '/models/industrial/building-j.glb',
  'building-o': '/models/industrial/building-o.glb',
  'building-s': '/models/industrial/building-s.glb',
  'solar-panel-landscape-group': '/models/industrial/solar-panel-landscape-group.glb',
  windmill: '/models/industrial/windmill.glb',
  'water-tower': '/models/industrial/water-tower.glb',
  'detail-tank-large': '/models/industrial/detail-tank-large.glb',

  // City Kit Roads (resolves /models/roads/Textures/colormap.png)
  'sign-highway-wide': '/models/roads/sign-highway-wide.glb',
  'light-curved': '/models/roads/light-curved.glb',
  'construction-barrier': '/models/roads/construction-barrier.glb',
  'electricity-pole-wide': '/models/roads/electricity-pole-wide.glb',

  // Nature Kit (material baseColorFactor)
  tree_palmDetailedTall: '/models/nature/tree_palmDetailedTall.glb',
  tree_palmBend: '/models/nature/tree_palmBend.glb',
  tree_palmShort: '/models/nature/tree_palmShort.glb',
  tree_oak: '/models/nature/tree_oak.glb',
  rock_largeA: '/models/nature/rock_largeA.glb',
  rock_largeB: '/models/nature/rock_largeB.glb',
} as const

export type ModelKey = keyof typeof MODEL_PATHS
export const MODEL_KEYS = Object.keys(MODEL_PATHS) as ModelKey[]

export const TRAFFIC_CAR_KEYS: ModelKey[] = [
  'sedan',
  'sedan-sports',
  'taxi',
  'suv',
  'van',
  'hatchback-sports',
  'police',
  'delivery',
]

export interface LoadedCharacter {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

export class AssetLibrary {
  private readonly loader = new GLTFLoader()
  private readonly templates = new Map<string, THREE.Object3D>()
  private readonly baseSizes = new Map<string, THREE.Vector3>()
  private loaded = false

  async loadAll(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.loaded) {
      onProgress?.(1)
      return
    }
    let done = 0
    const total = MODEL_KEYS.length

    await Promise.all(
      MODEL_KEYS.map(async (key) => {
        const url = MODEL_PATHS[key]
        const isNature = url.includes('/models/nature/')
        try {
          const gltf = await this.loader.loadAsync(url)
          const root = gltf.scene

          root.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh
              mesh.castShadow = true
              mesh.receiveShadow = true
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  if (m.map) {
                    m.map.colorSpace = THREE.SRGBColorSpace
                    m.map.needsUpdate = true
                  }
                  if (isNature) {
                    m.metalness = 0.04
                    m.roughness = 0.82
                  } else {
                    m.metalness = Math.min(m.metalness, 0.16)
                    m.roughness = Math.min(Math.max(m.roughness, 0.42), 0.78)
                  }
                }
              }
            }
          })

          root.updateMatrixWorld(true)
          const box = new THREE.Box3().setFromObject(root)
          const size = new THREE.Vector3()
          box.getSize(size)
          this.baseSizes.set(key, size)

          const center = new THREE.Vector3()
          box.getCenter(center)
          const wrapper = new THREE.Group()
          root.position.set(-center.x, -box.min.y, -center.z)
          wrapper.add(root)
          this.templates.set(key, wrapper)
        } catch (err) {
          console.warn(`[AssetLibrary] Fallback for ${key}:`, err)
        } finally {
          done += 1
          onProgress?.(done / total)
        }
      }),
    )
    this.loaded = true
  }

  /**
   * Loads the rigged CC0 Kenney Blocky Character with full skeletal animation clips
   * (`idle`, `walk`, `sprint`, `pick-up`, `emote-yes`, `holding-both`, etc.).
   */
  async loadCourierCharacter(): Promise<LoadedCharacter> {
    const gltf = await this.loader.loadAsync('/models/characters/character-a.glb')
    const root = gltf.scene
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace
              m.map.needsUpdate = true
            }
            m.metalness = 0.08
            m.roughness = 0.65
          }
        }
      }
    })
    return { scene: root, animations: gltf.animations }
  }

  clone(
    key: ModelKey,
    opts: { scale?: number; targetHeight?: number; targetLength?: number; tintHex?: string; tintStrength?: number } = {},
  ): THREE.Group {
    const tpl = this.templates.get(key)
    const size = this.baseSizes.get(key)
    const out = new THREE.Group()

    if (!tpl || !size) {
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.5, 2.4),
        new THREE.MeshStandardMaterial({ color: opts.tintHex ?? '#f59e0b', roughness: 0.5 }),
      )
      fb.position.y = 0.75
      fb.castShadow = true
      fb.receiveShadow = true
      out.add(fb)
      return out
    }

    const cloned = tpl.clone(true)
    let s = opts.scale ?? 1
    if (opts.targetHeight && size.y > 0.001) {
      s = opts.targetHeight / size.y
    } else if (opts.targetLength && Math.max(size.x, size.z) > 0.001) {
      s = opts.targetLength / Math.max(size.x, size.z)
    }
    cloned.scale.setScalar(s)

    if (opts.tintHex) {
      const tint = new THREE.Color(opts.tintHex)
      const strength = opts.tintStrength ?? 0.35
      cloned.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh
          if (mesh.material instanceof THREE.MeshStandardMaterial) {
            const mat = mesh.material.clone()
            mat.color.lerp(tint, strength)
            mesh.material = mat
          }
        }
      })
    }

    out.add(cloned)
    return out
  }

  createCargoContainer(
    variant: 'shipping-container-a' | 'shipping-container-b' | 'shipping-container-c',
    code: string,
    shortLabel: string,
    accentHex: string,
  ): THREE.Group {
    const containerGroup = new THREE.Group()
    const raw = this.clone(variant, { tintHex: accentHex, tintStrength: 0.65 })

    raw.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(raw)
    const size = new THREE.Vector3()
    box.getSize(size)

    if (size.x > size.z * 1.15) {
      raw.rotation.y = Math.PI / 2
      raw.updateMatrixWorld(true)
      box.setFromObject(raw)
      box.getSize(size)
    }

    const sx = size.x > 0.01 ? 2.42 / size.x : 1
    const sy = size.y > 0.01 ? 2.42 / size.y : 1
    const sz = size.z > 0.01 ? 6.0 / size.z : 1
    raw.scale.set(sx, sy, sz)
    containerGroup.add(raw)

    const decalTex = createContainerDecalTexture(code, shortLabel, accentHex)
    const decalMat = new THREE.MeshStandardMaterial({
      map: decalTex,
      roughness: 0.45,
      metalness: 0.12,
    })
    const decalGeo = new THREE.PlaneGeometry(5.1, 1.85)

    const leftDecal = new THREE.Mesh(decalGeo, decalMat)
    leftDecal.position.set(-1.24, 1.24, 0)
    leftDecal.rotation.y = -Math.PI / 2
    containerGroup.add(leftDecal)

    const rightDecal = new THREE.Mesh(decalGeo, decalMat)
    rightDecal.position.set(1.24, 1.24, 0)
    rightDecal.rotation.y = Math.PI / 2
    containerGroup.add(rightDecal)

    const roofStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.09, 5.6),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
    )
    roofStripe.position.set(0, 2.45, 0)
    containerGroup.add(roofStripe)

    return containerGroup
  }
}
