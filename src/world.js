import * as THREE from 'three';
import { assetUrl } from './assetUrl.js';
import {
  getCompiledTrack,
  sampleTrackAt,
  sampleTrackPos,
  wrapS,
  signedTrackDelta,
  minDistanceToTrackXZ,
  lookAheadCorner,
  isInRanges,
  idealLineOffsetAt,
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
  createBoostPadTexture,
  createApexMarkerTexture,
  createBrightTunnelWallTexture,
  createElevatedGantryTexture,
  createZebraStripTexture,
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
export function getRoadHalf(s = null, mapId = activeMapId) {
  if (typeof s === 'number') return sampleTrackAt(s, mapId).roadHalf;
  return MAPS[mapId]?.roadHalf ?? MAPS.akina.roadHalf;
}
export function getMinimapData(mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return { points: tr.minimapPoints, bounds: tr.bounds, trackLength: tr.trackLength };
}
export { wrapS, signedTrackDelta, lookAheadCorner, minDistanceToTrackXZ, idealLineOffsetAt };

export function isInTunnel(s, mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return isInRanges(s, tr.tunnels, tr.trackLength);
}
export function isInBridge(s, mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return isInRanges(s, tr.bridges, tr.trackLength);
}
export function isInElevated(s, mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return isInRanges(s, tr.elevated, tr.trackLength);
}
export function isInOverlook(s, mapId = activeMapId) {
  const tr = MAPS[mapId] || MAPS.akina;
  return isInRanges(s, tr.overlooks, tr.trackLength);
}
export function isInCrossing(s, mapId = activeMapId, margin = 22) {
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

function createAsphaltMaterial(renderer, isShibuya) {
  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const diff = loadCachedTex(assetUrl('textures/asphalt_diff.jpg'), { isColor: true, repeatX: 2, repeatY: 1, maxAniso });
  const rough = loadCachedTex(assetUrl('textures/asphalt_rough.jpg'), { isColor: false, repeatX: 2, repeatY: 1, maxAniso });
  const nor = loadCachedTex(assetUrl('textures/asphalt_nor.jpg'), { isColor: false, repeatX: 2, repeatY: 1, maxAniso });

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
  mat.customProgramCacheKey = () => `akina-rain-asphalt-v4-${isShibuya ? 'shibuya' : 'akina'}`;
  return mat;
}

function createConcreteMaterial(renderer, tint = 0x76828e) {
  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  return new THREE.MeshStandardMaterial({
    color: tint,
    map: loadCachedTex(assetUrl('textures/concrete_diff.jpg'), { isColor: true, repeatX: 2, repeatY: 1, maxAniso }),
    roughnessMap: loadCachedTex(assetUrl('textures/concrete_rough.jpg'), { isColor: false, repeatX: 2, repeatY: 1, maxAniso }),
    normalMap: loadCachedTex(assetUrl('textures/concrete_nor.jpg'), { isColor: false, repeatX: 2, repeatY: 1, maxAniso }),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.85,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
}

/**
 * 动态可变路宽闭环带状网格：
 * rangeFn(p) 返回 [side1, side2]，支持按路段平滑变宽/收窄，首尾无缝闭合
 */
function roadRibbonVar(parent, rangeFn, mat, elevation = 0, step = 2.5, uvScaleX = 12.5, uvScaleY = 12, mapId = activeMapId, filterFn = null) {
  const len = MAPS[mapId].trackLength;
  const segs = Math.max(80, Math.round(len / step));
  const vRepeat = Math.max(1, Math.round(len / uvScaleY));
  const verts = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const s = i === segs ? 0 : (i / segs) * len;
    const p = roadAt(s, mapId);
    const [s1, s2] = rangeFn(p);
    const vCoord = (i / segs) * vRepeat;
    for (const side of [s1, s2]) {
      verts.push(p.x + p.rightX * side, p.y + elevation, p.z + p.rightZ * side);
      normals.push(0, 1, 0);
      uvs.push((side - s1) / Math.max(0.5, uvScaleX), vCoord);
    }
    if (i > 0 && (!filterFn || filterFn(p))) {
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
  const rh = p.roadHalf;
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

/** 分段主题隧道：赛博涩谷为明亮现代白瓷砖+双排冷白灯带，秋名山为暖橙混凝土穿山隧道 */
function createTunnels(parent, lamps, mapId, concreteMat) {
  const isShibuya = mapId === 'shibuya';
  const wallMat = isShibuya
    ? new THREE.MeshStandardMaterial({
        map: createBrightTunnelWallTexture(),
        emissiveMap: createBrightTunnelWallTexture(),
        emissive: 0x9ed8ff,
        emissiveIntensity: 0.32,
        roughness: 0.38,
        metalness: 0.18,
      })
    : concreteMat;
  const roofMat = isShibuya
    ? new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.55, metalness: 0.2 })
    : concreteMat;
  const stripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xe8fbff : 0xffbe6e, toneMapped: false });
  const sideStripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x52e6ff : 0xff9842, toneMapped: false });
  const wallGeo = new THREE.BoxGeometry(1.0, 6.6, 5.4);
  const stripGeo = new THREE.BoxGeometry(isShibuya ? 2.4 : 3.4, 0.14, 2.8);
  const sideStripGeo = new THREE.BoxGeometry(0.12, 0.18, 4.5);
  const portalMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x243448 : 0x3b444e, roughness: 0.65 });
  const portalWarnMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x5aeaff : 0xffb340, toneMapped: false });
  const dummy = new THREE.Object3D();

  for (const [start, end] of MAPS[mapId].tunnels) {
    const midRh = roadAt((start + end) * 0.5, mapId).roadHalf;
    const roofGeo = new THREE.BoxGeometry((midRh + 1.65) * 2, 0.9, 5.4);
    const segs = Math.ceil((end - start) / 5);
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, segs * 2);
    const roofs = new THREE.InstancedMesh(roofGeo, roofMat, segs);
    const strips = new THREE.InstancedMesh(stripGeo, stripMat, segs * (isShibuya ? 2 : 1));
    const sideStrips = new THREE.InstancedMesh(sideStripGeo, sideStripMat, segs * 2);
    let wi = 0, ri = 0, si = 0, li = 0;

    // 隧道出入口醒目门头拱框
    for (const edgeS of [start, end]) {
      const ep = roadAt(edgeS, mapId);
      const erh = ep.roadHalf;
      const portal = new THREE.Group();
      portal.position.set(ep.x, ep.y, ep.z);
      portal.rotation.y = ep.heading;
      box(portal, portalMat, (erh + 2.0) * 2, 1.5, 1.8, 0, 6.9, 0);
      for (const side of [-1, 1]) box(portal, portalMat, 1.4, 7.6, 1.8, side * (erh + 1.35), 3.8, 0);
      box(portal, portalWarnMat, (erh + 1.1) * 2, 0.22, 1.9, 0, 6.25, 0);
      parent.add(portal);
    }

    for (let s = start; s < end; s += 5) {
      const p = roadAt(s + 2.5, mapId);
      const rh = p.roadHalf;
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + p.rightX * side * (rh + 1.05), p.y + 3.25, p.z + p.rightZ * side * (rh + 1.05));
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walls.setMatrixAt(wi++, dummy.matrix);

        dummy.position.set(p.x + p.rightX * side * (rh + 0.5), p.y + 1.85, p.z + p.rightZ * side * (rh + 0.5));
        dummy.updateMatrix();
        sideStrips.setMatrixAt(li++, dummy.matrix);
      }
      dummy.position.set(p.x, p.y + 6.5, p.z);
      dummy.rotation.set(0, p.heading, 0);
      dummy.updateMatrix();
      roofs.setMatrixAt(ri++, dummy.matrix);

      if (isShibuya) {
        // 明亮现代隧道：双排连续冷白荧光灯带
        for (const lx of [-2.4, 2.4]) {
          dummy.position.set(p.x + p.rightX * lx, p.y + 5.96, p.z + p.rightZ * lx);
          dummy.rotation.set(0, p.heading, 0);
          dummy.updateMatrix();
          if (si < strips.count) strips.setMatrixAt(si++, dummy.matrix);
        }
        if (Math.floor((s - start) / 5) % 2 === 0) {
          lamps.push({ s: wrapS(s + 2.5, MAPS[mapId].trackLength), point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true, color: 0xd4f6ff });
        }
      } else if (Math.floor((s - start) / 5) % 2 === 0) {
        dummy.position.set(p.x, p.y + 5.96, p.z);
        dummy.rotation.set(0, p.heading, 0);
        dummy.updateMatrix();
        if (si < strips.count) strips.setMatrixAt(si++, dummy.matrix);
        lamps.push({ s: wrapS(s + 2.5, MAPS[mapId].trackLength), point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true, color: 0xffaa55 });
      }
    }
    walls.count = wi; roofs.count = ri; strips.count = si; sideStrips.count = li;
    walls.computeBoundingSphere(); roofs.computeBoundingSphere(); strips.computeBoundingSphere(); sideStrips.computeBoundingSphere();
    parent.add(walls, roofs, strips, sideStrips);
  }
}

/** 动态贴地最佳走线 + 弯心 Apex 发光贴弯标靶 + 路段 Boost Pads 加速带 */
function buildGameplayGuides(parent, mapId) {
  const tr = MAPS[mapId];
  const len = tr.trackLength;
  const guideGroup = new THREE.Group();
  parent.add(guideGroup);

  // 1. 动态最佳走线（直道极淡冷青 -> 入弯刹车转暖琥珀 -> 弯心转高亮青绿）
  const segs = 320;
  const verts = [];
  const colors = [];
  const indices = [];
  const cStraight = new THREE.Color(0x3ad8ff);
  const cBrake = new THREE.Color(0xff9f42);
  const cApex = new THREE.Color(0x4effc4);
  const tmpCol = new THREE.Color();

  const rawOffs = new Float32Array(segs);
  for (let i = 0; i < segs; i++) {
    rawOffs[i] = idealLineOffsetAt((i / segs) * len, mapId);
  }
  const smoothOffs = new Float32Array(segs);
  const win = 5;
  for (let i = 0; i < segs; i++) {
    let sum = 0;
    let wSum = 0;
    for (let k = -win; k <= win; k++) {
      const w = 1 - Math.abs(k) / (win + 1);
      sum += rawOffs[(i + k + segs) % segs] * w;
      wSum += w;
    }
    smoothOffs[i] = sum / wSum;
  }

  for (let i = 0; i <= segs; i++) {
    const idx = i === segs ? 0 : i;
    const s = (idx / segs) * len;
    const p = roadAt(s, mapId);
    const ahead = roadAt(s + 42, mapId);
    const off = smoothOffs[idx];

    if (Math.abs(p.curvature) >= 0.009) tmpCol.copy(cApex);
    else if (Math.abs(ahead.curvature) >= 0.0095) tmpCol.copy(cBrake);
    else tmpCol.copy(cStraight);

    const halfW = 0.24;
    for (const d of [-halfW, halfW]) {
      verts.push(p.x + p.rightX * (off + d), p.y + 0.052, p.z + p.rightZ * (off + d));
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
    if (i > 0) {
      const n = verts.length / 3;
      indices.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  lineGeo.setIndex(indices);
  const racingLineMesh = new THREE.Mesh(
    lineGeo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  guideGroup.add(racingLineMesh);

  // 2. 弯心 Apex 发光贴弯标靶带
  const apexTex = createApexMarkerTexture();
  const apexMat = new THREE.MeshBasicMaterial({
    map: apexTex,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const apexBeacons = [];
  for (const ax of tr.apexes) {
    const p = roadAt(ax.s, mapId);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 16), apexMat);
    const pos = roadPos(ax.s, ax.side * (p.roadHalf - 1.55), 0.055, mapId);
    strip.position.copy(pos);
    strip.rotation.set(-Math.PI / 2, 0, p.heading + (ax.side > 0 ? Math.PI : 0));
    parent.add(strip);

    // 路缘内侧一对小巧发光 Apex 指示桩（清晰指引弯心切点，不遮挡视野）
    const polePos = roadPos(ax.s, ax.side * (p.roadHalf + 0.1), 0.72, mapId);
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.25, 0.36),
      new THREE.MeshBasicMaterial({ color: 0x4effc8, toneMapped: false })
    );
    beacon.position.copy(polePos);
    beacon.rotation.y = p.heading;
    parent.add(beacon);
    apexBeacons.push(beacon);
  }

  // 3. 路段加速带（Boost Pads：路面霓虹三连箭头）
  const padMat = new THREE.MeshBasicMaterial({
    map: createBoostPadTexture(mapId === 'shibuya' ? '#3ef2ff' : '#ffd25a'),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  for (const pad of tr.boostPads) {
    const p = roadAt(pad.s, mapId);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pad.halfW * 2, pad.halfL * 2), padMat);
    m.position.copy(roadPos(pad.s, pad.offset, 0.056, mapId));
    m.rotation.set(-Math.PI / 2, 0, p.heading);
    parent.add(m);
  }

  return {
    setRacingLineVisible(v) { guideGroup.visible = !!v; },
    pulse(t) {
      padMat.opacity = 0.72 + Math.sin(t * 6.5) * 0.22;
      const sc = 0.92 + Math.sin(t * 5.2) * 0.14;
      for (let i = 0; i < apexBeacons.length; i++) apexBeacons[i].scale.y = sc;
    },
  };
}

/**
 * 赛博涩谷多段都市街景：
 * - 商业街区（1F 便利店/拉面/橱窗 + 立体竖排霓虹灯箱 + 切砖人行道）
 * - 开阔涩谷全向十字广场（21m 超宽斑马线广场 + 四角围合商厦 + L型悬臂红绿灯）
 * - 首都高高架快速路（+9.2m 空中高架箱梁 + 混凝土T型桥墩 + 透空金属隔音屏 + 蓝色首都高龙门牌）
 * - 宫益坂明亮现代地下隧道（白瓷砖 + 双排荧光灯）
 */
function buildShibuyaCity(parent, lamps, concreteMat) {
  const tr = MAPS.shibuya;
  const len = tr.trackLength;
  const crossS = tr.crossingS;

  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x161d28, metalness: 0.78, roughness: 0.34 });
  const darkHousing = new THREE.MeshStandardMaterial({ color: 0x0d121a, metalness: 0.62, roughness: 0.48 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x111724, roughness: 0.62, metalness: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2b4e, toneMapped: false });

  const cityFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1900, 1900),
    new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.88, metalness: 0.08 })
  );
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.position.set(160, -4.8, 0);
  parent.add(cityFloor);

  // 仅地面商业段铺设切砖人行道（高架段自动切换为高架桥体，视觉分段鲜明！）
  const sidewalkTex = createSidewalkTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.56,
    metalness: 0.14,
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });
  const isStreetLevel = (p) => !isInElevated(p.s, 'shibuya') && !isInTunnel(p.s, 'shibuya');
  roadRibbonVar(parent, (p) => [-(p.roadHalf + 5.6), -(p.roadHalf + 0.18)], sidewalkMat, 0.12, 3.0, 3.2, 6.0, 'shibuya', isStreetLevel);
  roadRibbonVar(parent, (p) => [p.roadHalf + 0.18, p.roadHalf + 5.6], sidewalkMat, 0.12, 3.0, 3.2, 6.0, 'shibuya', isStreetLevel);

  // 首都高高架快速路专属结构：桥下混凝土箱梁 + T 型高架桥墩 + 透空金属隔音屏障 + 首都高龙门牌
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const pushM = (arr, px, py, pz, ry, sx, sy, sz, rx = 0) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rx, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  const deckUnderMats = [];
  const pierMats = [];
  const pierCapMats = [];
  const barrierWallMats = [];
  const soundPostMats = [];
  const soundRailMats = [];

  for (const [eStart, eEnd] of tr.elevated) {
    // 高架入口蓝色首都高标志龙门牌（沿高架再增设中段龙门牌，强化首都高地标识别度）
    for (const gantryS of [eStart + 18, eStart + (eEnd - eStart) * 0.48]) {
      const ep = roadAt(gantryS, 'shibuya');
      const eg = new THREE.Group();
      eg.position.set(ep.x, ep.y, ep.z);
      eg.rotation.y = ep.heading;
      for (const sx of [-ep.roadHalf - 1.1, ep.roadHalf + 1.1]) box(eg, darkSteel, 0.36, 7.6, 0.36, sx, 3.8, 0);
      box(eg, darkSteel, (ep.roadHalf + 1.35) * 2, 0.36, 0.36, 0, 7.5, 0);
      const eBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(9.4, 2.75),
        new THREE.MeshBasicMaterial({ map: createElevatedGantryTexture(), toneMapped: false, side: THREE.DoubleSide })
      );
      eBoard.position.set(0, 6.65, 0.28);
      eg.add(eBoard);
      parent.add(eg);
    }

    for (let s = eStart; s <= eEnd; s += 8) {
      const p = roadAt(s, 'shibuya');
      const rh = p.roadHalf;
      const pitch = Math.asin(THREE.MathUtils.clamp(p.slope, -0.35, 0.35));
      // 桥面下方混凝土箱梁：沿纵坡贴合且顶面下沉至 p.y - 0.35 之下，彻底杜绝纵坡穿出路面！
      pushM(deckUnderMats, p.x, p.y - 1.08, p.z, p.heading, (rh + 0.85) * 2, 1.4, 8.4, pitch);
      // 两侧高架防撞水泥护墙 + 上方蓝青细导光条与隔音立柱（沿纵坡顺滑衔接）
      for (const side of [-1, 1]) {
        const bx = p.x + p.rightX * side * (rh + 0.58);
        const bz = p.z + p.rightZ * side * (rh + 0.58);
        pushM(barrierWallMats, bx, p.y + 0.55, bz, p.heading, 0.52, 1.25, 8.25, pitch);
        pushM(soundPostMats, bx, p.y + 1.85, bz, p.heading, 0.14, 1.5, 0.14, 0);
        pushM(soundRailMats, bx, p.y + 2.38, bz, p.heading, 0.08, 0.1, 8.25, pitch);
      }
      // 每 32m 一座粗壮混凝土 T 型高架桥墩扎入地面
      if (Math.floor((s - eStart) / 8) % 4 === 0) {
        const hPier = Math.max(2.5, p.y + 4.8);
        pushM(pierMats, p.x, p.y - 1.7 - hPier * 0.5, p.z, p.heading, 2.8, hPier, 2.6, 0);
        pushM(pierCapMats, p.x, p.y - 2.1, p.z, p.heading, (rh + 0.4) * 1.75, 1.2, 2.9, 0);
      }
    }
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  makeInstanced(parent, unitBox, concreteMat, deckUnderMats);
  makeInstanced(parent, unitBox, concreteMat, pierMats);
  makeInstanced(parent, unitBox, concreteMat, pierCapMats);
  makeInstanced(parent, unitBox, concreteMat, barrierWallMats);
  makeInstanced(parent, unitBox, darkSteel, soundPostMats);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false }), soundRailMats);

  // 商业街区立面材质与 8 款东京竖排霓虹店招
  const storefrontTex = createTokyoStorefrontTexture();
  const storefrontMat = new THREE.MeshStandardMaterial({
    map: storefrontTex,
    emissiveMap: storefrontTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.62,
    roughness: 0.45,
    metalness: 0.25,
  });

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

  const hSignSpecs = [
    { title: '渋谷センター街', sub: 'SHIBUYA MIDNIGHT LOOP', bg: '#0b0a14', accent: '#ff346c', fg: '#ffffff' },
    { title: '24H 駐車場 // P', sub: 'OPEN ALL NIGHT · B2F', bg: '#08121c', accent: '#36e4ff', fg: '#eefaff' },
    { title: '東京夜間整備', sub: 'TURBO & DRIFT TUNING', bg: '#120d0a', accent: '#ffaa44', fg: '#fff7eb' },
    { title: '青山スタジオ', sub: 'AOYAMA DESIGN DISTRICT', bg: '#0b1018', accent: '#c8ddf0', fg: '#f5faff' },
  ];
  const hSignMats = hSignSpecs.map((sp) => new THREE.MeshBasicMaterial({ map: createTokyoHorizontalSign(sp), toneMapped: false, side: THREE.DoubleSide }));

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

  for (let s = 12; s < len - 8; s += 26) {
    if (isInCrossing(s, 'shibuya', 34) || isInTunnel(s, 'shibuya')) continue;
    const p = roadAt(s, 'shibuya');
    const rh = p.roadHalf;
    const onElevated = isInElevated(s, 'shibuya');
    const heading = p.heading;
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);

    for (const side of [-1, 1]) {
      // 高架段建筑退后至 15~28m 形成开阔空中走廊，地面商业段紧贴人行道形成繁华峡谷
      const w = 10 + rnd() * 7.5;
      const d = 15 + rnd() * 8.5;
      const tierR = rnd();
      const h = onElevated
        ? 30 + rnd() * 44
        : tierR < 0.25 ? 14 + rnd() * 8 : tierR < 0.7 ? 26 + rnd() * 18 : 48 + rnd() * 28;
      const baseDist = onElevated ? rh + 14.5 + w * 0.5 + rnd() * 8.5 : rh + 5.6 + w * 0.5 + rnd() * 1.4;
      const bx = p.x + p.rightX * side * baseDist;
      const bz = p.z + p.rightZ * side * baseDist;

      if (minDistanceToTrackXZ(bx, bz, 'shibuya') < rh + w * 0.5 + (onElevated ? 8.0 : 4.4)) continue;

      const by = -4.6;
      const podiumH = onElevated ? 10.0 : 8.4 + Math.max(0, p.y);
      if (!onElevated) {
        pushM(baseMatrices, bx, by + podiumH * 0.5, bz, heading, w + 0.5, podiumH, d + 0.4);
        const frontOff = -side * (w * 0.5 + 0.75);
        pushM(awningMatrices, bx + p.rightX * frontOff, p.y + 4.35, bz + p.rightZ * frontOff, heading, 1.15, 0.22, d * 0.94);
      }

      const styleIdx = Math.floor(rnd() * 3);
      pushM(towerBatches[styleIdx], bx, by + podiumH + h * 0.5, bz, heading, w, h, d);

      const topH = 3.2 + rnd() * 6.5;
      pushM(crownMatrices, bx, by + podiumH + h + topH * 0.5, bz, heading, w * 0.66, topH, d * 0.64);
      pushM(roofUnitMatrices, bx + fx * (d * 0.16), by + podiumH + h + topH + 1.1, bz + fz * (d * 0.16), heading, w * 0.24, 2.2, d * 0.22);
      if (h > 36) pushM(beaconMatrices, bx, by + podiumH + h + topH + 2.6, bz, heading, 0.42, 0.42, 0.42);

      // 商业段放密集立体竖排店招；高架段只在高层立面放少量大看板（拉开段落氛围差异！）
      if ((!onElevated && rnd() > 0.18) || (onElevated && rnd() > 0.62)) {
        const sIdx = Math.floor(rnd() * vSignSpecs.length);
        const signH = onElevated ? 10.5 + rnd() * 5.0 : 7.2 + rnd() * 5.2;
        const signW = onElevated ? 2.8 : 2.0 + rnd() * 0.55;
        const signY = (onElevated ? p.y + 9.5 : p.y + 6.4) + rnd() * Math.min(11, h * 0.4);
        const zShift = (rnd() - 0.5) * d * 0.48;
        const protrude = -side * (w * 0.5 + 1.35);
        const sx = bx + p.rightX * protrude + fx * zShift;
        const sz = bz + p.rightZ * protrude + fz * zShift;

        pushM(signFrameMatrices, sx, signY, sz, heading, signW + 0.14, signH + 0.14, 0.34);
        const brOff = -side * (w * 0.5 + 0.65);
        pushM(signBracketMatrices, bx + p.rightX * brOff + fx * zShift, signY + signH * 0.28, bz + p.rightZ * brOff + fz * zShift, heading, 1.4, 0.12, 0.12);
        pushM(signBracketMatrices, bx + p.rightX * brOff + fx * zShift, signY - signH * 0.28, bz + p.rightZ * brOff + fz * zShift, heading, 1.4, 0.12, 0.12);

        pushM(vSignBatches[sIdx], sx - fx * 0.19, signY, sz - fz * 0.19, heading, signW, signH, 1);
        pushM(vSignBatches[sIdx], sx + fx * 0.19, signY, sz + fz * 0.19, heading + Math.PI, signW, signH, 1);

        if (!onElevated && rnd() > 0.38) {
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

      if (!onElevated && rnd() > 0.55) {
        const hIdx = Math.floor(rnd() * hSignSpecs.length);
        const faceOff = -side * (w * 0.5 + 0.32);
        const rotY = side > 0 ? heading - Math.PI / 2 : heading + Math.PI / 2;
        pushM(hSignBatches[hIdx], bx + p.rightX * faceOff, p.y + 5.85, bz + p.rightZ * faceOff, rotY, Math.min(9.5, d * 0.65), 2.15, 1);
      }
    }
  }

  // 远景东京摩天楼天际线
  const farSkyMatrices = [];
  const farBeaconMatrices = [];
  const farMat = new THREE.MeshBasicMaterial({ color: 0x0b1222 });
  for (let i = 0; i < 68; i++) {
    const ang = (i / 68) * Math.PI * 2 + (rnd() - 0.5) * 0.05;
    const dist = 350 + rnd() * 145;
    const fx = 165 + Math.cos(ang) * dist;
    const fz = 10 + Math.sin(ang) * dist;
    if (minDistanceToTrackXZ(fx, fz, 'shibuya') < 90) continue;
    const fw = 22 + rnd() * 26, fd = 22 + rnd() * 26, fh = 72 + rnd() * 98;
    pushM(farSkyMatrices, fx, -6 + fh * 0.5, fz, rnd() * Math.PI, fw, fh, fd);
    if (fh > 110) pushM(farBeaconMatrices, fx, -6 + fh + 0.8, fz, 0, 0.9, 0.9, 0.9);
  }
  makeInstanced(parent, unitBox, farMat, farSkyMatrices);
  makeInstanced(parent, unitBox, beaconMat, farBeaconMatrices);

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

  // 路面导向箭头 + 菱形减速标线 + 弯道指示牌
  const arrowStraightMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('straight'), transparent: true, depthWrite: false });
  const arrowLeftMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('left'), transparent: true, depthWrite: false });
  const arrowRightMat = new THREE.MeshBasicMaterial({ map: createRoadArrowTexture('right'), transparent: true, depthWrite: false });
  const diamondMat = new THREE.MeshBasicMaterial({ map: createDiamondMarkingTexture(), transparent: true, depthWrite: false });
  const straightArrowMats = [], leftArrowMats = [], rightArrowMats = [], diamondMats = [];

  for (let s = 35; s < len - 25; s += 75) {
    if (isInCrossing(s, 'shibuya', 30) || isInTunnel(s, 'shibuya')) continue;
    const p = roadAt(s, 'shibuya');
    const ahead = roadAt(s + 55, 'shibuya');
    const targetArr = ahead.curvature > 0.0085 ? leftArrowMats : ahead.curvature < -0.0085 ? rightArrowMats : straightArrowMats;
    const lane = Math.min(3.5, p.roadHalf * 0.48);
    for (const laneOff of [-lane, lane]) {
      const lp = roadPos(s, laneOff, 0.044, 'shibuya');
      dummy.position.copy(lp);
      dummy.rotation.set(-Math.PI / 2, 0, p.heading);
      dummy.scale.set(1.65, 3.8, 1);
      dummy.updateMatrix();
      targetArr.push(dummy.matrix.clone());
    }
  }
  for (const deltaS of [-58, -36, 36, 58]) {
    const ds = wrapS(crossS + deltaS, len);
    const p = roadAt(ds, 'shibuya');
    const lane = Math.min(4.2, p.roadHalf * 0.46);
    for (const laneOff of [-lane, lane]) {
      const lp = roadPos(ds, laneOff, 0.044, 'shibuya');
      dummy.position.copy(lp);
      dummy.rotation.set(-Math.PI / 2, 0, p.heading);
      dummy.scale.set(1.85, 4.4, 1);
      dummy.updateMatrix();
      diamondMats.push(dummy.matrix.clone());
    }
  }
  makeInstanced(parent, unitPlane, arrowStraightMat, straightArrowMats);
  makeInstanced(parent, unitPlane, arrowLeftMat, leftArrowMats);
  makeInstanced(parent, unitPlane, arrowRightMat, rightArrowMats);
  makeInstanced(parent, unitPlane, diamondMat, diamondMats);

  const chevRightMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(true), toneMapped: false, side: THREE.DoubleSide });
  const chevLeftMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(false), toneMapped: false, side: THREE.DoubleSide });
  const chevPostMats = [], chevRightMats = [], chevLeftMats = [];
  for (let s = 18; s < len; s += 16) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 30)) continue;
    const p = roadAt(s, 'shibuya');
    if (Math.abs(p.curvature) < 0.009) continue;
    const isRightTurn = p.curvature < 0;
    const outerSide = isRightTurn ? -1 : 1;
    const bp = roadPos(s, outerSide * (p.roadHalf + 1.15), 0, 'shibuya');
    pushM(chevPostMats, bp.x, bp.y + 1.25, bp.z, p.heading, 0.1, 2.5, 0.1);
    pushM(isRightTurn ? chevRightMats : chevLeftMats, bp.x, bp.y + 2.25, bp.z, p.heading + (isRightTurn ? -0.35 : 0.35), 1.85, 0.92, 1);
  }
  makeInstanced(parent, unitBox, darkSteel, chevPostMats);
  makeInstanced(parent, unitPlane, chevRightMat, chevRightMats);
  makeInstanced(parent, unitPlane, chevLeftMat, chevLeftMats);

  // 涩谷开阔全向十字广场（路半宽 10.6m -> 超大 30m 斑马线广场！）
  const cp = roadAt(crossS, 'shibuya');
  const crh = cp.roadHalf;
  const crossGroup = new THREE.Group();
  crossGroup.position.set(cp.x, cp.y, cp.z);
  crossGroup.rotation.y = cp.heading;

  const sideRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(130, 32),
    new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.36, metalness: 0.24 })
  );
  sideRoad.rotation.x = -Math.PI / 2;
  sideRoad.position.y = 0.012;
  crossGroup.add(sideRoad);

  const crosswalk = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ map: createCrosswalkTexture(), transparent: true, depthWrite: false })
  );
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.y = 0.048;
  crossGroup.add(crosswalk);

  const guideGantry = new THREE.Group();
  guideGantry.position.set(0, 0, 28);
  for (const sx of [-crh - 1.2, crh + 1.2]) box(guideGantry, darkSteel, 0.36, 8.6, 0.36, sx, 4.3, 0);
  box(guideGantry, darkSteel, (crh + 1.45) * 2, 0.38, 0.38, 0, 8.45, 0);
  const gBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(10.6, 2.9),
    new THREE.MeshBasicMaterial({ map: createHighwaySignTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  gBoard.position.set(0, 7.55, 0.28);
  guideGantry.add(gBoard);
  crossGroup.add(guideGantry);

  const signalLampMat = new THREE.MeshBasicMaterial({ color: 0x36ff9d, toneMapped: false });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x111722, metalness: 0.7, roughness: 0.4 });
  for (const [cx, cz, armDir] of [[-crh - 1.5, -16, 1], [crh + 1.5, -16, -1], [-crh - 1.5, 16, 1], [crh + 1.5, 16, -1]]) {
    box(crossGroup, darkSteel, 0.24, 7.2, 0.24, cx, 3.6, cz);
    box(crossGroup, darkSteel, 7.4, 0.18, 0.18, cx + armDir * 3.7, 6.95, cz);
    box(crossGroup, housingMat, 2.1, 0.65, 0.42, cx + armDir * 5.2, 6.95, cz);
    box(crossGroup, signalLampMat, 1.8, 0.36, 0.46, cx + armDir * 5.2, 6.95, cz);
  }

  const cornerDefs = [
    [-28, -26, 18, 48, 18, 0, 0],
    [28, -26, 18, 56, 18, 1, 3],
    [-28, 26, 18, 40, 18, 2, 1],
    [28, 26, 18, 50, 18, 0, 4],
  ];
  for (const [bx, bz, bw, bh, bd, tIdx, sIdx] of cornerDefs) {
    box(crossGroup, storefrontMat, bw + 0.6, 8.2, bd + 0.6, bx, 1.1, bz);
    box(crossGroup, towerMats[tIdx], bw, bh, bd, bx, 5.2 + bh * 0.5, bz);
    box(crossGroup, crownMat, bw * 0.66, 5.5, bd * 0.66, bx, 5.2 + bh + 2.75, bz);
    box(crossGroup, beaconMat, 0.55, 0.55, 0.55, bx, 5.2 + bh + 5.9, bz);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 15.0), vSignMats[sIdx]);
    scr.position.set(bx - Math.sign(bx) * (bw * 0.5 + 1.1), 13.5, bz - Math.sign(bz) * (bd * 0.35));
    scr.lookAt(0, 12, 24);
    crossGroup.add(scr);
  }

  const laserWall = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 2.5),
    new THREE.MeshBasicMaterial({ color: 0xff2868, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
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

  // 赛博涩谷增设 3 处街道斑马线（商业街、表参道、青山大道）供灭霸/凑企鹅过马路突发事件使用
  const zebraMat = new THREE.MeshBasicMaterial({ map: createZebraStripTexture(), transparent: true, depthWrite: false });
  const extraZebraRatios = [0.055, 0.505, 0.905];
  const crosswalks = [{ id: 0, s: crossS, label: '涩谷全向十字广场' }];
  extraZebraRatios.forEach((ratio, idx) => {
    const zs = ratio * len;
    const zp = roadAt(zs, 'shibuya');
    const zMesh = new THREE.Mesh(new THREE.PlaneGeometry(zp.roadHalf * 1.94, 7.2), zebraMat);
    zMesh.position.set(zp.x, zp.y + 0.049, zp.z);
    zMesh.rotation.set(-Math.PI / 2, 0, zp.heading);
    parent.add(zMesh);
    // 斑马线前 26m 铺设白色菱形行人预告标线
    for (const laneOff of [-zp.roadHalf * 0.45, zp.roadHalf * 0.45]) {
      const dp = roadPos(wrapS(zs - 26, len), laneOff, 0.045, 'shibuya');
      const dMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 4.4), diamondMat);
      dMesh.position.copy(dp);
      dMesh.rotation.set(-Math.PI / 2, 0, zp.heading);
      parent.add(dMesh);
    }
    crosswalks.push({ id: idx + 1, s: zs, label: zp.zoneName });
  });

  // 现代钢桁架人行天桥（仅地面段）
  const bridgeAccentCyan = new THREE.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false });
  const bridgeAccentRed = new THREE.MeshBasicMaterial({ color: 0xff3b6e, toneMapped: false });
  for (const ratio of [0.49, 0.84]) {
    const bridgeS = ratio * len;
    if (isInTunnel(bridgeS, 'shibuya') || isInCrossing(bridgeS, 'shibuya', 34)) continue;
    const bp = roadAt(bridgeS, 'shibuya');
    const bg = new THREE.Group();
    bg.position.set(bp.x, bp.y, bp.z);
    bg.rotation.y = bp.heading;
    const span = bp.roadHalf * 2 + 5.6;
    box(bg, darkSteel, span, 1.45, 3.0, 0, 6.9, 0);
    box(bg, darkHousing, span - 0.6, 0.95, 3.16, 0, 7.55, 0);
    box(bg, bridgeAccentCyan, span - 0.2, 0.1, 0.1, 0, 6.22, 1.54);
    box(bg, bridgeAccentRed, span - 0.2, 0.1, 0.1, 0, 6.22, -1.54);
    for (const side of [-1, 1]) box(bg, darkSteel, 0.68, 7.4, 0.68, side * (bp.roadHalf + 2.5), 3.7, 0);
    parent.add(bg);
  }

  // 东京路灯 + 高架快路连续冷白灯 + 湿路倒影
  const poleMatrices = [], armMatrices = [], bulbWarmMats = [], bulbCoolMats = [];
  const haloMatWarm = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffbe76, transparent: true, opacity: 0.68, depthWrite: false, blending: THREE.AdditiveBlending });
  const haloMatCool = new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9ce8ff, transparent: true, opacity: 0.64, depthWrite: false, blending: THREE.AdditiveBlending });

  for (let s = 26; s < len - 14; s += 44) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 26)) continue;
    const idx = Math.floor(s / 44);
    const side = idx % 2 === 0 ? 1 : -1;
    const onElev = isInElevated(s, 'shibuya');
    const isWarm = !onElev && idx % 3 === 0;
    const colHex = isWarm ? 0xffbb6e : 0x9ce8ff;
    const p = roadAt(s, 'shibuya');
    const rh = p.roadHalf;
    const base = roadPos(s, side * (rh + (onElev ? 0.9 : 1.45)), 0, 'shibuya');

    pushM(poleMatrices, base.x, base.y + 3.65, base.z, p.heading, 0.14, 7.3, 0.14);
    pushM(armMatrices, base.x - p.rightX * side * 1.1, base.y + 7.25, base.z - p.rightZ * side * 1.1, p.heading, 2.3, 0.13, 0.13);
    const bulbX = base.x - p.rightX * side * 2.05;
    const bulbZ = base.z - p.rightZ * side * 2.05;
    const bulbY = base.y + 7.12;
    pushM(isWarm ? bulbWarmMats : bulbCoolMats, bulbX, bulbY, bulbZ, p.heading, 0.95, 0.1, 0.42);

    const halo = new THREE.Sprite(isWarm ? haloMatWarm : haloMatCool);
    halo.scale.set(4.6, 4.6, 1);
    halo.position.set(bulbX, bulbY, bulbZ);
    parent.add(halo);

    dummy.position.set(p.x + p.rightX * side * (rh - 2.2), p.y + 0.034, p.z + p.rightZ * side * (rh - 2.2));
    dummy.rotation.set(-Math.PI / 2, 0, p.heading);
    dummy.scale.set(3.2, 17.5, 1);
    dummy.updateMatrix();
    wetStreakMatrices.push(dummy.matrix.clone());
    wetStreakColors.push(new THREE.Color(colHex));

    lamps.push({ s, point: new THREE.Vector3(bulbX, bulbY - 0.3, bulbZ), isTunnel: false, color: colHex });
  }

  for (let s = 10; s < len; s += 14) {
    if (isInTunnel(s, 'shibuya') || isInCrossing(s, 'shibuya', 22) || isInElevated(s, 'shibuya')) continue;
    const p = roadAt(s, 'shibuya');
    for (const side of [-1, 1]) {
      const bp = roadPos(s, side * (p.roadHalf + 1.05), 0.48, 'shibuya');
      pushM(bollardMatrices, bp.x, bp.y, bp.z, p.heading, 0.11, 0.96, 0.11);
    }
  }

  makeInstanced(parent, unitBox, darkSteel, poleMatrices);
  makeInstanced(parent, unitBox, darkSteel, armMatrices);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffd094, toneMapped: false }), bulbWarmMats);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xd4f6ff, toneMapped: false }), bulbCoolMats);
  makeInstanced(parent, unitBox, new THREE.MeshStandardMaterial({ color: 0x3b485a, metalness: 0.72, roughness: 0.35 }), bollardMatrices);

  const wetStreakMat = new THREE.MeshBasicMaterial({
    map: createWetReflectionStreakTexture(),
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  makeInstanced(parent, unitPlane, wetStreakMat, wetStreakMatrices, wetStreakColors);

  return { signalLampMat, laserWall, crossCars, state: 'green', cycle: 0, crossS, crosswalks };
}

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
 * 秋名山多段高低层次山道：
 * - 山顶出发台（+15.5m）
 * - 悬崖观景绝景弯（外侧视野彻底打开 + 俯瞰山下谷底远方万家灯火灯海！）
 * - 深林连续发卡技术区（密林合围 + 黑黄 >>> 箭头牌 + 加密猫眼反光柱）
 * - 山谷红色钢桁架大桥（跨谷桥体 + 钢桁架拱梁 + 桥墩 + 桥面暖灯）
 * - 山腹暖橙隧道 + 宽阔回山爬坡冲刺弧
 */
function buildAkinaProps(parent, lamps, concreteMat) {
  const tr = MAPS.akina;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x16222c, metalness: 0.74, roughness: 0.38 });
  const trussRed = new THREE.MeshStandardMaterial({ color: 0x7c2224, metalness: 0.52, roughness: 0.42 });
  const trunkMat = new THREE.MeshBasicMaterial({ color: 0x0a1116 });
  const pineLow = new THREE.MeshBasicMaterial({ color: 0x07131a });
  const pineMid = new THREE.MeshBasicMaterial({ color: 0x0b1c24 });
  const pineTop = new THREE.MeshBasicMaterial({ color: 0x102730 });
  const bushMat = new THREE.MeshBasicMaterial({ color: 0x08161d });
  const len = tr.trackLength;

  const valleyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshBasicMaterial({ color: 0x040a11 })
  );
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.set(145, -18, 55);
  parent.add(valleyFloor);

  createMountainRidgeRing(parent, 360, -18, 34, 96, 0x0a1622, 1.1);
  createMountainRidgeRing(parent, 460, -20, 56, 138, 0x07101a, 3.7);

  // 远方群马山下温泉街万家灯火（120..300m 远距精致微光星海 + 淡暖低谷城市辉光，绝不显块状！）
  const obj = new THREE.Object3D();
  obj.rotation.order = 'YXZ';
  const townMats = [];
  const townCols = [];
  const townPalette = [0xffbf6b, 0xffe4a8, 0x9ce2ff, 0xff944a, 0xffd27a];
  const townHaloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa855, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  for (const [oStart, oEnd] of tr.overlooks) {
    for (let i = 0; i < 420; i++) {
      const sPick = oStart + rnd() * (oEnd - oStart) * 1.15;
      const pO = roadAt(sPick, 'akina');
      const outDist = 120 + rnd() * 185;
      const tx = pO.x - pO.rightX * outDist + (rnd() - 0.5) * 32;
      const tz = pO.z - pO.rightZ * outDist + (rnd() - 0.5) * 32;
      if (minDistanceToTrackXZ(tx, tz, 'akina') < 85) continue;
      const slopeLift = (outDist - 120) * 0.055;
      const ty = pO.y - 6.5 + slopeLift + (rnd() - 0.5) * 5.2;
      obj.position.set(tx, ty, tz);
      obj.rotation.set(0, rnd() * 3.14, 0);
      const sz = 0.36 + rnd() * 0.56;
      obj.scale.set(sz * 1.45, sz * 0.65, sz);
      obj.updateMatrix();
      townMats.push(obj.matrix.clone());
      townCols.push(new THREE.Color(townPalette[Math.floor(rnd() * townPalette.length)]));
      if (i % 24 === 0) {
        const sp = new THREE.Sprite(townHaloMat);
        sp.scale.set(22 + rnd() * 18, 8 + rnd() * 6, 1);
        sp.position.set(tx, ty + 0.5, tz);
        parent.add(sp);
      }
    }
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), townMats, townCols);

  // 山谷红色钢桁架大桥（tr.bridges 区段：跨谷视觉地标！箱梁下沉且跟坡度贴合）
  const bridgeDeckMats = [], bridgePierMats = [], bridgePostMats = [], bridgeTopMats = [], bridgeDiagMats = [];
  for (const [bStart, bEnd] of tr.bridges) {
    for (let s = bStart; s <= bEnd; s += 8) {
      const p = roadAt(s, 'akina');
      const rh = p.roadHalf;
      const pitch = Math.asin(THREE.MathUtils.clamp(p.slope, -0.35, 0.35));
      obj.position.set(p.x, p.y - 0.98, p.z);
      obj.rotation.set(pitch, p.heading, 0);
      obj.scale.set((rh + 1.05) * 2, 1.25, 8.4);
      obj.updateMatrix();
      bridgeDeckMats.push(obj.matrix.clone());

      // 两侧红色钢桁架立柱 + 顶横梁 + 斜撑
      for (const side of [-1, 1]) {
        const bx = p.x + p.rightX * side * (rh + 0.72);
        const bz = p.z + p.rightZ * side * (rh + 0.72);
        obj.position.set(bx, p.y + 3.4, bz);
        obj.rotation.set(0, p.heading, 0);
        obj.scale.set(0.32, 6.8, 0.32);
        obj.updateMatrix();
        bridgePostMats.push(obj.matrix.clone());

        obj.position.set(bx, p.y + 6.75, bz);
        obj.scale.set(0.28, 0.32, 8.2);
        obj.updateMatrix();
        bridgeTopMats.push(obj.matrix.clone());

        obj.position.set(bx, p.y + 3.4, bz);
        obj.rotation.set(0.68, p.heading, 0);
        obj.scale.set(0.18, 8.6, 0.18);
        obj.updateMatrix();
        bridgeDiagMats.push(obj.matrix.clone());
      }
      // 顶部横向联结梁
      obj.position.set(p.x, p.y + 6.75, p.z);
      obj.rotation.set(0, p.heading, 0);
      obj.scale.set((rh + 0.8) * 2, 0.28, 0.3);
      obj.updateMatrix();
      bridgeTopMats.push(obj.matrix.clone());

      // 桥墩直落深谷
      if (Math.floor((s - bStart) / 8) % 3 === 0) {
        const ph = Math.max(4, p.y + 18);
        obj.position.set(p.x, p.y - 1.2 - ph * 0.5, p.z);
        obj.rotation.set(0, p.heading, 0);
        obj.scale.set(2.6, ph, 2.2);
        obj.updateMatrix();
        bridgePierMats.push(obj.matrix.clone());
      }
    }
  }
  makeInstanced(parent, unitBox, concreteMat, bridgeDeckMats);
  makeInstanced(parent, unitBox, concreteMat, bridgePierMats);
  makeInstanced(parent, unitBox, trussRed, bridgePostMats);
  makeInstanced(parent, unitBox, trussRed, bridgeTopMats);
  makeInstanced(parent, unitBox, trussRed, bridgeDiagMats);

  // 多层自然错落杉木林（在悬崖观景段外侧 side=-1 主动留空打开俯瞰视野，在密林区加密形成强对比！）
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 1.8, 5);
  const coneLow = new THREE.ConeGeometry(1.55, 2.8, 7);
  const coneMid = new THREE.ConeGeometry(1.18, 2.5, 7);
  const coneTop = new THREE.ConeGeometry(0.78, 2.2, 7);
  const bushGeo = new THREE.DodecahedronGeometry(1.0, 0);

  const trunkMats = [], lowMats = [], midMats = [], topMats = [], bushMats = [];
  for (let s = 3; s < len; s += 3.8) {
    if (isInBridge(s, 'akina')) continue;
    const pAt = roadAt(s, 'akina');
    const rh = pAt.roadHalf;
    const onOverlook = isInOverlook(s, 'akina');
    for (const side of [-1, 1]) {
      // 悬崖观景段：外侧（左侧 -1）不放树，彻底打开悬崖灯海绝景视野！
      if (onOverlook && side === -1) continue;
      if (rnd() < (pAt.zoneId === 'forest' ? 0.1 : 0.22)) continue;
      const dist = rh + 4.4 + rnd() * 32;
      if (isInTunnel(s, 'akina') && dist < rh + 12) continue;
      const p = roadPos(s + (rnd() - 0.5) * 4.0, side * dist, -0.4, 'akina');
      if (minDistanceToTrackXZ(p.x, p.z, 'akina') < rh + 3.8) continue;

      const sz = 0.85 + rnd() * 1.9;
      obj.rotation.set((rnd() - 0.5) * 0.14, rnd() * 6.28, (rnd() - 0.5) * 0.14);
      obj.scale.set(sz * (0.9 + rnd() * 0.25), sz * (0.95 + rnd() * 0.35), sz * (0.9 + rnd() * 0.25));
      obj.position.set(p.x, p.y + 0.9 * sz, p.z); obj.updateMatrix(); trunkMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.35, p.y + 2.3 * sz, p.z + (rnd() - 0.5) * 0.35); obj.updateMatrix(); lowMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.28, p.y + 3.8 * sz, p.z + (rnd() - 0.5) * 0.28); obj.updateMatrix(); midMats.push(obj.matrix.clone());
      obj.position.set(p.x + (rnd() - 0.5) * 0.2, p.y + 5.1 * sz, p.z + (rnd() - 0.5) * 0.2); obj.updateMatrix(); topMats.push(obj.matrix.clone());

      if (dist < rh + 12 && rnd() > 0.42) {
        const bp = roadPos(s, side * (rh + 2.8 + rnd() * 4.2), 0.35, 'akina');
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

  // 靠山侧挡土墙（观景段改在右侧靠山面，桥面/隧道不放挡土墙，视觉逻辑严密！）
  const retainTex = createRetainingWallTexture();
  const retainMat = new THREE.MeshStandardMaterial({ map: retainTex, roughness: 0.88, metalness: 0.06 });
  const wallGeo = new THREE.BoxGeometry(1.25, 4.4, 8.6);
  const fencePostGeo = new THREE.BoxGeometry(0.1, 1.4, 0.1);
  const wallMats = [], fenceMats = [];
  for (let s = 4; s < len; s += 8) {
    if (isInTunnel(s, 'akina') || isInBridge(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    const wallSide = isInOverlook(s, 'akina') ? 1 : -1;
    obj.position.set(p.x + p.rightX * wallSide * (p.roadHalf + 2.3), p.y + 1.9, p.z + p.rightZ * wallSide * (p.roadHalf + 2.3));
    obj.rotation.set(0, p.heading, 0);
    obj.scale.set(1, 1, 1);
    obj.updateMatrix();
    wallMats.push(obj.matrix.clone());

    obj.position.set(p.x + p.rightX * wallSide * (p.roadHalf + 1.85), p.y + 4.5, p.z + p.rightZ * wallSide * (p.roadHalf + 1.85));
    obj.updateMatrix();
    fenceMats.push(obj.matrix.clone());
  }
  makeInstanced(parent, wallGeo, retainMat, wallMats);
  makeInstanced(parent, fencePostGeo, darkMetal, fenceMats);

  // 成组黑黄弯道箭头指示牌 (>>> / <<<)
  const chevRightMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(true), toneMapped: false, side: THREE.DoubleSide });
  const chevLeftMat = new THREE.MeshBasicMaterial({ map: createChevronBoardTexture(false), toneMapped: false, side: THREE.DoubleSide });
  const chevPostMats = [], chevRightMats = [], chevLeftMats = [];
  for (let s = 10; s < len; s += 11) {
    if (isInTunnel(s, 'akina') || isInBridge(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    if (Math.abs(p.curvature) < 0.0076) continue;
    const isRightTurn = p.curvature < 0;
    const outerSide = isRightTurn ? -1 : 1;
    const bp = roadPos(s, outerSide * (p.roadHalf + 1.15), 0, 'akina');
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
  makeInstanced(parent, unitBox, darkMetal, chevPostMats);
  makeInstanced(parent, unitPlane, chevRightMat, chevRightMats);
  makeInstanced(parent, unitPlane, chevLeftMat, chevLeftMats);

  // 弯道加密猫眼反光柱
  const delinPoleMats = [], delinTipMats = [];
  for (let s = 6; s < len; s += 6) {
    if (isInTunnel(s, 'akina') || isInBridge(s, 'akina')) continue;
    const p = roadAt(s, 'akina');
    if (Math.abs(p.curvature) < 0.0075 && s % 18 !== 0) continue;
    for (const side of [-1, 1]) {
      const bp = roadPos(s, side * (p.roadHalf + 0.62), 0, 'akina');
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

  // 暖橙钠灯 + 湿滑山道纵向暖橙倒影光池
  const poleMats = [], armMats = [], bulbMats = [], poolMats = [];
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa44a, transparent: true, opacity: 0.84, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let s = 26; s < len - 14; s += 48) {
    if (isInTunnel(s, 'akina')) continue;
    const side = Math.floor(s / 48) % 2 === 0 ? 1 : -1;
    const p = roadAt(s, 'akina');
    const rh = p.roadHalf;
    const base = roadPos(s, side * (rh + 1.5), 0, 'akina');
    obj.position.set(base.x, base.y + 3.45, base.z);
    obj.rotation.set(0, p.heading, 0);
    obj.scale.set(0.13, 6.9, 0.13);
    obj.updateMatrix();
    poleMats.push(obj.matrix.clone());

    obj.position.set(base.x - p.rightX * side * 1.1, base.y + 6.82, base.z - p.rightZ * side * 1.1);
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

    const pp = roadPos(s, side * (rh - 2.4), 0.036, 'akina');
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
  const len = cfg.trackLength;

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  scene.background = new THREE.Color(isShibuya ? 0x040711 : 0x050c16);
  scene.fog = new THREE.FogExp2(isShibuya ? 0x060a16 : 0x06101c, isShibuya ? 0.0052 : 0.007);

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
    const notBridge = (p) => !isInBridge(p.s, 'akina');
    roadRibbonVar(worldGroup, (p) => [-(p.roadHalf + 3.4), -(p.roadHalf + 0.2)], shoulderMat, -0.14, 3.5, 10, 10, mapId, notBridge);
    roadRibbonVar(worldGroup, (p) => [p.roadHalf + 0.2, p.roadHalf + 3.4], shoulderMat, -0.14, 3.5, 10, 10, mapId, notBridge);
  }
  roadRibbonVar(worldGroup, (p) => [-p.roadHalf, p.roadHalf], asphaltMat, 0.015, 2.0, 14, 14, mapId);

  for (const side of [-1, 1]) {
    roadRibbonVar(
      worldGroup,
      (p) => (side < 0 ? [-(p.roadHalf - 0.2), -(p.roadHalf - 1.1)] : [p.roadHalf - 1.1, p.roadHalf - 0.2]),
      gutterMat, 0.022, 2.5, 2, 8, mapId
    );
    roadRibbonVar(
      worldGroup,
      (p) => (side < 0 ? [-(p.roadHalf - 1.04), -(p.roadHalf - 1.18)] : [p.roadHalf - 1.18, p.roadHalf - 1.04]),
      edgeMat, 0.036, 3.0, 2, 10, mapId
    );
    roadRibbonVar(
      worldGroup,
      (p) => (side < 0 ? [-(p.roadHalf + 0.25), -(p.roadHalf - 0.2)] : [p.roadHalf - 0.2, p.roadHalf + 0.25]),
      concreteMat, 0.082, 3.0, 2, 8, mapId
    );
  }

  // 波纹钢护栏（紧贴动态可变路宽 p.roadHalf！）
  const railTex = createGuardrailTexture();
  const railMat = new THREE.MeshStandardMaterial({ map: railTex, metalness: 0.72, roughness: 0.34, envMapIntensity: 1.1 });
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
    if (isShibuya && (isInCrossing(s, 'shibuya', 20) || isInElevated(s, 'shibuya'))) continue;
    const pCur = roadAt(s, mapId);
    const pNxt = roadAt(sNext, mapId);
    const nextSkip = isShibuya && (isInCrossing(sNext, 'shibuya', 20) || isInElevated(sNext, 'shibuya'));
    for (const side of [-1, 1]) {
      const rCur = pCur.roadHalf + 0.42;
      const rNxt = pNxt.roadHalf + 0.42;
      dummy.position.copy(roadPos(s, side * rCur, 0.49, mapId));
      dummy.rotation.set(0, pCur.heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      if (pi < postMesh.count) postMesh.setMatrixAt(pi++, dummy.matrix);
      if (!nextSkip) {
        railSegs.push({
          a: roadPos(s, side * (rCur - 0.08), 0.74, mapId),
          b: roadPos(sNext, side * (rNxt - 0.08), 0.74, mapId),
        });
      }
    }
  }
  postMesh.count = pi; postMesh.computeBoundingSphere(); worldGroup.add(postMesh);

  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.32, 1), railMat, Math.max(1, railSegs.length));
  railSegs.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    dummy.position.copy(a).add(b).multiplyScalar(0.5);
    dummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    dummy.scale.set(1, 1, delta.length() + 0.08);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  });
  rails.count = railSegs.length;
  rails.computeBoundingSphere(); worldGroup.add(rails);

  const catEyeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xff4c6b : 0xff9d3a, toneMapped: false });
  const reflMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), catEyeMat, Math.floor(len / 10) * 2 + 8);
  let ri = 0;
  for (let s = 5; s < len; s += 10) {
    if (isShibuya && isInCrossing(s, 'shibuya', 20)) continue;
    const pCur = roadAt(s, mapId);
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * (pCur.roadHalf + 0.28), 0.92, mapId));
      dummy.rotation.set(0, pCur.heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      if (ri < reflMesh.count) reflMesh.setMatrixAt(ri++, dummy.matrix);
    }
  }
  reflMesh.count = ri; reflMesh.computeBoundingSphere(); worldGroup.add(reflMesh);

  // 车道标线
  if (isShibuya) {
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xe8b238, side: THREE.DoubleSide });
    const notCross = (p) => !isInCrossing(p.s, 'shibuya', 16);
    roadRibbonVar(worldGroup, () => [-0.22, -0.09], yellowLineMat, 0.038, 3.0, 1, 10, mapId, notCross);
    roadRibbonVar(worldGroup, () => [0.09, 0.22], yellowLineMat, 0.038, 3.0, 1, 10, mapId, notCross);

    const laneDash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.016, 3.4), new THREE.MeshBasicMaterial({ color: 0xdce6ee }), Math.floor(len / 10) * 2 + 8);
    let ldi = 0;
    for (let s = 5; s < len; s += 10) {
      if (isInCrossing(s, 'shibuya', 22)) continue;
      const pCur = roadAt(s, mapId);
      const lane = Math.min(3.65, pCur.roadHalf * 0.48);
      for (const laneOff of [-lane, lane]) {
        dummy.position.copy(roadPos(s, laneOff, 0.038, mapId));
        dummy.rotation.set(0, pCur.heading, 0);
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

  const puddleZones = [];
  for (let s = 18; s < len; s += 10) {
    if (rnd() > 0.56) continue;
    const rh = roadAt(s, mapId).roadHalf;
    puddleZones.push({ s, off: (rnd() - 0.5) * (rh * 1.2), halfW: 1.45, halfL: 3.6 });
  }

  const lamps = [];
  let signalCtrl = null;
  if (isShibuya) signalCtrl = buildShibuyaCity(worldGroup, lamps, concreteMat);
  else buildAkinaProps(worldGroup, lamps, concreteMat);
  createTunnels(worldGroup, lamps, mapId, concreteMat);

  // 玩法核心引导层：最佳走线 + 弯心 Apex 发光标靶 + 路段 Boost Pads 加速带
  const guides = buildGameplayGuides(worldGroup, mapId);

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

  /** 检测车辆是否命中弯心 Apex 贴弯区 */
  function findApexHit(sPos, offPos) {
    const list = cfg.apexes;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (Math.abs(signedTrackDelta(sPos, a.s, len)) <= 9.5) {
        const rh = roadAt(a.s, mapId).roadHalf;
        const innerDist = rh - a.side * offPos;
        if (innerDist <= 3.15 && innerDist >= 0.4) return a;
      }
    }
    return null;
  }

  /** 检测车辆是否碾过路段加速带（Boost Pad） */
  function findBoostPadHit(sPos, offPos) {
    const list = cfg.boostPads;
    for (let i = 0; i < list.length; i++) {
      const pad = list[i];
      if (Math.abs(signedTrackDelta(sPos, pad.s, len)) <= pad.halfL && Math.abs(offPos - pad.offset) <= pad.halfW + 0.65) {
        return pad;
      }
    }
    return null;
  }

  return {
    isOnPuddle,
    findApexHit,
    findBoostPadHit,
    setRacingLineVisible: guides.setRacingLineVisible,
    getCrosswalks() {
      return signalCtrl?.crosswalks ? signalCtrl.crosswalks : [];
    },
    getSignalState() {
      if (!signalCtrl) return { active: false, state: 'none', crossS: -1, remaining: 0 };
      const rem = signalCtrl.state === 'green' ? 5.5 - signalCtrl.cycle : signalCtrl.state === 'yellow' ? 7.0 - signalCtrl.cycle : 11.0 - signalCtrl.cycle;
      return { active: true, state: signalCtrl.state, crossS: signalCtrl.crossS, remaining: Math.max(0, rem) };
    },
    setQuality(q) { currentQuality = q; },
    updateLights(s, dt = 0.016) {
      uTime.value += dt;
      guides.pulse(uTime.value);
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
          light.intensity = (item.lamp.isTunnel ? (isShibuya ? 62 : 48) : isShibuya ? 32 : 42) * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
    dispose() {
      const sharedTexSet = new Set(loadedTexCache.values());
      const disposedMats = new Set();
      const disposedTex = new Set();
      const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
      worldGroup.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m || disposedMats.has(m)) continue;
            disposedMats.add(m);
            for (const k of texKeys) {
              const t = m[k];
              if (t && !sharedTexSet.has(t) && !disposedTex.has(t) && typeof t.dispose === 'function') {
                disposedTex.add(t);
                t.dispose();
              }
            }
            if (typeof m.dispose === 'function') m.dispose();
          }
        }
      });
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
    const geo = new THREE.PlaneGeometry(12.2, 3.8);
    geo.rotateX(-Math.PI / 2);
    const max = Math.floor(len / 34) + 2;
    mesh = new THREE.InstancedMesh(geo, mat, max);
    const dummy = new THREE.Object3D();
    dummy.rotation.order = 'YXZ';
    let count = 0;
    for (let s = 38; s < len - 20; s += 38) {
      const p = roadAt(s, mapId);
      const pitch = Math.asin(THREE.MathUtils.clamp(p.slope, -0.3, 0.3));
      dummy.position.set(p.x, p.y + 0.062, p.z);
      dummy.rotation.set(pitch, p.heading, 0);
      dummy.scale.set((p.roadHalf * 1.84) / 12.2, 1, 1);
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
