import * as THREE from 'three';

export const TRACK_LENGTH = 1650;
export const ROAD_HALF = 6.25;
export const TUNNEL_ZONES = [
  [420, 515],
  [1060, 1155],
];
const GUARDRAIL_OFFSET = 6.65;

export function isInTunnel(s) {
  for (let i = 0; i < TUNNEL_ZONES.length; i++) {
    const z = TUNNEL_ZONES[i];
    if (s >= z[0] && s <= z[1]) return true;
  }
  return false;
}

const shoulder = new THREE.MeshBasicMaterial({ color: 0x1b2934, side: THREE.DoubleSide });
const rock = new THREE.MeshBasicMaterial({ color: 0x0e1d27 });
const rockFar = new THREE.MeshBasicMaterial({ color: 0x091420 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x7b9fb5, metalness: 0.65, roughness: 0.35 });
const edgeGlow = new THREE.MeshBasicMaterial({ color: 0x9cd2e2, side: THREE.DoubleSide });
const orange = new THREE.MeshBasicMaterial({ color: 0xffaa62, toneMapped: false });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x15222c, metalness: 0.72, roughness: 0.42 });
const pineA = new THREE.MeshBasicMaterial({ color: 0x0f252e });
const pineB = new THREE.MeshBasicMaterial({ color: 0x173139 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x3b4d58, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide });
const gutterFloorMat = new THREE.MeshStandardMaterial({ color: 0x182b38, roughness: 0.15, metalness: 0.58, envMapIntensity: 1.7, side: THREE.DoubleSide });
const tunnelConcreteMat = new THREE.MeshStandardMaterial({ color: 0x263440, roughness: 0.85, metalness: 0.1 });
const tunnelStripMat = new THREE.MeshBasicMaterial({ color: 0xffbe7a, toneMapped: false });
const glass = new THREE.MeshStandardMaterial({ color: 0x143346, metalness: 0.82, roughness: 0.08, transparent: true, opacity: 0.86, envMapIntensity: 1.6 });
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdce6e4, metalness: 0.66, roughness: 0.21, flatShading: true, envMapIntensity: 1.4 });
const bodyDark = new THREE.MeshStandardMaterial({ color: 0x20303b, metalness: 0.6, roughness: 0.26, envMapIntensity: 1.2 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x0d141b, roughness: 0.92 });
const redLight = new THREE.MeshBasicMaterial({ color: 0xff2b45, toneMapped: false });
const amberLight = new THREE.MeshBasicMaterial({ color: 0xff9a38, toneMapped: false });
const blueLight = new THREE.MeshBasicMaterial({ color: 0xd0efff, toneMapped: false });
const mirrorMat = new THREE.MeshBasicMaterial({ color: 0x6c8c9e });
const caliperMat = new THREE.MeshBasicMaterial({ color: 0xd93848 });

let seed = 48721;
function rnd() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}

export function roadAt(s) {
  const x = 17 * Math.sin(s * 0.014) + 13 * Math.sin(s * 0.032 + 0.5) + 7 * Math.sin(s * 0.058 + 1.4);
  const dx = 17 * 0.014 * Math.cos(s * 0.014) + 13 * 0.032 * Math.cos(s * 0.032 + 0.5) + 7 * 0.058 * Math.cos(s * 0.058 + 1.4);
  const ddx = -17 * 0.014 * 0.014 * Math.sin(s * 0.014) - 13 * 0.032 * 0.032 * Math.sin(s * 0.032 + 0.5) - 7 * 0.058 * 0.058 * Math.sin(s * 0.058 + 1.4);
  const y = 1.1 * Math.sin(s * 0.014) - s * 0.012;
  const heading = -Math.atan(dx);
  return { x, y, z: -s, dx, ddx, heading, rightX: Math.cos(heading), rightZ: -Math.sin(heading) };
}

export function roadPos(s, side = 0, elevation = 0) {
  const p = roadAt(s);
  return new THREE.Vector3(p.x + side * p.rightX, p.y + elevation, p.z + side * p.rightZ);
}

function box(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

let glowMap;
function glowTexture() {
  if (glowMap) return glowMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.18, 'rgba(255,232,200,0.48)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.12)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  glowMap = new THREE.CanvasTexture(canvas);
  return glowMap;
}

let smokeTex;
function smokeTexture() {
  if (smokeTex) return smokeTex;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(220,236,245,0.75)');
  grad.addColorStop(0.45, 'rgba(170,198,214,0.32)');
  grad.addColorStop(1, 'rgba(120,150,170,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  smokeTex = new THREE.CanvasTexture(canvas);
  return smokeTex;
}

/** 发光日式车牌 CanvasTexture（群馬 55 / AKINA 01） */
function createPlateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#e7f0ea';
  c.fillRect(0, 0, 256, 128);
  c.strokeStyle = '#1b3528';
  c.lineWidth = 6;
  c.strokeRect(4, 4, 248, 120);
  c.fillStyle = '#123624';
  c.font = 'bold 28px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('群馬 55', 128, 34);
  c.font = '900 44px sans-serif';
  c.fillText('AKINA 01', 128, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 起终点地面黑白格纹纹理 */
function createCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      c.fillStyle = ((x / sq + y / sq) & 1) === 0 ? '#eef5f7' : '#101a24';
      c.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 龙门架发光横幅纹理 */
function createBannerTexture(text, accent = '#ff7258') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  c.fillStyle = '#09131f';
  c.fillRect(0, 0, 512, 96);
  c.fillStyle = accent;
  c.fillRect(0, 0, 512, 8);
  c.fillRect(0, 88, 512, 8);
  c.fillStyle = '#f2f8fa';
  c.font = '900 44px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 生成轻量程序化雨夜环境贴图（PMREM） */
function createRainEnvMap(renderer) {
  if (!renderer) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const c = canvas.getContext('2d');

  const sky = c.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0.0, '#071324');
  sky.addColorStop(0.32, '#132a42');
  sky.addColorStop(0.49, '#31536e');
  sky.addColorStop(0.53, '#414752');
  sky.addColorStop(0.62, '#12202d');
  sky.addColorStop(1.0, '#081018');
  c.fillStyle = sky;
  c.fillRect(0, 0, 256, 128);

  const moon = c.createRadialGradient(72, 26, 2, 72, 26, 38);
  moon.addColorStop(0, 'rgba(195,228,255,0.9)');
  moon.addColorStop(0.35, 'rgba(115,170,215,0.34)');
  moon.addColorStop(1, 'rgba(40,80,120,0)');
  c.fillStyle = moon;
  c.fillRect(0, 0, 256, 128);

  for (const x of [32, 118, 178, 228]) {
    const lamp = c.createRadialGradient(x, 60, 1, x, 60, 26);
    lamp.addColorStop(0, 'rgba(255,208,144,0.9)');
    lamp.addColorStop(0.4, 'rgba(255,150,76,0.32)');
    lamp.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = lamp;
    c.fillRect(0, 0, 256, 128);
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** 程序化湿滑沥青 PBR 贴图组 + 轻量 onBeforeCompile 雨滴涟漪与掠射高光 */
function createAsphaltMaterial(renderer) {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  rghCanvas.width = rghCanvas.height = size;
  bmpCanvas.width = bmpCanvas.height = size;

  const cc = colCanvas.getContext('2d');
  const rc = rghCanvas.getContext('2d');
  const bc = bmpCanvas.getContext('2d');

  cc.fillStyle = '#293a46';
  cc.fillRect(0, 0, size, size);
  rc.fillStyle = '#8a8a8a';
  rc.fillRect(0, 0, size, size);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, size, size);

  // 纵向湿润车辙暗带
  for (const tx of [68, 188]) {
    const gradC = cc.createLinearGradient(tx - 34, 0, tx + 34, 0);
    gradC.addColorStop(0, 'rgba(18,28,36,0)');
    gradC.addColorStop(0.5, 'rgba(12,20,28,0.48)');
    gradC.addColorStop(1, 'rgba(18,28,36,0)');
    cc.fillStyle = gradC;
    cc.fillRect(tx - 34, 0, 68, size);

    const gradR = rc.createLinearGradient(tx - 32, 0, tx + 32, 0);
    gradR.addColorStop(0, 'rgba(32,32,32,0)');
    gradR.addColorStop(0.5, 'rgba(20,20,20,0.88)');
    gradR.addColorStop(1, 'rgba(32,32,32,0)');
    rc.fillStyle = gradR;
    rc.fillRect(tx - 32, 0, 64, size);
  }

  let s = 13379;
  const pr = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 20; i++) {
    const px = pr() * size;
    const py = pr() * size;
    const rx = 14 + pr() * 26;
    const ry = 24 + pr() * 52;
    rc.save();
    rc.translate(px, py);
    rc.scale(1, ry / rx);
    const g = rc.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, 'rgba(16,16,16,0.9)');
    g.addColorStop(0.65, 'rgba(48,48,48,0.45)');
    g.addColorStop(1, 'rgba(110,110,110,0)');
    rc.fillStyle = g;
    rc.beginPath();
    rc.arc(0, 0, rx, 0, Math.PI * 2);
    rc.fill();
    rc.restore();
  }

  const imgC = cc.getImageData(0, 0, size, size);
  const imgR = rc.getImageData(0, 0, size, size);
  const imgB = bc.getImageData(0, 0, size, size);
  for (let i = 0; i < imgC.data.length; i += 4) {
    const n = (pr() - 0.5) * 26;
    imgC.data[i] = Math.max(0, Math.min(255, imgC.data[i] + n * 0.7));
    imgC.data[i + 1] = Math.max(0, Math.min(255, imgC.data[i + 1] + n * 0.8));
    imgC.data[i + 2] = Math.max(0, Math.min(255, imgC.data[i + 2] + n * 0.9));

    const rn = (pr() - 0.5) * 34;
    const rv = Math.max(16, Math.min(210, imgR.data[i] + rn));
    imgR.data[i] = imgR.data[i + 1] = imgR.data[i + 2] = rv;

    const bv = Math.max(0, Math.min(255, 128 + n * 2.1));
    imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = bv;
  }
  cc.putImageData(imgC, 0, 0);
  rc.putImageData(imgR, 0, 0);
  bc.putImageData(imgB, 0, 0);

  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const setupTex = (canvas, isColor = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd0dce2,
    map: setupTex(colCanvas, true),
    roughnessMap: setupTex(rghCanvas, false),
    bumpMap: setupTex(bmpCanvas, false),
    bumpScale: 0.034,
    roughness: 0.56,
    metalness: 0.3,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  });
  mat.userData.shaderUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorldPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWetWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying vec3 vWetWorldPos;
float wetRippleRing(vec2 p, float t, float scale) {
  vec2 uv = p * scale;
  vec2 id = floor(uv);
  vec2 gv = fract(uv) - 0.5;
  float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float phase = fract(t * 0.9 + h);
  float dist = length(gv);
  float ring = smoothstep(0.08, 0.0, abs(dist - phase * 0.42)) * (1.0 - phase) * (1.0 - phase);
  return ring;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float wetRip = wetRippleRing(vWetWorldPos.xz, uTime, 0.48) + wetRippleRing(vWetWorldPos.xz + vec2(3.7, 1.9), uTime * 1.15, 0.78);
float wetStreak = sin(vWetWorldPos.x * 1.35 + vWetWorldPos.z * 0.14) * 0.5 + 0.5;
roughnessFactor = clamp(roughnessFactor - wetRip * 0.12 - wetStreak * 0.05, 0.07, 0.9);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float wetNdotV = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
float wetFres = pow(1.0 - wetNdotV, 3.8);
float wetGlint = wetRippleRing(vWetWorldPos.xz, uTime, 0.48) * 0.3 + wetRippleRing(vWetWorldPos.xz + vec2(3.7, 1.9), uTime * 1.15, 0.78) * 0.25;
totalEmissiveRadiance += vec3(0.015, 0.032, 0.052) * (wetFres * 0.75 + wetGlint * 0.28);`
      );
  };
  mat.customProgramCacheKey = () => 'akina-wet-asphalt-v2';
  return mat;
}

function roadRibbon(scene, side1, side2, mat, elevation = 0, step = 3, uvScaleX = 12.5, uvScaleY = 12) {
  const verts = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (let s = 0; s <= TRACK_LENGTH; s += step) {
    const p = roadAt(s);
    for (const side of [side1, side2]) {
      verts.push(p.x + p.rightX * side, p.y + elevation, p.z + p.rightZ * side);
      normals.push(0, 1, 0);
      uvs.push((side - side1) / uvScaleX, s / uvScaleY);
    }
    if (s > 0) {
      const n = verts.length / 3;
      indices.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** 创建起终点发光龙门架与地面黑白格纹线 */
function createGantry(scene, sPos, label, accent) {
  const p = roadAt(sPos);
  const g = new THREE.Group();
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.heading;

  // 两侧钢架立柱
  for (const side of [-1, 1]) {
    box(g, darkMetal, 0.38, 6.9, 0.38, side * 7.15, 3.45, 0);
    box(g, darkMetal, 0.65, 0.45, 0.65, side * 7.15, 0.22, 0);
  }
  // 顶部横梁与发光灯条
  box(g, darkMetal, 14.8, 0.42, 0.45, 0, 6.85, 0);
  const bannerMat = new THREE.MeshBasicMaterial({
    map: createBannerTexture(label, accent),
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  banner.position.set(0, 6.15, 0.26);
  g.add(banner);
  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  bannerBack.position.set(0, 6.15, -0.26);
  bannerBack.rotation.y = Math.PI;
  g.add(bannerBack);

  // 地面黑白格纹起/终点线
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, 2.2),
    new THREE.MeshBasicMaterial({ map: createCheckerTexture(), side: THREE.DoubleSide })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.046, 0);
  g.add(line);

  scene.add(g);
}

/** 创建短隧道 / 山体防落石棚（分段实例化墙体 + 顶棚 + 暖橘长条隧道灯） */
function createTunnels(scene, lamps) {
  const wallGeo = new THREE.BoxGeometry(0.95, 6.2, 5.4);
  const roofGeo = new THREE.BoxGeometry(15.2, 0.85, 5.4);
  const stripGeo = new THREE.BoxGeometry(3.2, 0.14, 0.42);
  const dummy = new THREE.Object3D();

  for (const [start, end] of TUNNEL_ZONES) {
    const segs = Math.ceil((end - start) / 5);
    const walls = new THREE.InstancedMesh(wallGeo, tunnelConcreteMat, segs * 2);
    const roofs = new THREE.InstancedMesh(roofGeo, tunnelConcreteMat, segs);
    const strips = new THREE.InstancedMesh(stripGeo, tunnelStripMat, Math.ceil((end - start) / 10));
    let wi = 0;
    let ri = 0;
    let si = 0;

    for (let s = start; s < end; s += 5) {
      const p = roadAt(s + 2.5);
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + p.rightX * side * 7.25, p.y + 3.05, p.z + p.rightZ * side * 7.25);
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walls.setMatrixAt(wi++, dummy.matrix);
      }
      dummy.position.set(p.x, p.y + 6.25, p.z);
      dummy.rotation.set(0, p.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      roofs.setMatrixAt(ri++, dummy.matrix);

      if ((s - start) % 10 === 0) {
        dummy.position.set(p.x, p.y + 5.76, p.z);
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        strips.setMatrixAt(si++, dummy.matrix);
        // 加入隧道顶灯至动态光源列表，让车穿过隧道时车身与湿滑地面被暖橘光依次扫过
        lamps.push({ s: s + 2.5, point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true });
      }
    }
    walls.count = wi;
    roofs.count = ri;
    strips.count = si;
    walls.computeBoundingSphere();
    roofs.computeBoundingSphere();
    strips.computeBoundingSphere();
    scene.add(walls, roofs, strips);
  }
}

function roadside(scene) {
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.17);
  const postMesh = new THREE.InstancedMesh(postGeo, railMat, Math.floor(TRACK_LENGTH / 6) * 2 + 4);
  const postDummy = new THREE.Object3D();
  let pi = 0;
  const railSegments = [];
  for (let s = 6; s < TRACK_LENGTH - 6; s += 6) {
    for (const side of [-1, 1]) {
      const p = roadPos(s, side * GUARDRAIL_OFFSET, 0.48);
      postDummy.position.copy(p);
      postDummy.rotation.set(0, roadAt(s).heading, 0);
      postDummy.scale.set(1, 1, 1);
      postDummy.updateMatrix();
      postMesh.setMatrixAt(pi++, postDummy.matrix);
      if (s > 6) {
        const a = roadPos(s - 6, side * (GUARDRAIL_OFFSET - 0.08), 0.72);
        const b = roadPos(s, side * (GUARDRAIL_OFFSET - 0.08), 0.72);
        railSegments.push({ a, b });
      }
    }
  }
  postMesh.count = pi;
  postMesh.computeBoundingSphere();
  scene.add(postMesh);

  const railGeo = new THREE.BoxGeometry(0.11, 0.25, 1);
  const rails = new THREE.InstancedMesh(railGeo, railMat, railSegments.length);
  const railDummy = new THREE.Object3D();
  railSegments.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    railDummy.position.copy(a).add(b).multiplyScalar(0.5);
    railDummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    railDummy.scale.set(1, 1, delta.length() + 0.06);
    railDummy.updateMatrix();
    rails.setMatrixAt(i, railDummy.matrix);
  });
  rails.computeBoundingSphere();
  scene.add(rails);

  const reflectGeo = new THREE.BoxGeometry(0.08, 0.12, 0.34);
  const reflMesh = new THREE.InstancedMesh(reflectGeo, orange, Math.floor(TRACK_LENGTH / 12) * 2 + 4);
  let ri = 0;
  for (let s = 12; s < TRACK_LENGTH - 8; s += 12) {
    const curv = Math.abs(roadAt(s).ddx);
    if (curv < 0.015 && s % 24 !== 0) continue;
    for (const side of [-1, 1]) {
      postDummy.position.copy(roadPos(s, side * (GUARDRAIL_OFFSET - 0.14), 0.89));
      postDummy.rotation.set(0, roadAt(s).heading, 0);
      postDummy.scale.set(1, 1, 1);
      postDummy.updateMatrix();
      reflMesh.setMatrixAt(ri++, postDummy.matrix);
    }
  }
  reflMesh.count = ri;
  reflMesh.computeBoundingSphere();
  scene.add(reflMesh);

  // 弯道外侧反光导向标（跳过隧道内部）
  for (let s = 70; s < TRACK_LENGTH - 40; s += 38) {
    if (isInTunnel(s)) continue;
    const p = roadAt(s);
    const curv = p.ddx;
    if (Math.abs(curv) < 0.022 && s % 114 !== 0) continue;
    const outerSide = curv > 0 ? -1 : 1;
    const sign = new THREE.Group();
    sign.position.copy(roadPos(s, outerSide * 7.28, 0));
    sign.rotation.y = p.heading;
    box(sign, darkMetal, 0.1, 2.55, 0.1, 0, 1.25, 0);
    box(sign, orange, 0.13, 0.62, 1.32, 0, 2.2, 0);
    for (let k = -1; k <= 1; k++) {
      const stripe = box(sign, darkMetal, 0.15, 0.48, 0.13, 0, 2.2, k * 0.41);
      stripe.rotation.x = curv > 0 ? 0.65 : -0.65;
    }
    scene.add(sign);
  }

  // 路灯（跳过隧道区间防止灯杆穿模顶棚）
  const lampGeo = new THREE.CylinderGeometry(0.085, 0.135, 6.7, 6);
  const bulbGeo = new THREE.BoxGeometry(0.46, 0.1, 0.85);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc688, toneMapped: false });
  const lamps = [];
  for (let s = 48; s < TRACK_LENGTH - 24; s += 68) {
    if (isInTunnel(s)) continue;
    const side = Math.floor(s / 68) % 2 === 0 ? 1 : -1;
    const group = new THREE.Group();
    group.position.copy(roadPos(s, side * 8.15, 0));
    group.rotation.y = roadAt(s).heading;
    const pole = new THREE.Mesh(lampGeo, darkMetal);
    pole.position.y = 3.35;
    group.add(pole);
    box(group, darkMetal, 0.12, 0.13, 2.1, 0, 6.65, -0.78);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 6.53, -1.42);
    group.add(bulb);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xffb366,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.set(6.2, 6.2, 1);
    halo.position.copy(bulb.position);
    group.add(halo);
    scene.add(group);
    lamps.push({ s, point: group.localToWorld(bulb.position.clone()), isTunnel: false });
  }
  return lamps;
}

function vegetation(scene) {
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.2, 1, 5);
  const leafGeo = new THREE.ConeGeometry(1, 3.8, 5);
  const obj = new THREE.Object3D();

  for (let chunkStart = 0; chunkStart < TRACK_LENGTH; chunkStart += 110) {
    const trunks = new THREE.InstancedMesh(trunkGeo, darkMetal, 80);
    const foliageA = new THREE.InstancedMesh(leafGeo, pineA, 80);
    const foliageB = new THREE.InstancedMesh(leafGeo, pineB, 80);
    let a = 0;
    let b = 0;
    let ti = 0;
    for (let s = chunkStart + 5; s < Math.min(TRACK_LENGTH, chunkStart + 110); s += 4.3) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.34) continue;
        const distance = 10.5 + rnd() * 34;
        // 隧道附近跳过近路树木杜绝穿模
        if (isInTunnel(s) && distance < 16) continue;
        const p = roadPos(s + (rnd() - 0.5) * 5, side * distance, -0.35);
        const size = 0.8 + rnd() * 1.75;
        obj.position.copy(p);
        obj.position.y += 0.5 * size;
        obj.scale.set(size, size, size);
        obj.rotation.set(0, rnd() * 6.28, 0);
        obj.updateMatrix();
        trunks.setMatrixAt(ti++, obj.matrix);
        obj.position.y += 2.15 * size;
        obj.updateMatrix();
        if (rnd() > 0.48) foliageA.setMatrixAt(a++, obj.matrix);
        else foliageB.setMatrixAt(b++, obj.matrix);
      }
    }
    trunks.count = ti;
    foliageA.count = a;
    foliageB.count = b;
    trunks.computeBoundingSphere();
    foliageA.computeBoundingSphere();
    foliageB.computeBoundingSphere();
    scene.add(trunks, foliageA, foliageB);
  }

  const hillGeo = new THREE.ConeGeometry(1, 1, 6);
  for (let s = 0; s < TRACK_LENGTH; s += 62) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(hillGeo, rock);
      const w = 32 + rnd() * 44;
      const h = 22 + rnd() * 48;
      m.scale.set(w, h, w * 0.85);
      m.position.copy(roadPos(s, side * (54 + rnd() * 20), -3 + h * 0.2));
      m.rotation.y = rnd() * 3.14;
      scene.add(m);
    }
  }
  for (let s = 0; s < TRACK_LENGTH; s += 130) {
    for (const side of [-1, 1]) {
      const far = new THREE.Mesh(hillGeo, rockFar);
      const w = 75 + rnd() * 65;
      const h = 55 + rnd() * 68;
      far.scale.set(w, h, w * 0.9);
      far.position.copy(roadPos(s, side * (115 + rnd() * 30), -6 + h * 0.22));
      far.rotation.y = rnd() * 3.14;
      scene.add(far);
    }
  }
}

function roadMarks(scene, renderer) {
  const asphaltMat = createAsphaltMaterial(renderer);
  roadRibbon(scene, -9.2, -6.48, shoulder, -0.14, 5, 10, 10);
  roadRibbon(scene, 6.48, 9.2, shoulder, -0.14, 5, 10, 10);
  roadRibbon(scene, -ROAD_HALF, ROAD_HALF, asphaltMat, 0.015, 2, 12.5, 14);

  for (const side of [-1, 1]) {
    const inner = side * 5.15;
    const outer = side * 6.05;
    roadRibbon(scene, Math.min(inner, outer), Math.max(inner, outer), gutterFloorMat, 0.022, 3, 2, 8);
    const edgeLine = side < 0 ? [-5.22, -5.08] : [5.08, 5.22];
    roadRibbon(scene, edgeLine[0], edgeLine[1], edgeGlow, 0.036, 4, 2, 10);
    const curbRange = side < 0 ? [-6.5, -6.04] : [6.04, 6.5];
    roadRibbon(scene, curbRange[0], curbRange[1], curbMat, 0.075, 4, 2, 8);
  }

  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 128;
  const pc = glintCanvas.getContext('2d');
  const grd = pc.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(175,218,240,0.62)');
  grd.addColorStop(0.45, 'rgba(105,158,186,0.24)');
  grd.addColorStop(1, 'rgba(72,122,150,0)');
  pc.fillStyle = grd;
  pc.fillRect(0, 0, 128, 128);
  const glintTex = new THREE.CanvasTexture(glintCanvas);

  const puddleMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const puddles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), puddleMat, 360);
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let s = 18; s < TRACK_LENGTH - 5; s += 5) {
    if (rnd() > 0.72) continue;
    const p = roadPos(s, (rnd() - 0.5) * 8.6, 0.032);
    dummy.position.copy(p);
    dummy.rotation.set(-Math.PI / 2, 0, roadAt(s).heading);
    dummy.scale.set(0.55 + rnd() * 1.4, 2.5 + rnd() * 6.8, 1);
    dummy.updateMatrix();
    puddles.setMatrixAt(count++, dummy.matrix);
  }
  puddles.count = count;
  puddles.computeBoundingSphere();
  scene.add(puddles);

  // 拉长路灯下方暖琥珀湿滑路面纵向倒影
  const poolMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    color: 0xffb36c,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    poolMat,
    Math.floor(TRACK_LENGTH / 68) + 2
  );
  let poolCount = 0;
  for (let dist = 48; dist < TRACK_LENGTH - 24; dist += 68) {
    if (isInTunnel(dist)) continue;
    const side = Math.floor(dist / 68) % 2 === 0 ? 1 : -1;
    dummy.position.copy(roadPos(dist, side * 1.2, 0.038));
    dummy.rotation.set(-Math.PI / 2, 0, roadAt(dist).heading);
    dummy.scale.set(9.5, 24, 1);
    dummy.updateMatrix();
    pools.setMatrixAt(poolCount++, dummy.matrix);
  }
  pools.count = poolCount;
  pools.computeBoundingSphere();
  scene.add(pools);

  // 道路中央虚线
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xdce8e2 });
  const dashGeo = new THREE.BoxGeometry(0.11, 0.018, 3.6);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, Math.floor(TRACK_LENGTH / 11) + 2);
  let i = 0;
  for (let s = 11; s < TRACK_LENGTH; s += 11) {
    dummy.position.copy(roadPos(s, 0, 0.038));
    dummy.rotation.set(0, roadAt(s).heading, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i++, dummy.matrix);
  }
  dashes.count = i;
  dashes.computeBoundingSphere();
  scene.add(dashes);

  // 发卡弯入弯减速标线（曲率峰值前 28~42m）
  const brakeStripeMat = new THREE.MeshBasicMaterial({ color: 0xffd2a6, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  const brakeGeo = new THREE.PlaneGeometry(ROAD_HALF * 1.4, 0.42);
  const brakeMeshes = new THREE.InstancedMesh(brakeGeo, brakeStripeMat, 120);
  let bi = 0;
  for (let s = 90; s < TRACK_LENGTH - 60; s += 60) {
    if (Math.abs(roadAt(s).ddx) > 0.028) {
      for (const offsetS of [28, 34, 40]) {
        const bs = s - offsetS;
        if (bs < 50) continue;
        const bp = roadAt(bs);
        dummy.position.set(bp.x, bp.y + 0.042, bp.z);
        dummy.rotation.set(-Math.PI / 2, 0, bp.heading);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (bi < 120) brakeMeshes.setMatrixAt(bi++, dummy.matrix);
      }
    }
  }
  brakeMeshes.count = bi;
  brakeMeshes.computeBoundingSphere();
  scene.add(brakeMeshes);

  return asphaltMat;
}

export function createWorld(scene, renderer) {
  scene.background = new THREE.Color(0x091727);
  scene.fog = new THREE.FogExp2(0x0b1b2b, 0.0106);

  const envMap = createRainEnvMap(renderer);
  if (envMap) scene.environment = envMap;

  scene.add(new THREE.HemisphereLight(0x6e92b8, 0x0c141c, 1.85));
  const moon = new THREE.DirectionalLight(0x8bb6db, 1.65);
  moon.position.set(-55, 85, -60);
  scene.add(moon);

  const asphaltMat = roadMarks(scene, renderer);
  vegetation(scene);
  const lamps = roadside(scene);
  createTunnels(scene, lamps);
  createGantry(scene, 38, 'AKINA 01 // START', '#ff7258');
  createGantry(scene, TRACK_LENGTH - 25, 'FINISH // 秋名山', '#7fe6ff');

  const activeLamps = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffae66, 0, 42, 1.8);
    scene.add(l);
    return l;
  });

  const sorted = new Array(lamps.length);
  const uTime = asphaltMat.userData.shaderUniforms.uTime;

  return {
    updateLights(s, dt = 0.016) {
      uTime.value += dt;
      let n = 0;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const dist = Math.abs(l.s - s);
        if (dist < 145) sorted[n++] = { lamp: l, dist };
      }
      for (let i = 1; i < n; i++) {
        const cur = sorted[i];
        let j = i - 1;
        while (j >= 0 && sorted[j].dist > cur.dist) {
          sorted[j + 1] = sorted[j];
          j--;
        }
        sorted[j + 1] = cur;
      }
      for (let i = 0; i < activeLamps.length; i++) {
        const light = activeLamps[i];
        if (i < n) {
          const item = sorted[i];
          const fade = Math.max(0, 1 - item.dist / 145);
          light.position.copy(item.lamp.point);
          light.intensity = (item.lamp.isTunnel ? 48 : 42) * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
  };
}

export function createCar(scene) {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  scene.add(root);

  // 主车身与双色下裙
  box(shell, bodyMat, 2.18, 0.52, 4.45, 0, 0.74, 0);
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x09121c, side: THREE.BackSide });
  const outline = box(shell, outlineMat, 2.25, 0.57, 4.52, 0, 0.74, 0);
  outline.renderOrder = 1;
  box(shell, bodyMat, 2.05, 0.13, 1.65, 0, 1.02, -1.17);
  box(shell, bodyMat, 1.79, 0.62, 1.92, 0, 1.28, 0.18);
  box(shell, outlineMat, 1.84, 0.67, 1.98, 0, 1.28, 0.18);

  // 斜面掀背尾窗与 C 柱过渡盖板（消除直角积木台阶感）
  const windshield = box(shell, glass, 1.65, 0.02, 0.85, 0, 1.62, -0.74);
  windshield.rotation.x = -0.62;
  const rearWindow = box(shell, glass, 1.62, 0.025, 0.92, 0, 1.46, 1.32);
  rearWindow.rotation.x = 0.74;
  for (const side of [-1, 1]) {
    const pillar = box(shell, bodyMat, 0.14, 0.08, 0.98, side * 0.83, 1.46, 1.34);
    pillar.rotation.x = 0.74;
  }
  const hatchLip = box(shell, bodyDark, 1.86, 0.09, 0.42, 0, 1.08, 1.96);
  hatchLip.rotation.x = 0.08;

  // 车尾发光日式车牌（群馬 55 / AKINA 01）
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.27),
    new THREE.MeshBasicMaterial({ map: createPlateTexture(), toneMapped: false })
  );
  plate.position.set(0, 0.76, 2.25);
  shell.add(plate);

  // 尾灯上方居中高位刹车灯条
  const highBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff2b45, transparent: true, opacity: 0.45, toneMapped: false });
  const highBrake = box(shell, highBrakeMat, 0.92, 0.055, 0.05, 0, 1.56, 1.02);

  // 立体后扩散器 + 4 道导流鳍片
  box(shell, bodyDark, 2.2, 0.22, 0.36, 0, 0.5, 2.18);
  for (const fx of [-0.52, -0.18, 0.18, 0.52]) {
    box(shell, darkMetal, 0.05, 0.18, 0.28, fx, 0.42, 2.28);
  }

  // 双层尾翼 + 左右端板
  box(shell, bodyDark, 2.02, 0.055, 0.42, 0, 1.48, 2.08);
  box(shell, bodyDark, 1.9, 0.045, 0.26, 0, 1.63, 2.18);
  for (const side of [-1, 1]) {
    box(shell, bodyDark, 0.09, 0.34, 0.09, side * 0.84, 1.31, 2.02);
    box(shell, bodyDark, 0.04, 0.28, 0.48, side * 1.01, 1.55, 2.12);
    box(shell, redLight, 0.045, 0.12, 0.08, side * 1.03, 1.55, 2.34);
  }

  // 前大灯雨雾丁达尔光锥材质（Canvas y=0 对应锥顶 v=1，y=128 对应远端圆环 v=0，远端平滑淡出为 0）
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 16;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d');
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0.0, 'rgba(210,240,255,0.92)');
  bGrad.addColorStop(0.16, 'rgba(190,228,255,0.58)');
  bGrad.addColorStop(0.5, 'rgba(185,224,255,0.22)');
  bGrad.addColorStop(0.82, 'rgba(185,224,255,0.05)');
  bGrad.addColorStop(1.0, 'rgba(185,224,255,0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 16, 128);
  const beamTex = new THREE.CanvasTexture(beamCanvas);

  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xc2e8ff,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(2.6, 20, 14, 1, true);
  beamGeo.translate(0, -10, 0);
  beamGeo.rotateX(Math.PI / 2);

  const tailGlowSprites = [];
  for (const side of [-1, 1]) {
    box(shell, glass, 0.02, 0.43, 1.13, side * 0.91, 1.43, 0.17);
    box(shell, bodyDark, 0.09, 0.05, 1.2, side * 0.94, 1.16, 0.18);
    box(shell, bodyMat, 0.34, 0.16, 0.38, side * 1.12, 1.12, -0.73);
    box(shell, bodyDark, 0.11, 0.31, 3.4, side * 1.08, 0.65, 0.06);
    box(shell, bodyDark, 0.16, 0.16, 2.6, side * 1.04, 0.43, 0.12);
    box(shell, blueLight, 0.54, 0.19, 0.09, side * 0.71, 0.92, -2.23);

    // 三段式尾灯（双红 + 外侧琥珀转向灯）
    box(shell, redLight, 0.24, 0.17, 0.11, side * 0.54, 0.87, 2.24);
    box(shell, redLight, 0.24, 0.17, 0.11, side * 0.78, 0.87, 2.24);
    box(shell, amberLight, 0.11, 0.17, 0.11, side * 0.96, 0.87, 2.24);

    const pop = box(shell, bodyMat, 0.72, 0.18, 0.42, side * 0.7, 1.04, -1.78);
    pop.rotation.x = -0.16;

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.68, 0.88, -2.28);
    beam.rotation.x = 0.045;
    shell.add(beam);

    if (side === -1) {
      const light = new THREE.SpotLight(0xcbeeff, 210, 120, 0.66, 0.82, 1.45);
      light.position.set(0, 1.15, -2.1);
      light.target.position.set(0, 0.05, -34);
      shell.add(light, light.target);
    }

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xb2e1ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.position.set(side * 0.7, 0.95, -2.36);
    flare.scale.set(1.25, 0.85, 1);
    shell.add(flare);

    const tailGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xff3248,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tailGlow.position.set(side * 0.72, 0.87, 2.35);
    tailGlow.scale.set(1.4, 0.74, 1);
    shell.add(tailGlow);
    tailGlowSprites.push(tailGlow);
  }

  // 车尾猩红湿润路面反光点光源 + 氮气蓝光
  const tailLight = new THREE.PointLight(0xff2942, 7.2, 16, 1.8);
  tailLight.position.set(0, 0.85, 2.9);
  shell.add(tailLight);

  const nitroLight = new THREE.PointLight(0x45c8ff, 0, 13, 1.8);
  nitroLight.position.set(-0.63, 0.52, 2.95);
  shell.add(nitroLight);

  box(shell, bodyDark, 2.2, 0.18, 0.28, 0, 0.54, -2.16);
  box(shell, bodyDark, 0.73, 0.13, 0.13, 0, 0.79, -2.26);

  // 车轮（轮胎 + 轮毂 + 5 辐细节 + 红色制动卡钳）
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.46, 1.45]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.09, 0.51, z);
      shell.add(pivot);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 16), rubber);
      tire.rotation.z = Math.PI / 2;
      pivot.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.274, 10), darkMetal);
      rim.rotation.z = Math.PI / 2;
      pivot.add(rim);
      const spokeGroup = new THREE.Group();
      pivot.add(spokeGroup);
      for (let sp = 0; sp < 5; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.286, 0.048, 0.29), mirrorMat);
        spoke.rotation.x = (sp * Math.PI * 2) / 5;
        spokeGroup.add(spoke);
      }
      // 隐约红色制动卡钳
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.1), caliperMat);
      caliper.position.set(0, 0.06, -0.18);
      pivot.add(caliper);

      wheels.push({ pivot, tire, rim: spokeGroup, z });
    }
  }

  // 双壁排气管（外金属筒 + 暗色内孔）+ 双层内外蓝白喷火
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.44, 12), mirrorMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.63, 0.45, 2.38);
  shell.add(exhaust);
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 10), darkMetal);
  bore.rotation.x = Math.PI / 2;
  bore.position.set(-0.63, 0.45, 2.39);
  shell.add(bore);

  const flame = new THREE.Group();
  flame.position.set(-0.63, 0.45, 2.65);
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 1.08, 8),
    new THREE.MeshBasicMaterial({
      color: 0x3ebeff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameOuter.rotation.x = Math.PI / 2;
  flameOuter.position.z = 0.48;
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.65, 8),
    new THREE.MeshBasicMaterial({
      color: 0xf0fbff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameInner.rotation.x = Math.PI / 2;
  flameInner.position.z = 0.3;
  flame.add(flameOuter, flameInner);
  flame.visible = false;
  shell.add(flame);

  // 动态三角面片尾灯流光带（替换 1px LineSegments）
  const trailSegments = 22;
  const vertCount = trailSegments * 2 * 6; // 2 sides * 22 quads * 2 tris * 3 verts
  const trailPositions = new Float32Array(vertCount * 3);
  const trailColors = new Float32Array(vertCount * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trails = new THREE.Mesh(
    trailGeo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  trails.frustumCulled = false;
  scene.add(trails);

  function setLightState({ brake = false, drift = false, boost = false } = {}) {
    const tailBoost = brake ? 20 : drift ? 13 : 7.2;
    tailLight.intensity += (tailBoost - tailLight.intensity) * 0.25;
    highBrakeMat.opacity = brake ? 1.0 : drift ? 0.72 : 0.38;
    const scaleX = brake ? 1.9 : drift ? 1.58 : 1.32;
    const scaleY = brake ? 0.98 : drift ? 0.84 : 0.7;
    const op = brake ? 1.0 : drift ? 0.9 : 0.72;
    for (const sp of tailGlowSprites) {
      sp.scale.set(scaleX, scaleY, 1);
      sp.material.opacity = op;
    }
    const targetNitro = boost ? 18 : 0;
    nitroLight.intensity += (targetNitro - nitroLight.intensity) * 0.3;
  }

  function updateTrails(history, { visible = false, boost = false, brake = false, drift = false } = {}) {
    trails.visible = visible && history.length >= 2;
    if (!trails.visible) return;
    const baseHalfW = brake ? 0.175 : drift ? 0.155 : boost ? 0.135 : 0.11;
    const r0 = 1.0;
    const g0 = boost ? 0.12 : brake ? 0.04 : 0.06;
    const b0 = boost ? 0.14 : brake ? 0.06 : 0.08;

    let ptr = 0;
    for (let side = 0; side < 2; side++) {
      const shift = side === 0 ? 0.72 : -0.72;
      for (let i = 0; i < trailSegments; i++) {
        const a = history[Math.min(i, history.length - 1)];
        const b = history[Math.min(i + 1, history.length - 1)];
        const t0 = 1 - i / trailSegments;
        const t1 = 1 - (i + 1) / trailSegments;
        const w0 = 0.015 + (baseHalfW - 0.015) * t0;
        const w1 = 0.015 + (baseHalfW - 0.015) * t1;
        const c0 = t0 * t0;
        const c1 = t1 * t1;

        const ca = Math.cos(a.heading);
        const sa = Math.sin(a.heading);
        const cb = Math.cos(b.heading);
        const sb = Math.sin(b.heading);

        const ax = a.x + ca * shift + sa * 2.28;
        const az = a.z - sa * shift + ca * 2.28;
        const bx = b.x + cb * shift + sb * 2.28;
        const bz = b.z - sb * shift + cb * 2.28;

        // 水平带左右偏移（沿着车辆右轴）
        const aLx = ax - ca * w0;
        const aLz = az + sa * w0;
        const aRx = ax + ca * w0;
        const aRz = az - sa * w0;
        const bLx = bx - cb * w1;
        const bLz = bz + sb * w1;
        const bRx = bx + cb * w1;
        const bRz = bz - sb * w1;

        // Tri 1: aL, bL, aR
        trailPositions[ptr] = aLx;
        trailPositions[ptr + 1] = a.y;
        trailPositions[ptr + 2] = aLz;
        trailColors[ptr] = r0 * c0;
        trailColors[ptr + 1] = g0 * c0;
        trailColors[ptr + 2] = b0 * c0;
        ptr += 3;

        trailPositions[ptr] = bLx;
        trailPositions[ptr + 1] = b.y;
        trailPositions[ptr + 2] = bLz;
        trailColors[ptr] = r0 * c1;
        trailColors[ptr + 1] = g0 * c1;
        trailColors[ptr + 2] = b0 * c1;
        ptr += 3;

        trailPositions[ptr] = aRx;
        trailPositions[ptr + 1] = a.y;
        trailPositions[ptr + 2] = aRz;
        trailColors[ptr] = r0 * c0;
        trailColors[ptr + 1] = g0 * c0;
        trailColors[ptr + 2] = b0 * c0;
        ptr += 3;

        // Tri 2: aR, bL, bR
        trailPositions[ptr] = aRx;
        trailPositions[ptr + 1] = a.y;
        trailPositions[ptr + 2] = aRz;
        trailColors[ptr] = r0 * c0;
        trailColors[ptr + 1] = g0 * c0;
        trailColors[ptr + 2] = b0 * c0;
        ptr += 3;

        trailPositions[ptr] = bLx;
        trailPositions[ptr + 1] = b.y;
        trailPositions[ptr + 2] = bLz;
        trailColors[ptr] = r0 * c1;
        trailColors[ptr + 1] = g0 * c1;
        trailColors[ptr + 2] = b0 * c1;
        ptr += 3;

        trailPositions[ptr] = bRx;
        trailPositions[ptr + 1] = b.y;
        trailPositions[ptr + 2] = bRz;
        trailColors[ptr] = r0 * c1;
        trailColors[ptr + 1] = g0 * c1;
        trailColors[ptr + 2] = b0 * c1;
        ptr += 3;
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  return { root, shell, wheels, flame, exhaust, trails, trailSegments, setLightState, updateTrails };
}

export function createRain(scene, camera) {
  const count = 1200;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[3 * i] = (rnd() - 0.5) * 90;
    positions[3 * i + 1] = rnd() * 38 - 9;
    positions[3 * i + 2] = (rnd() - 0.5) * 90;
    speeds[i] = 19 + rnd() * 21;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pointsMat = new THREE.PointsMaterial({
    color: 0xaad0e2,
    size: 0.09,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geom, pointsMat);
  points.frustumCulled = false;
  scene.add(points);

  const streakCount = 320;
  const streaks = new Array(streakCount);
  const verts = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    streaks[i] = {
      x: (rnd() - 0.5) * 62,
      y: rnd() * 26 - 5,
      z: (rnd() - 0.5) * 62,
      speed: 20 + rnd() * 22,
    };
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const linesMat = new THREE.LineBasicMaterial({
    color: 0x8fb9cf,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(streakGeo, linesMat);
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    update(dt, speed = 0, heading = 0, inTunnel = false) {
      const c = camera.position;
      points.position.copy(c);
      lines.position.copy(c);

      // 隧道内平滑抑制雨水透明度，出隧道恢复
      const targetPtOp = inTunnel ? 0.04 : 0.44;
      const targetLnOp = inTunnel ? 0.03 : 0.25;
      pointsMat.opacity += (targetPtOp - pointsMat.opacity) * Math.min(1, dt * 8);
      linesMat.opacity += (targetLnOp - linesMat.opacity) * Math.min(1, dt * 8);

      const speedFactor = Math.min(1.6, speed / 120);
      const streakLenY = 0.95 + speedFactor * 0.4;
      const forwardX = -Math.sin(heading);
      const forwardZ = -Math.cos(heading);
      const slantX = -forwardX * (0.18 + speedFactor * 1.15);
      const slantZ = -forwardZ * (0.18 + speedFactor * 1.15);

      for (let i = 0; i < count; i++) {
        const yIdx = i * 3 + 1;
        positions[yIdx] -= speeds[i] * dt;
        if (positions[yIdx] < -10) positions[yIdx] += 40;
      }
      geom.attributes.position.needsUpdate = true;

      for (let i = 0; i < streakCount; i++) {
        const st = streaks[i];
        st.y -= (st.speed + speedFactor * 12) * dt;
        if (st.y < -8) st.y += 32;
        const n = i * 6;
        verts[n] = st.x;
        verts[n + 1] = st.y;
        verts[n + 2] = st.z;
        verts[n + 3] = st.x + slantX;
        verts[n + 4] = st.y - streakLenY;
        verts[n + 5] = st.z + slantZ;
      }
      streakGeo.attributes.position.needsUpdate = true;
    },
  };
}

/** 零分配火花 / 轮胎烟 / 水雾粒子池 */
export function createEffects(scene) {
  const sparkCount = 72;
  const sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.48);
  const sparkHotMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sparkWarmMat = new THREE.MeshBasicMaterial({
    color: 0xff8d3b,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const sparks = Array.from({ length: sparkCount }, (_, idx) => {
    const m = new THREE.Mesh(sparkGeo, idx % 3 === 0 ? sparkHotMat : sparkWarmMat);
    m.visible = false;
    scene.add(m);
    return { mesh: m, life: 0, maxLife: 0.3, floorY: 0, vx: 0, vy: 0, vz: 0 };
  });

  const smokeCount = 64;
  const sTex = smokeTexture();
  const smokes = Array.from({ length: smokeCount }, () => {
    const mat = new THREE.SpriteMaterial({
      map: sTex,
      color: 0xbdd2de,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const m = new THREE.Sprite(mat);
    m.visible = false;
    scene.add(m);
    return { mesh: m, mat, life: 0, maxLife: 0.55, vx: 0, vy: 0, vz: 0, isSpray: false };
  });

  const lookTmp = new THREE.Vector3();
  let sparkCursor = 0;
  let smokeCursor = 0;

  return {
    spark(position, velDir = null, count = 6, intensity = 1) {
      for (let j = 0; j < count; j++) {
        const p = sparks[sparkCursor++ % sparkCount];
        const life = (0.2 + rnd() * 0.28) * (0.75 + intensity * 0.35);
        p.life = life;
        p.maxLife = life;
        p.floorY = position.y - 0.14;
        p.mesh.position.copy(position);
        p.mesh.visible = true;
        if (velDir) {
          p.vx = velDir.x + (rnd() - 0.5) * 4.8 * intensity;
          p.vy = Math.max(0.8, velDir.y) + (1.2 + rnd() * 4.4) * intensity;
          p.vz = velDir.z + (rnd() - 0.5) * 4.8 * intensity;
        } else {
          p.vx = (rnd() - 0.5) * 8 * intensity;
          p.vy = 2 + rnd() * 4.5 * intensity;
          p.vz = (rnd() - 0.5) * 8 * intensity;
        }
        p.mesh.scale.set(1, 1, 0.7 + rnd() * 1.15 * intensity);
      }
    },
    smoke(position, isSpray = false, vel = null) {
      const p = smokes[smokeCursor++ % smokeCount];
      p.isSpray = isSpray;
      const life = isSpray ? 0.36 + rnd() * 0.18 : 0.55 + rnd() * 0.22;
      p.life = life;
      p.maxLife = life;
      p.mesh.position.copy(position);
      const baseScale = isSpray ? 0.36 + rnd() * 0.34 : 0.58 + rnd() * 0.45;
      p.mesh.scale.setScalar(baseScale);
      p.mat.color.setHex(isSpray ? 0xd9eef8 : 0xb2c8d6);
      p.mat.opacity = isSpray ? 0.22 : 0.16;
      p.vx = vel ? vel.x * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.vy = isSpray ? 1.4 + rnd() * 1.6 : 0.45 + rnd() * 0.55;
      p.vz = vel ? vel.z * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.mesh.visible = true;
    },
    update(dt) {
      for (let i = 0; i < sparkCount; i++) {
        const p = sparks[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 17 * dt;
        if (p.mesh.position.y < p.floorY && p.vy < 0) {
          p.mesh.position.y = p.floorY;
          p.vy = -p.vy * 0.38;
          p.vx *= 0.78;
          p.vz *= 0.78;
        }
        lookTmp.set(p.mesh.position.x + p.vx, p.mesh.position.y + p.vy, p.mesh.position.z + p.vz);
        p.mesh.lookAt(lookTmp);
        const ratio = p.life / p.maxLife;
        p.mesh.scale.set(ratio * 0.9 + 0.2, ratio * 0.9 + 0.2, 0.55 + ratio * 1.25);
      }

      for (let i = 0; i < smokeCount; i++) {
        const p = smokes[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const grow = p.isSpray ? 1 + dt * 1.85 : 1 + dt * 1.15;
        p.mesh.scale.multiplyScalar(grow);
        const ratio = p.life / p.maxLife;
        p.mat.opacity = ratio * (p.isSpray ? 0.22 : 0.16);
      }
    },
  };
}
