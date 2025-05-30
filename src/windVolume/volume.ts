import { Object3D } from "three"
import * as THREE from "three"
import { GradientTexture } from "./gradientTexture/gradientTexture"
import { VolumeShader } from "./shader"

const whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]))
whiteTex.needsUpdate = true
export class WindVolume extends Object3D {
  volumeMaterial: THREE.ShaderMaterial
  volumeBoxMesh: THREE.Mesh<any, any, THREE.Object3DEventMap>
  constructor() {
    super()

    this.volumeMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      side: THREE.BackSide,

      uniforms: {
        // ******Map*******
        map: {
          value: null,
        },
        colorsMap: {
          value: new GradientTexture([
            [0.0, "#00ff0000"],
            [0.5, "#ffff00ff"],
            [1.0, "#ff0000ff"],
          ]),
        },
        maskMap: {
          value: whiteTex,
        },
        depthMap: {
          value: null,
        },
        // ******Option*******
        power: { value: 1 },
        steps: { value: 256 },
        jitter: { value: 0.01 },
        density: { value: 80 },
        start: { value: -0.01 },
        end: { value: 30.0 },
      },
      vertexShader: VolumeShader.vertex,
      fragmentShader: VolumeShader.fragment,
    })
    this.volumeBoxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 3),
      this.volumeMaterial
    )
    this.volumeBoxMesh.scale.setZ(-1)
    this.volumeBoxMesh.renderOrder = 2
    this.add(this.volumeBoxMesh)
  }

  async loadVolumeDataFromUrl(
    url: string,
    width: number,
    height: number,
    depth: number
  ) {
    const response = await fetch(url)
    const arrayBuffer = await response.arrayBuffer()

    const wind3DTexture = new THREE.Data3DTexture(
      new Float32Array(arrayBuffer),
      width,
      height,
      depth
    )

    wind3DTexture.format = THREE.RedFormat
    wind3DTexture.type = THREE.FloatType
    wind3DTexture.minFilter = THREE.LinearFilter
    wind3DTexture.magFilter = THREE.LinearFilter
    wind3DTexture.wrapS = THREE.ClampToEdgeWrapping
    wind3DTexture.wrapT = THREE.ClampToEdgeWrapping
    wind3DTexture.unpackAlignment = 1
    wind3DTexture.needsUpdate = true

    this.volumeMaterial.uniforms.map.value = wind3DTexture
  }
}
