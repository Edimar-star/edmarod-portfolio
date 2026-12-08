import * as THREE from 'three'
import type { FoundryPalette } from './materials'
import type { FoundryStation } from './stations'

export interface StationRig {
  station: FoundryStation
  root: THREE.Group
  hitMesh: THREE.Mesh
  ringMaterial: THREE.MeshBasicMaterial
  beaconMaterial: THREE.MeshStandardMaterial
  energized: boolean
  energyLevel: number // smoothly lerps 0..1
  updateMachine: (dt: number, elapsed: number, power: number) => void
}

function addBotanicalAccent(parent: THREE.Group, pal: FoundryPalette, x: number, y: number, z: number): void {
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.34, 8), pal.limestoneDark)
  planter.position.set(x, y + 0.17, z)
  planter.castShadow = true
  planter.receiveShadow = true
  parent.add(planter)

  const bushA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), pal.sageLeaf)
  bushA.position.set(x, y + 0.56, z)
  bushA.castShadow = true
  const bushB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), pal.emeraldLeaf)
  bushB.position.set(x + 0.24, y + 0.48, z - 0.14)
  bushB.castShadow = true
  parent.add(bushA, bushB)
}

export function buildStationAssembly(station: FoundryStation, pal: FoundryPalette): StationRig {
  const root = new THREE.Group()
  root.position.set(station.x, 0, station.z)

  const accentColor = new THREE.Color(station.accent)
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: 0.2,
  })

  // Terraced octagonal architectural limestone base
  const r = station.platformRadius
  const h = station.elevation
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.35, h, 8), pal.limestone)
  baseLower.position.y = h / 2
  baseLower.castShadow = true
  baseLower.receiveShadow = true
  root.add(baseLower)

  // Brushed copper collar trim
  const trim = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.08, 0.12, 8), pal.copper)
  trim.position.y = h + 0.02
  trim.receiveShadow = true
  root.add(trim)

  // Glowing power status ring around platform deck
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  })
  const powerRing = new THREE.Mesh(new THREE.RingGeometry(r - 0.42, r - 0.22, 32), ringMaterial)
  powerRing.rotation.x = -Math.PI / 2
  powerRing.position.y = h + 0.09
  root.add(powerRing)

  // Live telemetry status beacon post
  const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 8), pal.brass)
  beaconPost.position.set(r * 0.66, h + 0.68, -r * 0.46)
  beaconPost.castShadow = true
  root.add(beaconPost)

  const beaconMaterial = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    emissive: 0x94a3b8,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  })
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), beaconMaterial)
  beaconOrb.position.set(r * 0.66, h + 1.48, -r * 0.46)
  beaconOrb.castShadow = true
  root.add(beaconOrb)

  // Two botanical planters for Solarpunk architectural warmth
  addBotanicalAccent(root, pal, -r * 0.62, h, r * 0.48)
  addBotanicalAccent(root, pal, r * 0.52, h, r * 0.56)

  // Build unique animated machine on top of deck (y = h)
  const deck = new THREE.Group()
  deck.position.y = h
  root.add(deck)

  let updateMachine: StationRig['updateMachine'] = () => {}

  switch (station.machine) {
    case 'solar-core': {
      // Central Solarpunk Heliostat Array + Spinning Copper Turbine + Solar Crystal
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 0.8, 8), pal.limestoneDark)
      pedestal.position.y = 0.4
      pedestal.castShadow = true
      pedestal.receiveShadow = true
      deck.add(pedestal)

      const turbineRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.12, 12, 48), pal.copper)
      turbineRing.position.y = 2.45
      turbineRing.castShadow = true
      deck.add(turbineRing)

      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), pal.moltenGold)
      crystal.position.y = 2.45
      crystal.castShadow = true
      deck.add(crystal)

      // 6 tilted cobalt photovoltaic heliostat panels ringing the Solar Core
      const panels: THREE.Group[] = []
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const holder = new THREE.Group()
        holder.position.set(Math.cos(a) * 3.05, 0.1, Math.sin(a) * 3.05)
        holder.rotation.y = -a + Math.PI / 2
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.85, 8), pal.brass)
        stem.position.y = 0.42
        stem.castShadow = true
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.92), pal.solarPanel)
        panel.position.y = 0.92
        panel.rotation.x = 0.42
        panel.castShadow = true
        holder.add(stem, panel)
        deck.add(holder)
        panels.push(holder)
      }

      updateMachine = (dt, elapsed, power) => {
        const rate = 0.25 + power * 1.15
        turbineRing.rotation.y += dt * rate
        turbineRing.rotation.x = Math.sin(elapsed * 0.9) * 0.24
        crystal.rotation.y -= dt * rate * 1.4
        crystal.position.y = 2.45 + Math.sin(elapsed * 2.1) * 0.18 * (0.3 + power * 0.7)
        panels.forEach((p, idx) => {
          p.children[1].rotation.x = 0.36 + Math.sin(elapsed * 0.8 + idx) * 0.12 * power
        })
      }
      break
    }

    case 'foundry-furnace': {
      // Alutions Industrial Foundry: Molten Crucible + Twin Copper Stacks + Moving Aluminum Billets!
      const furnaceBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.2), pal.limestoneDark)
      furnaceBody.position.set(0, 0.95, -0.75)
      furnaceBody.castShadow = true
      furnaceBody.receiveShadow = true
      deck.add(furnaceBody)

      const glowWindow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.15), pal.moltenGold)
      glowWindow.position.set(0, 0.85, 0.34)
      deck.add(glowWindow)

      for (const sx of [-0.75, 0.75]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 2.5, 12), pal.copper)
        stack.position.set(sx, 2.15, -1.05)
        stack.castShadow = true
        deck.add(stack)
      }

      // Conveyor table carrying gleaming billets out of the furnace
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.9), pal.charcoal)
      bed.position.set(0, 0.32, 1.35)
      bed.castShadow = true
      bed.receiveShadow = true
      deck.add(bed)

      const billets: THREE.Mesh[] = []
      const billetMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.44), billetMat)
        b.position.set(-1.1 + i * 1.1, 0.58, 1.35)
        b.castShadow = true
        deck.add(b)
        billets.push(b)
      }

      updateMachine = (dt, elapsed, power) => {
        const speed = 0.35 + power * 1.65
        for (const b of billets) {
          b.position.x += dt * speed
          if (b.position.x > 1.55) b.position.x = -1.55
        }
        pal.moltenGold.emissiveIntensity = 0.65 + (0.45 + 0.35 * Math.sin(elapsed * 4.0)) * power
      }
      break
    }

    case 'botanical-atrium': {
      // Glass Conservatory + Solar Louver Crown + Uninorte Botanical Tree inside
      const glassWall = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 1.9, 6), pal.glass)
      glassWall.position.y = 0.95
      deck.add(glassWall)

      const frame = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.0, 1.92, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xc87d4b, wireframe: true }),
      )
      frame.position.y = 0.96
      deck.add(frame)

      const innerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.1, 7), pal.copper)
      innerTrunk.position.y = 0.55
      const innerCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), pal.sageLeaf)
      innerCrown.position.y = 1.35
      deck.add(innerTrunk, innerCrown)

      const solarCrown = new THREE.Group()
      solarCrown.position.y = 2.35
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.65), pal.solarPanel)
        fin.position.set(Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1)
        fin.rotation.y = -a
        fin.rotation.z = 0.28
        fin.castShadow = true
        solarCrown.add(fin)
      }
      deck.add(solarCrown)

      updateMachine = (dt, _elapsed, power) => {
        solarCrown.rotation.y += dt * (0.2 + power * 1.1)
      }
      break
    }

    case 'microservice-nexus': {
      // 4 Microservice Towers (Customer, Provider, Admin, Kong) + Spinning Brass Gear
      const offsets = [
        [-1.05, -0.85, 2.2],
        [1.05, -0.85, 1.85],
        [-1.05, 0.95, 1.65],
        [1.05, 0.95, 2.45],
      ]
      for (const [tx, tz, th] of offsets) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.88, th, 0.88), pal.limestoneDark)
        tower.position.set(tx, th / 2, tz)
        tower.castShadow = true
        tower.receiveShadow = true
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.94), accentMat)
        cap.position.set(tx, th + 0.08, tz)
        deck.add(tower, cap)
      }

      const gear = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.11, 10, 32), pal.brass)
      gear.rotation.x = Math.PI / 2
      gear.position.y = 1.25
      gear.castShadow = true
      deck.add(gear)

      updateMachine = (dt, elapsed, power) => {
        gear.rotation.z += dt * (0.25 + power * 1.5)
        gear.position.y = 1.25 + Math.sin(elapsed * 2.2) * 0.15 * power
      }
      break
    }

    case 'satellite-observatory': {
      // Topographic Wildfire/NDVI Relief + Rotating Copper Parabolic Satellite Dish
      const hill = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.35, 7), pal.sageLeaf)
      hill.position.set(-0.55, 0.68, 0.35)
      hill.castShadow = true
      hill.receiveShadow = true
      deck.add(hill)

      const hotspotA = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), pal.moltenGold)
      hotspotA.position.set(-0.1, 0.95, 0.85)
      const hotspotB = hotspotA.clone()
      hotspotB.position.set(-1.1, 0.72, 0.65)
      deck.add(hotspotA, hotspotB)

      const dishPivot = new THREE.Group()
      dishPivot.position.set(1.15, 0.9, -0.75)
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 8), pal.limestoneDark)
      mast.position.y = -0.45
      mast.castShadow = true
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), pal.copper)
      dish.rotation.x = Math.PI * 0.65
      dish.castShadow = true
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.85, 6), pal.brass)
      needle.position.set(0, 0.45, 0.32)
      needle.rotation.x = 0.55
      dishPivot.add(mast, dish, needle)
      deck.add(dishPivot)

      updateMachine = (dt, elapsed, power) => {
        dishPivot.rotation.y += dt * (0.25 + power * 1.15)
        hotspotA.scale.setScalar(0.85 + Math.sin(elapsed * 4.5) * 0.25 * (0.3 + power))
      }
      break
    }

    case 'signal-relay': {
      // WhatsApp Support Realtime Tower + Expanding Signal Waves
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.48, 3.1, 8), pal.limestoneDark)
      spire.position.y = 1.55
      spire.castShadow = true
      deck.add(spire)

      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), accentMat)
      crown.position.y = 3.35
      crown.castShadow = true
      deck.add(crown)

      const waves: THREE.Mesh[] = []
      for (let i = 0; i < 2; i++) {
        const w = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.055, 8, 32),
          new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.6 }),
        )
        w.rotation.x = Math.PI / 2
        w.position.y = 2.65
        deck.add(w)
        waves.push(w)
      }

      updateMachine = (dt, elapsed, power) => {
        crown.rotation.y += dt * (0.5 + power * 2.0)
        waves.forEach((w, i) => {
          const t = ((elapsed * (0.4 + power * 0.8) + i * 0.5) % 1)
          const s = 0.55 + t * 1.45
          w.scale.set(s, s, 1)
          ;(w.material as THREE.MeshBasicMaterial).opacity = (1 - t) * (0.25 + power * 0.65)
        })
      }
      break
    }

    case 'yaml-press': {
      // Rhythmic Mechanical YAML Transformation Press
      for (const sx of [-1.25, 1.25]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.5, 0.5), pal.limestoneDark)
        col.position.set(sx, 1.25, 0)
        col.castShadow = true
        deck.add(col)
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.42, 0.72), pal.copper)
      header.position.set(0, 2.55, 0)
      header.castShadow = true
      deck.add(header)

      const piston = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.35, 0.95), accentMat)
      piston.position.set(0, 1.55, 0)
      piston.castShadow = true
      deck.add(piston)

      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 1.2), pal.charcoal)
      anvil.position.set(0, 0.22, 0)
      anvil.receiveShadow = true
      deck.add(anvil)

      updateMachine = (_dt, elapsed, power) => {
        const cycle = Math.abs(Math.sin(elapsed * (1.2 + power * 2.6)))
        piston.position.y = 0.72 + cycle * 1.1
      }
      break
    }

    case 'knowledge-pavilion': {
      // Floating Architectural Terraces + Kinetic Solar Reading Fins
      const fins: THREE.Mesh[] = []
      for (let i = 0; i < 3; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(2.4 - i * 0.35, 0.16, 1.8 - i * 0.2), pal.limestone)
        slab.position.set(0, 0.45 + i * 0.68, 0)
        slab.rotation.y = i * 0.25
        slab.castShadow = true
        slab.receiveShadow = true
        deck.add(slab)
        fins.push(slab)
      }
      const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), accentMat)
      crystal.position.y = 2.65
      crystal.castShadow = true
      deck.add(crystal)

      updateMachine = (dt, elapsed, power) => {
        crystal.rotation.y += dt * (0.4 + power * 1.6)
        crystal.rotation.x += dt * (0.2 + power * 0.8)
        fins.forEach((f, idx) => {
          f.rotation.y = idx * 0.25 + Math.sin(elapsed * 0.9 + idx) * 0.18 * (0.3 + power)
        })
      }
      break
    }

    case 'platform-vault': {
      // Zero-SPOF Armored Vault + Cloudflare Tunnel Arch + Protective Gyro Ring
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 2.0, 6), pal.charcoal)
      vault.position.y = 1.0
      vault.castShadow = true
      deck.add(vault)

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.85, 0.18, 10, 32, Math.PI),
        pal.copper,
      )
      arch.position.y = 0.05
      arch.castShadow = true
      deck.add(arch)

      const gyro = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.07, 10, 48), accentMat)
      gyro.position.y = 2.15
      deck.add(gyro)

      updateMachine = (dt, _elapsed, power) => {
        gyro.rotation.x += dt * (0.3 + power * 1.4)
        gyro.rotation.y += dt * (0.4 + power * 1.6)
      }
      break
    }
  }

  // Invisible enlarged click target for clean raycasting
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.5, r + 0.5, 4.2, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  hitMesh.position.y = 2.1
  hitMesh.userData.stationId = station.id
  root.add(hitMesh)

  const startsEnergized = station.id === 'about'
  return {
    station,
    root,
    hitMesh,
    ringMaterial,
    beaconMaterial,
    energized: startsEnergized,
    energyLevel: startsEnergized ? 1 : 0,
    updateMachine,
  }
}
