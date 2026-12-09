import * as THREE from 'three'

export type TimeOfDay = 'sunset' | 'night' | 'sunrise' | 'day'

export interface TimeOfDayPreset {
  id: TimeOfDay
  label: string
  icon: string
  skyTop: string
  skyMid: string
  skyHorizon: string
  skyGround: string
  sunDir: [number, number, number]
  sunColor: string
  sunDiscStrength: number
  starStrength: number
  fogColor: string
  fogDensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  dirColor: string
  dirIntensity: number
  dirOffset: [number, number, number]
  rimColor: string
  rimIntensity: number
  oceanColor: string
  oceanEmissive: string
  reflectionOpacity: number
  headlightIntensity: number
  headlightBeamOpacity: number
  lampBulbIntensity: number
  exposure: number
}

export const TIME_ORDER: TimeOfDay[] = ['sunset', 'night', 'sunrise', 'day']

export const TIME_PRESETS: Record<TimeOfDay, TimeOfDayPreset> = {
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    icon: '🌇',
    skyTop: '#251d42',
    skyMid: '#9c475f',
    skyHorizon: '#f79d52',
    skyGround: '#472c38',
    sunDir: [-0.18, 0.16, -0.97],
    sunColor: '#fff2c4',
    sunDiscStrength: 1.35,
    starStrength: 0.08,
    fogColor: '#df8b5c',
    fogDensity: 0.0037,
    hemiSky: '#ffe0b2',
    hemiGround: '#52344c',
    hemiIntensity: 1.15,
    dirColor: '#ffbe73',
    dirIntensity: 2.55,
    dirOffset: [-24, 24, -75],
    rimColor: '#a5b4fc',
    rimIntensity: 0.5,
    oceanColor: '#6b3e5a',
    oceanEmissive: '#4d2336',
    reflectionOpacity: 0.24,
    headlightIntensity: 4.5,
    headlightBeamOpacity: 0.15,
    lampBulbIntensity: 3.0,
    exposure: 1.1,
  },
  night: {
    id: 'night',
    label: 'Night',
    icon: '🌙',
    skyTop: '#070b1a',
    skyMid: '#131d3b',
    skyHorizon: '#23325c',
    skyGround: '#0a0f1f',
    sunDir: [0.22, 0.34, -0.91],
    sunColor: '#dbeafe',
    sunDiscStrength: 0.85,
    starStrength: 1.0,
    fogColor: '#16203d',
    fogDensity: 0.0044,
    hemiSky: '#6b85c9',
    hemiGround: '#131829',
    hemiIntensity: 0.55,
    dirColor: '#93c5fd',
    dirIntensity: 0.9,
    dirOffset: [22, 34, -65],
    rimColor: '#f59e0b',
    rimIntensity: 0.35,
    oceanColor: '#122242',
    oceanEmissive: '#091124',
    reflectionOpacity: 0.12,
    headlightIntensity: 12.0,
    headlightBeamOpacity: 0.34,
    lampBulbIntensity: 5.5,
    exposure: 1.02,
  },
  sunrise: {
    id: 'sunrise',
    label: 'Sunrise',
    icon: '🌅',
    skyTop: '#3e3d7a',
    skyMid: '#d97b8a',
    skyHorizon: '#ffd08a',
    skyGround: '#6b4754',
    sunDir: [0.24, 0.14, -0.96],
    sunColor: '#fff6d6',
    sunDiscStrength: 1.25,
    starStrength: 0.0,
    fogColor: '#e9ad86',
    fogDensity: 0.0036,
    hemiSky: '#ffe8cc',
    hemiGround: '#6d4c5c',
    hemiIntensity: 1.25,
    dirColor: '#ffd18c',
    dirIntensity: 2.35,
    dirOffset: [28, 22, -72],
    rimColor: '#c4b5fd',
    rimIntensity: 0.55,
    oceanColor: '#4c6d8c',
    oceanEmissive: '#3b3c5e',
    reflectionOpacity: 0.22,
    headlightIntensity: 2.8,
    headlightBeamOpacity: 0.09,
    lampBulbIntensity: 1.8,
    exposure: 1.12,
  },
  day: {
    id: 'day',
    label: 'Day',
    icon: '☀️',
    skyTop: '#1d75c9',
    skyMid: '#5bb4eb',
    skyHorizon: '#c9ecfa',
    skyGround: '#82a7ba',
    sunDir: [-0.26, 0.68, -0.68],
    sunColor: '#fffbeb',
    sunDiscStrength: 1.05,
    starStrength: 0.0,
    fogColor: '#b7e2f5',
    fogDensity: 0.0024,
    hemiSky: '#ffffff',
    hemiGround: '#8b7355',
    hemiIntensity: 1.35,
    dirColor: '#fff6e0',
    dirIntensity: 2.6,
    dirOffset: [-28, 52, -45],
    rimColor: '#93c5fd',
    rimIntensity: 0.45,
    oceanColor: '#0e7490',
    oceanEmissive: '#083344',
    reflectionOpacity: 0.14,
    headlightIntensity: 0.0,
    headlightBeamOpacity: 0.0,
    lampBulbIntensity: 0.2,
    exposure: 1.14,
  },
}

export interface DynamicSkyRig {
  mesh: THREE.Mesh
  applyPreset: (preset: TimeOfDayPreset) => void
}

export function createDynamicSkyDome(initial: TimeOfDayPreset = TIME_PRESETS.sunset): DynamicSkyRig {
  const geo = new THREE.SphereGeometry(420, 32, 24)
  const uniforms = {
    uTopColor: { value: new THREE.Color(initial.skyTop) },
    uMidColor: { value: new THREE.Color(initial.skyMid) },
    uHorizonColor: { value: new THREE.Color(initial.skyHorizon) },
    uGroundColor: { value: new THREE.Color(initial.skyGround) },
    uSunDir: { value: new THREE.Vector3(...initial.sunDir).normalize() },
    uSunColor: { value: new THREE.Color(initial.sunColor) },
    uSunStrength: { value: initial.sunDiscStrength },
    uStarStrength: { value: initial.starStrength },
  }

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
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
      uniform float uSunStrength;
      uniform float uStarStrength;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col;
        if (h < 0.0) {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.25, h));
        } else if (h < 0.25) {
          col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, h));
        } else {
          col = mix(uMidColor, uTopColor, smoothstep(0.25, 0.78, h));
        }

        // Solar / Lunar disc & atmospheric halo
        float sunDot = max(dot(dir, uSunDir), 0.0);
        float sunHalo = pow(sunDot, 7.0) * 0.42 * uSunStrength;
        float sunGlow = pow(sunDot, 64.0) * 0.65 * uSunStrength;
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot) * 1.25 * uSunStrength;
        col += uHorizonColor * sunHalo * 0.65;
        col += uSunColor * (sunGlow + sunDisc);

        // Crisp procedural stars at night / twilight zenith
        if (uStarStrength > 0.01 && h > 0.08) {
          vec3 grid = floor(dir * 165.0);
          float s = hash(grid);
          if (s > 0.9945) {
            float twinkle = (s - 0.9945) / 0.0055;
            col += vec3(0.92, 0.96, 1.0) * twinkle * uStarStrength * smoothstep(0.08, 0.32, h);
          }
        }

        // Soft cloud wisps
        float band = exp(-pow((h - 0.12) * 9.5, 2.0));
        float wave = sin(dir.x * 11.0 + dir.z * 5.0) * cos(dir.x * 5.0 - dir.z * 8.0);
        col += uHorizonColor * band * max(wave, 0.0) * 0.16;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.Mesh(geo, mat)
  mesh.renderOrder = -1

  return {
    mesh,
    applyPreset(preset: TimeOfDayPreset) {
      uniforms.uTopColor.value.set(preset.skyTop)
      uniforms.uMidColor.value.set(preset.skyMid)
      uniforms.uHorizonColor.value.set(preset.skyHorizon)
      uniforms.uGroundColor.value.set(preset.skyGround)
      uniforms.uSunDir.value.set(...preset.sunDir).normalize()
      uniforms.uSunColor.value.set(preset.sunColor)
      uniforms.uSunStrength.value = preset.sunDiscStrength
      uniforms.uStarStrength.value = preset.starStrength
    },
  }
}
