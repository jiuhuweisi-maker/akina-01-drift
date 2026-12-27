import * as THREE from 'three';
import './style.css';
import { createWorld, createCar, createRain, createEffects, roadAt, roadPos, TRACK_LENGTH, ROAD_HALF } from './world.js';
import { AudioEngine } from './audio.js';

const $ = (id) => document.getElementById(id);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 280);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;

function isTouch() {
  return matchMedia('(pointer:coarse)').matches || innerWidth < 750;
}

// 清晰默认 DPR + 自适应帧率降级守护 60fps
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

const keys = new Set();
const touch = new Set();
let mode = 'sprint';
let state = 'menu';
let last = performance.now();
let elapsed = 0;
let remaining = 60;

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

// 帧率滑动窗口统计（用于自适应 DPR）
let frameAccum = 0;
let frameSamples = 0;
let fps = 60;
let dprCooldown = 0;

// 镜头辅助变量（零分配复用）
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

// 真实 5 档速比表，换挡瞬间触发转速跌落 + BOV + 排气回火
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
  lastGear = 1;
  rpmNorm = 0.28;
  isDrifting = false;
  isGutter = false;
  isScraping = false;
  isBoosting = false;
  audio.lastGear = 1;
  audio.lastGas = 0;
  audio.boostPressure = 0;
  const p = roadAt(s);
  car.root.position.set(p.x, p.y + 0.035, p.z);
  car.root.rotation.y = yaw;
  car.shell.rotation.set(0, 0, 0);
  car.flame.visible = false;
  car.setLightState({ brake: false, drift: false, boost: false });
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

function finish() {
  if (state !== 'playing') return;
  bankCombo();
  state = 'result';
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('result').classList.remove('hidden');
  audio.updateGutter(0, 0);
  audio.suspend();
  const grade = score > 15000 ? 'S' : score > 8000 ? 'A' : score > 3800 ? 'B' : score > 1300 ? 'C' : 'D';
  $('resultGrade').textContent = grade;
  $('resultTitle').textContent = grade === 'S' ? '秋名山之魂' : grade === 'A' ? '雨夜传说' : grade === 'B' ? '追逐尾灯' : '下一趟，更快。';
  $('resultSub').textContent = mode === 'downhill' && s >= TRACK_LENGTH - 25 ? '终点已到。山路记住了你的名字。' : '每一道弯，都是你留下的签名。';
  $('finalScore').textContent = Math.round(score).toLocaleString();
  $('finalCombo').textContent = Math.round(bestCombo).toLocaleString();
  $('finalTime').textContent = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}.${String(Math.floor((elapsed % 1) * 10))}`;
}

function pause() {
  if (state === 'playing') {
    state = 'paused';
    $('pauseScreen').classList.remove('hidden');
    $('touch').classList.add('hidden');
    audio.updateGutter(0, 0);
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

function updatePhysics(dt) {
  remaining = mode === 'sprint' ? Math.max(0, 60 - elapsed) : Math.max(0, TRACK_LENGTH - s);
  const gas = pressed('KeyW', 'ArrowUp', 'gas') ? 1 : 0;
  const brake = pressed('KeyS', 'ArrowDown') ? 1 : 0;
  const handbrake = pressed('Space', 'brake');
  const boost = pressed('ShiftLeft', 'ShiftRight', 'boost') && boostEnergy > 0.04;
  isBoosting = boost;
  const input = (pressed('KeyD', 'ArrowRight', 'right') ? 1 : 0) - (pressed('KeyA', 'ArrowLeft', 'left') ? 1 : 0);

  // 入弯响应利落、反打回正丝滑
  steering = THREE.MathUtils.damp(steering, input, input !== 0 ? 8.5 : 10.5, dt);

  const accel = gas ? 20.5 : 1.6;
  const boostAccel = boost ? 29.5 : 0;
  speed += (accel + boostAccel - (speed * 0.088 + speed * speed * 0.00033) - (brake ? 50 : 0) - (handbrake ? 11.5 : 0)) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, maxSpeed);

  const road = roadAt(s);
  let difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  // 漂移角动量：入弯轻手刹即可横滑起漂，自然回正保持可控滑行
  const turnForce = steering * (0.76 + speed * 0.009) * (handbrake ? 1.48 : 1.0);
  const alignment = handbrake ? 1.08 : 2.35;
  yaw += (-turnForce - difference * alignment) * dt;
  difference = THREE.MathUtils.euclideanModulo(yaw - road.heading + Math.PI, Math.PI * 2) - Math.PI;

  const targetLateral = -Math.sin(difference) * (speed / 3.6) * (handbrake ? 1.42 : 1.02);
  lateral = THREE.MathUtils.damp(lateral, targetLateral, handbrake ? 2.6 : 4.8, dt);

  // 排水渠挂轮（Gutter Hook）：车外侧轮胎落入沟槽区间 |offset| ∈ [4.45, 5.45]
  const absOff = Math.abs(offset);
  const curvSign = Math.sign(road.ddx); // >0 路向右弯；<0 路向左弯
  const offSign = Math.sign(offset);
  const inGutterZone = absOff >= 4.45 && absOff <= 5.48 && speed > 52;
  const isInnerGutter = inGutterZone && (offSign * curvSign >= 0 || Math.abs(road.ddx) > 0.014);
  isGutter = isInnerGutter;

  if (isGutter) {
    // 排水渠额外抗离心牵引：轻微拉向弯心并稳住车身
    lateral = THREE.MathUtils.damp(lateral, -offSign * 0.65, 2.2, dt);
    speed = Math.min(maxSpeed, speed + 3.2 * dt);
    audio.updateGutter(0.95, speed);
    addTrauma(dt * 0.25);
  } else {
    audio.updateGutter(0, speed);
  }

  s += Math.max(0, (speed / 3.6) * Math.cos(difference)) * dt;
  offset += lateral * dt;

  // 切向方向向量（用于沿护栏/排水渠高速飞溅火星）
  const pNext = roadAt(s);
  tangentDir.set(-Math.sin(pNext.heading), 0.1, -Math.cos(pNext.heading)).normalize();

  // 分级护栏碰撞（精确对齐 GUARDRAIL_OFFSET - 半车宽 => ROAD_HALF - 0.72 = 5.53）
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  scrapeSparkTimer = Math.max(0, scrapeSparkTimer - dt);
  isScraping = false;
  const wallLimit = ROAD_HALF - 0.72;
  if (Math.abs(offset) > wallLimit) {
    const side = Math.sign(offset);
    const impactSpeed = Math.abs(lateral);
    offset = side * wallLimit;

    // 切向反向喷射火花速度
    const sparkVel = wheelVel.set(
      tangentDir.x * Math.max(6, speed / 4.2) - side * pNext.rightX * 2.5,
      1.6,
      tangentDir.z * Math.max(6, speed / 4.2) - side * pNext.rightZ * 2.5
    );
    sparkOrigin.copy(roadPos(s, side * (ROAD_HALF + 0.15), 0.56));

    if (impactSpeed >= 5.2 && collisionCooldown <= 0) {
      // 重撞护栏：爆发火星 + 明显减速 + 重震 + 结算断连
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
      // 轻擦护栏：保留连击，持续切向火星串 + 刮擦声
      isScraping = true;
      lateral = -side * Math.min(1.4, impactSpeed * 0.22);
      yaw += side * 0.045 * (dt * 18);
      speed *= 1 - dt * 0.42;
      if (scrapeSparkTimer <= 0) {
        scrapeSparkTimer = 0.04;
        effects.spark(sparkOrigin, sparkVel, 4, 0.9);
        audio.playScrape(Math.min(1, 0.35 + speed / 200));
        addTrauma(0.11);
      }
      if (collisionCooldown <= 0) {
        notify('WALL TAP  //  贴墙擦过');
      }
    }
  }

  // 漂移判定与积分/氮气正循环
  const angle = Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI);
  const drifting = angle > 6.8 && speed > 42 && (Math.abs(steering) > 0.12 || handbrake);
  isDrifting = drifting;

  // 漂移充能氮气；喷氮消耗
  const recharge = drifting ? (isGutter ? 0.16 : 0.11) : 0.036;
  boostEnergy = THREE.MathUtils.clamp(boostEnergy + (boost ? -0.19 : recharge) * dt, 0, 1);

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
  } else if (comboHold > 0) {
    comboHold -= dt;
  } else {
    bankCombo();
  }

  // 档位 & 真实 RPM
  const { gear, rpm } = computeGearRpm(speed);
  rpmNorm = rpm;
  if (gear > lastGear && speed > 28) {
    flameTime = Math.max(flameTime, 0.14);
  }
  lastGear = gear;

  if (boost) {
    flameTime = Math.max(flameTime, 0.12);
    addTrauma(dt * 0.18);
  } else if (!gas && speed > 68 && flameTime < 0.04) {
    flameTime = 0.04;
  }

  audio.update(speed, gas, drifting ? angle : 0, gear, boost, rpmNorm);

  flameTime = Math.max(0, flameTime - dt);
  car.flame.visible = flameTime > 0 && speed > 42;
  const fScale = boost ? 0.95 + Math.random() * 0.75 : 0.65 + Math.random() * 0.35;
  car.flame.scale.set(fScale, fScale, fScale * (boost ? 1.35 : 1));

  // 更新车辆姿态与灯光状态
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

  // 双后轮轮胎烟雾与湿滑水花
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

  // 尾灯长拉丝拖尾
  trailClock += dt;
  const maxHist = car.trailSegments + 1;
  if (trailClock > 0.028) {
    trailClock = 0;
    tailHistory.unshift({ x: car.root.position.x, y: car.root.position.y + 0.87, z: car.root.position.z, heading: yaw });
    if (tailHistory.length > maxHist) tailHistory.pop();
  }
  const trail = car.trailPositions;
  for (let side = 0; side < 2; side++) {
    const shift = side ? -0.72 : 0.72;
    for (let i = 0; i < car.trailSegments; i++) {
      const a = tailHistory[Math.min(i, tailHistory.length - 1)];
      const b = tailHistory[Math.min(i + 1, tailHistory.length - 1)];
      const base = (side * car.trailSegments + i) * 6;
      if (a && b) {
        trail[base] = a.x + Math.cos(a.heading) * shift + Math.sin(a.heading) * 2.27;
        trail[base + 1] = a.y;
        trail[base + 2] = a.z - Math.sin(a.heading) * shift + Math.cos(a.heading) * 2.27;
        trail[base + 3] = b.x + Math.cos(b.heading) * shift + Math.sin(b.heading) * 2.27;
        trail[base + 4] = b.y;
        trail[base + 5] = b.z - Math.sin(b.heading) * shift + Math.cos(b.heading) * 2.27;
      } else {
        trail[base] = 0;
        trail[base + 1] = -999;
        trail[base + 2] = 0;
        trail[base + 3] = 0;
        trail[base + 4] = -999;
        trail[base + 5] = 0;
      }
    }
  }
  car.trails.geometry.attributes.position.needsUpdate = true;
  car.trails.visible = speed > 45;

  if ((mode === 'sprint' && elapsed >= 60) || (mode === 'downhill' && s >= TRACK_LENGTH - 25)) finish();
}

function updateHUD(angle = 0, gear = 1, drifting = false) {
  const time = mode === 'sprint' ? remaining : elapsed;
  $('timer').innerHTML = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(Math.floor(time % 60)).padStart(2, '0')}<span>.${String(Math.floor((time % 1) * 100)).padStart(2, '0')}</span>`;
  $('progressBar').style.width = `${Math.min(100, (mode === 'sprint' ? elapsed / 60 : s / TRACK_LENGTH) * 100)}%`;
  $('sector').textContent = `SECTOR ${String(Math.min(4, Math.floor(s / (TRACK_LENGTH / 4)) + 1)).padStart(2, '0')} / 04`;
  $('speedNum').textContent = String(Math.round(speed)).padStart(3, '0');
  $('gear').textContent = gear;

  const tachPct = Math.min(100, rpmNorm * 100);
  const tachEl = $('tachFill');
  tachEl.style.width = `${tachPct}%`;
  tachEl.classList.toggle('redline', rpmNorm > 0.84);

  const boostEl = $('boostFill');
  if (boostEl) {
    boostEl.style.width = `${Math.round(boostEnergy * 100)}%`;
    boostEl.classList.toggle('active', isBoosting);
  }

  const condEl = $('condition');
  if (condEl) {
    if (isGutter) {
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
    // 菜单态：低机位斜后方缓慢环绕运镜，凸显湿滑路面与车体轮廓
    const orbit = road.heading + 0.58 + Math.sin(t * 0.24) * 0.16;
    const dist = mobile ? 9.8 : 7.8;
    desiredCamera.set(p.x + Math.sin(orbit) * dist, p.y + 2.35 + Math.sin(t * 0.35) * 0.18, p.z + Math.cos(orbit) * dist);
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

  // 驾驶态：道路切向与车身偏航混合跟踪，起漂时展现横滑车身同时视线稳锁前方弯道
  const camAngle = lerpAngle(road.heading, yaw, 0.34);
  const ahead = roadAt(Math.min(TRACK_LENGTH, s + 42));
  const curveShift = THREE.MathUtils.clamp((ahead.heading - road.heading) * 14, -5.5, 5.5);

  const follow = mobile ? 14.2 : 9.6 + Math.min(1.6, speed / 150) + (isBoosting ? 0.9 : 0);
  const height = mobile ? 5.1 : 3.95 + Math.min(0.45, speed / 260);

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

  // 分级 Trauma 震动（平方衰减更干脆）
  if (trauma > 0) {
    const amt = trauma * trauma;
    camera.position.x += Math.sin(t * 97) * amt * 0.28;
    camera.position.y += Math.cos(t * 113) * amt * 0.18;
    trauma = Math.max(0, trauma - dt * 1.45);
  }

  camera.lookAt(lookTarget);
  // 轻微压弯滚转（上限 ±0.035 rad）
  const targetRoll = THREE.MathUtils.clamp(-steering * 0.028 - lateral * 0.0022, -0.035, 0.035);
  camRoll = THREE.MathUtils.damp(camRoll, targetRoll, 5.5, dt);
  camera.rotateZ(camRoll);

  const baseFov = mobile ? 82 : 70;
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
      updatePhysics(realDt / steps);
    }
    if (state === 'playing') {
      const driftAngle = Math.abs(Math.atan2(lateral, Math.max(3, speed / 3.6))) * (180 / Math.PI);
      updateHUD(driftAngle, lastGear, isDrifting || comboHold > 0);
    }
  } else if (state === 'menu') {
    const p = roadAt(s);
    car.root.position.set(p.x, p.y + 0.035, p.z);
    car.root.rotation.y = p.heading;
    car.shell.rotation.z = Math.sin(t * 0.9) * 0.008;
    car.setLightState({ brake: false, drift: false, boost: false });
  }

  updateCamera(dt, t);
  world.updateLights(s);
  rain.update(dt, state === 'playing' ? speed : 32, state === 'playing' ? yaw : roadAt(s).heading);
  effects.update(dt);

  if (lastNotice && now - lastNotice > 1350) $('toast').classList.remove('show');
  renderer.render(scene, camera);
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
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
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
  const control = btn.dataset.control;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    touch.add(control);
    btn.classList.add('pressed');
  });
  const release = () => {
    touch.delete(control);
    btn.classList.remove('pressed');
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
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
};
$('pause').onclick = pause;
$('resume').onclick = pause;
$('mute').onclick = () => {
  audio.setMuted(!audio.muted);
  $('mute').textContent = audio.muted ? '♫ OFF' : '♫ ON';
};

// 只读观测接口，便于本地自动化验证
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
      remaining,
      elapsed,
      offset,
      fps,
      dpr: currentDpr,
    };
  },
};

reset();
requestAnimationFrame(frame);
