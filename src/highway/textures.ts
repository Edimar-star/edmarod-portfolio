import * as THREE from 'three'

export function createHighwayAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  // 4-Lane Highway width = 21.0m (x = -8.4 .. +12.6, centered at x = +2.1)
  // Left shoulder: 0..102 (-8.4..-6.3)
  // Lane 1 (-4.2): 102..307 (center 205)
  // Lane 2 ( 0.0): 307..512 (center 410)
  // Lane 3 (+4.2): 512..717 (center 614)
  // Lane 4 (+8.4 EXIT LANE): 717..922 (center 819)
  // Right shoulder: 922..1024 (+10.5..+12.6)

  // Warm sunset-lit dark slate asphalt base
  ctx.fillStyle = '#2b2833'
  ctx.fillRect(0, 0, 1024, 1024)

  // Subtle distinct warm-tinted surface for Dedicated Lane 4 (EXIT / SERVICE LANE)
  ctx.fillStyle = '#322b38'
  ctx.fillRect(717, 0, 205, 1024)

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 1024
    const y = Math.random() * 1024
    const v = 36 + Math.floor(Math.random() * 28)
    ctx.fillStyle = `rgba(${v + 8}, ${v + 2}, ${v + 10}, 0.25)`
    ctx.fillRect(x, y, 2, 3)
  }

  // Subtle darker tire-track grooves on all 4 lanes
  const laneCenters = [205, 410, 614, 819]
  for (const cx of laneCenters) {
    const grad = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0)
    grad.addColorStop(0, 'rgba(18, 16, 24, 0)')
    grad.addColorStop(0.28, 'rgba(18, 16, 24, 0.26)')
    grad.addColorStop(0.5, 'rgba(18, 16, 24, 0.05)')
    grad.addColorStop(0.72, 'rgba(18, 16, 24, 0.26)')
    grad.addColorStop(1, 'rgba(18, 16, 24, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(cx - 72, 0, 144, 1024)
  }

  // Outer shoulder strips
  ctx.fillStyle = '#3c343f'
  ctx.fillRect(0, 0, 96, 1024)
  ctx.fillRect(928, 0, 96, 1024)

  // Solid left amber highway edge line & right crisp white edge line
  ctx.fillStyle = '#f59e0b'
  ctx.fillRect(96, 0, 12, 1024)
  ctx.fillStyle = '#f8ead8'
  ctx.fillRect(916, 0, 12, 1024)

  // Crisp white dashed dividers between Traffic Lanes 1|2 (307) and 2|3 (512)
  ctx.fillStyle = '#f7e6cf'
  for (let y = 32; y < 1024; y += 160) {
    ctx.fillRect(302, y, 10, 84)
    ctx.fillRect(507, y, 10, 84)
  }

  // Prominent golden-amber dashed divider separating Traffic Lane 3 from EXIT LANE 4 (717)
  ctx.fillStyle = '#fbbf24'
  for (let y = 16; y < 1024; y += 96) {
    ctx.fillRect(711, y, 12, 54)
  }

  // Painted EXIT LANE forward chevrons & subtle stencil along Lane 4 center (u = 819)
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)'
  ctx.lineWidth = 10
  for (const cy of [256, 768]) {
    ctx.beginPath()
    ctx.moveTo(775, cy + 36)
    ctx.lineTo(819, cy - 16)
    ctx.lineTo(863, cy + 36)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 2)
  tex.anisotropy = 8
  return tex
}

export function createDepotPadTexture(index: string, label: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!

  // Industrial warm concrete pad
  ctx.fillStyle = '#473e47'
  ctx.fillRect(0, 0, 512, 1024)

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512
    const y = Math.random() * 1024
    ctx.fillStyle = `rgba(255, 224, 190, ${Math.random() * 0.06})`
    ctx.fillRect(x, y, 3, 3)
  }

  // Border hazard stripe
  ctx.strokeStyle = accentHex
  ctx.lineWidth = 14
  ctx.strokeRect(26, 26, 460, 972)

  // Yellow-amber diagonal safety stripes top & bottom
  ctx.save()
  ctx.fillStyle = '#f59e0b'
  for (let x = -40; x < 540; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 34)
    ctx.lineTo(x + 22, 34)
    ctx.lineTo(x + 42, 92)
    ctx.lineTo(x + 20, 92)
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(x, 932)
    ctx.lineTo(x + 22, 932)
    ctx.lineTo(x + 42, 990)
    ctx.lineTo(x + 20, 990)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Center bay box
  ctx.strokeStyle = 'rgba(255, 241, 219, 0.72)'
  ctx.lineWidth = 6
  ctx.setLineDash([22, 14])
  ctx.strokeRect(72, 160, 368, 704)
  ctx.setLineDash([])

  // Stencil text rotated along lane
  ctx.save()
  ctx.translate(256, 512)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff3de'
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(`BAY ${index} · ${label.toUpperCase()}`, 0, -14)
  ctx.fillStyle = accentHex
  ctx.font = '700 32px "JetBrains Mono", monospace'
  ctx.fillText('PULL IN TO UNLOAD CONTAINER', 0, 38)
  ctx.restore()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function createHighwaySignTexture(
  index: string,
  title: string,
  subtitle: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 340
  const ctx = canvas.getContext('2d')!

  // Rich high-contrast interstate emerald-navy backlit panel
  const bg = ctx.createLinearGradient(0, 0, 0, 340)
  bg.addColorStop(0, '#0f3d35')
  bg.addColorStop(1, '#092422')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1024, 340)

  // Glowing top accent header bar
  ctx.fillStyle = accentHex
  ctx.fillRect(14, 14, 996, 18)

  // Crisp bright white reflective border
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 12
  ctx.strokeRect(14, 14, 996, 312)

  // High-visibility golden EXIT badge top-right
  ctx.fillStyle = '#fde047'
  ctx.fillRect(746, 44, 240, 74)
  ctx.fillStyle = '#12101a'
  ctx.font = '900 38px "JetBrains Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(`EXIT ${index}`, 866, 94)

  // Top kicker (cleanly separated from top-right EXIT badge at x = 746)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fde68a'
  ctx.font = '800 26px "JetBrains Mono", monospace'
  ctx.fillText('EDMAROD FREIGHT CORRIDOR · LANE 4', 44, 90, 675)

  // Giant bold high-legibility white title
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 62px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(title.toUpperCase(), 44, 182, 936)

  // Crisp light mint subtitle
  ctx.fillStyle = '#e2f7f0'
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(subtitle, 44, 240, 936)

  // Bright bottom CTA strip
  ctx.fillStyle = 'rgba(253, 224, 71, 0.2)'
  ctx.fillRect(44, 260, 936, 46)
  ctx.fillStyle = '#fef08a'
  ctx.font = '800 26px "JetBrains Mono", monospace'
  ctx.fillText('DRIVE IN RIGHTMOST EXIT LANE 4   OR   PRESS [E]   ↓', 62, 292)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function createContainerDecalTexture(
  code: string,
  shortLabel: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  // Corrugated dark-tinted container panel
  ctx.fillStyle = accentHex
  ctx.fillRect(0, 0, 512, 256)

  // Corrugated vertical ribs shading
  for (let x = 0; x < 512; x += 24) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)'
    ctx.fillRect(x, 0, 9, 256)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
    ctx.fillRect(x + 9, 0, 5, 256)
  }

  // Dark industrial brand band
  ctx.fillStyle = 'rgba(18, 15, 24, 0.82)'
  ctx.fillRect(20, 48, 472, 160)
  ctx.strokeStyle = 'rgba(255, 243, 222, 0.45)'
  ctx.lineWidth = 4
  ctx.strokeRect(20, 48, 472, 160)

  ctx.fillStyle = '#ffd29d'
  ctx.font = '700 24px "JetBrains Mono", monospace'
  ctx.fillText(`EDMAROD FREIGHT // ${code}`, 42, 92)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText(shortLabel.toUpperCase(), 42, 154)

  ctx.fillStyle = accentHex
  ctx.font = '700 20px "JetBrains Mono", monospace'
  ctx.fillText('DOCKER · CLOUD PAYLOAD · CC0', 42, 190)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function createGoldenHourSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(420, 32, 24)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#251d42') }, // twilight indigo-violet zenith
      uMidColor: { value: new THREE.Color('#9c475f') }, // rose-magenta sunset band
      uHorizonColor: { value: new THREE.Color('#f79d52') }, // warm molten golden horizon
      uGroundColor: { value: new THREE.Color('#472c38') }, // warm dusk below horizon
      uSunDir: { value: new THREE.Vector3(-0.18, 0.16, -0.97).normalize() },
      uSunColor: { value: new THREE.Color('#fff2c4') },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col;
        if (h < 0.0) {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.25, h));
        } else if (h < 0.24) {
          col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        } else {
          col = mix(uMidColor, uTopColor, smoothstep(0.24, 0.78, h));
        }

        // Golden-hour solar disc & radiant atmospheric halo
        float sunDot = max(dot(dir, uSunDir), 0.0);
        float sunHalo = pow(sunDot, 7.0) * 0.55;
        float sunGlow = pow(sunDot, 64.0) * 0.75;
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot) * 1.4;
        col += vec3(1.0, 0.62, 0.26) * sunHalo;
        col += uSunColor * (sunGlow + sunDisc);

        // Warm sunset cloud wisps near horizon
        float band = exp(-pow((h - 0.11) * 10.5, 2.0));
        float wave = sin(dir.x * 11.0 + dir.z * 5.0) * cos(dir.x * 5.0 - dir.z * 8.0);
        col += vec3(1.0, 0.72, 0.42) * band * max(wave, 0.0) * 0.18;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.renderOrder = -1
  return mesh
}
