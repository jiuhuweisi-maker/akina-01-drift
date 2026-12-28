import * as THREE from 'three';

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 将单圈关键帧差分量化压缩为极短 Base64URL 字符串（支持闭环单圈最高 90 秒） */
export function encodeGhost({ map, car, time, score, frames }) {
  const maxFrames = Math.min(frames.length, 360);
  const quantized = [];
  let prevS = 0;
  for (let i = 0; i < maxFrames; i++) {
    const f = frames[i];
    const qs = Math.round(f.s * 2);
    const ds = qs - prevS;
    prevS = qs;
    const qo = Math.round(f.off * 10);
    const qy = Math.round(f.yaw * 50);
    quantized.push([ds, qo, qy]);
  }
  const payload = JSON.stringify({
    v: 2,
    m: map,
    c: car,
    t: Math.round(time * 100),
    p: Math.round(score),
    f: quantized,
  });
  return bytesToBase64Url(new TextEncoder().encode(payload));
}

export function decodeGhost(code) {
  try {
    const clean = code.trim().replace(/^.*[?&]ghost=/, '').split('&')[0];
    if (!clean) return null;
    const json = new TextDecoder().decode(base64UrlToBytes(clean));
    const obj = JSON.parse(json);
    if (!obj || (obj.v !== 1 && obj.v !== 2) || !Array.isArray(obj.f) || obj.f.length < 2) return null;
    let curS = 0;
    const frames = obj.f.map(([ds, qo, qy]) => {
      curS += ds;
      return { s: curS / 2, off: qo / 10, yaw: qy / 50 };
    });
    const divisor = obj.v === 2 ? 100 : 10;
    return {
      map: obj.m || 'akina',
      car: obj.c || 'ae86',
      time: (obj.t || 0) / divisor,
      score: obj.p || 0,
      frames,
    };
  } catch {
    return null;
  }
}

export function readGhostFromUrl() {
  try {
    const params = new URLSearchParams(location.search);
    const g = params.get('ghost');
    if (g) return decodeGhost(g);
  } catch {}
  return null;
}

export function buildGhostShareUrl(code, map, car) {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('ghost', code);
  url.searchParams.set('map', map);
  url.searchParams.set('car', car);
  return url.toString();
}

/** 按单圈时间采样幽灵车状态（闭环自动循环回绕） */
export function sampleGhostFrame(frames, lapElapsed, stepSec = 0.25) {
  if (!frames || frames.length < 2) return null;
  const totalDur = (frames.length - 1) * stepSec;
  if (totalDur <= 0) return frames[0];
  const wrapped = lapElapsed % totalDur;
  const idx = wrapped / stepSec;
  const i0 = Math.max(0, Math.min(frames.length - 1, Math.floor(idx)));
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const t = Math.max(0, Math.min(1, idx - i0));
  const a = frames[i0];
  const b = frames[i1];
  const diffYaw = THREE.MathUtils.euclideanModulo(b.yaw - a.yaw + Math.PI, Math.PI * 2) - Math.PI;
  return {
    s: a.s + (b.s - a.s) * t,
    off: a.off + (b.off - a.off) * t,
    yaw: a.yaw + diffYaw * t,
  };
}

/** 创建半透明电光青全息 3D 幽灵车（零碰撞、极低面数开销） */
export function createHologramGhostMesh(scene) {
  const root = new THREE.Group();
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x52f2ff,
    transparent: true,
    opacity: 0.3,
    wireframe: false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x9ef9ff,
    wireframe: true,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.35), holoMat);
  body.position.y = 0.56;
  const bodyWire = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.57, 4.37), wireMat);
  bodyWire.position.y = 0.56;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 2.0), holoMat);
  cabin.position.set(0, 1.0, 0.16);
  const cabinWire = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.48, 2.02), wireMat);
  cabinWire.position.set(0, 1.0, 0.16);

  root.add(body, bodyWire, cabin, cabinWire);
  root.visible = false;
  scene.add(root);
  return root;
}
