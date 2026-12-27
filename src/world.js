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
    tunnels: [[760, 845]], // 立交桥洞
    crossingZone: [290, 355], // 涩谷全向十字路口
  },
};

let activeMapId = 'akina';
export function setActiveMap(mapId) {
  activeMapId = MAPS[mapId] ? mapId : 'akina';
  return MAPS[activeMapId];
}
export function getActiveMap() {
  return MAPS[activeMapId];
}
export function getTrackLength() {
  return MAPS[activeMapId].trackLength;
}
export function getRoadHalf() {
  return MAPS[activeMapId].roadHalf;
}
export const TRACK_LENGTH = 1650;
export const ROAD_HALF = 6.25;
export const TUNNEL_ZONES = MAPS.akina.tunnels;

export function isInTunnel(s) {
  const zones = MAPS[activeMapId].tunnels;
  const ss = MAPS[activeMapId].loop ? ((s % MAPS[activeMapId].trackLength) + MAPS[activeMapId].trackLength) % MAPS[activeMapId].trackLength : s;
  for (let i = 0; i < zones.length; i++) {
    if (ss >= zones[i][0] && ss <= zones[i][1]) return true;
  }
  return false;
}

let seed = 48721;
function resetSeed(val = 48721) {
  seed = val >>> 0;
}
function rnd() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}

export function roadAt(s, mapId = activeMapId) {
  if (mapId === 'shibuya') {
    const len = MAPS.shibuya.trackLength;
    const u = ((s % len) + len) % len;
    // 城市大环线：包含开阔十字路口直道 + 连续高速S弯 + 高架下坡感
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

/** 涩谷霓虹高楼立面程序化贴图 */
function createBuildingFacadeTexture(palette = 'cyan') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = palette === 'magenta' ? '#140c1f' : '#0a1424';
  c.fillRect(0, 0, 256, 512);
  let s = palette === 'magenta' ? 8821 : 4419;
  const pr = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };

  for (let y = 14; y < 500; y += 22) {
    for (let x = 14; x < 242; x += 26) {
      const lit = pr() > 0.34;
      if (!lit) {
        c.fillStyle = 'rgba(22,38,54,0.45)';
      } else {
        const pick = pr();
        if (palette === 'magenta') {
          c.fillStyle = pick > 0.65 ? '#ff3c9c' : pick > 0.32 ? '#3be8ff' : '#ffd27a';
        } else {
          c.fillStyle = pick > 0.62 ? '#32e6ff' : pick > 0.3 ? '#8c72ff' : '#ff9468';
        }
      }
      c.fillRect(x, y, 16, 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 巨幅涩谷霓虹灯牌贴图 */
function createNeonSignTexture(title, sub, bg, fg, border) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 256);
  c.strokeStyle = border;
  c.lineWidth = 14;
  c.strokeRect(10, 10, 492, 236);
  c.fillStyle = fg;
  c.font = '900 72px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(title, 256, 106);
  c.font = '700 32px sans-serif';
  c.fillStyle = border;
  c.fillText(sub, 256, 184);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 涩谷全向十字路口斑马线贴图 */
function createCrosswalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 512, 512);
  c.fillStyle = 'rgba(230,244,252,0.78)';
  // 四边斑马线 + 中央对角线
  for (let i = 44; i < 468; i += 34) {
    c.fillRect(i, 16, 18, 86);
    c.fillRect(i, 410, 18, 86);
    c.fillRect(16, i, 86, 18);
    c.fillRect(410, i, 86, 18);
  }
  c.save();
  c.translate(256, 256);
  c.rotate(Math.PI / 4);
  for (let i = -140; i <= 140; i += 32) {
    c.fillRect(i, -165, 14, 330);
  }
  c.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 分层远景天际线贴图（环绕背景幕） */
function createSkylineTexture(isShibuya) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 1024, 256);
  let s = isShibuya ? 99123 : 33211;
  const pr = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };

  if (isShibuya) {
    for (let x = 0; x < 1024; x += 22 + Math.floor(pr() * 26)) {
      const w = 18 + pr() * 34;
      const h = 48 + pr() * 145;
      c.fillStyle = pr() > 0.5 ? '#0b1024' : '#130c26';
      c.fillRect(x, 256 - h, w, h);
      // 霓虹顶灯线与零星亮窗
      c.fillStyle = pr() > 0.5 ? 'rgba(255,56,162,0.75)' : 'rgba(56,232,255,0.75)';
      c.fillRect(x, 256 - h, w, 3);
      for (let wy = 256 - h + 14; wy < 248; wy += 12) {
        if (pr() > 0.45) continue;
        c.fillStyle = pr() > 0.5 ? 'rgba(90,230,255,0.5)' : 'rgba(255,140,210,0.45)';
        c.fillRect(x + 4, wy, w - 8, 3);
      }
    }
  } else {
    // 秋名山远山山脊 + 山脚微弱小镇灯光
    c.fillStyle = '#071422';
    c.beginPath();
    c.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 32) {
      const h = 110 + Math.sin(x * 0.015) * 42 + Math.sin(x * 0.042) * 26;
      c.lineTo(x, h);
    }
    c.lineTo(1024, 256);
    c.closePath();
    c.fill();
    for (let i = 0; i < 60; i++) {
      c.fillStyle = pr() > 0.4 ? 'rgba(255,190,110,0.55)' : 'rgba(155,220,255,0.4)';
      c.fillRect(pr() * 1024, 224 + pr() * 24, 3, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = 3;
  return tex;
}

/** 生成 Equirectangular + PMREM 雨夜环境贴图（驱动真车清漆/车窗假反射） */
function createEnvMap(renderer, isShibuya) {
  if (!renderer) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const c = canvas.getContext('2d');

  const sky = c.createLinearGradient(0, 0, 0, 256);
  if (isShibuya) {
    sky.addColorStop(0.0, '#090922');
    sky.addColorStop(0.32, '#1f1042');
    sky.addColorStop(0.49, '#3d215c');
    sky.addColorStop(0.53, '#224864');
    sky.addColorStop(0.65, '#120e26');
    sky.addColorStop(1.0, '#070712');
  } else {
    sky.addColorStop(0.0, '#071324');
    sky.addColorStop(0.32, '#132a42');
    sky.addColorStop(0.49, '#31536e');
    sky.addColorStop(0.53, '#414752');
    sky.addColorStop(0.62, '#12202d');
    sky.addColorStop(1.0, '#081018');
  }
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 256);

  if (isShibuya) {
    // 赛博霓虹高光色带：洋红 / 电光青 / 紫罗兰 / 暖橘反射在车漆上
    const glows = [
      [85, 118, 65, 'rgba(255,48,162,0.9)'],
      [215, 108, 70, 'rgba(42,235,255,0.92)'],
      [340, 122, 60, 'rgba(155,78,255,0.85)'],
      [445, 112, 58, 'rgba(255,176,72,0.85)'],
      [150, 74, 48, 'rgba(56,220,255,0.6)'],
      [390, 68, 52, 'rgba(255,60,150,0.65)'],
    ];
    for (const [x, y, r, col] of glows) {
      const g = c.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  } else {
    const moon = c.createRadialGradient(144, 52, 4, 144, 52, 76);
    moon.addColorStop(0, 'rgba(198,230,255,0.9)');
    moon.addColorStop(0.35, 'rgba(115,170,215,0.34)');
    moon.addColorStop(1, 'rgba(40,80,120,0)');
    c.fillStyle = moon;
    c.fillRect(0, 0, 512, 256);
    for (const x of [64, 236, 356, 456]) {
      const lamp = c.createRadialGradient(x, 122, 2, x, 122, 48);
      lamp.addColorStop(0, 'rgba(255,208,144,0.9)');
      lamp.addColorStop(0.4, 'rgba(255,150,76,0.32)');
      lamp.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = lamp;
      c.fillRect(0, 0, 512, 256);
    }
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

/** 程序化湿滑沥青 PBR + 轻量 onBeforeCompile 涟漪与掠射高光 */
function createAsphaltMaterial(renderer, isShibuya) {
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

  cc.fillStyle = isShibuya ? '#1f2334' : '#293a46';
  cc.fillRect(0, 0, size, size);
  rc.fillStyle = isShibuya ? '#6e6e6e' : '#8a8a8a';
  rc.fillRect(0, 0, size, size);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, size, size);

  for (const tx of [68, 188]) {
    const gradC = cc.createLinearGradient(tx - 34, 0, tx + 34, 0);
    gradC.addColorStop(0, 'rgba(18,22,36,0)');
    gradC.addColorStop(0.5, 'rgba(10,12,24,0.52)');
    gradC.addColorStop(1, 'rgba(18,22,36,0)');
    cc.fillStyle = gradC;
    cc.fillRect(tx - 34, 0, 68, size);

    const gradR = rc.createLinearGradient(tx - 32, 0, tx + 32, 0);
    gradR.addColorStop(0, 'rgba(30,30,30,0)');
    gradR.addColorStop(0.5, 'rgba(18,18,18,0.88)');
    gradR.addColorStop(1, 'rgba(30,30,30,0)');
    rc.fillStyle = gradR;
    rc.fillRect(tx - 32, 0, 64, size);
  }

  let s = 13379;
  const pr = () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 20; i++) {
    const px = pr() * size, py = pr() * size;
    const rx = 14 + pr() * 26, ry = 24 + pr() * 52;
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
    const rv = Math.max(16, Math.min(210, imgR.data[i] + (pr() - 0.5) * 34));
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

  const uniforms = {
    uTime: { value: 0 },
    uTint: { value: isShibuya ? new THREE.Vector3(0.032, 0.018, 0.052) : new THREE.Vector3(0.015, 0.032, 0.052) },
  };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd0dce2,
    map: setupTex(colCanvas, true),
    roughnessMap: setupTex(rghCanvas, false),
    bumpMap: setupTex(bmpCanvas, false),
    bumpScale: 0.034,
    roughness: isShibuya ? 0.46 : 0.56,
    metalness: isShibuya ? 0.36 : 0.3,
    envMapIntensity: isShibuya ? 1.5 : 1.25,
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
float wetRippleRing(vec2 p, float t, float scale) {
  vec2 uv = p * scale;
  vec2 id = floor(uv);
  vec2 gv = fract(uv) - 0.5;
  float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float phase = fract(t * 0.9 + h);
  float dist = length(gv);
  return smoothstep(0.08, 0.0, abs(dist - phase * 0.42)) * (1.0 - phase) * (1.0 - phase);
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
totalEmissiveRadiance += uTint * (wetFres * 0.75 + wetGlint * 0.28);`
      );
  };
  mat.customProgramCacheKey = () => `akina-wet-asphalt-${isShibuya ? 'shibuya' : 'akina'}-v3`;
  return mat;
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

  for (const side of [-1, 1]) {
    box(g, darkMetal, 0.38, 6.9, 0.38, side * (rh + 0.9), 3.45, 0);
  }
  box(g, darkMetal, (rh + 1.15) * 2, 0.42, 0.45, 0, 6.85, 0);
  const bannerMat = new THREE.MeshBasicMaterial({ map: createBannerTexture(label, accent), toneMapped: false, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  banner.position.set(0, 6.15, 0.26);
  g.add(banner);
  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), bannerMat);
  bannerBack.position.set(0, 6.15, -0.26);
  bannerBack.rotation.y = Math.PI;
  g.add(bannerBack);

  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(rh * 2, 2.2),
    new THREE.MeshBasicMaterial({ map: createCheckerTexture(), side: THREE.DoubleSide })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.046, 0);
  g.add(line);
  parent.add(g);
}

function createTunnels(parent, lamps, mapId) {
  const rh = MAPS[mapId].roadHalf;
  const isShibuya = mapId === 'shibuya';
  const concreteMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x1e2436 : 0x263440, roughness: 0.85, metalness: 0.14 });
  const stripMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x5aeaff : 0xffbe7a, toneMapped: false });
  const wallGeo = new THREE.BoxGeometry(0.95, 6.2, 5.4);
  const roofGeo = new THREE.BoxGeometry((rh + 1.35) * 2, 0.85, 5.4);
  const stripGeo = new THREE.BoxGeometry(3.4, 0.14, 0.42);
  const dummy = new THREE.Object3D();

  for (const [start, end] of MAPS[mapId].tunnels) {
    const segs = Math.ceil((end - start) / 5);
    const walls = new THREE.InstancedMesh(wallGeo, concreteMat, segs * 2);
    const roofs = new THREE.InstancedMesh(roofGeo, concreteMat, segs);
    const strips = new THREE.InstancedMesh(stripGeo, stripMat, Math.ceil((end - start) / 10));
    let wi = 0, ri = 0, si = 0;

    for (let s = start; s < end; s += 5) {
      const p = roadAt(s + 2.5, mapId);
      for (const side of [-1, 1]) {
        dummy.position.set(p.x + p.rightX * side * (rh + 1.0), p.y + 3.05, p.z + p.rightZ * side * (rh + 1.0));
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walls.setMatrixAt(wi++, dummy.matrix);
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
        lamps.push({ s: s + 2.5, point: new THREE.Vector3(p.x, p.y + 5.4, p.z), isTunnel: true, color: isShibuya ? 0x5aeaff : 0xffae66 });
      }
    }
    walls.count = wi; roofs.count = ri; strips.count = si;
    walls.computeBoundingSphere(); roofs.computeBoundingSphere(); strips.computeBoundingSphere();
    parent.add(walls, roofs, strips);
  }
}

function buildSkylineBackdrop(parent, isShibuya) {
  const skyTex = createSkylineTexture(isShibuya);
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(210, 210, 72, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: skyTex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  cyl.position.y = 22;
  parent.add(cyl);
  return cyl;
}

/** 赛博涩谷专属：十字路口斑马线、巨幅霓虹招牌、天桥、低面高楼与霓虹积水 */
function buildShibuyaCity(parent, lamps) {
  const len = MAPS.shibuya.trackLength;
  const rh = MAPS.shibuya.roadHalf;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x181f30, metalness: 0.78, roughness: 0.35 });
  const facadeCyan = new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('cyan'), emissiveMap: createBuildingFacadeTexture('cyan'), emissive: 0xffffff, emissiveIntensity: 0.72, roughness: 0.4, metalness: 0.5 });
  const facadeMag = new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('magenta'), emissiveMap: createBuildingFacadeTexture('magenta'), emissive: 0xffffff, emissiveIntensity: 0.72, roughness: 0.4, metalness: 0.5 });

  // 沿路两侧程序化低面摩天楼（跳过立交桥洞与路口中央）
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  const cyanB = new THREE.InstancedMesh(bGeo, facadeCyan, 96);
  const magB = new THREE.InstancedMesh(bGeo, facadeMag, 96);
  let ci = 0, mi = 0;

  for (let s = 15; s < len - 15; s += 34) {
    if (s > 282 && s < 362) continue; // 给十字路口留开阔广场
    for (const side of [-1, 1]) {
      if (isInTunnel(s) && rnd() < 0.4) continue;
      const w = 10 + rnd() * 9;
      const d = 14 + rnd() * 14;
      const h = 24 + rnd() * 44;
      const p = roadPos(s, side * (rh + 6.5 + w * 0.5 + rnd() * 5), h * 0.5 - 1, 'shibuya');
      dummy.position.copy(p);
      dummy.rotation.set(0, roadAt(s, 'shibuya').heading, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      if (rnd() > 0.48 && ci < 96) cyanB.setMatrixAt(ci++, dummy.matrix);
      else if (mi < 96) magB.setMatrixAt(mi++, dummy.matrix);
    }
  }
  cyanB.count = ci; magB.count = mi;
  cyanB.computeBoundingSphere(); magB.computeBoundingSphere();
  parent.add(cyanB, magB);

  // 涩谷全向十字路口核心（s = 290 ~ 355）
  const crossS = 322;
  const cp = roadAt(crossS, 'shibuya');
  const crossGroup = new THREE.Group();
  crossGroup.position.set(cp.x, cp.y, cp.z);
  crossGroup.rotation.y = cp.heading;

  // 横向交叉马路
  const sideRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 26),
    new THREE.MeshStandardMaterial({ color: 0x1c2130, roughness: 0.3, metalness: 0.35 })
  );
  sideRoad.rotation.x = -Math.PI / 2;
  sideRoad.position.y = 0.012;
  crossGroup.add(sideRoad);

  // 巨型全向斑马线
  const crosswalk = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ map: createCrosswalkTexture(), transparent: true, depthWrite: false })
  );
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.y = 0.048;
  crossGroup.add(crosswalk);

  // 四角巨幅赛博霓虹广告屏
  const signs = [
    [-13.5, 9.5, -14, '渋谷', 'SHIBUYA CROSSING', '#130b24', '#ffffff', '#ff3ea5'],
    [13.5, 10.5, -14, '109', 'CYBER NIGHT RUN', '#0b1929', '#7ef4ff', '#32d8ff'],
    [-13.5, 8.8, 14, 'AKINA', 'DRIFT PROJECT 01', '#1b0f22', '#ffd27a', '#ff6d4f'],
    [13.5, 9.2, 14, 'ネオン', 'OVERDRIVE 2026', '#0d142b', '#ffffff', '#a46bff'],
  ];
  for (const [sx, sy, sz, t1, t2, bg, fg, bd] of signs) {
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 6.4),
      new THREE.MeshBasicMaterial({ map: createNeonSignTexture(t1, t2, bg, fg, bd), toneMapped: false, side: THREE.DoubleSide })
    );
    scr.position.set(sx, sy, sz);
    scr.lookAt(0, sy - 2, 18);
    crossGroup.add(scr);
  }
  // 赛博涩谷红绿灯潮汐窗口（周期 11s：绿 5.5s -> 黄 1.5s -> 红 4.0s）
  const signalLampMat = new THREE.MeshBasicMaterial({ color: 0x36ff9d, toneMapped: false });
  const signalBar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.72, 0.35), signalLampMat);
  signalBar.position.set(0, 7.6, -13.5);
  crossGroup.add(signalBar);

  const laserWallMat = new THREE.MeshBasicMaterial({
    color: 0xff288c,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const laserWall = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.8), laserWallMat);
  laserWall.position.set(0, 1.4, 0);
  laserWall.visible = false;
  crossGroup.add(laserWall);

  const crossCarMat = new THREE.MeshBasicMaterial({ color: 0xff80c8, toneMapped: false });
  const crossCars = [
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), crossCarMat),
    new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), new THREE.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false })),
  ];
  crossCars[0].position.set(-28, 0.55, -4.5);
  crossCars[1].position.set(28, 0.55, 4.5);
  crossGroup.add(crossCars[0], crossCars[1]);

  parent.add(crossGroup);
  const shibuyaSignal = { signalLampMat, laserWall, crossCars, state: 'green', cycle: 0, crossS };

  // 横跨人行天桥（s = 185 & s = 1120）
  for (const bridgeS of [185, 1120]) {
    const bp = roadAt(bridgeS, 'shibuya');
    const bg = new THREE.Group();
    bg.position.set(bp.x, bp.y, bp.z);
    bg.rotation.y = bp.heading;
    box(bg, darkMetal, rh * 2 + 5, 1.35, 3.2, 0, 6.8, 0);
    box(bg, new THREE.MeshBasicMaterial({ color: 0xff3ca4, toneMapped: false }), rh * 2 + 4.8, 0.18, 0.14, 0, 6.22, 1.62);
    box(bg, new THREE.MeshBasicMaterial({ color: 0x3ce8ff, toneMapped: false }), rh * 2 + 4.8, 0.18, 0.14, 0, 7.38, 1.62);
    for (const side of [-1, 1]) {
      box(bg, darkMetal, 0.65, 7.2, 0.65, side * (rh + 2.2), 3.6, 0);
    }
    parent.add(bg);
  }

  // 赛博霓虹路灯（洋红 / 电光青交替）
  const poleGeo = new THREE.CylinderGeometry(0.085, 0.13, 6.8, 6);
  const bulbGeo = new THREE.BoxGeometry(0.5, 0.1, 1.1);
  for (let s = 44; s < len - 24; s += 54) {
    if (isInTunnel(s) || (s > 302 && s < 342)) continue;
    const idx = Math.floor(s / 54);
    const side = idx % 2 === 0 ? 1 : -1;
    const isMag = idx % 2 === 0;
    const colHex = isMag ? 0xff40a8 : 0x3ae8ff;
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
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: colHex, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    halo.scale.set(6.5, 6.5, 1);
    halo.position.copy(bulb.position);
    g.add(halo);
    parent.add(g);
    lamps.push({ s, point: g.localToWorld(bulb.position.clone()), isTunnel: false, color: colHex });
  }
  return shibuyaSignal;
}

function buildAkinaProps(parent, lamps) {
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x15222c, metalness: 0.72, roughness: 0.42 });
  const pineA = new THREE.MeshBasicMaterial({ color: 0x0f252e });
  const pineB = new THREE.MeshBasicMaterial({ color: 0x173139 });
  const rock = new THREE.MeshBasicMaterial({ color: 0x0e1d27 });
  const rockFar = new THREE.MeshBasicMaterial({ color: 0x091420 });
  const len = MAPS.akina.trackLength;

  // 森林分块视锥裁剪
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.2, 1, 5);
  const leafGeo = new THREE.ConeGeometry(1, 3.8, 5);
  const obj = new THREE.Object3D();
  for (let chunkStart = 0; chunkStart < len; chunkStart += 110) {
    const trunks = new THREE.InstancedMesh(trunkGeo, darkMetal, 80);
    const foliageA = new THREE.InstancedMesh(leafGeo, pineA, 80);
    const foliageB = new THREE.InstancedMesh(leafGeo, pineB, 80);
    let a = 0, b = 0, ti = 0;
    for (let s = chunkStart + 5; s < Math.min(len, chunkStart + 110); s += 4.3) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.34) continue;
        const distance = 10.5 + rnd() * 34;
        if (isInTunnel(s) && distance < 16) continue;
        const p = roadPos(s + (rnd() - 0.5) * 5, side * distance, -0.35, 'akina');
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
    trunks.count = ti; foliageA.count = a; foliageB.count = b;
    trunks.computeBoundingSphere(); foliageA.computeBoundingSphere(); foliageB.computeBoundingSphere();
    parent.add(trunks, foliageA, foliageB);
  }

  const hillGeo = new THREE.ConeGeometry(1, 1, 6);
  for (let s = 0; s < len; s += 62) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(hillGeo, rock);
      const w = 32 + rnd() * 44, h = 22 + rnd() * 48;
      m.scale.set(w, h, w * 0.85);
      m.position.copy(roadPos(s, side * (54 + rnd() * 20), -3 + h * 0.2, 'akina'));
      m.rotation.y = rnd() * 3.14;
      parent.add(m);
    }
  }
  for (let s = 0; s < len; s += 130) {
    for (const side of [-1, 1]) {
      const far = new THREE.Mesh(hillGeo, rockFar);
      const w = 75 + rnd() * 65, h = 55 + rnd() * 68;
      far.scale.set(w, h, w * 0.9);
      far.position.copy(roadPos(s, side * (115 + rnd() * 30), -6 + h * 0.22, 'akina'));
      far.rotation.y = rnd() * 3.14;
      parent.add(far);
    }
  }

  // 秋名山暖琥珀路灯
  const lampGeo = new THREE.CylinderGeometry(0.085, 0.135, 6.7, 6);
  const bulbGeo = new THREE.BoxGeometry(0.46, 0.1, 0.85);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc688, toneMapped: false });
  for (let s = 48; s < len - 24; s += 68) {
    if (isInTunnel(s)) continue;
    const side = Math.floor(s / 68) % 2 === 0 ? 1 : -1;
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
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb366, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    halo.scale.set(6.2, 6.2, 1);
    halo.position.copy(bulb.position);
    group.add(halo);
    parent.add(group);
    lamps.push({ s, point: group.localToWorld(bulb.position.clone()), isTunnel: false, color: 0xffae66 });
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

  scene.background = new THREE.Color(isShibuya ? 0x0a0a1e : 0x091727);
  scene.fog = new THREE.FogExp2(isShibuya ? 0x100e26 : 0x0b1b2b, isShibuya ? 0.0088 : 0.0106);

  const envMap = createEnvMap(renderer, isShibuya);
  if (envMap) scene.environment = envMap;

  worldGroup.add(new THREE.HemisphereLight(isShibuya ? 0x8474c8 : 0x6e92b8, isShibuya ? 0x140d1e : 0x0c141c, isShibuya ? 1.9 : 1.85));
  const moon = new THREE.DirectionalLight(isShibuya ? 0x90d4ff : 0x8bb6db, isShibuya ? 1.4 : 1.65);
  moon.position.set(-55, 85, -60);
  worldGroup.add(moon);

  const skyline = buildSkylineBackdrop(worldGroup, isShibuya);

  // 道路与边肩
  const asphaltMat = createAsphaltMaterial(renderer, isShibuya);
  const shoulderMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x151828 : 0x1b2934, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0x56f0ff : 0x9cd2e2, side: THREE.DoubleSide });
  const curbMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x2f3652 : 0x3b4d58, roughness: 0.72, metalness: 0.25, side: THREE.DoubleSide });
  const gutterMat = new THREE.MeshStandardMaterial({ color: isShibuya ? 0x192038 : 0x182b38, roughness: 0.14, metalness: 0.6, envMapIntensity: 1.7, side: THREE.DoubleSide });

  roadRibbon(worldGroup, -(rh + 3), -(rh + 0.2), shoulderMat, -0.14, 5, 10, 10, mapId);
  roadRibbon(worldGroup, rh + 0.2, rh + 3, shoulderMat, -0.14, 5, 10, 10, mapId);
  roadRibbon(worldGroup, -rh, rh, asphaltMat, 0.015, 2, rh * 2, 14, mapId);

  for (const side of [-1, 1]) {
    const inner = side * (rh - 1.1);
    const outer = side * (rh - 0.2);
    roadRibbon(worldGroup, Math.min(inner, outer), Math.max(inner, outer), gutterMat, 0.022, 3, 2, 8, mapId);
    const edgeLine = side < 0 ? [-(rh - 1.03), -(rh - 1.17)] : [rh - 1.17, rh - 1.03];
    roadRibbon(worldGroup, edgeLine[0], edgeLine[1], edgeMat, 0.036, 4, 2, 10, mapId);
    const curbRange = side < 0 ? [-(rh + 0.25), -(rh - 0.21)] : [rh - 0.21, rh + 0.25];
    roadRibbon(worldGroup, curbRange[0], curbRange[1], curbMat, 0.075, 4, 2, 8, mapId);
  }

  // 护栏与反光猫眼
  const railOffset = rh + 0.42;
  const railMat = new THREE.MeshStandardMaterial({
    color: isShibuya ? 0x7098c0 : 0x7b9fb5,
    metalness: isShibuya ? 0.8 : 0.65,
    roughness: isShibuya ? 0.22 : 0.35,
  });
  const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.96, 0.17), railMat, Math.floor(len / 6) * 2 + 4);
  const dummy = new THREE.Object3D();
  const railSegs = [];
  let pi = 0;
  for (let s = 6; s < len - 6; s += 6) {
    // 涩谷十字路口处留出横穿缺口
    if (isShibuya && s > 306 && s < 338) continue;
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * railOffset, 0.48, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(pi++, dummy.matrix);
      if (s > 6 && !(isShibuya && s - 6 > 306 && s - 6 < 338)) {
        railSegs.push({ a: roadPos(s - 6, side * (railOffset - 0.08), 0.72, mapId), b: roadPos(s, side * (railOffset - 0.08), 0.72, mapId) });
      }
    }
  }
  postMesh.count = pi;
  postMesh.computeBoundingSphere();
  worldGroup.add(postMesh);

  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.25, 1), railMat, railSegs.length);
  railSegs.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    dummy.position.copy(a).add(b).multiplyScalar(0.5);
    dummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    dummy.scale.set(1, 1, delta.length() + 0.06);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  });
  rails.computeBoundingSphere();
  worldGroup.add(rails);

  const catEyeMat = new THREE.MeshBasicMaterial({ color: isShibuya ? 0xff46b4 : 0xffaa62, toneMapped: false });
  const reflMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.12, 0.34), catEyeMat, Math.floor(len / 12) * 2 + 4);
  let ri = 0;
  for (let s = 12; s < len - 8; s += 12) {
    if (isShibuya && s > 306 && s < 338) continue;
    for (const side of [-1, 1]) {
      dummy.position.copy(roadPos(s, side * (railOffset - 0.14), 0.89, mapId));
      dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      reflMesh.setMatrixAt(ri++, dummy.matrix);
    }
  }
  reflMesh.count = ri;
  reflMesh.computeBoundingSphere();
  worldGroup.add(reflMesh);

  // 道路中央虚线
  const dashGeo = new THREE.BoxGeometry(0.11, 0.018, 3.6);
  const dashes = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: isShibuya ? 0xaef6ff : 0xdce8e2 }), Math.floor(len / 11) + 2);
  let di = 0;
  for (let s = 11; s < len; s += 11) {
    if (isShibuya && s > 306 && s < 338) continue;
    dummy.position.copy(roadPos(s, 0, 0.038, mapId));
    dummy.rotation.set(0, roadAt(s, mapId).heading, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(di++, dummy.matrix);
  }
  dashes.count = di;
  dashes.computeBoundingSphere();
  worldGroup.add(dashes);

  // 湿滑积水高光斑块（供水花滋啦声检测）
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 128;
  const pc = glintCanvas.getContext('2d');
  const grd = pc.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, isShibuya ? 'rgba(130,220,255,0.62)' : 'rgba(175,218,240,0.58)');
  grd.addColorStop(0.45, isShibuya ? 'rgba(255,70,170,0.28)' : 'rgba(105,158,186,0.22)');
  grd.addColorStop(1, 'rgba(72,122,150,0)');
  pc.fillStyle = grd;
  pc.fillRect(0, 0, 128, 128);
  const glintTex = new THREE.CanvasTexture(glintCanvas);

  const puddleMat = new THREE.MeshBasicMaterial({ map: glintTex, transparent: true, opacity: isShibuya ? 0.44 : 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const puddles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), puddleMat, 280);
  const puddleZones = [];
  let pCount = 0;
  for (let s = 22; s < len - 10; s += 6) {
    if (rnd() > 0.65 || pCount >= 280) continue;
    const off = (rnd() - 0.5) * (rh * 1.4);
    const sx = 0.7 + rnd() * 1.6;
    const sz = 2.6 + rnd() * 6.5;
    dummy.position.copy(roadPos(s, off, 0.032, mapId));
    dummy.rotation.set(-Math.PI / 2, 0, roadAt(s, mapId).heading);
    dummy.scale.set(sx, sz, 1);
    dummy.updateMatrix();
    puddles.setMatrixAt(pCount++, dummy.matrix);
    puddleZones.push({ s, off, halfW: sx * 0.6, halfL: sz * 0.5 });
  }
  puddles.count = pCount;
  puddles.computeBoundingSphere();
  worldGroup.add(puddles);

  const lamps = [];
  let signalCtrl = null;
  if (isShibuya) {
    signalCtrl = buildShibuyaCity(worldGroup, lamps);
  } else {
    buildAkinaProps(worldGroup, lamps);
  }
  createTunnels(worldGroup, lamps, mapId);
  createGantry(worldGroup, 38, isShibuya ? 'SHIBUYA // START' : 'AKINA 01 // START', isShibuya ? '#ff3ea5' : '#ff7258', mapId);
  createGantry(worldGroup, len - 25, isShibuya ? 'LAP LINE // 渋谷' : 'FINISH // 秋名山', '#7fe6ff', mapId);

  // 动态路灯池（高画质 4 盏 / 低画质 2 盏）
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
    skyline,
    isOnPuddle,
    getSignalState() {
      if (!signalCtrl) return { active: false, state: 'none', crossS: -1, remaining: 0 };
      const rem = signalCtrl.state === 'green' ? 5.5 - signalCtrl.cycle : signalCtrl.state === 'yellow' ? 7.0 - signalCtrl.cycle : 11.0 - signalCtrl.cycle;
      return { active: true, state: signalCtrl.state, crossS: signalCtrl.crossS, remaining: Math.max(0, rem) };
    },
    setQuality(q) {
      currentQuality = q;
    },
    updateLights(s, dt = 0.016, camPos = null) {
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
      if (camPos && skyline) {
        skyline.position.x = camPos.x;
        skyline.position.z = camPos.z;
      }
      const maxActive = currentQuality === 'low' ? 2 : 4;
      let n = 0;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const dist = Math.abs(l.s - s);
        if (dist < 145) sorted[n++] = { lamp: l, dist };
      }
      for (let i = 1; i < n; i++) {
        const cur = sorted[i];
        let j = i - 1;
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
          light.intensity = (item.lamp.isTunnel ? 52 : isShibuya ? 46 : 42) * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
    dispose() {
      scene.remove(worldGroup);
      if (envMap) envMap.dispose();
    },
  };
}

/** 最优轨迹残影线（Time Attack 回放引导线） */
/** 卡拍漂移模式：弯道微光节拍切线带 */
export function createBeatGates(scene) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x5ff2ff,
    transparent: true,
    opacity: 0.45,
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
    const geo = new THREE.PlaneGeometry(rh * 1.85, 0.72);
    geo.rotateX(-Math.PI / 2);
    const max = Math.floor(len / 48) + 2;
    mesh = new THREE.InstancedMesh(geo, mat, max);
    const dummy = new THREE.Object3D();
    let count = 0;
    for (let s = 70; s < len - 40; s += 56) {
      const p = roadAt(s, mapId);
      dummy.position.set(p.x, p.y + 0.052, p.z);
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
      const hit = Math.pow(Math.max(0, 1 - Math.min(phase, 1 - phase) * 5.2), 2);
      mat.opacity = 0.22 + hit * 0.56;
      mat.color.setHex(hit > 0.45 ? 0xff4fb0 : 0x5ff2ff);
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
      if (!pts || pts.length < 2) {
        line.visible = false;
        return;
      }
      const arr = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        const p = roadPos(pts[i].s, pts[i].off, 0.16);
        arr[i * 3] = p.x;
        arr[i * 3 + 1] = p.y;
        arr[i * 3 + 2] = p.z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      line.visible = true;
    },
    setVisible(v) {
      line.visible = !!v;
    },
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
      const forwardX = -Math.sin(heading);
      const forwardZ = -Math.cos(heading);
      const slantX = -forwardX * (0.18 + speedFactor * 1.15);
      const slantZ = -forwardZ * (0.18 + speedFactor * 1.15);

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

/** 零分配火花 / 轮胎烟雾 / 水花 / 湿地深色胎痕池 */
export function createEffects(scene) {
  const sparkCount = 72;
  const sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.48);
  const sparkHotMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sparkWarmMat = new THREE.MeshBasicMaterial({ color: 0xff8d3b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sparks = Array.from({ length: sparkCount }, (_, idx) => {
    const m = new THREE.Mesh(sparkGeo, idx % 3 === 0 ? sparkHotMat : sparkWarmMat);
    m.visible = false;
    scene.add(m);
    return { mesh: m, life: 0, maxLife: 0.3, floorY: 0, vx: 0, vy: 0, vz: 0 };
  });

  const smokeCount = 64;
  const sTex = smokeTexture();
  const smokes = Array.from({ length: smokeCount }, () => {
    const mat = new THREE.SpriteMaterial({ map: sTex, color: 0xbdd2de, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Sprite(mat);
    m.visible = false;
    scene.add(m);
    return { mesh: m, mat, life: 0, maxLife: 0.55, vx: 0, vy: 0, vz: 0, isSpray: false };
  });

  // 湿地深色胎痕池（Skid Marks）
  const skidCount = 180;
  const skidGeo = new THREE.PlaneGeometry(0.28, 1.35);
  skidGeo.rotateX(-Math.PI / 2);
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x05090d, transparent: true, opacity: 0.48, depthWrite: false });
  const skids = new THREE.InstancedMesh(skidGeo, skidMat, skidCount);
  const skidDummy = new THREE.Object3D();
  for (let i = 0; i < skidCount; i++) {
    skidDummy.position.set(0, -999, 0);
    skidDummy.scale.setScalar(0.001);
    skidDummy.updateMatrix();
    skids.setMatrixAt(i, skidDummy.matrix);
  }
  skids.frustumCulled = false;
  scene.add(skids);

  const lookTmp = new THREE.Vector3();
  let sparkCursor = 0, smokeCursor = 0, skidCursor = 0, maxSkids = skidCount;

  return {
    setQuality(q) {
      maxSkids = q === 'low' ? 72 : skidCount;
    },
    clearSkids() {
      skidDummy.position.set(0, -999, 0);
      skidDummy.scale.setScalar(0.001);
      skidDummy.updateMatrix();
      for (let i = 0; i < skidCount; i++) skids.setMatrixAt(i, skidDummy.matrix);
      skids.instanceMatrix.needsUpdate = true;
    },
    skid(position, yaw) {
      const idx = skidCursor++ % maxSkids;
      skidDummy.position.set(position.x, position.y + 0.044, position.z);
      skidDummy.rotation.set(0, yaw, 0);
      skidDummy.scale.set(1, 1, 1);
      skidDummy.updateMatrix();
      skids.setMatrixAt(idx, skidDummy.matrix);
      skids.instanceMatrix.needsUpdate = true;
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
      p.life = life; p.maxLife = life;
      p.mesh.position.copy(position);
      p.mesh.scale.setScalar(isSpray ? 0.36 + rnd() * 0.36 : 0.58 + rnd() * 0.45);
      p.mat.color.setHex(isSpray ? 0xd9eef8 : 0xb2c8d6);
      p.mat.opacity = isSpray ? 0.24 : 0.16;
      p.vx = vel ? vel.x * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.vy = isSpray ? 1.5 + rnd() * 1.8 : 0.45 + rnd() * 0.55;
      p.vz = vel ? vel.z * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.mesh.visible = true;
    },
    update(dt) {
      for (let i = 0; i < sparkCount; i++) {
        const p = sparks[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { p.mesh.visible = false; continue; }
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
        p.vy -= 17 * dt;
        if (p.mesh.position.y < p.floorY && p.vy < 0) {
          p.mesh.position.y = p.floorY; p.vy = -p.vy * 0.38; p.vx *= 0.78; p.vz *= 0.78;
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
        if (p.life <= 0) { p.mesh.visible = false; continue; }
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
        p.mesh.scale.multiplyScalar(p.isSpray ? 1 + dt * 1.85 : 1 + dt * 1.15);
        p.mat.opacity = (p.life / p.maxLife) * (p.isSpray ? 0.24 : 0.16);
      }
    },
  };
}
