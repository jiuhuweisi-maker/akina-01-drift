import * as THREE from 'three';

/**
 * 闭环赛道几何与弧长查找表（LUT）模块
 * 支持：
 * - 真正 C2 连续无缝闭合 3D 环线 + 明显高低起伏坡度
 * - 按路段平滑过渡的可变路面宽度 roadHalf(s)
 * - 主题分段（高架/商业街/十字广场/观景弯/山谷钢桁架桥/明亮隧道）
 * - 弯心 Apex 贴弯点与路段 Boost Pads 加速带
 */

export const TRACK_CONFIGS = {
  akina: {
    id: 'akina',
    name: '秋名山',
    sub: '雨夜山道多段环线',
    roadHalf: 6.6,
    defaultLaps: 3,
    loop: true,
    // 显著但平顺的真实山路高低起伏（y: +15.5m 山顶直道 -> 下坡观景弯 -> -6.5m 谷底发卡 -> 跨谷钢桥 -> 隧道回爬至 +15.5m）
    controlPoints: [
      [0, 15.5, 148],    // 00% 山顶起终点出发台
      [0, 15.2, 16],     // 山顶高速直道
      [4, 13.0, -118],   // 下坡入弯重刹区
      [64, 8.2, -220],   // 观景长弧右弯（视野开阔看山脚灯海！）
      [168, 3.6, -252],  // 观景弯中段下坡
      [264, -0.5, -200], // 下坡衔接短直道
      [314, -3.6, -112], // 东侧发卡右急弯（进入浓密杉林区）
      [256, -5.6, -24],  // 密林 S 衔接
      [172, -6.5, 42],   // 山谷低点左发卡
      [212, -5.8, 136],  // 秋名连续回转右发卡
      [290, -4.2, 222],  // 山谷钢桁架桥入口（跨谷桥面段）
      [248, -1.6, 322],  // 穿山暖橙隧道爬坡段
      [148, 4.0, 356],   // 出隧道宽阔回山左弧（持续爬坡）
      [54, 10.2, 310],   // 林间高速爬坡弧
      [6, 14.0, 236],    // 冲刺回山顶直道
    ],
    // 按环线归一化比例 [0..1] 定义不同路段语义与目标路半宽（自动平滑插值）
    zones: [
      { start: 0.0, end: 0.13, id: 'summit', name: '山顶起终点直道', halfW: 7.0 },
      { start: 0.13, end: 0.34, id: 'overlook', name: '悬崖观景绝景弯', halfW: 6.9 },
      { start: 0.34, end: 0.56, id: 'forest', name: '深林连续发卡区', halfW: 5.9 },
      { start: 0.56, end: 0.65, id: 'bridge', name: '山谷钢桁架大桥', halfW: 6.2 },
      { start: 0.65, end: 0.74, id: 'tunnel', name: '山腹暖橙隧道', halfW: 6.4 },
      { start: 0.74, end: 1.0, id: 'climb', name: '回山爬坡冲刺弧', halfW: 7.2 },
    ],
    tunnelRatios: [[0.65, 0.74]],
    bridgeRatios: [[0.56, 0.645]],
    overlookRatios: [[0.14, 0.33]],
    // 关键弯心 Apex 贴弯奖励点（ratio 沿圈位置, side: -1 左内线 / +1 右内线, label 名称）
    apexRatios: [
      { ratio: 0.195, side: 1, label: '观景1号弯心' },
      { ratio: 0.325, side: 1, label: '东侧发卡弯心' },
      { ratio: 0.445, side: -1, label: '谷底左发卡弯心' },
      { ratio: 0.525, side: 1, label: '密林回转弯心' },
      { ratio: 0.81, side: 1, label: '回山高速弯心' },
    ],
    // 路段加速带（有路线博弈感的风险/奖励位置）
    boostPadRatios: [
      { ratio: 0.06, offset: -1.8 },
      { ratio: 0.255, offset: -2.4 },
      { ratio: 0.60, offset: 0.0 },
      { ratio: 0.90, offset: 1.6 },
    ],
  },
  shibuya: {
    id: 'shibuya',
    name: '赛博涩谷',
    sub: '雨夜东京多段都市环线',
    roadHalf: 7.6,
    defaultLaps: 3,
    loop: true,
    // 明显立体分层：商业街(0m) -> 开阔涩谷十字广场(0m, 超宽) -> 首都高高架快速路(+9.2m 空中高架!) -> 宫益坂明亮地下隧道(-4.2m) -> 原宿发卡回街头(0m)
    controlPoints: [
      [0, 0.0, 158],     // 00% 明治通商业街起终点
      [0, 0.0, 22],      // 明治通霓虹街区
      [0, 0.0, -114],    // 涩谷全向十字广场中心（最宽 10.6m！）
      [4, 2.8, -240],    // 爬上首都高高架引桥
      [54, 7.6, -342],   // 首都高高架快速右弧（视野腾空俯瞰街区！）
      [154, 9.2, -382],  // 首都高高架最高点长弧漂移
      [264, 8.6, -338],  // 高架高速东行段
      [332, 6.2, -244],  // 高架顺滑下桥引道
      [314, 2.2, -124],  // 表参道快 S 弯下坡
      [216, 0.0, -46],   // 表参道精品街区左切
      [242, -2.4, 66],   // 下沉进宫益坂地下隧道引道
      [324, -4.4, 168],  // 宫益坂明亮地下隧道深处
      [316, -2.6, 282],  // 冲出隧道爬坡回地面
      [238, -0.2, 358],  // 原宿低速发卡回转商业区
      [134, 0.0, 358],   // 原宿发卡弯心
      [66, 0.2, 292],    // 青山宽阔出弯冲刺大道
      [14, 0.0, 238],    // 最终全油门冲回明治通
    ],
    zones: [
      { start: 0.0, end: 0.095, id: 'commercial', name: '明治通商业霓虹街', halfW: 7.6 },
      { start: 0.095, end: 0.165, id: 'plaza', name: '涩谷全向十字广场', halfW: 10.6 },
      { start: 0.165, end: 0.44, id: 'elevated', name: '首都高高架快速路', halfW: 6.5 },
      { start: 0.44, end: 0.56, id: 'omotesando', name: '表参道林荫 S 弯', halfW: 7.4 },
      { start: 0.56, end: 0.675, id: 'tunnel', name: '宫益坂明亮地下隧道', halfW: 6.9 },
      { start: 0.675, end: 0.85, id: 'harajuku', name: '原宿商业发卡回转', halfW: 7.3 },
      { start: 0.85, end: 1.0, id: 'aoyama', name: '青山宽阔冲刺大道', halfW: 8.4 },
    ],
    tunnelRatios: [[0.565, 0.67]],
    elevatedRatios: [[0.185, 0.43]],
    crossingRatio: 0.125,
    apexRatios: [
      { ratio: 0.245, side: 1, label: '高架长弧弯心' },
      { ratio: 0.43, side: -1, label: '表参道左弯心' },
      { ratio: 0.515, side: 1, label: '隧道口右弯心' },
      { ratio: 0.745, side: 1, label: '原宿发卡弯心' },
      { ratio: 0.885, side: -1, label: '青山出弯加速心' },
    ],
    boostPadRatios: [
      { ratio: 0.125, offset: 0.0 },  // 涩谷十字广场正中绿波冲刺带
      { ratio: 0.31, offset: -2.4 },  // 高架高速段外线加速带
      { ratio: 0.62, offset: 0.0 },   // 明亮隧道中段极速推进带
      { ratio: 0.92, offset: -2.0 },  // 终段冲线加速带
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

export function signedTrackDelta(sA, sB, length) {
  let d = wrapS(sB - sA, length);
  if (d > length * 0.5) d -= length;
  return d;
}

function getZoneAtRatio(zones, r) {
  const rr = ((r % 1) + 1) % 1;
  for (let i = 0; i < zones.length; i++) {
    if (rr >= zones[i].start && rr < zones[i].end) return zones[i];
  }
  return zones[0];
}

function buildCompiledTrack(mapId) {
  const cfg = TRACK_CONFIGS[mapId] || TRACK_CONFIGS.akina;
  const pts = cfg.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);

  curve.arcLengthDivisions = 2400;
  const rawPts = curve.getSpacedPoints(SAMPLES);
  const length = curve.getLength();
  const ds = length / SAMPLES;

  // 先为每个采样点按分段配置计算目标路宽，再用环形滑动高斯窗口做顺滑宽度过渡（绝无折角突变！）
  const rawHalfW = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    rawHalfW[i] = getZoneAtRatio(cfg.zones, i / SAMPLES).halfW;
  }
  const smoothHalfW = new Float32Array(SAMPLES);
  const win = 22; // ~35m 平滑过渡区
  for (let i = 0; i < SAMPLES; i++) {
    let sum = 0;
    let wSum = 0;
    for (let k = -win; k <= win; k++) {
      const w = 1 - Math.abs(k) / (win + 1);
      sum += rawHalfW[(i + k + SAMPLES) % SAMPLES] * w;
      wSum += w;
    }
    smoothHalfW[i] = sum / wSum;
  }

  const samples = new Array(SAMPLES);
  const minX = { v: Infinity }, maxX = { v: -Infinity }, minZ = { v: Infinity }, maxZ = { v: -Infinity };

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

    const zone = getZoneAtRatio(cfg.zones, i / SAMPLES);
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
      roadHalf: smoothHalfW[i],
      zoneId: zone.id,
      zoneName: zone.name,
      curvature: 0,
      ddx: 0,
    };
  }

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
    samples[i].ddx = -k;
  }

  const mapRanges = (ratios) => (ratios || []).map(([r0, r1]) => [r0 * length, r1 * length]);
  const tunnels = mapRanges(cfg.tunnelRatios);
  const bridges = mapRanges(cfg.bridgeRatios);
  const elevated = mapRanges(cfg.elevatedRatios);
  const overlooks = mapRanges(cfg.overlookRatios);
  const crossingS = cfg.crossingRatio !== undefined ? cfg.crossingRatio * length : -1;

  const apexes = (cfg.apexRatios || []).map((a, idx) => {
    const sPos = a.ratio * length;
    const i = Math.floor((sPos / length) * SAMPLES) % SAMPLES;
    const rh = samples[i].roadHalf;
    return {
      id: idx,
      s: sPos,
      side: a.side,
      offset: a.side * (rh - 2.15),
      label: a.label,
    };
  });

  const boostPads = (cfg.boostPadRatios || []).map((b, idx) => ({
    id: idx,
    s: b.ratio * length,
    offset: b.offset,
    halfW: 1.75,
    halfL: 8.5,
  }));

  const minimapPoints = [];
  const mmStep = Math.max(1, Math.floor(SAMPLES / 160));
  for (let i = 0; i < SAMPLES; i += mmStep) {
    minimapPoints.push({ x: samples[i].x, z: samples[i].z });
  }

  const clearancePts = [];
  for (let i = 0; i < SAMPLES; i += 4) clearancePts.push(samples[i]);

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
    zones: cfg.zones,
    tunnels,
    bridges,
    elevated,
    overlooks,
    crossingS,
    apexes,
    boostPads,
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
    roadHalf: a.roadHalf + (b.roadHalf - a.roadHalf) * t,
    zoneId: a.zoneId,
    zoneName: a.zoneName,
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

export function isInRanges(s, ranges, length) {
  const ss = wrapS(s, length);
  for (let i = 0; i < ranges.length; i++) {
    if (ss >= ranges[i][0] && ss <= ranges[i][1]) return true;
  }
  return false;
}

/** 计算赛道理想走线横向偏移（入弯外切 -> 弯心内贴 -> 出弯外放） */
export function idealLineOffsetAt(s, mapId = 'akina') {
  const tr = getCompiledTrack(mapId);
  const here = sampleTrackAt(s, mapId);
  const ahead = sampleTrackAt(s + 36, mapId);
  const behind = sampleTrackAt(s - 26, mapId);

  // 当前处于弯心时贴内侧（左弯 curvature>0 贴左 -offset，右弯 curvature<0 贴右 +offset）
  const kNow = here.curvature;
  const kAhead = ahead.curvature;
  const kPrev = behind.curvature;
  const maxLane = Math.max(1.8, here.roadHalf - 2.35);

  let target = 0;
  if (Math.abs(kNow) >= 0.0055) {
    // 弯心内贴
    target = -Math.sign(kNow) * Math.min(maxLane, Math.abs(kNow) * 260);
  } else if (Math.abs(kAhead) >= 0.0075) {
    // 入弯前提前拉向弯道外侧准备切入
    target = Math.sign(kAhead) * Math.min(maxLane * 0.82, Math.abs(kAhead) * 190);
  } else if (Math.abs(kPrev) >= 0.0075) {
    // 出弯顺势外放加速
    target = Math.sign(kPrev) * Math.min(maxLane * 0.75, Math.abs(kPrev) * 165);
  }
  return THREE.MathUtils.clamp(target, -maxLane, maxLane);
}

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

export function lookAheadCorner(s, mapId = 'akina') {
  const tr = getCompiledTrack(mapId);
  const u = wrapS(s, tr.trackLength);
  const hereSample = sampleTrackAt(u, mapId);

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

  const deg = Math.round(Math.abs((netTurn * 180) / Math.PI));
  const dir = peakK > 0.002 ? 'L' : peakK < -0.002 ? 'R' : 'S';
  let severity = 'straight';
  if (maxAbsK >= 0.017 || deg >= 85) severity = 'hairpin';
  else if (maxAbsK >= 0.0095 || deg >= 42) severity = 'drift';
  else if (maxAbsK >= 0.0045 || deg >= 18) severity = 'sweep';

  return {
    dir,
    severity,
    deg,
    peakDist,
    maxAbsK,
    zoneId: hereSample.zoneId,
    callout: hereSample.zoneName,
    crossingDist: tr.crossingS >= 0 ? signedTrackDelta(u, tr.crossingS, tr.trackLength) : 9999,
  };
}
