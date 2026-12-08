export const CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vWave;

  void main() {
    float wave = sin(position.x * 3.2 + uTime * 1.4)
               * cos(position.y * 3.0 - uTime * 1.1)
               * sin(position.z * 3.2 + uTime * 0.9);
    vWave = wave;
    vec3 displaced = position + normal * (wave * 0.085);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`

export const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vWave;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), viewDir), 0.0), 2.6);
    float pulse = 0.5 + 0.5 * sin(uTime * 1.8 + vWave * 4.0);

    vec3 deepCore = vec3(0.03, 0.07, 0.14);
    vec3 rimColor = mix(uColorA, uColorB, clamp(pulse * 0.65 + vWave * 0.5, 0.0, 1.0));
    vec3 finalColor = mix(deepCore, rimColor, clamp(fresnel * 1.35 + 0.14, 0.0, 1.0));

    float alpha = clamp(0.68 + fresnel * 0.32, 0.0, 1.0);
    gl_FragColor = vec4(finalColor, alpha);
  }
`

export const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float twinkle = 0.62 + 0.38 * sin(uTime * 1.3 + aPhase);
    vAlpha = twinkle;
    gl_PointSize = aScale * uPixelRatio * (130.0 / max(-mvPosition.z, 1.0));
  }
`

export const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.2);
    gl_FragColor = vec4(uColor, glow * vAlpha * 0.85);
  }
`
