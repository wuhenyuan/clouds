// GPGPU particle trail system using ShaderMaterial with fading effect
import * as THREE from "three";
import { GPUComputationRenderer } from "three/examples/jsm/misc/GPUComputationRenderer.js";

const PARTICLE_WIDTH = 64;
const PARTICLE_COUNT = PARTICLE_WIDTH * PARTICLE_WIDTH;
const TRAIL_LENGTH = 4;

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  1,
  1000
);
camera.position.z = 50;

const gpuCompute = new GPUComputationRenderer(
  PARTICLE_WIDTH,
  PARTICLE_WIDTH,
  renderer
);
if (!renderer.capabilities.isWebGL2) alert("Requires WebGL2");

function createTrailTextureArray(length) {
  return Array.from({ length }, () => {
    const tex = gpuCompute.createTexture();
    const data = tex.image.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i + 0] = (Math.random() - 0.5) * 100;
      data[i + 1] = (Math.random() - 0.5) * 100;
      data[i + 2] = (Math.random() - 0.5) * 100;
      data[i + 3] = 1.0;
    }
    return tex;
  });
}

const trailTextures = createTrailTextureArray(TRAIL_LENGTH);
const velTexture = gpuCompute.createTexture();

const trailVars = trailTextures.map((tex, i) =>
  gpuCompute.addVariable(
    "trail_" + i,
    `
  uniform sampler2D prevTrail;
  ${i === 0 ? "uniform sampler2D textureVelocity;" : ""}
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 pos = texture2D(prevTrail, uv);
    ${
      i === 0
        ? `
      vec4 vel = texture2D(textureVelocity, uv);
      pos.xyz += vel.xyz * 0.5;
    `
        : ""
    }
    gl_FragColor = pos;
  }
  `,
    tex
  )
);

const velVar = gpuCompute.addVariable(
  "textureVelocity",
  `
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 vel = texture2D(textureVelocity, uv);
    vel.xyz += vec3((rand(uv) - 0.5) * 0.1);
    gl_FragColor = vel;
  }
  float rand(vec2 co){ return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453); }
`,
  velTexture
);

trailVars.forEach((v, i) => {
  gpuCompute.setVariableDependencies(v, [v]);
  if (i === 0) {
    v.material.uniforms.textureVelocity = { value: null };
  }
  v.material.uniforms.prevTrail = { value: null };
});
gpuCompute.setVariableDependencies(velVar, [velVar]);

const error = gpuCompute.init();
if (error) console.error(error);

const segmentCount = PARTICLE_COUNT * (TRAIL_LENGTH - 1);
const linePositions = new Float32Array(segmentCount * 2 * 3);
const trailAlphas = new Float32Array(segmentCount * 2);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
geometry.setAttribute("alpha", new THREE.BufferAttribute(trailAlphas, 1));

const material = new THREE.ShaderMaterial({
  vertexShader: `
    attribute float alpha;
    varying float vAlpha;
    void main() {
      vAlpha = alpha;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying float vAlpha;
    void main() {
      gl_FragColor = vec4(0.4, 0.6, 1.0, vAlpha);
    }
  `,
  transparent: true,
  depthWrite: false
});

const lines = new THREE.LineSegments(geometry, material);
scene.add(lines);

const uvs = new Float32Array(PARTICLE_COUNT * 2);
let u = 0;
for (let y = 0; y < PARTICLE_WIDTH; y++) {
  for (let x = 0; x < PARTICLE_WIDTH; x++) {
    uvs[u++] = x / (PARTICLE_WIDTH - 1);
    uvs[u++] = y / (PARTICLE_WIDTH - 1);
  }
}

function animate() {
  requestAnimationFrame(animate);

  for (let i = TRAIL_LENGTH - 1; i > 0; i--) {
    trailVars[i].material.uniforms.prevTrail.value =
      gpuCompute.getCurrentRenderTarget(trailVars[i - 1]).texture;
  }
  trailVars[0].material.uniforms.prevTrail.value =
    gpuCompute.getCurrentRenderTarget(trailVars[0]).texture;
  trailVars[0].material.uniforms.textureVelocity.value =
    gpuCompute.getCurrentRenderTarget(velVar).texture;

  gpuCompute.compute();

  const positions = geometry.attributes.position.array;
  const alphas = geometry.attributes.alpha.array;
  let p = 0,
    a = 0;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    for (let j = 0; j < TRAIL_LENGTH - 1; j++) {
      const uv = new THREE.Vector2(uvs[i * 2], uvs[i * 2 + 1]);
      const alpha = 1.0 - j / (TRAIL_LENGTH - 1);

      const aPos = new THREE.Vector3(uv.x * 100 - 50, uv.y * 100 - 50, j * 2.0);
      const bPos = new THREE.Vector3(
        uv.x * 100 - 50,
        uv.y * 100 - 50,
        (j + 1) * 2.0
      );

      positions[p++] = aPos.x;
      positions[p++] = aPos.y;
      positions[p++] = aPos.z;
      positions[p++] = bPos.x;
      positions[p++] = bPos.y;
      positions[p++] = bPos.z;

      alphas[a++] = alpha;
      alphas[a++] = alpha * 0.6;
    }
  }

  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.alpha.needsUpdate = true;
  renderer.render(scene, camera);
}

animate();
