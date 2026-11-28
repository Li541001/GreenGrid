import { BoxGeometry, Group, InstancedMesh, Line, Mesh, MeshBasicMaterial, Texture } from 'three'
import type { Object3D, Material } from 'three'

export function disposeModels(root: Object3D) {
  const geometries = new Set<Mesh['geometry']>()
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Line)) return
    if (object instanceof InstancedMesh) object.dispose()
    geometries.add(object.geometry)
    for (const material of [object.material].flat()) materials.add(material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) texture.dispose()
}

interface ModelAsset {
  id: string
  position: [number, number, number]
  hitSize: [number, number, number]
  hitOffset?: [number, number, number]
  label?: [number, number, number]
  glbUrl?: string
  createFallback(): Group
}

export class ModelRegistry {
  readonly root = new Group()
  readonly pickables: Mesh<BoxGeometry, MeshBasicMaterial>[] = []
  readonly anchors = new Map<string, Object3D>()
  readonly models = new Map<string, Group>()
  private readonly hitMaterial = new MeshBasicMaterial()
  private disposed = false

  constructor(private readonly invalidate: () => void) {}

  register(asset: ModelAsset) {
    const wrapper = new Group()
    const visual = asset.createFallback()
    wrapper.position.set(...asset.position)
    wrapper.add(visual)
    const anchor = new Group()
    anchor.name = 'label'
    anchor.position.set(...(asset.label ?? [0, asset.hitSize[1] + 0.2, 0]))
    wrapper.add(anchor)
    this.anchors.set(asset.id, anchor)

    const proxy = new Mesh(new BoxGeometry(...asset.hitSize), this.hitMaterial)
    proxy.position.set(...(asset.hitOffset ?? [0, asset.hitSize[1] / 2, 0]))
    proxy.userData.deviceId = asset.id
    proxy.layers.set(1)
    wrapper.add(proxy)
    this.pickables.push(proxy)
    this.models.set(asset.id, wrapper)
    this.root.add(wrapper)

    if (asset.glbUrl) {
      const url = asset.glbUrl
      import('three/examples/jsm/loaders/GLTFLoader.js')
        .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(url))
        .then(({ scene }) => {
          if (this.disposed) {
            disposeModels(scene)
            return
          }
          scene.traverse((object) => {
            if (object instanceof Mesh) {
              object.castShadow = true
              object.receiveShadow = true
            }
          })
          visual.visible = false
          wrapper.add(scene)
          this.anchors.set(asset.id, scene.getObjectByName('label') ?? anchor)
          this.invalidate()
        }).catch((error: unknown) => {
          console.warn('Could not load device model', asset.id, error)
        })
    }
    return visual
  }

  close() {
    this.disposed = true
    this.anchors.clear()
    this.models.clear()
    this.pickables.length = 0
  }
}
