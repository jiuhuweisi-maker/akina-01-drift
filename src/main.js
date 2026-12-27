import * as THREE from 'three';
import './style.css';
import {
  MAPS,
  setActiveMap,
  getActiveMap,
  getTrackLength,
  getRoadHalf,
  createWorld,
  createRain,
  createEffects,
  createGhostLine,
  roadAt,
  roadPos,
  isInTunnel,
} from './world.js';
import { CARS, getCarSpec, AI_LIGHT_POOL, loadCarPrototype, createCarRig } from './cars.js';
import { AudioEngine } from './audio.js';

const $ = (id) => document.getElementById(id);

function isTouch() {
  return matchMedia('(pointer:coarse)').matches || innerWidth < 750;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 360);
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch(), powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;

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
let aiCount = 2;
let state = 'menu';
let last = performance.now();
let elapsed = 0;
let remaining = 60;
let finishTimer = 0;
let lastCountdownSec = 11;

// 世界 / 雨 / 特效 / 最优轨迹线 / 音频
let world = createWorld(scene, renderer, selectedMapId, quality);
const rain = createRain(scene, camera);
rain.setQuality(quality);
const effects = createEffects(scene);
effects.setQuality(quality);
const ghostLine = createGhostLine(scene);
const audio = new AudioEngine();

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
    const startS = 38 + (i + 1) * 8;
    const startOff = (i % 2 === 0 ? -1 : 1) * 2.4;
    const ai = {
      id: i,
      carId: cid,
      name: spec.shortName,
      rig,
      s: startS,
      offset: startOff,
      targetOffset: startOff,
      speed: 70,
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

// 本地存档（按地图存储最佳成绩与最优轨迹点）
const SAVE_KEY = 'akina01_v2_records';
function loadRecords() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { akina: { bestScore: 0, bestTime: 0, line: [] }, shibuya: { bestScore: 0, bestTime: 0, line: [] } };
}
function saveRecords(rec) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(rec)); } catch {}
}
let records = loadRecords();
let runTrace = [];
let traceTimer = 0;

function fmtTime(sec) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}.${String(Math.floor((sec % 1) * 10))}`;
}

function refreshMenuMeta() {
  const rec = records[selectedMapId] || { bestScore: 0, bestTime: 0 };
  const pbEl = $('pbSummary');
  if (pbEl) {
    if (selectedMapId === 'akina') {
      pbEl.textContent = rec.bestScore > 0 ? `PB ${Math.round(rec.bestScore).toLocaleString()} PTS` : 'PB —';
    } else {
      pbEl.textContent = rec.bestTime > 0 ? `PB ${fmtTime(rec.bestTime)}` : 'PB —';
    }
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
let s = 30;
let offset = 0;
let speed = 66;
let yaw = roadAt(s).heading;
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
let playerRank = 1;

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
  s = 30;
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

function reset() {
  tailHistory.length = 0;
  trailClock = 0;
  runTrace = [];
  traceTimer = 0;
  effects.clearSkids();
  s = 30;
  offset = mode === 'race' ? -2.2 : 0;
  speed = 62;
  yaw = roadAt(s).heading;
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
  remaining = 60;
  finishTimer = 0;
  lastCountdownSec = 11;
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
  playerRank = 1;
  audio.lastGear = 1;
  audio.lastGas = 0;
  audio.boostPressure = 0;
  const p = roadAt(s);
  playerCar.root.position.set(p.x + p.rightX * offset, p.y + 0.03, p.z + p.rightZ * offset);
  playerCar.root.rotation.y = yaw;
  playerCar.shell.rotation.set(0, 0, 0);
  playerCar.flame.visible = false;
  playerCar.setLightState({ brake: false, drift: false, boost: false }, 0.016);
  playerCar.updateTrails(tailHistory, { visible: false });
  $('timer').classList.remove('urgent');

  const rec = records[selectedMapId];
  ghostLine.setPoints(mode === 'timeattack' && rec?.line?.length ? rec.line : null);
  spawnAiRacers();
  syncTouchControls();
  updateHUD(0, 2, false);
}

function start() {
  reset();
  state = 'playing';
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

function beginFinish() {
  if (state !== 'playing') return;
  bankCombo();
  state = 'finishing';
  finishTimer = 0.95;
  $('touch').classList.add('hidden');
  $('timer').classList.remove('urgent');
  notify(mode === 'race' ? `FINISH  //  第 ${playerRank} 名` : 'FINISH  //  结算', true);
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
  const rec = (records[selectedMapId] = records[selectedMapId] || { bestScore: 0, bestTime: 0, line: [] });
  if (mode === 'timeattack') {
    if (selectedMapId === 'akina') {
      if (score > rec.bestScore) { rec.bestScore = Math.round(score); rec.line = runTrace.slice(0, 260); isNewRecord = true; }
    } else if (s >= getTrackLength() - 35) {
      if (rec.bestTime === 0 || elapsed < rec.bestTime) { rec.bestTime = elapsed; rec.line = runTrace.slice(0, 260); isNewRecord = true; }
    }
    saveRecords(records);
    refreshMenuMeta();
  }

  $('newRecordBadge')?.classList.toggle('hidden', !isNewRecord);
  let grade = score > 15000 ? 'S' : score > 8000 ? 'A' : score > 3800 ? 'B' : score > 1300 ? 'C' : 'D';
  if (mode === 'race') {
    grade = `${playerRank}`;
    $('resultTitle').textContent = playerRank === 1 ? '制霸冠军' : playerRank === 2 ? '紧咬亚军' : playerRank === 3 ? '站台季军' : '再来一局';
    $('resultSub').textContent = `${getActiveMap().name} · ${getCarSpec(selectedCarId).name} · 完赛名次 ${playerRank} / ${aiRacers.length + 1}`;
  } else {
    $('resultTitle').textContent = grade === 'S' ? '秋名山之魂' : grade === 'A' ? '雨夜传说' : grade === 'B' ? '追逐尾灯' : '下一趟，更快。';
    $('resultSub').textContent = `${getActiveMap().name} · ${getCarSpec(selectedCarId).name}`;
  }
  $('resultGrade').textContent = grade;
  $('finalScore').textContent = Math.round(score).toLocaleString();
  $('finalCombo').textContent = Math.round(bestCombo).toLocaleString();
  $('finalTime').textContent = fmtTime(elapsed);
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

function updateAiRacers(dt) {
  const rh = getRoadHalf();
  const trackLen = getTrackLength();
  let aheadCount = 0;

  for (let i = 0; i < aiRacers.length; i++) {
    const ai = aiRacers[i];
    const gap = ai.s - s; // >0 AI领先
    // 适度橡皮筋机制：保持追逐紧张感
    const rubber = THREE.MathUtils.clamp(-gap * 0.0022, -0.14, 0.16);
    const road = roadAt(ai.s);
    const cornerPenalty = Math.min(0.24, Math.abs(road.ddx) * 4.2);
    const targetSpd = (148 * ai.skill + rubber * 120) * (1 - cornerPenalty);
    ai.speed = THREE.MathUtils.damp(ai.speed, THREE.MathUtils.clamp(targetSpd, 72, 224), 2.2, dt);

    // 基础横向避让：若接近玩家则让开一侧车道
    if (Math.abs(gap) < 16 && Math.abs(ai.offset - offset) < 2.6) {
      ai.targetOffset = offset >= 0 ? -Math.min(rh - 2.2, 3.2) : Math.min(rh - 2.2, 3.2);
    } else {
      ai.targetOffset = THREE.MathUtils.clamp(-Math.sign(road.ddx) * 2.2 + Math.sin(elapsed * 0.6 + ai.id * 2) * 1.4, -(rh - 2.0), rh - 2.0);
    }
    ai.offset = THREE.MathUtils.damp(ai.offset, ai.targetOffset, 2.4, dt);
    ai.s += (ai.speed / 3.6) * dt;
    const p = roadAt(ai.s);
    const driftBias = THREE.MathUtils.clamp(road.ddx * 11, -0.35, 0.35);
    ai.yaw = lerpAngle(ai.yaw, p.heading + driftBias, 1 - Math.exp(-5 * dt));

    ai.rig.root.position.set(p.x + p.rightX * ai.offset, p.y + 0.03, p.z + p.rightZ * ai.offset);
    ai.rig.root.rotation.y = ai.yaw;
    ai.rig.shell.rotation.z = THREE.MathUtils.damp(ai.rig.shell.rotation.z, -driftBias * 0.14, 5, dt);
    ai.rig.updateWheels(ai.speed, driftBias * 1.4, dt);
    const aiDrifting = Math.abs(driftBias) > 0.12;
    ai.rig.setLightState({ brake: cornerPenalty > 0.16, drift: aiDrifting, boost: false }, dt);

    ai.trailClock += dt;
    if (ai.trailClock > 0.035) {
      ai.trailClock = 0;
      ai.history.unshift({ x: ai.rig.root.position.x, y: ai.rig.root.position.y + 0.72, z: ai.rig.root.position.z, heading: ai.yaw });
      if (ai.history.length > ai.rig.trailSegments + 1) ai.history.pop();
    }
    ai.rig.updateTrails(ai.history, { visible: ai.speed > 55, drift: aiDrifting });

    if (ai.s > s) aheadCount++;
    if (ai.s >= trackLen - 25 && !ai.finished) { ai.finished = true; ai.finishTime = elapsed; }
  }
  playerRank = aheadCount + 1;
}

function updatePhysics(dt, isSlowMo = false) {
  const trackLen = getTrackLength();
  const rh = getRoadHalf();
  const ph = getCarSpec(selectedCarId).physics;
  remaining = selectedMapId === 'akina' && mode === 'timeattack' ? Math.max(0, 60 - elapsed) : Math.max(0, trackLen - s);

  const manualBrake = pressed('KeyS', 'ArrowDown', 'slow');
  const handbrake = pressed('Space', 'brake');
  const gas = isSlowMo ? 0 : (pressed('KeyW', 'ArrowUp', 'gas') || (isTouch() && autoGas && !manualBrake) ? 1 : 0);
  const brake = isSlowMo ? 0 : manualBrake ? 1 : 0;
  const boost = !isSlowMo && pressed('ShiftLeft', 'ShiftRight', 'boost') && boostEnergy > 0.04;
  isBoosting = boost;
  const input = isSlowMo ? 0 : (pressed('KeyD', 'ArrowRight', 'right') ? 1 : 0) - (pressed('KeyA', 'ArrowLeft', 'left') ? 1 : 0);

  steering = THREE.MathUtils.damp(steering, input, input !== 0 ? 8.5 : 10.5, dt);

  const accel = gas ? ph.accel : 1.6;
  const boostAccel = boost ? ph.boostAccel : 0;
  speed += (accel + boostAccel - (speed * 0.088 + speed * speed * 0.00033) - (brake ? 50 : 0) - (handbrake ? 11.5 : 0)) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, ph.maxSpeed);

  const road = roadAt(s);
  let difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;
  const slipDir = Math.sign(lateral);
  const isCounterSteer = Math.abs(lateral) > 3.2 && steering * slipDir > 0.15;
  const turnForce = steering * (ph.turnBase + speed * ph.turnSpeedFactor) * (handbrake ? ph.handbrakeTurnMul : 1.0);
  const alignment = handbrake ? ph.alignHandbrake : isCounterSteer ? ph.alignNormal * 0.62 : ph.alignNormal;
  yaw += (-turnForce - difference * alignment) * dt;
  difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  const targetLateral = -Math.sin(difference) * (speed / 3.6) * (handbrake ? 1.42 : 1.02);
  lateral = THREE.MathUtils.damp(lateral, targetLateral, handbrake ? ph.latDampHandbrake : isCounterSteer ? ph.latDampNormal * 0.68 : ph.latDampNormal, dt);

  // 排水渠挂轮
  const absOff = Math.abs(offset);
  const curvSign = Math.sign(road.ddx);
  const offSign = Math.sign(offset);
  const gutterInner = rh - 1.8;
  const gutterOuter = rh - 0.77;
  const inGutterZone = absOff >= gutterInner && absOff <= gutterOuter && speed > 52;
  isGutter = inGutterZone && (offSign * curvSign >= 0 || Math.abs(road.ddx) > 0.014);

  if (isGutter && !isSlowMo) {
    lateral = THREE.MathUtils.damp(lateral, -offSign * 0.65, 2.2, dt);
    speed = Math.min(ph.maxSpeed, speed + 3.2 * dt);
    audio.updateGutter(0.95, speed);
    addTrauma(dt * 0.22);
  } else {
    audio.updateGutter(0, speed);
  }

  s += Math.max(0, (speed / 3.6) * Math.cos(difference)) * dt;
  offset += lateral * dt;
  inTunnelNow = isInTunnel(s);

  const pNext = roadAt(s);
  tangentDir.set(-Math.sin(pNext.heading), 0.1, -Math.cos(pNext.heading)).normalize();

  collisionCooldown = Math.max(0, collisionCooldown - dt);
  scrapeSparkTimer = Math.max(0, scrapeSparkTimer - dt);
  isScraping = false;
  const wallLimit = rh - 0.72;
  if (Math.abs(offset) > wallLimit) {
    const side = Math.sign(offset);
    const impactSpeed = Math.abs(lateral);
    offset = side * wallLimit;
    const sparkVel = wheelVel.set(tangentDir.x * Math.max(6, speed / 4.2) - side * pNext.rightX * 2.5, 1.6, tangentDir.z * Math.max(6, speed / 4.2) - side * pNext.rightZ * 2.5);
    sparkOrigin.copy(roadPos(s, side * (rh + 0.15), 0.56));

    if (!isSlowMo && impactSpeed >= 5.2 && collisionCooldown <= 0) {
      lateral = -side * Math.max(2.6, impactSpeed * 0.34);
      yaw += side * 0.15;
      speed *= 0.72;
      collisionCooldown = 0.65;
      addTrauma(0.65);
      effects.spark(sparkOrigin, sparkVel, 14, 1.35);
      audio.playImpact(Math.min(1.15, impactSpeed / 7.5));
      notify('GUARDRAIL  //  撞击减速', true);
      bankCombo();
    } else {
      isScraping = !isSlowMo;
      lateral = -side * Math.min(1.4, impactSpeed * 0.22);
      yaw += side * 0.045 * (dt * 18);
      speed *= 1 - dt * 0.42;
      if (!isSlowMo && scrapeSparkTimer <= 0) {
        scrapeSparkTimer = 0.04;
        effects.spark(sparkOrigin, sparkVel, 4, 0.9);
        audio.playScrape(Math.min(1, 0.35 + speed / 200));
        addTrauma(0.1);
      }
      if (!isSlowMo && collisionCooldown <= 0) notify('WALL TAP  //  贴墙擦过');
    }
  }

  const angle = Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI);
  const drifting = !isSlowMo && angle > 6.8 && speed > 42 && (Math.abs(steering) > 0.12 || handbrake);
  transitionCooldown = Math.max(0, transitionCooldown - dt);

  if (drifting) {
    const dir = Math.sign(lateral) || 1;
    if (lastDriftDir !== 0 && dir !== lastDriftDir && elapsed - lastDriftEndTime <= 1.6 && angle > 10 && speed > 48 && transitionCooldown <= 0) {
      multiplier = Math.min(6, multiplier + 0.4);
      combo += 360 * multiplier;
      boostEnergy = Math.min(1, boostEnergy + 0.12);
      transitionCooldown = 1.1;
      notify('TRANSITION  //  钟摆连漂', true);
    }
    lastDriftDir = dir;
    lastDriftEndTime = elapsed;
  }
  isDrifting = drifting;

  const recharge = drifting ? (isGutter ? 0.16 : 0.11) : 0.036;
  if (!isSlowMo) boostEnergy = THREE.MathUtils.clamp(boostEnergy + (boost ? -0.19 : recharge) * dt, 0, 1);

  if (drifting) {
    const bonusMul = isGutter ? 2.15 : isScraping ? 1.35 : 1.0;
    multiplier = Math.min(6, multiplier + dt * (isGutter ? 0.72 : 0.34));
    combo += dt * (18 + angle * 5.1) * bonusMul * multiplier;
    comboHold = 1.9;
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

  if (boost) { flameTime = Math.max(flameTime, 0.12); addTrauma(dt * 0.14); }
  else if (!gas && speed > 68 && flameTime < 0.04 && !getCarSpec(selectedCarId).isEv) flameTime = 0.04;

  audio.update(speed, gas, drifting ? angle : 0, gear, boost, rpmNorm);
  audio.setEnvironment({ inTunnel: inTunnelNow, comboMul: multiplier, playing: !isSlowMo });

  playerCar.flame.visible = flameTime > 0 && speed > 42;
  const fScale = boost ? 0.95 + Math.random() * 0.75 : 0.65 + Math.random() * 0.35;
  playerCar.flame.scale.set(fScale, fScale, fScale * (boost ? 1.35 : 1));
  flameTime = Math.max(0, flameTime - dt);

  const p = roadAt(s);
  playerCar.root.position.set(p.x + p.rightX * offset, p.y + 0.03, p.z + p.rightZ * offset);
  playerCar.root.rotation.y = yaw;
  playerCar.shell.rotation.z = THREE.MathUtils.damp(playerCar.shell.rotation.z, -steering * ph.rollFactor - lateral * 0.011, 5.5, dt);
  playerCar.shell.rotation.x = THREE.MathUtils.damp(playerCar.shell.rotation.x, brake ? -ph.pitchFactor : boost ? ph.pitchFactor * 0.85 : gas ? ph.pitchFactor * 0.45 : 0, 4.5, dt);
  playerCar.setLightState({ brake: brake > 0 || handbrake, drift: drifting, boost }, dt);
  playerCar.updateWheels(speed, steering, dt);

  // 后轮雨雾水花 + 湿地深色胎痕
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

  trailClock += dt;
  if (trailClock > 0.022) {
    trailClock = 0;
    tailHistory.unshift({ x: playerCar.root.position.x, y: playerCar.root.position.y + Math.max(0.55, playerCar.bounds.height * 0.56), z: playerCar.root.position.z, heading: yaw });
    if (tailHistory.length > playerCar.trailSegments + 1) tailHistory.pop();
  }
  playerCar.updateTrails(tailHistory, { visible: speed > 40, boost, brake: brake > 0 || handbrake, drift: drifting });

  // 记录最优轨迹线
  if (mode === 'timeattack' && !isSlowMo) {
    traceTimer += dt;
    if (traceTimer >= 0.28) {
      traceTimer = 0;
      runTrace.push({ s: Math.round(s * 10) / 10, off: Math.round(offset * 100) / 100 });
    }
  }

  if (mode === 'race' && !isSlowMo) updateAiRacers(dt);

  if (!isSlowMo && selectedMapId === 'akina' && mode === 'timeattack' && remaining <= 10 && remaining > 0) {
    const secCeil = Math.ceil(remaining);
    if (secCeil < lastCountdownSec) {
      lastCountdownSec = secCeil;
      audio.playCountdownTick(secCeil <= 3);
    }
  }

  if (!isSlowMo && ((selectedMapId === 'akina' && mode === 'timeattack' && elapsed >= 60) || s >= trackLen - 25)) {
    beginFinish();
  }
}

function updateHUD(angle = 0, gear = 1, drifting = false) {
  const isCountdown = selectedMapId === 'akina' && mode === 'timeattack';
  const time = isCountdown ? remaining : elapsed;
  const timerEl = $('timer');
  timerEl.innerHTML = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(Math.floor(time % 60)).padStart(2, '0')}<span>.${String(Math.floor((time % 1) * 100)).padStart(2, '0')}</span>`;
  timerEl.classList.toggle('urgent', state === 'playing' && isCountdown && remaining <= 10);

  const trackLen = getTrackLength();
  $('progressBar').style.width = `${Math.min(100, (isCountdown ? elapsed / 60 : s / trackLen) * 100)}%`;
  $('sector').textContent = `SECTOR ${String(Math.min(4, Math.floor(s / (trackLen / 4)) + 1)).padStart(2, '0')} / 04`;
  $('speedNum').textContent = String(Math.round(speed)).padStart(3, '0');
  $('gear').textContent = getCarSpec(selectedCarId).isEv ? 'D' : gear;

  const tachEl = $('tachFill');
  tachEl.style.width = `${Math.min(100, rpmNorm * 100)}%`;
  tachEl.classList.toggle('redline', rpmNorm > 0.84);

  const boostEl = $('boostFill');
  if (boostEl) {
    boostEl.style.width = `${Math.round(boostEnergy * 100)}%`;
    boostEl.classList.toggle('active', isBoosting);
  }

  if (mode === 'race' && $('rankBadge')) {
    $('rankBadge').textContent = `POS ${playerRank} / ${aiRacers.length + 1}`;
  }

  const condEl = $('condition');
  if (condEl) {
    if (inTunnelNow) { condEl.textContent = 'TUNNEL SECTION'; condEl.className = 'cond-tunnel'; }
    else if (isGutter) { condEl.textContent = 'GUTTER HOOK'; condEl.className = 'cond-gutter'; }
    else if (isBoosting) { condEl.textContent = 'BOOST ACTIVE'; condEl.className = 'cond-boost'; }
    else if (isScraping) { condEl.textContent = 'WALL SCRAPE'; condEl.className = 'cond-scrape'; }
    else { condEl.textContent = selectedMapId === 'shibuya' ? 'NEON ASPHALT' : 'WET ASPHALT'; condEl.className = ''; }
  }

  $('comboPoints').textContent = String(Math.round(combo)).padStart(4, '0');
  $('multiplier').textContent = `×${multiplier.toFixed(1)}`;
  $('driftAngle').textContent = `DRIFT ANGLE ${String(Math.round(angle)).padStart(2, '0')}°`;
  $('comboBar').style.width = `${Math.max(0, comboHold / 1.9) * 100}%`;
  $('combo').classList.toggle('active', drifting || comboHold > 0);

  const ahead = roadAt(s + 75);
  const here = roadAt(s + 20);
  const turn = ((ahead.heading - here.heading) * 180) / Math.PI;
  $('cornerName').textContent = `${String(Math.min(12, Math.floor(s / 140) + 1)).padStart(2, '0')} / ${Math.abs(turn) > 8 ? (turn > 0 ? '左弯' : '右弯') : '连续弯道'} · ${Math.round(Math.abs(turn))}°`;
  drawMap();
}

function drawMap() {
  ctx.clearRect(0, 0, 190, 116);
  const center = roadAt(s);
  const angle = -center.heading;
  const trackLen = getTrackLength();
  const points = [];
  for (let d = -24; d <= 135; d += 4) {
    const p = roadAt(Math.max(0, Math.min(trackLen, s + d)));
    const dx = p.x - center.x;
    const dz = p.z - center.z;
    const rx = dx * Math.cos(angle) + dz * Math.sin(angle);
    points.push([95 + rx * 0.76, 102 - d * 0.7]);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(110,145,157,0.38)';
  ctx.lineWidth = 13;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.strokeStyle = selectedMapId === 'shibuya' ? '#ff69be' : '#c8d9dc';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const ai of aiRacers) {
    const ds = ai.s - s;
    if (ds < -24 || ds > 135) continue;
    ctx.fillStyle = '#5ed4ff';
    ctx.beginPath();
    ctx.arc(95 + ai.offset * 0.76, 85 - ds * 0.7, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = isGutter ? '#7ee4ff' : '#ff8367';
  ctx.beginPath();
  ctx.arc(95 + offset * 0.76, 85, 5, 0, Math.PI * 2);
  ctx.fill();
}

function updateCamera(dt, t) {
  const p = playerCar.root.position;
  const mobile = innerWidth < 750;
  const road = roadAt(s);

  if (state === 'menu') {
    const orbit = road.heading + 0.62 + Math.sin(t * 0.24) * 0.2;
    const dist = mobile ? 7.6 : 6.2;
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + 1.85 + Math.sin(t * 0.35) * 0.12, p.z + Math.cos(orbit) * dist);
    desiredLook.set(p.x - Math.sin(road.heading) * 1.4, p.y + 0.78, p.z - Math.cos(road.heading) * 1.4);
    if (!camReady) { camera.position.copy(desiredCamera); lookTarget.copy(desiredLook); camReady = true; }
    else {
      camera.position.lerp(desiredCamera, 1 - Math.exp(-3.4 * dt));
      lookTarget.lerp(desiredLook, 1 - Math.exp(-4.0 * dt));
    }
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.damp(camera.fov, mobile ? 56 : 50, 2.5, dt);
    camera.updateProjectionMatrix();
    return;
  }

  if (state === 'finishing') {
    const swing = yaw + 0.72 * (1 - finishTimer / 0.95);
    desiredCamera.set(p.x + Math.sin(swing) * 7.8, p.y + 2.35, p.z + Math.cos(swing) * 7.8);
    desiredLook.set(p.x, p.y + 0.95, p.z);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-4.5 * dt));
    lookTarget.lerp(desiredLook, 1 - Math.exp(-6.0 * dt));
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.damp(camera.fov, 60, 2.5, dt);
    camera.updateProjectionMatrix();
    return;
  }

  const camAngle = lerpAngle(road.heading, yaw, 0.32);
  const ahead = roadAt(Math.min(getTrackLength(), s + 42));
  const curveShift = THREE.MathUtils.clamp((ahead.heading - road.heading) * 14, -5.5, 5.5);
  const follow = mobile ? 14.0 : 9.4 + Math.min(1.6, speed / 150) + (isBoosting ? 0.9 : 0);
  const height = mobile ? 4.9 : 3.85 + Math.min(0.45, speed / 260);

  desiredCamera.set(p.x + Math.sin(camAngle) * follow, p.y + height, p.z + Math.cos(camAngle) * follow);
  desiredLook.set(p.x - Math.sin(camAngle) * (mobile ? 10 : 15) + road.rightX * curveShift, p.y + 1.25, p.z - Math.cos(camAngle) * (mobile ? 10 : 15) + road.rightZ * curveShift);

  camera.position.lerp(desiredCamera, 1 - Math.exp(-5.4 * dt));
  lookTarget.lerp(desiredLook, 1 - Math.exp(-6.8 * dt));
  if (trauma > 0) {
    const amt = trauma * trauma;
    camera.position.x += Math.sin(t * 97) * amt * 0.22;
    camera.position.y += Math.cos(t * 113) * amt * 0.14;
    trauma = Math.max(0, trauma - dt * 1.45);
  }
  camera.lookAt(lookTarget);
  camRoll = THREE.MathUtils.damp(camRoll, THREE.MathUtils.clamp(-steering * 0.025, -0.028, 0.028), 5.5, dt);
  camera.rotateZ(camRoll);

  const baseFov = (mobile ? 80 : 70) + (selectedMapId === 'akina' && mode === 'timeattack' && remaining <= 10 ? 2 : 0);
  camera.fov = THREE.MathUtils.damp(camera.fov, Math.min(92, baseFov + Math.max(0, speed - 75) * 0.1 + (isBoosting ? 5.2 : 0)), 2.8, dt);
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
    $('perfHud').textContent = `${selectedMapId.toUpperCase()} | ${selectedCarId.toUpperCase()} | FPS ${fps} | DPR ${currentDpr.toFixed(2)} | CALLS ${info.calls} | TRIS ${info.triangles}`;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min((now - last) / 1000, 0.25);
  const dt = Math.min(realDt, 0.05);
  last = now;
  const t = now / 1000;

  updateAdaptiveDpr(realDt);

  if (state === 'playing') {
    elapsed += realDt;
    const steps = Math.max(1, Math.ceil(realDt / 0.033));
    for (let i = 0; i < steps && state === 'playing'; i++) updatePhysics(realDt / steps, false);
    if (state === 'playing') {
      updateHUD(Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI), lastGear, isDrifting || comboHold > 0);
    }
  } else if (state === 'finishing') {
    finishTimer -= realDt;
    updatePhysics(dt * 0.22, true);
    if (finishTimer <= 0) showResult();
  } else if (state === 'menu') {
    const p = roadAt(s);
    playerCar.root.position.set(p.x, p.y + 0.03, p.z);
    playerCar.root.rotation.y = p.heading;
    playerCar.shell.rotation.z = Math.sin(t * 0.9) * 0.008;
    playerCar.setLightState({ brake: false, drift: false, boost: false }, dt);
  }

  updateCamera(dt, t);
  world.updateLights(s, dt, camera.position);
  rain.update(dt, state === 'playing' ? speed : 28, state === 'playing' ? yaw : roadAt(s).heading, inTunnelNow);
  effects.update(dt);

  if (lastNotice && now - lastNotice > 1350) $('toast').classList.remove('show');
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
  if (e.code === 'KeyR' && (state === 'playing' || state === 'paused' || state === 'result')) { start(); return; }
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
  if (e.code === 'Enter' && (state === 'menu' || state === 'result')) start();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); touch.clear(); if (state === 'playing') pause(); });

for (const btn of document.querySelectorAll('[data-control]')) {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); touch.add(btn.dataset.control); btn.classList.add('pressed'); });
  const release = () => { touch.delete(btn.dataset.control); btn.classList.remove('pressed'); };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}

$('autoGasBtn')?.addEventListener('click', (e) => { e.preventDefault(); autoGas = !autoGas; syncTouchControls(); });

// 地图 / 模式 / AI 数量 / 画质 / 车库 绑定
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
$('backMenu').onclick = () => {
  state = 'menu';
  clearAiRacers();
  $('result').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  s = 30;
  refreshMenuMeta();
};
$('pause').onclick = pause;
$('resume').onclick = pause;
$('mute').onclick = () => { audio.setMuted(!audio.muted); $('mute').textContent = audio.muted ? '♫ OFF' : '♫ ON'; };

// 初始化默认选中按钮高亮
document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('selected', b.dataset.quality === quality));

window.__AKINA__ = {
  get state() {
    return {
      map: selectedMapId,
      car: selectedCarId,
      mode,
      aiCount,
      rank: playerRank,
      quality,
      state,
      s,
      speed,
      rpm: rpmNorm,
      gear: lastGear,
      score,
      combo,
      multiplier,
      boostEnergy,
      drifting: isDrifting,
      gutter: isGutter,
      inTunnel: inTunnelNow,
      remaining,
      elapsed,
      offset,
      fps,
      dpr: currentDpr,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      autoGas,
    };
  },
};

refreshMenuMeta();
reset();
requestAnimationFrame(frame);
