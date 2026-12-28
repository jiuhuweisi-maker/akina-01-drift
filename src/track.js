import * as THREE from 'three';

/**
 * 闭环赛道几何与弧长查找表（LUT）模块
 * 所有地图均为真正 C2 连续无缝闭合 3D 环线，支持任意里程 s 自动取模回绕。
 */

export const TRACK_CONFIGS = {
  akina: {
    id: 'akina',
    name: '秋名山',
    sub: '雨夜山道闭环环线',
    roadHalf: 6.6,
    defaultLaps: 3,
    loop: true,
    // 闭环控制点 (x, y, z)，起点直道沿 -Z 方向
    controlPoints: [
      [0, 8.0, 145],
      [0, 7.6, 15],
      [4, 6.2, -118],
      [62, 3.5, -218],
      [162, 0.6, -248],
      [256, -1.8, -198],
      [304, -3.5, -112],
      [252, -4.8, -26],
      [172, -5.6, 36],
      [208, -6.0, 128],
      [284, -5.0, 210],
      [246, -3.2, 310],
      [148, -0.2, 348],
      [54, 3.4, 304],
      [6, 6.5, 232],
    ],
    // 按归一化环线比例定义隧道段与弯道命名，确保与实际弧长严丝合缝
    tunnelRatios: [
      [0.64, 0.72],
    ],
    cornerCallouts: [
      { ratio: 0.0, name: '山顶起终点直道', type: 'straight' },
      { ratio: 0.13, name: '下坡高速长右弯', type: 'long-right' },
      { ratio: 0.27, name: '东侧发卡右急弯', type: 'hairpin-right' },
      { ratio: 0.40, name: '山谷连续左发卡', type: 'hairpin-left' },
      { ratio: 0.54, name: '秋名回转右发卡', type: 'hairpin-right' },
      { ratio: 0.64, name: '山腹雨夜隧道', type: 'tunnel' },
      { ratio: 0.76, name: '林间高速回山弧', type: 'long-right' },
      { ratio: 0.90, name: '最终冲刺回直道', type: 'sprint' },
    ],
  },
  shibuya: {
    id: 'shibuya',
    name: '赛博涩谷',
    sub: '雨夜东京都市环线',
    roadHalf: 7.6,
    defaultLaps: 3,
    loop: true,
    controlPoints: [
      [0, 0.0, 155],
      [0, 0.0, 20],
      [0, 0.0, -115],
      [2, 0.2, -238],
      [50, 0.9, -335],
      [148, 1.6, -374],
      [256, 2.0, -332],
      [322, 1.3, -242],
      [308, 0.5, -124],
      [216, 0.0, -48],
      [238, -1.2, 62],
      [318, -2.5, 162],
      [310, -2.1, 276],
      [234, -0.7, 352],
      [134, 0.0, 354],
      [66, 0.2, 290],
      [14, 0.0, 236],
    ],
    tunnelRatios: [
      [0.58, 0.66],
    ],
    crossingRatio: 0.125, // 恰好落在开阔主直道中段（z ≈ -85）
    cornerCallouts: [
      { ratio: 0.02, name: '明治通高速大直道', type: 'straight' },
      { ratio: 0.12, name: '涩谷全向十字路口', type: 'crossing' },
      { ratio: 0.23, name: '首都高长弧右漂弯', type: 'long-right' },
      { ratio: 0.39, name: '表参道连续 S 弯', type: 'chicane' },
      { ratio: 0.58, name: '宫益坂地下隧道', type: 'tunnel' },
      { ratio: 0.72, name: '原宿低速发卡回转', type: 'hairpin-right' },
      { ratio: 0.87, name: '青山出弯冲刺弧', type: 'sprint' },
    ],
  },
};

const SAMPLES = 1200;
const compiledTracks = new Map();

export function wrapAngle(a) {
  return THREE.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI;
}

export function wrapS(s, length) {
  const m = s % length;
  return m < 0 ? m + length : m;
}

/** 计算闭环内从 sA 到 sB 的有符号最短弧长差（范围 [-len/2, len/2]） */
export function signedTrackDelta(sA, sB, length) {
  let d = wrapS(sB - sA, length);
  if (d > length * 0.5) d -= length;
  return d;
}

function buildCompiledTrack(mapId) {
  const cfg = TRACK_CONFIGS[mapId] || TRACK_CONFIGS.akina;
  const pts = cfg.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);

  // 高精度等弧长重采样，确保 s 严格等于真实弧长（米）
  curve.arcLengthDivisions = 2400;
  const rawPts = curve.getSpacedPoints(SAMPLES); // 长度 SAMPLES + 1，首尾重合
  const length = curve.getLength();
  const ds = length / SAMPLES;

  const samples = new Array(SAMPLES);
  const minX = { v: Infinity }, maxX = { v: -Infinity }, minZ = { v: Infinity }, maxZ = { v: -Infinity };

  // 第一遍：位置、切线、右向量、朝向
  for (let i = 0; i < SAMPLES; i++) {
    const prev = rawPts[(i - 1 + SAMPLES) % SAMPLES];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % SAMPLES];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    const ntx = tx / tLen;
    const nty = ty / tLen;
    const ntz = tz / tLen;

    // 水平前向朝向：约定 forward = (-sin(h), 0, -cos(h)), right = (cos(h), 0, -sin(h))
    const hLen = Math.hypot(ntx, ntz) || 1;
    const fx = ntx / hLen;
    const fz = ntz / hLen;
    const heading = Math.atan2(-fx, -fz);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    if (curr.x < minX.v) minX.v = curr.x;
    if (curr.x > maxX.v) maxX.v = curr.x;
    if (curr.z < minZ.v) minZ.v = curr.z;
    if (curr.z > maxZ.v) maxZ.v = curr.z;

    samples[i] = {
      s: i * ds,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx: ntx,
      ty: nty,
      tz: ntz,
      heading,
      rightX,
      rightZ,
      slope: nty,
      curvature: 0,
      ddx: 0,
    };
  }

  // 第二遍：计算有符号曲率 kappa = d(heading)/ds（正=左转，负=右转），并做轻度 5 点平滑
  const rawKappa = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const prev = samples[(i - 2 + SAMPLES) % SAMPLES];
    const next = samples[(i + 2) % SAMPLES];
    rawKappa[i] = wrapAngle(next.heading - prev.heading) / (4 * ds);
  }
  for (let i = 0; i < SAMPLES; i++) {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += rawKappa[(i + k + SAMPLES) % SAMPLES];
    const k = sum / 5;
    samples[i].curvature = k;
    // 兼容旧代码习惯：旧版 ddx > 0 表示向右弯（x'' > 0 时 heading' < 0），所以 ddx = -curvature
    samples[i].ddx = -k;
  }

  const tunnels = (cfg.tunnelRatios || []).map(([r0, r1]) => [r0 * length, r1 * length]);
  const crossingS = cfg.crossingRatio !== undefined ? cfg.crossingRatio * length : -1;
  const cornerCallouts = (cfg.cornerCallouts || []).map((c) => ({
    ...c,
    s: c.ratio * length,
  }));

  // 预生成小地图 160 点轻量轮廓
  const minimapPoints = [];
  const mmStep = Math.max(1, Math.floor(SAMPLES / 160));
  for (let i = 0; i < SAMPLES; i += mmStep) {
    minimapPoints.push({ x: samples[i].x, z: samples[i].z });
  }

  // 预计算空间加速网格或步进点用于快速检测外部道具是否太靠近任何赛段
  const clearancePts = [];
  for (let i = 0; i < SAMPLES; i += 4) {
    clearancePts.push(samples[i]);
  }

  return {
    id: cfg.id,
    name: cfg.name,
    sub: cfg.sub,
    roadHalf: cfg.roadHalf,
    defaultLaps: cfg.defaultLaps,
    loop: true,
    trackLength: length,
    ds,
    samples,
    tunnels,
    crossingS,
    cornerCallouts,
    bounds: { minX: minX.v, maxX: maxX.v, minZ: minZ.v, maxZ: maxZ.v },
    minimapPoints,
    clearancePts,
  };
}

export function getCompiledTrack(mapId = 'akina') {
  const id = TRACK_CONFIGS[mapId] ? mapId : 'akina';
  if (!compiledTracks.has(id)) {
    compiledTracks.set(id, buildCompiledTrack(id));
  }
  return compiledTracks.get(id);
}

/** 高效插值获取环线任意弧长 s 处的精确道路几何信息 */
export function sampleTrackAt(s, mapId = 'akina') {
  const tr = getCompiledTrack(mapId);
  const u = wrapS(s, tr.trackLength);
  const fIdx = u / tr.ds;
  const i0 = Math.floor(fIdx) % SAMPLES;
  const i1 = (i0 + 1) % SAMPLES;
  const t = fIdx - Math.floor(fIdx);
  const a = tr.samples[i0];
  const b = tr.samples[i1];

  const heading = a.heading + wrapAngle(b.heading - a.heading) * t;
  const curvature = a.curvature + (b.curvature - a.curvature) * t;
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);

  return {
    s: u,
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    tx: a.tx + (b.tx - a.tx) * t,
    ty: a.ty + (b.ty - a.ty) * t,
    tz: a.tz + (b.tz - a.tz) * t,
    slope: a.slope + (b.slope - a.slope) * t,
    heading,
    rightX,
    rightZ,
    curvature,
    ddx: -curvature,
  };
}

export function sampleTrackPos(s, side = 0, elevation = 0, mapId = 'akina', target = null) {
  const p = sampleTrackAt(s, mapId);
  const v = target || new THREE.Vector3();
  return v.set(p.x + side * p.rightX, p.y + elevation, p.z + side * p.rightZ);
}

/** 检测空间点 (x, z) 距离整条闭环赛道中心线的最近距离，用于防建筑/树木穿插到邻近弯道 */
export function minDistanceToTrackXZ(x, z, mapId = 'akina') {
  const tr = getCompiledTrack(mapId);
  const pts = tr.clearancePts;
  let minSq = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i].x;
    const dz = z - pts[i].z;
    const sq = dx * dx + dz * dz;
    if (sq < minSq) minSq = sq;
  }
  return Math.sqrt(minSq);
}

/** 提前探测前方弯道信息（用于 HUD 入弯引导预警） */
export function lookAheadCorner(s, mapId = 'akina') {
  const tr = getCompiledTrack(mapId);
  const u = wrapS(s, tr.trackLength);

  // 扫描前方 30m ~ 165m 的最大曲率及累计偏转角
  let maxAbsK = 0;
  let peakDist = 0;
  let peakK = 0;
  let netTurn = 0;
  const h0 = sampleTrackAt(u + 12, mapId).heading;
  let prevH = h0;
  for (let d = 24; d <= 165; d += 10) {
    const p = sampleTrackAt(u + d, mapId);
    netTurn += wrapAngle(p.heading - prevH);
    prevH = p.heading;
    const ak = Math.abs(p.curvature);
    if (ak > maxAbsK) {
      maxAbsK = ak;
      peakK = p.curvature;
      peakDist = d;
    }
  }

  // 查找当前/最近弯道名称
  let activeCallout = tr.cornerCallouts[0];
  for (let i = 0; i < tr.cornerCallouts.length; i++) {
    if (u >= tr.cornerCallouts[i].s) activeCallout = tr.cornerCallouts[i];
  }

  const deg = Math.round(Math.abs((netTurn * 180) / Math.PI));
  const dir = peakK > 0.002 ? 'L' : peakK < -0.002 ? 'R' : 'S';
  let severity = 'straight'; // straight | sweep | drift | hairpin
  if (maxAbsK >= 0.017 || deg >= 85) severity = 'hairpin';
  else if (maxAbsK >= 0.0095 || deg >= 42) severity = 'drift';
  else if (maxAbsK >= 0.0045 || deg >= 18) severity = 'sweep';

  return {
    dir,
    severity,
    deg,
    peakDist,
    maxAbsK,
    callout: activeCallout ? activeCallout.name : '弯道',
    crossingDist: tr.crossingS >= 0 ? signedTrackDelta(u, tr.crossingS, tr.trackLength) : 9999,
  };
}
