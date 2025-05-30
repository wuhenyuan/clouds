import "../styles.css"; // Import the CSS file

import {
  EffectMaterial,
  EffectComposer,
  EffectPass,
  NormalPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  LUT3DEffect,
  DepthPass
} from "postprocessing";
import {
  HalfFloatType,
  NoToneMapping,
  NoColorSpace,
  LinearMipMapLinearFilter,
  LinearFilter,
  RepeatWrapping,
  RedFormat,
  Mesh,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector2,
  Vector3,
  Matrix4,
  WebGLRenderer,
  TextureLoader,
  Texture,
  BoxGeometry,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Group,
  AxesHelper,
  Box3,
  AmbientLight,
  CameraHelper,
  MeshStandardMaterial,
  EquirectangularReflectionMapping
} from "three";
import { Globe } from "../globe";
import {
  AerialPerspectiveEffect,
  PrecomputedTexturesLoader,
  SkyMaterial,
  SunDirectionalLight,
  SkyLightProbe
} from "@takram/three-atmosphere";
import {
  DitheringEffect,
  LensFlareEffect,
  createHaldLookupTexture
} from "@takram/three-geospatial-effects";
import {
  getMoonDirectionECI,
  getSunDirectionECI,
  getECIToECEFRotationMatrix
} from "../utils/celestialDirections";
import {
  createData3DTextureLoaderClass,
  Geodetic,
  PointOfView,
  parseUint8Array,
  radians,
  STBNLoader,
  Ellipsoid
} from "@takram/three-geospatial";
import {
  CLOUD_SHAPE_DETAIL_TEXTURE_SIZE,
  CLOUD_SHAPE_TEXTURE_SIZE,
  CloudsEffect
} from "@takram/three-clouds";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { OrbitControls } from "three-stdlib";
import { GUI } from "three/examples/jsm/libs/lil-gui.module.min";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";
import { WindVolume } from "../windVolume/volume";
import { CuttingEditor } from "../windVolume/cuttingEditor/cuttingEditor";
import WindFlow from "../wind/wind2dreal/index";

let globe: Globe;
let renderer: WebGLRenderer;
let camera: PerspectiveCamera;
let scene: Scene;
let skyMaterial: SkyMaterial;
let aerialPerspective: AerialPerspectiveEffect;
let composer: EffectComposer;
let lutTexture: Texture;
let lutEffect: LUT3DEffect;
let clouds: CloudsEffect;
let sunLight: SunDirectionalLight;

const sunDirection = new Vector3();
const moonDirection = new Vector3();
const rotationMatrix = new Matrix4();

const matrixScratch = new Matrix4();

let eastNorthUpFrameGroup: Group;
let controls: OrbitControls;
let toneMappingEffect: ToneMappingEffect;
let cloudsEffectPass: EffectPass;
let aerialPerspectiveEffectPass: EffectPass;
let lensFlareEffect: LensFlareEffect;
let lensFlareEffectPass: EffectPass;
let skyLight: SkyLightProbe;

const params = {
  CutEditor: {
    editor: false,
    clear: false
  },
  ToneMapping: {
    toneMappingMode: `ACES_FILMIC`,
    toneMappingExposure: 5
  },
  Location: {
    longitude: 0,
    latitude: 67,
    altitude: 0
  },
  Effects: {
    lensflare: true
  },
  LocalDate: {
    dayOfYear: 190,
    timeOfDay: 8.5,
    speed: -0.1,
    enabledAnimation: false
  },
  Atmsphere: {
    correctAltitude: true,
    photometric: true
  },
  AerialPerspective: {
    enabled: true,
    transmittance: true,
    inscatter: true,
    cameraNear: 200,
    cameraFar: 20000
  },
  Light: {
    skyLightIntensity: 1,
    sunLightIntensity: 0.6,
    ambientLightIntensity: 0.1
  },
  BaseMap: {
    intensity: 0.6
  },
  LensFlareEffect: {
    enabled: true,
    intensity: 0.1,
    thresholdLevel: 1,
    thresholdRange: 1
  },
  Clouds: {
    enabled: true,
    coverage: 0.3,
    qualityPreset: `high`,
    animate: false,
    velocityX: 0.001,
    velocityY: 0
  },
  Rendering: {
    resolutionScale: 1,
    temporalUpscale: true,
    lightShafts: true,
    shapeDetail: true,
    turbulence: true,
    haze: true
  },
  Scattering: {
    scatteringCoefficient: 1,
    absorptionCoefficient: 0,
    scatterAnisotropy1: 0.7,
    scatterAnisotropy2: -0.2,
    scatterAnisotropyMix: 0.5,
    skyIrradianceScale: 1,
    groundIrradianceScale: 1,
    powderScale: 0.8,
    powderExponent: 150
  },
  WeatherAndShape: {
    localWeatherRepeat: 100,
    localWeatherOffset: {
      x: 0,
      y: 0
    },
    "shapeRepeat-1e4": 3,
    shapeOffset: { x: 0, y: 0, z: 0 },
    "shapeDetailRepeat-1e3": 6,
    shapeDetailOffset: { x: 0, y: 0, z: 0 },
    turbulenceRepeat: 20,
    turbulenceDisplacement: 350
  },
  CascadedShadow: {
    cascadeCount: 3,
    mapSize: 512,
    splitMode: `practical`,
    splitLambda: 0.6
  },
  AdvancedClouds: {
    multiScatteringOctaves: 8,
    accurateSunSkyIrradiance: true,
    accuratePhaseFunction: false,
    maxIterationCount: 500,
    minStepSize: 50,
    maxStepSize: 1000,
    maxRayDistance: 200000,
    perspectiveStepScale: 1.01,
    "minDensity-log10": -5.0,
    "minExtinction-log10": -5.0,
    "minTransmittance-log10": -2.0,
    maxIterationCountToSun: 2,
    maxIterationCountToGround: 3,
    maxShadowLengthIterationCount: 500,
    minShadowLengthStepSize: 50,
    maxShadowLengthRayDistance: 200000,
    "hazeDensityScale-log10": -4.52,
    "hazeExponent-log10": -3.0
  },
  AdvancedShadow: {
    temporalPass: true,
    temporalJitter: true,
    maxIterationCount: 50,
    minStepSize: 100,
    maxStepSize: 1000,
    "minDensity-log10": -3.76,
    "minExtinction-log10": -5.0,
    "minTransmittance-log10": -4.0,
    opticalDepthTailScale: 2.0
  },
  CloudLayers: [
    {
      channel: "r",
      altitude: 750,
      height: 650,
      densityScale: 0.2,
      shapeAmount: 1,
      shapeDetailAmount: 1,
      weatherExponent: 1,
      shapeAlteringBias: 0.35,
      coverageFilterWidth: 0.6,
      shadow: true
    },
    {
      channel: "g",
      altitude: 1000,
      height: 1200,
      densityScale: 0.2,
      shapeAmount: 1,
      shapeDetailAmount: 1,
      weatherExponent: 1,
      shapeAlteringBias: 0.35,
      coverageFilterWidth: 0.6,
      shadow: true
    },
    {
      channel: "b",
      altitude: 7500,
      height: 500,
      densityScale: 0,
      shapeAmount: 0.4,
      shapeDetailAmount: 0,
      weatherExponent: 1,
      shapeAlteringBias: 0.35,
      coverageFilterWidth: 0.5,
      shadow: false
    },
    {
      channel: "a",
      altitude: 0,
      height: 0,
      densityScale: 0.2,
      shapeAmount: 1,
      shapeDetailAmount: 1,
      weatherExponent: 1,
      shapeAlteringBias: 0.35,
      coverageFilterWidth: 0.6,
      shadow: false
    }
  ]
};

// MARK: Global variables
let epoch, offset;
let volumeScene = new Scene();
let volumeCamera;
let cutEditor: CuttingEditor;

// Tokyo time 9:00AM
let referenceDate = new Date("2024-03-01T09:00:00+09:00");

function init(): void {
  // scene
  scene = new Scene();

  // renderer
  renderer = new WebGLRenderer({
    powerPreference: "high-performance",
    antialias: true,
    stencil: false,
    depth: true,
    logarithmicDepthBuffer: false
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = NoToneMapping;
  renderer.toneMappingExposure = 10;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const container = document.getElementById("container");
  if (container) {
    container.appendChild(renderer.domElement);
  }

  // camera
  const aspect = window.innerWidth / window.innerHeight;
  camera = new PerspectiveCamera(75, aspect, 30, 1e6);

  // --- New setup using geospatial coordinates ---
  const longitude = 139.7671; // degrees (Tokyo)
  const latitude = 35.6812; // degrees
  const heading = 180; // degrees
  const pitch = -10; // degrees
  const distance = 3000; // meters

  // Calculate the center point on the globe in ECEF coordinates
  const centerECEF = new Geodetic(
    radians(longitude),
    radians(latitude)
  ).toECEF(); // Converts lon/lat to a Vector3 position

  [epoch, offset] =
    longitude !== null
      ? [Date.UTC(2025, 0, 1, 0, 0, 0, 0), longitude / 15]
      : [+new Date(2025, 0, 1, 0, 0, 0, 0), 0];

  // Calculate camera position and orientation based on the point of view
  new PointOfView(distance, radians(heading), radians(pitch)).decompose(
    centerECEF, // The point to look towards (target)
    camera.position, // Vector3 to store the calculated camera position
    camera.quaternion // Quaternion to store the calculated camera orientation
  );

  // Ensure the camera's up vector is set correctly (usually Y-up for camera space)
  // The .decompose method should handle this via the quaternion,
  // but explicitly setting it can prevent issues if the camera was previously manipulated.
  // camera.up.set(0, 1, 0);
  camera.up.copy(Ellipsoid.WGS84.getSurfaceNormal(centerECEF));

  // Update projection matrix if aspect ratio changed
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  controls = new OrbitControls(camera, container); // 创建轨道控制
  // controls.enableDamping = true // 启用阻尼效果
  // controls.minDistance = 1e3 // 最小距离
  controls.target.copy(centerECEF);
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI / 2.2;
  controls.screenSpacePanning = false;

  // Create the sky
  skyMaterial = new SkyMaterial();
  const sky = new Mesh(new PlaneGeometry(2, 2), skyMaterial);
  sky.frustumCulled = false;
  scene.add(sky);

  sunLight = new SunDirectionalLight({ distance: 6000 });
  sunLight.intensity = 2;
  sunLight.target.position.copy(centerECEF);
  sunLight.target.position.y += 1000;
  const d = 3000;
  sunLight.castShadow = true;
  sunLight.shadow.intensity = 1.2;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 10000;
  sunLight.shadow.mapSize.width = 8192;
  sunLight.shadow.mapSize.height = 8192;
  // sunLight.shadow.bias = -0.000001;
  sunLight.shadow.bias = 0.00001;
  scene.add(sunLight);
  scene.add(sunLight.target);

  var h = new CameraHelper(sunLight.shadow.camera);
  // scene.add(h)

  skyLight = new SkyLightProbe();
  skyLight.name = `SkyLightProbe`;
  // scene.add(skyLight) // 将天空光探头添加到场景

  scene.add(new AmbientLight(0xffffff, 0.5));

  // globe = new Globe(scene, camera, renderer, /* disableControls= */ true);
  // scene.add(globe.tiles.group);

  const box = new Mesh(
    new BoxGeometry(100, 200, 300),
    new MeshStandardMaterial()
  );
  box.receiveShadow = true;
  box.castShadow = true;
  // const box = new Mesh(new BoxGeometry(100,200, 300), new MeshBasicMaterial());
  // scene.add(box);
  // box.position.copy(centerECEF);

  eastNorthUpFrameGroup = new Group();
  eastNorthUpFrameGroup.add(new AxesHelper(10000));
  // 获取该位置处的东北天坐标系变换矩阵
  const matrix = Ellipsoid.WGS84.getEastNorthUpFrame(centerECEF, matrixScratch);
  // 将变换矩阵分解为位置、旋转和缩放，并应用到当前Group对象
  matrix.decompose(
    eastNorthUpFrameGroup.position,
    eastNorthUpFrameGroup.quaternion,
    eastNorthUpFrameGroup.scale
  );
  // eastNorthUpFrameGroup.add(box);
  scene.add(eastNorthUpFrameGroup);

  // 添加风的粒子

  fetch("./data/wind/1680.json")
    .then(response => response.json())
    .then(data => {
      // 处理风场数据
      const windData = WindFlow.handleWindData(data);

      const maxpoint = {
        x: -1200,
        y: -400
      };
      const minpoint = {
        x: -1800,
        y: -1000
      };
      // 创建风场对象
      const windFlow = new WindFlow({
        windData: windData,
        numParticles: 20000,
        quality: "pro",
        fadeOpacity: 0.972,
        speedFactor: 0.55,
        dropRate: 0.006,
        maxpoint,
        minpoint,
        height: 120,
        dropRateBump: 0,
        size: 1.5,

        defaultRampColors: {
          0.0: "#3288bd",
          0.1: "#66c2a5",
          0.2: "#abdda4",
          0.3: "#e6f598",
          0.4: "#fee08b",
          0.5: "#fdae61",
          0.6: "#f46d43",
          1.0: "#d53e4f"
        }
      });

      window.windFlow = windFlow;
      const gui = new GUI();
      gui.add(windFlow, "numParticles", 1024, 20000);
      gui.add(windFlow, "fadeOpacity", 0.96, 0.999).step(0.001).updateDisplay();
      gui.add(windFlow, "speedFactor", 0.55, 1.0);
      gui.add(windFlow, "dropRate", 0, 0.1);
      gui.add(windFlow, "size", 0, 10);
      gui.add(windFlow, "dropRateBump", 0, 0.2);
      // gui.add(windFlow, "quality", ["pro", "high", "medium", "low"]);

      const toneParams = {
        hue: 0,
        saturation: 1,
        brightness: 1
      }

      gui.add(toneParams, "hue", -1, 1).onChange(value => {
        windFlow.children[0].material.uniforms.hue.value = value;
      });
      gui.add(toneParams, "saturation", -10, 10).onChange(value => {
        windFlow.children[0].material.uniforms.saturation.value = value;
      });
      gui.add(toneParams, "brightness", -10, 10).onChange(value => {
        windFlow.children[0].material.uniforms.brightness.value = value;
      });


      eastNorthUpFrameGroup.add(windFlow);

      console.log("风场数据加载完成");
    })
    .catch(error => {
      console.error("获取风场数据失败:", error);
    });

  // const imgUrls = ["./data/wind/img/wind_field_tile_00.png"];

  // //获取风场数据;
  // fetch("./data/wind/wind3d.json")
  //   .then(response => response.json())
  //   .then(data => {
  //     // 处理风场数据
  //     const windData = data;
  //     const promises = imgUrls.map(url => {
  //       return new Promise((resolve, reject) => {
  //         const img = new Image();
  //         img.crossOrigin = "anonymous"; // 如果有跨域需求
  //         img.onload = () => resolve(img);
  //         img.onerror = reject;
  //         img.src = url;
  //       });
  //     });

  //     Promise.all(promises).then(result => {
  //       // const buffer = new Uint8Array(arraybuffer);
  //       // const datatexture = createWindTextureFromData(
  //       //   buffer,
  //       //   data.NumLatitude * data.NumLongitude,
  //       //   data.NumAltitude
  //       // );
  //       windData.image = result;
  //       const maxpoint = {
  //         x: 0,
  //         y: 0
  //       };
  //       const minpoint = {
  //         x: -2000,
  //         y: -2000
  //       };
  //       // 创建风场对象
  //       const windFlow = new WindFlow({
  //         windData: windData,
  //         numParticles: 20000,
  //         quality: "high",
  //         fadeOpacity: 0.996,
  //         speedFactor: 0.05,
  //         dropRate: 0.03,
  //         dropRateBump: 0.001,
  //         maxpoint,
  //         minpoint,
  //         size: 1.5,
  //         // range: [
  //         //   114.54058964, 38.03557352, 1000, 114.51157411, 38.02147446, 0
  //         // ],
  //         range: [119.9, 42.7, 1000, 113.4, 35.975, 0],
  //         defaultRampColors: {
  //           0.0: "#3288bd",
  //           0.1: "#66c2a5",
  //           0.2: "#abdda4",
  //           0.3: "#e6f598",
  //           0.4: "#fee08b",
  //           0.5: "#fdae61",
  //           0.6: "#f46d43",
  //           1.0: "#d53e4f"
  //         }
  //       });

  //       window.windFlow = windFlow;
  //       const gui = new GUI();
  //       gui.add(windFlow, "numParticles", 1024, 40000);
  //       gui
  //         .add(windFlow, "fadeOpacity", 0.96, 0.999)
  //         .step(0.001)
  //         .updateDisplay();
  //       gui.add(windFlow, "speedFactor", 0.05, 1.0);
  //       gui.add(windFlow, "dropRate", 0, 0.1);
  //       gui.add(windFlow, "size", 1, 5);
  //       gui.add(windFlow, "dropRateBump", 0, 0.2);
  //       // gui.add(windFlow, "quality", ["pro", "high", "medium", "low"]);
  //       scene.add(windFlow);

  //       console.log("风场数据加载完成");
  //     });
  //   })
  //   .catch(error => {
  //     console.error("获取风场数据失败:", error);
  //   });

  // const ground = new Mesh(new PlaneGeometry(1000000, 1000000), new MeshBasicMaterial({
  const ground = new Mesh(
    new PlaneGeometry(1000000, 1000000),
    new MeshStandardMaterial({
      color: "#565656"
    })
  );
  ground.receiveShadow = true;
  ground.castShadow = true;
  ground.position.z = 90;
  eastNorthUpFrameGroup.add(ground);

  // new GLTFLoader().load('models/low_poly_city.glb', (gltf) => {
  // new GLTFLoader().load('models/bb (1).glb', (gltf) => {
  // new GLTFLoader().load('models/building.glb', (gltf) => {
  // const DRACO_LOADER = new DRACOLoader().setDecoderPath(
  //     `/draco/`
  // );
  // DRACO_LOADER.setDecoderConfig({ type: 'js' });
  // DRACO_LOADER.preload();

  // new GLTFLoader().load('models/不如动漫带ao.glb', (gltf) => {
  new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .load("models/11_-v1.glb", gltf => {
      // new GLTFLoader().setDRACOLoader(DRACO_LOADER).load('models/b11.glb', (gltf) => {
      // new GLTFLoader().setDRACOLoader(DRACO_LOADER).load('models/b (1).glb', (gltf) => {
      // new GLTFLoader().load('models/b (1).glb', (gltf) => {
      //   gltf.scene.rotateX(Math.PI / 2);
      gltf.scene.scale.setScalar(10);
      gltf.scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(gltf.scene);
      const center = box.getCenter(new Vector3()).setZ(0);
      center.z = box.min.z;

      gltf.scene.position.sub(center);
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(el => {
        el.castShadow = true;
        el.receiveShadow = true;
        // if (el.material) {
        //   const tempMaterial = el.material;
        //   el.material = new MeshBasicMaterial();
        //   el.material.color.copy(tempMaterial.color);
        //   el.material.map = tempMaterial.map;
        //   el.material.aoMap = tempMaterial.aoMap;
        // }
      });

      // gltf.scene.position.z = -5;
      eastNorthUpFrameGroup.add(gltf.scene);
    });

  const hdrEquirect = new RGBELoader()
    .setPath("hdr/")
    .load("portland_landing_pad_4k.hdr", () => {
      hdrEquirect.mapping = EquirectangularReflectionMapping;
      scene.environment = hdrEquirect;
      scene.envMapIntensity = 0.1;

      new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .load("models/市民中心.glb", gltf => {
          gltf.scene.scale.setScalar(0.1);
          gltf.scene.rotateX(Math.PI / 2);
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.position.set(-1503.883447265625, -788.2773376464844, 91);
          gltf.scene.scale.setScalar(0.13);
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(el => {
            el.castShadow = true;
            el.receiveShadow = true;
            if (el.material) {
              el.material.envMap = hdrEquirect;
              // v.material = new THREE.MeshStandardMaterial({
              //   map: v.material.map,
              //   envMap: this.viewer.mainRnderer.hdrEquirect,
              //    roughness: 0.5,
              //    metalness: 0.0
              //   });
              el.material.transparent = false;
              if (el.name === "szsm0188001") {
                el.material.map = null;
                el.material.color.setScalar(0.25);
              } else {
                // el.material.transparent = false;
                // v.material.color.setScalar(0.1);
              }
              el.material.envMapIntensity = 0.5;
            }
          });

          eastNorthUpFrameGroup.add(gltf.scene);
        });
    });
  //

  // Demonstrates forward lighting here. For deferred lighting, set
  // sunIrradiance and skyIrradiance to true, remove SkyLightProbe and
  // SunDirectionalLight, and provide a normal buffer to
  // AerialPerspectiveEffect.
  aerialPerspective = new AerialPerspectiveEffect(camera, {
    correctGeometricError: true,
    correctAltitude: true,
    inscatter: true,
    photometric: true,
    skyIrradiance: true,
    sunIrradiance: true,
    transmittance: true,
    irradianceScale: 2 / Math.PI,
    sky: true,
    sun: true,
    moon: true
  });

  clouds = new CloudsEffect(camera);
  clouds.coverage = 0.3;
  clouds.localWeatherVelocity.set(0.001, 0);
  clouds.shadow.farScale = 0.25;
  clouds.shadow.maxFar = 1e5;
  clouds.shadow.cascadeCount = 2;
  clouds.shadow.mapSize.set(512, 512);
  clouds.shadow.splitMode = "practical";
  clouds.shadow.splitLambda = 0.71;

  // Add event listener with proper type
  clouds.events.addEventListener("change", event => {
    if (event.property !== undefined) {
      onCloudsChange(event.property);
    }
  });

  // Load precomputed textures.
  const basePath = import.meta.env.BASE_URL || "/";
  new PrecomputedTexturesLoader()
    .setTypeFromRenderer(renderer)
    .load(basePath + "assets/atmosphere", onPrecomputedTexturesLoad);

  // Load textures for the clouds.
  new TextureLoader().load(
    basePath + "assets/clouds/local_weather.png",
    onLocalWeatherLoad
  );
  new (createData3DTextureLoaderClass(parseUint8Array, {
    width: CLOUD_SHAPE_TEXTURE_SIZE,
    height: CLOUD_SHAPE_TEXTURE_SIZE,
    depth: CLOUD_SHAPE_TEXTURE_SIZE
  }))().load(basePath + "assets/clouds/shape.bin", onShapeLoad);
  new (createData3DTextureLoaderClass(parseUint8Array, {
    width: CLOUD_SHAPE_DETAIL_TEXTURE_SIZE,
    height: CLOUD_SHAPE_DETAIL_TEXTURE_SIZE,
    depth: CLOUD_SHAPE_DETAIL_TEXTURE_SIZE
  }))().load(basePath + "assets/clouds/shape_detail.bin", onShapeDetailLoad);
  new TextureLoader().load(
    basePath + "assets/clouds/turbulence.png",
    onTurbulenceLoad
  );
  new STBNLoader().load(basePath + "assets/core/stbn.bin", onSTBNLoad);

  // --------------------------------
  //  Color Grading is not working
  // --------------------------------
  // Load the LUT texture for color grading
  const textureLoader = new TextureLoader();
  // You can change the LUT file path to any of your available LUTs
  const lutPath = basePath + "assets/clut/Fuji/Fuji 160C 1 -.png";
  textureLoader.load(lutPath, texture => {
    lutTexture = createHaldLookupTexture(texture);
    lutEffect = new LUT3DEffect(lutTexture);
    if (composer) {
      // composer.addPass(new EffectPass(camera, lutEffect));
    }
  });

  // #region MARK:WindVolume
  volumeCamera = new Proxy(camera, {});

  const volumeGroup = new Group();
  matrix.decompose(
    volumeGroup.position,
    volumeGroup.quaternion,
    volumeGroup.scale
  );
  volumeScene.add(volumeGroup);

  const volumeBox = new WindVolume();
  volumeBox.scale.setScalar(500);
  volumeBox.loadVolumeDataFromUrl("assets/winddata/power.bin", 261, 270, 300);
  volumeGroup.add(volumeBox);

  volumeBox.position.copy({
    x: -1700,
    y: -800,
    z: 100
  });
  volumeBox.scale.copy({
    x: 200,
    y: 200,
    z: -100
  });

  const depthPass = new DepthPass(scene, volumeCamera);
  volumeBox.volumeMaterial.uniforms.depthMap.value = depthPass.texture;

  volumeBox.volumeMaterial.uniforms.density.value = 10;
  volumeBox.volumeMaterial.uniforms.start.value = 0;

  cutEditor = new CuttingEditor(camera, renderer);
  volumeBox.add(cutEditor);

  Object.assign(window, {
    volumeBox
  });
  // #endregion

  // Use floating-point render buffer, as radiance/luminance is stored here.
  // composer = new EffectComposer(renderer);
  composer = new EffectComposer(renderer, {
    frameBufferType: HalfFloatType,
    multisampling: 8
  });
  const normalPass = new NormalPass(scene, camera);
  aerialPerspective.normalBuffer = normalPass.texture;

  cloudsEffectPass = new EffectPass(camera, clouds);
  aerialPerspectiveEffectPass = new EffectPass(camera, aerialPerspective);

  toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.AGX });

  lensFlareEffect = new LensFlareEffect();
  lensFlareEffectPass = new EffectPass(camera, lensFlareEffect);
  lensFlareEffect.intensity = 0.1;
  lensFlareEffect.thresholdLevel = 1;

  // MARK: Add passes
  composer.addPass(depthPass);

  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(normalPass);
  // composer.addPass(new EffectPass(camera, clouds, aerialPerspective));
  composer.addPass(cloudsEffectPass);
  composer.addPass(aerialPerspectiveEffectPass);
  composer.addPass(lensFlareEffectPass);
  composer.addPass(new EffectPass(camera, toneMappingEffect));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  composer.addPass(new EffectPass(camera, new DitheringEffect()));

  window.addEventListener("resize", onWindowResize);

  Object.assign(window, { scene, box, camera, renderer, Box3, composer });
}

// Use a simpler approach with just the property name
function onCloudsChange(property: string): void {
  switch (property) {
    case "atmosphereOverlay":
      aerialPerspective.overlay = clouds.atmosphereOverlay;
      break;
    case "atmosphereShadow":
      aerialPerspective.shadow = clouds.atmosphereShadow;
      break;
    case "atmosphereShadowLength":
      aerialPerspective.shadowLength = clouds.atmosphereShadowLength;
      break;
  }
}

function onLocalWeatherLoad(texture: Texture): void {
  texture.minFilter = LinearMipMapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  clouds.localWeatherTexture = texture;
}

function onShapeLoad(texture: any): void {
  texture.format = RedFormat;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  clouds.shapeTexture = texture;
}

function onShapeDetailLoad(texture: any): void {
  texture.format = RedFormat;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  clouds.shapeDetailTexture = texture;
}

function onTurbulenceLoad(texture: Texture): void {
  texture.minFilter = LinearMipMapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  clouds.turbulenceTexture = texture;
}

function onSTBNLoad(texture: any): void {
  aerialPerspective.stbnTexture = texture;
  clouds.stbnTexture = texture;
}

function onPrecomputedTexturesLoad(textures: any): void {
  Object.assign(skyMaterial, textures);
  Object.assign(aerialPerspective, textures);
  Object.assign(clouds, textures);
  sunLight.transmittanceTexture = textures.transmittanceTexture; // 设置阳光透射纹理
  // skyLight.irradianceTexture = textures.irradianceTexture // 设置天空辐射纹理

  initGui();
  renderer.setAnimationLoop(render);
}

function onWindowResize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// MARK: render
function render(): void {
  const date = referenceDate;
  getECIToECEFRotationMatrix(date, rotationMatrix);
  getSunDirectionECI(date, sunDirection).applyMatrix4(rotationMatrix);
  getMoonDirectionECI(date, moonDirection).applyMatrix4(rotationMatrix);

  skyMaterial.sunDirection.copy(sunDirection);
  skyMaterial.moonDirection.copy(moonDirection);

  aerialPerspective.sunDirection.copy(sunDirection);
  aerialPerspective.moonDirection.copy(moonDirection);

  sunLight.sunDirection.copy(sunDirection); // 更新太阳光的方向
  // skyLight.sunDirection.copy(sunDirection) // 更新天空光的方向

  clouds.sunDirection.copy(sunDirection);
  // controls.update();
  // globe.update();
  sunLight.update();
  // skyLight.update() // 更新天空光

  // Update effect materials with current camera settings
  if (composer) {
    composer.passes.forEach(pass => {
      if (pass.fullscreenMaterial instanceof EffectMaterial) {
        pass.fullscreenMaterial.adoptCameraSettings(camera);
      }
    });
    composer.render();
    renderer.render(volumeScene, volumeCamera);
  }

  autoUpdateTimeOfDay();
}

// MARK: GUI
function initGui() {
  const gui = new GUI();
  gui.add(params.CutEditor, "editor").onChange(value => {
    if (value) {
      cutEditor.startEdit();
    } else {
      cutEditor.endEdit();
      window["volumeBox"].volumeMaterial.uniforms.maskMap.value =
        cutEditor.maskTexture;
    }
  });
  gui.add(params.CutEditor, "clear").onChange(value => {
    if (value) {
      cutEditor.clearMask();
      cutEditor.clearDebug();
    }
  });

  const toneMappingFolder = gui.addFolder(`Tone Mapping`);
  const toneMappingMode = Object.keys(ToneMappingMode);

  // Tone Mapping
  toneMappingFolder
    .add(params.ToneMapping, "toneMappingMode")
    .options(toneMappingMode)
    .onChange(value => {
      console.log(value);
      toneMappingEffect.mode = ToneMappingMode[value];
    });

  toneMappingFolder
    .add(params.ToneMapping, "toneMappingExposure", 1, 100)
    .onChange(value => {
      console.log(value);
      renderer.toneMappingExposure = value;
    });

  const atmsphereChange = attr => {
    // this.skyMaterial[attr] = params.Atmsphere[attr];
    // this.sunLight[attr] = params.Atmsphere[attr];
    // this.aerialPerspective[attr] = params.Atmsphere[attr];
    // this.skyLight[attr] = params.Atmsphere[attr];

    aerialPerspective[attr] = params.Atmsphere[attr];
    clouds[attr] = params.Atmsphere[attr];
    sunLight[attr] = params.Atmsphere[attr];
  };
  const atmosphereFolder = gui.addFolder(`Atmsphere`);
  atmosphereFolder.add(params.Atmsphere, "correctAltitude").onChange(() => {
    atmsphereChange("correctAltitude");
  });
  atmosphereFolder.add(params.Atmsphere, "photometric").onChange(() => {
    atmsphereChange("photometric");
  });

  // 空气透视
  const aerialPerspectiveFolder = gui.addFolder(`Aerial Perspective`);
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `enabled`)
    .onChange(value => {
      aerialPerspectiveEffectPass.enabled = value;
    });
  // 透射率
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `transmittance`)
    .onChange(value => {
      aerialPerspective.transmittance = value;
    });
  // 散射率
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `inscatter`)
    .onChange(value => {
      aerialPerspective.inscatter = value;
    });
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `cameraNear`, 1, 100000)
    .onChange(value => {
      aerialPerspectiveEffectPass.fullscreenMaterial.uniforms.cameraNear.value =
        value;

      camera.near = value;
      camera.updateProjectionMatrix();
    });
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `cameraFar`, 1, 100000)
    .onChange(value => {
      aerialPerspectiveEffectPass.fullscreenMaterial.uniforms.cameraFar.value =
        value;
      camera.far = value;
      camera.updateProjectionMatrix();
    });

  toneMappingFolder
    .add(params.ToneMapping, "toneMappingExposure", 1, 100)
    .onChange(value => {
      console.log(value);
      renderer.toneMappingExposure = value;
    });

  const dateFolder = gui.addFolder(`Local Date`);
  // 1~365天
  dateFolder.add(params.LocalDate, "dayOfYear", 1, 365).onChange(dateChange);
  // 0~24时
  dateFolder
    .add(params.LocalDate, "timeOfDay")
    .min(0)
    .max(24)
    .step(0.00001)
    .onChange(dateChange);
  dateFolder.add(params.LocalDate, "speed", -0.5, 0.5);

  dateFolder.add(params.LocalDate, "enabledAnimation").name("动画");

  // 空气透视
  // const aerialPerspectiveFolder = gui.addFolder(`Aerial Perspective`);
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `enabled`)
    .onChange(value => {
      aerialPerspectiveEffectPass.enabled = value;
    });
  // 透射率
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `transmittance`)
    .onChange(value => {
      aerialPerspective.transmittance = value;
    });
  // 散射率
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `inscatter`)
    .onChange(value => {
      aerialPerspective.inscatter = value;
    });
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `cameraNear`, 1, 100000)
    .onChange(value => {
      aerialPerspectiveEffectPass.fullscreenMaterial.uniforms.cameraNear.value =
        value;

      camera.near = value;
      camera.updateProjectionMatrix();
    });
  aerialPerspectiveFolder
    .add(params.AerialPerspective, `cameraFar`, 1, 100000)
    .onChange(value => {
      aerialPerspectiveEffectPass.fullscreenMaterial.uniforms.cameraFar.value =
        value;
      camera.far = value;
      camera.updateProjectionMatrix();
    });

  dateChange();

  // lensFlare
  const lensFlareEffectFolder = gui.addFolder(`LensFlare Effect`);
  lensFlareEffectFolder
    .add(params.LensFlareEffect, "enabled")
    .onChange(value => {
      lensFlareEffectPass.enabled = value;
    });

  lensFlareEffectFolder
    .add(params.LensFlareEffect, "intensity")
    .min(0)
    .max(10)
    .onChange(value => {
      lensFlareEffect.intensity = value;
    });

  lensFlareEffectFolder
    .add(params.LensFlareEffect, "thresholdLevel")
    .min(0)
    .max(10)
    .onChange(value => {
      lensFlareEffect.thresholdLevel = value;
    });

  lensFlareEffectFolder
    .add(params.LensFlareEffect, "thresholdRange")
    .min(0)
    .max(10)
    .onChange(value => {
      lensFlareEffect.thresholdRange = value;
    });

  // clouds
  const cloudsFolder = gui.addFolder(`Clouds`);
  cloudsFolder.add(params.Clouds, "enabled").onChange(value => {
    cloudsEffectPass.enabled = value;
  });
  // 覆盖率
  cloudsFolder
    .add(params.Clouds, "coverage")
    .min(0)
    .max(1)
    .step(0.01)
    .onChange(value => {
      clouds.coverage = value;
    });
  // 质量设置
  cloudsFolder
    .add(params.Clouds, "qualityPreset")
    .options(["low", "medium", "high", "ultra"])
    .onChange(value => {
      clouds.qualityPreset = value;
    });

  function updateVelocity(value) {
    clouds.localWeatherVelocity = params.Clouds.animate
      ? new Vector2(params.Clouds.velocityX, params.Clouds.velocityY)
      : new Vector2();
  }

  // 流速
  cloudsFolder.add(params.Clouds, "animate").onChange(updateVelocity);
  cloudsFolder
    .add(params.Clouds, "velocityX")
    .min(0)
    .max(1)
    .step(0.01)
    .onChange(updateVelocity);
  cloudsFolder
    .add(params.Clouds, "velocityY")
    .min(0)
    .max(1)
    .step(0.01)
    .onChange(updateVelocity);
  updateVelocity();

  // rendering
  const renderingFolder = gui.addFolder(`Rendering`);
  renderingFolder
    .add(params.Rendering, "resolutionScale")
    .options([0.5, 0.75, 1])
    .onChange(value => {
      clouds.resolutionScale = value;
    });
  renderingFolder.add(params.Rendering, "temporalUpscale").onChange(value => {
    clouds.temporalUpscale = value;
  });
  renderingFolder.add(params.Rendering, "lightShafts").onChange(value => {
    clouds.lightShafts = value;
  });
  renderingFolder.add(params.Rendering, "shapeDetail").onChange(value => {
    clouds.shapeDetail = value;
  });
  renderingFolder.add(params.Rendering, "turbulence").onChange(value => {
    clouds.turbulence = value;
  });
  renderingFolder.add(params.Rendering, "haze").onChange(value => {
    clouds.haze = value;
  });

  // rendering
  const scatteringFolder = gui.addFolder(`Scattering`);
  scatteringFolder
    .add(params.Scattering, "scatteringCoefficient")
    .min(0)
    .max(5)
    .onChange(value => {
      clouds.scatteringCoefficient = value;
    });
  scatteringFolder
    .add(params.Scattering, "absorptionCoefficient")
    .min(0)
    .max(5)
    .onChange(value => {
      clouds.absorptionCoefficient = value;
    });
  scatteringFolder
    .add(params.Scattering, "scatterAnisotropy1")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.scatterAnisotropy1 = value;
    });
  scatteringFolder
    .add(params.Scattering, "scatterAnisotropy2")
    .min(-1)
    .max(0)
    .onChange(value => {
      clouds.scatterAnisotropy2 = value;
    });
  scatteringFolder
    .add(params.Scattering, "scatterAnisotropyMix")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.scatterAnisotropyMix = value;
    });
  scatteringFolder
    .add(params.Scattering, "skyIrradianceScale")
    .min(0)
    .max(5)
    .onChange(value => {
      clouds.skyIrradianceScale = value;
    });
  scatteringFolder
    .add(params.Scattering, "groundIrradianceScale")
    .min(0)
    .max(10)
    .onChange(value => {
      clouds.groundIrradianceScale = value;
    });
  scatteringFolder
    .add(params.Scattering, "powderScale")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.powderScale = value;
    });
  scatteringFolder
    .add(params.Scattering, "powderExponent")
    .min(0)
    .max(1000)
    .onChange(value => {
      clouds.powderExponent = value;
    });

  // weatherAndShape
  const weatherAndShapeFolder = gui.addFolder(`Weather And Shape`);
  weatherAndShapeFolder
    .add(params.WeatherAndShape, "localWeatherRepeat")
    .min(1)
    .max(200)
    .step(1)
    .onChange(value => {
      // clouds.localWeatherRepeat = new Vector2().setScalar(value);
      clouds.localWeatherRepeat.x = value;
      clouds.localWeatherRepeat.y = value;
    });
  const localWeatherOffsetFolder =
    weatherAndShapeFolder.addFolder(`localWeatherOffset`);
  localWeatherOffsetFolder
    .add(params.WeatherAndShape.localWeatherOffset, "x")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.localWeatherOffset.x = value;
    });
  localWeatherOffsetFolder
    .add(params.WeatherAndShape.localWeatherOffset, "y")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.localWeatherOffset.y = value;
    });
  weatherAndShapeFolder
    .add(params.WeatherAndShape, "shapeRepeat-1e4")
    .min(1)
    .max(10)
    .onChange(value => {
      clouds.shapeRepeat.setScalar(value * 1e-4);
    });

  const shapeOffsetFolder = weatherAndShapeFolder.addFolder(`shapeOffset`);
  shapeOffsetFolder
    .add(params.WeatherAndShape.shapeOffset, "x")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeOffset.x = value;
    });
  shapeOffsetFolder
    .add(params.WeatherAndShape.shapeOffset, "y")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeOffset.y = value;
    });
  shapeOffsetFolder
    .add(params.WeatherAndShape.shapeOffset, "z")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeOffset.z = value;
    });

  weatherAndShapeFolder
    .add(params.WeatherAndShape, "shapeDetailRepeat-1e3")
    .min(1)
    .max(10)
    .onChange(value => {
      clouds.shapeDetailRepeat.setScalar(value * 1e-3);
    });

  const shapeDetailOffsetFolder =
    weatherAndShapeFolder.addFolder(`shapeDetailOffset`);
  shapeDetailOffsetFolder
    .add(params.WeatherAndShape.shapeDetailOffset, "x")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeDetailOffset.x = value;
    });
  shapeDetailOffsetFolder
    .add(params.WeatherAndShape.shapeDetailOffset, "y")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeDetailOffset.y = value;
    });
  shapeDetailOffsetFolder
    .add(params.WeatherAndShape.shapeDetailOffset, "z")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shapeDetailOffset.z = value;
    });

  weatherAndShapeFolder
    .add(params.WeatherAndShape, "turbulenceRepeat")
    .min(1)
    .max(50)
    .step(1)
    .onChange(value => {
      clouds.turbulenceRepeat.x = value;
      clouds.turbulenceRepeat.y = value;
    });

  weatherAndShapeFolder
    .add(params.WeatherAndShape, "turbulenceDisplacement")
    .min(1)
    .max(1000)
    .onChange(value => {
      clouds.turbulenceDisplacement = value;
    });

  // csm
  const cascadedShadowFolder = gui.addFolder(`Cascaded Shadow`);
  cascadedShadowFolder
    .add(params.CascadedShadow, "cascadeCount")
    .options([1, 2, 3, 4])
    .onChange(value => {
      clouds.shadowMaps.cascadeCount = value;
    });
  cascadedShadowFolder
    .add(params.CascadedShadow, "mapSize")
    .options([256, 512, 1024])
    .onChange(value => {
      clouds.shadowMaps.mapSize.set(value, value);
    });
  cascadedShadowFolder
    .add(params.CascadedShadow, "splitMode")
    .options(["practical", "uniform", "logarithmic"])
    .onChange(value => {
      clouds.shadowMaps.splitMode = value;
    });
  cascadedShadowFolder
    .add(params.CascadedShadow, "splitLambda")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.shadowMaps.splitLambda = value;
    });

  // AdvancedClouds
  const advancedCloudsFolder = gui.addFolder(`Advanced Clouds`);
  advancedCloudsFolder
    .add(params.AdvancedClouds, "multiScatteringOctaves")
    .min(1)
    .max(12)
    .step(1)
    .onChange(value => {
      clouds.clouds.multiScatteringOctaves = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "accurateSunSkyIrradiance")
    .onChange(value => {
      clouds.clouds.accurateSunSkyIrradiance = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "accuratePhaseFunction")
    .onChange(value => {
      clouds.clouds.accuratePhaseFunction = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxIterationCount")
    .min(10)
    .max(1000)
    .step(1)
    .onChange(value => {
      clouds.clouds.maxIterationCount = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "minStepSize")
    .min(10)
    .max(200)
    .step(1)
    .onChange(value => {
      clouds.clouds.minStepSize = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxStepSize")
    .min(200)
    .max(2000)
    .step(1)
    .onChange(value => {
      clouds.clouds.maxStepSize = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxRayDistance")
    .min(1e4)
    .max(1e6)
    .onChange(value => {
      clouds.clouds.maxRayDistance = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "perspectiveStepScale")
    .min(1)
    .max(1.1)
    .onChange(value => {
      clouds.clouds.perspectiveStepScale = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "minDensity-log10")
    .min(-7)
    .max(-1)
    .onChange(value => {
      clouds.clouds[`minDensity-log10`] = 10 ** value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "minExtinction-log10")
    .min(-7)
    .max(-1)
    .onChange(value => {
      clouds.clouds[`minExtinction-log10`] = 10 ** value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "minTransmittance-log10")
    .min(-7)
    .max(-1)
    .onChange(value => {
      clouds.clouds[`minTransmittance-log10`] = 10 ** value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxIterationCountToSun")
    .min(0)
    .max(10)
    .step(1)
    .onChange(value => {
      clouds.clouds.maxIterationCountToSun = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxIterationCountToGround")
    .min(0)
    .max(10)
    .step(1)
    .onChange(value => {
      clouds.clouds.maxIterationCountToGround = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxShadowLengthIterationCount")
    .min(10)
    .max(1000)
    .step(1)
    .onChange(value => {
      clouds.clouds.maxShadowLengthIterationCount = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "minShadowLengthStepSize")
    .min(50)
    .max(200)
    .step(1)
    .onChange(value => {
      clouds.clouds.minShadowLengthStepSize = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "maxShadowLengthRayDistance")
    .min(1e4)
    .max(1e6)
    .onChange(value => {
      clouds.clouds.maxShadowLengthRayDistance = value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "hazeDensityScale-log10")
    .min(-6)
    .max(-3)
    .onChange(value => {
      clouds.clouds[`hazeDensityScale-log10`] = 10 ** value;
    });
  advancedCloudsFolder
    .add(params.AdvancedClouds, "hazeExponent-log10")
    .min(-3)
    .max(-1)
    .onChange(value => {
      clouds.clouds[`hazeExponent-log10`] = 10 ** value;
    });

  // AdvancedShadow
  const advancedShadowFolder = gui.addFolder(`Advanced Shadow`);
  advancedShadowFolder
    .add(params.AdvancedShadow, "temporalPass")
    .onChange(value => {
      clouds.shadow.temporalPass = value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "temporalJitter")
    .onChange(value => {
      clouds.shadow.temporalJitter = value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "maxIterationCount")
    .min(10)
    .max(100)
    .step(1)
    .onChange(value => {
      clouds.shadow.maxIterationCount = value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "minStepSize")
    .min(10)
    .max(200)
    .step(1)
    .onChange(value => {
      clouds.shadow.minStepSize = value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "maxStepSize")
    .min(200)
    .max(2000)
    .step(1)
    .onChange(value => {
      clouds.shadow.maxStepSize = value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "minDensity-log10")
    .min(-7)
    .max(-1)
    .step(1)
    .onChange(value => {
      clouds.shadow[`minDensity-log10`] = 10 ** value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "minExtinction-log10")
    .min(-7)
    .max(-1)
    .step(1)
    .onChange(value => {
      clouds.shadow[`minExtinction-log10`] = 10 ** value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "minTransmittance-log10")
    .min(-7)
    .max(-1)
    .step(1)
    .onChange(value => {
      clouds.shadow[`minTransmittance-log10`] = 10 ** value;
    });
  advancedShadowFolder
    .add(params.AdvancedShadow, "opticalDepthTailScale")
    .min(0)
    .max(4)
    .step(1)
    .onChange(value => {
      clouds.shadow.opticalDepthTailScale = value;
    });

  // CloudLayers
  const CloudLayersFolder = gui.addFolder(`Cloud Layers`);
  params.CloudLayers.forEach((el, i) => {
    addCloudLayerFolder(CloudLayersFolder, el, i);
  });
}

function addCloudLayerFolder(folder, param, index) {
  /*
  * channel: 'r',
      altitude: 750,
      height: 650,
      densityScale: 0.2,
      shapeAmount: 1,
      shapeDetailAmount: 1,
      weatherExponent: 1,
      shapeAlteringBias: 0.35,
      coverageFilterWidth: 0.6,
      shadow: true,
  * */
  const layersFolder = folder.addFolder(`Layers ${index}`);
  layersFolder
    .add(param, "channel")
    .options(["r", "g", "b", "a"])
    .onChange(value => {
      clouds.cloudLayers[index].channel = value;
    });
  layersFolder
    .add(param, "altitude")
    .min(0)
    .max(10000)
    .onChange(value => {
      clouds.cloudLayers[index].altitude = value;
    });
  layersFolder
    .add(param, "height")
    .min(0)
    .max(4000)
    .onChange(value => {
      clouds.cloudLayers[index].height = value;
    });
  layersFolder
    .add(param, "densityScale")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.cloudLayers[index].densityScale = value;
    });
  layersFolder
    .add(param, "shapeAmount")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.cloudLayers[index].shapeAmount = value;
    });
  layersFolder
    .add(param, "shapeDetailAmount")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.cloudLayers[index].shapeDetailAmount = value;
    });
  layersFolder
    .add(param, "weatherExponent")
    .min(0)
    .max(3)
    .onChange(value => {
      clouds.cloudLayers[index].weatherExponent = value;
    });
  layersFolder
    .add(param, "shapeAlteringBias")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.cloudLayers[index].shapeAlteringBias = value;
    });
  layersFolder
    .add(param, "coverageFilterWidth")
    .min(0)
    .max(1)
    .onChange(value => {
      clouds.cloudLayers[index].coverageFilterWidth = value;
    });
  layersFolder
    .add(param, "shadow")
    .min(0)
    .onChange(value => {
      clouds.cloudLayers[index].shadow = value;
    });
}

function dateChange() {
  referenceDate = convertYearDayHour(
    2025,
    params.LocalDate.dayOfYear,
    params.LocalDate.timeOfDay
  );
}

function convertYearDayHour(year, dayOfYear, timeOfDay) {
  return new Date(
    epoch + (Math.floor(dayOfYear) * 24 + timeOfDay - offset) * 3600000
  );
}

function autoUpdateTimeOfDay() {
  if (params.LocalDate.enabledAnimation) {
    params.LocalDate.timeOfDay =
      (params.LocalDate.timeOfDay + params.LocalDate.speed * 0.08) % 24;
    dateChange();
  }
}

window.addEventListener("load", init);
