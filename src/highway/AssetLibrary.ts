import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { createContainerDecalTexture } from './textures'

export const MODEL_KEYS = [
  'truck-flat',
  'wheel-truck',
  'sedan',
  'sedan-sports',
  'taxi',
  'suv',
  'van',
  'hatchback-sports',
  'police',
  'delivery',
  'cone',
  'shipping-container-a',
  'shipping-container-b',
  'shipping-container-c',
  'building-d',
  'building-h',
  'building-j',
  'building-o',
  'building-s',
  'solar-panel-landscape-group',
  'windmill',
  'water-tower',
  'detail-tank-large',
  'sign-highway-wide',
  'light-curved',
  'construction-barrier',
  'tree_palmDetailedTall',
  'tree_palmBend',
  'tree_palmShort',
  'tree_oak',
  'rock_largeA',
  'rock_largeB',
] as const

export type ModelKey = (typeof MODEL_KEYS)[number]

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

export class AssetLibrary {
  private readonly loader = new GLTFLoader()
  private readonly templates = new Map<string, THREE.Object3D>()
  private readonly baseSizes = new Map<string, THREE.Vector3>()

  async loadAll(onProgress?: (ratio: number) => void): Promise<void> {
    let loaded = 0
    const total = MODEL_KEYS.length

    await Promise.all(
      MODEL_KEYS.map(async (key) => {
        try {
          const gltf = await this.loader.loadAsync(`/models/${key}.glb`)
          const root = gltf.scene

          root.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh
              mesh.castShadow = true
              mesh.receiveShadow = true
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.roughness = Math.min(Math.max(m.roughness, 0.38), 0.85)
                  m.metalness = Math.min(m.metalness, 0.25)
                }
              }
            }
          })

          // Measure original bounding box to normalize grounding later
          root.updateMatrixWorld(true)
          const box = new THREE.Box3().setFromObject(root)
          const size = new THREE.Vector3()
          box.getSize(size)
          this.baseSizes.set(key, size)

          // Shift internal root so its bottom sits cleanly at y = 0 and X/Z centered
          const center = new THREE.Vector3()
          box.getCenter(center)
          const wrapper = new THREE.Group()
          root.position.set(-center.x, -box.min.y, -center.z)
          wrapper.add(root)
          this.templates.set(key, wrapper)
        } catch (err) {
          console.warn(`[AssetLibrary] Fallback for ${key}.glb:`, err)
        } finally {
          loaded += 1
          onProgress?.(loaded / total)
        }
      }),
    )
  }

  /**
   * Clones a loaded Kenney CC0 model grounded at y = 0.
   * Pass uniform `scale` OR `targetHeight` to scale proportionally.
   */
  clone(key: ModelKey, opts: { scale?: number; targetHeight?: number; targetLength?: number } = {}): THREE.Group {
    const tpl = this.templates.get(key)
    const size = this.baseSizes.get(key)
    const out = new THREE.Group()

    if (!tpl || !size) {
      // Safe fallback box (should never trigger when public/models/*.glb are present)
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.5, 2.4),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }),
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
    out.add(cloned)
    return out
  }

  /**
   * Builds a bespoke cargo container from Kenney's real CC0 shipping-container GLB,
   * scaled to standard highway semi-trailer proportions (~2.5m W × 2.55m H × 6.2m L)
   * with high-DPI stop decals mounted on both sides.
   */
  createCargoContainer(
    variant: 'shipping-container-a' | 'shipping-container-b' | 'shipping-container-c',
    code: string,
    shortLabel: string,
    accentHex: string,
  ): THREE.Group {
    const containerGroup = new THREE.Group()
    const raw = this.clone(variant)

    // Measure current container and fit to ~2.45m wide, 2.45m high, 6.1m long along Z
    raw.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(raw)
    const size = new THREE.Vector3()
    box.getSize(size)

    // If the container's long axis is along X, rotate 90deg so length lies along Z (highway axis)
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

    // Subtle accent tint on the shipping container material while keeping Kenney's shading
    const tint = new THREE.Color(accentHex)
    raw.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh
        if (mesh.material instanceof THREE.MeshStandardMaterial) {
          const mat = mesh.material.clone()
          mat.color.lerp(tint, 0.58)
          mat.roughness = 0.52
          mat.metalness = 0.22
          mesh.material = mat
        }
      }
    })
    containerGroup.add(raw)

    // Side decals on left (-X) and right (+X) container walls
    const decalTex = createContainerDecalTexture(code, shortLabel, accentHex)
    const decalMat = new THREE.MeshStandardMaterial({
      map: decalTex,
      roughness: 0.48,
      metalness: 0.15,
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

    // Subtle top roof beacon strip so player sees cargo color clearly from chase cam
    const roofStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.08, 5.5),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.28,
        roughness: 0.35,
      }),
    )
    roofStripe.position.set(0, 2.45, 0)
    containerGroup.add(roofStripe)

    return containerGroup
  }
}
