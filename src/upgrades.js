/**
 * 车库改装升级系统与金币经济（持久化至 localStorage）
 * - 每台车独立 4 项改装：engine（引擎动力）、handling（轻量化操控）、drift（漂移套件）、nitro（氮气系统）
 * - 每项 Lv.0 -> Lv.5，真实提升极速、加速、转向轻盈度、漂移蓄能/出弯涡轮与氮气续航
 */

const STORAGE_KEY = 'akina01_v4_upgrades';
export const MAX_UPGRADE_LEVEL = 5;
export const UPGRADE_COSTS = [180, 320, 520, 780, 1150];

export const UPGRADE_DEFS = [
  { key: 'engine',   label: '引擎动力', short: 'ENG', desc: '极速 +6 / 加速提升' },
  { key: 'handling', label: '轻量化操控', short: 'HND', desc: '转向更轻巧 / 抓地更稳' },
  { key: 'drift',    label: '漂移套件', short: 'DRF', desc: '蓄能更快 / 出弯涡轮更猛' },
  { key: 'nitro',    label: '氮气系统', short: 'NOS', desc: '续航更久 / 充能与推力提升' },
];

const DEFAULT_CAR_UPG = () => ({ engine: 0, handling: 0, drift: 0, nitro: 0 });

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        credits: Number.isFinite(parsed.credits) ? Math.max(0, Math.round(parsed.credits)) : 500,
        cars: parsed.cars && typeof parsed.cars === 'object' ? parsed.cars : {},
      };
    }
  } catch {}
  // 首次游玩赠送 500 CR 启动改装基金，方便马上体验升级效果
  return { credits: 500, cars: {} };
}

let state = loadState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function getCredits() {
  return state.credits;
}

export function addCredits(amount) {
  const delta = Math.round(Number(amount) || 0);
  if (delta === 0) return state.credits;
  state.credits = Math.max(0, state.credits + delta);
  persist();
  return state.credits;
}

export function getCarUpgrades(carId) {
  const cur = state.cars[carId];
  return {
    engine: Math.min(MAX_UPGRADE_LEVEL, Math.max(0, Number(cur?.engine) || 0)),
    handling: Math.min(MAX_UPGRADE_LEVEL, Math.max(0, Number(cur?.handling) || 0)),
    drift: Math.min(MAX_UPGRADE_LEVEL, Math.max(0, Number(cur?.drift) || 0)),
    nitro: Math.min(MAX_UPGRADE_LEVEL, Math.max(0, Number(cur?.nitro) || 0)),
  };
}

export function getUpgradeCost(currentLevel) {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  return UPGRADE_COSTS[currentLevel] ?? UPGRADE_COSTS[UPGRADE_COSTS.length - 1];
}

export function buyUpgrade(carId, statKey) {
  if (!UPGRADE_DEFS.some((d) => d.key === statKey)) {
    return { ok: false, reason: 'invalid' };
  }
  const upg = getCarUpgrades(carId);
  const lv = upg[statKey];
  if (lv >= MAX_UPGRADE_LEVEL) {
    return { ok: false, reason: 'max', level: lv, credits: state.credits };
  }
  const cost = getUpgradeCost(lv);
  if (state.credits < cost) {
    return { ok: false, reason: 'funds', cost, level: lv, credits: state.credits };
  }
  state.credits -= cost;
  upg[statKey] = lv + 1;
  state.cars[carId] = upg;
  persist();
  return { ok: true, level: upg[statKey], cost, credits: state.credits, upgrades: upg };
}

/** 计算车库面板四维显示数值（含当前改装等级加成，上限 100） */
export function getUpgradedCarStats(spec) {
  const upg = getCarUpgrades(spec.id);
  return {
    speed: Math.min(100, spec.stats.speed + upg.engine * 5),
    drift: Math.min(100, spec.stats.drift + upg.drift * 5),
    grip: Math.min(100, spec.stats.grip + upg.handling * 5),
    boost: Math.min(100, spec.stats.boost + upg.nitro * 5),
  };
}

/** 计算开跑时生效的改装后物理参数 */
export function getUpgradedPhysics(spec) {
  const base = spec.physics;
  const upg = getCarUpgrades(spec.id);
  return {
    ...base,
    maxSpeed: base.maxSpeed + upg.engine * 6.5,
    accel: base.accel + upg.engine * 2.1,
    boostAccel: base.boostAccel + upg.nitro * 2.8,
    agilityBonus: 1 + upg.handling * 0.065,
    gripMul: base.gripMul * (1 + upg.handling * 0.055),
    driftChargeMul: 1 + upg.drift * 0.1,
    turboPowerMul: 1 + upg.drift * 0.085,
    nitroDrainMul: Math.max(0.58, 1 - upg.nitro * 0.08),
    nitroRechargeMul: 1 + upg.nitro * 0.1,
    totalLevel: upg.engine + upg.handling + upg.drift + upg.nitro,
  };
}

export function getUpgradeSnapshot(carId) {
  return {
    credits: state.credits,
    carId,
    upgrades: getCarUpgrades(carId),
  };
}
