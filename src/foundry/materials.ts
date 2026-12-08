import * as THREE from 'three'

export interface FoundryPalette {
  limestone: THREE.MeshStandardMaterial
  limestoneDark: THREE.MeshStandardMaterial
  copper: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  solarPanel: THREE.MeshStandardMaterial
  glass: THREE.MeshStandardMaterial
  sageLeaf: THREE.MeshStandardMaterial
  emeraldLeaf: THREE.MeshStandardMaterial
  charcoal: THREE.MeshStandardMaterial
  moltenGold: THREE.MeshStandardMaterial
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!

  ctx.fillStyle = '#1e3a8a'
  ctx.fillRect(0, 0, 256, 256)

  // Photovoltaic cells with subtle sheen
  ctx.fillStyle = '#1d4ed8'
  const cols = 4
  const rows = 6
  const pad = 4
  const cw = (256 - pad * (cols + 1)) / cols
  const ch = (256 - pad * (rows + 1)) / rows
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillRect(pad + col * (cw + pad), pad + r * (ch + pad), cw, ch)
    }
  }

  // Fine silver busbars
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)'
  ctx.lineWidth = 1.5
  for (let i = 1; i < cols * 2; i++) {
    const x = (i * 256) / (cols * 2)
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 256)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createLimestoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!

  ctx.fillStyle = '#f3ece1'
  ctx.fillRect(0, 0, 512, 512)

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(180, 162, 140, 0.28)'
  ctx.lineWidth = 2
  const step = 64
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  // Fine stone grain
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(168, 148, 124, 0.14)' : 'rgba(255, 255, 255, 0.25)'
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(14, 14)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createFoundryPalette(): FoundryPalette {
  return {
    limestone: new THREE.MeshStandardMaterial({
      color: 0xf7f1e7,
      roughness: 0.78,
      metalness: 0.03,
    }),
    limestoneDark: new THREE.MeshStandardMaterial({
      color: 0xe6dac8,
      roughness: 0.84,
      metalness: 0.04,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xc87d4b,
      roughness: 0.28,
      metalness: 0.76,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xdca048,
      roughness: 0.3,
      metalness: 0.72,
    }),
    solarPanel: new THREE.MeshStandardMaterial({
      map: createSolarPanelTexture(),
      roughness: 0.22,
      metalness: 0.45,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xd8f3f8,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.48,
    }),
    sageLeaf: new THREE.MeshStandardMaterial({
      color: 0x3b8a62,
      roughness: 0.75,
    }),
    emeraldLeaf: new THREE.MeshStandardMaterial({
      color: 0x2a6f4e,
      roughness: 0.8,
    }),
    charcoal: new THREE.MeshStandardMaterial({
      color: 0x2c3442,
      roughness: 0.65,
      metalness: 0.3,
    }),
    moltenGold: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
  }
}

export function createCampusGroundMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: createLimestoneTexture(),
    roughness: 0.9,
    metalness: 0.02,
  })
}
