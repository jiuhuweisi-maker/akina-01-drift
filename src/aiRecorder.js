/**
 * 玩家亲录人机对战 AI 驾驶数据模块（持久化至 localStorage）
 * - 以 20Hz 记录玩家真实跑完一圈的：里程 s、横向偏移 offset、车头角 yaw、速度 speed、
 *   手刹/漂移标志、刹车标志、氮气标志、所驾车型 carId 与圈速 lapTime
 * - 支持每张地图保存最多 3 条王牌 AI 槽位、多圈平滑循环插值回放、JSON 导出/导入与清除
 */

const STORAGE_KEY = 'akina01_v5_recorded_ai';
const MAX_SLOTS_PER_MAP = 3;

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        akina: Array.isArray(parsed.akina) ? parsed.akina : [],
        shibuya: Array.isArray(parsed.shibuya) ? parsed.shibuya : [],
      };
    }
  } catch {}
  return { akina: [], shibuya: [] };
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

export function clearRecordedAi(mapId) {
  store[mapId] = [];
  persist();
}

export function deleteRecordedAi(mapId, id) {
  if (!store[mapId]) return;
  store[mapId] = store[mapId].filter((item) => item.id !== id);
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
    store[mapId].length = MAX_SLOTS_PER_MAP;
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
 * 按比赛时间 t（支持任意多圈循环）平滑采样亲录 AI 的当前位置、速度与氮气/漂移状态
 * @param {object} rec - 已保存的录制条目
 * @param {number} elapsedSec - 当前比赛已过时间（秒）
 * @param {number} trackLen - 当前赛道单圈周长
 * @param {number} paceScale - 难度倍率（默认 1.0 = 1:1 复刻玩家录制速度）
 */
export function sampleRecordedAi(rec, elapsedSec, trackLen, paceScale = 1.0) {
  const frames = rec?.frames;
  if (!frames || frames.length < 2) return null;

  const lapDur = Math.max(2, rec.lapTime || frames[frames.length - 1][0]);
  const scaledT = Math.max(0, elapsedSec * paceScale);
  const completedLaps = Math.floor(scaledT / lapDur);
  const localT = scaledT - completedLaps * lapDur;

  // 二分查找 localT 所在帧区间
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= localT) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b[0] - a[0]);
  const u = Math.max(0, Math.min(1, (localT - a[0]) / span));

  // 处理跨越起终点接缝时的 s 插值
  let sA = a[1];
  let sB = b[1];
  if (sB - sA < -trackLen * 0.5) sB += trackLen;
  else if (sB - sA > trackLen * 0.5) sA += trackLen;
  const sInterp = ((sA + (sB - sA) * u) % trackLen + trackLen) % trackLen;
  const totalS = completedLaps * trackLen + sInterp;

  const off = a[2] + (b[2] - a[2]) * u;
  const yaw = lerpAngle(a[3], b[3], u);
  const speed = (a[4] + (b[4] - a[4]) * u) * paceScale;
  const flags = u < 0.5 ? a[5] : b[5];

  return {
    s: sInterp,
    totalS,
    lap: completedLaps + 1,
    offset: off,
    yaw,
    speed,
    drift: (flags & 1) !== 0,
    boost: (flags & 2) !== 0,
    brake: (flags & 4) !== 0,
  };
}
