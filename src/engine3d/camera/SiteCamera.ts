import { OrthographicCamera, Vector3, MathUtils } from 'three'
import type { LevelConfig } from '../../content/levels/schema'
import { siteBounds } from '../models/factoryGround'

interface Framing {
  x: number
  y: number
  width: number
  height: number
}

export class SiteCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 280)
  private readonly target = new Vector3()
  private readonly home = new Vector3(3, -0.7, 0)
  private readonly offset: Vector3
  private readonly right: Vector3
  private readonly depth: Vector3
  private halfHeight = 20
  private height = 1
  private centerX = 0.5
  private centerY = 0.5
  private homeZoom = 1
  private minimumZoom = 0.55

  constructor(config: LevelConfig['camera']) {
    const elevation = MathUtils.degToRad(config.elevationDeg)
    const azimuth = MathUtils.degToRad(config.azimuthDeg)
    this.depth = new Vector3(Math.cos(azimuth), 0, Math.sin(azimuth))
    this.right = new Vector3(Math.sin(azimuth), 0, -Math.cos(azimuth))
    this.offset = this.depth.clone().multiplyScalar(85 * Math.cos(elevation))
    this.offset.y = 85 * Math.sin(elevation)
    this.reset()
  }

  resize(width: number, height: number, framing: Framing = { x: 0, y: 0, width, height }) {
    const atHome = this.camera.zoom === this.homeZoom && this.target.equals(this.home)
    this.height = framing.height
    this.centerX = framing.x + framing.width / 2
    this.centerY = framing.y + framing.height / 2
    const aspect = framing.width / framing.height
    this.halfHeight = Math.max(21, 38.6 / aspect)
    const halfWidth = this.halfHeight * aspect
    const boardWidth = (siteBounds.width * Math.abs(this.right.x) + siteBounds.depth * Math.abs(this.right.z)) / 2
    const boardHeight = (siteBounds.width * Math.abs(this.depth.x) + siteBounds.depth * Math.abs(this.depth.z)) / 2
      * this.offset.y / this.offset.length()
    const fit = Math.min(halfWidth / (boardWidth + 2.6), this.halfHeight / (boardHeight + 2.6))
    const compact = framing.width <= 560
    this.minimumZoom = Math.min(0.75, fit * 0.86)
    this.homeZoom = compact ? 1.1 : 1
    const unitsPerPixel = this.halfHeight / framing.height
    this.camera.right = width * unitsPerPixel
    this.camera.left = -this.camera.right
    this.camera.top = height * unitsPerPixel
    this.camera.bottom = -this.camera.top
    this.camera.setViewOffset(width, height, width / 2 - this.centerX, height / 2 - this.centerY, width, height)
    if (atHome) this.reset()
  }

  reset() {
    const home = this.homePose()
    this.setPose(home.target, home.zoom)
  }

  homePose() {
    return { target: this.home.clone(), zoom: this.homeZoom }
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
    const nextZoom = MathUtils.clamp(zoom * scale, this.minimumZoom, 2.65)
    const dx = x - this.centerX
    const dy = y - this.centerY
    this.target.add(this.groundOffset(dx, dy, zoom))
      .sub(this.groundOffset(dx, dy, nextZoom))
    this.camera.zoom = nextZoom
    this.camera.updateProjectionMatrix()
    this.updatePosition()
  }

  private updatePosition() {
    this.target.x = MathUtils.clamp(this.target.x, -siteBounds.width / 2, siteBounds.width / 2)
    this.target.z = MathUtils.clamp(this.target.z, siteBounds.centerZ - siteBounds.depth / 2, siteBounds.centerZ + siteBounds.depth / 2)
    this.camera.position.copy(this.target).add(this.offset)
    this.camera.lookAt(this.target)
    this.camera.updateMatrixWorld()
  }
}
