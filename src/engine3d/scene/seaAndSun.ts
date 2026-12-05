import {
  DirectionalLight, HemisphereLight, MathUtils, Mesh, OrthographicCamera, PlaneGeometry,
  ShaderMaterial, Vector2, Vector3,
} from 'three'
import { seaLevel } from '../models/island'

export function createSeaAndSun(azimuthDeg: number, useShadows: boolean) {
  const sky = new HemisphereLight(0xfff6e9, 0x78918e, 1)
  const sunlight = new DirectionalLight(0xffefdb, 1)
  sunlight.castShadow = useShadows
  sunlight.shadow.mapSize.set(2048, 2048)
  const shadowCamera = sunlight.shadow.camera
  shadowCamera.left = shadowCamera.bottom = -58
  shadowCamera.right = shadowCamera.top = 58
  shadowCamera.near = 1
  shadowCamera.far = 225
  shadowCamera.updateProjectionMatrix()
  sunlight.shadow.normalBias = 0.028
  sunlight.shadow.bias = -0.00023
  sunlight.shadow.radius = 3

  const azimuth = MathUtils.degToRad(azimuthDeg)
  const offshore = new Vector3(-Math.cos(azimuth), 0, -Math.sin(azimuth))
  const alongShore = new Vector3(Math.sin(azimuth), 0, -Math.cos(azimuth))
  const lightDirection = new Vector3()
  const viewDirection = new Vector3()
  const anchor = new Vector3()
  const sample = new Vector3()
  const uniforms = {
    bottomLeft: { value: new Vector2() },
    across: { value: new Vector2() },
    upward: { value: new Vector2() },
    lightBearing: { value: 0.5 },
    aspect: { value: 1 },
    waveTime: { value: 0 },
    daylight: { value: 1 },
    twilight: { value: 0 },
    sunHeight: { value: 1 },
  }
  const material = new ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 screenUV;
      void main() {
        screenUV = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 screenUV;
      uniform vec2 bottomLeft, across, upward;
      uniform float aspect, waveTime, daylight, twilight, sunHeight, lightBearing;
      void main() {
        vec2 sea = bottomLeft + across * screenUV.x + upward * screenUV.y;
        float swell = sin(sea.x * 0.26 + sea.y * 0.33 + waveTime * 0.45)
          + sin(sea.x * 0.11 - sea.y * 0.47 - waveTime * 0.85) * 0.38;
        float ripple = sin(sea.y * 3.2 + sea.x * 0.48 + swell * 1.2 - waveTime * 1.4);
        float crests = sin(sea.x * 0.61 + sea.y * 0.37 + swell * 1.5);
        float streaks = smoothstep(0.86, 0.996, ripple) * smoothstep(0.38, 0.92, crests);
        vec3 deep = mix(vec3(.018, .062, .096), vec3(.030, .226, .304), daylight);
        vec3 shallow = mix(vec3(.030, .122, .148), vec3(.062, .321, .354), daylight);
        vec3 color = mix(deep, shallow, 0.45 + 0.19 * swell);
        color += vec3(.12, .24, .26) * streaks * mix(.08, .19, daylight);

        // The horizon belongs to the distant backdrop and stays put when the island pans.
        const float horizon = .86;
        vec2 reflected = (screenUV - vec2(lightBearing, horizon)) * vec2(aspect, 1.0);
        float lowSun = (1.0 - smoothstep(.14, .4, sunHeight)) * smoothstep(-.16, .03, sunHeight);
        float shorewardLight = exp(-abs(reflected.x) * 19.0) * exp(-abs(reflected.y) * 12.0);
        float aboveHorizon = smoothstep(-.002, .002, reflected.y);
        vec3 gold = mix(vec3(1.0, .80, .37), vec3(1.0, .38, .11), twilight);
        float distant = smoothstep(-.13, .07, reflected.y);
        vec3 air = mix(vec3(.15, .24, .29), vec3(.28, .48, .53), daylight);
        color = mix(color, air, distant * lowSun * .59);
        float warmLight = mix(.76 * streaks, .34, aboveHorizon);
        color = mix(color, gold, lowSun * shorewardLight * warmLight);
        gl_FragColor = vec4(color, 1.0);
        #include <encodings_fragment>
      }
    `,
  })
  const sea = new Mesh(new PlaneGeometry(2, 2), material)
  sea.name = 'open_sea'
  sea.frustumCulled = false
  sea.renderOrder = -100

  function update(simSeconds: number) {
    const phase = (simSeconds - 21600) * Math.PI / 43200
    const altitude = Math.sin(phase)
    const position = -Math.cos(phase)
    const daylight = MathUtils.smoothstep(altitude, -0.18, 0.46)
    const twilight = 1 - MathUtils.smoothstep(altitude, 0.02, 0.52)
    lightDirection.copy(offshore).multiplyScalar(0.68).addScaledVector(alongShore, position)
    lightDirection.y = Math.max(0.16, altitude * 1.42)
    sunlight.position.copy(lightDirection).normalize().multiplyScalar(106)
    sunlight.intensity = MathUtils.smoothstep(altitude, -0.06, 0.52) * 0.9
    sunlight.color.setRGB(1, 0.93 - twilight * 0.33, 0.81 - twilight * 0.43)
    sky.intensity = 0.62 + daylight * 0.13
    sky.color.setRGB(0.64 + daylight * 0.33, 0.78 + daylight * 0.15, 1 - daylight * 0.09)
    uniforms.lightBearing.value = 0.53 + position * 0.23
    uniforms.daylight.value = daylight
    uniforms.twilight.value = twilight
    uniforms.sunHeight.value = altitude
    return daylight
  }

  function project(view: OrthographicCamera, aspect: number, time: number) {
    view.getWorldDirection(viewDirection)
    function waterPoint(x: number, y: number, result: Vector3) {
      result.set(x, y, 0).unproject(view)
      return result.addScaledVector(viewDirection, (seaLevel - result.y) / viewDirection.y)
    }
    waterPoint(-1, -1, anchor)
    uniforms.bottomLeft.value.set(anchor.x, anchor.z)
    waterPoint(1, -1, sample).sub(anchor)
    uniforms.across.value.set(sample.x, sample.z)
    waterPoint(-1, 1, sample).sub(anchor)
    uniforms.upward.value.set(sample.x, sample.z)
    uniforms.aspect.value = aspect
    uniforms.waveTime.value = time
  }

  return { sea, sky, sunlight, update, project }
}
