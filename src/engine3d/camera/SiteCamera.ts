import { OrthographicCamera, Vector3, MathUtils } from 'three'
import type { LevelConfig } from '../../content/levels/schema'

export class SiteCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 280)
  private readonly target = new Vector3()
  private readonly home = new Vector3(0, 0, 0)
  private readonly offset: Vector3
  private readonly right: Vector3
  private readonly depth: Vector3
  private halfHeight = 20
  private width = 1
  private height = 1

  constructor(config: LevelConfig['camera']) {
    const elevation = MathUtils.degToRad(config.elevationDeg)
    const azimuth = MathUtils.degToRad(config.azimuthDeg)
    this.depth = new Vector3(Math.cos(azimuth), 0, Math.sin(azimuth))
    this.right = new Vector3(Math.sin(azimuth), 0, -Math.cos(azimuth))
    this.offset = this.depth.clone().multiplyScalar(85 * Math.cos(elevation))
    this.offset.y = 85 * Math.sin(elevation)
    this.reset()
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
    const aspect = width / height
    this.halfHeight = Math.max(21, 38.6 / aspect)
    this.camera.left = -this.halfHeight * aspect
    this.camera.right = this.halfHeight * aspect
    this.camera.top = this.halfHeight
    this.camera.bottom = -this.halfHeight
    this.camera.updateProjectionMatrix()
  }

  reset() {
    this.setPose(this.home, 1)
  }

  pose() {
    return { target: this.target.clone(), zoom: this.camera.zoom }
  }

  setPose(target: Vector3, zoom: number) {
    this.target.copy(target)
    this.camera.zoom = zoom
    this.camera.updateProjectionMatrix()
    this.updatePosition()
  }

  private groundOffset(dx: number, dy: number, zoom: number) {
    const unitsPerPixel = 2 * this.halfHeight / (this.height * zoom)
    const groundStretch = this.offset.length() / this.offset.y
    return this.right.clone().multiplyScalar(dx * unitsPerPixel)
      .addScaledVector(this.depth, dy * unitsPerPixel * groundStretch)
  }

  pan(dx: number, dy: number) {
    this.target.sub(this.groundOffset(dx, dy, this.camera.zoom))
    this.updatePosition()
  }

  zoomAt(x: number, y: number, wheelPixels: number) {
    this.zoomByAt(x, y, Math.exp(-wheelPixels * 0.0015))
  }

  zoomByAt(x: number, y: number, scale: number) {
    const zoom = this.camera.zoom
    const nextZoom = MathUtils.clamp(zoom * scale, 0.75, 2.65)
    const dx = x - this.width / 2
    const dy = y - this.height / 2
    this.target.add(this.groundOffset(dx, dy, zoom))
      .sub(this.groundOffset(dx, dy, nextZoom))
    this.camera.zoom = nextZoom
    this.camera.updateProjectionMatrix()
    this.updatePosition()
  }

  private updatePosition() {
    this.target.x = MathUtils.clamp(this.target.x, -34, 34)
    this.target.z = MathUtils.clamp(this.target.z, -22, 22)
    this.camera.position.copy(this.target).add(this.offset)
    this.camera.lookAt(this.target)
    this.camera.updateMatrixWorld()
  }
}
