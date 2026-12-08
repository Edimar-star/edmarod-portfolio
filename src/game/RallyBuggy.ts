import * as THREE from 'three'

export interface BuggyParts {
  root: THREE.Group
  body: THREE.Group
  frontLeftPivot: THREE.Group
  frontRightPivot: THREE.Group
  wheels: THREE.Mesh[]
  brakeLightMat: THREE.MeshStandardMaterial
  boostFlames: THREE.Mesh[]
}

export function buildRallyBuggy(): BuggyParts {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const coralMat = new THREE.MeshStandardMaterial({ color: 0xef5b3c, roughness: 0.42, metalness: 0.14 })
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff7eb, roughness: 0.5, metalness: 0.08 })
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.65, metalness: 0.35 })
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.18, metalness: 0.65 })
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
  })
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.35,
  })

  // Main chassis lower hull
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 3.15), coralMat)
  chassis.position.set(0, 0.62, 0)
  chassis.castShadow = true
  chassis.receiveShadow = true
  body.add(chassis)

  // Cream racing stripe along hood & roof
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 3.18), creamMat)
  stripe.position.set(0, 0.92, 0)
  body.add(stripe)

  // Front & rear rugged bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.28), darkMetal)
  frontBumper.position.set(0, 0.48, 1.62)
  frontBumper.castShadow = true
  const rearBumper = frontBumper.clone()
  rearBumper.position.z = -1.62
  body.add(frontBumper, rearBumper)

  // Cabin + roof rack
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.64, 1.48), glassMat)
  cabin.position.set(0, 1.18, -0.18)
  cabin.castShadow = true
  body.add(cabin)

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.56), creamMat)
  roof.position.set(0, 1.54, -0.18)
  roof.castShadow = true
  body.add(roof)

  // Roof rally spoiler / luggage bar
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.32), coralMat)
  spoiler.position.set(0, 1.38, -1.38)
  spoiler.castShadow = true
  body.add(spoiler)

  // Whip antenna with bright tip
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.05, 6), darkMetal)
  antenna.position.set(-0.68, 1.45, -1.25)
  antenna.rotation.x = -0.25
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), headMat)
  tip.position.set(-0.68, 1.94, -1.38)
  body.add(antenna, tip)

  // Headlights & Taillights
  for (const sx of [-0.56, 0.56]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), headMat)
    hl.rotation.x = Math.PI / 2
    hl.position.set(sx, 0.72, 1.58)
    body.add(hl)

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), brakeLightMat)
    tl.position.set(sx, 0.72, -1.58)
    body.add(tl)
  }

  // Twin exhaust turbo flames (visible during Boost)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 })
  const boostFlames: THREE.Mesh[] = []
  for (const sx of [-0.36, 0.36]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 8), flameMat)
    flame.rotation.x = -Math.PI / 2
    flame.position.set(sx, 0.48, -2.02)
    flame.visible = false
    body.add(flame)
    boostFlames.push(flame)
  }

  // Chunky off-road rally wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.88 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.4, metalness: 0.3 })
  const wheels: THREE.Mesh[] = []

  const makeWheel = () => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16), tireMat)
    wheel.rotation.z = Math.PI / 2
    wheel.castShadow = true
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 10), rimMat)
    wheel.add(hub)
    wheels.push(wheel)
    return wheel
  }

  const frontLeftPivot = new THREE.Group()
  frontLeftPivot.position.set(0.96, 0.42, 1.02)
  frontLeftPivot.add(makeWheel())
  root.add(frontLeftPivot)

  const frontRightPivot = new THREE.Group()
  frontRightPivot.position.set(-0.96, 0.42, 1.02)
  frontRightPivot.add(makeWheel())
  root.add(frontRightPivot)

  const rearLeft = makeWheel()
  rearLeft.position.set(0.96, 0.42, -1.02)
  const rearRight = makeWheel()
  rearRight.position.set(-0.96, 0.42, -1.02)
  root.add(rearLeft, rearRight)

  return {
    root,
    body,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    brakeLightMat,
    boostFlames,
  }
}
