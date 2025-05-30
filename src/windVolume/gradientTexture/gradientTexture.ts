import * as THREE from "three"

export class GradientTexture extends THREE.Texture {
  // MARK: Fields
  canvas: HTMLCanvasElement

  get colorStops() {
    return this._colorStops
  }

  set colorStops(stops: [number, string][]) {
    this._colorStops = stops
    this.build()
  }

  private _colorStops: [number, string][] = [
    [0.0, "#00ff00ff"], // 纯绿
    [0.5, "#ffff00ff"], // 纯黄
    [1.0, "#ff0000ff"], // 纯红
  ]

  private get _context() {
    return this.canvas.getContext("2d")
  }

  // MARK: costructor
  constructor(
    steps?: [number, string][],
    width: number = 32,
    height: number = 1
  ) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height

    super(canvas)

    this.canvas = canvas
    if (steps) {
      this._colorStops = steps
    }
    this.build()
    this.needsUpdate = true
  }

  build() {
    if (this._context) {
      const gradient = this._context.createLinearGradient(
        0,
        0,
        this.canvas.width,
        0
      )
      this._colorStops.forEach(([offset, color]) => {
        gradient.addColorStop(offset, color)
      })

      this._context.fillStyle = gradient
      this._context.fillRect(0, 0, this.canvas.width, this.canvas.height)
      this.needsUpdate = true
    }
  }

  dispose() {
    super.dispose()
    if (this.canvas) {
      this.canvas.remove()
      this.canvas = null as any
    }
  }
}

export function createGradientTexture(width: number = 32, height: number = 1) {
  return new GradientTexture()
}
