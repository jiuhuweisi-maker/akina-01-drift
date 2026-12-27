import * as THREE from 'three';
import './style.css';
import {
  createWorld,
  createCar,
  createRain,
  createEffects,
  roadAt,
  roadPos,
  isInTunnel,
  TRACK_LENGTH,
  ROAD_HALF,
} from './world.js';
import { AudioEngine } from './audio.js';

const $ = (id) => document.getElementById(id);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 290);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;

function isTouch() {
  return matchMedia('(pointer:coarse)').matches || innerWidth < 750;
}

function getTargetDpr() {
  return Math.min(devicePixelRatio || 1, isTouch() ? 1.25 : 1.5);
}
let currentDpr = getTargetDpr();
let targetDpr = currentDpr;
renderer.setPixelRatio(currentDpr);
renderer.setSize(innerWidth, innerHeight);
$('game').appendChild(renderer.domElement);

const world = createWorld(scene, renderer);
const car = createCar(scene);
const rain = createRain(scene, camera);
const effects = createEffects(scene);
const audio = new AudioEngine();

// 本地 PB 个人纪录存档（安全包裹防隐私模式抛错）
const PB_KEY = 'akina01_pb_v1';
function loadPB() {
  try {
    const raw = localStorage.getItem(PB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { sprintBestScore: 0, sprintBestCombo: 0, downhillBestTime: 0, downhillBestScore: 0 };
}
function savePB(next) {
  try {
    localStorage.setItem(PB_KEY, JSON.stringify(next));
  } catch {}
}
let pb = loadPB();

function fmtTime(sec) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}.${String(Math.floor((sec % 1) * 10))}`;
}

function refreshMenuPB() {
  const sEl = $('pbSprint');
  if (sEl) sEl.textContent = pb.sprintBestScore > 0 ? `PB ${Math.round(pb.sprintBestScore).toLocaleString()} PTS` : 'PB —';
  const dEl = $('pbDownhill');
  if (dEl) dEl.textContent = pb.downhillBestTime > 0 ? `PB ${fmtTime(pb.downhillBestTime)}` : 'PB —';
}

const keys = new Set();
const touch = new Set();
let autoGas = isTouch();
let mode = 'sprint';
let state = 'menu';
let last = performance.now();
let elapsed = 0;
let remaining = 60;
let finishTimer = 0;
let lastCountdownSec = 11;

// 车辆物理与连击状态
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

// 钟摆连漂（Transition Chaining）
let lastDriftDir = 0;
let lastDriftEndTime = -10;
let transitionCooldown = 0;

// 性能统计与 F3 调试条
let frameAccum = 0;
let frameSamples = 0;
let fps = 60;
let dprCooldown = 0;
let perfHudVisible = false;
let perfHudTimer = 0;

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
const maxSpeed = 212;
const tailHistory = [];
let trailClock = 0;

const GEAR_MAX = [38, 72, 112, 156, 215];
function computeGearRpm(spd) {
  let g = 1;
  for (let i = 0; i < GEAR_MAX.length; i++) {
    if (spd < GEAR_MAX[i] || i === GEAR_MAX.length - 1) {
      g = i + 1;
      break;
    }
  }
  const prev = g === 1 ? 0 : GEAR_MAX[g - 2] * 0.72;
  const max = GEAR_MAX[g - 1];
  const norm = THREE.MathUtils.clamp((spd - prev) / (max - prev), 0.14, 1);
  return { gear: g, rpm: norm };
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

function reset() {
  tailHistory.length = 0;
  trailClock = 0;
  s = 30;
  offset = 0;
  speed = 66;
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
  audio.lastGear = 1;
  audio.lastGas = 0;
  audio.boostPressure = 0;
  const p = roadAt(s);
  car.root.position.set(p.x, p.y + 0.035, p.z);
  car.root.rotation.y = yaw;
  car.shell.rotation.set(0, 0, 0);
  car.flame.visible = false;
  car.setLightState({ brake: false, drift: false, boost: false });
  car.updateTrails(tailHistory, { visible: false });
  $('timer').classList.remove('urgent');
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
  $('modeLabel').textContent = mode === 'sprint' ? '60 SEC SPRINT' : 'FULL DOWNHILL';
  audio.start();
  last = performance.now();
}

function beginFinish() {
  if (state !== 'playing') return;
  bankCombo();
  state = 'finishing';
  finishTimer = 0.9;
  $('touch').classList.add('hidden');
  $('timer').classList.remove('urgent');
  notify(mode === 'downhill' ? 'FINISH  //  冲线' : 'TIME UP  //  结算', true);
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
  if (mode === 'sprint') {
    if (score > pb.sprintBestScore) {
      pb.sprintBestScore = Math.round(score);
      isNewRecord = true;
    }
    if (bestCombo > pb.sprintBestCombo) pb.sprintBestCombo = Math.round(bestCombo);
  } else {
    if (s >= TRACK_LENGTH - 25 && (pb.downhillBestTime === 0 || elapsed < pb.downhillBestTime)) {
      pb.downhillBestTime = elapsed;
      isNewRecord = true;
    }
    if (score > pb.downhillBestScore) pb.downhillBestScore = Math.round(score);
  }
  savePB(pb);
  refreshMenuPB();

  const badge = $('newRecordBadge');
  if (badge) badge.classList.toggle('hidden', !isNewRecord);

  const grade = score > 15000 ? 'S' : score > 8000 ? 'A' : score > 3800 ? 'B' : score > 1300 ? 'C' : 'D';
  $('resultGrade').textContent = grade;
  $('resultTitle').textContent = grade === 'S' ? '秋名山之魂' : grade === 'A' ? '雨夜传说' : grade === 'B' ? '追逐尾灯' : '下一趟，更快。';
  $('resultSub').textContent = mode === 'downhill' && s >= TRACK_LENGTH - 25 ? '终点已到。山路记住了你的名字。' : '每一道弯，都是你留下的签名。';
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
  if (combo > 0) {
    score += combo;
    bestCombo = Math.max(bestCombo, combo);
    combo = 0;
    multiplier = 1;
  }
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

function updatePhysics(dt, isSlowMo = false) {
  remaining = mode === 'sprint' ? Math.max(0, 60 - elapsed) : Math.max(0, TRACK_LENGTH - s);

  const manualBrake = pressed('KeyS', 'ArrowDown', 'slow');
  const handbrake = pressed('Space', 'brake');
  const gas = isSlowMo ? 0 : (pressed('KeyW', 'ArrowUp', 'gas') || (isTouch() && autoGas && !manualBrake) ? 1 : 0);
  const brake = isSlowMo ? 0 : manualBrake ? 1 : 0;
  const boost = !isSlowMo && pressed('ShiftLeft', 'ShiftRight', 'boost') && boostEnergy > 0.04;
  isBoosting = boost;
  const input = isSlowMo ? 0 : (pressed('KeyD', 'ArrowRight', 'right') ? 1 : 0) - (pressed('KeyA', 'ArrowLeft', 'left') ? 1 : 0);

  steering = THREE.MathUtils.damp(steering, input, input !== 0 ? 8.5 : 10.5, dt);

  const accel = gas ? 20.5 : 1.6;
  const boostAccel = boost ? 29.5 : 0;
  speed += (accel + boostAccel - (speed * 0.088 + speed * speed * 0.00033) - (brake ? 50 : 0) - (handbrake ? 11.5 : 0)) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, maxSpeed);

  const road = roadAt(s);
  let difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  // 反打稳角区间：反打方向与侧滑相反且处于大角度漂移时，减弱机械自动回正，保留可控姿态
  const slipDir = Math.sign(lateral);
  const isCounterSteer = Math.abs(lateral) > 3.2 && steering * slipDir > 0.15;
  const turnForce = steering * (0.76 + speed * 0.009) * (handbrake ? 1.48 : 1.0);
  const alignment = handbrake ? 1.04 : isCounterSteer ? 1.42 : 2.38;
  yaw += (-turnForce - difference * alignment) * dt;
  difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  const targetLateral = -Math.sin(difference) * (speed / 3.6) * (handbrake ? 1.42 : 1.02);
  lateral = THREE.MathUtils.damp(lateral, targetLateral, handbrake ? 2.55 : isCounterSteer ? 3.2 : 4.8, dt);

  // 排水渠挂轮（Gutter Hook）
  const absOff = Math.abs(offset);
  const curvSign = Math.sign(road.ddx);
  const offSign = Math.sign(offset);
  const inGutterZone = absOff >= 4.45 && absOff <= 5.48 && speed > 52;
  const isInnerGutter = inGutterZone && (offSign * curvSign >= 0 || Math.abs(road.ddx) > 0.014);
  isGutter = isInnerGutter;

  if (isGutter && !isSlowMo) {
    lateral = THREE.MathUtils.damp(lateral, -offSign * 0.65, 2.2, dt);
    speed = Math.min(maxSpeed, speed + 3.2 * dt);
    audio.updateGutter(0.95, speed);
    addTrauma(dt * 0.24);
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
  const wallLimit = ROAD_HALF - 0.72;
  if (Math.abs(offset) > wallLimit) {
    const side = Math.sign(offset);
    const impactSpeed = Math.abs(lateral);
    offset = side * wallLimit;

    const sparkVel = wheelVel.set(
      tangentDir.x * Math.max(6, speed / 4.2) - side * pNext.rightX * 2.5,
      1.6,
      tangentDir.z * Math.max(6, speed / 4.2) - side * pNext.rightZ * 2.5
    );
    sparkOrigin.copy(roadPos(s, side * (ROAD_HALF + 0.15), 0.56));

    if (!isSlowMo && impactSpeed >= 5.2 && collisionCooldown <= 0) {
      lateral = -side * Math.max(2.6, impactSpeed * 0.34);
      yaw += side * 0.15;
      speed *= 0.72;
      collisionCooldown = 0.65;
      addTrauma(0.68);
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

  // 漂移判定与钟摆连漂（Transition Chaining）
  const angle = Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI);
  const drifting = !isSlowMo && angle > 6.8 && speed > 42 && (Math.abs(steering) > 0.12 || handbrake);
  transitionCooldown = Math.max(0, transitionCooldown - dt);

  if (drifting) {
    const dir = Math.sign(lateral) || 1;
    if (
      lastDriftDir !== 0 &&
      dir !== lastDriftDir &&
      elapsed - lastDriftEndTime <= 1.6 &&
      angle > 10 &&
      speed > 48 &&
      transitionCooldown <= 0
    ) {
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
        const gp = roadPos(s, offSign * 5.55, 0.14);
        wheelVel.set(tangentDir.x * 9, 1.4, tangentDir.z * 9);
        effects.spark(gp, wheelVel, 3, 0.75);
      }
      if (Math.random() < dt * 20) {
        const sp = roadPos(s, offSign * 5.5, 0.18);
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
  if (gear > lastGear && speed > 28) flameTime = Math.max(flameTime, 0.14);
  lastGear = gear;

  if (boost) {
    flameTime = Math.max(flameTime, 0.12);
    addTrauma(dt * 0.18);
  } else if (!gas && speed > 68 && flameTime < 0.04) {
    flameTime = 0.04;
  }

  audio.update(speed, gas, drifting ? angle : 0, gear, boost, rpmNorm);
  audio.setEnvironment({ inTunnel: inTunnelNow, comboMul: multiplier, playing: !isSlowMo });

  flameTime = Math.max(0, flameTime - dt);
  car.flame.visible = flameTime > 0 && speed > 42;
  const fScale = boost ? 0.95 + Math.random() * 0.75 : 0.65 + Math.random() * 0.35;
  car.flame.scale.set(fScale, fScale, fScale * (boost ? 1.35 : 1));

  const p = roadAt(s);
  car.root.position.set(p.x + p.rightX * offset, p.y + 0.035, p.z + p.rightZ * offset);
  car.root.rotation.y = yaw;
  car.shell.rotation.z = THREE.MathUtils.damp(car.shell.rotation.z, -steering * 0.068 - lateral * 0.013, 5.5, dt);
  car.shell.rotation.x = THREE.MathUtils.damp(car.shell.rotation.x, brake ? -0.048 : boost ? 0.04 : gas ? 0.024 : 0, 4.5, dt);
  car.setLightState({ brake: brake > 0 || handbrake, drift: drifting, boost });

  for (const wheel of car.wheels) {
    wheel.tire.rotation.x += speed * dt * 0.018;
    wheel.rim.rotation.x += speed * dt * 0.018;
    if (wheel.z < 0) wheel.pivot.rotation.y = -steering * 0.32;
  }

  if (drifting && Math.random() < dt * 20) {
    for (const side of [-0.95, 0.95]) {
      wheelPos.set(
        car.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.48,
        car.root.position.y + 0.14,
        car.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.48
      );
      wheelVel.set(-tangentDir.x * 3, 0.9, -tangentDir.z * 3);
      effects.smoke(wheelPos, Math.random() < 0.35, wheelVel);
    }
  } else if (speed > 85 && Math.random() < dt * 10) {
    const side = Math.random() < 0.5 ? -0.95 : 0.95;
    wheelPos.set(
      car.root.position.x + Math.cos(yaw) * side + Math.sin(yaw) * 1.55,
      car.root.position.y + 0.1,
      car.root.position.z - Math.sin(yaw) * side + Math.cos(yaw) * 1.55
    );
    effects.smoke(wheelPos, true, null);
  }

  // 动态三角面片尾灯流光带采样更新
  trailClock += dt;
  const maxHist = car.trailSegments + 1;
  if (trailClock > 0.022) {
    trailClock = 0;
    tailHistory.unshift({ x: car.root.position.x, y: car.root.position.y + 0.87, z: car.root.position.z, heading: yaw });
    if (tailHistory.length > maxHist) tailHistory.pop();
  }
  car.updateTrails(tailHistory, { visible: speed > 40, boost, brake: brake > 0 || handbrake, drift: drifting });

  // 60 秒冲刺最后 10 秒倒计时提示音
  if (!isSlowMo && mode === 'sprint' && remaining <= 10 && remaining > 0) {
    const secCeil = Math.ceil(remaining);
    if (secCeil < lastCountdownSec) {
      lastCountdownSec = secCeil;
      audio.playCountdownTick(secCeil <= 3);
    }
  }

  if (!isSlowMo && ((mode === 'sprint' && elapsed >= 60) || (mode === 'downhill' && s >= TRACK_LENGTH - 25))) {
    beginFinish();
  }
}

function updateHUD(angle = 0, gear = 1, drifting = false) {
  const time = mode === 'sprint' ? remaining : elapsed;
  const timerEl = $('timer');
  timerEl.innerHTML = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(Math.floor(time % 60)).padStart(2, '0')}<span>.${String(Math.floor((time % 1) * 100)).padStart(2, '0')}</span>`;
  timerEl.classList.toggle('urgent', state === 'playing' && mode === 'sprint' && remaining <= 10);

  $('progressBar').style.width = `${Math.min(100, (mode === 'sprint' ? elapsed / 60 : s / TRACK_LENGTH) * 100)}%`;
  $('sector').textContent = `SECTOR ${String(Math.min(4, Math.floor(s / (TRACK_LENGTH / 4)) + 1)).padStart(2, '0')} / 04`;
  $('speedNum').textContent = String(Math.round(speed)).padStart(3, '0');
  $('gear').textContent = gear;

  const tachEl = $('tachFill');
  tachEl.style.width = `${Math.min(100, rpmNorm * 100)}%`;
  tachEl.classList.toggle('redline', rpmNorm > 0.84);

  const boostEl = $('boostFill');
  if (boostEl) {
    boostEl.style.width = `${Math.round(boostEnergy * 100)}%`;
    boostEl.classList.toggle('active', isBoosting);
  }

  const condEl = $('condition');
  if (condEl) {
    if (inTunnelNow) {
      condEl.textContent = 'TUNNEL SECTION';
      condEl.className = 'cond-tunnel';
    } else if (isGutter) {
      condEl.textContent = 'GUTTER HOOK';
      condEl.className = 'cond-gutter';
    } else if (isBoosting) {
      condEl.textContent = 'BOOST ACTIVE';
      condEl.className = 'cond-boost';
    } else if (isScraping) {
      condEl.textContent = 'WALL SCRAPE';
      condEl.className = 'cond-scrape';
    } else {
      condEl.textContent = 'WET ASPHALT';
      condEl.className = '';
    }
  }

  $('comboPoints').textContent = String(Math.round(combo)).padStart(4, '0');
  $('multiplier').textContent = `×${multiplier.toFixed(1)}`;
  $('driftAngle').textContent = `DRIFT ANGLE ${String(Math.round(angle)).padStart(2, '0')}°`;
  $('comboBar').style.width = `${Math.max(0, comboHold / 1.9) * 100}%`;
  $('combo').classList.toggle('active', drifting || comboHold > 0);

  const ahead = roadAt(s + 75);
  const here = roadAt(s + 20);
  const turn = ((ahead.heading - here.heading) * 180) / Math.PI;
  $('cornerName').textContent = `${String(Math.min(12, Math.floor(s / 140) + 1)).padStart(2, '0')} / ${Math.abs(turn) > 8 ? (turn > 0 ? '左发卡弯' : '右发卡弯') : '连续弯道'} · ${Math.round(Math.abs(turn))}°`;
  drawMap();
}

function drawMap() {
  ctx.clearRect(0, 0, 190, 116);
  const center = roadAt(s);
  const angle = -center.heading;
  const points = [];
  for (let d = -24; d <= 135; d += 4) {
    const p = roadAt(Math.max(0, Math.min(TRACK_LENGTH, s + d)));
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
  ctx.strokeStyle = '#c8d9dc';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isGutter ? '#7ee4ff' : '#ff8367';
  ctx.beginPath();
  ctx.arc(95 + offset * 0.76, 85, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(238,246,248,0.45)';
  ctx.font = '10px Barlow Condensed';
  ctx.fillText('↓ YOU', 109, 89);
}

function updateCamera(dt, t) {
  const p = car.root.position;
  const mobile = innerWidth < 750;
  const road = roadAt(s);

  if (state === 'menu') {
    const orbit = road.heading + 0.52 + Math.sin(t * 0.24) * 0.14;
    const dist = mobile ? 9.4 : 7.4;
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + 2.25 + Math.sin(t * 0.35) * 0.16, p.z + Math.cos(orbit) * dist);
    desiredLook.set(p.x - Math.sin(road.heading) * 6.5, p.y + 1.05, p.z - Math.cos(road.heading) * 6.5);
    if (!camReady) {
      camera.position.copy(desiredCamera);
      lookTarget.copy(desiredLook);
      camReady = true;
    } else {
      camera.position.lerp(desiredCamera, 1 - Math.exp(-3.2 * dt));
      lookTarget.lerp(desiredLook, 1 - Math.exp(-3.2 * dt));
    }
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.damp(camera.fov, mobile ? 68 : 60, 2.4, dt);
    camera.updateProjectionMatrix();
    return;
  }

  if (state === 'finishing') {
    const swing = yaw + 0.65 * (1 - finishTimer / 0.9);
    desiredCamera.set(p.x + Math.sin(swing) * 8.4, p.y + 2.6, p.z + Math.cos(swing) * 8.4);
    desiredLook.set(p.x, p.y + 1.05, p.z);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-4.5 * dt));
    lookTarget.lerp(desiredLook, 1 - Math.exp(-6.0 * dt));
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.damp(camera.fov, 62, 2.5, dt);
    camera.updateProjectionMatrix();
    return;
  }

  const camAngle = lerpAngle(road.heading, yaw, 0.34);
  const ahead = roadAt(Math.min(TRACK_LENGTH, s + 42));
  const curveShift = THREE.MathUtils.clamp((ahead.heading - road.heading) * 14, -5.5, 5.5);

  const follow = mobile ? 14.2 : 9.4 + Math.min(1.6, speed / 150) + (isBoosting ? 0.9 : 0);
  const height = mobile ? 5.0 : 3.85 + Math.min(0.45, speed / 260);

  desiredCamera.set(
    p.x + Math.sin(camAngle) * follow + road.rightX * (curveShift * -0.15),
    p.y + height,
    p.z + Math.cos(camAngle) * follow + road.rightZ * (curveShift * -0.15)
  );
  desiredLook.set(
    p.x - Math.sin(camAngle) * (mobile ? 10 : 15) + road.rightX * curveShift,
    p.y + 1.25,
    p.z - Math.cos(camAngle) * (mobile ? 10 : 15) + road.rightZ * curveShift
  );

  camera.position.lerp(desiredCamera, 1 - Math.exp(-5.4 * dt));
  lookTarget.lerp(desiredLook, 1 - Math.exp(-6.8 * dt));

  if (trauma > 0) {
    const amt = trauma * trauma;
    camera.position.x += Math.sin(t * 97) * amt * 0.28;
    camera.position.y += Math.cos(t * 113) * amt * 0.18;
    trauma = Math.max(0, trauma - dt * 1.45);
  }

  camera.lookAt(lookTarget);
  const targetRoll = THREE.MathUtils.clamp(-steering * 0.028 - lateral * 0.0022, -0.035, 0.035);
  camRoll = THREE.MathUtils.damp(camRoll, targetRoll, 5.5, dt);
  camera.rotateZ(camRoll);

  const urgentBonus = mode === 'sprint' && remaining <= 10 ? 2.2 : 0;
  const baseFov = (mobile ? 82 : 70) + urgentBonus;
  const speedFov = Math.max(0, speed - 75) * 0.1 + (isBoosting ? 5.2 : 0);
  camera.fov = THREE.MathUtils.damp(camera.fov, Math.min(94, baseFov + speedFov), 2.8, dt);
  camera.updateProjectionMatrix();
}

function updateAdaptiveDpr(realDt) {
  dprCooldown = Math.max(0, dprCooldown - realDt);
  frameAccum += realDt;
  frameSamples++;
  if (frameAccum >= 0.75) {
    const avgMs = (frameAccum / frameSamples) * 1000;
    fps = Math.round(1000 / Math.max(1, avgMs));
    frameAccum = 0;
    frameSamples = 0;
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
    const el = $('perfHud');
    if (el) {
      el.textContent = `FPS ${fps}  |  DPR ${currentDpr.toFixed(2)}  |  CALLS ${info.calls}  |  TRIS ${info.triangles}  |  ${inTunnelNow ? 'TUNNEL' : 'OPEN'}`;
    }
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
    for (let i = 0; i < steps && state === 'playing'; i++) {
      updatePhysics(realDt / steps, false);
    }
    if (state === 'playing') {
      const driftAngle = Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI);
      updateHUD(driftAngle, lastGear, isDrifting || comboHold > 0);
    }
  } else if (state === 'finishing') {
    finishTimer -= realDt;
    updatePhysics(dt * 0.22, true);
    if (finishTimer <= 0) showResult();
  } else if (state === 'menu') {
    const p = roadAt(s);
    car.root.position.set(p.x, p.y + 0.035, p.z);
    car.root.rotation.y = p.heading;
    car.shell.rotation.z = Math.sin(t * 0.9) * 0.008;
    car.setLightState({ brake: false, drift: false, boost: false });
  }

  updateCamera(dt, t);
  world.updateLights(s, dt);
  rain.update(dt, state === 'playing' ? speed : 32, state === 'playing' ? yaw : roadAt(s).heading, inTunnelNow);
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
  if (e.code === 'F3') {
    perfHudVisible = !perfHudVisible;
    $('perfHud')?.classList.toggle('hidden', !perfHudVisible);
    return;
  }
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
  if (e.code === 'Enter' && (state === 'menu' || state === 'result')) start();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  touch.clear();
  if (state === 'playing') pause();
});

for (const btn of document.querySelectorAll('[data-control]')) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    touch.add(btn.dataset.control);
    btn.classList.add('pressed');
  });
  const release = () => {
    touch.delete(btn.dataset.control);
    btn.classList.remove('pressed');
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}

const autoGasBtn = $('autoGasBtn');
if (autoGasBtn) {
  autoGasBtn.addEventListener('click', (e) => {
    e.preventDefault();
    autoGas = !autoGas;
    syncTouchControls();
  });
}

for (const btn of document.querySelectorAll('.mode')) {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    document.querySelectorAll('.mode').forEach((m) => m.classList.toggle('selected', m === btn));
  });
}

$('start').onclick = start;
$('restart').onclick = start;
$('backMenu').onclick = () => {
  state = 'menu';
  $('result').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  s = 30;
  refreshMenuPB();
};
$('pause').onclick = pause;
$('resume').onclick = pause;
$('mute').onclick = () => {
  audio.setMuted(!audio.muted);
  $('mute').textContent = audio.muted ? '♫ OFF' : '♫ ON';
};

window.__AKINA__ = {
  get state() {
    return {
      mode,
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
      pb,
    };
  },
};

refreshMenuPB();
reset();
requestAnimationFrame(frame);
