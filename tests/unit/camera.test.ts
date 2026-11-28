import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import { SiteCamera } from '../../src/engine3d/camera/SiteCamera'

describe('site camera', () => {
  const config = loadLevel01().camera

  it('uses the specified fixed elevation and preserves orientation during a pan', () => {
    const rig = new SiteCamera(config)
    rig.resize(1440, 823)
    const original = rig.camera.quaternion.clone()
    const direction = rig.camera.getWorldDirection(new Vector3())
    expect(Math.asin(-direction.y) * 180 / Math.PI).toBeCloseTo(30)
    rig.pan(70, -32)
    expect(rig.camera.quaternion.angleTo(original)).toBeCloseTo(0)
    expect(rig.camera.position.x).not.toBeCloseTo(85 * Math.cos(Math.PI / 6) / Math.SQRT2)
  })

  it('retains the ground point under the cursor when zooming', () => {
    const rig = new SiteCamera(config)
    rig.resize(1440, 823)
    const point = new Vector3(6, 0, 4)
    const anchor = point.clone().project(rig.camera)
    rig.zoomAt((anchor.x + 1) * 720, (1 - anchor.y) * 411.5, -200)
    const actual = point.clone().project(rig.camera)
    expect(rig.camera.zoom).toBeGreaterThan(1)
    expect(actual.x).toBeCloseTo(anchor.x)
    expect(actual.y).toBeCloseTo(anchor.y)
    rig.reset()
    expect(rig.camera.zoom).toBe(1)
    expect(point.clone().project(rig.camera).distanceTo(anchor)).toBeCloseTo(0)
  })
})
