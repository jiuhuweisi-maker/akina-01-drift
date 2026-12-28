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
} from './world.js';
import { CARS, getCarSpec, AI_LIGHT_POOL, loadCarPrototype, createCarRig } from './cars.js';
import { AudioEngine } from './audio.js';
import { encodeGhost, decodeGhost, readGhostFromUrl, buildGhostShareUrl, sampleGhostFrame, createHologramGhostMesh } from './ghost.js';

const $ = (id) => document.getElementById(id);

function isTouch() {
  return matchMedia('(pointer:coarse)').matches || innerWidth < 750;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 460);
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch(), powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

let quality = isTouch() ? 'low' : 'high';
function getTargetDpr() {
  const maxDpr = quality === 'low' ? (isTouch() ? 1.0 : 1.05) : (isTouch() ? 1.2 : 1.5);
  return Math.min(devicePixelRatio || 1, maxDpr);
}
let currentDpr = getTargetDpr();
let targetDpr = currentDpr;
renderer.setPixelRatio(currentDpr);
renderer.setSize(innerWidth, innerHeight);
$('game').appendChild(renderer.domElement);

// 全局状态
let selectedMapId = 'akina';
let selectedCarId = 'ae86';
let mode = 'timeattack'; // 'timeattack' | 'race'
let totalLaps = 3;
let aiCount = 2;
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
if (activeGhost && MAPS[activeGhost.map]) {
  selectedMapId = activeGhost.map;
  setActiveMap(selectedMapId);
  world.dispose();
  world = createWorld(scene, renderer, selectedMapId, quality);
}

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
  const chosenIds = [];
  for (let i = 0; i < aiCount; i++) {
    chosenIds.push(pool[i % pool.length] || 'ae86');
  }
  const tints = [0x5ed4ff, 0xff7096, 0xffcb68];
  for (let i = 0; i < aiCount; i++) {
    const cid = chosenIds[i];
    const spec = getCarSpec(cid);
    const rig = createCarRig(scene, { isAi: true, aiTint: tints[i % tints.length] });
    const startTotalS = 14 + i * 10;
    const startS = wrapS(startTotalS, trackLen);
    const startOff = (i % 2 === 0 ? 1 : -1) * 2.4;
    const ai = {
      id: i,
      carId: cid,
      name: spec.shortName,
      rig,
      totalS: startTotalS,
      s: startS,
      lap: 1,
      offset: startOff,
      targetOffset: startOff,
      speed: 74,
      yaw: roadAt(startS).heading,
      lateral: 0,
      history: [],
      trailClock: 0,
      skill: 0.94 + i * 0.045,
      finished: false,
      finishTime: 0,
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

function refreshMenuMeta() {
  const rec = records[selectedMapId] || { bestScore: 0, bestLap: 0 };
  const pbEl = $('pbSummary');
  if (pbEl) {
    pbEl.textContent = rec.bestLap > 0 ? `BEST LAP ${fmtLapTime(rec.bestLap)}` : 'BEST —';
  }
  const spec = getCarSpec(selectedCarId);
  if ($('carTitle')) $('carTitle').textContent = spec.name;
  if ($('carTag')) $('carTag').textContent = spec.tag;
  if ($('statSpeed')) $('statSpeed').style.width = `${spec.stats.speed}%`;
  if ($('statDrift')) $('statDrift').style.width = `${spec.stats.drift}%`;
  if ($('statGrip')) $('statGrip').style.width = `${spec.stats.grip}%`;
  if ($('statBoost')) $('statBoost').style.width = `${spec.stats.boost}%`;
}

// 输入与车辆物理状态
const keys = new Set();
const touch = new Set();
let autoGas = isTouch();
let s = 0;
let offset = 0;
let speed = 64;
let yaw = roadAt(0).heading;
let lateral = 0;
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
let inTunnelNow = false;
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

function lerpAngle(a, b, t) {
  const diff = THREE.MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI;
  return a + diff * t;
}

function addTrauma(amount) {
  trauma = Math.min(1, trauma + amount);
}

function syncTouchControls() {
  const autoBtn = $('autoGasBtn');
  if (autoBtn) {
    autoBtn.textContent = autoGas ? 'AUTO GAS: ON' : 'AUTO GAS: OFF';
    autoBtn.classList.toggle('active', autoGas);
  }
  const mainBtn = $('touchMainBtn');
  if (mainBtn) {
    if (autoGas) {
      mainBtn.dataset.control = 'slow';
      mainBtn.textContent = 'BRAKE';
      mainBtn.classList.add('is-brake');
    } else {
      mainBtn.dataset.control = 'gas';
      mainBtn.textContent = 'GO';
      mainBtn.classList.remove('is-brake');
    }
    touch.delete('gas');
    touch.delete('slow');
    mainBtn.classList.remove('pressed');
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
  beatGates.rebuild(selectedMapId);
  beatGates.setVisible(rhythmMode);
  totalS = 0;
  prevTotalS = 0;
  s = 0;
  offset = 0;
  yaw = roadAt(s).heading;
  refreshMenuMeta();
}

function switchCar(carId) {
  selectedCarId = carId;
  const spec = getCarSpec(carId);
  audio.setCarProfile(spec.audioProfile);
  document.querySelectorAll('.car-chip').forEach((el) => el.classList.toggle('selected', el.dataset.car === carId));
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
  targetDpr = getTargetDpr();
  currentDpr = Math.min(currentDpr, targetDpr);
  renderer.setPixelRatio(currentDpr);
  world.setQuality(quality);
  rain.setQuality(quality);
  effects.setQuality(quality);
  document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('selected', b.dataset.quality === quality));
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
  prevYaw = yaw;
  camHeading = yaw;
  lateral = 0;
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
  inTunnelNow = false;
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
  reset();
  state = 'playing';
  introTimer = reduceMotion ? 0 : 0.9;
  $('menu').classList.add('hidden');
  $('result').classList.add('hidden');
  $('pauseScreen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch());
  const mapName = getActiveMap().name;
  $('modeLabel').textContent = mode === 'race' ? `${mapName} · VS ${aiCount} AI` : `${mapName} · TIME ATTACK`;
  $('rankBadge')?.classList.toggle('hidden', mode !== 'race');
  audio.start();
  last = performance.now();
}

function returnToMenu() {
  state = 'menu';
  clearAiRacers();
  $('pauseScreen').classList.add('hidden');
  $('result').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('menu').classList.remove('hidden');
  audio.updateGutter(0, 0);
  audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
  audio.suspend();
  totalS = 0;
  prevTotalS = 0;
  s = 0;
  offset = 0;
  yaw = roadAt(0).heading;
  refreshMenuMeta();
}

function beginFinish() {
  if (state !== 'playing') return;
  bankCombo();
  state = 'finishing';
  finishTimer = 1.1;
  $('touch').classList.add('hidden');
  $('timer')?.classList.remove('urgent');
  notify(mode === 'race' ? `FINISH  //  第 ${playerRank} 名` : `FINISH  //  总成绩 ${fmtLapTime(elapsed)}`, true);
}

function showResult() {
  state = 'result';
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('result').classList.remove('hidden');
  audio.updateGutter(0, 0);
  audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
  audio.suspend();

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
  if (mode === 'race') {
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
}

function pause() {
  if (state === 'playing') {
    state = 'paused';
    $('pauseScreen').classList.remove('hidden');
    $('touch').classList.add('hidden');
    audio.updateGutter(0, 0);
    audio.setEnvironment({ inTunnel: false, comboMul: 1, playing: false });
    audio.suspend();
  } else if (state === 'paused') {
    state = 'playing';
    $('pauseScreen').classList.add('hidden');
    $('touch').classList.toggle('hidden', !isTouch());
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

  if (currentLap >= totalLaps) {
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
  const rh = getRoadHalf();
  const trackLen = getTrackLength();
  const finishDist = trackLen * totalLaps;
  let aheadCount = 0;

  for (let i = 0; i < aiRacers.length; i++) {
    const ai = aiRacers[i];
    const gap = ai.totalS - totalS; // >0 AI 领先
    const rubber = THREE.MathUtils.clamp(-gap * 0.0018, -0.14, 0.16);
    const road = roadAt(ai.s);
    const aheadRoad = roadAt(ai.s + 45);
    const kMax = Math.max(Math.abs(road.curvature), Math.abs(aheadRoad.curvature));
    const cornerPenalty = Math.min(0.32, kMax * 16.5);
    const targetSpd = (158 * ai.skill + rubber * 115) * (1 - cornerPenalty);
    ai.speed = THREE.MathUtils.damp(ai.speed, THREE.MathUtils.clamp(targetSpd, 74, 228), 2.3, dt);

    const yieldDist = blindAttack ? 34 : 16;
    if (Math.abs(gap) < yieldDist && (blindAttack ? gap > 0 : Math.abs(ai.offset - offset) < 2.6)) {
      ai.targetOffset = offset >= 0 ? -Math.min(rh - 2.0, 3.8) : Math.min(rh - 2.0, 3.8);
    } else {
      // 贴内线切弯
      const apexSide = Math.abs(aheadRoad.curvature) > 0.005 ? -Math.sign(aheadRoad.curvature) * (rh - 2.4) : Math.sin(elapsed * 0.55 + ai.id * 2) * 1.5;
      ai.targetOffset = THREE.MathUtils.clamp(apexSide, -(rh - 2.0), rh - 2.0);
    }
    ai.offset = THREE.MathUtils.damp(ai.offset, ai.targetOffset, 2.5, dt);
    ai.totalS += (ai.speed / 3.6) * dt;
    ai.s = wrapS(ai.totalS, trackLen);
    ai.lap = Math.min(totalLaps, Math.floor(ai.totalS / trackLen) + 1);

    const p = roadAt(ai.s);
    const driftBias = THREE.MathUtils.clamp(-road.curvature * 14, -0.36, 0.36);
    ai.yaw = lerpAngle(ai.yaw, p.heading + driftBias, 1 - Math.exp(-5.2 * dt));

    ai.rig.root.position.set(p.x + p.rightX * ai.offset, p.y + 0.015, p.z + p.rightZ * ai.offset);
    ai.rig.root.rotation.y = ai.yaw;
    ai.rig.shell.rotation.z = THREE.MathUtils.damp(ai.rig.shell.rotation.z, -driftBias * 0.14, 5, dt);
    ai.rig.updateWheels(ai.speed, driftBias * 1.4, dt);
    const aiDrifting = Math.abs(driftBias) > 0.12;
    ai.rig.setLightState({ brake: cornerPenalty > 0.2, drift: aiDrifting, boost: false }, dt);

    ai.trailClock += dt;
    if (ai.trailClock > 0.035) {
      ai.trailClock = 0;
      ai.history.unshift({ x: ai.rig.root.position.x, y: ai.rig.root.position.y + 0.72, z: ai.rig.root.position.z, heading: ai.yaw });
      if (ai.history.length > ai.rig.trailSegments + 1) ai.history.pop();
    }
    ai.rig.updateTrails(ai.history, { visible: ai.speed > 55, drift: aiDrifting });

    if (ai.totalS > totalS) aheadCount++;
    if (ai.totalS >= finishDist && !ai.finished) { ai.finished = true; ai.finishTime = elapsed; }
  }
  playerRank = aheadCount + 1;
}

function updatePhysics(dt, isSlowMo = false) {
  const trackLen = getTrackLength();
  const rh = getRoadHalf();
  const ph = getCarSpec(selectedCarId).physics;

  const manualBrake = pressed('KeyS', 'ArrowDown', 'slow');
  const handbrake = pressed('Space', 'brake');
  const gas = isSlowMo ? 0 : (pressed('KeyW', 'ArrowUp', 'gas') || (isTouch() && autoGas && !manualBrake) ? 1 : 0);
  const brake = isSlowMo ? 0 : manualBrake ? 1 : 0;
  const boost = !isSlowMo && pressed('ShiftLeft', 'ShiftRight', 'boost') && boostEnergy > 0.03;
  isBoosting = boost;
  const input = isSlowMo ? 0 : (pressed('KeyD', 'ArrowRight', 'right') ? 1 : 0) - (pressed('KeyA', 'ArrowLeft', 'left') ? 1 : 0);

  // 丝滑响应的转向阻尼：入弯干脆，松手干净回中
  steering = THREE.MathUtils.damp(steering, input, input !== 0 ? 10.5 : 13.0, dt);

  // 车型专属平衡机制
  let gimmickSpdMul = 1.0;
  let gimmickDriftMul = 1.0;
  gimmickCooldown = Math.max(0, gimmickCooldown - dt);
  if (gimmickEnabled && !isSlowMo) {
    const latG = Math.abs(lateral) / 6.5;
    if (selectedCarId === 'ae86') {
      const spill = (latG > 1.32 ? (latG - 1.32) * 12 : 0) + (brake ? 9 : 0);
      gimmickVal = THREE.MathUtils.clamp(gimmickVal - spill * dt, 0, 100);
      if (gimmickVal <= 0.1 && gimmickCooldown <= 0) {
        combo *= 0.85;
        gimmickVal = 35;
        gimmickCooldown = 2.8;
        notify('TOFU SPILLED  //  水洒了 -15% 连击', true);
      }
    } else if (selectedCarId === 'maybach') {
      const wake = (latG > 1.12 ? (latG - 1.12) * 16 : 0) + (brake ? 11 : 0);
      const calm = latG < 0.88 && !brake ? 4.0 : 0;
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (calm - wake) * dt, 0, 100);
      if (gimmickVal < 15 && gimmickCooldown <= 0) {
        gimmickCooldown = 3.2;
        notify('VIP AWAKE  //  老板皱眉了', true);
      }
    } else if (selectedCarId === 'model3') {
      const drain = (boost ? 13 : 0) + (gas ? (speed / 225) * 3.5 : 0);
      const regen = (!gas || brake || isDrifting) ? (brake ? 13 : isDrifting ? 11 : 5.5) : 0;
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (regen - drain) * dt, 0, 100);
      if (gimmickVal < 12) gimmickSpdMul = 0.86;
    } else {
      turboVentTimer = Math.max(0, turboVentTimer - dt);
      const heat = (boost ? 20 : 0) + (isDrifting ? 12 : 0) + (gas && speed > 115 ? 5.0 : 0);
      const cool = (boost ? 0 : 9.5) + (turboVentTimer > 0 ? 28 : 0);
      gimmickVal = THREE.MathUtils.clamp(gimmickVal + (heat - cool) * dt, 0, 100);
      if (gimmickVal >= 98 && turboVentTimer <= 0) {
        turboVentTimer = 1.5;
        audio.triggerBov(0.85);
        notify('TURBO OVERHEAT  //  泄压降温', true);
      }
      if (gimmickVal >= 60 && gimmickVal <= 94 && turboVentTimer <= 0) {
        gimmickDriftMul = 1.25;
      }
    }
  }

  turboBurstTimer = Math.max(0, turboBurstTimer - dt);
  const inTurboBurst = turboBurstTimer > 0 && !isSlowMo;
  const boostCeilingBonus = boost ? 26 : inTurboBurst ? 18 * turboBurstPower : 0;
  const maxSpdEff = ph.maxSpeed * (blindAttack ? 1.1 : 1.0) * gimmickSpdMul + boostCeilingBonus;
  const accel = gas ? ph.accel : 2.2;
  const boostAccel = (boost ? ph.boostAccel : 0) + (inTurboBurst ? ph.boostAccel * 0.72 * turboBurstPower : 0);
  const driftDrag = isDrifting && gas ? 4.5 : 0;
  speed += (accel + boostAccel - (speed * 0.082 + speed * speed * 0.0003) - (brake ? 54 : 0) - (handbrake ? 9.5 : 0) - driftDrag) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, maxSpdEff);

  const road = roadAt(s);
  const fwdMs = Math.max(3, speed / 3.6);
  let difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  // 识别起漂/反打救车：横向滑移方向与玩家转向输入相反即反打稳角
  const slipDir = Math.sign(lateral);
  const absLat = Math.abs(lateral);
  const isCounterSteer = absLat > 2.6 && steering * slipDir > 0.1;

  // 真实赛道曲率带动的过弯车身转向辅助 + 温和离心感（绝不生硬抽搐）
  const curveFollow = road.curvature * fwdMs * (handbrake ? 0.52 : 0.78);
  const steerGain = ph.turnBase + Math.min(180, speed) * ph.turnSpeedFactor;
  const steerScale = handbrake ? ph.handbrakeTurnMul : isCounterSteer ? 0.74 : 1.0;
  const turnForce = steering * steerGain * steerScale;

  const alignRate = handbrake
    ? ph.alignHandbrake
    : isCounterSteer
      ? ph.alignNormal * 0.56
      : Math.abs(steering) < 0.08
        ? ph.alignNormal * 1.32
        : ph.alignNormal;

  yaw += (curveFollow - turnForce - difference * alignRate) * dt;
  difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  // 软限制最大漂移横滑角 ±0.82 rad (~47°)，防突然失控打转
  const maxSlipYaw = 0.82;
  if (Math.abs(difference) > maxSlipYaw) {
    yaw = road.heading + Math.sign(difference) * maxSlipYaw;
    difference = Math.sign(difference) * maxSlipYaw;
  }

  const driftGain = ph.driftGain || 1.15;
  const centrifugal = speed > 52 ? -road.curvature * fwdMs * fwdMs * 0.16 : 0;
  const targetLateral = -Math.sin(difference) * fwdMs * (handbrake ? 1.34 * driftGain : 0.96 * driftGain) + centrifugal;
  const latDamp = handbrake
    ? ph.latDampHandbrake
    : isCounterSteer
      ? ph.latDampNormal * 0.72
      : Math.abs(steering) < 0.08
        ? ph.latDampNormal * 1.25
        : ph.latDampNormal;
  lateral = THREE.MathUtils.damp(lateral, THREE.MathUtils.clamp(targetLateral, -18, 18), latDamp, dt);

  // 排水渠挂轮
  const absOff = Math.abs(offset);
  const curvSign = Math.sign(road.ddx);
  const offSign = Math.sign(offset);
  const gutterInner = rh - 1.85;
  const gutterOuter = rh - 0.78;
  const inGutterZone = absOff >= gutterInner && absOff <= gutterOuter && speed > 52;
  isGutter = inGutterZone && (offSign * curvSign >= 0 || Math.abs(road.curvature) > 0.008);

  if (isGutter && !isSlowMo) {
    lateral = THREE.MathUtils.damp(lateral, -offSign * 0.55, 2.5, dt);
    speed = Math.min(maxSpdEff, speed + 4.2 * dt);
    audio.updateGutter(0.95, speed);
    addTrauma(dt * 0.18);
  } else {
    audio.updateGutter(0, speed);
  }

  // 沿闭环前进并更新圈数扇区
  const forwardStep = Math.max(0, fwdMs * Math.max(0.52, Math.cos(difference * 0.85))) * dt;
  totalS += forwardStep;
  s = wrapS(totalS, trackLen);
  offset += lateral * dt;
  inTunnelNow = isInTunnel(s);

  const lapProgress = s / trackLen;
  if (lapProgress >= 0.22 && lapProgress <= 0.42) sectorMask |= 1;
  if (lapProgress >= 0.48 && lapProgress <= 0.68) sectorMask |= 2;
  if (lapProgress >= 0.72 && lapProgress <= 0.94) sectorMask |= 4;

  const pNext = roadAt(s);
  tangentDir.set(-Math.sin(pNext.heading), 0.1, -Math.cos(pNext.heading)).normalize();

  collisionCooldown = Math.max(0, collisionCooldown - dt);
  wallHitCooldown = Math.max(0, wallHitCooldown - dt);
  scrapeSparkTimer = Math.max(0, scrapeSparkTimer - dt);
  isScraping = false;
  const wallLimit = rh - 0.78;
  if (Math.abs(offset) > wallLimit) {
    const side = Math.sign(offset);
    const intoWall = lateral * side;
    const sparkVel = wheelVel.set(tangentDir.x * Math.max(6, speed / 4.2) - side * pNext.rightX * 2.5, 1.6, tangentDir.z * Math.max(6, speed / 4.2) - side * pNext.rightZ * 2.5);
    sparkOrigin.copy(roadPos(s, side * (rh + 0.15), 0.56));

    if (!isSlowMo && intoWall >= 4.8 && collisionCooldown <= 0) {
      offset = side * (wallLimit - 0.34);
      lateral = -side * Math.max(4.4, intoWall * 0.48);
      yaw = lerpAngle(yaw, pNext.heading + side * 0.11, 0.78);
      speed = Math.max(Math.min(speed, 58), speed * 0.72);
      collisionCooldown = 0.58;
      wallHitCooldown = 0.7;
      driftCharge = 0;
      driftDuration = 0;
      addTrauma(0.55);
      effects.spark(sparkOrigin, sparkVel, 16, 1.35);
      audio.playImpact(Math.min(1.15, intoWall / 7.5));
      notify('GUARDRAIL  //  弹离减速', true);
      if (gimmickEnabled && (selectedCarId === 'ae86' || selectedCarId === 'maybach')) {
        gimmickVal = Math.max(0, gimmickVal - 20);
      }
      bankCombo();
    } else {
      isScraping = !isSlowMo;
      offset = side * (wallLimit - 0.12);
      lateral = -side * Math.max(1.25, Math.abs(intoWall) * 0.32);
      yaw = lerpAngle(yaw, pNext.heading + side * 0.05, Math.min(1, dt * 12));
      speed *= 1 - dt * 0.22;
      if (!isSlowMo && scrapeSparkTimer <= 0) {
        scrapeSparkTimer = 0.045;
        effects.spark(sparkOrigin, sparkVel, 4, 0.85);
        audio.playScrape(Math.min(1, 0.35 + speed / 200));
        addTrauma(0.06);
      }
      if (!isSlowMo && collisionCooldown <= 0) notify('WALL TAP  //  贴墙擦过 +35%');
    }
  }

  const angle = Math.abs(Math.atan2(lateral, fwdMs)) * (180 / Math.PI);
  const drifting = !isSlowMo && angle > 6.5 && speed > 44 && (Math.abs(steering) > 0.1 || handbrake || Math.abs(difference) > 0.16);
  transitionCooldown = Math.max(0, transitionCooldown - dt);

  if (drifting) {
    driftDuration += dt;
    const chargeRate = (isGutter ? 0.88 : 0.66) * (1 + Math.min(0.6, angle / 42));
    driftCharge = Math.min(1, driftCharge + chargeRate * dt);

    const dir = Math.sign(lateral) || 1;
    let isTransition = false;
    if (lastDriftDir !== 0 && dir !== lastDriftDir && elapsed - lastDriftEndTime <= 1.7 && angle > 9.5 && speed > 48 && transitionCooldown <= 0) {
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
    // 核心正反馈闭环：连续漂移蓄能 → 干净回正出弯瞬间触发涡轮爆发（EXIT TURBO）
    if (driftDuration >= 0.4 && driftCharge >= 0.26 && speed > 52) {
      const tier = driftCharge >= 0.72 ? 2 : 1;
      turboBurstPower = tier === 2 ? 1.18 : 0.82;
      turboBurstTimer = tier === 2 ? 1.5 : 0.95;
      speed = Math.min(maxSpdEff + 20, speed + (tier === 2 ? 22 : 13));
      boostEnergy = Math.min(1, boostEnergy + (tier === 2 ? 0.26 : 0.15));
      flameTime = Math.max(flameTime, tier === 2 ? 0.6 : 0.35);
      turboFovPunch = reduceMotion ? 0 : (tier === 2 ? 5.2 : 3.2);
      addTrauma(tier === 2 ? 0.2 : 0.1);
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

  const recharge = drifting ? (isGutter ? 0.24 : 0.16) : 0.032;
  if (!isSlowMo) boostEnergy = THREE.MathUtils.clamp(boostEnergy + (boost ? -0.22 : recharge) * dt, 0, 1);

  if (drifting) {
    const bonusMul = (isGutter ? 2.15 : isScraping ? 1.35 : 1.0) * (blindAttack ? 1.4 : 1.0) * gimmickDriftMul;
    multiplier = Math.min(6, multiplier + dt * (isGutter ? 0.76 : 0.38) * (blindAttack ? 1.4 : 1.0));
    combo += dt * (20 + angle * 5.6) * bonusMul * multiplier;
    comboHold = 2.0;
    if (isGutter) {
      if (Math.random() < dt * 16) {
        const gp = roadPos(s, offSign * (rh - 0.7), 0.14);
        wheelVel.set(tangentDir.x * 9, 1.4, tangentDir.z * 9);
        effects.spark(gp, wheelVel, 3, 0.75);
      }
      if (Math.random() < dt * 20) {
        const sp = roadPos(s, offSign * (rh - 0.75), 0.18);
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
  if (energizedBoost) { flameTime = Math.max(flameTime, 0.14); addTrauma(dt * 0.1); }
  else if (!gas && speed > 68 && flameTime < 0.04 && !getCarSpec(selectedCarId).isEv) flameTime = 0.04;

  audio.update(speed, gas, drifting ? angle : 0, gear, energizedBoost, rpmNorm);
  audio.setEnvironment({ inTunnel: inTunnelNow, comboMul: multiplier, playing: !isSlowMo });

  playerCar.flame.visible = flameTime > 0 && speed > 42;
  const fScale = energizedBoost ? 1.1 + Math.random() * 0.7 : 0.65 + Math.random() * 0.35;
  playerCar.flame.scale.set(fScale, fScale, fScale * (energizedBoost ? 1.55 : 1));
  flameTime = Math.max(0, flameTime - dt);

  const p = roadAt(s);
  playerCar.root.position.set(p.x + p.rightX * offset, p.y + 0.015, p.z + p.rightZ * offset);
  playerCar.root.rotation.y = yaw;
  playerCar.shell.rotation.z = THREE.MathUtils.damp(playerCar.shell.rotation.z, -steering * ph.rollFactor - lateral * 0.01, 5.5, dt);
  playerCar.shell.rotation.x = THREE.MathUtils.damp(playerCar.shell.rotation.x, brake ? -ph.pitchFactor : energizedBoost ? ph.pitchFactor * 0.95 : gas ? ph.pitchFactor * 0.45 : 0, 4.5, dt);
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
  const timerEl = $('timer');
  timerEl.innerHTML = `${String(Math.floor(curLapElapsed / 60)).padStart(2, '0')}:${String(Math.floor(curLapElapsed % 60)).padStart(2, '0')}<span>.${String(Math.floor((curLapElapsed % 1) * 100)).padStart(2, '0')}</span>`;

  const lapBadge = $('lapBadge');
  if (lapBadge) {
    lapBadge.textContent = `LAP ${currentLap} / ${totalLaps}`;
    lapBadge.classList.toggle('final', currentLap === totalLaps && totalLaps > 1);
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
  if (boostRow) boostRow.classList.toggle('ready', boostEnergy >= 0.35 && !isBoosting);
  if ($('nitroLabel')) {
    $('nitroLabel').textContent = turboBurstTimer > 0 ? 'TURBO' : isBoosting ? 'BOOST!' : boostEnergy >= 0.35 ? 'NITRO READY' : 'NITRO';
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
    } else if (blindAttack) { condEl.textContent = 'BLIND ATTACK'; condEl.className = 'cond-blind'; }
    else if (inTunnelNow) { condEl.textContent = 'TUNNEL SECTION'; condEl.className = 'cond-tunnel'; }
    else if (isGutter) { condEl.textContent = 'GUTTER HOOK'; condEl.className = 'cond-gutter'; }
    else if (isBoosting) { condEl.textContent = 'BOOST ACTIVE'; condEl.className = 'cond-boost'; }
    else if (isScraping) { condEl.textContent = 'WALL SCRAPE'; condEl.className = 'cond-scrape'; }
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
  $('comboBar').style.width = `${Math.max(0, comboHold / 2.0) * 100}%`;
  $('combo').classList.toggle('active', drifting || comboHold > 0);
  if ($('driftRank')) {
    $('driftRank').textContent = combo >= 4500 ? 'LEGENDARY DRIFT' : combo >= 2000 ? 'APEX MASTER' : combo >= 750 ? 'SUPER DRIFT' : 'DRIFT CHAIN';
  }
  $('exitChargeTag')?.classList.toggle('hidden', !(isDrifting && driftCharge >= 0.36));

  const cornerInfo = lookAheadCorner(s, selectedMapId);
  const arrowTxt = cornerInfo.severity === 'straight' ? '↑' : cornerInfo.dir === 'L' ? (cornerInfo.severity === 'hairpin' ? '<<<' : '<<') : (cornerInfo.severity === 'hairpin' ? '>>>' : '>>');
  $('cornerName').textContent = `${arrowTxt} ${cornerInfo.callout}`;

  // 前方中/急弯清晰入弯引导提示
  const alertEl = $('cornerAlert');
  if (alertEl) {
    const showAlert = state === 'playing' && (cornerInfo.severity === 'hairpin' || cornerInfo.severity === 'drift') && cornerInfo.peakDist >= 24 && cornerInfo.peakDist <= 155;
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

/** 绘制完整闭环赛道小地图（含起终点线、AI、幽灵车与玩家位置） */
function drawMap() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const { points, bounds } = getMinimapData(selectedMapId);
  if (!points || points.length < 3) return;

  const pad = 14;
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
  const ox = (w - spanX * scale) * 0.5 - bounds.minX * scale;
  const oz = (h - spanZ * scale) * 0.5 - bounds.minZ * scale;

  const toX = (x) => ox + x * scale;
  const toY = (z) => oz + z * scale;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const px = toX(points[i].x);
    const py = toY(points[i].z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  ctx.strokeStyle = 'rgba(110,145,165,0.34)';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.strokeStyle = selectedMapId === 'shibuya' ? '#ff64ba' : '#c8dde4';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 起终点白条标记
  const sf = roadAt(0);
  const sfX = toX(sf.x);
  const sfY = toY(sf.z);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sfX - sf.rightX * 5.5, sfY - sf.rightZ * 5.5);
  ctx.lineTo(sfX + sf.rightX * 5.5, sfY + sf.rightZ * 5.5);
  ctx.stroke();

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
  const mobile = innerWidth < 750;
  const road = roadAt(renderS);

  if (state === 'menu') {
    const orbit = road.heading + 0.62 + Math.sin(t * 0.24) * 0.18;
    const dist = mobile ? 7.6 : 6.2;
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + 1.85 + Math.sin(t * 0.35) * 0.1, p.z + Math.cos(orbit) * dist);
    desiredLook.set(p.x - Math.sin(road.heading) * 1.4, p.y + 0.78, p.z - Math.cos(road.heading) * 1.4);
    if (!camReady) { camera.position.copy(desiredCamera); lookTarget.copy(desiredLook); camHeading = road.heading; camReady = true; }
    else {
      camera.position.lerp(desiredCamera, expAlpha(3.4, dt));
      lookTarget.lerp(desiredLook, expAlpha(4.0, dt));
    }
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.lerp(camera.fov, mobile ? 56 : 50, expAlpha(2.5, dt));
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
    const prog = 1 - introTimer / 0.9;
    const orbit = lerpAngle(renderYaw + 1.65, renderYaw, prog * prog);
    const dist = THREE.MathUtils.lerp(5.8, mobile ? 12.8 : 9.6, prog);
    const h = THREE.MathUtils.lerp(1.45, mobile ? 4.9 : 3.9, prog);
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + h, p.z + Math.cos(orbit) * dist);
    desiredLook.set(p.x - Math.sin(renderYaw) * (2 + prog * 10), p.y + 1.05, p.z - Math.cos(renderYaw) * (2 + prog * 10));
    camera.position.lerp(desiredCamera, expAlpha(8.5, dt));
    lookTarget.lerp(desiredLook, expAlpha(9.5, dt));
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.lerp(camera.fov, mobile ? 80 : 70, expAlpha(3.2, dt));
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

  const fwdSpd = Math.max(1.5, speed / 3.6);
  const slipAngle = Math.atan2(lateral, fwdSpd);
  const velHeading = road.heading - slipAngle * 0.28;
  const targetHeading = lerpAngle(velHeading, renderYaw, 0.16);
  camHeading = lerpAngle(camHeading, targetHeading, expAlpha(5.6, dt));

  const ahead = roadAt(renderS + 38);
  const aheadDiff = THREE.MathUtils.euclideanModulo(ahead.heading - road.heading + Math.PI, Math.PI * 2) - Math.PI;
  const curveShift = THREE.MathUtils.clamp(aheadDiff * 8.2, -3.2, 3.2);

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
  camera.lookAt(lookTarget);

  const maxRoll = reduceMotion ? 0 : 0.022;
  const targetRoll = THREE.MathUtils.clamp(-steering * 0.018, -maxRoll, maxRoll);
  camRoll = THREE.MathUtils.lerp(camRoll, targetRoll, expAlpha(5.2, dt));
  if (Math.abs(camRoll) > 0.0002) camera.rotateZ(camRoll);

  const baseFov = (mobile ? (isNear ? 76 : 79) : (isNear ? 65 : 69)) + beatFovPunch + turboFovPunch;
  const boostFov = isBoosting ? 5.6 : turboBurstTimer > 0 ? 4.2 : 0;
  camera.fov = THREE.MathUtils.lerp(camera.fov, Math.min(92, baseFov + Math.max(0, speed - 78) * 0.078 + boostFov), expAlpha(3.6, dt));
  camera.updateProjectionMatrix();
}

function updateAdaptiveDpr(realDt) {
  dprCooldown = Math.max(0, dprCooldown - realDt);
  frameAccum += realDt;
  frameSamples++;
  if (frameAccum >= 0.75) {
    const avgMs = (frameAccum / frameSamples) * 1000;
    fps = Math.round(1000 / Math.max(1, avgMs));
    frameAccum = 0; frameSamples = 0;
    if (dprCooldown <= 0) {
      if (avgMs > 22 && currentDpr > 0.75) {
        currentDpr = Math.max(0.75, +(currentDpr - 0.15).toFixed(2));
        renderer.setPixelRatio(currentDpr);
        dprCooldown = 1.5;
      } else if (avgMs < 13.5 && currentDpr < targetDpr) {
        currentDpr = Math.min(targetDpr, +(currentDpr + 0.1).toFixed(2));
        renderer.setPixelRatio(currentDpr);
        dprCooldown = 2.0;
      }
    }
  }
}

function updatePerfHud(dt) {
  if (!perfHudVisible) return;
  perfHudTimer += dt;
  if (perfHudTimer >= 0.25) {
    perfHudTimer = 0;
    const info = renderer.info.render;
    $('perfHud').textContent = `${selectedMapId.toUpperCase()} | ${selectedCarId.toUpperCase()} | L${currentLap}/${totalLaps} | FPS ${fps} | DPR ${currentDpr.toFixed(2)} | CALLS ${info.calls} | TRIS ${info.triangles}`;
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
      updateHUD(Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI), lastGear, isDrifting || comboHold > 0);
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

  const targetExposure = blindAttack && state === 'playing' ? 0.86 : 1.18;
  renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, targetExposure, expAlpha(5.5, dt));
  if (beatJudgeTimer > 0) {
    beatJudgeTimer = Math.max(0, beatJudgeTimer - dt);
    if (beatJudgeTimer <= 0) $('beatJudge')?.classList.remove('show');
  }
  beatFovPunch = THREE.MathUtils.lerp(beatFovPunch, 0, expAlpha(7.5, dt));
  turboFovPunch = THREE.MathUtils.lerp(turboFovPunch, 0, expAlpha(4.8, dt));

  if (rhythmMode) {
    const phase = audio.getBeatPhase();
    beatGates.pulse(phase);
    const hit = Math.pow(Math.max(0, 1 - Math.min(phase, 1 - phase) * 4.6), 2);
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
  rain.update(dt, state === 'playing' ? speed : 28, state === 'playing' ? renderYaw : roadAt(renderS).heading, inTunnelNow);
  effects.update(dt);

  if (lastNotice && now - lastNotice > 1450) $('toast').classList.remove('show');
  renderer.render(scene, camera);
  updatePerfHud(realDt);
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  targetDpr = getTargetDpr();
  currentDpr = Math.min(currentDpr, targetDpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(currentDpr);
  if (state === 'playing') $('touch').classList.toggle('hidden', !isTouch());
}

window.addEventListener('resize', resize);
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'].includes(e.code)) e.preventDefault();
  if (e.code === 'F3') { perfHudVisible = !perfHudVisible; $('perfHud')?.classList.toggle('hidden', !perfHudVisible); return; }
  if (e.code === 'KeyC') { cycleCamera(); return; }
  if (e.code === 'KeyL' && state === 'playing') { toggleHeadlights(); return; }
  if (e.code === 'KeyR' && (state === 'playing' || state === 'paused' || state === 'result')) { start(); return; }
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
  if (e.code === 'Enter' && (state === 'menu' || state === 'result')) start();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); touch.clear(); if (state === 'playing') pause(); });

for (const btn of document.querySelectorAll('[data-control]')) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    touch.add(btn.dataset.control);
    btn.classList.add('pressed');
  });
  const release = () => { touch.delete(btn.dataset.control); btn.classList.remove('pressed'); };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}

$('autoGasBtn')?.addEventListener('click', (e) => { e.preventDefault(); autoGas = !autoGas; syncTouchControls(); });
$('lightBtn')?.addEventListener('click', (e) => { e.preventDefault(); toggleHeadlights(); });

for (const btn of document.querySelectorAll('[data-map]')) {
  btn.addEventListener('click', () => {
    selectedMapId = btn.dataset.map;
    document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b === btn));
    rebuildWorld();
  });
}
for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('selected', b === btn));
    $('aiCountRow')?.classList.toggle('hidden', mode !== 'race');
  });
}
for (const btn of document.querySelectorAll('[data-laps]')) {
  btn.addEventListener('click', () => {
    totalLaps = Math.max(1, Number(btn.dataset.laps) || 3);
    document.querySelectorAll('[data-laps]').forEach((b) => b.classList.toggle('selected', b === btn));
  });
}
for (const btn of document.querySelectorAll('[data-ai]')) {
  btn.addEventListener('click', () => {
    aiCount = Number(btn.dataset.ai) || 2;
    document.querySelectorAll('[data-ai]').forEach((b) => b.classList.toggle('selected', b === btn));
  });
}
for (const btn of document.querySelectorAll('[data-quality]')) {
  btn.addEventListener('click', () => setQuality(btn.dataset.quality));
}
for (const btn of document.querySelectorAll('.car-chip')) {
  btn.addEventListener('click', () => switchCar(btn.dataset.car));
}

$('start').onclick = start;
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
});

/** 三级降级安全复制（兼容 HTTP / 局域网非安全上下文，100% 带弹窗兜底） */
function openCopyFallbackModal(text, hint) {
  const modal = $('copyModal');
  const inp = $('copyModalInput');
  const h = $('copyModalHint');
  if (h && hint) h.textContent = hint;
  if (modal && inp) {
    inp.value = text;
    modal.classList.remove('hidden');
    requestAnimationFrame(() => { inp.focus(); inp.select(); });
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

$('copyModalClose')?.addEventListener('click', () => $('copyModal')?.classList.add('hidden'));
$('copyModalSelectBtn')?.addEventListener('click', () => {
  const inp = $('copyModalInput');
  if (!inp) return;
  inp.focus();
  inp.select();
  inp.setSelectionRange(0, inp.value.length);
  let ok = false;
  try { ok = !!document.execCommand('copy'); } catch {}
  notify(ok ? '已复制 Ghost 分享链接' : '已全选链接，请按 Ctrl+C 复制', true);
});

$('copyGhostBtn')?.addEventListener('click', async () => {
  if (!lastGhostCode) { notify('暂无可分享的跑圈记录', true); return; }
  const url = buildGhostShareUrl(lastGhostCode, selectedMapId, selectedCarId);
  const via = await copyTextSafe(url);
  if (via === 'clipboard' || via === 'execCommand') notify('已复制 Ghost 分享链接', true);
  else notify('已打开 Ghost 分享链接弹窗', true);
});
$('importGhostBtn')?.addEventListener('click', () => {
  const input = window.prompt('粘贴 Ghost 分享链接或挑战码：', '');
  if (!input) return;
  const g = decodeGhost(input);
  if (!g) { notify('无效的 Ghost 挑战码', true); return; }
  activeGhost = g;
  if (MAPS[g.map] && g.map !== selectedMapId) {
    selectedMapId = g.map;
    document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b.dataset.map === selectedMapId));
    rebuildWorld();
  }
  notify(`已载入残影 (${g.car.toUpperCase()})`, true);
});
$('gimmickToggle')?.addEventListener('click', () => {
  gimmickEnabled = !gimmickEnabled;
  const gt = $('gimmickToggle');
  if (gt) {
    gt.textContent = gimmickEnabled ? '车型机制: 开' : '车型机制: 关';
    gt.classList.toggle('selected', gimmickEnabled);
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
  }
});

document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('selected', b.dataset.quality === quality));
syncPrefsUI();

window.__AKINA__ = {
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
      fps,
      dpr: currentDpr,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      autoGas,
      wheelCount: playerCar.wheelCount,
      wheelReport: playerCar.wheelReport,
      lastGhostCodeReady: !!lastGhostCode,
    };
  },
  testCopyFallback(sampleUrl = 'http://198.18.0.1:4173/?ghost=TEST_DEMO') {
    openCopyFallbackModal(sampleUrl, '非 HTTPS 兜底复制弹窗实测：');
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
    yaw = p.heading + yawDelta;
    prevYaw = yaw;
    camHeading = p.heading;
    lateral = -Math.sin(yawDelta) * (speed / 3.6);
    introTimer = 0;
  },
};

refreshMenuMeta();
reset();
requestAnimationFrame(frame);
