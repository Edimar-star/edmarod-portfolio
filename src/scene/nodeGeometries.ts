import * as THREE from 'three'
import type { Project } from '../data/projects'

export interface SatelliteRig {
  project: Project
  root: THREE.Group
  sculpture: THREE.Group
  hitMesh: THREE.Mesh
  statusHalo: THREE.Mesh
  statusHaloMaterial: THREE.MeshBasicMaterial
  accentMaterial: THREE.MeshStandardMaterial
  wireMaterial: THREE.MeshBasicMaterial
  animatedParts: Array<{ mesh: THREE.Object3D; speedX: number; speedY: number; speedZ: number }>
  pulseRings: THREE.Mesh[]
}

export function buildProjectSatellite(project: Project): SatelliteRig {
  const accent = new THREE.Color(project.accentHex)
  const root = new THREE.Group()
  const sculpture = new THREE.Group()
  root.add(sculpture)

  const accentMaterial = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.42,
    metalness: 0.55,
    roughness: 0.28,
  })

  const darkCoreMat = new THREE.MeshStandardMaterial({
    color: 0x0b1528,
    metalness: 0.7,
    roughness: 0.32,
  })

  const wireMaterial = new THREE.MeshBasicMaterial({
    color: accent,
    wireframe: true,
    transparent: true,
    opacity: 0.34,
  })

  const animatedParts: SatelliteRig['animatedParts'] = []
  const pulseRings: THREE.Mesh[] = []

  switch (project.geometryKind) {
    case 'marketplace-nexus': {
      // Central nexus octahedron + 2 intersecting rings + 3 micro-satellites (Customer/Provider/Admin)
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 1), accentMaterial)
      sculpture.add(core)
      animatedParts.push({ mesh: core, speedX: 0.25, speedY: 0.65, speedZ: 0.1 })

      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.032, 12, 64), accentMaterial)
      ringA.rotation.x = Math.PI * 0.38
      sculpture.add(ringA)
      animatedParts.push({ mesh: ringA, speedX: 0.2, speedY: 0.4, speedZ: 0.35 })

      const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.022, 12, 64), wireMaterial)
      ringB.rotation.y = Math.PI * 0.42
      sculpture.add(ringB)
      animatedParts.push({ mesh: ringB, speedX: -0.3, speedY: 0.22, speedZ: -0.25 })

      const orbitGroup = new THREE.Group()
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3
        const sat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), accentMaterial)
        sat.position.set(Math.cos(angle) * 1.15, Math.sin(angle * 2) * 0.22, Math.sin(angle) * 1.15)
        orbitGroup.add(sat)
      }
      sculpture.add(orbitGroup)
      animatedParts.push({ mesh: orbitGroup, speedX: 0.08, speedY: 0.9, speedZ: 0.05 })
      break
    }

    case 'geospatial-globe': {
      // Geodesic dark planet + wireframe latitude shell + glowing wildfire hotspot nodes + NDVI ring
      const globeGroup = new THREE.Group()
      const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 2), darkCoreMat)
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 2), wireMaterial)
      globeGroup.add(inner, wire)

      const hotspotMat = new THREE.MeshBasicMaterial({ color: 0xfef08a })
      const hotspotGeo = new THREE.SphereGeometry(0.055, 8, 8)
      const coords = [
        [0.5, 0.4, 0.52], [-0.45, 0.52, 0.45], [0.2, -0.6, 0.55], [-0.62, -0.25, 0.44],
        [0.64, -0.15, -0.42], [-0.25, 0.65, -0.45], [0.38, 0.15, -0.68], [-0.55, -0.45, -0.35],
        [0.1, 0.72, 0.35], [-0.15, -0.7, -0.38], [0.7, 0.25, 0.22], [-0.72, 0.12, -0.25],
      ]
      for (const [x, y, z] of coords) {
        const v = new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.83)
        const dot = new THREE.Mesh(hotspotGeo, hotspotMat)
        dot.position.copy(v)
        globeGroup.add(dot)
      }
      sculpture.add(globeGroup)
      animatedParts.push({ mesh: globeGroup, speedX: 0.05, speedY: 0.42, speedZ: 0.03 })

      const ndviRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.16, 0.025, 10, 64),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.65 }),
      )
      ndviRing.rotation.set(Math.PI * 0.42, 0.35, 0)
      sculpture.add(ndviRing)
      animatedParts.push({ mesh: ndviRing, speedX: 0.1, speedY: -0.25, speedZ: 0.2 })
      break
    }

    case 'signal-prism': {
      // Realtime hexagonal relay crystal + dual pulsing WebSocket rings
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), accentMaterial)
      prism.scale.set(0.85, 1.35, 0.85)
      sculpture.add(prism)
      animatedParts.push({ mesh: prism, speedX: 0.08, speedY: 0.75, speedZ: 0.05 })

      const cage = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), wireMaterial)
      cage.scale.set(0.9, 1.35, 0.9)
      sculpture.add(cage)
      animatedParts.push({ mesh: cage, speedX: -0.05, speedY: -0.4, speedZ: 0.04 })

      for (let i = 0; i < 2; i++) {
        const pulse = new THREE.Mesh(
          new THREE.RingGeometry(0.85, 0.91, 48),
          new THREE.MeshBasicMaterial({
            color: accent,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55,
          }),
        )
        pulse.rotation.x = Math.PI * 0.5
        pulse.userData.phase = i * Math.PI
        sculpture.add(pulse)
        pulseRings.push(pulse)
      }
      break
    }

    case 'matrix-cube': {
      // Precision data-grid lattice cube + glowing AST transformation core
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 1.12, 3, 3, 3), wireMaterial)
      const innerCube = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), darkCoreMat)
      const coreDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), accentMaterial)
      sculpture.add(frame, innerCube, coreDiamond)
      animatedParts.push(
        { mesh: frame, speedX: 0.22, speedY: 0.35, speedZ: 0.12 },
        { mesh: innerCube, speedX: -0.18, speedY: -0.28, speedZ: 0.1 },
        { mesh: coreDiamond, speedX: 0.4, speedY: 0.6, speedZ: 0.2 },
      )
      break
    }

    case 'knowledge-strata': {
      // Floating translucent archive strata plates + vertical spine
      const strataGroup = new THREE.Group()
      const plateGeo = new THREE.BoxGeometry(1.22, 0.08, 0.92)
      const plateMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.32,
        transparent: true,
        opacity: 0.72,
        metalness: 0.35,
        roughness: 0.2,
      })
      for (let i = 0; i < 4; i++) {
        const plate = new THREE.Mesh(plateGeo, plateMat)
        plate.position.y = (i - 1.5) * 0.32
        plate.rotation.y = i * 0.22
        strataGroup.add(plate)
      }
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 12), accentMaterial)
      strataGroup.add(spine)
      sculpture.add(strataGroup)
      animatedParts.push({ mesh: strataGroup, speedX: 0.08, speedY: 0.45, speedZ: 0.06 })
      break
    }

    case 'platform-torus': {
      // Armored torus knot infrastructure core + protective ring
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.58, 0.14, 96, 14, 2, 3), accentMaterial)
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.08, 1), wireMaterial)
      sculpture.add(knot, shell)
      animatedParts.push(
        { mesh: knot, speedX: 0.25, speedY: 0.45, speedZ: 0.15 },
        { mesh: shell, speedX: -0.12, speedY: -0.2, speedZ: 0.08 },
      )
      break
    }
  }

  // Live telemetry status halo (color updates from status.edmarod.com)
  const statusHaloMaterial = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  })
  const statusHalo = new THREE.Mesh(new THREE.RingGeometry(1.32, 1.38, 64), statusHaloMaterial)
  statusHalo.rotation.x = Math.PI * 0.5
  root.add(statusHalo)

  // Invisible hit target for effortless raycasting
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  hitMesh.userData.projectSlug = project.slug
  root.add(hitMesh)

  const x = Math.cos(project.orbitAngle) * project.orbitRadius
  const z = Math.sin(project.orbitAngle) * project.orbitRadius
  root.position.set(x, project.orbitHeight, z)

  return {
    project,
    root,
    sculpture,
    hitMesh,
    statusHalo,
    statusHaloMaterial,
    accentMaterial,
    wireMaterial,
    animatedParts,
    pulseRings,
  }
}
