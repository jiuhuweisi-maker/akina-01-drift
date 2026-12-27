import * as THREE from 'three';

export const MAPS = {
  akina: {
    id: 'akina',
    name: '秋名山',
    sub: '雨夜山道发卡弯',
    trackLength: 1650,
    roadHalf: 6.25,
    loop: false,
    tunnels: [
      [420, 515],
      [1060, 1155],
    ],
  },
  shibuya: {
    id: 'shibuya',
    name: '赛博涩谷',
    sub: '霓虹十字路口环线',
    trackLength: 1520,
    roadHalf: 7.4,
    loop: true,
    tunnels: [[760, 845]],
    crossingZone: [290, 355],
  },
};

let activeMapId = 'akina';
export function setActiveMap(mapId) {
  activeMapId = MAPS[mapId] ? mapId : 'akina';
  return MAPS[activeMapId];
}
export function getActiveMap() { return MAPS[activeMapId]; }
export function getTrackLength() { return MAPS[activeMapId].trackLength; }
export function getRoadHalf() { return MAPS[activeMapId].roadHalf; }
export const TRACK_LENGTH = 1650;
export const ROAD_HALF = 6.25;
export const TUNNEL_ZONES = MAPS.akina.tunnels;

export function isInTunnel(s) {
  const zones = MAPS[activeMapId].tunnels;
  const len = MAPS[activeMapId].trackLength;
  const ss = MAPS[activeMapId].loop ? ((s % len) + len) % len : s;
  for (let i = 0; i < zones.length; i++) {
    if (ss >= zones[i][0] && ss <= zones[i][1]) return true;
  }
  return false;
}

let seed = 48721;
function resetSeed(val = 48721) { seed = val >>> 0; }
function rnd() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }

export function roadAt(s, mapId = activeMapId) {
  if (mapId === 'shibuya') {
    const len = MAPS.shibuya.trackLength;
    const u = ((s % len) + len) % len;
    const x = 14 * Math.sin(u * 0.011) + 9 * Math.sin(u * 0.024 + 0.8);
    const dx = 14 * 0.011 * Math.cos(u * 0.011) + 9 * 0.024 * Math.cos(u * 0.024 + 0.8);
    const ddx = -14 * 0.011 * 0.011 * Math.sin(u * 0.011) - 9 * 0.024 * 0.024 * Math.sin(u * 0.024 + 0.8);
    const y = 0.55 * Math.sin(u * 0.008);
    const heading = -Math.atan(dx);
    return { x, y, z: -u, dx, ddx, heading, rightX: Math.cos(heading), rightZ: -Math.sin(heading) };
  }
  const x = 17 * Math.sin(s * 0.014) + 13 * Math.sin(s * 0.032 + 0.5) + 7 * Math.sin(s * 0.058 + 1.4);
  const dx = 17 * 0.014 * Math.cos(s * 0.014) + 13 * 0.032 * Math.cos(s * 0.032 + 0.5) + 7 * 0.058 * Math.cos(s * 0.058 + 1.4);
  const ddx = -17 * 0.014 * 0.014 * Math.sin(s * 0.014) - 13 * 0.032 * 0.032 * Math.sin(s * 0.032 + 0.5) - 7 * 0.058 * 0.058 * Math.sin(s * 0.058 + 1.4);
  const y = 1.1 * Math.sin(s * 0.014) - s * 0.012;
  const heading = -Math.atan(dx);
  return { x, y, z: -s, dx, ddx, heading, rightX: Math.cos(heading), rightZ: -Math.sin(heading) };
}

export function roadPos(s, side = 0, elevation = 0, mapId = activeMapId) {
  const p = roadAt(s, mapId);
  return new THREE.Vector3(p.x + side * p.rightX, p.y + elevation, p.z + side * p.rightZ);
}

function box(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// 缓存加载的 CC0 真实贴图，避免切图重复请求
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
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.18, 'rgba(255,232,200,0.48)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.12)');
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
    c.fillStyle = ((x / 16 + y / 16) & 1) === 0 ? '#eef5f7' : '#101a24';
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
  c.fillStyle = '#09131f';
  c.fillRect(0, 0, 512, 96);
  c.fillStyle = accent;
  c.fillRect(0, 0, 512, 8);
  c.fillRect(0, 88, 512, 8);
  c.fillStyle = '#f2f8fa';
  c.font = '900 42px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 现代精致玻璃幕墙贴图（替代粗糙波点方块） */
function createGlassCurtainTexture(variant = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 512;
  const c = canvas.getContext('2d');
  const baseGrad = c.createLinearGradient(0, 0, 0, 512);
  if (variant === 0) {
    baseGrad.addColorStop(0, '#0a1220');
    baseGrad.addColorStop(0.5, '#101b2e');
    baseGrad.addColorStop(1, '#080e1a');
  } else {
    baseGrad.addColorStop(0, '#100f22');
    baseGrad.addColorStop(0.5, '#17142e');
    baseGrad.addColorStop(1, '#0a0b18');
  }
  c.fillStyle = baseGrad;
  c.fillRect(0, 0, 256, 512);

  let s = 3100 + variant * 7919;
  const pr = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };

  // 细密横向楼层幕墙条带 + 少量暖白/冷青办公灯光（极克制高级）
  for (let y = 0; y < 512; y += 16) {
    c.fillStyle = 'rgba(130,175,215,0.08)';
    c.fillRect(0, y, 256, 2);
    const floorLit = pr() > 0.56;
    if (floorLit) {
      const startX = Math.floor(pr() * 4) * 48;
      const span = 32 + Math.floor(pr() * 3) * 48;
      c.fillStyle = variant === 0
        ? (pr() > 0.35 ? 'rgba(255,222,168,0.48)' : 'rgba(110,224,255,0.42)')
        : (pr() > 0.45 ? 'rgba(255,195,155,0.45)' : 'rgba(195,140,255,0.38)');
      c.fillRect(startX, y + 4, span, 8);
    }
    // 竖向窗棂
    for (let x = 0; x < 256; x += 16) {
      c.fillStyle = 'rgba(6,10,18,0.72)';
      c.fillRect(x, y, 2, 16);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 高质感竖版霓虹店招/广告牌（6 款原创赛博日文风格） */
function createVerticalNeonSign(lines, bg, fg, glow) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, 128, 512);
  c.strokeStyle = glow;
  c.lineWidth = 8;
  c.strokeRect(6, 6, 116, 500);
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 2;
  c.strokeRect(14, 14, 100, 484);

  c.shadowColor = glow;
  c.shadowBlur = 14;
  c.fillStyle = fg;
  c.font = '900 58px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const step = 420 / Math.max(1, lines.length);
  lines.forEach((ch, idx) => {
    c.fillText(ch, 64, 54 + step * (idx + 0.5));
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 高架日英双语导视牌 */
function createHighwaySignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 160;
  const c = canvas.getContext('2d');
  c.fillStyle = '#0d4a46';
  c.fillRect(0, 0, 512, 160);
  c.strokeStyle = '#e8f4f2';
  c.lineWidth = 6;
  c.strokeRect(6, 6, 500, 148);
  c.fillStyle = '#f2faf9';
  c.font = '900 34px sans-serif';
  c.fillText('渋谷  SHIBUYA', 34, 54);
  c.fillStyle = '#a8e8df';
  c.font = '700 22px sans-serif';
  c.fillText('↑ 明治通り   ↗ 表参道   ← 原宿', 34, 112);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 十字路口大型斑马线 + 停车线 + 路面导向箭头贴图 */
function createCrosswalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 512, 512);
  c.fillStyle = 'rgba(232,242,248,0.82)';
  // 四边粗斑马线
  for (let i = 46; i < 466; i += 34) {
    c.fillRect(i, 22, 18, 84);
    c.fillRect(i, 406, 18, 84);
    c.fillRect(22, i, 84, 18);
    c.fillRect(406, i, 84, 18);
  }
  // 停车白线
  c.fillRect(36, 118, 440, 8);
  c.fillRect(36, 386, 440, 8);
  // 中心斜向斑马线
  c.save();
  c.translate(256, 256);
  c.rotate(Math.PI / 4);
  for (let i = -130; i <= 130; i += 32) c.fillRect(i, -155, 13, 310);
  c.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 路面白色导向箭头贴图 */
function createRoadArrowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 128, 256);
  c.fillStyle = 'rgba(235,244,250,0.78)';
  c.beginPath();
  c.moveTo(64, 18); c.lineTo(108, 92); c.lineTo(78, 92);
  c.lineTo(78, 236); c.lineTo(50, 236); c.lineTo(50, 92); c.lineTo(20, 92);
  c.closePath();
  c.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 卡拍漂移：高对比发光节拍门 + 方向引导箭头 (>>>) 贴图 */
function createBeatGateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 512, 192);
  // 双层发光节拍横线
  const g1 = c.createLinearGradient(0, 128, 0, 192);
  g1.addColorStop(0, 'rgba(255,255,255,0)');
  g1.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  g1.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g1;
  c.fillRect(0, 134, 512, 42);

  // 三枚醒目入弯前向引导箭头 (chevron)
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

/** 兜底程序化环境贴图（首帧立即可用，CC0 真实全景 JPG 加载完无缝替换） */
function createFallbackEnvMap(renderer, isShibuya) {
  if (!renderer) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const c = canvas.getContext('2d');
  const sky = c.createLinearGradient(0, 0, 0, 128);
  if (isShibuya) {
    sky.addColorStop(0, '#090922'); sky.addColorStop(0.49, '#2c1e4a'); sky.addColorStop(0.54, '#1b3850'); sky.addColorStop(1, '#070712');
  } else {
    sky.addColorStop(0, '#071324'); sky.addColorStop(0.49, '#27435c'); sky.addColorStop(0.54, '#1b2834'); sky.addColorStop(1, '#081018');
  }
  c.fillStyle = sky; c.fillRect(0, 0, 256, 128);
  const eq = new THREE.CanvasTexture(canvas);
  eq.mapping = THREE.EquirectangularReflectionMapping;
  eq.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(eq);
  eq.dispose(); pmrem.dispose();
  return rt.texture;
}

/** 真实 Poly Haven CC0 湿滑沥青 PBR 材质（albedo + roughness + normal） */
function createAsphaltMaterial(renderer, isShibuya) {
  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const diff = loadCachedTex('/textures/asphalt_diff.jpg', { isColor: true, repeatX: 2, repeatY: 1, maxAniso });
  const rough = loadCachedTex('/textures/asphalt_rough.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso });
  const nor = loadCachedTex('/textures/asphalt_nor.jpg', { isColor: false, repeatX: 2, repeatY: 1, maxAniso });

  const uniforms = {
    uTime: { value: 0 },
    uTint: { value: isShibuya ? new THREE.Vector3(0.018, 0.014, 0.028) : new THREE.Vector3(0.01, 0.02, 0.032) },
  };
  const mat = new THREE.MeshStandardMaterial({
    // 深色湿滑沥青基色：彻底打碎涩谷整片发紫的塑料反光
    color: isShibuya ? 0x525a6c : 0x667480,
    map: diff,
    roughnessMap: rough,
    normalMap: nor,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: isShibuya ? 0.42 : 0.48,
    metalness: 0.22,
    envMapIntensity: isShibuya ? 1.25 : 1.05,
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
  return smoothstep(0.18, 0.72, sin(p.x * 0.42) * cos(p.y * 0.14) * 0.5 + 0.5 + sin(p.x * 0.9 - p.y * 0.22) * 0.25);
}
float wetRipple(vec2 p, float t, float sc) {
  vec2 uv = p * sc;
  vec2 id = floor(uv);
  vec2 gv = fract(uv) - 0.5;
  float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float ph = fract(t * 0.9 + h);
  return smoothstep(0.08, 0.0, abs(length(gv) - ph * 0.4)) * (1.0 - ph) * (1.0 - ph);
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float pMask = wetPuddleMask(vWetWorldPos.xz);
float rip = wetRipple(vWetWorldPos.xz, uTime, 0.55);
roughnessFactor = clamp(mix(roughnessFactor, 0.08, pMask * 0.75) - rip * 0.06, 0.06, 0.92);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float nDotV = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
float fres = pow(1.0 - nDotV, 4.0);
totalEmissiveRadiance += uTint * (fres * 0.55 + wetPuddleMask(vWetWorldPos.xz) * 0.16);`
      );
  };
  mat.customProgramCacheKey = () => `akina-cc0-asphalt-${isShibuya ? 'shibuya' : 'akina'}-v1`;
  return mat;
}

/** 真实 Poly Haven CC0 混凝土材质（用于挡墙、隧道内壁、路沿） */
function createConcreteMaterial(renderer, tint = 0x8f9aa4) {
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

function roadRibbon(parent, side1, side2, mat, elevation = 0, step = 3, uvScaleX = 12.5, uvScaleY = 12, mapId = activeMapId) {
  const len = MAPS[mapId].trackLength;
  const verts = [], normals = [], uvs = [], indices = [];
  for (let s = 0; s <= len; s += step) {
    const p = roadAt(s, mapId);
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
  parent.add(mesh);
  return mesh;
}

function createGantry(parent, sPos, label, accent, mapId) {
  const p = roadAt(sPos, mapId);
  const rh = MAPS[mapId].roadHalf;
  const g = new THREE.Group();
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.heading;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x15222c, metalness: 0.72, roughness: 0.42 });

  for (const side of [-1, 1]) box(g, darkMetal, 0.38, 6.9, 0.38, side * (rh + 0.9), 3.45, 0);
  box(g, darkMetal, (rh + 1.15) * 2, 0.42, 0.45, 0, 6.85, 0);
  const bannerMat = new THREE.MeshBasicMaterial({ map: createBannerTexture(label, accent), toneMapped: false, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  banner.position.set(0, 6.15, 0.26);
  g.add(banner);
  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  bannerBack.position.set(0, 6.15, -0.26);
  bannerBack.rotation.y = Math.PI;
  g.add(bannerBack);

  const line = new THREE.Mesh(new THREE.PlaneGeometry(rh * 2, 2.2), new THREE.MeshBasicMaterial({ map: createCheckerTexture(), side: THREE.DoubleSide }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.046, 0);
  g.add(line);
  parent.add(g);
}

/** 分段混凝土隧道 + 两侧腰线暖橘灯带 + 顶部连续灯带 */
function createTunnels(parent, lamps, mapId, concreteMat) {
  const rh = MAPS[mapId].roadHalf;
  const isShibuya = mapId === 'shibuya';
  const stripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x5aeaff : 0xffb366, toneMapped: false });
  const sideStripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xff4ea8 : 0xff9b4a, toneMapped: false });
  const wallGeo = new THREE.BoxGeometry(0.95, 6.2, 5.4);
  const roofGeo = new THREE.BoxGeometry((rh + 1.35) * 2, 0.85, 5.4);
  const stripGeo = new THREE.BoxGeometry(3.4, 0.14, 0.42);
  const sideStripGeo = new THREE.BoxGeometry(0.12, 0.18, 4.4);
  const dummy = new THREE.Object3D();

  for (const [start, end] of MAPS[mapId].tunnels) {
    const segs = Math.ceil((end - start) / 5);
    const walls = new THREE.InstancedMesh(wallGeo, concreteMat, segs * 2);
    const roofs = new THREE.InstancedMesh(roofGeo, concreteMat, segs);
    const strips = new THREE.InstancedMesh(stripGeo, stripMat, Math.ceil((end - start) / 10));
    const sideStrips = new THREE.InstancedMesh(sideStripGeo, sideStripMat, segs * 2);
    let wi = 0, ri = 0, si = 0, li = 0;

    for (let s = start; s < end; s += 5) {
      const p = roadAt(s + 2.5, mapId);
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + p.rightX * side * (rh + 1.0), p.y + 3.05, p.z + p.rightZ * side * (rh + 1.0));
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walls.setMatrixAt(wi++, dummy.matrix);

        // 内壁腰线连续灯带
        dummy.position.set(p.x + p.rightX * side * (rh + 0.48), p.y + 1.85, p.z + p.rightZ * side * (rh + 0.48));
        dummy.updateMatrix();
        sideStrips.setMatrixAt(li++, dummy.matrix);
      }
      dummy.position.set(p.x, p.y + 6.25, p.z);
      dummy.rotation.set(0, p.heading, 0);
      dummy.updateMatrix();
      roofs.setMatrixAt(ri++, dummy.matrix);

      if ((s - start) % 10 === 0) {
        dummy.position.set(p.x, p.y + 5.76, p.z);
        dummy.rotation.set(0, p.heading, 0);
        dummy.updateMatrix();
        strips.setMatrixAt(si++, dummy.matrix);
        lamps.push({ s: s + 2.5, point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true, color: isShibuya ? 0x5aeaff : 0xffaa55 });
      }
    }
    walls.count = wi; roofs.count = ri; strips.count = si; sideStrips.count = li;
    walls.computeBoundingSphere(); roofs.computeBoundingSphere(); strips.computeBoundingSphere(); sideStrips.computeBoundingSphere();
    parent.add(walls, roofs, strips, sideStrips);
  }
}

/** 重做【赛博涩谷】：多层错落玻璃幕墙楼 + 高质感竖版霓虹店招 + 路口斑马线/箭头/停车线/高架导视牌 */
function buildShibuyaCity(parent, lamps) {
  const len = MAPS.shibuya.trackLength;
  const rh = MAPS.shibuya.roadHalf;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x161d2c, metalness: 0.78, roughness: 0.35 });
  const glassA = createGlassCurtainTexture(0);
  const glassB = createGlassCurtainTexture(1);
  const towerMatA = new THREE.MeshStandardMaterial({ map: glassA, emissiveMap: glassA, emissive: 0xffffff, emissiveIntensity: 0.78, roughness: 0.25, metalness: 0.65 });
  const towerMatB = new THREE.MeshStandardMaterial({ map: glassB, emissiveMap: glassB, emissive: 0xffffff, emissiveIntensity: 0.74, roughness: 0.25, metalness: 0.65 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x14192a, roughness: 0.55, metalness: 0.6 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, toneMapped: false });
  const storefrontMat = new THREE.MeshBasicMaterial({ color: 0x2a4564, toneMapped: false });

  // 6 款竖版日文/赛博霓虹广告牌贴图
  const signDefs = [
    [['渋', '谷', '電', '脳'], '#12081e', '#fff0f8', '#ff3ea5'],
    [['夜', '行', '速', '度'], '#071828', '#e6fbff', '#38e8ff'],
    [['零', '時', '工', '房'], '#1a120a', '#fff4df', '#ffaa44'],
    [['新', '宿', '回', '廊'], '#0c1028', '#f0ebff', '#9c6bff'],
    [['東', '京', '都', '心'], '#081d18', '#eafff8', '#38f0b0'],
    [['峠', '公', '路', '01'], '#1e0b14', '#ffe8f0', '#ff5468'],
  ];
  const signMats = signDefs.map(([lines, bg, fg, glow]) =>
    new THREE.MeshBasicMaterial({ map: createVerticalNeonSign(lines, bg, fg, glow), toneMapped: false, side: THREE.DoubleSide })
  );

  // 多层错落建筑群（底层商业橱窗 + 主塔楼 + 退台顶层机房 + 红色航标灯 + 竖版霓虹店招）
  for (let s = 18; s < len - 18; s += 38) {
    if (s > 276 && s < 368) continue;
    for (const side of [-1, 1]) {
      const w = 10 + rnd() * 7;
      const d = 14 + rnd() * 12;
      const h = 24 + rnd() * 40;
      const basePos = roadPos(s, side * (rh + 6.8 + w * 0.5 + rnd() * 3.5), 0, 'shibuya');
      const heading = roadAt(s, 'shibuya').heading;

      const bldg = new THREE.Group();
      bldg.position.copy(basePos);
      bldg.rotation.y = heading;

      // 底层商业基座
      box(bldg, crownMat, w + 1.2, 5.2, d + 1.0, 0, 2.6, 0);
      box(bldg, storefrontMat, 0.14, 3.2, d * 0.86, -side * (w * 0.5 + 0.62), 2.1, 0);
      // 中层玻璃幕墙主体
      box(bldg, rnd() > 0.45 ? towerMatA : towerMatB, w, h, d, 0, 5.2 + h * 0.5, 0);
      // 缩进退台顶层 + 航标灯
      const topH = 4 + rnd() * 7;
      box(bldg, crownMat, w * 0.64, topH, d * 0.64, 0, 5.2 + h + topH * 0.5, 0);
      box(bldg, beaconMat, 0.45, 0.45, 0.45, 0, 5.2 + h + topH + 0.25, 0);

      // 悬挂竖版霓虹灯箱招牌（面向赛道）
      if (rnd() > 0.28) {
        const sMat = signMats[Math.floor(rnd() * signMats.length)];
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 8.8), sMat);
        sign.position.set(-side * (w * 0.5 + 1.2), 11.5 + rnd() * 7, (rnd() - 0.5) * d * 0.45);
        sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        bldg.add(sign);
      }
      parent.add(bldg);
    }
  }

  // 涩谷全向十字路口核心
  const crossS = 322;
  const cp = roadAt(crossS, 'shibuya');
  const crossGroup = new THREE.Group();
  crossGroup.position.set(cp.x, cp.y, cp.z);
  crossGroup.rotation.y = cp.heading;

  const sideRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 26),
    new THREE.MeshStandardMaterial({ color: 0x1a1e2a, roughness: 0.36, metalness: 0.28 })
  );
  sideRoad.rotation.x = -Math.PI / 2;
  sideRoad.position.y = 0.012;
  crossGroup.add(sideRoad);

  const crosswalk = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ map: createCrosswalkTexture(), transparent: true, depthWrite: false })
  );
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.y = 0.048;
  crossGroup.add(crosswalk);

  // 路口进场白色路面导向箭头
  const arrowTex = createRoadArrowTexture();
  const arrowMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false });
  for (const ax of [-3.4, 0, 3.4]) {
    const arr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.4), arrowMat);
    arr.rotation.x = -Math.PI / 2;
    arr.position.set(ax, 0.046, 18.5);
    crossGroup.add(arr);
  }

  // 高架日英双语导视牌
  const guideGantry = new THREE.Group();
  guideGantry.position.set(0, 0, 24);
  for (const sx of [-rh - 1.2, rh + 1.2]) box(guideGantry, darkMetal, 0.35, 7.6, 0.35, sx, 3.8, 0);
  box(guideGantry, darkMetal, (rh + 1.4) * 2, 0.35, 0.35, 0, 7.5, 0);
  const gBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 2.7),
    new THREE.MeshBasicMaterial({ map: createHighwaySignTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  gBoard.position.set(0, 6.75, 0.25);
  guideGantry.add(gBoard);
  crossGroup.add(guideGantry);

  // 四角大号竖版霓虹看板
  for (const [sx, sz, idx] of [[-13.2, -13, 0], [13.2, -13, 1], [-13.2, 13, 2], [13.2, 13, 3]]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 16.0), signMats[idx]);
    scr.position.set(sx, 11.5, sz);
    scr.lookAt(0, 10, 22);
    crossGroup.add(scr);
  }

  // 赛博涩谷红绿灯潮汐窗口（周期 11s：绿 5.5s -> 黄 1.5s -> 红 4.0s）
  const signalLampMat = new THREE.MeshBasicMaterial({ color: 0x36ff9d, toneMapped: false });
  const signalBar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.72, 0.35), signalLampMat);
  signalBar.position.set(0, 7.6, -13.5);
  crossGroup.add(signalBar);

  const laserWall = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 2.8),
    new THREE.MeshBasicMaterial({ color: 0xff288c, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  laserWall.position.set(0, 1.4, 0);
  laserWall.visible = false;
  crossGroup.add(laserWall);

  const crossCars = [
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), new THREE.MeshBasicMaterial({ color: 0xff80c8, toneMapped: false })),
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), new THREE.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false })),
  ];
  crossCars[0].position.set(-28, 0.55, -4.5);
  crossCars[1].position.set(28, 0.55, 4.5);
  crossGroup.add(crossCars[0], crossCars[1]);
  parent.add(crossGroup);

  // 人行天桥
  for (const bridgeS of [185, 1120]) {
    const bp = roadAt(bridgeS, 'shibuya');
    const bg = new THREE.Group();
    bg.position.set(bp.x, bp.y, bp.z);
    bg.rotation.y = bp.heading;
    box(bg, darkMetal, rh * 2 + 5, 1.35, 3.2, 0, 6.8, 0);
    box(bg, new THREE.MeshBasicMaterial({ color: 0xff3ca4, toneMapped: false }), rh * 2 + 4.8, 0.16, 0.14, 0, 6.22, 1.62);
    box(bg, new THREE.MeshBasicMaterial({ color: 0x3ce8ff, toneMapped: false }), rh * 2 + 4.8, 0.16, 0.14, 0, 7.38, 1.62);
    for (const side of [-1, 1]) box(bg, darkMetal, 0.65, 7.2, 0.65, side * (rh + 2.2), 3.6, 0);
    parent.add(bg);
  }

  // 暖琥珀 / 冷电光青交替城市路灯
  const poleGeo = new THREE.CylinderGeometry(0.085, 0.13, 6.8, 6);
  const bulbGeo = new THREE.BoxGeometry(0.5, 0.1, 1.1);
  for (let s = 44; s < len - 24; s += 56) {
    if (isInTunnel(s) || (s > 302 && s < 342)) continue;
    const idx = Math.floor(s / 56);
    const side = idx % 2 === 0 ? 1 : -1;
    const colHex = idx % 2 === 0 ? 0xffb368 : 0x52e2ff;
    const g = new THREE.Group();
    g.position.copy(roadPos(s, side * (rh + 1.55), 0, 'shibuya'));
    g.rotation.y = roadAt(s, 'shibuya').heading;
    const pole = new THREE.Mesh(poleGeo, darkMetal);
    pole.position.y = 3.4;
    g.add(pole);
    box(g, darkMetal, 0.12, 0.14, 2.1, 0, 6.72, -0.75);
    const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: colHex, toneMapped: false }));
    bulb.position.set(0, 6.58, -1.45);
    g.add(bulb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: colHex, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(5.8, 5.8, 1);
    halo.position.copy(bulb.position);
    g.add(halo);
    parent.add(g);
    lamps.push({ s, point: g.localToWorld(bulb.position.clone()), isTunnel: false, color: colHex });
  }

  return { signalLampMat, laserWall, crossCars, state: 'green', cycle: 0, crossS };
}

/** 重做【秋名山】：多层针叶树林 + 混凝土山体挡墙 + 黄色反光箭头(>>>) + 猫眼反光柱 + 暖橙钠灯池 */
function buildAkinaProps(parent, lamps, concreteMat) {
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x15222c, metalness: 0.72, roughness: 0.42 });
  const pineLow = new THREE.MeshBasicMaterial({ color: 0x0d232b });
  const pineMid = new THREE.MeshBasicMaterial({ color: 0x143036 });
  const pineTop = new THREE.MeshBasicMaterial({ color: 0x1d3f44 });
  const rock = new THREE.MeshBasicMaterial({ color: 0x0d1b24 });
  const rockFar = new THREE.MeshBasicMaterial({ color: 0x08131d });
  const chevronOrange = new THREE.MeshBasicMaterial({ color: 0xffd04d, toneMapped: false });
  const len = MAPS.akina.trackLength;
  const rh = MAPS.akina.roadHalf;

  // 多层叠锥针叶树林（InstancedMesh 三层树冠）
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.4, 5);
  const coneLow = new THREE.ConeGeometry(1.35, 2.4, 6);
  const coneMid = new THREE.ConeGeometry(1.02, 2.2, 6);
  const coneTop = new THREE.ConeGeometry(0.68, 2.0, 6);
  const obj = new THREE.Object3D();

  for (let chunkStart = 0; chunkStart < len; chunkStart += 110) {
    const trunks = new THREE.InstancedMesh(trunkGeo, darkMetal, 85);
    const fLow = new THREE.InstancedMesh(coneLow, pineLow, 85);
    const fMid = new THREE.InstancedMesh(coneMid, pineMid, 85);
    const fTop = new THREE.InstancedMesh(coneTop, pineTop, 85);
    let ti = 0;
    for (let s = chunkStart + 5; s < Math.min(len, chunkStart + 110); s += 4.4) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.28 || ti >= 85) continue;
        const distance = 10.5 + rnd() * 34;
        if (isInTunnel(s) && distance < 17) continue;
        const p = roadPos(s + (rnd() - 0.5) * 4.5, side * distance, -0.35, 'akina');
        const sz = 0.85 + rnd() * 1.6;
        obj.rotation.set(0, rnd() * 6.28, 0);
        obj.scale.setScalar(sz);
        obj.position.set(p.x, p.y + 0.7 * sz, p.z); obj.updateMatrix(); trunks.setMatrixAt(ti, obj.matrix);
        obj.position.set(p.x, p.y + 2.1 * sz, p.z); obj.updateMatrix(); fLow.setMatrixAt(ti, obj.matrix);
        obj.position.set(p.x, p.y + 3.4 * sz, p.z); obj.updateMatrix(); fMid.setMatrixAt(ti, obj.matrix);
        obj.position.set(p.x, p.y + 4.5 * sz, p.z); obj.updateMatrix(); fTop.setMatrixAt(ti, obj.matrix);
        ti++;
      }
    }
    trunks.count = fLow.count = fMid.count = fTop.count = ti;
    trunks.computeBoundingSphere(); fLow.computeBoundingSphere(); fMid.computeBoundingSphere(); fTop.computeBoundingSphere();
    parent.add(trunks, fLow, fMid, fTop);
  }

  // 靠山侧混凝土挡土墙（CC0 concrete_wall_008 材质）
  const wallGeo = new THREE.BoxGeometry(1.1, 3.6, 8.6);
  const retainWalls = new THREE.InstancedMesh(wallGeo, concreteMat, 220);
  let rwi = 0;
  for (let s = 10; s < len - 10; s += 8) {
    if (isInTunnel(s)) continue;
    const p = roadAt(s, 'akina');
    if (rwi < 220) {
      obj.position.set(p.x - p.rightX * (rh + 2.2), p.y + 1.5, p.z - p.rightZ * (rh + 2.2));
      obj.rotation.set(0, p.heading, 0);
      obj.scale.set(1, 1, 1);
      obj.updateMatrix();
      retainWalls.setMatrixAt(rwi++, obj.matrix);
    }
  }
  retainWalls.count = rwi;
  retainWalls.computeBoundingSphere();
  parent.add(retainWalls);

  // 弯道外侧醒目黄黑反光箭头指示牌（>>>）
  for (let s = 60; s < len - 40; s += 26) {
    if (isInTunnel(s)) continue;
    const p = roadAt(s, 'akina');
    if (Math.abs(p.ddx) < 0.018) continue;
    const outerSide = p.ddx > 0 ? -1 : 1;
    const sign = new THREE.Group();
    sign.position.copy(roadPos(s, outerSide * (rh + 1.15), 0, 'akina'));
    sign.rotation.y = p.heading;
    box(sign, darkMetal, 0.09, 2.35, 0.09, 0, 1.15, 0);
    box(sign, chevronOrange, 0.12, 0.65, 1.38, 0, 2.05, 0);
    for (let k = -1; k <= 1; k++) {
      const stripe = box(sign, darkMetal, 0.14, 0.5, 0.14, 0, 2.05, k * 0.42);
      stripe.rotation.x = p.ddx > 0 ? 0.68 : -0.68;
    }
    parent.add(sign);
  }

  // 远山剪影
  const hillGeo = new THREE.ConeGeometry(1, 1, 6);
  for (let s = 0; s < len; s += 62) for (const side of [-1, 1]) {
    const m = new THREE.Mesh(hillGeo, rock);
    const w = 32 + rnd() * 44, h = 22 + rnd() * 48;
    m.scale.set(w, h, w * 0.85);
    m.position.copy(roadPos(s, side * (54 + rnd() * 20), -3 + h * 0.2, 'akina'));
    m.rotation.y = rnd() * 3.14;
    parent.add(m);
  }
  for (let s = 0; s < len; s += 130) for (const side of [-1, 1]) {
    const far = new THREE.Mesh(hillGeo, rockFar);
    const w = 75 + rnd() * 65, h = 55 + rnd() * 68;
    far.scale.set(w, h, w * 0.9);
    far.position.copy(roadPos(s, side * (115 + rnd() * 30), -6 + h * 0.22, 'akina'));
    far.rotation.y = rnd() * 3.14;
    parent.add(far);
  }

  // 暖橙色钠灯路灯池
  const lampGeo = new THREE.CylinderGeometry(0.085, 0.135, 6.7, 6);
  const bulbGeo = new THREE.BoxGeometry(0.46, 0.1, 0.85);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffb866, toneMapped: false });
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 128;
  const gc = glintCanvas.getContext('2d');
  const gGrad = gc.createRadialGradient(64, 64, 4, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255,176,92,0.58)');
  gGrad.addColorStop(1, 'rgba(255,140,52,0)');
  gc.fillStyle = gGrad; gc.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(glintCanvas);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false });

  for (let s = 48; s < len - 24; s += 62) {
    if (isInTunnel(s)) continue;
    const side = Math.floor(s / 62) % 2 === 0 ? 1 : -1;
    const group = new THREE.Group();
    group.position.copy(roadPos(s, side * 8.15, 0, 'akina'));
    group.rotation.y = roadAt(s, 'akina').heading;
    const pole = new THREE.Mesh(lampGeo, darkMetal);
    pole.position.y = 3.35;
    group.add(pole);
    box(group, darkMetal, 0.12, 0.13, 2.1, 0, 6.65, -0.78);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 6.53, -1.42);
    group.add(bulb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa64d, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(6.5, 6.5, 1); halo.position.copy(bulb.position); group.add(halo);
    parent.add(group);

    // 地面暖橙钠灯纵向倒影光池
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 22), poolMat);
    pool.position.copy(roadPos(s, side * 1.1, 0.04, 'akina'));
    pool.rotation.set(-Math.PI / 2, 0, roadAt(s, 'akina').heading);
    parent.add(pool);

    lamps.push({ s, point: group.localToWorld(bulb.position.clone()), isTunnel: false, color: 0xffa248 });
  }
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

  scene.background = new THREE.Color(isShibuya ? 0x070a18 : 0x081320);
  scene.fog = new THREE.FogExp2(isShibuya ? 0x0b0e1e : 0x0a1624, isShibuya ? 0.0085 : 0.0102);

  // 首帧先挂轻量兜底环境贴图，异步加载真实 CC0 夜景全景图后无缝替换
  let activeEnvMap = createFallbackEnvMap(renderer, isShibuya);
  if (activeEnvMap) scene.environment = activeEnvMap;
  let disposed = false;
  const envUrl = isShibuya ? '/textures/env_shibuya.jpg' : '/textures/env_akina.jpg';
  texLoader.load(envUrl, (eq) => {
    if (disposed || !renderer) { eq.dispose(); return; }
    eq.mapping = THREE.EquirectangularReflectionMapping;
    eq.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(eq);
    eq.dispose(); pmrem.dispose();
    if (activeEnvMap) activeEnvMap.dispose();
    activeEnvMap = rt.texture;
    scene.environment = activeEnvMap;
  });

  worldGroup.add(new THREE.HemisphereLight(isShibuya ? 0x88a8dc : 0x6e92b8, isShibuya ? 0x101322 : 0x0c141c, isShibuya ? 1.55 : 1.75));
  const moon = new THREE.DirectionalLight(isShibuya ? 0xa4d4ff : 0x8bb6db, isShibuya ? 1.35 : 1.65);
  moon.position.set(-55, 85, -60);
  worldGroup.add(moon);

  const asphaltMat = createAsphaltMaterial(renderer, isShibuya);
  const concreteMat = createConcreteMaterial(renderer, isShibuya ? 0x6e788a : 0x85909a);
  const shoulderMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x141824 : 0x182530, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x56f0ff : 0x9cd2e2, side: THREE.DoubleSide });
  const gutterMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x151c2c : 0x162834, roughness: 0.14, metalness: 0.6, envMapIntensity: 1.6, side: THREE.DoubleSide });

  roadRibbon(worldGroup, -(rh + 3), -(rh + 0.2), shoulderMat, -0.14, 5, 10, 10, mapId);
  roadRibbon(worldGroup, rh + 0.2, rh + 3, shoulderMat, -0.14, 5, 10, 10, mapId);
  roadRibbon(worldGroup, -rh, rh, asphaltMat, 0.015, 2, rh * 2, 14, mapId);

  for (const side of [-1, 1]) {
    const inner = side * (rh - 1.1), outer = side * (rh - 0.2);
    roadRibbon(worldGroup, Math.min(inner, outer), Math.max(inner, outer), gutterMat, 0.022, 3, 2, 8, mapId);
    const edgeLine = side < 0 ? [-(rh - 1.03), -(rh - 1.17)] : [rh - 1.17, rh - 1.03];
    roadRibbon(worldGroup, edgeLine[0], edgeLine[1], edgeMat, 0.036, 4, 2, 10, mapId);
    const curbRange = side < 0 ? [-(rh + 0.25), -(rh - 0.21)] : [rh - 0.21, rh + 0.25];
    roadRibbon(worldGroup, curbRange[0], curbRange[1], concreteMat, 0.075, 4, 2, 8, mapId);
  }

  // 护栏与猫眼反光柱
  const railOffset = rh + 0.42;
  const railMat = new THREE.MeshStandardMaterial({ color: 0x7b9fb5, metalness: 0.72, roughness: 0.3 });
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.96, 0.17), railMat, Math.floor(len / 6) * 2 + 4);
  const dummy = new THREE.Object3D();
  const railSegs = [];
  let pi = 0;
  for (let s = 6; s < len - 6; s += 6) {
    if (isShibuya && s > 306 && s < 338) continue;
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * railOffset, 0.48, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      postMesh.setMatrixAt(pi++, dummy.matrix);
      if (s > 6 && !(isShibuya && s - 6 > 306 && s - 6 < 338)) {
        railSegs.push({ a: roadPos(s - 6, side * (railOffset - 0.08), 0.72, mapId), b: roadPos(s, side * (railOffset - 0.08), 0.72, mapId) });
      }
    }
  }
  postMesh.count = pi; postMesh.computeBoundingSphere(); worldGroup.add(postMesh);

  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.25, 1), railMat, railSegs.length);
  railSegs.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    dummy.position.copy(a).add(b).multiplyScalar(0.5);
    dummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    dummy.scale.set(1, 1, delta.length() + 0.06);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  });
  rails.computeBoundingSphere(); worldGroup.add(rails);

  const catEyeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xff46b4 : 0xffaa4d, toneMapped: false });
  const reflMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.14, 0.36), catEyeMat, Math.floor(len / 10) * 2 + 6);
  let ri = 0;
  for (let s = 10; s < len - 8; s += 10) {
    if (isShibuya && s > 306 && s < 338) continue;
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * (railOffset - 0.14), 0.9, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      reflMesh.setMatrixAt(ri++, dummy.matrix);
    }
  }
  reflMesh.count = ri; reflMesh.computeBoundingSphere(); worldGroup.add(reflMesh);

  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.018, 3.6), new THREE.MeshBasicMaterial({ color: isShibuya ? 0xd2e8f2 : 0xdce8e2 }), Math.floor(len / 11) + 2);
  let di = 0;
  for (let s = 11; s < len; s += 11) {
    if (isShibuya && s > 306 && s < 338) continue;
    dummy.position.copy(roadPos(s, 0, 0.038, mapId));
    dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
    dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    dashes.setMatrixAt(di++, dummy.matrix);
  }
  dashes.count = di; dashes.computeBoundingSphere(); worldGroup.add(dashes);

  // 积水高光区（供水花滋啦声判定）
  const puddleZones = [];
  for (let s = 22; s < len - 10; s += 9) {
    if (rnd() > 0.58) continue;
    puddleZones.push({ s, off: (rnd() - 0.5) * (rh * 1.3), halfW: 1.4, halfL: 3.5 });
  }

  const lamps = [];
  let signalCtrl = null;
  if (isShibuya) signalCtrl = buildShibuyaCity(worldGroup, lamps);
  else buildAkinaProps(worldGroup, lamps, concreteMat);
  createTunnels(worldGroup, lamps, mapId, concreteMat);
  createGantry(worldGroup, 38, isShibuya ? 'SHIBUYA // START' : 'AKINA 01 // START', isShibuya ? '#ff3ea5' : '#ff7258', mapId);
  createGantry(worldGroup, len - 25, isShibuya ? 'LAP LINE // 渋谷' : 'FINISH // 秋名山', '#7fe6ff', mapId);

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
      if (Math.abs(sPos - z.s) <= z.halfL && Math.abs(offPos - z.off) <= z.halfW) return true;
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
          signalCtrl.laserWall.position.y = 1.4 + Math.sin(uTime.value * 12) * 0.08;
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
        const dist = Math.abs(l.s - s);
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
          light.intensity = (item.lamp.isTunnel ? 54 : isShibuya ? 42 : 48) * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
    dispose() {
      disposed = true;
      scene.remove(worldGroup);
      if (activeEnvMap) activeEnvMap.dispose();
    },
  };
}

/** 重做卡拍漂移：高对比发光节拍门 + 入弯方向引导箭头 (>>>) */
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
    for (let s = 54; s < len - 32; s += 38) {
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
  const pointsMat = new THREE.PointsMaterial({ color: 0xaad0e2, size: 0.09, transparent: true, opacity: 0.44, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geom, pointsMat);
  points.frustumCulled = false;
  scene.add(points);

  const streakCount = 320;
  const streaks = new Array(streakCount);
  const verts = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    streaks[i] = { x: (rnd() - 0.5) * 62, y: rnd() * 26 - 5, z: (rnd() - 0.5) * 62, speed: 20 + rnd() * 22 };
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const linesMat = new THREE.LineBasicMaterial({ color: 0x8fb9cf, transparent: true, opacity: 0.25, depthWrite: false });
  const lines = new THREE.LineSegments(streakGeo, linesMat);
  lines.frustumCulled = false;
  scene.add(lines);

  let qScale = 1;
  return {
    setQuality(q) {
      qScale = q === 'low' ? 0.55 : 1;
      geom.setDrawRange(0, Math.floor(count * qScale));
      streakGeo.setDrawRange(0, Math.floor(streakCount * 2 * qScale));
    },
    update(dt, speed = 0, heading = 0, inTunnel = false) {
      const c = camera.position;
      points.position.copy(c);
      lines.position.copy(c);
      pointsMat.opacity += ((inTunnel ? 0.04 : 0.44) - pointsMat.opacity) * Math.min(1, dt * 8);
      linesMat.opacity += ((inTunnel ? 0.03 : 0.25) - linesMat.opacity) * Math.min(1, dt * 8);
      const speedFactor = Math.min(1.6, speed / 120);
      const streakLenY = 0.95 + speedFactor * 0.4;
      const slantX = Math.sin(heading) * (0.18 + speedFactor * 1.15);
      const slantZ = Math.cos(heading) * (0.18 + speedFactor * 1.15);
      const activePts = Math.floor(count * qScale);
      for (let i = 0; i < activePts; i++) {
        const yIdx = i * 3 + 1;
        positions[yIdx] -= speeds[i] * dt;
        if (positions[yIdx] < -10) positions[yIdx] += 40;
      }
      geom.attributes.position.needsUpdate = true;
      const activeStreaks = Math.floor(streakCount * qScale);
      for (let i = 0; i < activeStreaks; i++) {
        const st = streaks[i];
        st.y -= (st.speed + speedFactor * 12) * dt;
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
