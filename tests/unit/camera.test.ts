import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { loadLevel01 } from '../../src/content/levels/level01'
import { SiteCamera } from '../../src/engine3d/camera/SiteCamera'
import { siteBounds } from '../../src/engine3d/models/factoryGround'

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
    const initialZoom = rig.camera.zoom
    rig.zoomAt((anchor.x + 1) * 720, (1 - anchor.y) * 411.5, -200)
    const actual = point.clone().project(rig.camera)
    expect(rig.camera.zoom).toBeGreaterThan(initialZoom)
    expect(actual.x).toBeCloseTo(anchor.x)
    expect(actual.y).toBeCloseTo(anchor.y)
    rig.reset()
    expect(rig.camera.zoom).toBe(initialZoom)
    expect(point.clone().project(rig.camera).distanceTo(anchor)).toBeCloseTo(0)
  })

  it.each([[1440, 823], [390, 280]])('can frame all four map corners at %d×%d', (width, height) => {
    const rig = new SiteCamera(config)
    rig.resize(width, height)
    rig.zoomByAt(width / 2, height / 2, 0.2)
    for (const x of [-siteBounds.width / 2, siteBounds.width / 2]) {
      for (const z of [siteBounds.centerZ - siteBounds.depth / 2, siteBounds.centerZ + siteBounds.depth / 2]) {
        const corner = new Vector3(x, -1.54, z).project(rig.camera)
        expect(Math.abs(corner.x)).toBeLessThan(1)
        expect(Math.abs(corner.y)).toBeLessThan(1)
      }
    }
  })

  it('keeps the world point under the cursor when the map is framed below portrait controls', () => {
    const rig = new SiteCamera(config)
    rig.resize(390, 700, { x: 0, y: 306, width: 390, height: 270 })
    const point = new Vector3(6, 0, 4)
    const anchor = point.clone().project(rig.camera)
    rig.zoomByAt((anchor.x + 1) * 195, (1 - anchor.y) * 350, 1.2)
    const zoomed = point.clone().project(rig.camera)
    expect(zoomed.x).toBeCloseTo(anchor.x)
    expect(zoomed.y).toBeCloseTo(anchor.y)
  })

  it('stops a pan at the playable limit even when dragging much farther', () => {
    const rig = new SiteCamera(config)
    rig.resize(1440, 823)
    rig.pan(1e4, 1e4)
    const limit = rig.pose().target
    rig.pan(1e4, 1e4)
    expect(rig.pose().target).toEqual(limit)
    expect(limit.z).toBe(siteBounds.centerZ - siteBounds.depth / 2)
  })
})
