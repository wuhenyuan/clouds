import * as THREE from "three";
// import { BaseObject } from "maptalks.three";

import meshVert from "./shaders/mesh.vert.glsl";
import meshFrag from "./shaders/mesh.frag.glsl";
// import lineVert from "./shaders/line.vert.glsl";
// import lineFrag from "./shaders/line.frag.glsl";
import quadRTVert from "./shaders/quadrt.vert.glsl";
import updateFrag from "./shaders/update.frag.glsl";
import planefrag from "./shaders/plane.frag.glsl";
import gridfrag from "./shaders/grid.frag.glsl";

import { handleJson, imgToDataTexture } from "./util";

const TRAIL_LENGTH = 50;

export default class WindFlow extends THREE.Object3D {
  // export default class WindFlow extends BaseObject {
  constructor(options) {
    super();
    // this._initOptions(options);
    // this._createGroup();
    this.options = options;
    this.textures = {};
    this.setColor(options.defaultRampColors);
    this.targetScene = new THREE.Scene();
    this.quadBuffer = new Float32Array([1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1]);
    this.setWind(options.windData);

    const rt1 = new THREE.WebGLRenderTarget(
      this.renderWidth,
      this.renderHeight,
      {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType, // 使用普通的无符号字节类型
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      }
    );
    this.currentTarget = rt1;
    const rt2 = new THREE.WebGLRenderTarget(
      this.renderWidth,
      this.renderHeight,
      {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType, // 使用普通的无符号字节类型
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      }
    );
    this.nextTarget = rt2;
    const rt3 = new THREE.WebGLRenderTarget(
      this.particleStateResolution,
      this.particleStateResolution,
      {
        format: THREE.RGBAFormat,
        type: THREE.FloatType, // 使用普通的无符号字节类型
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter
      }
    );
    this.currentParticalTarget = rt3;
    const rt4 = new THREE.WebGLRenderTarget(
      this.particleStateResolution,
      this.particleStateResolution,
      {
        format: THREE.RGBAFormat,
        type: THREE.FloatType, // 使用普通的无符号字节类型
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter
      }
    );
    this.nextParticalTarget = rt4;
    this.FBOCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.particleCamera = new THREE.OrthographicCamera(0, 1, 1, 0, 0, 1);
    this.numParticles = options.numParticles;
    // this.range = options.range;
    this.trailTextures = this.createTrailTextureArray(TRAIL_LENGTH);

    // 使用一个 Points 材质来渲染粒子
    this.windmesh = this.getScreenMesh();
    this.windmesh.renderOrder = 1;
    // this.trailBuffer = new Float32Array(this.numParticles * 4 * 64);
    // this.trailTexture = new THREE.DataTexture(
    //   this.trailBuffer,
    //   this.particleStateResolution * 8,
    //   this.particleStateResolution * 8,
    //   THREE.RGBAFormat,
    //   THREE.FloatType
    // );
    // this.windmesh = this.getlinemesh();
    // this.getObject3d().add(this.windmesh);
    // this.windmesh.rotateX(Math.PI / 2);
    this.windmesh.onBeforeRender = this.onBeforeRender.bind(this);
    // this.add(this.addPlane());
    // this.add(this.addGrid());
    this.add(this.windmesh);
  }

  _animation() {
    // const windmesh = this.getObject3d().children[0];
    // if (!windmesh) return;
    // windmesh.material.uniforms.u_time.value += 0.01;
  }

  set numParticles(numParticles) {
    // we create a square texture where each pixel will hold a particle position encoded as RGBA
    const particleRes = (this.particleStateResolution = Math.ceil(
      Math.sqrt(numParticles)
    ));
    this.currentParticalTarget.setSize(
      this.particleStateResolution,
      this.particleStateResolution
    );
    this.nextParticalTarget.setSize(
      this.particleStateResolution,
      this.particleStateResolution
    );
    this._numParticles = particleRes * particleRes;

    const particleState = new Float32Array(this._numParticles * 4);
    for (let i = 0; i < this._numParticles; i++) {
      // 随机位置 (0, 1)
      const x = Math.random();
      const y = Math.random();
      const z = Math.random();

      // 写入 RGBA
      particleState[i * 4 + 0] = x; // color.r
      particleState[i * 4 + 1] = y; // color.g
      particleState[i * 4 + 2] = z; // color.b
      particleState[i * 4 + 3] = 0; // color.a
    }
    // textures to hold the particle state for the current and the next frame
    this.particleStateTexture0 = new THREE.DataTexture(
      particleState, // 你的 Uint8Array 数据
      particleRes, // 图像的宽度
      particleRes, // 图像的高度
      THREE.RGBAFormat, // 像素格式
      THREE.FloatType // 数据类型
    );
    this.particleStateTexture0.magFilter = THREE.NearestFilter;
    this.particleStateTexture0.needsUpdate = true;

    const particleIndices = new Float32Array(this._numParticles);
    for (let i = 0; i < this._numParticles; i++) particleIndices[i] = i;
    // 用作a_index
    this.particleIndexBuffer = new THREE.BufferAttribute(particleIndices, 1);
    // 防止粒子数量不对
    this.particlePosBuffer = new Float32Array(this._numParticles * 3);
  }

  get range() {
    return this._range;
  }

  set range(range) {
    const [lonMax, latMax, altMax, lonMin, latMin, altMin] = range;

    const {
      StartLatitude,
      EndLatitude,
      StartLongitude,
      EndLongitude,
      startheight,
      endheight
    } = this.windData;

    const lonMinRef = Math.min(StartLongitude, EndLongitude);
    const lonMaxRef = Math.max(StartLongitude, EndLongitude);
    const latMinRef = Math.min(StartLatitude, EndLatitude);
    const latMaxRef = Math.max(StartLatitude, EndLatitude);
    const altMinRef = Math.min(startheight, endheight);
    const altMaxRef = Math.max(startheight, endheight);

    const norm = (val, min, max) =>
      max - min === 0 ? 0 : (val - min) / (max - min);

    this._range = [
      norm(lonMax, lonMinRef, lonMaxRef),
      norm(latMax, latMinRef, latMaxRef),
      norm(altMax, altMinRef, altMaxRef),
      norm(lonMin, lonMinRef, lonMaxRef),
      norm(latMin, latMinRef, latMaxRef),
      norm(altMin, altMinRef, altMaxRef)
    ];
  }

  get numParticles() {
    return this._numParticles;
  }

  set fadeOpacity(value) {
    this.options.fadeOpacity = value;
  }

  get fadeOpacity() {
    return this.options.fadeOpacity;
  }

  set speedFactor(value) {
    this.options.speedFactor = value;
  }

  get speedFactor() {
    return this.options.speedFactor;
  }

  set dropRate(value) {
    this.options.dropRate = value;
  }

  get dropRate() {
    return this.options.dropRate;
  }

  set dropRateBump(value) {
    this.options.dropRateBump = value;
  }

  get dropRateBump() {
    return this.options.dropRateBump;
  }

  set size(value) {
    this.options.size = value;
  }

  get size() {
    return this.options.size;
  }

  // 注册静态方法处理数据
  static handleWindData(data) {
    return handleJson(data);
  }

  // eslint-disable-next-line no-unused-vars
  onBeforeRender(renderer) {
    const originRenderTarget = renderer.getRenderTarget();
    const maxFrames = TRAIL_LENGTH;
    const width = this.currentParticalTarget.width;
    const height = this.currentParticalTarget.height;
    const particleCount = width * height;
    const totalPoints = maxFrames * particleCount;

    // 初始化环形轨迹缓冲区（一次性）
    if (!this.trailFrameIndex) this.trailFrameIndex = 0;
    if (
      !this.staticPositionBuffer ||
      this.staticPositionBuffer.length !== totalPoints * 3
    ) {
      this.staticPositionBuffer = new Float32Array(totalPoints * 3);
      this.staticAlphaBuffer = new Float32Array(totalPoints);
    }

    // === 读取当前帧粒子位置 ===
    const pixelBuffer = new Float32Array(particleCount * 4);
    renderer.readRenderTargetPixels(
      this.currentParticalTarget,
      0,
      0,
      width,
      height,
      pixelBuffer
    );
    // === 写入当前帧位置到缓冲数组 ===
    const offset = this.trailFrameIndex * particleCount;
    for (let i = 0; i < particleCount; i++) {
      const srcIdx = i * 4;
      const dstIdx = (offset + i) * 3;

      this.staticPositionBuffer[dstIdx + 0] = pixelBuffer[srcIdx + 0];
      this.staticPositionBuffer[dstIdx + 1] = pixelBuffer[srcIdx + 1];
      this.staticPositionBuffer[dstIdx + 2] = pixelBuffer[srcIdx + 2];
    }

    // === 更新 alpha 淡出 ===
    for (let f = 0; f < maxFrames; f++) {
      const age = (maxFrames + this.trailFrameIndex - f) % maxFrames;
      const alpha = 1.0 - age / maxFrames;
      const start = f * particleCount;
      for (let i = 0; i < particleCount; i++) {
        this.staticAlphaBuffer[start + i] = alpha;
      }
    }

    // === 构造新的属性并绑定 ===
    const geometry = this.windmesh.geometry;
    geometry.attributes.position.array.set(this.staticPositionBuffer);
    geometry.attributes.alpha.array.set(this.staticAlphaBuffer);
    geometry.setDrawRange(0, totalPoints);
    // geometry.setDrawRange(0, maxFrames * validCount);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.alpha.needsUpdate = true;

    // 推进帧索引
    this.trailFrameIndex = (this.trailFrameIndex + 1) % maxFrames;

    this.updateMeshfunc();
    renderer.setRenderTarget(originRenderTarget);
    const temp = this.currentTarget;
    this.currentTarget = this.nextTarget;
    this.nextTarget = temp;
    this.updateParticles(renderer);
  }

  updateMeshfunc() {
    if (this.windmesh) {
      this.windmesh.material.uniforms.u_particles_size.value =
        this.options.size;
      this.windmesh.material.needsUpdate = true;
    }
  }

  decodePositionFromRGBA(rgba) {
    const x = (rgba[2] + rgba[0] / 255.0) / 255.0;
    const y = (rgba[3] + rgba[1] / 255.0) / 255.0;
    return new THREE.Vector3(x, y, 0); // z 可以由 trail index 推出或改为真实
  }

  setWind(windData) {
    this.options.windData = windData;
    this.windData = windData;
    let windtexture = null;
    if (this.windData.image.isTexture) {
      windtexture = this.windData.image;
    } else {
      windtexture = new THREE.Texture(this.windData.image);
    }
    windtexture.flipY = false;
    windtexture.type = THREE.UnsignedByteType;
    // windtexture.minFilter = THREE.LinearFilter;
    // windtexture.magFilter = THREE.LinearFilter;
    windtexture.needsUpdate = true;
    this.textures.windtexture = windtexture;
    this.posBuffer = new Float32Array([
      0,
      0,
      0,
      0,
      -this.windData.height,
      0,
      -this.windData.width,
      -this.windData.height,
      0,
      -this.windData.width,
      -this.windData.height,
      0,
      -this.windData.width,
      0,
      0,
      0,
      0,
      0
    ]);

    if (this.windmesh) {
      // 更新windmesh的几何体属性
      this.windmesh.geometry.setAttribute(
        "a_pos",
        new THREE.BufferAttribute(this.quadBuffer, 2)
      );
      this.windmesh.geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(this.posBuffer, 3)
      );
      this.windmesh.geometry.attributes.a_pos.needsUpdate = true;
      this.windmesh.geometry.attributes.position.needsUpdate = true;
    }

    // 根据quality设置分辨率

    if (this.currentTarget) {
      this.currentTarget.setSize(this.renderWidth, this.renderHeight);
      this.nextTarget.setSize(this.renderWidth, this.renderHeight);
    }
  }

  setColor(defaultRampColors) {
    this.textures.colorRamp = this.getColorRamp(defaultRampColors);
  }

  getScreenMesh() {
    const particleCount = this.numParticles; // 粒子数量

    const geometry = new THREE.BufferGeometry();
    const segmentCount = this.numParticles * TRAIL_LENGTH;
    const positionArray = new Float32Array(segmentCount * 3); // 每个点3坐标
    const a_index = new Float32Array(segmentCount);
    const a_opacity = new Float32Array(segmentCount);
    const a_trailIndex = new Float32Array(segmentCount);

    for (let i = 0; i < particleCount; i++) {
      for (let j = 0; j < TRAIL_LENGTH; j++) {
        const idx = i * TRAIL_LENGTH + j;
        a_index[idx] = i;
        a_trailIndex[idx] = j;
        a_opacity[idx] = 1.0;
      }
    }

    geometry.setAttribute("alpha", new THREE.BufferAttribute(a_opacity, 1));

    // 初始化位置（仅用于构建 geometry，实际位置来自 shader）
    for (let i = 0; i < positionArray.length; i += 3) {
      const x = THREE.MathUtils.lerp(
        this.options.minpoint.x,
        this.options.maxpoint.x,
        Math.random()
      );
      const y = THREE.MathUtils.lerp(
        this.options.minpoint.y,
        this.options.maxpoint.y,
        Math.random()
      );
      const z = 0;

      positionArray[i] = x;
      positionArray[i + 1] = y;
      positionArray[i + 2] = z;
    }

    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positionArray, 3)
    );
    const material = new THREE.ShaderMaterial({
      vertexShader: meshVert,
      fragmentShader: meshFrag,
      uniforms: {
        u_positionTextures: { value: this.trailTexture },
        u_textureSize: { value: this.particleStateResolution },
        u_wind: { value: this.textures.windtexture },
        u_particles_size: {
          value: this.options.size
        },
        u_color_ramp: { value: this.textures.colorRamp },
        u_wind_min: {
          value: new THREE.Vector2(this.windData.uMin, this.windData.vMin) //new THREE.Vector3(this.windData.umin, this.windData.vmin)
        },
        u_time: {
          value: 1
        },
        u_wind_max: {
          value: new THREE.Vector2(this.windData.uMax, this.windData.vMax)
        },
        u_xmax: {
          value: this.options.maxpoint.x
        },
        u_xmin: {
          value: this.options.minpoint.x
        },
        u_ymax: {
          value: this.options.maxpoint.y
        },
        u_ymin: {
          value: this.options.minpoint.y
        },
        u_height: {
          value: this.options.height
        },
        u_num_lat: { value: this.windData.NumLatitude },
        u_num_lon: { value: this.windData.NumLongitude },
        u_num_alt: { value: this.windData.NumAltitude },
        hue: { value: 0.0 }, // 色相
        saturation: { value: 1.0 }, // 饱和度
        brightness: { value: 1.0 } // 亮度
        // u_range_max: {
        //   value: new THREE.Vector3(this.range[0], this.range[1], this.range[2])
        // },
        // u_range_min: {
        //   value: new THREE.Vector3(this.range[3], this.range[4], this.range[5])
        // }
      },
      transparent: true,
      depthTest: false,
      blending: THREE.NormalBlending
    });

    return new THREE.Points(geometry, material);
  }

  createTrailTextureArray(length) {
    return Array.from({ length }, () => {
      return {
        data: this.particleStateTexture0.image.data,
        width: this.particleStateTexture0.image.width,
        height: this.particleStateTexture0.image.height
      };
    });
  }

  updateParticles(renderer) {
    this.targetScene.clear();
    if (this.updateMesh) {
      this.updateMesh.material.uniforms.u_wind.value =
        this.textures.windtexture;
      this.updateMesh.material.uniforms.u_particles.value =
        this.particleStateTexture0;
      this.updateMesh.material.uniforms.u_wind_res.value = new THREE.Vector2(
        this.windData.width,
        this.windData.height
      );
      this.updateMesh.material.uniforms.u_wind_min.value = new THREE.Vector2(
        this.windData.uMin,
        this.windData.vMin
      );
      this.updateMesh.material.uniforms.u_wind_max.value = new THREE.Vector2(
        this.windData.uMax,
        this.windData.vMax
      );
      this.updateMesh.material.uniforms.u_rand_seed.value = Math.random();
      this.updateMesh.material.uniforms.u_speed_factor.value =
        this.options.speedFactor;
      this.updateMesh.material.uniforms.u_drop_rate.value =
        this.options.dropRate;
      this.updateMesh.material.uniforms.u_drop_rate_bump.value =
        this.options.dropRateBump;
      // this.updateMesh.material.uniforms.u_range_max.value = new THREE.Vector3(
      //   this.range[0],
      //   this.range[1],
      //   this.range[2]
      // );
      // this.updateMesh.material.uniforms.u_range_min.value = new THREE.Vector3(
      //   this.range[3],
      //   this.range[4],
      //   this.range[5]
      // );
    } else {
      const geometry = new THREE.BufferGeometry();
      // 创建位置属性并添加到几何体
      geometry.setAttribute(
        "a_pos",
        new THREE.BufferAttribute(this.quadBuffer, 2)
      );
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(
          new Float32Array([
            1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0
          ]),
          3
        )
      );
      const uniforms = {
        u_wind: { value: this.textures.windtexture },
        u_particles: {
          value: this.particleStateTexture0
        },
        u_particles_res: {
          value: this.particleStateResolution
        },
        u_rand_seed: { value: Math.random() },
        u_wind_min: {
          value: new THREE.Vector2(this.windData.uMin, this.windData.vMin)
        },
        u_wind_res: {
          value: new THREE.Vector2(this.windData.width, this.windData.height)
        },
        u_wind_max: {
          value: new THREE.Vector2(this.windData.uMax, this.windData.vMax)
        },
        u_speed_factor: { value: this.options.speedFactor },
        u_drop_rate: { value: this.options.dropRate },
        u_drop_rate_bump: { value: this.options.dropRateBump },
        u_num_lat: { value: this.windData.NumLatitude },
        u_num_lon: { value: this.windData.NumLongitude },
        u_num_alt: { value: this.windData.NumAltitude }
        // u_range_max: {
        //   value: new THREE.Vector3(this.range[0], this.range[1], this.range[2])
        // },
        // u_range_min: {
        //   value: new THREE.Vector3(this.range[3], this.range[4], this.range[5])
        // }
      };

      const material = new THREE.ShaderMaterial({
        uniforms: uniforms,
        vertexShader: quadRTVert,
        fragmentShader: updateFrag,
        side: THREE.DoubleSide // 双面渲染
      });
      this.updateMesh = new THREE.Mesh(geometry, material);
    }

    const originRenderTarget = renderer.getRenderTarget();
    this.targetScene.add(this.updateMesh);

    renderer.setRenderTarget(this.currentParticalTarget);
    renderer.clear();
    renderer.render(this.targetScene, this.particleCamera);
    this.particleStateTexture0 = this.currentParticalTarget.texture;
    const temp = this.currentParticalTarget;
    this.currentParticalTarget = this.nextParticalTarget;
    this.nextParticalTarget = temp;
    renderer.setRenderTarget(originRenderTarget);
  }

  getColorRamp(colors) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 256;
    canvas.height = 1;
    const gradient = ctx.createLinearGradient(0, 0, 256, 0);
    for (const stop in colors) {
      gradient.addColorStop(+stop, colors[stop]);
    }

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 1);
    return new THREE.CanvasTexture(canvas);
  }

  addPlane() {
    // 输入最大最小经纬度
    const minLon = this.options.minpoint.x,
      minLat = this.options.minpoint.y;
    const maxLon = this.options.maxpoint.x,
      maxLat = this.options.maxpoint.y;
    const planeheight = this.options.height * 0.9;
    // 顶点坐标（两个三角形构成一个矩形）
    const vertices = new Float32Array([
      minLon,
      minLat,
      planeheight,
      minLon,
      maxLat,
      planeheight,
      maxLon,
      maxLat,
      planeheight,

      maxLon,
      maxLat,
      planeheight,
      maxLon,
      minLat,
      planeheight,
      minLon,
      minLat,
      planeheight
    ]);

    // UV 坐标（用于贴图/渐变）
    const uvs = new Float32Array([
      0, 0, 0, 1, 1, 1,

      1, 1, 1, 0, 0, 0
    ]);

    // 创建 BufferGeometry
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

    // 顶点着色器
    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    // 片元着色器
    const fragmentShader = planefrag;

    const uniforms = {
      u_wind: { value: this.textures.windtexture },
      u_wind_min: {
        value: new THREE.Vector2(this.windData.uMin, this.windData.vMin)
      },
      u_wind_max: {
        value: new THREE.Vector2(this.windData.uMax, this.windData.vMax)
      },
      u_color_ramp: { value: this.textures.colorRamp },
      u_wind_res: {
        value: new THREE.Vector2(this.windData.width, this.windData.height)
      }
    };
    // 创建 ShaderMaterial
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: uniforms
    });

    // 创建 Mesh
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
  }

  addGrid() {
    // 输入最大最小经纬度
    const minLon = this.options.minpoint.x,
      minLat = this.options.minpoint.y;
    const maxLon = this.options.maxpoint.x,
      maxLat = this.options.maxpoint.y;
    const planeheight = this.options.height * 0.95;
    // 顶点坐标（两个三角形构成一个矩形）
    const vertices = new Float32Array([
      minLon,
      minLat,
      planeheight,
      minLon,
      maxLat,
      planeheight,
      maxLon,
      maxLat,
      planeheight,

      maxLon,
      maxLat,
      planeheight,
      maxLon,
      minLat,
      planeheight,
      minLon,
      minLat,
      planeheight
    ]);

    // UV 坐标（用于贴图/渐变）
    const uvs = new Float32Array([
      0, 0, 0, 1, 1, 1,

      1, 1, 1, 0, 0, 0
    ]);

    // 创建 BufferGeometry
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

    // 顶点着色器
    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    // 片元着色器
    const fragmentShader = gridfrag;

    const uniforms = {
      u_wind: { value: this.textures.windtexture },
      u_wind_min: {
        value: new THREE.Vector2(this.windData.uMin, this.windData.vMin)
      },
      u_wind_max: {
        value: new THREE.Vector2(this.windData.uMax, this.windData.vMax)
      },
      u_color_ramp: { value: this.textures.colorRamp },
      u_wind_res: {
        value: new THREE.Vector2(this.windData.width, this.windData.height)
      },
      u_grid_line_width: {
        value: 0.05
      }
    };
    // 创建 ShaderMaterial
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: uniforms
    });

    // 创建 Mesh
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
  }
}
