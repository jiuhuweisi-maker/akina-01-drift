import * as THREE from 'three';
import './style.css';
import {
  MAPS,
  setActiveMap,
  getActiveMap,
  getTrackLength,
  getRoadHalf,
  getMinimapData,
  createWorld,
  createRain,
  createEffects,
  createGhostLine,
  createBeatGates,
  roadAt,
  roadPos,
  isInTunnel,
  wrapS,
  signedTrackDelta,
  lookAheadCorner,
  idealLineOffsetAt,
} from './world.js';
import { CARS, getCarSpec, AI_LIGHT_POOL, loadCarPrototype, createCarRig } from './cars.js';
import { AudioEngine } from './audio.js';
import { encodeGhost, decodeGhost, readGhostFromUrl, buildGhostShareUrl, sampleGhostFrame, createHologramGhostMesh } from './ghost.js';
import {
  UPGRADE_DEFS,
  MAX_UPGRADE_LEVEL,
  getCredits,
  addCredits,
  getCarUpgrades,
  getUpgradeCost,
  buyUpgrade,
  getUpgradedCarStats,
  getUpgradedPhysics,
  getUpgradeSnapshot,
} from './upgrades.js';
import { createEventManager } from './events.js';
import {
  getRecordedAiList,
  getPreferredRecordedAi,
  getPreferredRecordedAiId,
  setPreferredRecordedAi,
  saveRecordedAi,
  deleteRecordedAi,
  clearRecordedAi,
  exportRecordedAiJson,
  importRecordedAiJson,
  sampleRecordedAi,
} from './aiRecorder.js';

const $ = (id) => document.getElementById(id);

function isTouch() {
  const minSide = Math.min(innerWidth, innerHeight);
  return matchMedia('(pointer:coarse)').matches || minSide <= 560 || innerWidth < 750;
}

function isMobileLandscape() {
  return isTouch() && innerWidth > innerHeight && innerHeight <= 560;
}

function isMobilePortrait() {
  return isTouch() && innerHeight >= innerWidth * 1.05;
}

const RES_PRESET_KEY = 'akina01_res_preset';
const QUALITY_KEY = 'akina01_quality';
const RES_PRESETS = {
  smooth: { label: '流畅', desc: '省电稳帧' },
  standard: { label: '标准', desc: '均衡清晰' },
  high: { label: '高清', desc: '锐利抗锯齿' },
  native: { label: '原生', desc: '满血像素' },
};

function computePresetDpr(preset) {
  const ndpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
  if (preset === 'smooth') return 0.75;
  if (preset === 'standard') {
    return ndpr >= 1.5 ? +Math.min(1.4, ndpr * 0.65).toFixed(2) : 1.0;
  }
  if (preset === 'high') {
    return ndpr >= 1.5 ? +Math.min(2.0, ndpr * 0.85).toFixed(2) : 1.25;
  }
  // native（原生高分屏拉满，1× 普通屏提供 1.5× 超采样抗锯齿以拉开真实画质差异）
  return ndpr >= 1.5 ? +ndpr.toFixed(2) : 1.5;
}

let quality = isTouch() ? 'low' : 'high';
let resolutionPreset = 'high';
try {
  const savedQ = localStorage.getItem(QUALITY_KEY);
  if (savedQ === 'low' || savedQ === 'high') quality = savedQ;
  const savedRes = localStorage.getItem(RES_PRESET_KEY);
  if (savedRes && RES_PRESETS[savedRes]) resolutionPreset = savedRes;
} catch {}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 460);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

function getTargetDpr() {
  return computePresetDpr(resolutionPreset);
}
let currentDpr = getTargetDpr();
let targetDpr = currentDpr;
renderer.setPixelRatio(currentDpr);
renderer.setSize(innerWidth, innerHeight);
$('game').appendChild(renderer.domElement);

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  clearAllInputs(true);
  if (state === 'playing') pause();
  notify('图形上下文暂时回收，正在自动恢复...', true);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  resize();
  eventManager?.warmUp?.(renderer, camera);
  notify('图形渲染已恢复', true);
});

// 全局状态
let selectedMapId = 'akina';
let selectedCarId = 'ae86';
let mode = 'timeattack'; // 'timeattack' | 'race' | 'record_ai'
let totalLaps = 3;
let aiCount = 2;
let aiDifficulty = 'pro'; // 'rookie' | 'pro' | 'ace'（车神自动绑定本图亲录跑圈基准）
let aiRecFrames = [];
let aiRecTimer = 0;
let lastRecordedEntry = null;
let state = 'menu';
let last = performance.now();
let elapsed = 0;
let finishTimer = 0;
let introTimer = 0;
let splashCooldown = 0;
let signalCooldown = 0;

// 闭环多圈状态
let currentLap = 1;
let lapStartTime = 0;
let lapTimes = [];
let bestLapTime = 0;
let sectorMask = 0; // bitmask: bit0(25%), bit1(50%), bit2(75%)
let totalS = 0;
let prevTotalS = 0;

// 世界 / 雨 / 特效 / 最优轨迹线 / 音频
let world = createWorld(scene, renderer, selectedMapId, quality);
const rain = createRain(scene, camera);
rain.setQuality(quality);
const effects = createEffects(scene);
effects.setQuality(quality);
const ghostLine = createGhostLine(scene);
const beatGates = createBeatGates(scene);
const ghostMesh = createHologramGhostMesh(scene);
const eventManager = createEventManager(scene);
eventManager.warmUp(renderer, camera);
const audio = new AudioEngine();
let rhythmMode = false;
let overdriveTimer = 0;
let beatFovPunch = 0;
let beatJudgeTimer = 0;
let wasDriftingPrev = false;
let beatJudgeCooldown = 0;
let activeGhost = readGhostFromUrl();
let lastGhostCode = '';
let currentLapFrames = [];
let bestLapFrames = [];
let ghostRecTimer = 0;
try {
  const urlParams = new URLSearchParams(location.search);
  const urlMap = activeGhost?.map || urlParams.get('map');
  const urlCar = activeGhost?.car || urlParams.get('car');
  if (urlMap && MAPS[urlMap]) {
    selectedMapId = urlMap;
    setActiveMap(selectedMapId);
    world.dispose();
    world = createWorld(scene, renderer, selectedMapId, quality);
  }
  if (urlCar && CARS.some((c) => c.id === urlCar)) {
    selectedCarId = urlCar;
  }
} catch {}

// 同步 URL 传入的地图与车型初始芯片高亮
document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b.dataset.map === selectedMapId));
document.querySelectorAll('.car-chip').forEach((b) => b.classList.toggle('selected', b.dataset.car === selectedCarId));

// 玩家车装配
const playerCar = createCarRig(scene, { isAi: false });
audio.setCarProfile(getCarSpec(selectedCarId).audioProfile);
loadCarPrototype(selectedCarId).then((proto) => {
  if (selectedCarId === proto.userData.carId) {
    playerCar.applyLoadedModel(proto, getCarSpec(selectedCarId));
  }
}).catch(() => {});

// AI 车手数组
let aiRacers = [];
function clearAiRacers() {
  for (const ai of aiRacers) ai.rig.dispose();
  aiRacers = [];
}

function spawnAiRacers() {
  clearAiRacers();
  if (mode !== 'race') return;
  const trackLen = getTrackLength();
  const pool = AI_LIGHT_POOL.filter((id) => id !== selectedCarId);
  const tints = [0x5ed4ff, 0xff7096, 0xffcb68];

  // 「车神」难度直接以玩家本图亲录跑圈为核心基准（优先指定基准/最快圈），无亲录则优雅回退默认高水平车神 AI
  const isAce = aiDifficulty === 'ace';
  const allRecorded = isAce ? getRecordedAiList(selectedMapId) : [];
  const primaryRec = isAce ? getPreferredRecordedAi(selectedMapId) : null;
  const orderedRecs = primaryRec
    ? [primaryRec, ...allRecorded.filter((r) => r.id !== primaryRec.id)]
    : [];

  // 多台车神 AI 基于同一亲录基准时的自然错位与微弱 pace 差异（绝不叠影、绝不橡皮筋作弊）
  const aceSlotProfiles = [
    { paceBase: 1.0, paceWaveAmp: 0.0, laneShift: 0.0, phaseOffset: 0.1, labelSuffix: '' },
    { paceBase: 0.988, paceWaveAmp: 0.0055, laneShift: -1.25, phaseOffset: 0.36, labelSuffix: ' #2' },
    { paceBase: 0.976, paceWaveAmp: 0.0065, laneShift: 1.25, phaseOffset: 0.62, labelSuffix: ' #3' },
  ];

  for (let i = 0; i < aiCount; i++) {
    const rec = isAce && primaryRec ? (orderedRecs[i] || primaryRec) : null;
    const isReusedRec = !!(rec && i > 0 && !orderedRecs[i]);
    const prof = aceSlotProfiles[i] || aceSlotProfiles[0];
    // 复用同一条亲录基准时，给第 2/3 台车神搭配不同外观车型增加辨识度，同时忠实复刻亲录跑法
    const cid = rec
      ? (isReusedRec ? (pool[(i - 1) % pool.length] || rec.carId) : rec.carId)
      : (pool[i % pool.length] || 'ae86');
    const spec = getCarSpec(cid);
    const rig = createCarRig(scene, { isAi: true, aiTint: tints[i % tints.length] });
    const initSample = rec ? sampleRecordedAi(rec, prof.phaseOffset, trackLen, 1.0) : null;
    const startTotalS = initSample ? initSample.totalS : (8 + i * 9);
    const startS = wrapS(startTotalS, trackLen);
    const rh0 = roadAt(startS).roadHalf;
    const startOff = initSample
      ? THREE.MathUtils.clamp(initSample.offset + prof.laneShift, -(rh0 - 1.65), rh0 - 1.65)
      : ((i % 2 === 0 ? 1 : -1) * 2.1);
    const ai = {
      id: i,
      carId: cid,
      name: rec ? `★${rec.name}${isReusedRec ? prof.labelSuffix : ''}` : spec.shortName,
      recorded: rec,
      recTime: rec ? prof.phaseOffset : 0,
      paceBase: rec ? prof.paceBase : 1.0,
      paceWaveAmp: rec ? prof.paceWaveAmp : 0,
      paceWavePhase: i * 1.45,
      laneShiftBase: rec ? prof.laneShift : 0,
      startPhaseOffset: rec ? prof.phaseOffset : 0,
      rig,
      totalS: startTotalS,
      s: startS,
      lap: 1,
      offset: startOff,
      targetOffset: startOff,
      speed: initSample ? initSample.speed : 72,
      yaw: initSample ? initSample.yaw : roadAt(startS).heading,
      lateral: 0,
      history: [],
      trailClock: 0,
      skill: 0.98 + i * 0.035,
      boostEnergy: 0.72 + i * 0.08,
      boosting: false,
      boostCooldown: 0,
      finished: false,
      finishTime: 0,
      wasAhead: true,
      overtakeCooldown: 0,
    };
    aiRacers.push(ai);
    loadCarPrototype(cid).then((proto) => {
      if (aiRacers.includes(ai)) ai.rig.applyLoadedModel(proto, spec);
    }).catch(() => {});
  }
}

// 本地存档（按地图存储最佳单圈、总成绩与单圈最优轨迹点）
const SAVE_KEY = 'akina01_v3_circuit_records';
function loadRecords() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    akina: { bestScore: 0, bestLap: 0, line: [] },
    shibuya: { bestScore: 0, bestLap: 0, line: [] },
  };
}
function saveRecords(rec) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(rec)); } catch {}
}
let records = loadRecords();
let currentLapTrace = [];
let traceTimer = 0;

function fmtLapTime(sec) {
  if (!sec || sec <= 0 || !Number.isFinite(sec)) return '--:--.--';
  const m = Math.floor(sec / 60);
  const sPart = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(sPart).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function triggerJelly(el) {
  if (!el || reduceMotion) return;
  el.classList.remove('jelly-pop');
  void el.offsetWidth;
  el.classList.add('jelly-pop');
}

function setOverlayOpen(el, open) {
  if (!el) return;
  el.classList.toggle('is-open', !!open);
  el.setAttribute('aria-hidden', open ? 'false' : 'true');
}

let activeDrawer = null;
let quickConfigOpen = false;
let garageExpanded = false;
let launchTimer = null;

function setGarageExpanded(open) {
  garageExpanded = !!open;
  $('upgradeCollapsible')?.classList.toggle('is-open', garageExpanded);
  const btn = $('toggleGarageDetails');
  if (btn) {
    btn.setAttribute('aria-expanded', garageExpanded ? 'true' : 'false');
    btn.textContent = garageExpanded ? '收起 ▴' : '改装 ▾';
  }
}

function toggleQuickConfig(forceState = null) {
  const next = forceState === null ? !quickConfigOpen : !!forceState;
  quickConfigOpen = next;
  const pop = $('quickConfigPop');
  if (pop) {
    pop.classList.toggle('is-open', quickConfigOpen);
    pop.setAttribute('aria-hidden', quickConfigOpen ? 'false' : 'true');
  }
  const editBtn = $('pillEdit');
  if (editBtn) {
    editBtn.setAttribute('aria-expanded', quickConfigOpen ? 'true' : 'false');
    editBtn.textContent = quickConfigOpen ? '完成 ▴' : '切换 ▾';
  }
}

function openDrawer(name) {
  clearAllInputs(false);
  toggleQuickConfig(false);
  activeDrawer = name;
  const backdrop = $('drawerBackdrop');
  setOverlayOpen(backdrop, true);
  setOverlayOpen($('settingsDrawer'), name === 'settings');
  setOverlayOpen($('recorderDrawer'), name === 'recorder');
  if (name === 'recorder') syncRecordedAiUI();
  if (name === 'settings') {
    syncGhostUI();
    syncResolutionUI();
  }
  syncOrientationUI();
}

function closeDrawers() {
  activeDrawer = null;
  setOverlayOpen($('drawerBackdrop'), false);
  setOverlayOpen($('settingsDrawer'), false);
  setOverlayOpen($('recorderDrawer'), false);
  syncOrientationUI();
}

function syncGhostUI() {
  const statusEl = $('ghostStatusText');
  const clearBtn = $('clearGhostBtn');
  if (statusEl) {
    statusEl.textContent = activeGhost
      ? `已载入残影：${(activeGhost.car || 'AE86').toUpperCase()} · ${MAPS[activeGhost.map]?.name || activeGhost.map} (${fmtLapTime(activeGhost.time)})`
      : '尚未载入外部残影挑战码';
  }
  clearBtn?.classList.toggle('hidden', !activeGhost);
}

function syncSummaryBar() {
  const mapName = getActiveMap().name;
  const modeText = mode === 'race' ? '人机对战' : mode === 'record_ai' ? '录制 AI' : '限时刷圈';
  const diffText = aiDifficulty === 'ace' ? '车神 ★' : aiDifficulty === 'rookie' ? '新秀' : '老手';
  if ($('pillMap')) $('pillMap').textContent = mapName;
  if ($('pillMode')) $('pillMode').textContent = modeText;
  const lapsPill = $('pillLaps');
  if (lapsPill) {
    lapsPill.classList.toggle('hidden', mode === 'record_ai');
    lapsPill.textContent = `${totalLaps} 圈`;
  }
  const aiPill = $('pillAi');
  if (aiPill) {
    aiPill.classList.toggle('hidden', mode !== 'race');
    aiPill.textContent = `${aiCount} AI · ${diffText}`;
    aiPill.classList.toggle('is-ace', aiDifficulty === 'ace');
  }
  const pref = getPreferredRecordedAi(selectedMapId);
  const aceHint = $('aceStatusHint');
  const aceText = $('aceStatusText');
  if (aceHint && aceText) {
    const showAceHint = mode === 'race' && aiDifficulty === 'ace';
    aceHint.classList.toggle('hidden', !showAceHint);
    aceHint.classList.toggle('is-fallback', !pref);
    aceText.textContent = pref
      ? `★ 车神基准：${pref.name} · ${fmtLapTime(pref.lapTime)}`
      : '当前无亲录数据，使用默认车神';
  }
}

function refreshMenuMeta() {
  const rec = records[selectedMapId] || { bestScore: 0, bestLap: 0 };
  const pbEl = $('pbSummary');
  if (pbEl) {
    pbEl.textContent = rec.bestLap > 0 ? `BEST ${fmtLapTime(rec.bestLap)}` : 'BEST —';
  }
  const spec = getCarSpec(selectedCarId);
  const stats = getUpgradedCarStats(spec);
  if ($('carTitle')) $('carTitle').textContent = spec.name;
  if ($('carTag')) $('carTag').textContent = spec.tag;
  if ($('statSpeed')) $('statSpeed').style.width = `${stats.speed}%`;
  if ($('statDrift')) $('statDrift').style.width = `${stats.drift}%`;
  if ($('statGrip')) $('statGrip').style.width = `${stats.grip}%`;
  if ($('statBoost')) $('statBoost').style.width = `${stats.boost}%`;
  renderUpgradePanel();
  syncRecordedAiUI();
  syncGhostUI();
}

function syncRecordedAiUI() {
  const list = getRecordedAiList(selectedMapId);
  const pref = getPreferredRecordedAi(selectedMapId);
  const prefId = getPreferredRecordedAiId(selectedMapId);
  const mapName = getActiveMap().name;

  const badge = $('recCountBadge');
  if (badge) badge.textContent = String(list.length);
  $('openRecorderBtn')?.classList.toggle('has-data', list.length > 0);
  if ($('recDrawerMapBadge')) $('recDrawerMapBadge').textContent = mapName;

  const banner = $('recAceBanner');
  const bannerText = $('recAceBannerText');
  if (banner && bannerText) {
    banner.classList.toggle('is-fallback', !pref);
    bannerText.textContent = pref
      ? `「车神」将直接贴合 ★ ${pref.name}（${fmtLapTime(pref.lapTime)}）的走线、刹车与氮气节奏并跑；多台车神自动做自然错位防叠影。`
      : '当前无亲录数据，使用默认车神。点击下方按钮跑 1 圈即可录成你的专属车神 AI。';
  }

  const slotsEl = $('recordedAiSlots');
  if (slotsEl) {
    if (!list.length) {
      slotsEl.innerHTML = `<div class="rec-empty-tip">${mapName} 暂无亲录跑圈<br/>点击上方「开始录制本图 1 圈 AI」或导入 JSON</div>`;
    } else {
      slotsEl.innerHTML = list.map((item) => {
        const isPref = item.id === prefId;
        const spec = getCarSpec(item.carId);
        return `<div class="rec-slot-card${isPref ? ' is-active' : ''}">
          <button type="button" class="rec-slot-main" data-pin-rec="${item.id}" title="设为车神基准">
            <div class="rec-slot-top">
              <b>${item.name}</b>
              ${isPref ? '<span class="rec-ace-tag">★ 车神基准</span>' : ''}
            </div>
            <div class="rec-slot-sub">${spec.shortName} · 单圈 ${fmtLapTime(item.lapTime)} · ${item.frames?.length || 0} 采样点</div>
          </button>
          <button type="button" class="rec-del-btn jelly-btn" data-del-rec="${item.id}" title="删除此条">×</button>
        </div>`;
      }).join('');

      slotsEl.querySelectorAll('[data-pin-rec]').forEach((pinBtn) => {
        pinBtn.addEventListener('click', () => {
          setPreferredRecordedAi(selectedMapId, pinBtn.dataset.pinRec);
          syncRecordedAiUI();
          triggerJelly(pinBtn.closest('.rec-slot-card'));
          notify('已设为「车神」AI 核心基准', true);
        });
      });
      slotsEl.querySelectorAll('[data-del-rec]').forEach((delBtn) => {
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteRecordedAi(selectedMapId, delBtn.dataset.delRec);
          syncRecordedAiUI();
          notify('已删除该条亲录 AI 数据', true);
        });
      });
    }
  }

  syncSummaryBar();
  const startBtn = $('start');
  if (startBtn) {
    startBtn.innerHTML = mode === 'record_ai'
      ? '开始录制 AI <span>REC 1 LAP ↗</span>'
      : '点火出发 <span>START ↗</span>';
  }
}

function renderUpgradePanel() {
  const credits = getCredits();
  const upg = getCarUpgrades(selectedCarId);
  const badge = $('creditsBadge');
  if (badge) badge.textContent = `¥ ${credits.toLocaleString()} CR`;
  const totalLv = upg.engine + upg.handling + upg.drift + upg.nitro;
  const sumEl = $('upgradeSummary');
  if (sumEl) sumEl.textContent = `LV ${totalLv} / ${MAX_UPGRADE_LEVEL * UPGRADE_DEFS.length}`;

  const wrap = $('upgradeRows');
  if (!wrap) return;
  wrap.innerHTML = UPGRADE_DEFS.map((def) => {
    const lv = upg[def.key] || 0;
    const isMax = lv >= MAX_UPGRADE_LEVEL;
    const cost = getUpgradeCost(lv);
    const canBuy = !isMax && credits >= cost;
    const pips = Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    return `<div class="upg-row" title="${def.desc}"><span class="upg-name">${def.label}</span><div class="upg-pips">${pips}</div><button class="upg-btn jelly-btn" data-upg="${def.key}" ${canBuy ? '' : 'disabled'}>${isMax ? 'MAX' : `¥${cost}`}</button></div>`;
  }).join('');

  wrap.querySelectorAll('[data-upg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.upg;
      const res = buyUpgrade(selectedCarId, key);
      if (res.ok) {
        audio.start();
        audio.playEventSfx('upgrade');
        const def = UPGRADE_DEFS.find((d) => d.key === key);
        refreshMenuMeta();
        notify(`UPGRADE  //  ${getCarSpec(selectedCarId).shortName} ${def?.label || key} Lv.${res.level}`, true);
      } else if (res.reason === 'funds') {
        notify(`金币不足  //  还差 ¥${res.cost - res.credits} CR`, true);
      }
    });
  });
}

// 输入与车辆物理状态（多点触控按 pointerId 独立追踪，杜绝双指串键或卡键）
const keys = new Set();
const touch = new Set();
const activeTouchPointers = new Map(); // pointerId -> { kind: 'steer'|'btn', control: string, btn: HTMLElement|null }
let rotateHintDismissed = false;
let lastLayoutLandscape = innerWidth > innerHeight;
let hudAccum = 0;
let minimapStaticCanvas = null;
let minimapStaticKey = '';
let minimapTransform = null;
let autoGas = isTouch();
let autoGasUserToggled = false;
let s = 0;
let offset = 0;
let speed = 64;
let yaw = roadAt(0).heading;
let velHeading = roadAt(0).heading;
let lateral = 0;
let slipAngleDeg = 0;
let steering = 0;
let boostEnergy = 1;
let score = 0;
let bestCombo = 0;
let combo = 0;
let multiplier = 1;
let comboHold = 0;
let collisionCooldown = 0;
let scrapeSparkTimer = 0;
let skidTimer = 0;
let flameTime = 0;
let trauma = 0;
let lastNotice = 0;
let lastGear = 1;
let rpmNorm = 0.28;
let isDrifting = false;
let isGutter = false;
let isScraping = false;
let isBoosting = false;
let isSlipstream = false;
let inTunnelNow = false;
let racingLineOn = true;
let steerMode = 'arcade'; // 'arcade' 轻盈街机 | 'manual' 硬核手动
let shockTimer = 0;
let runCredits = 0;
let activeEventBanner = null;
let touchSteerHold = 0;
let wasBoostingPrev = false;
let nitroLockoutTimer = 0;
let nitroEmptyFlashTimer = 0;
let nitroKickTimer = 0;
let nitroEmptyClickCooldown = 0;
let nitroEmptyCount = 0;
// 二阶弹簧-阻尼悬架物理状态（模拟真实车身侧倾、重刹点头、氮气坐尾与路面颗粒颠簸）
let suspRoll = 0;
let suspRollVel = 0;
let suspPitch = 0;
let suspPitchVel = 0;
let suspHeave = 0;
let suspHeaveVel = 0;
let prevSpeed = 64;
let roadBumpPhase = 0;
let apexHits = 0;
let padHits = 0;
let overtakes = 0;
const apexCooldowns = new Map();
const padCooldowns = new Map();
let lastDriftDir = 0;
let lastDriftEndTime = -10;
let transitionCooldown = 0;
let driftDuration = 0;
let driftCharge = 0; // 连续漂移蓄能 [0..1]，收漂出弯触发涡轮爆发
let turboBurstTimer = 0;
let turboBurstPower = 0;
let turboFovPunch = 0;
let wallHitCooldown = 0;
let playerRank = 1;
let blindAttack = false;
let gimmickEnabled = true;
let gimmickVal = 100;
let gimmickCooldown = 0;
let turboVentTimer = 0;

// 相机偏好 & 减弱震动持久化
const CAM_MODES = ['far', 'near', 'hood'];
const CAM_LABELS = { far: '追尾远视角', near: '追尾近视角', hood: '引擎盖视角' };
let camMode = 'far';
let reduceMotion = false;
try {
  const savedCam = localStorage.getItem('akina01_cam');
  if (CAM_MODES.includes(savedCam)) camMode = savedCam;
  reduceMotion = localStorage.getItem('akina01_reduce_motion') === '1';
} catch {}

// 固定物理步长累加器
const FIXED_DT = 1 / 120;
let physAccum = 0;
let prevOffset = 0;
let prevYaw = 0;
let camHeading = 0;

// 性能统计与 F3
let frameAccum = 0;
let frameSamples = 0;
let fps = 60;
let dprCooldown = 0;
let perfHudVisible = false;
let perfHudTimer = 0;

// 相机复用对象
const desiredCamera = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const tangentDir = new THREE.Vector3();
const sparkOrigin = new THREE.Vector3();
const wheelPos = new THREE.Vector3();
const wheelVel = new THREE.Vector3();
let camRoll = 0;
let camReady = false;

const canvas = $('minimap');
const ctx = canvas.getContext('2d');
const tailHistory = [];
let trailClock = 0;

const GEAR_MAX = [38, 72, 112, 156, 215];
function computeGearRpm(spd) {
  let g = 1;
  for (let i = 0; i < GEAR_MAX.length; i++) {
    if (spd < GEAR_MAX[i] || i === GEAR_MAX.length - 1) { g = i + 1; break; }
  }
  const prev = g === 1 ? 0 : GEAR_MAX[g - 2] * 0.72;
  const max = GEAR_MAX[g - 1];
  return { gear: g, rpm: THREE.MathUtils.clamp((spd - prev) / (max - prev), 0.14, 1) };
}

function wrapAngle(a) {
  return THREE.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI;
}

function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

function addTrauma(amount) {
  trauma = Math.min(1, trauma + amount);
}

function syncTouchControls() {
  const autoBtn = $('autoGasBtn');
  if (autoBtn) {
    autoBtn.textContent = autoGas ? 'AUTO: ON' : 'AUTO: OFF';
    autoBtn.classList.toggle('active', autoGas);
  }
  const mainBtn = $('touchMainBtn');
  if (mainBtn) {
    // 切换 AUTO 时若正按着主辅键，先从活跃指针移除，防止旧 control 残留卡键
    for (const [pid, rec] of activeTouchPointers) {
      if (rec.btn === mainBtn) activeTouchPointers.delete(pid);
    }
    if (autoGas) {
      mainBtn.dataset.control = 'slow';
      mainBtn.textContent = 'BRAKE';
      mainBtn.classList.add('is-brake');
    } else {
      mainBtn.dataset.control = 'gas';
      mainBtn.textContent = 'GO';
      mainBtn.classList.remove('is-brake');
    }
    syncTouchFromPointers();
  }
}

function syncTouchFromPointers() {
  touch.clear();
  for (const rec of activeTouchPointers.values()) {
    if (rec.control) touch.add(rec.control);
  }
  document.querySelectorAll('#touch [data-control]').forEach((btn) => {
    const ctl = btn.dataset.control;
    btn.classList.toggle('pressed', !!ctl && touch.has(ctl));
  });
}

function clearAllInputs(resetSteer = false) {
  keys.clear();
  activeTouchPointers.clear();
  touch.clear();
  activeSteerPointerId = null;
  touchSteerHold = 0;
  if (resetSteer) steering = 0;
  document.querySelectorAll('#touch .pressed').forEach((el) => el.classList.remove('pressed'));
}

const isEmbeddedInParent = (() => {
  try { return window.parent && window.parent !== window; } catch { return false; }
})();
let parentImmersiveFs = false;

function getFullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.webkitCurrentFullScreenElement ||
    null
  );
}

function isFullscreenActive() {
  return parentImmersiveFs || !!getFullscreenElement();
}

function syncFullscreenUI() {
  const isFs = isFullscreenActive();
  const menuLbl = $('menuFullscreenLabel');
  if (menuLbl) menuLbl.textContent = isFs ? '✕ 退出全屏' : '⛶ 全屏';
  const hudBtn = $('fullscreenBtn');
  if (hudBtn) {
    hudBtn.textContent = isFs ? '✕' : '⛶';
    hudBtn.title = isFs ? '退出网页全屏' : '进入网页全屏';
  }
}

window.addEventListener('message', (e) => {
  if (!e?.data || e.data.type !== 'nr:fullscreen-state') return;
  parentImmersiveFs = Boolean(e.data.active);
  syncFullscreenUI();
  syncOrientationUI();
  setTimeout(resize, 60);
});

async function tryLockLandscape() {
  if (!isTouch()) return false;
  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      await screen.orientation.lock('landscape');
      return true;
    }
  } catch {}
  return false;
}

async function toggleFullscreen(wantLandscape = false) {
  clearAllInputs(true);
  const root = document.documentElement;
  if (isFullscreenActive()) {
    if (getFullscreenElement()) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } catch {}
    }
    if (parentImmersiveFs && isEmbeddedInParent) {
      try { window.parent.postMessage({ type: 'nr:exit-immersive' }, '*'); } catch {}
    }
    try { screen.orientation?.unlock?.(); } catch {}
    syncFullscreenUI();
    notify('已退出网页全屏', true);
    return;
  }
  let entered = false;
  try {
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await root.requestFullscreen();
      }
      entered = true;
    } else if (typeof root.webkitRequestFullscreen === 'function') {
      root.webkitRequestFullscreen();
      entered = true;
    }
  } catch {}
  if (entered) {
    if (wantLandscape || isTouch()) {
      const locked = await tryLockLandscape();
      if (locked) rotateHintDismissed = true;
    }
    syncFullscreenUI();
    syncOrientationUI();
    notify('已进入网页全屏', true);
  } else if (isEmbeddedInParent) {
    // 兼容 iPhone Safari / Edge 等禁用原生 Fullscreen API 的浏览器：通知站内壳切入页内全屏铺满
    try { window.parent.postMessage({ type: 'nr:enter-immersive' }, '*'); } catch {}
    rotateHintDismissed = true;
    syncOrientationUI();
    notify('已切入页内全屏 · 横持手机或点右上「横屏」畅玩', true);
  } else {
    window.scrollTo(0, 1);
    if (wantLandscape) await tryLockLandscape();
    notify('当前浏览器限制网页全屏，请横持手机或添加到主屏幕畅玩', true);
  }
}

function syncOrientationUI() {
  const land = isMobileLandscape();
  const port = isMobilePortrait();
  document.body.classList.toggle('is-mobile-landscape', land);
  document.body.classList.toggle('is-mobile-portrait', port);
  const banner = $('rotateHintBanner');
  if (banner) {
    // 仅在竖屏主菜单提示横屏，驾驶中彻底隐藏避免遮挡左上计时与右上小地图
    const shouldShow = port && !rotateHintDismissed && !activeDrawer && state === 'menu';
    banner.classList.toggle('hidden', !shouldShow);
  }
}

function syncResolutionUI() {
  const meta = $('resMetaText');
  const info = RES_PRESETS[resolutionPreset] || RES_PRESETS.high;
  const rw = renderer.domElement.width || Math.round(innerWidth * currentDpr);
  const rh = renderer.domElement.height || Math.round(innerHeight * currentDpr);
  if (meta) {
    meta.textContent = `${info.label} · ${rw}×${rh} (${currentDpr.toFixed(2)}×)`;
  }
  document.querySelectorAll('[data-res]').forEach((b) => {
    b.classList.toggle('selected', b.dataset.res === resolutionPreset);
  });
}

function setResolutionPreset(preset, { silent = false } = {}) {
  if (!RES_PRESETS[preset]) return;
  resolutionPreset = preset;
  try { localStorage.setItem(RES_PRESET_KEY, resolutionPreset); } catch {}
  targetDpr = getTargetDpr();
  currentDpr = targetDpr;
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(innerWidth, innerHeight);
  syncResolutionUI();
  document.querySelectorAll('[data-res]').forEach((b) => {
    const active = b.dataset.res === resolutionPreset;
    b.classList.toggle('selected', active);
    if (active && !silent) triggerJelly(b);
  });
  if (!silent) {
    const rw = renderer.domElement.width;
    const rh = renderer.domElement.height;
    notify(`分辨率：${RES_PRESETS[preset].label} (${rw}×${rh} · ${currentDpr.toFixed(2)}×)`, true);
  }
}

function rebuildWorld() {
  if (world) world.dispose();
  world = createWorld(scene, renderer, selectedMapId, quality);
  rain.setQuality(quality);
  effects.setQuality(quality);
  effects.clearSkids();
  const rec = records[selectedMapId];
  ghostLine.setPoints(mode === 'timeattack' && rec?.line?.length ? rec.line : null);
  world.setRacingLineVisible?.(racingLineOn);
  beatGates.rebuild(selectedMapId);
  beatGates.setVisible(rhythmMode);
  totalS = 0;
  prevTotalS = 0;
  s = 0;
  offset = 0;
  yaw = roadAt(s).heading;
  velHeading = yaw;
  refreshMenuMeta();
}

function switchCar(carId) {
  selectedCarId = carId;
  const spec = getCarSpec(carId);
  audio.setCarProfile(spec.audioProfile);
  document.querySelectorAll('.car-chip').forEach((el) => {
    const active = el.dataset.car === carId;
    el.classList.toggle('selected', active);
    if (active) triggerJelly(el);
  });
  triggerJelly($('carInfoCard'));
  refreshMenuMeta();
  if ($('carLoading')) $('carLoading').classList.remove('hidden');
  loadCarPrototype(carId)
    .then((proto) => {
      if (selectedCarId === carId) {
        playerCar.applyLoadedModel(proto, spec);
      }
      if ($('carLoading')) $('carLoading').classList.add('hidden');
    })
    .catch(() => {
      if ($('carLoading')) $('carLoading').classList.add('hidden');
    });
}

function setQuality(q) {
  quality = q === 'low' ? 'low' : 'high';
  try { localStorage.setItem(QUALITY_KEY, quality); } catch {}
  world.setQuality(quality);
  rain.setQuality(quality);
  effects.setQuality(quality);
  document.querySelectorAll('[data-quality]').forEach((b) => {
    const active = b.dataset.quality === quality;
    b.classList.toggle('selected', active);
    if (active) triggerJelly(b);
  });
  syncResolutionUI();
}

function toggleHeadlights() {
  blindAttack = !blindAttack;
  playerCar.setHeadlightsOn(!blindAttack, !blindAttack);
  audio.playLightFlash(!blindAttack);
  const lb = $('lightBtn');
  if (lb) {
    lb.textContent = blindAttack ? 'BLIND' : 'LIGHT';
    lb.classList.toggle('active', !blindAttack);
  }
  if (!blindAttack) {
    const fl = $('flashFx');
    if (fl) {
      fl.classList.add('active');
      requestAnimationFrame(() => requestAnimationFrame(() => fl.classList.remove('active')));
    }
    notify('LIGHTS ON  //  闪爆复明', true);
  } else {
    notify('BLIND ATTACK  //  关灯盲跑 +10% 极速', true);
  }
}

function reset() {
  tailHistory.length = 0;
  trailClock = 0;
  currentLapTrace = [];
  traceTimer = 0;
  currentLapFrames = [];
  bestLapFrames = [];
  ghostRecTimer = 0;
  ghostMesh.visible = false;
  effects.clearSkids();

  totalS = 0;
  prevTotalS = 0;
  s = 0;
  currentLap = 1;
  lapStartTime = 0;
  lapTimes = [];
  bestLapTime = 0;
  sectorMask = 0;

  offset = mode === 'race' ? -2.2 : 0;
  prevOffset = offset;
  speed = 64;
  yaw = roadAt(s).heading;
  velHeading = yaw;
  prevYaw = yaw;
  camHeading = yaw;
  lateral = 0;
  slipAngleDeg = 0;
  steering = 0;
  boostEnergy = 1;
  score = 0;
  bestCombo = 0;
  combo = 0;
  multiplier = 1;
  comboHold = 0;
  collisionCooldown = 0;
  scrapeSparkTimer = 0;
  skidTimer = 0;
  flameTime = 0;
  trauma = 0;
  camRoll = 0;
  elapsed = 0;
  finishTimer = 0;
  introTimer = 0;
  splashCooldown = 0;
  signalCooldown = 0;
  lastGear = 1;
  rpmNorm = 0.28;
  isDrifting = false;
  isGutter = false;
  isScraping = false;
  isBoosting = false;
  isSlipstream = false;
  inTunnelNow = false;
  apexHits = 0;
  padHits = 0;
  overtakes = 0;
  shockTimer = 0;
  runCredits = 0;
  activeEventBanner = null;
  touchSteerHold = 0;
  wasBoostingPrev = false;
  nitroLockoutTimer = 0;
  nitroEmptyFlashTimer = 0;
  nitroKickTimer = 0;
  nitroEmptyClickCooldown = 0;
  nitroEmptyCount = 0;
  suspRoll = 0;
  suspRollVel = 0;
  suspPitch = 0;
  suspPitchVel = 0;
  suspHeave = 0;
  suspHeaveVel = 0;
  prevSpeed = 64;
  roadBumpPhase = 0;
  aiRecFrames = [];
  aiRecTimer = 0;
  lastRecordedEntry = null;
  apexCooldowns.clear();
  padCooldowns.clear();
  eventManager.reset(selectedMapId);
  $('eventAlert')?.classList.remove('show');
  world.setRacingLineVisible?.(racingLineOn);
  lastDriftDir = 0;
  lastDriftEndTime = -10;
  transitionCooldown = 0;
  driftDuration = 0;
  driftCharge = 0;
  turboBurstTimer = 0;
  turboBurstPower = 0;
  turboFovPunch = 0;
  wallHitCooldown = 0;
  playerRank = 1;
  blindAttack = false;
  overdriveTimer = 0;
  wasDriftingPrev = false;
  beatJudgeCooldown = 0;
  beatGates.setVisible(rhythmMode);
  $('beatStrip')?.classList.toggle('hidden', !rhythmMode);
  gimmickVal = getCarSpec(selectedCarId).isEv || selectedCarId === 'ae86' || selectedCarId === 'maybach' ? 100 : 28;
  gimmickCooldown = 0;
  turboVentTimer = 0;
  playerCar.setHeadlightsOn(true, false);
  const lb = $('lightBtn');
  if (lb) { lb.textContent = 'LIGHT'; lb.classList.add('active'); }
  audio.lastGear = 1;
  audio.lastGas = 0;
  audio.boostPressure = 0;

  const p = roadAt(s);
  playerCar.root.position.set(p.x + p.rightX * offset, p.y + 0.015, p.z + p.rightZ * offset);
  playerCar.root.rotation.y = yaw;
  playerCar.shell.rotation.set(0, 0, 0);
  playerCar.shell.position.y = 0;
  playerCar.flame.visible = false;
  playerCar.setLightState({ brake: false, drift: false, boost: false }, 0.016);
  playerCar.updateTrails(tailHistory, { visible: false });
  $('timer')?.classList.remove('urgent');

  const rec = records[selectedMapId];
  ghostLine.setPoints(mode === 'timeattack' && rec?.line?.length ? rec.line : null);
  beatGates.rebuild(selectedMapId);
  beatGates.setVisible(rhythmMode);
  spawnAiRacers();
  syncTouchControls();
  updateHUD(0, 2, false);
}

function start() {
  if (launchTimer) { clearTimeout(launchTimer); launchTimer = null; }
  clearAllInputs(true);
  closeDrawers();
  toggleQuickConfig(false);
  $('menu')?.classList.remove('menu-launching');
  reset();
  state = 'playing';
  introTimer = reduceMotion ? 0 : 0.95;
  setOverlayOpen($('menu'), false);
  setOverlayOpen($('result'), false);
  setOverlayOpen($('pauseScreen'), false);
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch());
  syncOrientationUI();
  syncFullscreenUI();
  const mapName = getActiveMap().name;
  const hasAceRec = aiDifficulty === 'ace' && !!getPreferredRecordedAi(selectedMapId);
  const diffLabel = aiDifficulty === 'ace' ? (hasAceRec ? '车神·亲录' : '车神') : aiDifficulty === 'rookie' ? '新秀' : '老手';
  $('modeLabel').textContent = mode === 'record_ai'
    ? `${mapName} · REC AI (1 LAP)`
    : mode === 'race'
      ? `${mapName} · VS ${aiCount} AI (${diffLabel})`
      : `${mapName} · TIME ATTACK`;
  $('rankBadge')?.classList.toggle('hidden', mode !== 'race');
  $('recHudBadge')?.classList.toggle('hidden', mode !== 'record_ai');
  audio.start();
  audio.setMenuAmbient(false);
  audio.startBgm(false);
  syncBgmUI();
  last = performance.now();
}

/** 从主菜单点火出发：按钮果冻回弹 + 菜单四向弹性退场 + 3D 镜头同步推进切入赛道 */
function launchFromMenu() {
  if (isTouch() && getFullscreenElement()) tryLockLandscape();
  if (state !== 'menu') { start(); return; }
  closeDrawers();
  toggleQuickConfig(false);
  if (reduceMotion) { start(); return; }
  if (launchTimer) return;
  audio.start();
  $('menu')?.classList.add('menu-launching');
  launchTimer = setTimeout(() => {
    launchTimer = null;
    start();
  }, 190);
}

function returnToMenu() {
  if (launchTimer) { clearTimeout(launchTimer); launchTimer = null; }
  clearAllInputs(true);
  state = 'menu';
  clearAiRacers();
  closeDrawers();
  toggleQuickConfig(false);
  $('menu')?.classList.remove('menu-launching');
  setOverlayOpen($('pauseScreen'), false);
  setOverlayOpen($('result'), false);
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('toast')?.classList.remove('show');
  $('eventAlert')?.classList.remove('show');
  setOverlayOpen($('menu'), true);
  syncOrientationUI();
  audio.updateGutter(0, 0);
  audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
  audio.setMenuAmbient(true);
  if (audio.bgmEnabled && !audio.muted) audio.resume();
  totalS = 0;
  prevTotalS = 0;
  s = 0;
  offset = 0;
  yaw = roadAt(0).heading;
  velHeading = yaw;
  camReady = false;
  const p0 = roadAt(0);
  playerCar.root.position.set(p0.x, p0.y + 0.015, p0.z);
  playerCar.root.rotation.y = p0.heading;
  playerCar.shell.rotation.set(0, 0, 0);
  playerCar.shell.position.y = 0;
  refreshMenuMeta();
}

function beginFinish() {
  if (state !== 'playing') return;
  clearAllInputs(true);
  bankCombo();
  state = 'finishing';
  finishTimer = 1.1;
  $('touch').classList.add('hidden');
  $('timer')?.classList.remove('urgent');
  syncOrientationUI();
  notify(mode === 'race' ? `FINISH  //  第 ${playerRank} 名` : `FINISH  //  总成绩 ${fmtLapTime(elapsed)}`, true);
}

function showResult() {
  clearAllInputs(true);
  state = 'result';
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  setOverlayOpen($('result'), true);
  syncOrientationUI();
  audio.updateGutter(0, 0);
  audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
  audio.setMenuAmbient(true);

  let isNewRecord = false;
  const rec = (records[selectedMapId] = records[selectedMapId] || { bestScore: 0, bestLap: 0, line: [] });
  if (mode === 'timeattack') {
    const framesToEncode = bestLapFrames.length >= 2 ? bestLapFrames : currentLapFrames;
    if (framesToEncode.length >= 2) {
      lastGhostCode = encodeGhost({
        map: selectedMapId,
        car: selectedCarId,
        time: bestLapTime || elapsed,
        score,
        frames: framesToEncode,
      });
    }
    if (bestLapTime > 0 && (rec.bestLap === 0 || bestLapTime < rec.bestLap)) {
      rec.bestLap = bestLapTime;
      isNewRecord = true;
    }
    if (score > rec.bestScore) {
      rec.bestScore = Math.round(score);
    }
    saveRecords(records);
    refreshMenuMeta();
  }

  $('newRecordBadge')?.classList.toggle('hidden', !isNewRecord);
  const avgLap = lapTimes.length ? elapsed / lapTimes.length : elapsed;
  let grade = score > 16000 || avgLap < 44 ? 'S' : score > 8500 || avgLap < 52 ? 'A' : score > 4000 ? 'B' : score > 1500 ? 'C' : 'D';
  if (mode === 'record_ai') {
    grade = 'AI';
    $('resultTitle').textContent = lastRecordedEntry ? '亲录王牌 AI 已就绪！' : '录制样本不足';
    $('resultSub').textContent = lastRecordedEntry
      ? `${getActiveMap().name} · ${getCarSpec(selectedCarId).name} · 圈速 ${fmtLapTime(lastRecordedEntry.lapTime)}（切至「人机对战」即可挑战它）`
      : `${getActiveMap().name} · 请完整跑完 1 圈`;
  } else if (mode === 'race') {
    grade = `${playerRank}`;
    $('resultTitle').textContent = playerRank === 1 ? '制霸冠军' : playerRank === 2 ? '紧咬亚军' : playerRank === 3 ? '站台季军' : '再来一局';
    $('resultSub').textContent = `${getActiveMap().name} · ${totalLaps} 圈 · ${getCarSpec(selectedCarId).name} · 完赛第 ${playerRank} / ${aiRacers.length + 1} 名`;
  } else {
    $('resultTitle').textContent = grade === 'S' ? '雨夜环线之魂' : grade === 'A' ? '夜道传说' : grade === 'B' ? '追逐尾灯' : '下一圈，更快。';
    $('resultSub').textContent = `${getActiveMap().name} · ${totalLaps} 圈刷圈 · ${getCarSpec(selectedCarId).name}`;
  }
  $('resultGrade').textContent = grade;
  $('finalTime').textContent = fmtLapTime(elapsed);
  if ($('finalBestLap')) $('finalBestLap').textContent = fmtLapTime(bestLapTime);
  $('finalScore').textContent = Math.round(score).toLocaleString();
  $('finalCombo').textContent = Math.round(bestCombo).toLocaleString();

  const splitsEl = $('lapSplits');
  if (splitsEl) {
    splitsEl.innerHTML = lapTimes
      .map((lt, idx) => {
        const isBest = bestLapTime > 0 && Math.abs(lt - bestLapTime) < 0.002;
        return `<span class="lap-split-pill${isBest ? ' best' : ''}">L${idx + 1} ${fmtLapTime(lt)}${isBest ? ' ★' : ''}</span>`;
      })
      .join('');
  }

  // 发放完赛改装金币（基础完赛赏金 + 漂移分换算 + 局内事件/贴弯奖励）
  const finishBonus = mode === 'race' ? (playerRank === 1 ? 260 : playerRank === 2 ? 180 : 120) : 140 * Math.max(1, lapTimes.length);
  const scoreBonus = Math.round(score / 38);
  const totalEarned = runCredits + finishBonus + scoreBonus;
  const newBalance = addCredits(totalEarned);
  const earnedEl = $('earnedCreditsBadge');
  if (earnedEl) {
    earnedEl.textContent = `+${totalEarned} CR 改装金币（余额 ¥${newBalance.toLocaleString()}）`;
  }
  // 录制 AI 完赛时展示「立即去人机对战挑战刚录制的 AI」一键按钮，并适配次按钮文案
  $('challengeRecAiBtn')?.classList.toggle('hidden', !(mode === 'record_ai' && lastRecordedEntry));
  const copyBtn = $('copyGhostBtn');
  if (copyBtn) {
    copyBtn.textContent = mode === 'record_ai' ? '导出亲录 AI (JSON)' : '复制 Ghost 分享链接';
  }
  refreshMenuMeta();
}

function pause() {
  if (state === 'playing') {
    clearAllInputs(true);
    state = 'paused';
    setOverlayOpen($('pauseScreen'), true);
    $('touch').classList.add('hidden');
    syncOrientationUI();
    audio.updateGutter(0, 0);
    audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
    audio.suspend();
  } else if (state === 'paused') {
    clearAllInputs(true);
    state = 'playing';
    setOverlayOpen($('pauseScreen'), false);
    $('touch').classList.toggle('hidden', !isTouch());
    syncOrientationUI();
    audio.resume();
    last = performance.now();
  }
}

function bankCombo() {
  if (combo > 0) { score += combo; bestCombo = Math.max(bestCombo, combo); combo = 0; multiplier = 1; }
}

function showBeatJudge(type) {
  const el = $('beatJudge');
  if (!el) return;
  el.textContent = type === 'perfect' ? 'PERFECT BEAT' : 'GOOD BEAT';
  el.className = `beat-judge show ${type}`;
  beatJudgeTimer = 0.62;
  beatFovPunch = reduceMotion ? 0 : (type === 'perfect' ? 4.8 : 2.6);
}

function notify(text, force = false) {
  const now = performance.now();
  if (!force && now - lastNotice < 950) return;
  $('toast').textContent = text;
  $('toast').classList.add('show');
  lastNotice = now;
}

function pressed(...names) {
  return names.some((name) => keys.has(name) || touch.has(name));
}

function handleLapCompletion(trackLen) {
  const lapDur = Math.max(0.1, elapsed - lapStartTime);
  lapTimes.push(lapDur);
  const isNewBest = bestLapTime === 0 || lapDur < bestLapTime;
  if (isNewBest) {
    bestLapTime = lapDur;
    bestLapFrames = currentLapFrames.slice();
    if (mode === 'timeattack') {
      const rec = (records[selectedMapId] = records[selectedMapId] || { bestScore: 0, bestLap: 0, line: [] });
      if (rec.bestLap === 0 || lapDur < rec.bestLap) {
        rec.bestLap = lapDur;
        rec.line = currentLapTrace.slice(0, 320);
        saveRecords(records);
        ghostLine.setPoints(rec.line);
      }
    }
  }
  lapStartTime = elapsed;
  currentLapFrames = [];
  currentLapTrace = [];
  sectorMask = 0;

  if (mode === 'record_ai') {
    // 保证末帧里程严格贴合终点接缝（若刚 wrap 回 0 附近则改为 trackLen - 0.05，避免跨圈插值抖动）
    const lastF = aiRecFrames[aiRecFrames.length - 1];
    if (lastF && lastF.s < trackLen * 0.2 && aiRecFrames.length > 10) {
      lastF.s = trackLen - 0.05;
      lastF.t = lapDur;
    } else {
      aiRecFrames.push({
        t: lapDur,
        s: trackLen - 0.05,
        off: offset,
        yaw,
        spd: speed,
        drift: isDrifting,
        boost: isBoosting || turboBurstTimer > 0,
        brake: false,
      });
    }
    const spec = getCarSpec(selectedCarId);
    const saved = saveRecordedAi({
      mapId: selectedMapId,
      carId: selectedCarId,
      name: `亲录${spec.shortName}`,
      lapTime: lapDur,
      trackLength: trackLen,
      rawFrames: aiRecFrames,
    });
    lastRecordedEntry = saved;
    audio.playLapChime(true, true);
    if (saved) notify(`AI RECORDED  //  已保存亲录王牌 (${fmtLapTime(lapDur)})`, true);
    beginFinish();
    return;
  }

  const targetLaps = mode === 'record_ai' ? 1 : totalLaps;
  if (currentLap >= targetLaps) {
    audio.playLapChime(isNewBest, true);
    beginFinish();
    return;
  }

  currentLap += 1;
  const isFinal = currentLap === totalLaps;
  audio.playLapChime(isNewBest, isFinal);
  if (isFinal) {
    notify(`FINAL LAP  //  单圈 ${fmtLapTime(lapDur)}${isNewBest ? ' ★' : ''}`, true);
  } else {
    notify(`LAP ${currentLap} / ${totalLaps}  //  ${fmtLapTime(lapDur)}${isNewBest ? ' · BEST!' : ''}`, true);
  }
}

function updateAiRacers(dt) {
  const trackLen = getTrackLength();
  const finishDist = trackLen * totalLaps;
  let aheadCount = 0;
  let slipstreamFound = false;

  // 3 档难度真实实力配置（彻底告别太菜放水！）
  const diffCfg = aiDifficulty === 'ace'
    ? { baseSpd: 226, nitroBonus: 36, paceScale: 1.06, cornerHold: 10.5, rubberDown: 0.08, rubberUp: 0.28 }
    : aiDifficulty === 'rookie'
      ? { baseSpd: 174, nitroBonus: 24, paceScale: 0.90, cornerHold: 15.0, rubberDown: 0.20, rubberUp: 0.22 }
      : { baseSpd: 204, nitroBonus: 32, paceScale: 1.00, cornerHold: 12.2, rubberDown: 0.12, rubberUp: 0.26 };

  for (let i = 0; i < aiRacers.length; i++) {
    const ai = aiRacers[i];
    ai.overtakeCooldown = Math.max(0, ai.overtakeCooldown - dt);
    const prevAiS = ai.totalS;
    let aiDrifting = false;
    let aiBraking = false;
    let aiBoosting = false;
    let driftVisual = 0;

    if (ai.recorded) {
      // ================================================================
      // 「车神」亲录核心 AI：严格贴合你录制的走线、刹车点、漂移角与氮气节奏（无橡皮筋作弊！）
      // 多台车神采用微弱自然 pace 节律与平滑路线偏置，绝不重叠穿模，多圈无缝闭环
      // ================================================================
      const paceNow = ai.paceBase + Math.sin(elapsed * 0.42 + (ai.paceWavePhase || 0)) * (ai.paceWaveAmp || 0);
      ai.recTime = (ai.recTime || 0) + dt * paceNow;
      const sample = sampleRecordedAi(ai.recorded, ai.recTime, trackLen, 1.0);
      if (sample) {
        ai.totalS = sample.totalS;
        ai.s = sample.s;
        ai.lap = Math.min(totalLaps, sample.lap);
        const rp = roadAt(ai.s);
        const rh = rp.roadHalf;
        const waveLane = ai.laneShiftBase
          ? ai.laneShiftBase * (0.82 + 0.28 * Math.sin(elapsed * 0.36 + ai.id * 2.1))
          : 0;
        let desiredOff = THREE.MathUtils.clamp(sample.offset + waveLane, -(rh - 1.65), rh - 1.65);
        // 多台车神防贴身叠影微避让（仅柔调横向走线，绝不干扰圈速与刹车出弯节奏）
        for (let j = 0; j < i; j++) {
          const other = aiRacers[j];
          const dsOther = Math.abs(signedTrackDelta(ai.s, other.s, trackLen));
          const doffOther = desiredOff - other.offset;
          if (dsOther < 7.5 && Math.abs(doffOther) < 2.2) {
            const pushSign = doffOther >= 0 ? 1 : -1;
            desiredOff = THREE.MathUtils.clamp(other.offset + pushSign * 2.35, -(rh - 1.6), rh - 1.6);
          }
        }
        // 与玩家贴近时轻柔侧移防穿车
        const dsPlayer = Math.abs(signedTrackDelta(ai.s, s, trackLen));
        if (dsPlayer < 5.5 && Math.abs(desiredOff - offset) < 1.95) {
          const evade = desiredOff >= offset ? 1 : -1;
          desiredOff = THREE.MathUtils.clamp(offset + evade * 2.1, -(rh - 1.6), rh - 1.6);
        }
        ai.offset = THREE.MathUtils.damp(ai.offset, desiredOff, 7.5, dt);
        ai.yaw = sample.yaw;
        ai.speed = sample.speed * paceNow;
        aiDrifting = sample.drift;
        aiBoosting = sample.boost;
        aiBraking = sample.brake;
        driftVisual = wrapAngle(ai.yaw - rp.heading);
      }
    } else {
      // ================================================================
      // 强力智能 AI：贴 Apex 切弯 + 真实漂移蓄能 + 直道/追击自动开氮气冲刺！
      // ================================================================
      const gap = ai.totalS - totalS; // >0 AI 领先
      const road = roadAt(ai.s);
      const aheadRoad = roadAt(ai.s + 46);
      const farRoad = roadAt(ai.s + 92);
      const rh = road.roadHalf;
      const kMax = Math.max(Math.abs(road.curvature), Math.abs(aheadRoad.curvature));
      const cornerPenalty = Math.min(0.26, kMax * diffCfg.cornerHold);

      // 仅在极端拉开（>65m）时做轻微收拢，日常绝不主动放水让玩家轻松乱超！
      let rubber = 0;
      if (gap < -18 && finishDist - totalS > 110) {
        rubber = THREE.MathUtils.clamp((-gap - 14) * 0.008, 0, diffCfg.rubberUp);
      } else if (gap > 65) {
        rubber = -THREE.MathUtils.clamp((gap - 60) * 0.004, 0, diffCfg.rubberDown);
      }

      // AI 氮气能量槽：入弯漂移蓄能 -> 直道或落于下风时果断点燃氮气！
      ai.boostCooldown = Math.max(0, ai.boostCooldown - dt);
      const inStraight = kMax < 0.0052 && Math.abs(farRoad.curvature) < 0.0065;
      if (ai.boosting) {
        ai.boostEnergy = Math.max(0, ai.boostEnergy - 0.23 * dt);
        if (ai.boostEnergy <= 0.04 || kMax > 0.009) {
          ai.boosting = false;
          ai.boostCooldown = 2.6;
        }
      } else {
        const aiCharge = kMax > 0.007 ? 0.22 : 0.065;
        ai.boostEnergy = Math.min(1, ai.boostEnergy + aiCharge * dt);
        const wantBoost = elapsed > 1.4 && ai.boostCooldown <= 0 && (
          (inStraight && ai.boostEnergy >= 0.44) ||
          (gap < -10 && kMax < 0.0075 && ai.boostEnergy >= 0.28)
        );
        if (wantBoost) ai.boosting = true;
      }
      aiBoosting = ai.boosting;

      const nitroSpd = aiBoosting ? diffCfg.nitroBonus : 0;
      const baseCruise = elapsed < 0.9
        ? Math.max(76, speed + 10)
        : diffCfg.baseSpd * ai.skill;
      const targetSpd = baseCruise * (1 + rubber) * (1 - cornerPenalty) + nitroSpd;
      ai.speed = THREE.MathUtils.damp(ai.speed, THREE.MathUtils.clamp(targetSpd, 86, 268), aiBoosting ? 4.4 : 3.4, dt);

      const ideal = idealLineOffsetAt(ai.s + 18, selectedMapId);
      const laneBias = (ai.id % 2 === 0 ? 1 : -1) * 0.65;
      const yieldDist = blindAttack ? 34 : 13;
      if (Math.abs(gap) < yieldDist && (blindAttack ? gap > 0 : Math.abs(ai.offset - offset) < 2.2)) {
        const evadeSide = offset >= 0 ? -1 : 1;
        ai.targetOffset = evadeSide * Math.min(rh - 1.7, 3.6);
      } else {
        ai.targetOffset = THREE.MathUtils.clamp(ideal + laneBias * 0.4, -(rh - 1.7), rh - 1.7);
      }
      ai.offset = THREE.MathUtils.damp(ai.offset, ai.targetOffset, 3.4, dt);

      ai.totalS += (ai.speed / 3.6) * dt;
      ai.s = wrapS(ai.totalS, trackLen);
      ai.lap = Math.min(totalLaps, Math.floor(ai.totalS / trackLen) + 1);

      const p = roadAt(ai.s);
      driftVisual = THREE.MathUtils.clamp(-road.curvature * 14.5, -0.38, 0.38);
      ai.yaw = lerpAngle(ai.yaw, p.heading + driftVisual, 1 - Math.exp(-6.2 * dt));
      aiDrifting = Math.abs(driftVisual) > 0.12;
      aiBraking = cornerPenalty > 0.18 && !aiBoosting;
    }

    ai.boosting = aiBoosting;
    const gapNow = ai.totalS - totalS;

    // 尾流吸气判定（跟在强力/亲录 AI 后方 5~26m）
    if (gapNow > 5 && gapNow < 26 && Math.abs(offset - ai.offset) < 2.8 && speed > 75) {
      slipstreamFound = true;
    }

    // 超车判定
    if (ai.wasAhead && totalS > ai.totalS + 1.5 && ai.overtakeCooldown <= 0 && elapsed > 2.2) {
      ai.wasAhead = false;
      ai.overtakeCooldown = 4.5;
      overtakes += 1;
      runCredits += 40;
      combo += 550 * multiplier;
      multiplier = Math.min(6, multiplier + 0.4);
      comboHold = Math.max(comboHold, 2.5);
      boostEnergy = Math.min(1, boostEnergy + 0.24);
      audio.playRewardChime('overtake');
      notify(`OVERTAKE  //  超越 ${ai.name} +550 / +40 CR`, true);
    } else if (!ai.wasAhead && ai.totalS > totalS + 4.0) {
      ai.wasAhead = true;
    }

    const p = roadAt(ai.s);
    const aiPFront = roadAt(ai.s + 1.6);
    const aiPRear = roadAt(ai.s - 1.6);
    const aiRoadPitch = Math.atan2(aiPFront.y - aiPRear.y, 3.2);
    ai.rig.root.position.set(p.x + p.rightX * ai.offset, p.y + 0.015, p.z + p.rightZ * ai.offset);
    ai.rig.root.rotation.y = ai.yaw;
    ai.rig.shell.rotation.z = THREE.MathUtils.damp(ai.rig.shell.rotation.z, -driftVisual * 0.12, 6, dt);
    ai.rig.shell.rotation.x = THREE.MathUtils.damp(ai.rig.shell.rotation.x, aiRoadPitch + (aiBoosting ? 0.012 : aiBraking ? -0.018 : 0), 6, dt);
    ai.rig.updateWheels(ai.speed, driftVisual * 1.35, dt);
    ai.rig.setLightState({ brake: aiBraking, drift: aiDrifting, boost: aiBoosting }, dt);
    // AI 开启氮气时真实喷射蓝白尾焰！
    if (ai.rig.flame) {
      ai.rig.flame.visible = aiBoosting && ai.speed > 55;
      if (ai.rig.flame.visible) {
        const fs = 1.05 + Math.random() * 0.65;
        ai.rig.flame.scale.set(fs, fs, fs * 1.55);
      }
    }

    ai.trailClock += dt;
    if (ai.trailClock > 0.032) {
      ai.trailClock = 0;
      ai.history.unshift({ x: ai.rig.root.position.x, y: ai.rig.root.position.y + 0.72, z: ai.rig.root.position.z, heading: ai.yaw });
      if (ai.history.length > ai.rig.trailSegments + 1) ai.history.pop();
    }
    ai.rig.updateTrails(ai.history, { visible: ai.speed > 55, drift: aiDrifting, boost: aiBoosting });

    if (ai.totalS > totalS) aheadCount++;
    if (prevAiS < finishDist && ai.totalS >= finishDist && !ai.finished) { ai.finished = true; ai.finishTime = elapsed; }
  }
  isSlipstream = slipstreamFound;
  playerRank = aheadCount + 1;
}

function updatePhysics(dt, isSlowMo = false) {
  const trackLen = getTrackLength();
  const road = roadAt(s);
  const rh = road.roadHalf;
  const ph = getUpgradedPhysics(getCarSpec(selectedCarId));

  const manualBrake = pressed('KeyS', 'ArrowDown', 'slow');
  const handbrake = pressed('Space', 'brake');
  const gas = isSlowMo ? 0 : (pressed('KeyW', 'ArrowUp', 'gas') || (isTouch() && autoGas && !manualBrake) ? 1 : 0);
  const brake = isSlowMo ? 0 : manualBrake ? 1 : 0;

  // =========================================================================
  // 氮气手感与耗尽反馈（Ignition Kick + 空槽锁定 + 断气泄压 + 红闪防干按）
  // =========================================================================
  nitroLockoutTimer = Math.max(0, nitroLockoutTimer - dt);
  nitroEmptyFlashTimer = Math.max(0, nitroEmptyFlashTimer - dt);
  nitroKickTimer = Math.max(0, nitroKickTimer - dt);
  nitroEmptyClickCooldown = Math.max(0, nitroEmptyClickCooldown - dt);

  const wantBoostKey = !isSlowMo && pressed('ShiftLeft', 'ShiftRight', 'boost');
  const canBoost = nitroLockoutTimer <= 0 && (wasBoostingPrev ? boostEnergy > 0.008 : boostEnergy >= 0.05);
  const boost = wantBoostKey && canBoost;
  isBoosting = boost;

  // 氮气点火瞬间：强烈推背冲击 + 极微车尾下坐压贴地面 + 涡轮增压音效 + 卡拍判定！
  if (boost && !wasBoostingPrev) {
    nitroKickTimer = 0.28;
    suspPitchVel += 0.08;
    suspHeaveVel -= 0.14;
    turboFovPunch = reduceMotion ? 0 : Math.max(turboFovPunch, 4.2);
    addTrauma(0.16);
    audio.playNitroIgnite();
    if (rhythmMode && beatJudgeCooldown <= 0) {
      const deltaMs = audio.getBeatDeltaMs();
      if (deltaMs <= 145) {
        beatJudgeCooldown = 0.36;
        overdriveTimer = 1.35;
        speed += 16;
        combo += 480 * multiplier;
        runCredits += 20;
        audio.playBeatConfirm(true);
        showBeatJudge('perfect');
        notify('PERFECT BEAT NITRO  //  踩点喷射 +16', true);
      } else if (deltaMs <= 235) {
        beatJudgeCooldown = 0.36;
        overdriveTimer = 0.72;
        speed += 9;
        combo += 220 * multiplier;
        audio.playBeatConfirm(false);
        showBeatJudge('good');
      }
    }
  } else if (wantBoostKey && !canBoost && !wasBoostingPrev && nitroEmptyClickCooldown <= 0) {
    // 氮气为空还强按：清晰红闪抖动 + 空槽短闷提示音
    nitroEmptyFlashTimer = 0.75;
    nitroEmptyClickCooldown = 0.75;
    audio.playNitroEmpty(true);
    notify('NITRO EMPTY  //  漂移或贴弯充能', true);
  }
  wasBoostingPrev = boost;
  const rawInput = isSlowMo ? 0 : (pressed('KeyD', 'ArrowRight', 'right') ? 1 : 0) - (pressed('KeyA', 'ArrowLeft', 'left') ? 1 : 0);

  // 移动端短按柔化曲线（0~130ms 柔和起舵方便微调车道，按住即刻满舵；PC 端直接干脆满响应）
  let input = rawInput;
  if (rawInput !== 0 && (touch.has('left') || touch.has('right'))) {
    touchSteerHold = Math.min(0.2, touchSteerHold + dt);
    const ramp = THREE.MathUtils.clamp(0.55 + (touchSteerHold / 0.13) * 0.45, 0.55, 1.0);
    input = rawInput * ramp;
  } else {
    touchSteerHold = 0;
  }

  // 轻盈干脆转向阻尼：点按立刻响应、松手瞬间归零（彻底告别发沉粘手）
  steering = THREE.MathUtils.damp(steering, input, input !== 0 ? 19.5 : 24.5, dt);
  if (rawInput === 0 && Math.abs(steering) < 0.0025) steering = 0;

  // 车型专属平衡机制
  let gimmickSpdMul = 1.0;
  let gimmickDriftMul = 1.0;
  gimmickCooldown = Math.max(0, gimmickCooldown - dt);
  if (gimmickEnabled && !isSlowMo) {
    const latG = Math.abs(lateral) / 7.2;
    if (selectedCarId === 'ae86') {
      const spill = (latG > 1.38 ? (latG - 1.38) * 11 : 0) + (brake ? 8.5 : 0);
      gimmickVal = THREE.MathUtils.clamp(gimmickVal - spill * dt, 0, 100);
      if (gimmickVal <= 0.1 && gimmickCooldown <= 0) {
        combo *= 0.85;
        gimmickVal = 35;
        gimmickCooldown = 2.8;
        notify('TOFU SPILLED  //  水洒了 -15% 连击', true);
      }
    } else if (selectedCarId === 'maybach') {
      const wake = (latG > 1.18 ? (latG - 1.18) * 14 : 0) + (brake ? 10 : 0);
      const calm = latG < 0.9 && !brake ? 4.2 : 0;
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (calm - wake) * dt, 0, 100);
      if (gimmickVal < 15 && gimmickCooldown <= 0) {
        gimmickCooldown = 3.2;
        notify('VIP AWAKE  //  老板皱眉了', true);
      }
    } else if (selectedCarId === 'model3') {
      const drain = (boost ? 12.5 : 0) + (gas ? (speed / 225) * 3.2 : 0);
      const regen = (!gas || brake || isDrifting) ? (brake ? 13 : isDrifting ? 11.5 : 5.5) : 0;
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (regen - drain) * dt, 0, 100);
      if (gimmickVal < 12) gimmickSpdMul = 0.88;
    } else {
      turboVentTimer = Math.max(0, turboVentTimer - dt);
      const heat = (boost ? 19 : 0) + (isDrifting ? 11 : 0) + (gas && speed > 118 ? 4.8 : 0);
      const cool = (boost ? 0 : 9.8) + (turboVentTimer > 0 ? 28 : 0);
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (heat - cool) * dt, 0, 100);
      if (gimmickVal >= 98 && turboVentTimer <= 0) {
        turboVentTimer = 1.5;
        audio.triggerBov(0.8);
        notify('TURBO OVERHEAT  //  泄压降温', true);
      }
      if (gimmickVal >= 58 && gimmickVal <= 94 && turboVentTimer <= 0) {
        gimmickDriftMul = 1.25;
      }
    }
  }

  shockTimer = Math.max(0, shockTimer - dt);
  const shockMul = shockTimer > 0 && !isSlowMo ? 0.68 : 1.0;

  turboBurstTimer = Math.max(0, turboBurstTimer - dt);
  const inTurboBurst = turboBurstTimer > 0 && !isSlowMo;
  const slipstreamBonus = isSlipstream && !isSlowMo ? 15 : 0;
  const kickBonus = nitroKickTimer > 0 ? 18 : 0;
  const boostCeilingBonus = (boost ? 34 : inTurboBurst ? 22 * turboBurstPower : 0) + slipstreamBonus;
  const maxSpdEff = ph.maxSpeed * (blindAttack ? 1.1 : 1.0) * gimmickSpdMul * shockMul + boostCeilingBonus;
  const accel = (gas ? ph.accel : 1.8) + (isSlipstream && gas ? 12 : 0);
  const boostAccel = (boost ? ph.boostAccel * 1.18 + kickBonus : 0) + (inTurboBurst ? ph.boostAccel * 0.82 * turboBurstPower : 0);
  const driftDrag = isDrifting && gas ? 3.2 : 0;
  prevSpeed = speed;
  speed += (accel + boostAccel - (speed * 0.078 + speed * speed * 0.00028) - (brake ? 58 : 0) - (handbrake ? 7.5 : 0) - driftDrag) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, maxSpdEff);

  // =========================================================================
  // 轻盈跟手纯玩家主控双航向物理（yaw + velHeading）
  // 1) 直道松手 steering === 0 → yawRate === 0，绝不自己乱转弯；
  // 2) 大幅提轻满舵角速度（1.88~2.45 rad/s），高速弯道轻点方向也能丝滑切入；
  // 3) 轻盈街机档按手刹锁在 ~28.6° 黄金易控漂移角，反打极宽容，松手 0.18s 瞬间稳直；
  // 4) 改装系统（Handling / Drift / Engine / Nitro）真实生效。
  // =========================================================================
  let slip = wrapAngle(yaw - velHeading);
  const isCounterSteer = Math.abs(slip) > 0.11 && steering * slip > 0.05;
  const isArcade = steerMode === 'arcade';

  const speedSteerScale = THREE.MathUtils.clamp(speed / 22, 0.2, 1.0);
  const highSpeedTaper = 1.0 / (1.0 + Math.max(0, speed - 138) * 0.0022);
  const modeMul = isArcade ? 1.12 : 0.96;
  const carAgility = (1.88 + (ph.turnBase - 0.85) * 1.15) * ph.agilityBonus * modeMul;
  const steerMul = handbrake ? (isArcade ? 1.26 : 1.32) : isCounterSteer ? 0.9 : 1.0;
  const yawRate = -steering * carAgility * speedSteerScale * highSpeedTaper * steerMul;

  yaw = wrapAngle(yaw + yawRate * dt);
  slip = wrapAngle(yaw - velHeading);

  // 后轮咬地抓地力：日常大幅增强咬地阻尼告别“滑滑的冰面感”，主动手刹/极端大舵再干脆吃胎起漂
  const gripBase = (isArcade ? 15.8 : 11.8) + (ph.gripMul - 1.0) * 3.8;
  const highSpeedSlide = !handbrake && speed > 134 && Math.abs(steering) > 0.86;
  let gripRate = gripBase;
  if (handbrake && speed > 34) {
    gripRate = Math.max(2.35, (isArcade ? 3.05 : 2.35) + (ph.gripMul - 1.0) * 1.1 - (ph.driftGain - 1.1) * 0.55);
  } else if (isCounterSteer) {
    gripRate = isArcade ? 5.2 : 3.8;
  } else if (highSpeedSlide) {
    gripRate = Math.max(4.6, (isArcade ? 6.4 : 5.0) - (ph.driftGain - 1.05) * 1.5);
  } else if (Math.abs(steering) < 0.08 && !handbrake) {
    // 收漂瞬间干脆咬住地面，配合悬架弹簧微微回弹！
    gripRate = isArcade ? 16.8 : 12.8;
  }

  if (speed < 10) {
    velHeading = yaw;
  } else {
    velHeading = lerpAngle(velHeading, yaw, 1 - Math.exp(-gripRate * dt));
  }
  slip = wrapAngle(yaw - velHeading);

  // 轻盈街机档锁定 ~28.6° 黄金易控漂移角，绝不突然打转；硬核档开放至 ~38°
  const maxSlip = isArcade ? (handbrake ? 0.50 : 0.42) : (handbrake ? 0.66 : 0.56);
  if (Math.abs(slip) > maxSlip) {
    velHeading = wrapAngle(yaw - Math.sign(slip) * maxSlip);
    slip = Math.sign(slip) * maxSlip;
  }

  const fwdMs = speed / 3.6;
  const headingDelta = wrapAngle(velHeading - road.heading);
  const vForward = Math.max(0, fwdMs * Math.cos(headingDelta));
  const vRight = -fwdMs * Math.sin(headingDelta);
  lateral = vRight;
  slipAngleDeg = Math.abs(slip) * (180 / Math.PI);

  // 排水渠挂轮（只给速度与连击奖励，绝不替玩家自动转弯！）
  const absOff = Math.abs(offset);
  const curvSign = Math.sign(road.ddx);
  const offSign = Math.sign(offset);
  const gutterInner = rh - 1.85;
  const gutterOuter = rh - 0.78;
  const inGutterZone = absOff >= gutterInner && absOff <= gutterOuter && speed > 52;
  isGutter = inGutterZone && (offSign * curvSign >= 0 || Math.abs(road.curvature) > 0.008);

  if (isGutter && !isSlowMo) {
    speed = Math.min(maxSpdEff, speed + 5.2 * dt);
    audio.updateGutter(0.95, speed);
    addTrauma(dt * 0.14);
  } else {
    audio.updateGutter(0, speed);
  }

  // 沿闭环前进（含局部曲率弧长修正）并更新圈数扇区
  const curvMetric = THREE.MathUtils.clamp(1 + offset * road.curvature, 0.58, 1.65);
  const forwardStep = (vForward / curvMetric) * dt;
  totalS += forwardStep;
  s = wrapS(totalS, trackLen);
  offset += vRight * dt;
  inTunnelNow = isInTunnel(s);

  const lapProgress = s / trackLen;
  if (lapProgress >= 0.22 && lapProgress <= 0.42) sectorMask |= 1;
  if (lapProgress >= 0.48 && lapProgress <= 0.68) sectorMask |= 2;
  if (lapProgress >= 0.72 && lapProgress <= 0.94) sectorMask |= 4;

  const pNext = roadAt(s);
  const nextRh = pNext.roadHalf;
  tangentDir.set(-Math.sin(pNext.heading), 0.1, -Math.cos(pNext.heading)).normalize();

  // 护栏温和滑墙碰撞：只消除撞墙法向分量，绝不猛烈弹飞或乒乓球反弹！
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  wallHitCooldown = Math.max(0, wallHitCooldown - dt);
  scrapeSparkTimer = Math.max(0, scrapeSparkTimer - dt);
  isScraping = false;
  const wallLimit = nextRh - 0.85;
  if (Math.abs(offset) > wallLimit) {
    const side = Math.sign(offset);
    const intoWall = vRight * side; // >0 说明朝护栏里撞
    const sparkVel = wheelVel.set(
      tangentDir.x * Math.max(6, speed / 4.2) - side * pNext.rightX * 1.4,
      1.4,
      tangentDir.z * Math.max(6, speed / 4.2) - side * pNext.rightZ * 1.4
    );
    sparkOrigin.copy(roadPos(s, side * (nextRh + 0.12), 0.56));

    // 紧贴墙面内侧 0.06m 停住，绝不弹向路中央
    offset = side * (wallLimit - 0.06);

    // 仅压平扎向墙外的偏角，顺墙滑行（不强行反向反弹）
    const yawErr = wrapAngle(yaw - pNext.heading);
    if (-yawErr * side > 0) {
      yaw = wrapAngle(pNext.heading + side * 0.015);
    }
    const velErr = wrapAngle(velHeading - pNext.heading);
    if (-velErr * side > 0) {
      velHeading = wrapAngle(pNext.heading + side * 0.02);
    }
    lateral = 0;

    if (!isSlowMo && intoWall >= 6.8 && collisionCooldown <= 0) {
      speed = Math.max(Math.min(speed, 54), speed * 0.8);
      collisionCooldown = 0.55;
      wallHitCooldown = 0.65;
      driftCharge = 0;
      driftDuration = 0;
      addTrauma(0.3);
      effects.spark(sparkOrigin, sparkVel, 12, 1.1);
      audio.playImpact(Math.min(0.95, intoWall / 9.5));
      notify('GUARDRAIL  //  护栏擦撞减速', true);
      if (gimmickEnabled && (selectedCarId === 'ae86' || selectedCarId === 'maybach')) {
        gimmickVal = Math.max(0, gimmickVal - 16);
      }
      bankCombo();
    } else {
      isScraping = !isSlowMo;
      speed *= 1 - dt * 0.24;
      if (!isSlowMo && scrapeSparkTimer <= 0) {
        scrapeSparkTimer = 0.055;
        effects.spark(sparkOrigin, sparkVel, 4, 0.8);
        audio.playScrape(Math.min(0.9, 0.3 + speed / 210));
        addTrauma(0.04);
      }
      if (!isSlowMo && collisionCooldown <= 0) notify('WALL SLIDE  //  贴墙滑过');
    }
  }

  // 玩法拧紧闭环 1：弯心 Apex 贴弯奖励（+35% 氮气 + 续满连击 + 漂移满蓄）
  for (const [k, rem] of apexCooldowns) {
    if (rem - dt <= 0) apexCooldowns.delete(k);
    else apexCooldowns.set(k, rem - dt);
  }
  if (!isSlowMo && speed > 52 && world.findApexHit) {
    const hitApex = world.findApexHit(s, offset);
    if (hitApex && !apexCooldowns.has(hitApex.id)) {
      apexCooldowns.set(hitApex.id, 3.2);
      apexHits += 1;
      runCredits += 25;
      boostEnergy = Math.min(1, boostEnergy + 0.35);
      multiplier = Math.min(6, multiplier + 0.35);
      combo += 480 * multiplier;
      comboHold = 2.6;
      if (isDrifting) driftCharge = Math.min(1, driftCharge + 0.38);
      turboFovPunch = reduceMotion ? 0 : Math.max(turboFovPunch, 2.4);
      audio.playRewardChime('apex');
      notify('PERFECT APEX  //  贴弯心 +35% 氮气 +25 CR', true);
    }
  }

  // 玩法拧紧闭环 2：路段 Boost Pad 加速带（速度激增 + 短时涡轮冲刺 + 续连击）
  for (const [k, rem] of padCooldowns) {
    if (rem - dt <= 0) padCooldowns.delete(k);
    else padCooldowns.set(k, rem - dt);
  }
  if (!isSlowMo && world.findBoostPadHit) {
    const hitPad = world.findBoostPadHit(s, offset);
    if (hitPad && !padCooldowns.has(hitPad.id)) {
      padCooldowns.set(hitPad.id, 2.6);
      padHits += 1;
      runCredits += 15;
      speed = Math.min(maxSpdEff + 22, speed + 20);
      boostEnergy = Math.min(1, boostEnergy + 0.22);
      turboBurstPower = Math.max(turboBurstPower, 0.95);
      turboBurstTimer = Math.max(turboBurstTimer, 0.85);
      flameTime = Math.max(flameTime, 0.42);
      turboFovPunch = reduceMotion ? 0 : Math.max(turboFovPunch, 3.6);
      combo += 320 * multiplier;
      comboHold = Math.max(comboHold, 2.4);
      addTrauma(0.1);
      audio.playRewardChime('pad');
      notify('BOOST PAD  //  路段加速 +20 KM/H +15 CR', true);
    }
  }

  // 漂移判定基于真实车头与速度夹角 slipAngleDeg（绝不误报！）
  const angle = slipAngleDeg;
  const drifting = !isSlowMo && angle > 7.5 && speed > 44;
  transitionCooldown = Math.max(0, transitionCooldown - dt);

  if (drifting) {
    driftDuration += dt;
    const chargeRate = (isGutter ? 0.92 : 0.72) * (1 + Math.min(0.65, angle / 36)) * ph.driftChargeMul;
    driftCharge = Math.min(1, driftCharge + chargeRate * dt);

    const dir = Math.sign(slip) || 1;
    let isTransition = false;
    if (lastDriftDir !== 0 && dir !== lastDriftDir && elapsed - lastDriftEndTime <= 1.8 && angle > 9.5 && speed > 48 && transitionCooldown <= 0) {
      isTransition = true;
      multiplier = Math.min(6, multiplier + 0.45);
      combo += 420 * multiplier;
      boostEnergy = Math.min(1, boostEnergy + 0.16);
      driftCharge = Math.min(1, driftCharge + 0.34);
      transitionCooldown = 1.05;
      notify('TRANSITION  //  钟摆连漂 +NITRO', true);
    }
    if (rhythmMode && beatJudgeCooldown <= 0 && (!wasDriftingPrev || isTransition)) {
      const deltaMs = audio.getBeatDeltaMs();
      if (deltaMs <= 140) {
        beatJudgeCooldown = 0.36;
        overdriveTimer = 1.35;
        speed = Math.min(maxSpdEff + 22, speed + 20);
        boostEnergy = Math.min(1, boostEnergy + 0.28);
        combo += 520 * multiplier;
        audio.playBeatConfirm(true);
        showBeatJudge('perfect');
        notify('PERFECT BEAT  //  卡拍弹射 +20', true);
      } else if (deltaMs <= 230) {
        beatJudgeCooldown = 0.36;
        overdriveTimer = 0.72;
        speed = Math.min(maxSpdEff + 10, speed + 10);
        boostEnergy = Math.min(1, boostEnergy + 0.15);
        combo += 240 * multiplier;
        audio.playBeatConfirm(false);
        showBeatJudge('good');
        notify('GOOD BEAT  //  节拍加速');
      }
    }
    lastDriftDir = dir;
    lastDriftEndTime = elapsed;
  } else if (wasDriftingPrev && !isSlowMo) {
    // 玩法拧紧闭环 3：连续漂移蓄能 → 收漂回正出弯瞬间触发涡轮爆发（EXIT TURBO）
    if (driftDuration >= 0.34 && driftCharge >= 0.24 && speed > 50) {
      const tier = driftCharge >= 0.68 ? 2 : 1;
      turboBurstPower = (tier === 2 ? 1.2 : 0.85) * ph.turboPowerMul;
      turboBurstTimer = tier === 2 ? 1.55 : 0.98;
      speed = Math.min(maxSpdEff + 24, speed + (tier === 2 ? 22 : 14) * ph.turboPowerMul);
      boostEnergy = Math.min(1, boostEnergy + (tier === 2 ? 0.26 : 0.16) * ph.nitroRechargeMul);
      flameTime = Math.max(flameTime, tier === 2 ? 0.6 : 0.35);
      turboFovPunch = reduceMotion ? 0 : (tier === 2 ? 5.2 : 3.2);
      addTrauma(tier === 2 ? 0.18 : 0.09);
      audio.playTurboSurge(tier);
      notify(tier === 2 ? 'MAX EXIT TURBO  //  满蓄出弯爆发!' : 'EXIT TURBO  //  出弯涡轮加速!', true);
    }
    driftDuration = 0;
    driftCharge = 0;
  }

  wasDriftingPrev = drifting;
  beatJudgeCooldown = Math.max(0, beatJudgeCooldown - dt);
  overdriveTimer = Math.max(0, overdriveTimer - dt);
  isDrifting = drifting;

  const recharge = ((drifting ? (isGutter ? 0.26 : 0.18) : 0.038) + (isSlipstream ? 0.12 : 0)) * ph.nitroRechargeMul;
  const nitroDrain = 0.24 * ph.nitroDrainMul;
  if (!isSlowMo) {
    const prevEnergy = boostEnergy;
    boostEnergy = THREE.MathUtils.clamp(boostEnergy + (boost ? -nitroDrain : recharge) * dt, 0, 1);
    // 氮气烧干耗尽瞬间：泄压断火 + 车头微前倾回落 + 吐烟 + 红闪空槽提示！
    if (boost && prevEnergy > 0.008 && boostEnergy <= 0.008) {
      boostEnergy = 0;
      isBoosting = false;
      wasBoostingPrev = false;
      nitroLockoutTimer = 0.72;
      nitroEmptyFlashTimer = 1.65;
      nitroEmptyCount += 1;
      suspPitchVel -= 0.12;
      addTrauma(0.14);
      audio.playNitroEmpty(false);
      // 车尾排气管吐出两团耗尽废气烟
      for (const side of [-0.45, 0.45]) {
        wheelPos.set(
          playerCar.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 2.1,
          playerCar.root.position.y + 0.32,
          playerCar.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 2.1
        );
        wheelVel.set(-tangentDir.x * 2.2, 1.3, -tangentDir.z * 2.2);
        effects.smoke(wheelPos, false, wheelVel);
      }
      notify('NITRO EMPTY  //  氮气耗尽 · 漂移/贴弯充能', true);
    }
  }

  if (drifting) {
    const bonusMul = (isGutter ? 2.15 : isScraping ? 1.25 : 1.0) * (blindAttack ? 1.4 : 1.0) * gimmickDriftMul;
    multiplier = Math.min(6, multiplier + dt * (isGutter ? 0.78 : 0.42) * (blindAttack ? 1.4 : 1.0));
    combo += dt * (24 + angle * 6.2) * bonusMul * multiplier;
    comboHold = 2.5;
    if (isGutter) {
      if (Math.random() < dt * 16) {
        const gp = roadPos(s, offSign * (nextRh - 0.7), 0.14);
        wheelVel.set(tangentDir.x * 9, 1.4, tangentDir.z * 9);
        effects.spark(gp, wheelVel, 3, 0.75);
      }
      if (Math.random() < dt * 20) {
        const sp = roadPos(s, offSign * (nextRh - 0.75), 0.18);
        wheelVel.set(-tangentDir.x * 4, 2.2, -tangentDir.z * 4);
        effects.smoke(sp, true, wheelVel);
      }
      notify('GUTTER HOOK  //  排水渠挂轮');
    }
  } else if (!isSlowMo && comboHold > 0) {
    comboHold -= dt;
  } else if (!isSlowMo) {
    bankCombo();
  }

  const { gear, rpm } = computeGearRpm(speed);
  rpmNorm = rpm;
  if (gear > lastGear && speed > 28 && !getCarSpec(selectedCarId).isEv) flameTime = Math.max(flameTime, 0.14);
  lastGear = gear;

  const energizedBoost = boost || inTurboBurst;
  if (energizedBoost) { flameTime = Math.max(flameTime, 0.14); addTrauma(dt * 0.08); }
  else if (!gas && speed > 68 && flameTime < 0.04 && !getCarSpec(selectedCarId).isEv) flameTime = 0.04;

  audio.update(speed, gas, drifting ? angle : 0, gear, energizedBoost, rpmNorm);
  audio.setEnvironment({ inTunnel: inTunnelNow, comboMul: multiplier, playing: !isSlowMo });

  playerCar.flame.visible = flameTime > 0 && speed > 42;
  const fScale = energizedBoost ? 1.1 + Math.random() * 0.7 : 0.65 + Math.random() * 0.35;
  playerCar.flame.scale.set(fScale, fScale, fScale * (energizedBoost ? 1.55 : 1));
  flameTime = Math.max(0, flameTime - dt);

  const p = roadAt(s);

  // =========================================================================
  // 二阶弹簧-阻尼悬架物理模拟（四轮紧贴地面不翘头，真实底盘侧倾与路面微振）
  // =========================================================================
  const longG = THREE.MathUtils.clamp((speed - prevSpeed) / Math.max(0.002, dt) / 36, -1.5, 1.5);
  const latG = THREE.MathUtils.clamp(-yawRate * (speed / 3.6) * 0.055 - slip * 1.15, -1.8, 1.8);

  // 横向侧倾弹簧（限制 ±0.072 rad ≈ ±4.1°，有清晰过弯重量压沉与微回弹且轮胎不悬空）
  const targetRoll = -latG * (ph.rollFactor * 0.95);
  const rollAcc = (targetRoll - suspRoll) * 78 - suspRollVel * 11.5;
  suspRollVel += rollAcc * dt;
  suspRoll = THREE.MathUtils.clamp(suspRoll + suspRollVel * dt, -0.072, 0.072);

  // 纵向俯仰弹簧（严格限制抬头 <= +0.014 rad ≈ 0.8°、重刹点头 >= -0.022 rad ≈ -1.25°，绝不翘车头！）
  const targetPitch = (longG * 0.28 + (boost ? 0.22 : inTurboBurst ? 0.15 : brake ? -0.45 : 0)) * (ph.pitchFactor * 0.65);
  const pitchAcc = (targetPitch - suspPitch) * 72 - suspPitchVel * 12.5;
  suspPitchVel += pitchAcc * dt;
  suspPitch = THREE.MathUtils.clamp(suspPitch + suspPitchVel * dt, -0.022, 0.014);

  // 垂向路面颗粒/桥缝/排水渠高频微颠簸（克制幅值，贴地不穿模）
  roadBumpPhase += fwdMs * dt;
  const roadNoise =
    (Math.sin(roadBumpPhase * 1.15) * 0.45 + Math.sin(roadBumpPhase * 2.75) * 0.35 + Math.cos(roadBumpPhase * 4.3) * 0.2) *
    Math.min(1, speed / 95) *
    (isGutter ? 0.024 : p.zoneId === 'bridge' || p.zoneId === 'elevated' ? 0.015 : 0.009) -
    (boost ? 0.008 : 0);
  const heaveAcc = (roadNoise - suspHeave) * 120 - suspHeaveVel * 15.0;
  suspHeaveVel += heaveAcc * dt;
  suspHeave = THREE.MathUtils.clamp(suspHeave + suspHeaveVel * dt, -0.012, 0.022);

  // 用前后车轴精确地形高差计算坡度角，保证上下坡四轮 100% 紧贴坡面
  const pFront = roadAt(s + 1.6);
  const pRear = roadAt(s - 1.6);
  const roadSlopePitch = Math.atan2(pFront.y - pRear.y, 3.2) * Math.cos(wrapAngle(yaw - p.heading));
  playerCar.root.position.set(p.x + p.rightX * offset, p.y + 0.015, p.z + p.rightZ * offset);
  playerCar.root.rotation.y = yaw;
  playerCar.shell.rotation.z = suspRoll;
  playerCar.shell.rotation.x = roadSlopePitch + suspPitch;
  playerCar.shell.position.y = suspHeave;
  playerCar.setLightState({ brake: brake > 0 || handbrake, drift: drifting, boost, turboBurst: inTurboBurst }, dt);
  playerCar.updateWheels(speed, steering, dt);

  skidTimer += dt;
  if (drifting) {
    if (skidTimer > 0.055) {
      skidTimer = 0;
      for (const side of [-0.82, 0.82]) {
        wheelPos.set(
          playerCar.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.35,
          playerCar.root.position.y,
          playerCar.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.35
        );
        effects.skid(wheelPos, yaw);
      }
    }
    if (Math.random() < dt * 20) {
      for (const side of [-0.9, 0.9]) {
        wheelPos.set(
          playerCar.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.48,
          playerCar.root.position.y + 0.14,
          playerCar.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.48
        );
        wheelVel.set(-tangentDir.x * 3, 0.9, -tangentDir.z * 3);
        effects.smoke(wheelPos, Math.random() < 0.45, wheelVel);
      }
    }
  } else if (speed > 85 && Math.random() < dt * 10) {
    const side = Math.random() < 0.5 ? -0.9 : 0.9;
    wheelPos.set(
      playerCar.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.55,
      playerCar.root.position.y + 0.1,
      playerCar.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.55
    );
    effects.smoke(wheelPos, true, null);
  }

  // 赛博涩谷十字路口“红绿灯潮汐窗口”判定（使用闭环最短距离）
  signalCooldown = Math.max(0, signalCooldown - dt);
  if (!isSlowMo && selectedMapId === 'shibuya' && world.getSignalState) {
    const sig = world.getSignalState();
    if (sig.active && Math.abs(signedTrackDelta(s, sig.crossS, trackLen)) < 5.0 && signalCooldown <= 0) {
      signalCooldown = 3.0;
      if (sig.state === 'green') {
        combo += 450 * multiplier;
        boostEnergy = Math.min(1, boostEnergy + 0.25);
        speed = Math.min(maxSpdEff + 18, speed + 16);
        notify('GREEN WAVE  //  绿波通行 +450', true);
      } else if (sig.state === 'red') {
        if (Math.abs(offset) >= 4.2) {
          combo += 1200 * multiplier;
          multiplier = Math.min(6, multiplier + 0.5);
          notify('RED LIGHT THREAD  //  极险穿缝 +1200', true);
        } else {
          speed *= 0.58;
          addTrauma(0.6);
          audio.playImpact(0.9);
          effects.spark(roadPos(s, offset, 0.8), null, 16, 1.3);
          notify('SIGNAL BARRIER  //  闯红灯受阻', true);
          bankCombo();
        }
      }
    }
  }

  // 积水滋啦声
  splashCooldown = Math.max(0, splashCooldown - dt);
  if (!isSlowMo && speed > 50 && world.isOnPuddle?.(s, offset) && splashCooldown <= 0) {
    splashCooldown = 0.42;
    audio.playPuddleSplash(Math.min(1, speed / 150));
    for (const side of [-0.92, 0.92]) {
      wheelPos.set(
        playerCar.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.45,
        playerCar.root.position.y + 0.14,
        playerCar.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.45
      );
      wheelVel.set(-tangentDir.x * 5, 2.2, -tangentDir.z * 5);
      effects.smoke(wheelPos, true, wheelVel);
    }
  }

  trailClock += dt;
  if (trailClock > 0.022) {
    trailClock = 0;
    tailHistory.unshift({ x: playerCar.root.position.x, y: playerCar.root.position.y + Math.max(0.55, playerCar.bounds.height * 0.56), z: playerCar.root.position.z, heading: yaw });
    if (tailHistory.length > playerCar.trailSegments + 1) tailHistory.pop();
  }
  playerCar.updateTrails(tailHistory, { visible: speed > 40, boost, brake: brake > 0 || handbrake, drift: drifting, overdrive: overdriveTimer > 0, turboBurst: inTurboBurst });

  // 录制 AI 模式：以 20Hz 高精度记录玩家跑完一圈的走线、速度和氮气/漂移/刹车操作
  if (mode === 'record_ai' && !isSlowMo) {
    aiRecTimer += dt;
    if (aiRecTimer >= 0.05 || aiRecFrames.length === 0) {
      aiRecTimer = 0;
      aiRecFrames.push({
        t: elapsed - lapStartTime,
        s,
        off: offset,
        yaw,
        spd: speed,
        drift: drifting,
        boost: energizedBoost,
        brake: brake > 0 || handbrake,
      });
    }
  }

  // 记录单圈最优轨迹与 Ghost 关键帧
  if (mode === 'timeattack' && !isSlowMo) {
    traceTimer += dt;
    if (traceTimer >= 0.25) {
      traceTimer = 0;
      currentLapTrace.push({ s: Math.round(s * 10) / 10, off: Math.round(offset * 100) / 100 });
    }
    ghostRecTimer += dt;
    if (ghostRecTimer >= 0.25) {
      ghostRecTimer = 0;
      currentLapFrames.push({ s, off: offset, yaw });
    }
  }

  // 回放闭环 3D 全息幽灵车（按当前单圈已用时间循环比对）
  if (mode === 'timeattack' && activeGhost && activeGhost.map === selectedMapId && !isSlowMo) {
    const lapElapsed = elapsed - lapStartTime;
    const gf = sampleGhostFrame(activeGhost.frames, lapElapsed, 0.25);
    if (gf) {
      const gp = roadAt(gf.s);
      ghostMesh.position.set(gp.x + gp.rightX * gf.off, gp.y + 0.04, gp.z + gp.rightZ * gf.off);
      ghostMesh.rotation.y = gf.yaw;
      ghostMesh.visible = true;
      const gd = $('ghostDelta');
      if (gd) {
        const diffDist = signedTrackDelta(s, gf.s, trackLen);
        const diffSec = diffDist / Math.max(12, speed / 3.6);
        gd.classList.remove('hidden');
        gd.classList.toggle('behind', diffSec > 0.05);
        gd.textContent = `GHOST ${diffSec > 0 ? '+' : ''}${diffSec.toFixed(1)}s`;
      }
    }
  } else {
    ghostMesh.visible = false;
    $('ghostDelta')?.classList.add('hidden');
  }

  if (mode === 'race' && !isSlowMo) updateAiRacers(dt);

  // 闭环冲线检测：跨越当前圈终点线且至少通过前两扇区
  if (!isSlowMo && totalS >= currentLap * trackLen && (sectorMask & 7) === 7) {
    handleLapCompletion(trackLen);
  }
}

function updateHUD(angle = 0, gear = 1, drifting = false) {
  const curLapElapsed = Math.max(0, elapsed - lapStartTime);
  const timerMainEl = $('timerMain');
  const timerCsEl = $('timerCs');
  if (timerMainEl && timerCsEl) {
    timerMainEl.textContent = `${String(Math.floor(curLapElapsed / 60)).padStart(2, '0')}:${String(Math.floor(curLapElapsed % 60)).padStart(2, '0')}`;
    timerCsEl.textContent = `.${String(Math.floor((curLapElapsed % 1) * 100)).padStart(2, '0')}`;
  }

  const lapBadge = $('lapBadge');
  if (lapBadge) {
    if (mode === 'record_ai') {
      lapBadge.textContent = 'REC 1 / 1';
      lapBadge.classList.add('final');
    } else {
      lapBadge.textContent = `LAP ${currentLap} / ${totalLaps}`;
      lapBadge.classList.toggle('final', currentLap === totalLaps && totalLaps > 1);
    }
  }
  if ($('totalTime')) $('totalTime').textContent = `TOTAL ${fmtLapTime(elapsed)}`;
  if ($('bestLap')) $('bestLap').textContent = fmtLapTime(bestLapTime || records[selectedMapId]?.bestLap || 0);

  const trackLen = getTrackLength();
  $('progressBar').style.width = `${Math.min(100, (s / trackLen) * 100)}%`;
  $('sector').textContent = `SECTOR ${String(Math.min(4, Math.floor((s / trackLen) * 4) + 1)).padStart(2, '0')} / 04`;
  $('speedNum').textContent = String(Math.round(speed)).padStart(3, '0');
  $('gear').textContent = getCarSpec(selectedCarId).isEv ? 'D' : gear;

  const tachEl = $('tachFill');
  tachEl.style.width = `${Math.min(100, rpmNorm * 100)}%`;
  tachEl.classList.toggle('redline', rpmNorm > 0.84);

  const boostEl = $('boostFill');
  if (boostEl) {
    boostEl.style.width = `${Math.round(boostEnergy * 100)}%`;
    boostEl.classList.toggle('active', isBoosting || turboBurstTimer > 0);
  }
  const boostRow = boostEl?.closest('.boost-row');
  const isNitroEmpty = boostEnergy <= 0.05 || nitroLockoutTimer > 0 || nitroEmptyFlashTimer > 0;
  if (boostRow) {
    boostRow.classList.toggle('ready', boostEnergy >= 0.35 && !isBoosting && !isNitroEmpty);
    boostRow.classList.toggle('empty', isNitroEmpty);
    boostRow.classList.toggle('shake', nitroEmptyFlashTimer > 0.35);
  }
  if ($('nitroLabel')) {
    $('nitroLabel').textContent = turboBurstTimer > 0
      ? 'TURBO!'
      : isBoosting
        ? 'NITRO ON!'
        : isNitroEmpty
          ? 'EMPTY · DRIFT!'
          : boostEnergy >= 0.35
            ? 'NITRO READY'
            : 'CHARGING';
  }

  // 速度线反馈（氮气 / 出弯涡轮爆发 / 高速冲刺）
  const sl = $('speedLines');
  if (sl) {
    const energized = state === 'playing' && (isBoosting || turboBurstTimer > 0 || speed > 198);
    sl.classList.toggle('active', energized && !reduceMotion);
    sl.classList.toggle('subtle', energized && reduceMotion);
  }

  if (mode === 'race' && $('rankBadge')) {
    $('rankBadge').textContent = `POS ${playerRank} / ${aiRacers.length + 1}`;
  }

  const condEl = $('condition');
  if (condEl) {
    const sig = selectedMapId === 'shibuya' && world.getSignalState ? world.getSignalState() : null;
    const crossDist = sig?.active ? signedTrackDelta(s, sig.crossS, trackLen) : 999;
    if (sig?.active && crossDist > -20 && crossDist < 140) {
      condEl.textContent = `SIGNAL: ${sig.state.toUpperCase()}`;
      condEl.className = sig.state === 'red' ? 'cond-blind' : sig.state === 'yellow' ? 'cond-scrape' : 'cond-gutter';
    } else if (shockTimer > 0) { condEl.textContent = 'SHOCKED // 短路'; condEl.className = 'cond-blind'; }
    else if (blindAttack) { condEl.textContent = 'BLIND ATTACK'; condEl.className = 'cond-blind'; }
    else if (isSlipstream) { condEl.textContent = 'SLIPSTREAM +15'; condEl.className = 'cond-slip'; }
    else if (inTunnelNow) { condEl.textContent = 'TUNNEL SECTION'; condEl.className = 'cond-tunnel'; }
    else if (isGutter) { condEl.textContent = 'GUTTER HOOK'; condEl.className = 'cond-gutter'; }
    else if (isBoosting || turboBurstTimer > 0) { condEl.textContent = turboBurstTimer > 0 ? 'EXIT TURBO' : 'BOOST ACTIVE'; condEl.className = 'cond-boost'; }
    else if (isScraping) { condEl.textContent = 'WALL SLIDE'; condEl.className = 'cond-scrape'; }
    else { condEl.textContent = selectedMapId === 'shibuya' ? 'NEON ASPHALT' : 'WET ASPHALT'; condEl.className = ''; }
  }

  const gh = $('gimmickHud');
  if (gh) {
    gh.classList.toggle('hidden', !gimmickEnabled);
    if (gimmickEnabled) {
      const label = selectedCarId === 'ae86' ? 'TOFU WATER' : selectedCarId === 'maybach' ? 'VIP SLEEP' : selectedCarId === 'model3' ? (isDrifting || !pressed('KeyW', 'ArrowUp', 'gas') ? 'REGEN' : 'BATTERY') : 'TURBO TEMP';
      $('gimmickLabel').textContent = label;
      $('gimmickFill').style.width = `${Math.round(gimmickVal)}%`;
      $('gimmickVal').textContent = selectedCarId === 'ae86' || selectedCarId === 'maybach' || selectedCarId === 'model3' ? `${Math.round(gimmickVal)}%` : `${Math.round(60 + gimmickVal * 0.7)}°`;
      gh.classList.toggle('warn', (selectedCarId === 'ae86' || selectedCarId === 'maybach' || selectedCarId === 'model3') && gimmickVal < 25);
      gh.classList.toggle('hot', selectedCarId !== 'ae86' && selectedCarId !== 'maybach' && selectedCarId !== 'model3' && gimmickVal > 62);
    }
  }

  $('comboPoints').textContent = String(Math.round(combo)).padStart(4, '0');
  $('multiplier').textContent = `×${multiplier.toFixed(1)}`;
  $('driftAngle').textContent = `DRIFT ANGLE ${String(Math.round(angle)).padStart(2, '0')}°`;
  $('comboBar').style.width = `${Math.max(0, comboHold / 2.5) * 100}%`;
  $('combo').classList.toggle('active', drifting || comboHold > 0);
  if ($('driftRank')) {
    $('driftRank').textContent = combo >= 4500 ? 'LEGENDARY DRIFT' : combo >= 2000 ? 'APEX MASTER' : combo >= 750 ? 'SUPER DRIFT' : 'DRIFT CHAIN';
  }
  $('exitChargeTag')?.classList.toggle('hidden', !(isDrifting && driftCharge >= 0.32));

  const curRoad = roadAt(s);
  if ($('zoneName')) $('zoneName').textContent = curRoad.zoneName || '主赛道';

  const cornerInfo = lookAheadCorner(s, selectedMapId);
  const arrowTxt = cornerInfo.severity === 'straight' ? '↑' : cornerInfo.dir === 'L' ? (cornerInfo.severity === 'hairpin' ? '<<<' : '<<') : (cornerInfo.severity === 'hairpin' ? '>>>' : '>>');
  $('cornerName').textContent = `${arrowTxt} ${cornerInfo.callout}`;

  // 突发事件预警条（优先级高于普通弯道提示，避免重叠）
  const evEl = $('eventAlert');
  if (evEl) {
    const showEv = state === 'playing' && !!activeEventBanner;
    evEl.classList.toggle('show', showEv);
    evEl.classList.toggle('lightning', showEv && activeEventBanner.kind === 'lightning');
    evEl.classList.toggle('thanos', showEv && activeEventBanner.kind === 'thanos');
    evEl.classList.toggle('penguin', showEv && activeEventBanner.kind === 'penguin');
    if (showEv) {
      $('eventIcon').textContent = activeEventBanner.icon;
      $('eventAlertTitle').textContent = activeEventBanner.title;
      $('eventAlertSub').textContent = activeEventBanner.sub;
    }
  }

  // 前方中/急弯清晰入弯引导提示
  const alertEl = $('cornerAlert');
  if (alertEl) {
    const showAlert = state === 'playing' && !activeEventBanner && (cornerInfo.severity === 'hairpin' || cornerInfo.severity === 'drift') && cornerInfo.peakDist >= 24 && cornerInfo.peakDist <= 155;
    alertEl.classList.toggle('show', showAlert);
    alertEl.classList.toggle('hairpin', cornerInfo.severity === 'hairpin');
    if (showAlert) {
      const dirCN = cornerInfo.dir === 'L' ? '左' : '右';
      $('cornerArrow').textContent = cornerInfo.dir === 'L' ? (cornerInfo.severity === 'hairpin' ? '<<<' : '<<') : (cornerInfo.severity === 'hairpin' ? '>>>' : '>>');
      $('cornerAlertTitle').textContent = cornerInfo.severity === 'hairpin' ? `前方急${dirCN}发卡弯` : `前方长弧${dirCN}漂弯`;
      $('cornerAlertSub').textContent = `${Math.round(cornerInfo.peakDist)}M · ${cornerInfo.severity === 'hairpin' ? '重刹 + SPACE 起漂' : '轻点方向蓄能漂移'}`;
    }
  }
  drawMap();
}

/** 离屏预绘闭环赛道底图，避免每帧重复描边 300+ 个路径点 */
function ensureMinimapStatic() {
  const w = canvas.width;
  const h = canvas.height;
  const key = `${selectedMapId}|${w}x${h}`;
  if (minimapStaticCanvas && minimapStaticKey === key && minimapTransform) return;

  const { points, bounds } = getMinimapData(selectedMapId);
  if (!points || points.length < 3) return;
  if (!minimapStaticCanvas) minimapStaticCanvas = document.createElement('canvas');
  minimapStaticCanvas.width = w;
  minimapStaticCanvas.height = h;
  const sctx = minimapStaticCanvas.getContext('2d');
  sctx.clearRect(0, 0, w, h);

  const pad = 14;
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) * 0.5 - bounds.minX * scale;
  const oz = (h - spanZ * scale) * 0.5 - bounds.minZ * scale;
  minimapTransform = { ox, oz, scale };
  minimapStaticKey = key;

  const toX = (x) => ox + x * scale;
  const toY = (z) => oz + z * scale;

  sctx.lineCap = 'round';
  sctx.lineJoin = 'round';
  sctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const px = toX(points[i].x);
    const py = toY(points[i].z);
    if (i === 0) sctx.moveTo(px, py);
    else sctx.lineTo(px, py);
  }
  sctx.closePath();

  sctx.strokeStyle = 'rgba(110,145,165,0.34)';
  sctx.lineWidth = 8;
  sctx.stroke();

  sctx.strokeStyle = selectedMapId === 'shibuya' ? '#ff64ba' : '#c8dde4';
  sctx.lineWidth = 2;
  sctx.stroke();

  // 起终点白条标记
  const sf = roadAt(0);
  const sfX = toX(sf.x);
  const sfY = toY(sf.z);
  sctx.strokeStyle = '#ffffff';
  sctx.lineWidth = 2.5;
  sctx.beginPath();
  sctx.moveTo(sfX - sf.rightX * 5.5, sfY - sf.rightZ * 5.5);
  sctx.lineTo(sfX + sf.rightX * 5.5, sfY + sf.rightZ * 5.5);
  sctx.stroke();
}

/** 绘制完整闭环赛道小地图（复用静态底图 + 仅更新车辆动态圆点） */
function drawMap() {
  const w = canvas.width;
  const h = canvas.height;
  ensureMinimapStatic();
  if (!minimapStaticCanvas || !minimapTransform) return;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(minimapStaticCanvas, 0, 0);

  const { ox, oz, scale } = minimapTransform;
  const toX = (x) => ox + x * scale;
  const toY = (z) => oz + z * scale;

  // 全息 Ghost 点
  if (ghostMesh.visible) {
    ctx.fillStyle = '#5ef2ff';
    ctx.beginPath();
    ctx.arc(toX(ghostMesh.position.x), toY(ghostMesh.position.z), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // AI 蓝点
  for (const ai of aiRacers) {
    const ap = ai.rig.root.position;
    ctx.fillStyle = '#5ed4ff';
    ctx.beginPath();
    ctx.arc(toX(ap.x), toY(ap.z), 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 玩家高亮橙红点 + 外圈
  const pp = playerCar.root.position;
  const px = toX(pp.x);
  const py = toY(pp.z);
  ctx.fillStyle = isGutter ? '#7ee4ff' : '#ff7658';
  ctx.beginPath();
  ctx.arc(px, py, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function syncPrefsUI() {
  document.body.classList.toggle('reduce-motion', reduceMotion);
  const mt = $('motionToggle');
  if (mt) {
    mt.textContent = reduceMotion ? '减弱震动: 开' : '减弱震动: 关';
    mt.classList.toggle('selected', reduceMotion);
  }
  const cb = $('camBtn');
  if (cb) cb.textContent = camMode === 'far' ? '远' : camMode === 'near' ? '近' : '盖';
}

function cycleCamera() {
  const idx = CAM_MODES.indexOf(camMode);
  camMode = CAM_MODES[(idx + 1) % CAM_MODES.length];
  try { localStorage.setItem('akina01_cam', camMode); } catch {}
  syncPrefsUI();
  notify(`CAM  //  ${CAM_LABELS[camMode]}`, true);
}

function expAlpha(k, dt) {
  return 1 - Math.exp(-k * dt);
}

function updateCamera(dt, t, renderS, renderOffset, renderYaw) {
  const p = playerCar.root.position;
  // 仅竖屏手机拉远相机适应窄高画面；横屏手机直接享受宽屏黄金机位
  const mobile = innerWidth < 750 && innerHeight >= innerWidth;
  const road = roadAt(renderS);

  if (state === 'menu') {
    const orbit = road.heading + (mobile ? 0.64 : 0.62) + Math.sin(t * 0.24) * 0.14;
    const dist = mobile ? 8.8 : 6.6;
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + (mobile ? 2.15 : 1.82) + Math.sin(t * 0.35) * 0.08, p.z + Math.cos(orbit) * dist);
    // 移动端拉远并压低注视点让整辆车完整悬在屏幕上半部正中留白；桌面端微偏右避开左下标题
    desiredLook.set(
      p.x - Math.sin(road.heading) * (mobile ? 0.35 : 0.85) - road.rightX * (mobile ? 0.15 : 0.45),
      p.y + (mobile ? -0.68 : 0.55),
      p.z - Math.cos(road.heading) * (mobile ? 0.35 : 0.85) - road.rightZ * (mobile ? 0.15 : 0.45)
    );
    if (!camReady) { camera.position.copy(desiredCamera); lookTarget.copy(desiredLook); camHeading = road.heading; camReady = true; }
    else {
      camera.position.lerp(desiredCamera, expAlpha(3.4, dt));
      lookTarget.lerp(desiredLook, expAlpha(4.0, dt));
    }
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.lerp(camera.fov, mobile ? 55 : 49, expAlpha(2.5, dt));
    camera.updateProjectionMatrix();
    return;
  }

  if (state === 'finishing') {
    const prog = 1 - finishTimer / 1.1;
    const swing = renderYaw + 1.15 * prog;
    desiredCamera.set(p.x + Math.sin(swing) * 6.8, p.y + 1.45 + prog * 0.4, p.z + Math.cos(swing) * 6.8);
    desiredLook.set(p.x, p.y + 0.78, p.z);
    camera.position.lerp(desiredCamera, expAlpha(4.8, dt));
    lookTarget.lerp(desiredLook, expAlpha(6.2, dt));
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.lerp(camera.fov, 54, expAlpha(2.8, dt));
    camera.updateProjectionMatrix();
    return;
  }

  if (state === 'playing' && introTimer > 0) {
    introTimer = Math.max(0, introTimer - dt);
    const prog = 1 - introTimer / 0.95;
    // 带极微弹性过冲的阻尼弹簧推进曲线：从车库侧角俯冲推进到车尾追尾机位
    const easeSpring = 1 - Math.exp(-5.4 * prog) * Math.cos(prog * Math.PI * 1.15);
    const targetDist = camMode === 'near' ? (mobile ? 9.2 : 6.5) : (mobile ? 12.8 : 9.5);
    const targetH = camMode === 'near' ? (mobile ? 3.1 : 2.38) : (mobile ? 4.7 : 3.85);
    const orbit = lerpAngle(renderYaw + 0.85, renderYaw, Math.min(1, easeSpring));
    const dist = THREE.MathUtils.lerp(5.9, targetDist, easeSpring);
    const h = THREE.MathUtils.lerp(1.65, targetH, easeSpring);
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + h, p.z + Math.cos(orbit) * dist);
    desiredLook.set(p.x - Math.sin(renderYaw) * (2.2 + prog * 12), p.y + 1.08, p.z - Math.cos(renderYaw) * (2.2 + prog * 12));
    camera.position.lerp(desiredCamera, expAlpha(10.5, dt));
    lookTarget.lerp(desiredLook, expAlpha(11.0, dt));
    camera.lookAt(lookTarget);
    const fovPulse = Math.sin(prog * Math.PI) * 5.2;
    camera.fov = THREE.MathUtils.lerp(camera.fov, (mobile ? 78 : 69) + fovPulse, expAlpha(4.8, dt));
    camera.updateProjectionMatrix();
    return;
  }

  if (camMode === 'hood') {
    const b = playerCar.bounds;
    const hoodY = Math.max(1.02, b.maxY * 0.94);
    const hoodZ = Math.min(-0.65, b.minZ * 0.42);
    desiredCamera.set(
      p.x + Math.sin(renderYaw) * hoodZ,
      p.y + hoodY,
      p.z + Math.cos(renderYaw) * hoodZ
    );
    const lookDir = lerpAngle(road.heading, renderYaw, 0.55);
    desiredLook.set(
      desiredCamera.x - Math.sin(lookDir) * 32,
      desiredCamera.y - 0.55,
      desiredCamera.z - Math.cos(lookDir) * 32
    );
    camera.position.copy(desiredCamera);
    lookTarget.lerp(desiredLook, expAlpha(18, dt));
    camera.lookAt(lookTarget);
    const shakeScale = reduceMotion ? 0.2 : 0.45;
    if (trauma > 0) {
      const amt = Math.min(1, trauma) * Math.min(1, trauma) * shakeScale;
      camera.position.x += THREE.MathUtils.clamp(Math.sin(t * 73) * amt * 0.08, -0.09, 0.09);
      camera.position.y += THREE.MathUtils.clamp(Math.cos(t * 89) * amt * 0.05, -0.06, 0.06);
      trauma = Math.max(0, trauma - dt * 2.1);
    }
    const baseFov = mobile ? 82 : 76;
    camera.fov = THREE.MathUtils.lerp(camera.fov, Math.min(96, baseFov + Math.max(0, speed - 75) * 0.1 + (isBoosting ? 4.8 : 0)), expAlpha(3.4, dt));
    camera.updateProjectionMatrix();
    return;
  }

  const targetHeading = lerpAngle(velHeading, renderYaw, 0.28);
  camHeading = lerpAngle(camHeading, targetHeading, expAlpha(6.2, dt));

  const ahead = roadAt(renderS + 38);
  const aheadDiff = wrapAngle(ahead.heading - road.heading);
  const curveShift = THREE.MathUtils.clamp(aheadDiff * 5.2, -2.2, 2.2);

  const energized = isBoosting || turboBurstTimer > 0;
  const isNear = camMode === 'near';
  const follow = isNear
    ? (mobile ? 9.2 : 6.4 + Math.min(0.85, speed / 220) + (energized ? 0.55 : 0))
    : (mobile ? 13.4 : 9.4 + Math.min(1.25, speed / 180) + (energized ? 0.95 : 0));
  const height = isNear
    ? (mobile ? 3.1 : 2.35 + Math.min(0.2, speed / 340))
    : (mobile ? 4.7 : 3.8 + Math.min(0.3, speed / 320));

  desiredCamera.set(
    p.x + Math.sin(camHeading) * follow,
    p.y + height,
    p.z + Math.cos(camHeading) * follow
  );
  desiredLook.set(
    p.x - Math.sin(camHeading) * (mobile ? 10 : 15.5) + road.rightX * curveShift,
    p.y + (isNear ? 1.02 : 1.24),
    p.z - Math.cos(camHeading) * (mobile ? 10 : 15.5) + road.rightZ * curveShift
  );

  camera.position.lerp(desiredCamera, expAlpha(isNear ? 8.2 : 6.4, dt));
  lookTarget.lerp(desiredLook, expAlpha(8.8, dt));

  const shakeScale = reduceMotion ? 0.18 : 0.85;
  if (trauma > 0) {
    const amt = trauma * trauma * shakeScale;
    const dx = THREE.MathUtils.clamp(Math.sin(t * 79) * amt * 0.12, -0.08, 0.08);
    const dy = THREE.MathUtils.clamp(Math.cos(t * 93) * amt * 0.08, -0.05, 0.05);
    camera.position.x += dx;
    camera.position.y += dy;
    trauma = Math.max(0, trauma - dt * 2.2);
  }
  // 将温和的悬架垂直起伏与加速坐尾反馈给追尾镜头，强化实体车重感而不晃晕
  const suspCamScale = reduceMotion ? 0.25 : 0.85;
  camera.position.y += (suspHeave * 1.45 - suspPitch * 0.55) * suspCamScale;
  camera.lookAt(lookTarget);

  const maxRoll = reduceMotion ? 0.008 : 0.034;
  const targetRoll = THREE.MathUtils.clamp(-steering * 0.014 + suspRoll * 0.26, -maxRoll, maxRoll);
  camRoll = THREE.MathUtils.lerp(camRoll, targetRoll, expAlpha(6.5, dt));
  if (Math.abs(camRoll) > 0.0002) camera.rotateZ(camRoll);

  const baseFov = (mobile ? (isNear ? 76 : 79) : (isNear ? 65 : 69)) + beatFovPunch + turboFovPunch;
  const boostFov = isBoosting ? 7.2 : turboBurstTimer > 0 ? 4.8 : 0;
  camera.fov = THREE.MathUtils.lerp(camera.fov, Math.min(95, baseFov + Math.max(0, speed - 78) * 0.08 + boostFov), expAlpha(4.2, dt));
  camera.updateProjectionMatrix();
}

function updateAdaptiveDpr(realDt) {
  frameAccum += realDt;
  frameSamples++;
  if (frameAccum >= 0.6) {
    const avgMs = (frameAccum / frameSamples) * 1000;
    fps = Math.round(1000 / Math.max(1, avgMs));
    frameAccum = 0;
    frameSamples = 0;
  }
}

function updatePerfHud(dt) {
  if (!perfHudVisible) return;
  perfHudTimer += dt;
  if (perfHudTimer >= 0.25) {
    perfHudTimer = 0;
    const info = renderer.info.render;
    const resLabel = RES_PRESETS[resolutionPreset]?.label || resolutionPreset;
    $('perfHud').textContent = `${selectedMapId.toUpperCase()} | ${selectedCarId.toUpperCase()} | ${resLabel} ${renderer.domElement.width}×${renderer.domElement.height} (${currentDpr.toFixed(2)}×) | FPS ${fps} | CALLS ${info.calls} | TRIS ${info.triangles}`;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min((now - last) / 1000, 0.1);
  const dt = Math.min(realDt, 0.05);
  last = now;
  const t = now / 1000;

  updateAdaptiveDpr(realDt);

  const trackLen = getTrackLength();
  let renderS = s;
  let renderOffset = offset;
  let renderYaw = yaw;

  if (state === 'playing') {
    elapsed += realDt;
    physAccum = Math.min(physAccum + realDt, FIXED_DT * 6);
    while (physAccum >= FIXED_DT && state === 'playing') {
      prevTotalS = totalS;
      prevOffset = offset;
      prevYaw = yaw;
      updatePhysics(FIXED_DT, false);
      physAccum -= FIXED_DT;
    }
    const alpha = THREE.MathUtils.clamp(physAccum / FIXED_DT, 0, 1);
    const renderTotalS = THREE.MathUtils.lerp(prevTotalS, totalS, alpha);
    renderS = wrapS(renderTotalS, trackLen);
    renderOffset = THREE.MathUtils.lerp(prevOffset, offset, alpha);
    renderYaw = lerpAngle(prevYaw, yaw, alpha);

    const rp = roadAt(renderS);
    playerCar.root.position.set(rp.x + rp.rightX * renderOffset, rp.y + 0.015, rp.z + rp.rightZ * renderOffset);
    playerCar.root.rotation.y = renderYaw;

    if (state === 'playing') {
      hudAccum += realDt;
      const hudStep = isTouch() ? 0.033 : 0;
      if (hudAccum >= hudStep) {
        hudAccum = 0;
        updateHUD(slipAngleDeg, lastGear, isDrifting || comboHold > 0);
      }
    }
  } else if (state === 'finishing') {
    finishTimer -= realDt;
    prevTotalS = totalS; prevOffset = offset; prevYaw = yaw;
    updatePhysics(dt * 0.22, true);
    renderS = s; renderOffset = offset; renderYaw = yaw;
    if (finishTimer <= 0) showResult();
  } else if (state === 'menu') {
    const p = roadAt(s);
    playerCar.root.position.set(p.x, p.y + 0.015, p.z);
    playerCar.root.rotation.y = p.heading;
    playerCar.shell.rotation.z = Math.sin(t * 0.9) * 0.006;
    playerCar.setLightState({ brake: false, drift: false, boost: false }, dt);
    prevTotalS = totalS; prevOffset = offset; prevYaw = p.heading;
    renderS = s; renderOffset = offset; renderYaw = p.heading;
  }

  const targetExposure = (blindAttack && state === 'playing' ? 0.86 : 1.18) + (eventManager.getFlashBoost ? eventManager.getFlashBoost() : 0);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, targetExposure, expAlpha(18.0, dt));
  if (beatJudgeTimer > 0) {
    beatJudgeTimer = Math.max(0, beatJudgeTimer - dt);
    if (beatJudgeTimer <= 0) $('beatJudge')?.classList.remove('show');
  }
  beatFovPunch = THREE.MathUtils.lerp(beatFovPunch, 0, expAlpha(7.5, dt));
  turboFovPunch = THREE.MathUtils.lerp(turboFovPunch, 0, expAlpha(4.8, dt));

  if (rhythmMode) {
    const phase = audio.getBeatPhase();
    const bass = audio.getBassEnergy();
    beatGates.pulse(phase);
    const hit = Math.max(bass * 0.85, Math.pow(Math.max(0, 1 - Math.min(phase, 1 - phase) * 4.6), 2));
    const strip = $('beatStrip');
    if (strip) strip.classList.toggle('hit', hit > 0.35);
    const p1 = phase * 50;
    const p2 = ((phase + 0.5) % 1) * 50;
    const l1 = $('beatL1'), r1 = $('beatR1'), l2 = $('beatL2'), r2 = $('beatR2');
    if (l1 && r1 && l2 && r2) {
      l1.style.left = `${p1}%`;
      r1.style.right = `${p1}%`;
      l2.style.left = `${p2}%`;
      r2.style.right = `${p2}%`;
      l1.style.opacity = r1.style.opacity = `${0.35 + (p1 / 50) * 0.65}`;
      l2.style.opacity = r2.style.opacity = `${0.25 + (p2 / 50) * 0.55}`;
    }
  }
  updateCamera(dt, t, renderS, renderOffset, renderYaw);
  world.updateLights(renderS, dt, camera.position);

  // 更新跑图突发事件（录制 AI 模式保持纯净赛道免干扰；正常竞速发车 2.2s 后激活）
  const evOut = eventManager.update(dt, {
    mapId: selectedMapId,
    s: renderS,
    offset: renderOffset,
    speed,
    trackLen,
    crosswalks: world.getCrosswalks ? world.getCrosswalks() : [],
    playing: state === 'playing',
    disabled: mode === 'record_ai',
    elapsed,
  });
  activeEventBanner = evOut.banner;
  for (const ev of evOut.events) {
    if (ev.type === 'lightning_hit') {
      shockTimer = 1.25;
      speed = Math.max(42, speed * 0.7);
      addTrauma(0.42);
      effects.spark(playerCar.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)), null, 18, 1.4);
      audio.playEventSfx('zap');
      notify('LIGHTNING STRIKE  //  惨遭雷劈短路减速！', true);
      bankCombo();
    } else if (ev.type === 'lightning_dodge') {
      combo += ev.score * multiplier;
      comboHold = Math.max(comboHold, 2.5);
      boostEnergy = Math.min(1, boostEnergy + ev.nitro);
      runCredits += ev.credits;
      audio.playEventSfx('thunder');
      audio.playEventSfx('dodge');
      notify(`THUNDER DODGE  //  极限避雷 +${ev.credits} CR`, true);
    } else if (ev.type === 'lightning_ambient') {
      audio.playEventSfx('thunder');
    } else if (ev.type === 'ped_hit') {
      const isThanos = ev.kind === 'thanos';
      speed = Math.max(38, speed * (isThanos ? 0.56 : 0.78));
      addTrauma(isThanos ? 0.55 : 0.3);
      effects.spark(ev.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), null, 14, 1.2);
      audio.playEventSfx(isThanos ? 'thanosHit' : 'penguinHit');
      notify(isThanos ? 'THANOS SNAP  //  撞上灭霸！稳如泰山' : 'PENGUIN BONK  //  撞飞凑企鹅！', true);
      bankCombo();
    } else if (ev.type === 'ped_dodge') {
      combo += ev.score * multiplier;
      multiplier = Math.min(6, multiplier + 0.35);
      comboHold = Math.max(comboHold, 2.6);
      boostEnergy = Math.min(1, boostEnergy + ev.nitro);
      runCredits += ev.credits;
      audio.playEventSfx('dodge');
      notify(`CLOSE CALL  //  丝滑避让${ev.name} +${ev.credits} CR`, true);
    }
  }

  rain.update(dt, state === 'playing' ? speed : 28, state === 'playing' ? renderYaw : roadAt(renderS).heading, inTunnelNow);
  effects.update(dt);

  if (lastNotice && now - lastNotice > 1450) $('toast').classList.remove('show');
  renderer.render(scene, camera);
  updatePerfHud(realDt);
}

function resize() {
  const nowLandscape = innerWidth > innerHeight;
  if (nowLandscape !== lastLayoutLandscape) {
    lastLayoutLandscape = nowLandscape;
    clearAllInputs(true);
  }
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  targetDpr = getTargetDpr();
  currentDpr = targetDpr;
  renderer.setPixelRatio(currentDpr);
  renderer.setSize(innerWidth, innerHeight);
  if (isTouch() && !autoGasUserToggled) {
    autoGas = true;
    syncTouchControls();
  }
  syncBgmUI();
  syncFullscreenUI();
  syncOrientationUI();
  syncResolutionUI();
  if (state === 'playing') $('touch').classList.toggle('hidden', !isTouch());
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => {
  clearAllInputs(true);
  setTimeout(resize, 80);
});
try {
  screen.orientation?.addEventListener?.('change', () => {
    clearAllInputs(true);
    setTimeout(resize, 60);
  });
} catch {}
for (const evName of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(evName, () => {
    clearAllInputs(true);
    syncFullscreenUI();
    setTimeout(resize, 60);
  });
}
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (e.code === 'Escape' && $('copyModal')?.classList.contains('is-open')) {
      setOverlayOpen($('copyModal'), false);
    }
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'].includes(e.code)) e.preventDefault();
  if (e.code === 'F3') { perfHudVisible = !perfHudVisible; $('perfHud')?.classList.toggle('hidden', !perfHudVisible); return; }
  if (e.code === 'KeyC') { cycleCamera(); return; }
  if (e.code === 'KeyG') { toggleRacingLine(); return; }
  if (e.code === 'KeyL' && state === 'playing') { toggleHeadlights(); return; }
  if (e.code === 'KeyR' && (state === 'playing' || state === 'paused' || state === 'result')) { start(); return; }
  if (state === 'playing' && audio.bgmEnabled && !audio.muted && audio.bgmEl?.paused) {
    audio.startBgm(false);
  }
  keys.add(e.code);
  if (e.code === 'Escape') {
    if ($('copyModal')?.classList.contains('is-open')) { setOverlayOpen($('copyModal'), false); return; }
    if (activeDrawer) { closeDrawers(); return; }
    if (quickConfigOpen) { toggleQuickConfig(false); return; }
    pause();
    return;
  }
  if (e.code === 'KeyP') pause();
  if (e.code === 'Enter' && (state === 'menu' || state === 'result') && !activeDrawer) launchFromMenu();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { clearAllInputs(true); if (state === 'playing') pause(); });
window.addEventListener('pagehide', () => { clearAllInputs(true); if (state === 'playing') pause(); });
document.addEventListener('visibilitychange', () => {
  clearAllInputs(true);
  if (document.hidden) {
    if (state === 'playing') {
      pause();
    } else {
      audio.suspend();
    }
  } else if (state !== 'paused' && audio.bgmEnabled && !audio.muted) {
    audio.resume();
  }
});

// 左下双大转向舵垫 + 右下多点触控按钮：统一按 pointerId 独立追踪与全局兜底清理，杜绝多指/失焦/旋转卡键
const steerPad = $('steerPad');
let activeSteerPointerId = null;

function updateSteerPointer(pointerId, clientX) {
  if (!steerPad) return;
  const rect = steerPad.getBoundingClientRect();
  const ctl = clientX < rect.left + rect.width * 0.5 ? 'left' : 'right';
  activeTouchPointers.set(pointerId, { kind: 'steer', control: ctl, btn: steerPad });
  syncTouchFromPointers();
}

function releaseTouchPointer(pointerId) {
  if (!activeTouchPointers.has(pointerId)) return;
  activeTouchPointers.delete(pointerId);
  if (activeSteerPointerId === pointerId) activeSteerPointerId = null;
  syncTouchFromPointers();
}

const touchOverlay = $('touch');
if (touchOverlay) {
  touchOverlay.addEventListener('contextmenu', (e) => e.preventDefault());
}

if (steerPad) {
  steerPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activeSteerPointerId = e.pointerId;
    try { steerPad.setPointerCapture(e.pointerId); } catch {}
    updateSteerPointer(e.pointerId, e.clientX);
  });
  steerPad.addEventListener('pointermove', (e) => {
    if (!activeTouchPointers.has(e.pointerId)) return;
    const rec = activeTouchPointers.get(e.pointerId);
    if (rec?.kind !== 'steer') return;
    e.preventDefault();
    updateSteerPointer(e.pointerId, e.clientX);
  });
  steerPad.addEventListener('pointerup', (e) => releaseTouchPointer(e.pointerId));
  steerPad.addEventListener('pointercancel', (e) => releaseTouchPointer(e.pointerId));
  steerPad.addEventListener('lostpointercapture', (e) => releaseTouchPointer(e.pointerId));
}

for (const btn of document.querySelectorAll('#touch .touch-right-wrap [data-control]')) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    activeTouchPointers.set(e.pointerId, { kind: 'btn', control: btn.dataset.control, btn });
    syncTouchFromPointers();
  });
  const onRelease = (e) => releaseTouchPointer(e.pointerId);
  btn.addEventListener('pointerup', onRelease);
  btn.addEventListener('pointercancel', onRelease);
  btn.addEventListener('lostpointercapture', onRelease);
}

// 全局指针兜底释放：防止手指在按钮外松开或跨全屏边界时丢失元素级 pointerup 导致卡键
window.addEventListener('pointerup', (e) => releaseTouchPointer(e.pointerId), { capture: true, passive: true });
window.addEventListener('pointercancel', (e) => releaseTouchPointer(e.pointerId), { capture: true, passive: true });
window.addEventListener('touchcancel', () => clearAllInputs(true), { capture: true, passive: true });

$('autoGasBtn')?.addEventListener('click', (e) => { e.preventDefault(); autoGasUserToggled = true; autoGas = !autoGas; syncTouchControls(); });
$('lightBtn')?.addEventListener('click', (e) => { e.preventDefault(); toggleHeadlights(); });

for (const btn of document.querySelectorAll('[data-map]')) {
  btn.addEventListener('click', () => {
    selectedMapId = btn.dataset.map;
    document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b === btn));
    triggerJelly(btn);
    triggerJelly($('pillMap'));
    rebuildWorld();
  });
}
function syncModeRows() {
  $('aiCountRow')?.classList.toggle('hidden', mode !== 'race');
  $('aiDiffRow')?.classList.toggle('hidden', mode !== 'race');
  $('lapsRow')?.classList.toggle('hidden', mode === 'record_ai');
  syncRecordedAiUI();
}

for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('selected', b === btn));
    triggerJelly(btn);
    triggerJelly($('pillMode'));
    syncModeRows();
  });
}
for (const btn of document.querySelectorAll('[data-laps]')) {
  btn.addEventListener('click', () => {
    totalLaps = Math.max(1, Number(btn.dataset.laps) || 3);
    document.querySelectorAll('[data-laps]').forEach((b) => b.classList.toggle('selected', b === btn));
    triggerJelly(btn);
    triggerJelly($('pillLaps'));
    syncSummaryBar();
  });
}
for (const btn of document.querySelectorAll('[data-ai]')) {
  btn.addEventListener('click', () => {
    aiCount = Number(btn.dataset.ai) || 2;
    document.querySelectorAll('[data-ai]').forEach((b) => b.classList.toggle('selected', b === btn));
    triggerJelly(btn);
    triggerJelly($('pillAi'));
    syncSummaryBar();
  });
}
for (const btn of document.querySelectorAll('[data-aidiff]')) {
  btn.addEventListener('click', () => {
    aiDifficulty = btn.dataset.aidiff || 'pro';
    document.querySelectorAll('[data-aidiff]').forEach((b) => b.classList.toggle('selected', b === btn));
    triggerJelly(btn);
    triggerJelly($('pillAi'));
    syncSummaryBar();
  });
}

// 状态胶囊条与快捷配置浮条交互
for (const pill of document.querySelectorAll('#raceSummaryBar .summary-pill')) {
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleQuickConfig();
  });
}
$('closeQuickConfig')?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleQuickConfig(false);
});
document.addEventListener('pointerdown', (e) => {
  if (!quickConfigOpen) return;
  const pop = $('quickConfigPop');
  const bar = $('raceSummaryBar');
  if (pop?.contains(e.target) || bar?.contains(e.target)) return;
  toggleQuickConfig(false);
});

// 车库属性改装折叠 + 独立设置/亲录抽屉
$('toggleGarageDetails')?.addEventListener('click', () => {
  setGarageExpanded(!garageExpanded);
  triggerJelly($('carInfoCard'));
});
$('openSettingsBtn')?.addEventListener('click', () => openDrawer('settings'));
$('openRecorderBtn')?.addEventListener('click', () => openDrawer('recorder'));
$('aceStatusHint')?.addEventListener('click', () => openDrawer('recorder'));
$('drawerBackdrop')?.addEventListener('click', closeDrawers);
for (const closeBtn of document.querySelectorAll('[data-close-drawer]')) {
  closeBtn.addEventListener('click', closeDrawers);
}
$('goRecordAiBtn')?.addEventListener('click', () => {
  mode = 'record_ai';
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('selected', b.dataset.mode === 'record_ai'));
  syncModeRows();
  launchFromMenu();
});
$('exportAiBtn')?.addEventListener('click', () => {
  const json = exportRecordedAiJson(selectedMapId);
  if (!getRecordedAiList(selectedMapId).length) {
    notify('当前地图尚无亲录 AI 数据，请先录制 1 圈', true);
    return;
  }
  openCopyFallbackModal(json, '复制当前地图亲录 AI 数据（JSON，可发给朋友导入）：');
});
$('importAiBtn')?.addEventListener('click', () => {
  openInputModal({
    title: '导入亲录 AI 数据',
    hint: '粘贴此前导出的亲录 AI JSON 字符串，点击确认导入当前地图：',
    placeholder: '[{"id":"rec_...","frames":[...]}]',
    onConfirm(raw) {
      const n = importRecordedAiJson(selectedMapId, raw);
      syncRecordedAiUI();
      notify(n > 0 ? `已导入 ${n} 条亲录 AI 对手数据` : '导入失败：JSON 格式无效', true);
      return n > 0;
    },
  });
});
$('clearAiBtn')?.addEventListener('click', () => {
  clearRecordedAi(selectedMapId);
  syncRecordedAiUI();
  notify('已清空当前地图的亲录 AI 数据', true);
});

function syncBgmUI() {
  const on = audio.bgmEnabled;
  if ($('bgmBtn')) $('bgmBtn').textContent = isTouch() ? (on ? '♪BGM' : '♪OFF') : (on ? 'BGM ON' : 'BGM OFF');
  const mb = $('bgmMenuToggle');
  if (mb) {
    mb.textContent = on ? 'BGM: 开' : 'BGM: 关';
    mb.classList.toggle('selected', on);
  }
  const hint = $('bgmUnlockHint');
  if (hint) {
    const needShow = on && !audio.muted && audio.bgmNeedsUnlock && (!audio.bgmEl || audio.bgmEl.paused);
    hint.classList.toggle('hidden', !needShow);
  }
}
audio.onBgmStateChange = syncBgmUI;
function tryUnlockBgmOnFirstGesture() {
  if (state === 'paused') return;
  if (audio.bgmEnabled && !audio.muted && (audio.bgmNeedsUnlock || !audio.bgmEl || audio.bgmEl.paused)) {
    audio.unlockBgm();
  }
}
window.addEventListener('pointerdown', tryUnlockBgmOnFirstGesture, { capture: true, passive: true });
window.addEventListener('keydown', tryUnlockBgmOnFirstGesture, { capture: true, passive: true });
$('bgmUnlockHint')?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlockBgm();
  syncBgmUI();
});
function toggleBgm() {
  audio.start();
  audio.setBgmEnabled(!audio.bgmEnabled);
  syncBgmUI();
  triggerJelly($('bgmMenuToggle'));
  notify(audio.bgmEnabled ? 'BGM ON  //  Tokyo Drift (127 BPM)' : 'BGM OFF  //  纯引擎与雨声', true);
}
$('bgmBtn')?.addEventListener('click', (e) => { e.preventDefault(); toggleBgm(); });
$('bgmMenuToggle')?.addEventListener('click', toggleBgm);
for (const btn of document.querySelectorAll('[data-quality]')) {
  btn.addEventListener('click', () => setQuality(btn.dataset.quality));
}
for (const btn of document.querySelectorAll('[data-res]')) {
  btn.addEventListener('click', () => setResolutionPreset(btn.dataset.res));
}
$('menuFullscreenBtn')?.addEventListener('click', () => toggleFullscreen(isTouch()));
$('fullscreenBtn')?.addEventListener('click', (e) => { e.preventDefault(); toggleFullscreen(isTouch()); });
$('rotateFullscreenBtn')?.addEventListener('click', () => {
  rotateHintDismissed = true;
  syncOrientationUI();
  toggleFullscreen(true);
});
$('dismissRotateBtn')?.addEventListener('click', () => {
  rotateHintDismissed = true;
  syncOrientationUI();
});
for (const btn of document.querySelectorAll('.car-chip')) {
  btn.addEventListener('click', () => switchCar(btn.dataset.car));
}

$('start').onclick = launchFromMenu;
$('restart').onclick = start;
$('backMenu').onclick = returnToMenu;
$('pauseMenu').onclick = returnToMenu;
$('pause').onclick = pause;
$('resume').onclick = pause;
$('mute').onclick = () => { audio.setMuted(!audio.muted); $('mute').textContent = audio.muted ? '♫ OFF' : '♫ ON'; };

$('camBtn')?.addEventListener('click', (e) => { e.preventDefault(); cycleCamera(); });
$('motionToggle')?.addEventListener('click', () => {
  reduceMotion = !reduceMotion;
  try { localStorage.setItem('akina01_reduce_motion', reduceMotion ? '1' : '0'); } catch {}
  syncPrefsUI();
  triggerJelly($('motionToggle'));
});

/** 通用果冻弹窗：既用于非 HTTPS 复制/导出兜底，也用于导入亲录 JSON 与 Ghost 挑战码（彻底取代 window.prompt） */
let copyModalConfirmHandler = null;
function openCopyFallbackModal(text, hint, title = '复制分享数据') {
  copyModalConfirmHandler = null;
  const modal = $('copyModal');
  const inp = $('copyModalInput');
  const h = $('copyModalHint');
  const t = $('copyModalTitle');
  if (t) t.textContent = title;
  if (h && hint) h.textContent = hint;
  $('copyModalSelectBtn')?.classList.remove('hidden');
  $('copyModalConfirmBtn')?.classList.add('hidden');
  if (modal && inp) {
    inp.readOnly = true;
    inp.placeholder = '';
    inp.value = text;
    setOverlayOpen(modal, true);
    requestAnimationFrame(() => { inp.focus(); inp.select(); });
  }
}

function openInputModal({ title, hint, placeholder = '', onConfirm }) {
  copyModalConfirmHandler = onConfirm || null;
  const modal = $('copyModal');
  const inp = $('copyModalInput');
  const h = $('copyModalHint');
  const t = $('copyModalTitle');
  if (t) t.textContent = title || '导入数据';
  if (h) h.textContent = hint || '';
  $('copyModalSelectBtn')?.classList.add('hidden');
  $('copyModalConfirmBtn')?.classList.remove('hidden');
  if (modal && inp) {
    inp.readOnly = false;
    inp.placeholder = placeholder;
    inp.value = '';
    setOverlayOpen(modal, true);
    requestAnimationFrame(() => inp.focus());
  }
}

async function copyTextSafe(text) {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    } catch {}
  }
  let execOk = false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    execOk = !!document.execCommand('copy');
    document.body.removeChild(ta);
  } catch {}
  if (execOk && window.isSecureContext) return 'execCommand';
  openCopyFallbackModal(
    text,
    execOk
      ? '已尝试写入剪贴板（非 HTTPS 环境如未生效，可点一键复制或按 Ctrl+C）：'
      : '当前非 HTTPS 环境限制自动复制，请点击一键复制或按 Ctrl+C：'
  );
  return execOk ? 'execCommand+modal' : 'manual';
}

$('copyModalClose')?.addEventListener('click', () => {
  copyModalConfirmHandler = null;
  setOverlayOpen($('copyModal'), false);
});
$('copyModalConfirmBtn')?.addEventListener('click', () => {
  const inp = $('copyModalInput');
  const val = inp?.value?.trim() || '';
  if (!val) {
    notify('请先粘贴内容再确认导入', true);
    return;
  }
  const ok = copyModalConfirmHandler ? copyModalConfirmHandler(val) : true;
  if (ok !== false) {
    copyModalConfirmHandler = null;
    setOverlayOpen($('copyModal'), false);
  }
});
$('copyModalSelectBtn')?.addEventListener('click', () => {
  const inp = $('copyModalInput');
  if (!inp) return;
  inp.focus();
  inp.select();
  inp.setSelectionRange(0, inp.value.length);
  let ok = false;
  try { ok = !!document.execCommand('copy'); } catch {}
  notify(ok ? '已复制分享内容' : '已全选，请按 Ctrl+C 复制', true);
});

$('challengeRecAiBtn')?.addEventListener('click', () => {
  mode = 'race';
  aiDifficulty = 'ace';
  if (lastRecordedEntry) setPreferredRecordedAi(selectedMapId, lastRecordedEntry.id);
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('selected', b.dataset.mode === 'race'));
  document.querySelectorAll('[data-aidiff]').forEach((b) => b.classList.toggle('selected', b.dataset.aidiff === 'ace'));
  syncModeRows();
  start();
});

$('copyGhostBtn')?.addEventListener('click', async () => {
  if (mode === 'record_ai') {
    const json = exportRecordedAiJson(selectedMapId);
    openCopyFallbackModal(json, '复制当前地图亲录 AI 数据（JSON，可发给朋友导入）：');
    return;
  }
  if (!lastGhostCode) { notify('暂无可分享的跑圈记录', true); return; }
  const url = buildGhostShareUrl(lastGhostCode, selectedMapId, selectedCarId);
  const via = await copyTextSafe(url);
  if (via === 'clipboard' || via === 'execCommand') notify('已复制 Ghost 分享链接', true);
  else notify('已打开 Ghost 分享链接弹窗', true);
});
$('importGhostBtn')?.addEventListener('click', () => {
  openInputModal({
    title: '导入 Ghost 残影挑战码',
    hint: '粘贴好友发来的 Ghost 分享链接或挑战码，载入全息幽灵车同场对决：',
    placeholder: 'https://.../?ghost=... 或纯挑战码',
    onConfirm(input) {
      const g = decodeGhost(input);
      if (!g) {
        notify('无效的 Ghost 挑战码', true);
        return false;
      }
      activeGhost = g;
      if (MAPS[g.map] && g.map !== selectedMapId) {
        selectedMapId = g.map;
        document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b.dataset.map === selectedMapId));
        rebuildWorld();
      }
      syncGhostUI();
      notify(`已载入残影 (${g.car.toUpperCase()})`, true);
      return true;
    },
  });
});
$('clearGhostBtn')?.addEventListener('click', () => {
  activeGhost = null;
  syncGhostUI();
  notify('已清除外部残影', true);
});
function toggleSteerMode() {
  steerMode = steerMode === 'arcade' ? 'manual' : 'arcade';
  const btn = $('steerModeToggle');
  if (btn) {
    btn.textContent = steerMode === 'arcade' ? '操控: 轻盈街机' : '操控: 硬核手动';
    btn.classList.toggle('selected', steerMode === 'arcade');
    triggerJelly(btn);
  }
}
$('steerModeToggle')?.addEventListener('click', toggleSteerMode);

function toggleRacingLine() {
  racingLineOn = !racingLineOn;
  world.setRacingLineVisible?.(racingLineOn);
  const btn = $('racingLineToggle');
  if (btn) {
    btn.textContent = racingLineOn ? '走线引导: 开' : '走线引导: 关';
    btn.classList.toggle('selected', racingLineOn);
    triggerJelly(btn);
  }
  if (state === 'playing') notify(racingLineOn ? 'RACING LINE  //  走线引导已开启' : 'RACING LINE  //  走线引导已关闭', true);
}
$('racingLineToggle')?.addEventListener('click', toggleRacingLine);
$('gimmickToggle')?.addEventListener('click', () => {
  gimmickEnabled = !gimmickEnabled;
  const gt = $('gimmickToggle');
  if (gt) {
    gt.textContent = gimmickEnabled ? '车型机制: 开' : '车型机制: 关';
    gt.classList.toggle('selected', gimmickEnabled);
    triggerJelly(gt);
  }
});
$('rhythmToggle')?.addEventListener('click', () => {
  rhythmMode = !rhythmMode;
  audio.setRhythmMode(rhythmMode);
  beatGates.setVisible(rhythmMode);
  $('beatStrip')?.classList.toggle('hidden', !rhythmMode);
  const rt = $('rhythmToggle');
  if (rt) {
    rt.textContent = rhythmMode ? '卡拍漂移: 开' : '卡拍漂移: 关';
    rt.classList.toggle('selected', rhythmMode);
    triggerJelly(rt);
  }
});

document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('selected', b.dataset.quality === quality));
syncResolutionUI();
syncFullscreenUI();
syncOrientationUI();
syncPrefsUI();

// 仅在开发模式或显式携带 ?debug=1 参数时暴露调试/自动化验收接口，防止线上普通玩家误触作弊接口
const __DEBUG_ENABLED__ = import.meta.env.DEV || /(?:^|[?&])debug=1(?:&|$)/.test(location.search);
if (__DEBUG_ENABLED__) window.__AKINA__ = {
  get state() {
    return {
      map: selectedMapId,
      car: selectedCarId,
      mode,
      camMode,
      reduceMotion,
      blindAttack,
      aiCount,
      rank: playerRank,
      quality,
      state,
      s,
      totalS,
      trackLength: getTrackLength(),
      lap: currentLap,
      totalLaps,
      lapTimes: lapTimes.slice(),
      bestLap: bestLapTime,
      speed,
      rpm: rpmNorm,
      gear: lastGear,
      score,
      combo,
      multiplier,
      boostEnergy,
      drifting: isDrifting,
      driftCharge,
      turboBurstTimer,
      gutter: isGutter,
      inTunnel: inTunnelNow,
      elapsed,
      offset,
      yaw,
      velHeading,
      slipAngleDeg,
      zoneId: roadAt(s).zoneId,
      zoneName: roadAt(s).zoneName,
      roadHalf: roadAt(s).roadHalf,
      apexHits,
      padHits,
      overtakes,
      isSlipstream,
      racingLineOn,
      steerMode,
      shockTimer,
      aiDifficulty,
      aceBase: (() => {
        const p = getPreferredRecordedAi(selectedMapId);
        return p ? { id: p.id, name: p.name, carId: p.carId, lapTime: p.lapTime } : null;
      })(),
      recordedAiCount: getRecordedAiList(selectedMapId).length,
      aiRecFrameCount: aiRecFrames.length,
      activeDrawer,
      quickConfigOpen,
      garageExpanded,
      suspension: {
        roll: +suspRoll.toFixed(4),
        pitch: +suspPitch.toFixed(4),
        totalPitch: +playerCar.shell.rotation.x.toFixed(4),
        heave: +suspHeave.toFixed(4),
      },
      nitroState: {
        energy: +boostEnergy.toFixed(3),
        boosting: isBoosting,
        lockout: +nitroLockoutTimer.toFixed(2),
        emptyFlash: +nitroEmptyFlashTimer.toFixed(2),
        emptyCount: nitroEmptyCount,
      },
      credits: getCredits(),
      runCredits,
      upgrades: getUpgradeSnapshot(selectedCarId),
      events: eventManager.getStats(),
      audioDiag: audio.getDiagnostics(),
      aiSummary: aiRacers.map((a) => ({ id: a.id, name: a.name, recorded: !!a.recorded, boosting: !!a.boosting, boostEnergy: +(a.boostEnergy || 0).toFixed(2), s: Math.round(a.s), totalS: Math.round(a.totalS), gap: Math.round(a.totalS - totalS), speed: Math.round(a.speed), offset: Number(a.offset.toFixed(2)) })),
      fps,
      dpr: currentDpr,
      resolutionPreset,
      renderWidth: renderer.domElement.width,
      renderHeight: renderer.domElement.height,
      antialias: !!renderer.getContextAttributes?.()?.antialias,
      isFullscreen: !!getFullscreenElement(),
      isTouch: isTouch(),
      isMobileLandscape: isMobileLandscape(),
      isMobilePortrait: isMobilePortrait(),
      activeInputs: {
        keys: Array.from(keys),
        touch: Array.from(touch),
        pointerCount: activeTouchPointers.size,
        pressedDomCount: document.querySelectorAll('#touch .pressed').length,
      },
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      autoGas,
      wheelCount: playerCar.wheelCount,
      wheelReport: playerCar.wheelReport,
      lastGhostCodeReady: !!lastGhostCode,
    };
  },
  setResolution(preset) {
    setResolutionPreset(preset);
    return { resolutionPreset, dpr: currentDpr, width: renderer.domElement.width, height: renderer.domElement.height };
  },
  clearAllInputs() {
    clearAllInputs(true);
    return { keys: keys.size, touch: touch.size, pointers: activeTouchPointers.size };
  },
  inspectAudio(carId = selectedCarId) {
    const spec = getCarSpec(carId);
    audio.setCarProfile(spec.audioProfile);
    audio.start();
    audio.update(190, 1, 20, 4, true, 0.9);
    const diag = audio.getDiagnostics();
    const out = {
      carId,
      kind: diag.kind,
      baseHz: diag.baseHz,
      maxHz: diag.maxHz,
      maxCutoffHz: diag.maxCutoffHz,
      masterLpfHz: audio.masterWarmLpf?.frequency?.value ?? diag.masterLpfHz,
      lastTargets: diag.lastTargets,
      engineOscTypes: audio.engineOscs.map((o) => o.osc.type),
      evSubType: audio.evOscSub?.type ?? null,
      evHumType: audio.evOscHum?.type ?? null,
      rollFilterHz: audio.rollFilter?.frequency?.value ?? null,
    };
    audio.setCarProfile(getCarSpec(selectedCarId).audioProfile);
    return out;
  },
  testCopyFallback(sampleUrl = 'http://198.18.0.1:4173/?ghost=TEST_DEMO') {
    openCopyFallbackModal(sampleUrl, '非 HTTPS 兜底复制弹窗实测：');
  },
  buyUpgrade(carId = selectedCarId, statKey = 'engine') {
    const res = buyUpgrade(carId, statKey);
    refreshMenuMeta();
    return res;
  },
  triggerEvent(kind = 'thanos') {
    return eventManager.forceTrigger(kind, {
      s,
      offset,
      trackLen: getTrackLength(),
      crosswalks: world.getCrosswalks ? world.getCrosswalks() : [],
    });
  },
  completeRecordLapNow() {
    if (mode !== 'record_ai' || state !== 'playing') return null;
    sectorMask = 7;
    totalS = getTrackLength() + 1;
    handleLapCompletion(getTrackLength());
    return lastRecordedEntry;
  },
  // 供自动化自检与实机定位截图使用
  setInput(code, down) {
    if (down) keys.add(code);
    else keys.delete(code);
  },
  clearInput() {
    keys.clear();
    touch.clear();
  },
  jumpTo(targetS, targetOffset = 0, targetSpeed = 135, yawDelta = 0) {
    const trackLen = getTrackLength();
    const wrapped = wrapS(targetS, trackLen);
    totalS = (currentLap - 1) * trackLen + wrapped;
    prevTotalS = totalS;
    s = wrapped;
    offset = targetOffset;
    prevOffset = offset;
    speed = targetSpeed;
    const p = roadAt(s);
    yaw = wrapAngle(p.heading + yawDelta);
    velHeading = p.heading;
    prevYaw = yaw;
    camHeading = p.heading;
    lateral = -Math.sin(yawDelta) * (speed / 3.6);
    slipAngleDeg = Math.abs(wrapAngle(yaw - velHeading)) * (180 / Math.PI);
    introTimer = 0;
    camReady = false;
    tailHistory.length = 0;
  },
};

refreshMenuMeta();
reset();
audio.setMenuAmbient(true);
audio.bootEarlyBgm();
syncBgmUI();
requestAnimationFrame(frame);
