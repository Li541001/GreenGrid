import {
  BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Line, LineDashedMaterial,
  Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, RingGeometry, ShaderMaterial, Vector3,
} from 'three'
import type { Site } from '../../content/devices/site'
import { positions, siteBus } from '../models/siteModels'

type SitePoint = readonly [number, number]
type FlowReading = { readonly edgeId: string; readonly signedKW: number }

interface CableSegment {
  start: Vector3
  end: Vector3
  length: number
  bar: Mesh
}

interface Cable {
  id: string
  segments: CableSegment[]
  length: number
  isBranch: boolean
  offset: number
}

const mainHeight = 0.24
const branchHeight = 0.435
const frameAxis = new Vector3(0, 1, 0)
const maxParticlesPerCable = 22
const gridTone = new Color(0x008bde)
const loadTone = new Color(0xef6b23)

function addLandmark(root: Group, id: 'boundary' | 'pcc') {
  const [x, z] = positions[id]
  const color = id === 'boundary' ? 0xa36d35 : 0x397d71
  const material = new LineDashedMaterial({ color, dashSize: 0.38, gapSize: 0.2 })
  const line = new Line(
    new BufferGeometry().setFromPoints([new Vector3(x, 0.16, z - 3.15), new Vector3(x, 0.16, z + 3.15)]),
    material,
  )
  line.computeLineDistances()
  root.add(line)
  const point = new Mesh(new CylinderGeometry(0.22, 0.22, 0.055, 16), new MeshBasicMaterial({ color }))
  point.position.set(x, mainHeight + 0.04, z)
  // Both survey marks remain flush with the service strip.
  const surveyRing = new Mesh(new RingGeometry(0.28, 0.37, 24), point.material)
  surveyRing.rotation.x = -Math.PI / 2
  surveyRing.position.set(x, 0.15, z)
  root.add(point, surveyRing)
  return [line, point, surveyRing]
}

export function createEnergyNetwork(site: Site, contractKW: number) {
  const root = new Group()
  const barGeometry = new CylinderGeometry(1, 1, 1, 8)
  const idle = new MeshBasicMaterial({ color: 0x869083 })
  const gridActive = new MeshBasicMaterial({ color: gridTone })
  const loadActive = new MeshBasicMaterial({ color: loadTone })
  const cables: Cable[] = []
  let routeDistance = 0

  for (const edge of site.edges) {
    if (!edge.enabled) continue
    const isBranch = edge.from === 'factory'
    const from: SitePoint | undefined = isBranch ? siteBus : positions[edge.from]
    const to: SitePoint | undefined = edge.to === 'factory' ? siteBus : positions[edge.to]
    if (!from || !to) continue
    const height = isBranch ? branchHeight : mainHeight
    const points = [new Vector3(from[0], height, from[1])]
    if (!isBranch && from[1] !== to[1]) {
      points.push(new Vector3(to[0], height, from[1]))
    }
    points.push(new Vector3(to[0], height, to[1]))
    const segments: CableSegment[] = []
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1]
      const end = points[i]
      const length = start.distanceTo(end)
      if (length < 0.001) continue
      const bar = new Mesh(barGeometry, idle)
      const radius = isBranch ? 0.095 : 0.13
      bar.position.lerpVectors(start, end, 0.5)
      bar.quaternion.setFromUnitVectors(frameAxis, end.clone().sub(start).normalize())
      bar.scale.set(radius, length, radius)
      root.add(bar)
      segments.push({ start, end, length, bar })
    }
    const length = segments.reduce((sum, segment) => sum + segment.length, 0)
    if (length > 0) {
      cables.push({ id: edge.id, segments, length, isBranch, offset: isBranch ? 0 : routeDistance })
      if (!isBranch) routeDistance += length
    }
  }

  const riser = new Mesh(barGeometry, idle)
  riser.position.set(siteBus[0], (mainHeight + branchHeight) / 2, siteBus[1])
  riser.scale.set(0.12, branchHeight - mainHeight, 0.12)
  root.add(riser)
  const landmarks = { boundary: addLandmark(root, 'boundary'), pcc: addLandmark(root, 'pcc') }
  const particles = new InstancedMesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { cream: { value: new Color(0xfff9dc) } },
      vertexShader: [
        'varying vec2 pointUV;',
        'varying vec3 tone;',
        'void main() {',
        '  pointUV = uv;',
        '  tone = instanceColor;',
        '  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 cream;',
        'varying vec2 pointUV;',
        'varying vec3 tone;',
        'void main() {',
        '  float radius = length((pointUV - 0.5) * 2.0);',
        '  if (radius > 0.99) discard;',
        '  float core = 1.0 - smoothstep(0.07, 0.32, radius);',
        '  float body = 1.0 - smoothstep(0.38, 0.51, radius);',
        '  float halo = exp(-5.0 * radius * radius) * (1.0 - smoothstep(0.67, 0.99, radius));',
        '  vec3 tint = mix(mix(tone, cream, 0.42), cream, core);',
        '  gl_FragColor = vec4(tint, max(body, halo * 0.62));',
        '  #include <encodings_fragment>',
        '}',
      ].join('\n'),
    }),
    cables.length * maxParticlesPerCable,
  )
  particles.count = 0
  particles.frustumCulled = false
  particles.renderOrder = 1
  particles.setColorAt(0, gridTone)
  root.add(particles)
  const dummy = new Object3D()
  const towardCamera = new Vector3()
  let trunkTravel = 0
  const branchTravel = new Map<string, number>()
  let readings = new Map<string, number>()
  let reveal = 1

  function setPresentation(progress: number, shownLandmarks: ReadonlySet<string>) {
    reveal = progress
    for (const [id, marks] of Object.entries(landmarks)) {
      for (const mark of marks) mark.visible = shownLandmarks.has(id)
    }
  }

  function setFlows(flows: readonly FlowReading[]) {
    readings = new Map(flows.map(({ edgeId, signedKW }) => [edgeId, signedKW]))
  }

  function advance(seconds: number, visualSpeed: number, facing?: Quaternion) {
    let instance = 0
    const visualPower = (power: number) => Math.min(Math.abs(power) / Math.max(1, contractKW), 1.65)
    const trunkPower = readings.get(cables[0]?.id) ?? 0
    trunkTravel += Math.sign(trunkPower) * (2.7 + 3.2 * visualPower(trunkPower)) * seconds * visualSpeed
    // A small depth offset clears the wire surface without moving the projected center.
    towardCamera.set(0, 0, 0)
    if (facing) {
      dummy.quaternion.copy(facing)
      towardCamera.set(0, 0, 0.16).applyQuaternion(facing)
    }
    riser.visible = reveal >= 1
    for (const cable of cables) {
      const power = readings.get(cable.id) ?? 0
      const visibleLength = cable.isBranch ? (reveal >= 1 ? cable.length : 0)
        : Math.max(0, Math.min(cable.length, routeDistance * reveal - cable.offset))
      let segmentOffset = 0
      for (const segment of cable.segments) {
        const length = Math.max(0, Math.min(segment.length, visibleLength - segmentOffset))
        const { bar } = segment
        bar.visible = length > 0
        if (bar.visible) {
          bar.scale.y = length
          bar.position.lerpVectors(segment.start, segment.end, length / (2 * segment.length))
          bar.material = Math.abs(power) < 1e-7 ? idle : cable.isBranch ? loadActive : gridActive
        }
        segmentOffset += segment.length
      }
      if (Math.abs(power) < 1e-7) continue
      const intensity = visualPower(power)
      const spacing = cable.isBranch ? 3.6 - 0.70 * intensity : 4.2 - 1.4 * intensity
      const travel = cable.isBranch
        ? (branchTravel.get(cable.id) ?? 0) + Math.sign(power) * (1.2 + 2.65 * intensity) * seconds * visualSpeed
        : trunkTravel - cable.offset
      if (cable.isBranch) branchTravel.set(cable.id, travel)
      let distance = (travel % spacing + spacing) % spacing
      for (let dot = 0; dot < maxParticlesPerCable && distance < visibleLength; dot++, distance += spacing) {
        let remaining = distance
        for (const segment of cable.segments) {
          if (remaining <= segment.length) {
            dummy.position.lerpVectors(segment.start, segment.end, remaining / segment.length)
            dummy.position.add(towardCamera)
            dummy.scale.setScalar(cable.isBranch ? 0.30 + 0.038 * intensity : 0.38 + 0.053 * intensity)
            dummy.updateMatrix()
            particles.setMatrixAt(instance, dummy.matrix)
            particles.setColorAt(instance++, cable.isBranch ? loadTone : gridTone)
            break
          }
          remaining -= segment.length
        }
      }
    }
    particles.count = instance
    particles.instanceMatrix.needsUpdate = true
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true
  }

  return { root, setFlows, setPresentation, advance }
}
