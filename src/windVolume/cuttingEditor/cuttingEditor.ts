import { DepthEffect, EffectPass } from "postprocessing"
import * as THREE from "three"
import { Camera, Object3D, Plane, Raycaster } from "three"

const _vec2 = new THREE.Vector2()
const _vec3 = new THREE.Vector3()

const debugPointGeometry = new THREE.SphereGeometry(0.005)
const debugPointMaterial = new THREE.MeshBasicMaterial({
  color: 0xff0000,
  depthTest: false,
})

/**
 * windVolume剖切编辑器
 */
export class CuttingEditor extends Object3D {
  private _raycastObj = new Raycaster()
  private _raycastPlaneMesh: THREE.Mesh

  private _camera: Camera
  private _dom?: HTMLElement

  private _points = [] as THREE.Vector3[]
  private _maskRenderer: ReturnType<typeof createMaskRenderer>
  private _isEditing: boolean = false
  private _debugLine: THREE.Line

  get debugPlaneVisible() {
    return this._raycastPlaneMesh.visible
  }

  set debugPlaneVisible(visible: boolean) {
    this._raycastPlaneMesh.visible = visible
  }

  get isEditing() {
    return this._isEditing
  }

  get maskTexture() {
    return this._maskRenderer.renderTarget.texture
  }

  /**
   * @param camera 相机
   * @param renderer 渲染器
   */
  constructor(camera: Camera, private renderer: THREE.WebGLRenderer) {
    super()
    this._camera = camera
    this._dom = renderer.domElement
    this._raycastPlaneMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1), //.rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        wireframe: true,
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      })
    )
    this._raycastPlaneMesh.visible = false

    this._raycastPlaneMesh.position.y = 0
    // this._planeMesh.add(new THREE.AxesHelper(0.3))

    this._debugLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xff0000, depthTest: false })
    )
    this._debugLine.renderOrder = 10

    this._maskRenderer = createMaskRenderer(renderer)
    this.add(this._raycastPlaneMesh)
    this._showDebugLine()
  }

  //
  //
  // @note *********PublicFunc************

  /**
   * 开始编辑
   */
  startEdit() {
    if (!this._dom) return // 没有dom元素，不处理
    if (this._isEditing) return // 已经编辑中，不处理

    this._points = []
    this.clearDebug()

    this._isEditing = true
    this._dom.addEventListener("mousedown", this._onMouseDown)
    this._dom.addEventListener("mousemove", this._onMousemove)
  }

  /**
   * 结束编辑
   */
  endEdit() {
    if (!this._dom) return // 没有dom元素，不处理
    if (!this._isEditing) return // 没有编辑中，不处理

    if (this._points.length > 2) {
      this._updateMask()
    }

    this._points = []

    this._isEditing = false
    this._dom.removeEventListener("mousedown", this._onMouseDown)
    this._dom.removeEventListener("mousemove", this._onMousemove)
  }

  clearDebug() {
    this._clearDebugPoint()
    this._clearDebugLine()
  }

  /**
   * 隐藏调试线
   */
  hideDebugLine() {
    this.remove(this._debugLine)
  }

  // MARK: PrivateFunc
  private _onMouseDown = (e: MouseEvent) => {
    if (!this._isEditing) return
    if (e.button !== 0) return // 不是左键，不处理
    if (!e.ctrlKey) return // 没有按住alt键，不处理

    const intersection = this._raycastPlane(e)
    if (intersection) {
      this._addWolrdPoint(intersection.point)
    }
  }

  private _onMousemove = (e: MouseEvent) => {
    if (!this._isEditing) return // 没有编辑中，不处理
    if (this._points.length === 0) return // 没有点，不处理
    if (!e.altKey) return // 没有按住alt键，不处理

    const intersection = this._raycastPlane(e)
    if (!intersection) return // 没有交点，不处理

    this._points[this._points.length - 1].copy(intersection.point)
    this._debugPoints[this._debugPoints.length - 1].position.copy(
      intersection.point
    )
    this._updateDebugLine()
    this._updateMask()
  }

  private _addWolrdPoint(point: THREE.Vector3) {
    this._addPoint(this.worldToLocal(point.clone()))
  }

  private _addPoint(point: THREE.Vector3) {
    this._points.push(point)
    this._addDebugPoint(point)

    this._updateDebugLine()
    this._updateMask()
  }

  private _addDebugPoint(point: THREE.Vector3) {
    const debugPoint = new THREE.Mesh(debugPointGeometry, debugPointMaterial)
    debugPoint.renderOrder = 10
    debugPoint.position.copy(point)
    this._debugPoints.push(debugPoint)
    this.add(debugPoint)
  }

  private _raycastPlane(e: MouseEvent) {
    _vec2.set(
      (e.clientX / this._dom!.clientWidth) * 2 - 1,
      -(e.clientY / this._dom!.clientHeight) * 2 + 1
    )
    this._raycastObj.setFromCamera(_vec2, this._camera)
    return this._raycastObj.intersectObject(this._raycastPlaneMesh, false)[0]
  }

  private _updateDebugLine() {
    if (this._points.length < 2) {
      this._debugLine.geometry.setFromPoints([])
      return
    }
    this._debugLine.geometry.setFromPoints([...this._points, this._points[0]])
  }

  /**
   * 显示调试线
   */
  private _showDebugLine() {
    if (this._debugLine.parent) return
    this.add(this._debugLine)
    this._updateDebugLine()
  }

  private _clearDebugPoint() {
    this._debugPoints.forEach((point) => {
      point.removeFromParent()
    })
    this._debugPoints = []
  }

  private _clearDebugLine() {
    this._debugLine.geometry.setFromPoints([])
  }

  clearMask() {
    this._maskRenderer.clear(1)
  }

  private _updateMask() {
    this._maskRenderer.setFromPath(this._points)
    this._maskRenderer.render()
  }

  private _debugPoints = [] as THREE.Mesh[]
}

/**
 * 创建一个遮罩渲染器
 */
function createMaskRenderer(renderer: THREE.WebGLRenderer) {
  const renderTarget = new THREE.WebGLRenderTarget(512, 512)
  const scene = new THREE.Scene()

  scene.name = "maskScene"
  const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 100)
  camera.position.set(0, 0, 2)
  camera.updateProjectionMatrix()

  const mesh = new THREE.Mesh(
    undefined,
    new THREE.MeshBasicMaterial({
      color: 0xff0000,
      side: THREE.DoubleSide,
    })
  )
  mesh.name = "maskMesh"
  scene.add(mesh)
  clear(1)

  function setFromPath(path: THREE.Vector3[]) {
    const shape = new THREE.Shape(path.map((v) => new THREE.Vector2(v.x, v.y)))
    const geometry = new THREE.ShapeGeometry(shape)
    mesh.geometry = geometry
  }

  function renderOrClear(shouldRender = true, clearValue?: 0 | 1) {
    const sourceRt = renderer.getRenderTarget()
    const sourceClearColor = renderer.getClearColor(new THREE.Color())
    const sourceClearAlpha = renderer.getClearAlpha()

    renderer.setRenderTarget(renderTarget)
    if (shouldRender) {
      renderer.setClearColor(0x000000, 0)
      renderer.clear()
      renderer.render(scene, camera)
    } else {
      renderer.setClearColor(clearValue === 0 ? 0x000000 : 0xffffff, 1)
      renderer.clear()
    }

    renderer.setRenderTarget(sourceRt)
    renderer.setClearColor(sourceClearColor, sourceClearAlpha)
    return shouldRender ? renderTarget.texture : undefined
  }

  function render() {
    return renderOrClear(true)
  }

  function clear(value: 0 | 1) {
    renderOrClear(false, value)
  }

  return {
    render,
    setFromPath,
    renderTarget,
    clear,
  }
}
