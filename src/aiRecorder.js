/**
 * 玩家亲录人机对战 AI 驾驶数据模块（持久化至 localStorage）
 * - 以 20Hz 记录玩家真实跑完一圈的：里程 s、横向偏移 offset、车头角 yaw、速度 speed、
 *   手刹/漂移标志、刹车标志、氮气标志、所驾车型 carId 与圈速 lapTime
 * - 支持每张地图保存最多 5 条亲录跑圈、指定某条作为「车神」基准（默认自动取最快圈）、
 *   多圈跨起终点接缝无缝循环插值、JSON 导出/导入与清除
 */

const STORAGE_KEY = 'akina01_v5_recorded_ai';
const MAX_SLOTS_PER_MAP = 5;

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        akina: Array.isArray(parsed.akina) ? parsed.akina : [],
        shibuya: Array.isArray(parsed.shibuya) ? parsed.shibuya : [],
        preferred: parsed.preferred && typeof parsed.preferred === 'object' ? { ...parsed.preferred } : {},
      };
    }
  } catch {}
  return { akina: [], shibuya: [], preferred: {} };
}

let store = loadStore();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

export function getRecordedAiList(mapId) {
  return (store[mapId] || []).slice();
}

/** 获取当前地图的「车神」核心基准亲录条目：优先使用玩家指定项，否则自动选同地图最快一圈 */
export function getPreferredRecordedAi(mapId) {
  const list = store[mapId] || [];
  if (!list.length) return null;
  const prefId = store.preferred?.[mapId];
  if (prefId) {
    const found = list.find((item) => item.id === prefId);
    if (found) return found;
  }
  // 默认按单圈最快圈速选出王牌基准
  let fastest = list[0];
  for (let i = 1; i < list.length; i++) {
    if ((list[i].lapTime || Infinity) < (fastest.lapTime || Infinity)) {
      fastest = list[i];
    }
  }
  return fastest;
}

export function getPreferredRecordedAiId(mapId) {
  return getPreferredRecordedAi(mapId)?.id || null;
}

export function setPreferredRecordedAi(mapId, id) {
  if (!store.preferred) store.preferred = {};
  if (!id) {
    delete store.preferred[mapId];
  } else {
    const list = store[mapId] || [];
    if (list.some((item) => item.id === id)) {
      store.preferred[mapId] = id;
    }
  }
  persist();
}

export function clearRecordedAi(mapId) {
  store[mapId] = [];
  if (store.preferred) delete store.preferred[mapId];
  persist();
}

export function deleteRecordedAi(mapId, id) {
  if (!store[mapId]) return;
  store[mapId] = store[mapId].filter((item) => item.id !== id);
  if (store.preferred?.[mapId] === id) {
    delete store.preferred[mapId];
  }
  persist();
}

/**
 * 压缩并保存一条单圈亲录 AI 驾驶数据
 * frames 每项: [t, s, off, yaw, spd, flags]
 * flags bitmask: 1=drifting, 2=boosting, 4=braking
 */
export function saveRecordedAi({ mapId, carId, name, lapTime, trackLength, rawFrames }) {
  if (!store[mapId]) store[mapId] = [];
  if (!rawFrames || rawFrames.length < 10) return null;

  const compact = rawFrames.map((f) => [
    Math.round(f.t * 100) / 100,
    Math.round(f.s * 10) / 10,
    Math.round(f.off * 100) / 100,
    Math.round(f.yaw * 1000) / 1000,
    Math.round(f.spd),
    (f.drift ? 1 : 0) | (f.boost ? 2 : 0) | (f.brake ? 4 : 0),
  ]);

  const entry = {
    id: `rec_${Date.now().toString(36)}`,
    mapId,
    carId,
    name: name || `亲录王牌 #${store[mapId].length + 1}`,
    lapTime: Math.round(lapTime * 100) / 100,
    trackLength: Math.round(trackLength),
    createdAt: Date.now(),
    frames: compact,
  };

  store[mapId].unshift(entry);
  if (store[mapId].length > MAX_SLOTS_PER_MAP) {
    // 淘汰最慢的非首选旧记录，保护玩家最快亲录圈速
    const prefId = store.preferred?.[mapId];
    let dropIdx = store[mapId].length - 1;
    let worstLap = -1;
    for (let i = 1; i < store[mapId].length; i++) {
      const it = store[mapId][i];
      if (it.id === prefId) continue;
      if ((it.lapTime || 0) > worstLap) {
        worstLap = it.lapTime || 0;
        dropIdx = i;
      }
    }
    store[mapId].splice(dropIdx, 1);
  }
  persist();
  return entry;
}

export function exportRecordedAiJson(mapId) {
  return JSON.stringify(store[mapId] || [], null, 0);
}

export function importRecordedAiJson(mapId, jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    let added = 0;
    for (const item of list) {
      if (!item || !Array.isArray(item.frames) || item.frames.length < 10) continue;
      const targetMap = item.mapId === 'shibuya' || item.mapId === 'akina' ? item.mapId : mapId;
      if (!store[targetMap]) store[targetMap] = [];
      store[targetMap].unshift({
        id: `imp_${Date.now().toString(36)}_${added}`,
        mapId: targetMap,
        carId: item.carId || 'ae86',
        name: String(item.name || '导入王牌 AI').slice(0, 18),
        lapTime: Number(item.lapTime) || item.frames[item.frames.length - 1][0] || 45,
        trackLength: Number(item.trackLength) || 1700,
        createdAt: Date.now(),
        frames: item.frames,
      });
      if (store[targetMap].length > MAX_SLOTS_PER_MAP) store[targetMap].length = MAX_SLOTS_PER_MAP;
      added++;
    }
    if (added > 0) persist();
    return added;
  } catch {
    return 0;
  }
}

function wrapAngle(a) {
  const m = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return m - Math.PI;
}

function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

/**
 * 按比赛时间（支持任意多圈平滑闭环）采样亲录 AI 的当前位置、速度与氮气/漂移/刹车状态
 * - 末帧到下一圈第 0 帧之间自动做跨起终点平滑插值，彻底消除多圈衔接顿挫
 * @param {object} rec - 已保存的录制条目
 * @param {number} elapsedSec - 当前比赛已过时间（秒，已含发车错位与微弱节律累积）
 * @param {number} trackLen - 当前赛道单圈周长
 * @param {number} paceScale - 相对亲录基准的节奏倍率（主车神 1.00，副车神做极微弱自然浮动）
 */
export function sampleRecordedAi(rec, elapsedSec, trackLen, paceScale = 1.0) {
  const frames = rec?.frames;
  if (!frames || frames.length < 2) return null;

  const lastFrame = frames[frames.length - 1];
  const lapDur = Math.max(2, rec.lapTime || lastFrame[0]);
  const scaledT = Math.max(0, elapsedSec * paceScale);
  const completedLaps = Math.floor(scaledT / lapDur);
  const localT = scaledT - completedLaps * lapDur;

  let a;
  let b;
  let u;

  if (localT >= lastFrame[0]) {
    // 跨圈接缝窗口（末帧 -> 下一圈第 0 帧平滑闭环衔接，绝不瞬移跳车！）
    a = lastFrame;
    b = frames[0];
    const seamSpan = Math.max(0.02, lapDur - lastFrame[0]);
    u = Math.max(0, Math.min(1, (localT - lastFrame[0]) / seamSpan));
  } else {
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid][0] <= localT) lo = mid;
      else hi = mid;
    }
    a = frames[lo];
    b = frames[hi];
    const span = Math.max(0.0001, b[0] - a[0]);
    u = Math.max(0, Math.min(1, (localT - a[0]) / span));
  }

  // 处理跨越起终点接缝时的 s 插值
  let sA = a[1];
  let sB = b[1];
  if (sB - sA < -trackLen * 0.5) sB += trackLen;
  else if (sB - sA > trackLen * 0.5) sA += trackLen;
  const rawS = sA + (sB - sA) * u;
  const lapCarry = rawS >= trackLen ? 1 : 0;
  const sInterp = ((rawS % trackLen) + trackLen) % trackLen;
  const totalS = (completedLaps + lapCarry) * trackLen + sInterp;

  const off = a[2] + (b[2] - a[2]) * u;
  const yaw = lerpAngle(a[3], b[3], u);
  const speed = Math.max(36, (a[4] + (b[4] - a[4]) * u) * paceScale);
  const flags = u < 0.5 ? a[5] : b[5];

  return {
    s: sInterp,
    totalS,
    lap: completedLaps + lapCarry + 1,
    offset: off,
    yaw,
    speed,
    drift: (flags & 1) !== 0,
    boost: (flags & 2) !== 0,
    brake: (flags & 4) !== 0,
  };
}
