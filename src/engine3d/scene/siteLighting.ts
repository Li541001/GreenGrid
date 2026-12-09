import { Color, DirectionalLight, HemisphereLight, MathUtils, PointLight, Vector3 } from 'three'
import type { Scene } from 'three'

export function createSiteLighting(scene: Scene, azimuthDeg: number, shadowSize: number) {
  const sky = new HemisphereLight(0xe5f0fa, 0x98a583)
  const sunlight = new DirectionalLight(0xfff2da)
  const bounce = new DirectionalLight(0xd0dff2)
  bounce.position.set(30, 13, 27)
  const overhead = [7.1, 13.8, 20.5].map(x => {
    const light = new PointLight(0xffbf84, 0, 9.4, 2)
    light.position.set(x, 3.65, -3.3)
    return light
  })
  scene.add(sky, sunlight, bounce, ...overhead)

  sunlight.castShadow = true
  sunlight.shadow.mapSize.set(shadowSize, shadowSize)
  const camera = sunlight.shadow.camera
  camera.left = -39
  camera.right = 39
  camera.top = 33
  camera.bottom = -33
  camera.near = 2
  camera.far = 138
  camera.updateProjectionMatrix()
  sunlight.shadow.bias = -0.00048
  sunlight.shadow.normalBias = 0.048

  const angle = MathUtils.degToRad(azimuthDeg)
  const east = new Vector3(-Math.sin(angle), 0, Math.cos(angle))
  const north = new Vector3(-Math.cos(angle), 0, -Math.sin(angle))
  const dawn = new Color(0xffaa72).convertSRGBToLinear()
  const dusk = new Color(0xff956c).convertSRGBToLinear()
  const noon = new Color(0xfff2d8).convertSRGBToLinear()
  const nightSky = new Color(0xa7badf).convertSRGBToLinear()
  const daySky = new Color(0xe9f5ff).convertSRGBToLinear()
  let lastTime = -1
  let daylight = 1

  function update(simSeconds: number) {
    if (lastTime === simSeconds) return daylight
    lastTime = simSeconds
    const phase = (simSeconds - 21600) * Math.PI / 43200
    const elevation = Math.sin(phase)
    daylight = MathUtils.smoothstep(elevation, -0.12, 0.34)
    const directLight = MathUtils.smoothstep(elevation, -0.015, 0.39)
    sunlight.position.copy(north).multiplyScalar(0.54).addScaledVector(east, Math.cos(phase))
    sunlight.position.y = Math.max(0.24, elevation * 1.55)
    sunlight.position.normalize().multiplyScalar(72)
    sunlight.color.copy(simSeconds < 43200 ? dawn : dusk).lerp(noon, MathUtils.smoothstep(elevation, 0.02, 0.68))
    sunlight.intensity = directLight * 1.08
    sky.color.copy(nightSky).lerp(daySky, daylight)
    sky.intensity = 0.61 + 0.28 * daylight
    bounce.intensity = MathUtils.lerp(0.13, 0.22, daylight)
    for (const light of overhead) light.intensity = (1 - daylight) * 0.77
    return daylight
  }

  return { sunlight, update }
}
