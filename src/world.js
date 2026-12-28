import * as THREE from 'three';
import {
  getCompiledTrack,
  sampleTrackAt,
  sampleTrackPos,
  wrapS,
  signedTrackDelta,
  minDistanceToTrackXZ,
  lookAheadCorner,
} from './track.js';
import {
  createNightEnvMap,
  createTokyoStorefrontTexture,
  createTokyoTowerTexture,
  createTokyoVerticalSign,
  createTokyoHorizontalSign,
  createHighwaySignTexture,
  createSidewalkTexture,
  createCrosswalkTexture,
  createRoadArrowTexture,
  createDiamondMarkingTexture,
  createWetReflectionStreakTexture,
  createChevronBoardTexture,
  createGuardrailTexture,
  createRetainingWallTexture,
} from './textures.js';

export const MAPS = {
  akina: getCompiledTrack('akina'),
  shibuya: getCompiledTrack('shibuya'),
};

let activeMapId = 'akina';
export function setActiveMap(mapId) {
  activeMapId = MAPS[mapId] ? mapId : 'akina';
  return MAPS[activeMapId];
}
export function getActiveMap() { return MAPS[activeMapId]; }
export function getTrackLength(mapId = activeMapId) { return MAPS[mapId]?.trackLength ?? MAPS.akina.trackLength; }
export function getRoadHalf(mapId = activeMapId) { return MAPS[mapId]?.roadHalf ?? MAPS.akina.roadHalf; }
export function getMinimapData(mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return { points: tr.minimapPoints, bounds: tr.bounds, trackLength: tr.trackLength };
}
export { wrapS, signedTrackDelta, lookAheadCorner, minDistanceToTrackXZ };

export function isInTunnel(s, mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  const ss = wrapS(s, tr.trackLength);
  for (let i = 0; i < tr.tunnels.length; i++) {
    if (ss >= tr.tunnels[i][0] && ss <= tr.tunnels[i][1]) return true;
  }
  return false;
}

export function isInCrossing(s, mapId = activeMapId, margin = 18) {
  const tr = MAPS[mapId] || MAPS.akina;
  if (tr.crossingS < 0) return false;
  return Math.abs(signedTrackDelta(s, tr.crossingS, tr.trackLength)) <= margin;
}

let seed = 48721;
function resetSeed(val = 48721) { seed = val >>> 0; }
function rnd() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }

export function roadAt(s, mapId = activeMapId) {
  return sampleTrackAt(s, mapId);
}

export function roadPos(s, side = 0, elevation = 0, mapId = activeMapId) {
  return sampleTrackPos(s, side, elevation, mapId);
}

function box(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const texLoader = new THREE.TextureLoader();
const loadedTexCache = new Map();
function loadCachedTex(url, { isColor = false, repeatX = 1, repeatY = 1, maxAniso = 4 } = {}) {
  const key = `${url}|${isColor}|${repeatX}|${repeatY}`;
  if (loadedTexCache.has(key)) return loadedTexCache.get(key);
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = maxAniso;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  loadedTexCache.set(key, t);
  return t;
}

let glowMapCache = null;
function glowTexture() {
  if (glowMapCache) return glowMapCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.2, 'rgba(255,236,210,0.42)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.1)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  glowMapCache = new THREE.CanvasTexture(canvas);
  return glowMapCache;
}

let smokeTexCache = null;
function smokeTexture() {
  if (smokeTexCache) return smokeTexCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(220,236,245,0.78)');
  grad.addColorStop(0.45, 'rgba(170,198,214,0.34)');
  grad.addColorStop(1, 'rgba(120,150,170,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  smokeTexCache = new THREE.CanvasTexture(canvas);
  return smokeTexCache;
}

function createCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const c = canvas.getContext('2d');
  for (let y = 0; y < 64; y += 16) for (let x = 0; x < 256; x += 16) {
    c.fillStyle = ((x / 16 + y / 16) & 1) === 0 ? '#eef5f7' : '#0f1722';
    c.fillRect(x, y, 16, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBannerTexture(text, accent = '#ff7258') {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 96;
  const c = canvas.getContext('2d');
  c.fillStyle = '#08101a';
  c.fillRect(0, 0, 512, 96);
  c.fillStyle = accent;
  c.fillRect(0, 0, 512, 7);
  c.fillRect(0, 89, 512, 7);
  c.fillStyle = '#f2f8fa';
  c.font = '900 34px "Barlow Condensed", "Noto Sans SC", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBeatGateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 512, 192);
  const g1 = c.createLinearGradient(0, 128, 0, 192);
  g1.addColorStop(0, 'rgba(255,255,255,0)');
  g1.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  g1.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g1;
  c.fillRect(0, 134, 512, 42);
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 14;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const ax of [120, 256, 392]) {
    c.beginPath();
    c.moveTo(ax - 38, 108); c.lineTo(ax, 54); c.lineTo(ax + 38, 108);
    c.stroke();
    c.beginPath();
    c.moveTo(ax - 26, 62); c.lineTo(ax, 24); c.lineTo(ax + 26, 62);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 批量辅助：将矩阵列表高效写入单个 InstancedMesh */
function makeInstanced(parent, geo, mat, matrices, colors = null) {
  if (!matrices.length) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
    if (colors && colors[i]) mesh.setColorAt(i, colors[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  parent.add(mesh);
  return mesh;
}

/** 高对比雨夜湿滑柏油材质（深墨炭黑 + 真实 CC0 法线/粗糙度 + 动态雨水涟漪与水洼镜面） */
function createAsphaltMaterial(renderer, isShibuya) {
  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const diff = loadCachedTex('/textures/asphalt_diff.jpg', { isColor: true, repeatX: 2, repeatY: 1, maxAniso });
  const rough = loadCachedTex('/textures/asphalt_rough.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso });
  const nor = loadCachedTex('/textures/asphalt_nor.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso });

  const uniforms = {
    uTime: { value: 0 },
    uTint: { value: isShibuya ? new THREE.Vector3(0.01, 0.016, 0.028) : new THREE.Vector3(0.008, 0.015, 0.024) },
  };
  const mat = new THREE.MeshStandardMaterial({
    color: isShibuya ? 0x262d3a : 0x3a4652,
    map: diff,
    roughnessMap: rough,
    normalMap: nor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: isShibuya ? 0.34 : 0.42,
    metalness: 0.26,
    envMapIntensity: isShibuya ? 1.15 : 1.05,
    side: THREE.DoubleSide,
  });
  mat.userData.shaderUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uTint = uniforms.uTint;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWetWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uTint;
varying vec3 vWetWorldPos;
float wetPuddleMask(vec2 p) {
  return smoothstep(0.24, 0.78, sin(p.x * 0.32) * cos(p.y * 0.14) * 0.5 + 0.5 + sin(p.x * 0.68 - p.y * 0.21) * 0.25);
}
float wetRipple(vec2 p, float t, float sc) {
  vec2 uv = p * sc;
  vec2 id = floor(uv);
  vec2 gv = fract(uv) - 0.5;
  float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float ph = fract(t * 0.95 + h);
  return smoothstep(0.08, 0.0, abs(length(gv) - ph * 0.4)) * (1.0 - ph) * (1.0 - ph);
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float pMask = wetPuddleMask(vWetWorldPos.xz);
float rip = wetRipple(vWetWorldPos.xz, uTime, 0.58);
roughnessFactor = clamp(mix(roughnessFactor, 0.07, pMask * 0.78) - rip * 0.05, 0.06, 0.88);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float nDotV = max(dot(normalize(normal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))), 0.0);
float fres = pow(max(0.0001, 1.0 - nDotV), 4.0);
totalEmissiveRadiance += uTint * (fres * 0.62 + wetPuddleMask(vWetWorldPos.xz) * 0.18);`
      );
  };
  mat.customProgramCacheKey = () => `akina-rain-asphalt-v3-${isShibuya ? 'shibuya' : 'akina'}`;
  return mat;
}

function createConcreteMaterial(renderer, tint = 0x76828e) {
  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  return new THREE.MeshStandardMaterial({
    color: tint,
    map: loadCachedTex('/textures/concrete_diff.jpg', { isColor: true, repeatX: 2, repeatY: 1, maxAniso }),
    roughnessMap: loadCachedTex('/textures/concrete_rough.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso }),
    normalMap: loadCachedTex('/textures/concrete_nor.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso }),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.85,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
}

function roadRibbon(parent, side1, side2, mat, elevation = 0, step = 2.5, uvScaleX = 12.5, uvScaleY = 12, mapId = activeMapId) {
  const len = MAPS[mapId].trackLength;
  const segs = Math.max(64, Math.round(len / step));
  const vRepeat = Math.max(1, Math.round(len / uvScaleY));
  const verts = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const s = i === segs ? 0 : (i / segs) * len;
    const p = roadAt(s, mapId);
    const vCoord = (i / segs) * vRepeat;
    for (const side of [side1, side2]) {
      verts.push(p.x + p.rightX * side, p.y + elevation, p.z + p.rightZ * side);
      normals.push(0, 1, 0);
      uvs.push((side - side1) / uvScaleX, vCoord);
    }
    if (i > 0) {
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
  parent.add(mesh);
  return mesh;
}

function createStartFinishGantry(parent, sPos, label, accent, mapId) {
  const p = roadAt(sPos, mapId);
  const rh = MAPS[mapId].roadHalf;
  const g = new THREE.Group();
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.heading;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x16202a, metalness: 0.78, roughness: 0.36 });

  for (const side of [-1, 1]) {
    box(g, darkMetal, 0.46, 7.4, 0.46, side * (rh + 1.15), 3.7, 0);
    box(g, darkMetal, 0.88, 0.65, 0.88, side * (rh + 1.15), 0.32, 0);
  }
  box(g, darkMetal, (rh + 1.45) * 2, 0.46, 0.5, 0, 7.25, 0);
  box(g, darkMetal, (rh + 1.45) * 2, 0.16, 0.16, 0, 5.2, 0);

  const bannerMat = new THREE.MeshBasicMaterial({ map: createBannerTexture(label, accent), toneMapped: false, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.9), bannerMat);
  banner.position.set(0, 6.28, 0.28);
  g.add(banner);
  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.9), bannerMat);
  bannerBack.position.set(0, 6.28, -0.28);
  bannerBack.rotation.y = Math.PI;
  g.add(bannerBack);

  const line = new THREE.Mesh(new THREE.PlaneGeometry(rh * 2, 2.3), new THREE.MeshBasicMaterial({ map: createCheckerTexture(), side: THREE.DoubleSide }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.048, 0);
  g.add(line);
  parent.add(g);
}

function createTunnels(parent, lamps, mapId, concreteMat) {
  const rh = MAPS[mapId].roadHalf;
  const isShibuya = mapId === 'shibuya';
  const stripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x9ceeff : 0xffb866, toneMapped: false });
  const sideStripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x38d8ff : 0xff9442, toneMapped: false });
  const wallGeo = new THREE.BoxGeometry(1.0, 6.5, 5.4);
  const roofGeo = new THREE.BoxGeometry((rh + 1.55) * 2, 0.88, 5.4);
  const stripGeo = new THREE.BoxGeometry(3.6, 0.12, 0.45);
  const sideStripGeo = new THREE.BoxGeometry(0.1, 0.14, 4.4);
  const dummy = new THREE.Object3D();

  for (const [start, end] of MAPS[mapId].tunnels) {
    const segs = Math.ceil((end - start) / 5);
    const walls = new THREE.InstancedMesh(wallGeo, concreteMat, segs * 2);
    const roofs = new THREE.InstancedMesh(roofGeo, concreteMat, segs);
    const strips = new THREE.InstancedMesh(stripGeo, stripMat, Math.ceil((end - start) / 10) + 1);
    const sideStrips = new THREE.InstancedMesh(sideStripGeo, sideStripMat, segs * 2);
    let wi = 0, ri = 0, si = 0, li = 0;

    for (let s = start; s < end; s += 5) {
      const p = roadAt(s + 2.5, mapId);
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + p.rightX * side * (rh + 1.1), p.y + 3.2, p.z + p.rightZ * side * (rh + 1.1));
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walls.setMatrixAt(wi++, dummy.matrix);

        dummy.position.set(p.x + p.rightX * side * (rh + 0.55), p.y + 1.85, p.z + p.rightZ * side * (rh + 0.55));
        dummy.updateMatrix();
        sideStrips.setMatrixAt(li++, dummy.matrix);
      }
      dummy.position.set(p.x, p.y + 6.45, p.z);
      dummy.rotation.set(0, p.heading, 0);
      dummy.updateMatrix();
      roofs.setMatrixAt(ri++, dummy.matrix);

      if (Math.floor((s - start) / 5) % 2 === 0 && si < strips.count) {
        dummy.position.set(p.x, p.y + 5.96, p.z);
        dummy.rotation.set(0, p.heading, 0);
        dummy.updateMatrix();
        strips.setMatrixAt(si++, dummy.matrix);
        lamps.push({ s: wrapS(s + 2.5, MAPS[mapId].trackLength), point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true, color: isShibuya ? 0x8ae8ff : 0xffaa55 });
      }
    }
    walls.count = wi; roofs.count = ri; strips.count = si; sideStrips.count = li;
    walls.computeBoundingSphere(); roofs.computeBoundingSphere(); strips.computeBoundingSphere(); sideStrips.computeBoundingSphere();
    parent.add(walls, roofs, strips, sideStrips);
  }
}

/**
 * 彻底重做【赛博涩谷】：高对比度雨夜东京街景（全 InstancedMesh 合批，低 DrawCalls + 电影质感）
 * - 切砖人行道 + 1F 东京商业裙楼（便利店/拉面/橱窗/卷帘门/贩卖机）
 * - 3 款高低错落塔楼 + 退台顶冠 + 空调冷却塔 + 红色航标灯
 * - 8 款清晰高排版 3D 竖排霓虹灯箱店招（带金属背壳与支架）+ 4 款横幅灯箱
 * - 远景东京高楼天际线剪影群
 * - 涩谷全向十字路口 + L 型悬臂红绿灯龙门 + 菱形预告标线 + 路面导向箭头 + 湿滑路面垂直倒影光柱
 */
function buildShibuyaCity(parent, lamps) {
  const tr = MAPS.shibuya;
  const len = tr.trackLength;
  const rh = tr.roadHalf;
  const crossS = tr.crossingS;

  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x161d28, metalness: 0.78, roughness: 0.34 });
  const darkHousing = new THREE.MeshStandardMaterial({ color: 0x0d121a, metalness: 0.62, roughness: 0.48 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x111724, roughness: 0.62, metalness: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2b4e, toneMapped: false });

  // 城市无缝暗色基底（消除建筑底部悬空黑洞）
  const cityFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.88, metalness: 0.08 })
  );
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.position.set(160, -3.3, 0);
  parent.add(cityFloor);

  // 道路两侧切砖人行道（宽度 5.4m，紧贴护栏托住所有商业裙楼底座）
  const sidewalkTex = createSidewalkTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.56,
    metalness: 0.14,
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });
  roadRibbon(parent, -(rh + 5.8), -(rh + 0.18), sidewalkMat, 0.12, 3.0, 3.2, 6.0, 'shibuya');
  roadRibbon(parent, rh + 0.18, rh + 5.8, sidewalkMat, 0.12, 3.0, 3.2, 6.0, 'shibuya');

  // 1F 商业裙楼材质（4 格真实东京商业立面）
  const storefrontTex = createTokyoStorefrontTexture();
  const storefrontMat = new THREE.MeshStandardMaterial({
    map: storefrontTex,
    emissiveMap: storefrontTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.62,
    roughness: 0.45,
    metalness: 0.25,
  });

  // 3 款中高层东京建筑立面材质（克制低饱和深暗底色，无廉价波点）
  const towerMats = [0, 1, 2].map((style) => {
    const tex = createTokyoTowerTexture(style);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: style === 0 ? 0.58 : style === 1 ? 0.52 : 0.48,
      roughness: style === 0 ? 0.24 : 0.48,
      metalness: style === 0 ? 0.65 : 0.35,
      envMapIntensity: 0.85,
    });
  });

  // 8 款清晰有版式的东京竖排霓虹灯箱招牌（克制高级单色高对比配色）
  const vSignSpecs = [
    { chars: ['渋', '谷', '電', '脳'], tag: 'SHIBUYA', sub: 'CENTER ST', bg: '#0c0712', border: '#ff2e6d', fg: '#fff6fa', accent: '#ff2e6d', streak: 0xff2e6d },
    { chars: ['深', '夜', '珈', '琲'], tag: '24H OPEN', sub: 'COFFEE BAR', bg: '#130d07', border: '#ffaa42', fg: '#fff6e8', accent: '#ffaa42', streak: 0xffa83c },
    { chars: ['明', '治', '通', '館'], tag: 'BLDG 04', sub: 'MEIJI DORI', bg: '#0a1019', border: '#d8e8f5', fg: '#f4faff', accent: '#c8dff0', streak: 0x9ed8ff },
    { chars: ['電', '脳', '音', '響'], tag: 'B1F-4F', sub: 'AUDIO LAB', bg: '#06121b', border: '#2de4ff', fg: '#ebfbff', accent: '#2de4ff', streak: 0x36e6ff },
    { chars: ['夜', '間', '整', '備'], tag: 'GARAGE', sub: 'SPEED SHOP', bg: '#14090e', border: '#ff594a', fg: '#fff2f0', accent: '#ff594a', streak: 0xff5a4a },
    { chars: ['表', '参', '道', '廊'], tag: 'GALLERY', sub: 'OMOTESANDO', bg: '#071414', border: '#38e6b4', fg: '#ecfff9', accent: '#38e6b4', streak: 0x38e6b4 },
    { chars: ['東', '京', '拉', '麺'], tag: 'NOODLE', sub: 'TOKYO LATE', bg: '#150c08', border: '#ff8a36', fg: '#fff5ea', accent: '#ff8a36', streak: 0xff9440 },
    { chars: ['原', '宿', '駅', '前'], tag: 'STATION', sub: 'HARAJUKU', bg: '#0a0e1b', border: '#6b8eff', fg: '#f0f4ff', accent: '#6b8eff', streak: 0x6b94ff },
  ];
  const vSignMats = vSignSpecs.map((sp) => new THREE.MeshBasicMaterial({ map: createTokyoVerticalSign(sp), toneMapped: false, side: THREE.DoubleSide }));

  // 4 款横排招牌灯箱
  const hSignSpecs = [
    { title: '渋谷センター街', sub: 'SHIBUYA MIDNIGHT LOOP', bg: '#0b0a14', accent: '#ff346c', fg: '#ffffff' },
    { title: '24H 駐車場 // P', sub: 'OPEN ALL NIGHT · B2F', bg: '#08121c', accent: '#36e4ff', fg: '#eefaff' },
    { title: '東京夜間整備', sub: 'TURBO & DRIFT TUNING', bg: '#120d0a', accent: '#ffaa44', fg: '#fff7eb' },
    { title: '青山スタジオ', sub: 'AOYAMA DESIGN DISTRICT', bg: '#0b1018', accent: '#c8ddf0', fg: '#f5faff' },
  ];
  const hSignMats = hSignSpecs.map((sp) => new THREE.MeshBasicMaterial({ map: createTokyoHorizontalSign(sp), toneMapped: false, side: THREE.DoubleSide }));

  // 收集批量 InstancedMesh 矩阵（大幅压低 Draw Calls）
  const dummy = new THREE.Object3D();
  const baseMatrices = [];
  const awningMatrices = [];
  const towerBatches = [[], [], []];
  const crownMatrices = [];
  const roofUnitMatrices = [];
  const beaconMatrices = [];
  const signFrameMatrices = [];
  const signBracketMatrices = [];
  const vSignBatches = vSignSpecs.map(() => []);
  const hSignBatches = hSignSpecs.map(() => []);
  const wetStreakMatrices = [];
  const wetStreakColors = [];
  const bollardMatrices = [];

  const pushM = (arr, px, py, pz, ry, sx, sy, sz) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  // 沿环线布置高低错落的东京商业建筑群（每 26m 一排，含净空检测零穿帮）
  for (let s = 12; s < len - 8; s += 26) {
    if (isInCrossing(s, 'shibuya', 32) || isInTunnel(s, 'shibuya')) continue;
    const p = roadAt(s, 'shibuya');
    const heading = p.heading;
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);

    for (const side of [-1, 1]) {
      const w = 10 + rnd() * 7.5;
      const d = 15 + rnd() * 8.5;
      // 明显高低错落：25% 低矮 3-4 层商楼(14-22m)、45% 中高层(26-44m)、30% 标志摩天楼(48-76m)
      const tierR = rnd();
      const h = tierR < 0.25 ? 14 + rnd() * 8 : tierR < 0.7 ? 26 + rnd() * 18 : 48 + rnd() * 28;
      const baseDist = rh + 5.6 + w * 0.5 + rnd() * 1.4;
      const bx = p.x + p.rightX * side * baseDist;
      const bz = p.z + p.rightZ * side * baseDist;

      // 闭环净空检测：确保不侵入其他赛段
      if (minDistanceToTrackXZ(bx, bz, 'shibuya') < rh + w * 0.5 + 4.4) continue;

      const by = p.y - 3.0; // 底部扎进地面，绝不悬空
      const podiumH = 8.4; // 含地下 3m 延伸 + 地上 5.4m 1F商业层
      pushM(baseMatrices, bx, by + podiumH * 0.5, bz, heading, w + 0.5, podiumH, d + 0.4);

      // 挑出人行道上方的商业雨棚
      const frontOff = -side * (w * 0.5 + 0.75);
      pushM(
        awningMatrices,
        bx + p.rightX * frontOff,
        p.y + 4.35,
        bz + p.rightZ * frontOff,
        heading,
        1.15,
        0.22,
        d * 0.94
      );

      // 中高层塔体（随机 3 款真实东京立面）
      const styleIdx = Math.floor(rnd() * 3);
      pushM(towerBatches[styleIdx], bx, by + podiumH + h * 0.5, bz, heading, w, h, d);

      // 退台顶层机房 + 水箱/冷却塔 + 红色航标灯
      const topH = 3.2 + rnd() * 6.5;
      pushM(crownMatrices, bx, by + podiumH + h + topH * 0.5, bz, heading, w * 0.66, topH, d * 0.64);
      pushM(roofUnitMatrices, bx + fx * (d * 0.16), by + podiumH + h + topH + 1.1, bz + fz * (d * 0.16), heading, w * 0.24, 2.2, d * 0.22);
      if (h > 36) {
        pushM(beaconMatrices, bx, by + podiumH + h + topH + 2.6, bz, heading, 0.42, 0.42, 0.42);
      }

      // 立体 3D 竖排霓虹灯箱招牌（面向来车方向斜伸出墙外，真正东京街景灵魂！）
      if (rnd() > 0.18) {
        const sIdx = Math.floor(rnd() * vSignSpecs.length);
        const signH = 7.2 + rnd() * 5.2;
        const signW = 2.0 + rnd() * 0.55;
        const signY = p.y + 6.4 + rnd() * Math.min(11, h * 0.45);
        const zShift = (rnd() - 0.5) * d * 0.48;
        const protrude = -side * (w * 0.5 + 1.35);
        const sx = bx + p.rightX * protrude + fx * zShift;
        const sz = bz + p.rightZ * protrude + fz * zShift;

        // 金属灯箱厚度背壳 + 墙面连接支架
        pushM(signFrameMatrices, sx, signY, sz, heading, signW + 0.14, signH + 0.14, 0.34);
        const brOff = -side * (w * 0.5 + 0.65);
        pushM(signBracketMatrices, bx + p.rightX * brOff + fx * zShift, signY + signH * 0.28, bz + p.rightZ * brOff + fz * zShift, heading, 1.4, 0.12, 0.12);
        pushM(signBracketMatrices, bx + p.rightX * brOff + fx * zShift, signY - signH * 0.28, bz + p.rightZ * brOff + fz * zShift, heading, 1.4, 0.12, 0.12);

        // 双面发光灯箱正面与背面（垂直于赛道，正对玩家来车视野极度清晰！）
        pushM(vSignBatches[sIdx], sx - fx * 0.19, signY, sz - fz * 0.19, heading, signW, signH, 1);
        pushM(vSignBatches[sIdx], sx + fx * 0.19, signY, sz + fz * 0.19, heading + Math.PI, signW, signH, 1);

        // 在招牌下方潮湿路面上投下一条克制的竖向湿路反射光带
        if (rnd() > 0.38) {
          const roadRefX = p.x + p.rightX * side * (rh - 1.65) + fx * zShift;
          const roadRefZ = p.z + p.rightZ * side * (rh - 1.65) + fz * zShift;
          dummy.position.set(roadRefX, p.y + 0.032, roadRefZ);
          dummy.rotation.set(-Math.PI / 2, 0, heading);
          dummy.scale.set(2.4, 14.5, 1);
          dummy.updateMatrix();
          wetStreakMatrices.push(dummy.matrix.clone());
          wetStreakColors.push(new THREE.Color(vSignSpecs[sIdx].streak));
        }
      }

      // 横排门头商业灯箱（40% 概率）
      if (rnd() > 0.55) {
        const hIdx = Math.floor(rnd() * hSignSpecs.length);
        const faceOff = -side * (w * 0.5 + 0.32);
        const hsx = bx + p.rightX * faceOff;
        const hsz = bz + p.rightZ * faceOff;
        const rotY = side > 0 ? heading - Math.PI / 2 : heading + Math.PI / 2;
        pushM(hSignBatches[hIdx], hsx, p.y + 5.85, hsz, rotY, Math.min(9.5, d * 0.65), 2.15, 1);
      }
    }
  }

  // 远景东京高楼天际线剪影（环线外围 280m~480m，赋予宏大都市纵深）
  const farSkyMatrices = [];
  const farBeaconMatrices = [];
  const farMat = new THREE.MeshBasicMaterial({ color: 0x0b1222 });
  for (let i = 0; i < 68; i++) {
    const ang = (i / 68) * Math.PI * 2 + (rnd() - 0.5) * 0.05;
    const dist = 340 + rnd() * 145;
    const fx = 165 + Math.cos(ang) * dist;
    const fz = 10 + Math.sin(ang) * dist;
    if (minDistanceToTrackXZ(fx, fz, 'shibuya') < 90) continue;
    const fw = 22 + rnd() * 26;
    const fd = 22 + rnd() * 26;
    const fh = 72 + rnd() * 98;
    pushM(farSkyMatrices, fx, -6 + fh * 0.5, fz, rnd() * Math.PI, fw, fh, fd);
    if (fh > 110) pushM(farBeaconMatrices, fx, -6 + fh + 0.8, fz, 0, 0.9, 0.9, 0.9);
  }
  makeInstanced(parent, new THREE.BoxGeometry(1, 1, 1), farMat, farSkyMatrices);
  makeInstanced(parent, new THREE.BoxGeometry(1, 1, 1), beaconMat, farBeaconMatrices);

  // 合批提交所有建筑与招牌 InstancedMesh（极大压缩 Draw Calls）
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  makeInstanced(parent, unitBox, storefrontMat, baseMatrices);
  makeInstanced(parent, unitBox, darkHousing, awningMatrices);
  towerBatches.forEach((mats, idx) => makeInstanced(parent, unitBox, towerMats[idx], mats));
  makeInstanced(parent, unitBox, crownMat, crownMatrices);
  makeInstanced(parent, unitBox, darkHousing, roofUnitMatrices);
  makeInstanced(parent, unitBox, beaconMat, beaconMatrices);
  makeInstanced(parent, unitBox, darkHousing, signFrameMatrices);
  makeInstanced(parent, unitBox, darkSteel, signBracketMatrices);
  vSignBatches.forEach((mats, idx) => makeInstanced(parent, unitPlane, vSignMats[idx], mats));
  hSignBatches.forEach((mats, idx) => makeInstanced(parent, unitPlane, hSignMats[idx], mats));

  // 路面导向箭头 + 菱形预告标线 + 急弯箭头导向牌
  const arrowStraightMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('straight'), transparent: true, depthWrite: false });
  const arrowLeftMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('left'), transparent: true, depthWrite: false });
  const arrowRightMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('right'), transparent: true, depthWrite: false });
  const diamondMat = new THREE.MeshBasicMaterial({ map: createDiamondMarkingTexture(), transparent: true, depthWrite: false });

  const straightArrowMats = [];
  const leftArrowMats = [];
  const rightArrowMats = [];
  const diamondMats = [];

  for (let s = 35; s < len - 25; s += 75) {
    if (isInCrossing(s, 'shibuya', 28) || isInTunnel(s, 'shibuya')) continue;
    const p = roadAt(s, 'shibuya');
    const ahead = roadAt(s + 55, 'shibuya');
    const targetArr = ahead.curvature > 0.0085 ? leftArrowMats : ahead.curvature < -0.0085 ? rightArrowMats : straightArrowMats;
    for (const laneOff of [-3.5, 3.5]) {
      const lp = roadPos(s, laneOff, 0.044, 'shibuya');
      dummy.position.copy(lp);
      dummy.rotation.set(-Math.PI / 2, 0, p.heading);
      dummy.scale.set(1.65, 3.8, 1);
      dummy.updateMatrix();
      targetArr.push(dummy.matrix.clone());
    }
  }
  // 十字路口前两组经典日本白色菱形减速标线 (◊)
  for (const deltaS of [-56, -34, 34, 56]) {
    const ds = wrapS(crossS + deltaS, len);
    const p = roadAt(ds, 'shibuya');
    for (const laneOff of [-3.5, 3.5]) {
      const lp = roadPos(ds, laneOff, 0.044, 'shibuya');
      dummy.position.copy(lp);
      dummy.rotation.set(-Math.PI / 2, 0, p.heading);
      dummy.scale.set(1.8, 4.4, 1);
      dummy.updateMatrix();
      diamondMats.push(dummy.matrix.clone());
    }
  }
  makeInstanced(parent, unitPlane, arrowStraightMat, straightArrowMats);
  makeInstanced(parent, unitPlane, arrowLeftMat, leftArrowMats);
  makeInstanced(parent, unitPlane, arrowRightMat, rightArrowMats);
  makeInstanced(parent, unitPlane, diamondMat, diamondMats);

  // 都市急弯外侧高对比反光箭头指示牌（>>> / <<<）
  const chevRightMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(true), toneMapped: false, side: THREE.DoubleSide });
  const chevLeftMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(false), toneMapped: false, side: THREE.DoubleSide });
  const chevPostMats = [];
  const chevRightMats = [];
  const chevLeftMats = [];
  for (let s = 18; s < len; s += 16) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 28)) continue;
    const p = roadAt(s, 'shibuya');
    if (Math.abs(p.curvature) < 0.009) continue;
    const isRightTurn = p.curvature < 0;
    const outerSide = isRightTurn ? -1 : 1;
    const bp = roadPos(s, outerSide * (rh + 1.1), 0, 'shibuya');
    pushM(chevPostMats, bp.x, bp.y + 1.25, bp.z, p.heading, 0.1, 2.5, 0.1);
    const boardRot = p.heading + (isRightTurn ? -0.35 : 0.35);
    pushM(isRightTurn ? chevRightMats : chevLeftMats, bp.x, bp.y + 2.25, bp.z, boardRot, 1.85, 0.92, 1);
  }
  makeInstanced(parent, unitBox, darkSteel, chevPostMats);
  makeInstanced(parent, unitPlane, chevRightMat, chevRightMats);
  makeInstanced(parent, unitPlane, chevLeftMat, chevLeftMats);

  // 涩谷全向十字路口核心（高架导视牌 + 四角 L 型悬臂红绿灯 + 斑马线 + 红绿灯潮汐窗口）
  const cp = roadAt(crossS, 'shibuya');
  const crossGroup = new THREE.Group();
  crossGroup.position.set(cp.x, cp.y, cp.z);
  crossGroup.rotation.y = cp.heading;

  const sideRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 26),
    new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.36, metalness: 0.24 })
  );
  sideRoad.rotation.x = -Math.PI / 2;
  sideRoad.position.y = 0.012;
  crossGroup.add(sideRoad);

  const crosswalk = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 25),
    new THREE.MeshBasicMaterial({ map: createCrosswalkTexture(), transparent: true, depthWrite: false })
  );
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.y = 0.048;
  crossGroup.add(crosswalk);

  // 进场高架绿色东京导视龙门牌（略抬高留出路口正前方红绿灯视野）
  const guideGantry = new THREE.Group();
  guideGantry.position.set(0, 0, 26);
  for (const sx of [-rh - 1.2, rh + 1.2]) box(guideGantry, darkSteel, 0.36, 8.4, 0.36, sx, 4.2, 0);
  box(guideGantry, darkSteel, (rh + 1.45) * 2, 0.38, 0.38, 0, 8.25, 0);
  const gBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 2.75),
    new THREE.MeshBasicMaterial({ map: createHighwaySignTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  gBoard.position.set(0, 7.4, 0.28);
  guideGantry.add(gBoard);
  crossGroup.add(guideGantry);

  // 路口四角真实 L 型悬臂信号灯杆 + 三色信号灯箱
  const signalLampMat = new THREE.MeshBasicMaterial({ color: 0x36ff9d, toneMapped: false });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x111722, metalness: 0.7, roughness: 0.4 });
  for (const [cx, cz, armDir] of [[-rh - 1.5, -13.8, 1], [rh + 1.5, -13.8, -1], [-rh - 1.5, 13.8, 1], [rh + 1.5, 13.8, -1]]) {
    box(crossGroup, darkSteel, 0.24, 7.0, 0.24, cx, 3.5, cz);
    box(crossGroup, darkSteel, 6.2, 0.18, 0.18, cx + armDir * 3.1, 6.75, cz);
    box(crossGroup, housingMat, 1.9, 0.65, 0.42, cx + armDir * 4.5, 6.75, cz);
    box(crossGroup, signalLampMat, 1.65, 0.36, 0.46, cx + armDir * 4.5, 6.75, cz);
  }

  // 路口四角标志商业大厦（包裹全向十字路口，彻底填满涩谷街区包围感）
  const cornerDefs = [
    [-25, -24, 18, 46, 18, 0, 0],
    [25, -24, 18, 54, 18, 1, 3],
    [-25, 24, 18, 38, 18, 2, 1],
    [25, 24, 18, 48, 18, 0, 4],
  ];
  for (const [bx, bz, bw, bh, bd, tIdx, sIdx] of cornerDefs) {
    box(crossGroup, storefrontMat, bw + 0.6, 8.2, bd + 0.6, bx, 1.1, bz);
    box(crossGroup, towerMats[tIdx], bw, bh, bd, bx, 5.2 + bh * 0.5, bz);
    box(crossGroup, crownMat, bw * 0.66, 5.5, bd * 0.66, bx, 5.2 + bh + 2.75, bz);
    box(crossGroup, beaconMat, 0.55, 0.55, 0.55, bx, 5.2 + bh + 5.9, bz);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 14.5), vSignMats[sIdx]);
    scr.position.set(bx - Math.sign(bx) * (bw * 0.5 + 1.1), 13.5, bz - Math.sign(bz) * (bd * 0.35));
    scr.lookAt(0, 12, 22);
    crossGroup.add(scr);
  }

  // 红绿灯潮汐窗口激光警戒线（克制半透明）
  const laserWall = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 2.5),
    new THREE.MeshBasicMaterial({ color: 0xff2868, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  laserWall.position.set(0, 1.35, 0);
  laserWall.visible = false;
  crossGroup.add(laserWall);

  const crossCars = [
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.85), new THREE.MeshStandardMaterial({ color: 0x1a2232, emissive: 0xff3c78, emissiveIntensity: 0.85, roughness: 0.3 })),
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.85), new THREE.MeshStandardMaterial({ color: 0x1a2232, emissive: 0x3ce8ff, emissiveIntensity: 0.85, roughness: 0.3 })),
  ];
  crossCars[0].position.set(-28, 0.55, -4.5);
  crossCars[1].position.set(28, 0.55, 4.5);
  crossGroup.add(crossCars[0], crossCars[1]);
  parent.add(crossGroup);

  // 现代钢桁架人行天桥（3 座，带护栏与低调冷青边灯）
  const bridgeAccentCyan = new THREE.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false });
  const bridgeAccentRed = new THREE.MeshBasicMaterial({ color: 0xff3b6e, toneMapped: false });
  for (const ratio of [0.33, 0.78]) {
    const bridgeS = ratio * len;
    if (isInTunnel(bridgeS, 'shibuya') || isInCrossing(bridgeS, 'shibuya', 32)) continue;
    const bp = roadAt(bridgeS, 'shibuya');
    const bg = new THREE.Group();
    bg.position.set(bp.x, bp.y, bp.z);
    bg.rotation.y = bp.heading;
    const span = rh * 2 + 5.6;
    box(bg, darkSteel, span, 1.45, 3.0, 0, 6.9, 0);
    box(bg, darkHousing, span - 0.6, 0.95, 3.16, 0, 7.55, 0);
    box(bg, bridgeAccentCyan, span - 0.2, 0.1, 0.1, 0, 6.22, 1.54);
    box(bg, bridgeAccentRed, span - 0.2, 0.1, 0.1, 0, 6.22, -1.54);
    for (const side of [-1, 1]) box(bg, darkSteel, 0.68, 7.4, 0.68, side * (rh + 2.5), 3.7, 0);
    parent.add(bg);
  }

  // 东京弧臂高杆路灯 + 人行道防撞柱 + 路灯下湿滑沥青纵向倒影（全部 InstancedMesh 合批）
  const poleMatrices = [];
  const armMatrices = [];
  const bulbWarmMats = [];
  const bulbCoolMats = [];
  const haloMatWarm = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffbe76, transparent: true, opacity: 0.68, depthWrite: false, blending: THREE.AdditiveBlending });
  const haloMatCool = new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9ce8ff, transparent: true, opacity: 0.64, depthWrite: false, blending: THREE.AdditiveBlending });

  for (let s = 26; s < len - 14; s += 46) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 24)) continue;
    const idx = Math.floor(s / 46);
    const side = idx % 2 === 0 ? 1 : -1;
    const isWarm = idx % 3 === 0;
    const colHex = isWarm ? 0xffbb6e : 0x9ce8ff;
    const p = roadAt(s, 'shibuya');
    const base = roadPos(s, side * (rh + 1.45), 0, 'shibuya');

    pushM(poleMatrices, base.x, base.y + 3.65, base.z, p.heading, 0.14, 7.3, 0.14);
    const armX = base.x - p.rightX * side * 1.1;
    const armZ = base.z - p.rightZ * side * 1.1;
    pushM(armMatrices, armX, base.y + 7.25, armZ, p.heading, 2.3, 0.13, 0.13);

    const bulbX = base.x - p.rightX * side * 2.05;
    const bulbZ = base.z - p.rightZ * side * 2.05;
    const bulbY = base.y + 7.12;
    pushM(isWarm ? bulbWarmMats : bulbCoolMats, bulbX, bulbY, bulbZ, p.heading, 0.95, 0.1, 0.42);

    const halo = new THREE.Sprite(isWarm ? haloMatWarm : haloMatCool);
    halo.scale.set(4.6, 4.6, 1);
    halo.position.set(bulbX, bulbY, bulbZ);
    parent.add(halo);

    // 路灯下湿滑柏油纵向倒影光柱
    dummy.position.set(p.x + p.rightX * side * (rh - 2.3), p.y + 0.034, p.z + p.rightZ * side * (rh - 2.3));
    dummy.rotation.set(-Math.PI / 2, 0, p.heading);
    dummy.scale.set(3.2, 17.5, 1);
    dummy.updateMatrix();
    wetStreakMatrices.push(dummy.matrix.clone());
    wetStreakColors.push(new THREE.Color(colHex));

    lamps.push({ s, point: new THREE.Vector3(bulbX, bulbY - 0.3, bulbZ), isTunnel: false, color: colHex });
  }

  // 人行道边缘防撞柱
  for (let s = 10; s < len; s += 14) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 20)) continue;
    const p = roadAt(s, 'shibuya');
    for (const side of [-1, 1]) {
      const bp = roadPos(s, side * (rh + 1.05), 0.48, 'shibuya');
      pushM(bollardMatrices, bp.x, bp.y, bp.z, p.heading, 0.11, 0.96, 0.11);
    }
  }

  makeInstanced(parent, unitBox, darkSteel, poleMatrices);
  makeInstanced(parent, unitBox, darkSteel, armMatrices);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffd094, toneMapped: false }), bulbWarmMats);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xd4f6ff, toneMapped: false }), bulbCoolMats);
  makeInstanced(parent, unitBox, new THREE.MeshStandardMaterial({ color: 0x3b485a, metalness: 0.72, roughness: 0.35 }), bollardMatrices);

  // 合批渲染所有湿滑路面纵向倒影光柱（单次 Draw Call！）
  const wetStreakMat = new THREE.MeshBasicMaterial({
    map: createWetReflectionStreakTexture(),
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  makeInstanced(parent, unitPlane, wetStreakMat, wetStreakMatrices, wetStreakColors);

  return { signalLampMat, laserWall, crossCars, state: 'green', cycle: 0, crossS };
}

/** 创建连绵起伏的远山山脊剪影环幕（彻底替代廉价 ConeGeometry 圆锥远山） */
function createMountainRidgeRing(parent, radius, baseY, minH, maxH, colorHex, seedOffset = 0) {
  const segs = 128;
  const verts = [];
  const indices = [];
  const cx = 145;
  const cz = 55;
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const ridge =
      Math.sin(t * 3 + seedOffset) * 0.36 +
      Math.sin(t * 7 + seedOffset * 1.7) * 0.28 +
      Math.sin(t * 13 + seedOffset * 2.3) * 0.18 +
      Math.sin(t * 23 + seedOffset * 0.9) * 0.1;
    const h = minH + (ridge * 0.5 + 0.5) * (maxH - minH);
    const x = cx + Math.cos(t) * radius;
    const z = cz + Math.sin(t) * radius;
    verts.push(x, baseY, z);
    verts.push(x, baseY + h, z);
    if (i > 0) {
      const n = verts.length / 3;
      indices.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide }));
  parent.add(mesh);
  return mesh;
}

/**
 * 深度润色【秋名山】：
 * - 真实带泄水孔山壁挡土墙 + 顶部防落石护坡立柱
 * - 成组高对比黑黄弯道箭头指示牌 (>>> / <<<)
 * - 弯道加密猫眼反光柱（白杆 + 橙红反光头）
 * - 多层次深暗雨夜针叶杉木林 + 路侧暗灌木丛 + 连续起伏远山山脊环幕
 * - 暖橙钠灯双臂灯柱 + 湿滑山道纵向暖橙倒影光池
 */
function buildAkinaProps(parent, lamps) {
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x16222c, metalness: 0.74, roughness: 0.38 });
  const trunkMat = new THREE.MeshBasicMaterial({ color: 0x0a1116 });
  // 深墨雨夜针叶林色调（高对比深暗剪影，摆脱廉价明亮塑料绿圆锥！）
  const pineLow = new THREE.MeshBasicMaterial({ color: 0x07131a });
  const pineMid = new THREE.MeshBasicMaterial({ color: 0x0b1c24 });
  const pineTop = new THREE.MeshBasicMaterial({ color: 0x102730 });
  const bushMat = new THREE.MeshBasicMaterial({ color: 0x08161d });
  const len = MAPS.akina.trackLength;
  const rh = MAPS.akina.roadHalf;

  // 山谷深色底面
  const valleyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshBasicMaterial({ color: 0x040a11 })
  );
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.set(145, -11, 55);
  parent.add(valleyFloor);

  // 两层连绵起伏远山山脊轮廓
  createMountainRidgeRing(parent, 350, -14, 28, 86, 0x0a1622, 1.1);
  createMountainRidgeRing(parent, 445, -16, 48, 128, 0x07101a, 3.7);

  // 多层自然错落雨夜杉木林 + 路侧低矮暗灌木丛（偏心多冠叠合，告别整齐几何三角锥）
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 1.8, 5);
  const coneLow = new THREE.ConeGeometry(1.55, 2.8, 7);
  const coneMid = new THREE.ConeGeometry(1.18, 2.5, 7);
  const coneTop = new THREE.ConeGeometry(0.78, 2.2, 7);
  const bushGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const obj = new THREE.Object3D();

  const trunkMats = [], lowMats = [], midMats = [], topMats = [], bushMats = [];
  for (let s = 3; s < len; s += 3.8) {
    for (const side of [-1, 1]) {
      if (rnd() < 0.2) continue;
      // 靠山外侧多放树，近处加灌木增加纵深密度
      const dist = 10.6 + rnd() * 34;
      if (isInTunnel(s, 'akina') && dist < 18) continue;
      const p = roadPos(s + (rnd() - 0.5) * 4.0, side * dist, -0.4, 'akina');
      if (minDistanceToTrackXZ(p.x, p.z, 'akina') < rh + 3.6) continue;

      const sz = 0.85 + rnd() * 1.9;
      const leanX = (rnd() - 0.5) * 0.14;
      const leanZ = (rnd() - 0.5) * 0.14;
      const rotY = rnd() * 6.28;

      obj.rotation.set(leanX, rotY, leanZ);
      obj.scale.set(sz * (0.9 + rnd() * 0.25), sz * (0.95 + rnd() * 0.35), sz * (0.9 + rnd() * 0.25));
      obj.position.set(p.x, p.y + 0.9 * sz, p.z); obj.updateMatrix(); trunkMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.35, p.y + 2.3 * sz, p.z + (rnd() - 0.5) * 0.35); obj.updateMatrix(); lowMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.28, p.y + 3.8 * sz, p.z + (rnd() - 0.5) * 0.28); obj.updateMatrix(); midMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.2, p.y + 5.1 * sz, p.z + (rnd() - 0.5) * 0.2); obj.updateMatrix(); topMats.push(obj.matrix.clone());

      // 路边近景低矮灌木丛填补林下缝隙
      if (dist < 18 && rnd() > 0.45) {
        const bp = roadPos(s, side * (rh + 2.8 + rnd() * 4.5), 0.35, 'akina');
        if (minDistanceToTrackXZ(bp.x, bp.z, 'akina') > rh + 2.2) {
          obj.position.copy(bp);
          obj.rotation.set(0, rnd() * 6.28, 0);
          obj.scale.set(1.2 + rnd() * 1.4, 0.7 + rnd() * 0.8, 1.2 + rnd() * 1.4);
          obj.updateMatrix();
          bushMats.push(obj.matrix.clone());
        }
      }
    }
  }
  makeInstanced(parent, trunkGeo, trunkMat, trunkMats);
  makeInstanced(parent, coneLow, pineLow, lowMats);
  makeInstanced(parent, coneMid, pineMid, midMats);
  makeInstanced(parent, coneTop, pineTop, topMats);
  makeInstanced(parent, bushGeo, bushMat, bushMats);

  // 靠山侧真实带泄水孔与砌块接缝的混凝土挡土墙 + 顶部防落石护栏立柱
  const retainTex = createRetainingWallTexture();
  const retainMat = new THREE.MeshStandardMaterial({
    map: retainTex,
    roughness: 0.88,
    metalness: 0.06,
  });
  const wallGeo = new THREE.BoxGeometry(1.25, 4.2, 8.6);
  const fencePostGeo = new THREE.BoxGeometry(0.1, 1.4, 0.1);
  const wallMats = [];
  const fenceMats = [];
  for (let s = 4; s < len; s += 8) {
    if (isInTunnel(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    obj.position.set(p.x - p.rightX * (rh + 2.3), p.y + 1.85, p.z - p.rightZ * (rh + 2.3));
    obj.rotation.set(0, p.heading, 0);
    obj.scale.set(1, 1, 1);
    obj.updateMatrix();
    wallMats.push(obj.matrix.clone());

    obj.position.set(p.x - p.rightX * (rh + 1.85), p.y + 4.45, p.z - p.rightZ * (rh + 1.85));
    obj.updateMatrix();
    fenceMats.push(obj.matrix.clone());
  }
  makeInstanced(parent, wallGeo, retainMat, wallMats);
  makeInstanced(parent, fencePostGeo, darkMetal, fenceMats);

  // 超高辨识度日本山道黑黄弯道箭头指示牌 (>>> / <<<) — 合批 InstancedMesh
  const chevRightMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(true), toneMapped: false, side: THREE.DoubleSide });
  const chevLeftMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(false), toneMapped: false, side: THREE.DoubleSide });
  const chevPostMats = [];
  const chevRightMats = [];
  const chevLeftMats = [];
  for (let s = 10; s < len; s += 11) {
    if (isInTunnel(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    if (Math.abs(p.curvature) < 0.0076) continue;
    const isRightTurn = p.curvature < 0;
    const outerSide = isRightTurn ? -1 : 1;
    const bp = roadPos(s, outerSide * (rh + 1.15), 0, 'akina');

    obj.position.set(bp.x, bp.y + 1.25, bp.z);
    obj.rotation.set(0, p.heading, 0);
    obj.scale.set(0.1, 2.5, 0.1);
    obj.updateMatrix();
    chevPostMats.push(obj.matrix.clone());

    obj.position.set(bp.x, bp.y + 2.25, bp.z);
    obj.rotation.set(0, p.heading + (isRightTurn ? -0.34 : 0.34), 0);
    obj.scale.set(2.05, 1.0, 1);
    obj.updateMatrix();
    if (isRightTurn) chevRightMats.push(obj.matrix.clone());
    else chevLeftMats.push(obj.matrix.clone());
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  makeInstanced(parent, unitBox, darkMetal, chevPostMats);
  makeInstanced(parent, unitPlane, chevRightMat, chevRightMats);
  makeInstanced(parent, unitPlane, chevLeftMat, chevLeftMats);

  // 弯道加密白色猫眼反光柱（Delineator Posts）
  const delinPoleMats = [];
  const delinTipMats = [];
  for (let s = 6; s < len; s += 6) {
    if (isInTunnel(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    const dense = Math.abs(p.curvature) >= 0.0075;
    if (!dense && s % 18 !== 0) continue;
    for (const side of [-1, 1]) {
      const bp = roadPos(s, side * (rh + 0.62), 0, 'akina');
      obj.position.set(bp.x, bp.y + 0.56, bp.z);
      obj.rotation.set(0, p.heading, 0);
      obj.scale.set(0.08, 1.12, 0.08);
      obj.updateMatrix();
      delinPoleMats.push(obj.matrix.clone());

      obj.position.set(bp.x, bp.y + 1.05, bp.z);
      obj.scale.set(0.11, 0.18, 0.11);
      obj.updateMatrix();
      delinTipMats.push(obj.matrix.clone());
    }
  }
  makeInstanced(parent, unitBox, new THREE.MeshStandardMaterial({ color: 0xc2d0d8, roughness: 0.5 }), delinPoleMats);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xff9a38, toneMapped: false }), delinTipMats);

  // 暖橙色山道钠灯 + 路面柔和纵向倒影光池（全部 InstancedMesh）
  const poleMats = [];
  const armMats = [];
  const bulbMats = [];
  const poolMats = [];
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa44a, transparent: true, opacity: 0.84, depthWrite: false, blending: THREE.AdditiveBlending });

  for (let s = 26; s < len - 14; s += 50) {
    if (isInTunnel(s, 'akina')) continue;
    const side = Math.floor(s / 50) % 2 === 0 ? 1 : -1;
    const p = roadAt(s, 'akina');
    const base = roadPos(s, side * (rh + 1.6), 0, 'akina');

    obj.position.set(base.x, base.y + 3.45, base.z);
    obj.rotation.set(0, p.heading, 0);
    obj.scale.set(0.13, 6.9, 0.13);
    obj.updateMatrix();
    poleMats.push(obj.matrix.clone());

    const armX = base.x - p.rightX * side * 1.1;
    const armZ = base.z - p.rightZ * side * 1.1;
    obj.position.set(armX, base.y + 6.82, armZ);
    obj.scale.set(2.2, 0.12, 0.12);
    obj.updateMatrix();
    armMats.push(obj.matrix.clone());

    const bulbX = base.x - p.rightX * side * 1.95;
    const bulbZ = base.z - p.rightZ * side * 1.95;
    const bulbY = base.y + 6.7;
    obj.position.set(bulbX, bulbY, bulbZ);
    obj.scale.set(0.75, 0.1, 0.42);
    obj.updateMatrix();
    bulbMats.push(obj.matrix.clone());

    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(5.6, 5.6, 1);
    halo.position.set(bulbX, bulbY, bulbZ);
    parent.add(halo);

    // 地面暖橙钠灯纵向湿路倒影光池
    const pp = roadPos(s, side * (rh - 2.6), 0.036, 'akina');
    obj.position.copy(pp);
    obj.rotation.set(-Math.PI / 2, 0, p.heading);
    obj.scale.set(4.2, 20, 1);
    obj.updateMatrix();
    poolMats.push(obj.matrix.clone());

    lamps.push({ s, point: new THREE.Vector3(bulbX, bulbY - 0.3, bulbZ), isTunnel: false, color: 0xff9e44 });
  }
  makeInstanced(parent, unitBox, darkMetal, poleMats);
  makeInstanced(parent, unitBox, darkMetal, armMats);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffbc68, toneMapped: false }), bulbMats);
  makeInstanced(
    parent,
    unitPlane,
    new THREE.MeshBasicMaterial({
      map: createWetReflectionStreakTexture(),
      color: 0xffa44a,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    poolMats
  );
}

export function createWorld(scene, renderer, mapId = activeMapId, quality = 'high') {
  setActiveMap(mapId);
  resetSeed(mapId === 'shibuya' ? 91234 : 48721);
  const isShibuya = mapId === 'shibuya';
  const cfg = MAPS[mapId];
  const rh = cfg.roadHalf;
  const len = cfg.trackLength;

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // 高对比度克制雨夜底色与薄雾（绝不糊成一团）
  scene.background = new THREE.Color(isShibuya ? 0x040711 : 0x050c16);
  scene.fog = new THREE.FogExp2(isShibuya ? 0x060a16 : 0x06101c, isShibuya ? 0.0054 : 0.0074);

  // 定制冷峻雨夜 PMREM（保持车漆锐利反光，同时杜绝把沥青路面染黄发紫）
  const activeEnvMap = createNightEnvMap(renderer, isShibuya);
  if (activeEnvMap) scene.environment = activeEnvMap;

  worldGroup.add(new THREE.HemisphereLight(isShibuya ? 0x6c8ec4 : 0x6286ac, isShibuya ? 0x0a0d18 : 0x091118, isShibuya ? 1.25 : 1.45));
  const moon = new THREE.DirectionalLight(isShibuya ? 0x90bced : 0x86b2d8, isShibuya ? 1.1 : 1.38);
  moon.position.set(-55, 90, -60);
  worldGroup.add(moon);

  const asphaltMat = createAsphaltMaterial(renderer, isShibuya);
  const concreteMat = createConcreteMaterial(renderer, isShibuya ? 0x5c6676 : 0x76828e);
  const shoulderMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x10141e : 0x121d26, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xdbe9f2 : 0xc8dde6, side: THREE.DoubleSide });
  const gutterMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x121824 : 0x13222c, roughness: 0.14, metalness: 0.55, envMapIntensity: 1.35, side: THREE.DoubleSide });

  if (!isShibuya) {
    roadRibbon(worldGroup, -(rh + 3.4), -(rh + 0.2), shoulderMat, -0.14, 3.5, 10, 10, mapId);
    roadRibbon(worldGroup, rh + 0.2, rh + 3.4, shoulderMat, -0.14, 3.5, 10, 10, mapId);
  }
  roadRibbon(worldGroup, -rh, rh, asphaltMat, 0.015, 2.0, rh * 2, 14, mapId);

  for (const side of [-1, 1]) {
    const inner = side * (rh - 1.1), outer = side * (rh - 0.2);
    roadRibbon(worldGroup, Math.min(inner, outer), Math.max(inner, outer), gutterMat, 0.022, 2.5, 2, 8, mapId);
    const edgeLine = side < 0 ? [-(rh - 1.04), -(rh - 1.18)] : [rh - 1.18, rh - 1.04];
    roadRibbon(worldGroup, edgeLine[0], edgeLine[1], edgeMat, 0.036, 3.0, 2, 10, mapId);
    const curbRange = side < 0 ? [-(rh + 0.25), -(rh - 0.2)] : [rh - 0.2, rh + 0.25];
    roadRibbon(worldGroup, curbRange[0], curbRange[1], concreteMat, 0.082, 3.0, 2, 8, mapId);
  }

  // 波纹钢护栏（W-beam 金属质感贴图）与猫眼反光块
  const railOffset = rh + 0.42;
  const railTex = createGuardrailTexture();
  const railMat = new THREE.MeshStandardMaterial({
    map: railTex,
    metalness: 0.72,
    roughness: 0.34,
    envMapIntensity: 1.1,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4c5d6b, metalness: 0.75, roughness: 0.38 });
  const postStep = 6;
  const postSteps = Math.floor(len / postStep);
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.98, 0.16), postMat, postSteps * 2 + 4);
  const dummy = new THREE.Object3D();
  const railSegs = [];
  let pi = 0;

  for (let i = 0; i < postSteps; i++) {
    const s = (i / postSteps) * len;
    const sNext = (((i + 1) % postSteps) / postSteps) * len;
    if (isShibuya && isInCrossing(s, 'shibuya', 18)) continue;
    const nextInCross = isShibuya && isInCrossing(sNext, 'shibuya', 18);
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * railOffset, 0.49, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      postMesh.setMatrixAt(pi++, dummy.matrix);
      if (!nextInCross) {
        railSegs.push({
          a: roadPos(s, side * (railOffset - 0.08), 0.74, mapId),
          b: roadPos(sNext, side * (railOffset - 0.08), 0.74, mapId),
        });
      }
    }
  }
  postMesh.count = pi; postMesh.computeBoundingSphere(); worldGroup.add(postMesh);

  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.32, 1), railMat, railSegs.length);
  railSegs.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    dummy.position.copy(a).add(b).multiplyScalar(0.5);
    dummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    dummy.scale.set(1, 1, delta.length() + 0.08);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  });
  rails.computeBoundingSphere(); worldGroup.add(rails);

  // 克制的护栏猫眼反光块（涩谷冷红/暖橙，秋名山经典亮橙）
  const catEyeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xff4c6b : 0xff9d3a, toneMapped: false });
  const reflMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), catEyeMat, Math.floor(len / 10) * 2 + 8);
  let ri = 0;
  for (let s = 5; s < len; s += 10) {
    if (isShibuya && isInCrossing(s, 'shibuya', 18)) continue;
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * (railOffset - 0.14), 0.92, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      if (ri < reflMesh.count) reflMesh.setMatrixAt(ri++, dummy.matrix);
    }
  }
  reflMesh.count = ri; reflMesh.computeBoundingSphere(); worldGroup.add(reflMesh);

  // 车道标线：赛博涩谷为双黄中线 + 两侧虚线分隔（四车道东京大道），秋名山为经典中央白虚线
  if (isShibuya) {
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xe8b238, side: THREE.DoubleSide });
    roadRibbon(worldGroup, -0.22, -0.09, yellowLineMat, 0.038, 3.0, 1, 10, mapId);
    roadRibbon(worldGroup, 0.09, 0.22, yellowLineMat, 0.038, 3.0, 1, 10, mapId);

    const laneDash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.016, 3.4), new THREE.MeshBasicMaterial({ color: 0xdce6ee }), Math.floor(len / 10) * 2 + 8);
    let ldi = 0;
    for (let s = 5; s < len; s += 10) {
      if (isInCrossing(s, 'shibuya', 20)) continue;
      for (const laneOff of [-3.65, 3.65]) {
        dummy.position.copy(roadPos(s, laneOff, 0.038, mapId));
        dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        if (ldi < laneDash.count) laneDash.setMatrixAt(ldi++, dummy.matrix);
      }
    }
    laneDash.count = ldi; laneDash.computeBoundingSphere(); worldGroup.add(laneDash);
  } else {
    const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.018, 3.6), new THREE.MeshBasicMaterial({ color: 0xe6c15c }), Math.floor(len / 10) + 4);
    let di = 0;
    for (let s = 5; s < len; s += 10) {
      dummy.position.copy(roadPos(s, 0, 0.038, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      if (di < dashes.count) dashes.setMatrixAt(di++, dummy.matrix);
    }
    dashes.count = di; dashes.computeBoundingSphere(); worldGroup.add(dashes);
  }

  // 积水高光区
  const puddleZones = [];
  for (let s = 18; s < len; s += 10) {
    if (rnd() > 0.56) continue;
    puddleZones.push({ s, off: (rnd() - 0.5) * (rh * 1.3), halfW: 1.45, halfL: 3.6 });
  }

  const lamps = [];
  let signalCtrl = null;
  if (isShibuya) signalCtrl = buildShibuyaCity(worldGroup, lamps);
  else buildAkinaProps(worldGroup, lamps);
  createTunnels(worldGroup, lamps, mapId, concreteMat);

  createStartFinishGantry(
    worldGroup,
    0,
    isShibuya ? 'SHIBUYA LOOP // START · FINISH' : 'AKINA CIRCUIT // START · FINISH',
    isShibuya ? '#ff346c' : '#ff7258',
    mapId
  );

  const activeLamps = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffae66, 0, 44, 1.75);
    worldGroup.add(l);
    return l;
  });

  const sorted = new Array(lamps.length);
  const uTime = asphaltMat.userData.shaderUniforms.uTime;
  let currentQuality = quality;

  function isOnPuddle(sPos, offPos) {
    for (let i = 0; i < puddleZones.length; i++) {
      const z = puddleZones[i];
      if (Math.abs(signedTrackDelta(sPos, z.s, len)) <= z.halfL && Math.abs(offPos - z.off) <= z.halfW) return true;
    }
    return false;
  }

  return {
    isOnPuddle,
    getSignalState() {
      if (!signalCtrl) return { active: false, state: 'none', crossS: -1, remaining: 0 };
      const rem = signalCtrl.state === 'green' ? 5.5 - signalCtrl.cycle : signalCtrl.state === 'yellow' ? 7.0 - signalCtrl.cycle : 11.0 - signalCtrl.cycle;
      return { active: true, state: signalCtrl.state, crossS: signalCtrl.crossS, remaining: Math.max(0, rem) };
    },
    setQuality(q) { currentQuality = q; },
    updateLights(s, dt = 0.016) {
      uTime.value += dt;
      if (signalCtrl) {
        signalCtrl.cycle = (signalCtrl.cycle + dt) % 11;
        const c = signalCtrl.cycle;
        const st = c < 5.5 ? 'green' : c < 7.0 ? 'yellow' : 'red';
        signalCtrl.state = st;
        signalCtrl.signalLampMat.color.setHex(st === 'green' ? 0x36ff9d : st === 'yellow' ? 0xffcb45 : 0xff325a);
        const isRed = st === 'red';
        signalCtrl.laserWall.visible = isRed;
        if (isRed) {
          const redProg = (c - 7.0) / 4.0;
          signalCtrl.laserWall.position.y = 1.35 + Math.sin(uTime.value * 12) * 0.06;
          signalCtrl.crossCars[0].position.x = -34 + redProg * 68;
          signalCtrl.crossCars[1].position.x = 34 - redProg * 68;
          signalCtrl.crossCars[0].visible = true;
          signalCtrl.crossCars[1].visible = true;
        } else {
          signalCtrl.crossCars[0].visible = false;
          signalCtrl.crossCars[1].visible = false;
        }
      }
      const maxActive = currentQuality === 'low' ? 2 : 4;
      let n = 0;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const dist = Math.abs(signedTrackDelta(s, l.s, len));
        if (dist < 145) sorted[n++] = { lamp: l, dist };
      }
      for (let i = 1; i < n; i++) {
        const cur = sorted[i]; let j = i - 1;
        while (j >= 0 && sorted[j].dist > cur.dist) { sorted[j + 1] = sorted[j]; j--; }
        sorted[j + 1] = cur;
      }
      for (let i = 0; i < activeLamps.length; i++) {
        const light = activeLamps[i];
        if (i < Math.min(n, maxActive)) {
          const item = sorted[i];
          const fade = Math.max(0, 1 - item.dist / 145);
          light.position.copy(item.lamp.point);
          light.color.setHex(item.lamp.color || 0xffae66);
          light.intensity = (item.lamp.isTunnel ? 48 : isShibuya ? 32 : 42) * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
    dispose() {
      scene.remove(worldGroup);
      if (activeEnvMap) activeEnvMap.dispose();
    },
  };
}

export function createBeatGates(scene) {
  const mat = new THREE.MeshBasicMaterial({
    map: createBeatGateTexture(),
    color: 0x5ff2ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  let mesh = null;
  function rebuild(mapId = activeMapId) {
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    const len = MAPS[mapId].trackLength;
    const rh = MAPS[mapId].roadHalf;
    const geo = new THREE.PlaneGeometry(rh * 1.78, 3.8);
    geo.rotateX(-Math.PI / 2);
    const max = Math.floor(len / 34) + 2;
    mesh = new THREE.InstancedMesh(geo, mat, max);
    const dummy = new THREE.Object3D();
    let count = 0;
    for (let s = 38; s < len - 20; s += 38) {
      const p = roadAt(s, mapId);
      dummy.position.set(p.x, p.y + 0.058, p.z);
      dummy.rotation.set(0, p.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (count < max) mesh.setMatrixAt(count++, dummy.matrix);
    }
    mesh.count = count;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  rebuild(activeMapId);

  return {
    rebuild,
    setVisible(v) { group.visible = !!v; },
    pulse(phase) {
      if (!group.visible) return;
      const hit = Math.pow(Math.max(0, 1 - Math.min(phase, 1 - phase) * 4.5), 2);
      mat.opacity = 0.42 + hit * 0.56;
      mat.color.setHex(hit > 0.5 ? 0xffd86b : hit > 0.2 ? 0xff4fb0 : 0x5ff2ff);
    },
  };
}

export function createGhostLine(scene) {
  const mat = new THREE.LineBasicMaterial({ color: 0x62f2ff, transparent: true, opacity: 0.62, depthWrite: false });
  const geo = new THREE.BufferGeometry();
  const line = new THREE.Line(geo, mat);
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);
  return {
    setPoints(pts) {
      if (!pts || pts.length < 2) { line.visible = false; return; }
      const arr = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        const p = roadPos(pts[i].s, pts[i].off, 0.16);
        arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      line.visible = true;
    },
    setVisible(v) { line.visible = !!v; },
  };
}

export function createRain(scene, camera) {
  const streakCount = 520;
  const streaks = new Array(streakCount);
  const verts = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    streaks[i] = { x: (rnd() - 0.5) * 68, y: rnd() * 28 - 5, z: (rnd() - 0.5) * 68, speed: 22 + rnd() * 24 };
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const linesMat = new THREE.LineBasicMaterial({ color: 0x9bc4da, transparent: true, opacity: 0.26, depthWrite: false });
  const lines = new THREE.LineSegments(streakGeo, linesMat);
  lines.frustumCulled = false;
  scene.add(lines);

  let qScale = 1;
  return {
    setQuality(q) {
      qScale = q === 'low' ? 0.55 : 1;
      streakGeo.setDrawRange(0, Math.floor(streakCount * 2 * qScale));
    },
    update(dt, speed = 0, heading = 0, inTunnel = false) {
      lines.position.copy(camera.position);
      linesMat.opacity += ((inTunnel ? 0.02 : 0.26) - linesMat.opacity) * Math.min(1, dt * 8);
      const speedFactor = Math.min(1.6, speed / 120);
      const streakLenY = 0.85 + speedFactor * 0.45;
      const slantX = Math.sin(heading) * (0.14 + speedFactor * 1.15);
      const slantZ = Math.cos(heading) * (0.14 + speedFactor * 1.15);
      const activeStreaks = Math.floor(streakCount * qScale);
      for (let i = 0; i < activeStreaks; i++) {
        const st = streaks[i];
        st.y -= (st.speed + speedFactor * 13) * dt;
        if (st.y < -8) st.y += 32;
        const n = i * 6;
        verts[n] = st.x; verts[n + 1] = st.y; verts[n + 2] = st.z;
        verts[n + 3] = st.x + slantX; verts[n + 4] = st.y - streakLenY; verts[n + 5] = st.z + slantZ;
      }
      streakGeo.attributes.position.needsUpdate = true;
    },
  };
}

export function createEffects(scene) {
  const sparkCount = 72;
  const sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.48);
  const sparkHotMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sparkWarmMat = new THREE.MeshBasicMaterial({ color: 0xff8d3b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sparks = Array.from({ length: sparkCount }, (_, idx) => {
    const m = new THREE.Mesh(sparkGeo, idx % 3 === 0 ? sparkHotMat : sparkWarmMat);
    m.visible = false; scene.add(m);
    return { mesh: m, life: 0, maxLife: 0.3, floorY: 0, vx: 0, vy: 0, vz: 0 };
  });

  const smokeCount = 64;
  const sTex = smokeTexture();
  const smokes = Array.from({ length: smokeCount }, () => {
    const mat = new THREE.SpriteMaterial({ map: sTex, color: 0xbdd2de, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Sprite(mat); m.visible = false; scene.add(m);
    return { mesh: m, mat, life: 0, maxLife: 0.55, vx: 0, vy: 0, vz: 0, isSpray: false };
  });

  const skidCount = 180;
  const skidGeo = new THREE.PlaneGeometry(0.28, 1.35);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x05090d, transparent: true, opacity: 0.48, depthWrite: false });
  const skids = new THREE.InstancedMesh(skidGeo, skidMat, skidCount);
  const skidDummy = new THREE.Object3D();
  for (let i = 0; i < skidCount; i++) {
    skidDummy.position.set(0, -999, 0); skidDummy.scale.setScalar(0.001); skidDummy.updateMatrix();
    skids.setMatrixAt(i, skidDummy.matrix);
  }
  skids.frustumCulled = false; scene.add(skids);

  const lookTmp = new THREE.Vector3();
  let sparkCursor = 0, smokeCursor = 0, skidCursor = 0, maxSkids = skidCount;

  return {
    setQuality(q) { maxSkids = q === 'low' ? 72 : skidCount; },
    clearSkids() {
      skidDummy.position.set(0, -999, 0); skidDummy.scale.setScalar(0.001); skidDummy.updateMatrix();
      for (let i = 0; i < skidCount; i++) skids.setMatrixAt(i, skidDummy.matrix);
      skids.instanceMatrix.needsUpdate = true;
    },
    skid(position, yaw) {
      const idx = skidCursor++ % maxSkids;
      skidDummy.position.set(position.x, position.y + 0.044, position.z);
      skidDummy.rotation.set(0, yaw, 0); skidDummy.scale.set(1, 1, 1); skidDummy.updateMatrix();
      skids.setMatrixAt(idx, skidDummy.matrix); skids.instanceMatrix.needsUpdate = true;
    },
    spark(position, velDir = null, count = 6, intensity = 1) {
      for (let j = 0; j < count; j++) {
        const p = sparks[sparkCursor++ % sparkCount];
        const life = (0.2 + rnd() * 0.28) * (0.75 + intensity * 0.35);
        p.life = life; p.maxLife = life; p.floorY = position.y - 0.14;
        p.mesh.position.copy(position); p.mesh.visible = true;
        if (velDir) {
          p.vx = velDir.x + (rnd() - 0.5) * 4.8 * intensity;
          p.vy = Math.max(0.8, velDir.y) + (1.2 + rnd() * 4.4) * intensity;
          p.vz = velDir.z + (rnd() - 0.5) * 4.8 * intensity;
        } else {
          p.vx = (rnd() - 0.5) * 8 * intensity; p.vy = 2 + rnd() * 4.5 * intensity; p.vz = (rnd() - 0.5) * 8 * intensity;
        }
        p.mesh.scale.set(1, 1, 0.7 + rnd() * 1.15 * intensity);
      }
    },
    smoke(position, isSpray = false, vel = null) {
      const p = smokes[smokeCursor++ % smokeCount];
      p.isSpray = isSpray;
      const life = isSpray ? 0.36 + rnd() * 0.18 : 0.55 + rnd() * 0.22;
      p.life = life; p.maxLife = life; p.mesh.position.copy(position);
      p.mesh.scale.setScalar(isSpray ? 0.36 + rnd() * 0.36 : 0.58 + rnd() * 0.45);
      p.mat.color.setHex(isSpray ? 0xd9eef8 : 0xb2c8d6); p.mat.opacity = isSpray ? 0.24 : 0.16;
      p.vx = vel ? vel.x * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.vy = isSpray ? 1.5 + rnd() * 1.8 : 0.45 + rnd() * 0.55;
      p.vz = vel ? vel.z * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.mesh.visible = true;
    },
    update(dt) {
      for (let i = 0; i < sparkCount; i++) {
        const p = sparks[i]; if (p.life <= 0) continue; p.life -= dt;
        if (p.life <= 0) { p.mesh.visible = false; continue; }
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt; p.vy -= 17 * dt;
        if (p.mesh.position.y < p.floorY && p.vy < 0) { p.mesh.position.y = p.floorY; p.vy = -p.vy * 0.38; p.vx *= 0.78; p.vz *= 0.78; }
        lookTmp.set(p.mesh.position.x + p.vx, p.mesh.position.y + p.vy, p.mesh.position.z + p.vz);
        p.mesh.lookAt(lookTmp);
        const ratio = p.life / p.maxLife; p.mesh.scale.set(ratio * 0.9 + 0.2, ratio * 0.9 + 0.2, 0.55 + ratio * 1.25);
      }
      for (let i = 0; i < smokeCount; i++) {
        const p = smokes[i]; if (p.life <= 0) continue; p.life -= dt;
        if (p.life <= 0) { p.mesh.visible = false; continue; }
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
        p.mesh.scale.multiplyScalar(p.isSpray ? 1 + dt * 1.85 : 1 + dt * 1.15);
        p.mat.opacity = (p.life / p.maxLife) * (p.isSpray ? 0.24 : 0.16);
      }
    },
  };
}
