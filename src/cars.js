import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const CARS = [
  {
    id: 'ae86',
    name: 'Toyota AE86 Trueno',
    shortName: 'AE86',
    tag: '轻巧易甩尾 · 秋名山传说',
    url: '/models/ae86.glb',
    targetLength: 4.35,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ff7258',
    stats: { speed: 70, drift: 94, grip: 68, boost: 76 },
    physics: {
      maxSpeed: 204,
      accel: 20.5,
      boostAccel: 28,
      turnBase: 0.84,
      turnSpeedFactor: 0.0094,
      handbrakeTurnMul: 1.52,
      alignNormal: 2.15,
      alignHandbrake: 0.98,
      latDampNormal: 4.5,
      latDampHandbrake: 2.45,
      rollFactor: 0.072,
      pitchFactor: 0.046,
      gripMul: 1.0,
    },
    audioProfile: {
      kind: 'i4',
      baseHz: 62,
      maxHz: 162,
      drive: 2.2,
      cutoffBase: 340,
      cutoffSpan: 1380,
      ratios: [1.0, 1.007, 2.01, 0.5],
      amounts: [0.22, 0.14, 0.22, 0.26],
      turbo: 0.55,
      bovStrength: 0.65,
    },
  },
  {
    id: 'rx7',
    name: 'Mazda RE-Amemiya RX-7',
    shortName: 'RX-7',
    tag: '高转敏捷 · 暴走转子',
    url: '/models/rx7.glb',
    targetLength: 4.42,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#4cd8ff',
    stats: { speed: 86, drift: 92, grip: 80, boost: 88 },
    physics: {
      maxSpeed: 222,
      accel: 23.8,
      boostAccel: 32,
      turnBase: 0.86,
      turnSpeedFactor: 0.0095,
      handbrakeTurnMul: 1.5,
      alignNormal: 2.32,
      alignHandbrake: 1.06,
      latDampNormal: 4.9,
      latDampHandbrake: 2.65,
      rollFactor: 0.06,
      pitchFactor: 0.042,
      gripMul: 1.08,
    },
    audioProfile: {
      kind: 'rotary',
      baseHz: 84,
      maxHz: 215,
      drive: 2.5,
      cutoffBase: 460,
      cutoffSpan: 1750,
      ratios: [1.0, 1.505, 2.008, 3.0],
      amounts: [0.22, 0.18, 0.18, 0.1],
      turbo: 1.0,
      bovStrength: 1.0,
    },
  },
  {
    id: 'nissan-z',
    name: '2027 Nissan Z',
    shortName: 'NISSAN Z',
    tag: '均衡爆发 · 双涡轮 V6',
    url: '/models/nissan-z.glb',
    targetLength: 4.48,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ffd066',
    stats: { speed: 88, drift: 84, grip: 84, boost: 90 },
    physics: {
      maxSpeed: 226,
      accel: 24.5,
      boostAccel: 33.5,
      turnBase: 0.78,
      turnSpeedFactor: 0.0088,
      handbrakeTurnMul: 1.44,
      alignNormal: 2.45,
      alignHandbrake: 1.12,
      latDampNormal: 5.1,
      latDampHandbrake: 2.75,
      rollFactor: 0.056,
      pitchFactor: 0.048,
      gripMul: 1.12,
    },
    audioProfile: {
      kind: 'v6',
      baseHz: 54,
      maxHz: 146,
      drive: 2.35,
      cutoffBase: 320,
      cutoffSpan: 1450,
      ratios: [1.0, 1.5, 2.0, 0.5],
      amounts: [0.25, 0.16, 0.18, 0.3],
      turbo: 0.9,
      bovStrength: 0.85,
    },
  },
  {
    id: 'model3',
    name: 'Tesla Model 3',
    shortName: 'MODEL 3',
    tag: '电驱瞬扭 · 静音电流啸叫',
    url: '/models/model3.glb',
    targetLength: 4.72,
    yawOffset: 0,
    isEv: true,
    accent: '#6ff0e8',
    stats: { speed: 84, drift: 76, grip: 88, boost: 95 },
    physics: {
      maxSpeed: 218,
      accel: 28.5,
      boostAccel: 36,
      turnBase: 0.72,
      turnSpeedFactor: 0.0082,
      handbrakeTurnMul: 1.38,
      alignNormal: 2.65,
      alignHandbrake: 1.24,
      latDampNormal: 5.6,
      latDampHandbrake: 3.1,
      rollFactor: 0.044,
      pitchFactor: 0.036,
      gripMul: 1.18,
    },
    audioProfile: {
      kind: 'ev',
      baseHz: 160,
      maxHz: 740,
      drive: 1.1,
      cutoffBase: 800,
      cutoffSpan: 2400,
      ratios: [1.0, 2.0, 3.01, 0.5],
      amounts: [0.22, 0.15, 0.08, 0.1],
      turbo: 0,
      bovStrength: 0,
    },
  },
  {
    id: 'maybach',
    name: 'Maybach 57s Brabus',
    shortName: 'MAYBACH',
    tag: '沉稳巡航 · 厚重 V12',
    url: '/models/maybach.glb',
    targetLength: 5.2,
    yawOffset: -Math.PI / 2,
    isEv: false,
    accent: '#d8b47c',
    stats: { speed: 92, drift: 74, grip: 82, boost: 86 },
    physics: {
      maxSpeed: 234,
      accel: 22.0,
      boostAccel: 31,
      turnBase: 0.64,
      turnSpeedFactor: 0.0076,
      handbrakeTurnMul: 1.36,
      alignNormal: 2.55,
      alignHandbrake: 1.18,
      latDampNormal: 3.9,
      latDampHandbrake: 2.25,
      rollFactor: 0.068,
      pitchFactor: 0.052,
      gripMul: 1.06,
    },
    audioProfile: {
      kind: 'v12',
      baseHz: 42,
      maxHz: 118,
      drive: 1.75,
      cutoffBase: 260,
      cutoffSpan: 980,
      ratios: [1.0, 1.498, 2.0, 0.5],
      amounts: [0.24, 0.16, 0.16, 0.36],
      turbo: 0.45,
      bovStrength: 0.4,
    },
  },
  {
    id: 'c63-dtm',
    name: '2017 C63 AMG DTM',
    shortName: 'C63 DTM',
    tag: '赛用下压力 · 犀利切弯',
    url: '/models/c63-dtm.glb',
    targetLength: 4.82,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ff5268',
    stats: { speed: 96, drift: 82, grip: 96, boost: 92 },
    physics: {
      maxSpeed: 244,
      accel: 26.2,
      boostAccel: 35,
      turnBase: 0.88,
      turnSpeedFactor: 0.0098,
      handbrakeTurnMul: 1.4,
      alignNormal: 2.95,
      alignHandbrake: 1.3,
      latDampNormal: 6.2,
      latDampHandbrake: 3.2,
      rollFactor: 0.036,
      pitchFactor: 0.03,
      gripMul: 1.32,
    },
    audioProfile: {
      kind: 'v8',
      baseHz: 48,
      maxHz: 148,
      drive: 2.65,
      cutoffBase: 360,
      cutoffSpan: 1620,
      ratios: [1.0, 1.26, 2.01, 0.5],
      amounts: [0.28, 0.16, 0.18, 0.32],
      turbo: 0.3,
      bovStrength: 0.5,
    },
  },
];

export function getCarSpec(carId) {
  return CARS.find((c) => c.id === carId) || CARS[0];
}

// 轻量 AI 备选车型池（避开 117k 面的 Model 3 和 84k 面的 Maybach 防止拖帧）
export const AI_LIGHT_POOL = ['ae86', 'rx7', 'nissan-z'];

let glowMapCache = null;
function getGlowTexture() {
  if (glowMapCache) return glowMapCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.18, 'rgba(255,232,200,0.48)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.12)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  glowMapCache = new THREE.CanvasTexture(canvas);
  return glowMapCache;
}

let beamTexCache = null;
function getBeamTexture() {
  if (beamTexCache) return beamTexCache;
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 16;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d');
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0.0, 'rgba(210,240,255,0.92)');
  bGrad.addColorStop(0.16, 'rgba(190,228,255,0.58)');
  bGrad.addColorStop(0.5, 'rgba(185,224,255,0.22)');
  bGrad.addColorStop(0.82, 'rgba(185,224,255,0.05)');
  bGrad.addColorStop(1.0, 'rgba(185,224,255,0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 16, 128);
  beamTexCache = new THREE.CanvasTexture(beamCanvas);
  return beamTexCache;
}

const loader = new GLTFLoader();
const modelCache = new Map(); // carId -> Promise<THREE.Group>

/** 优化材质：关闭全屏 transmission 额外 pass，提升环境假反射清晰度 */
function tuneMaterial(mat) {
  if (!mat) return mat;
  const m = mat.clone();
  const name = (m.name || '').toLowerCase();

  if ('transmission' in m && m.transmission > 0) {
    m.transmission = 0;
    m.transparent = true;
    m.opacity = Math.min(m.opacity || 1, 0.52);
    m.roughness = 0.08;
    m.metalness = 0.25;
  }

  if ('envMapIntensity' in m) {
    if (/glass|window|windshield|lens|clear/.test(name)) {
      m.envMapIntensity = 1.9;
      m.roughness = Math.min(m.roughness ?? 0.1, 0.12);
    } else if (/paint|body|chrome|trim|metal|rim|wheel|exterior/.test(name)) {
      m.envMapIntensity = 1.55;
      if ('clearcoat' in m) {
        m.clearcoat = Math.max(m.clearcoat || 0, 0.75);
        m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.12, 0.14);
      }
    } else if (/tyre|tire|rubber|carpet|interior/.test(name)) {
      m.envMapIntensity = 0.75;
    } else {
      m.envMapIntensity = 1.25;
    }
  }
  return m;
}

function isTailMaterialName(name) {
  return /tail|brake|brek|lamps_emissive|stop_light|taillight/i.test(name || '');
}

function buildNormalizedModel(gltfScene, spec) {
  const wrapper = new THREE.Group();
  const oriented = new THREE.Group();
  oriented.rotation.y = spec.yawOffset;

  const tailMats = [];
  const source = gltfScene.clone(true);
  source.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => {
        const tm = tuneMaterial(m);
        if (isTailMaterialName(tm.name)) tailMats.push(tm);
        return tm;
      });
    } else if (obj.material) {
      const tm = tuneMaterial(obj.material);
      if (isTailMaterialName(tm.name)) tailMats.push(tm);
      obj.material = tm;
    }
  });

  oriented.add(source);
  wrapper.add(oriented);

  // 第一次计算包围盒：按最长边（Z 轴车长）归一化，居中 X/Z，接地 min.y = 0
  wrapper.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(wrapper);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawLen = Math.max(0.001, rawSize.z);
  const scale = spec.targetLength / rawLen;
  oriented.scale.setScalar(scale);

  wrapper.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  oriented.position.x -= center.x;
  oriented.position.z -= center.z;
  oriented.position.y -= scaledBox.min.y;

  wrapper.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(wrapper);

  // 在单位尺度 wrapper 顶层按真实包围盒中心创建 4 象限轮轴枢轴（彻底规避 FBX 0.01 缩比祖先节点 attach 丢失/偏移）
  wrapper.updateMatrixWorld(true);
  const wheelPivots = attachWheelPivots(wrapper, source, spec.id);

  // 收集车身边界数据用于贴合灯光与流光带
  const bounds = {
    minX: finalBox.min.x,
    maxX: finalBox.max.x,
    minY: finalBox.min.y,
    maxY: finalBox.max.y,
    minZ: finalBox.min.z, // 车头 (-Z)
    maxZ: finalBox.max.z, // 车尾 (+Z)
    width: finalBox.max.x - finalBox.min.x,
    height: finalBox.max.y - finalBox.min.y,
    length: finalBox.max.z - finalBox.min.z,
  };

  wrapper.userData = { bounds, tailMats, wheelPivots, carId: spec.id };
  return wrapper;
}

/** 在单位尺度的顶层 wrapper 下按 4 象限真实包围盒中心安全建立 wheel_pivot_FL/FR/RL/RR */
function attachWheelPivots(wrapper, source, carId) {
  const candidates = [];
  if (carId === 'rx7') {
    source.traverse((o) => {
      if (['FL', 'FR', 'RL', 'RR'].includes(o.name)) candidates.push(o);
    });
  } else if (carId === 'model3') {
    source.traverse((o) => {
      if (/^Wheel_Pinwheel_No_Cap_\d+$/.test(o.name) || /^Rotor_Std_[FR]_[LR][FR]_\d+$/.test(o.name)) {
        candidates.push(o);
      }
    });
  } else if (carId === 'c63-dtm') {
    source.traverse((o) => {
      if (o.isMesh && /WHEEL|TYRE|ROTOR/i.test(o.name) && !/STEERING/i.test(o.name)) {
        candidates.push(o);
      }
    });
  }

  if (!candidates.length) return [];

  wrapper.updateMatrixWorld(true);
  const buckets = { FL: [], FR: [], RL: [], RR: [] };
  const tmpBox = new THREE.Box3();
  const tmpCtr = new THREE.Vector3();

  for (const obj of candidates) {
    tmpBox.setFromObject(obj);
    if (tmpBox.isEmpty()) continue;
    tmpBox.getCenter(tmpCtr);
    const localCtr = wrapper.worldToLocal(tmpCtr.clone());
    const key = `${localCtr.z < 0 ? 'F' : 'R'}${localCtr.x < 0 ? 'L' : 'R'}`;
    buckets[key].push(obj);
  }

  const pivots = [];
  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const objs = buckets[key];
    if (!objs.length) continue;

    const merged = new THREE.Box3();
    for (const o of objs) merged.expandByObject(o);
    if (merged.isEmpty()) continue;
    const worldCenter = merged.getCenter(new THREE.Vector3());
    const localCenter = wrapper.worldToLocal(worldCenter.clone());

    const steerPivot = new THREE.Group();
    steerPivot.name = `wheel_pivot_${key}`;
    steerPivot.userData.wheelFront = key.startsWith('F');
    steerPivot.position.copy(localCenter);

    const spinPivot = new THREE.Group();
    spinPivot.name = `wheel_spin_${key}`;
    steerPivot.add(spinPivot);

    wrapper.add(steerPivot);
    wrapper.updateMatrixWorld(true);
    for (const o of objs) {
      spinPivot.attach(o);
    }

    pivots.push({ steerPivot, spinPivot, front: key.startsWith('F') });
  }
  return pivots;
}

/** 懒加载并缓存单辆 GLB 车模（返回 Promise<THREE.Group> 原型） */
export function loadCarPrototype(carId) {
  const spec = getCarSpec(carId);
  if (modelCache.has(spec.id)) return modelCache.get(spec.id);

  const p = new Promise((resolve, reject) => {
    loader.load(
      spec.url,
      (gltf) => {
        try {
          const normalized = buildNormalizedModel(gltf.scene, spec);
          resolve(normalized);
        } catch (err) {
          reject(err);
        }
      },
      undefined,
      (err) => reject(err)
    );
  });
  modelCache.set(spec.id, p);
  return p;
}

/** 克隆已缓存的原型给玩家/AI（复用几何与纹理，零重复下载） */
function cloneFromPrototype(proto, isAi = false) {
  const clone = proto.clone(true);
  const srcTail = new Set(proto.userData.tailMats || []);
  const tailMats = [];
  const wheelPivots = [];

  if (!isAi) {
    // 玩家车独立尾灯材质以便刹车动态增亮
    clone.traverse((o) => {
      if (!o.isMesh) return;
      if (Array.isArray(o.material)) {
        o.material = o.material.map((m) => {
          if (isTailMaterialName(m.name) || srcTail.has(m)) {
            const cm = m.clone();
            tailMats.push(cm);
            return cm;
          }
          return m;
        });
      } else if (o.material && (isTailMaterialName(o.material.name) || srcTail.has(o.material))) {
        const cm = o.material.clone();
        o.material = cm;
        tailMats.push(cm);
      }
    });
  }

  // 严格按唯一命名匹配 wheel_pivot_FL/FR/RL/RR 与 wheel_spin_*（杜绝坐标错配）
  clone.traverse((o) => {
    if (o.name && o.name.startsWith('wheel_pivot_')) {
      const key = o.name.slice('wheel_pivot_'.length);
      const spin = o.children.find((ch) => ch.name === `wheel_spin_${key}`) || o.children[0];
      if (spin) {
        wheelPivots.push({
          steerPivot: o,
          spinPivot: spin,
          front: key.startsWith('F'),
        });
      }
    }
  });

  clone.userData = {
    bounds: { ...proto.userData.bounds },
    tailMats,
    wheelPivots,
    carId: proto.userData.carId,
  };
  return clone;
}

/** 创建极简占位车身（仅在 GLB 加载瞬间展示，加载完立即替换） */
function createPlaceholderMesh(color = 0xdce6e4) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.52, 4.3),
    new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.3 })
  );
  body.position.y = 0.58;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.48, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x162a38, metalness: 0.8, roughness: 0.15 })
  );
  cabin.position.set(0, 1.02, 0.18);
  g.add(body, cabin);
  g.userData = {
    bounds: { minX: -0.95, maxX: 0.95, minY: 0, maxY: 1.28, minZ: -2.15, maxZ: 2.15, width: 1.9, height: 1.28, length: 4.3 },
    tailMats: [],
    wheelPivots: [],
    isPlaceholder: true,
  };
  return g;
}

/** 创建统一车辆装配 Rig（兼容 6 辆真车 + AI 车辆 + 动态灯光/流光带/轮子控制） */
export function createCarRig(scene, { isAi = false, aiTint = 0x9ab5c5 } = {}) {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  scene.add(root);

  const modelSlot = new THREE.Group();
  shell.add(modelSlot);

  const placeholder = createPlaceholderMesh(isAi ? aiTint : 0xdce6e4);
  modelSlot.add(placeholder);

  let currentBounds = { ...placeholder.userData.bounds };
  let tailMats = [];
  let wheelPivots = [];
  let currentSpec = CARS[0];
  let headlightsOn = true;
  let flashTimer = 0;

  // 灯光挂载节点（根据车身包围盒动态贴合）
  const fxGroup = new THREE.Group();
  shell.add(fxGroup);

  const beamGeo = new THREE.ConeGeometry(2.5, 20, 12, 1, true);
  beamGeo.translate(0, -10, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: getBeamTexture(),
    color: 0xc2e8ff,
    transparent: true,
    opacity: isAi ? 0.08 : 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const headBeams = [];
  const headFlares = [];
  const tailGlows = [];

  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    fxGroup.add(beam);
    headBeams.push({ mesh: beam, side });

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: 0xb8e4ff,
        transparent: true,
        opacity: isAi ? 0.55 : 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.scale.set(1.15, 0.78, 1);
    fxGroup.add(flare);
    headFlares.push({ sprite: flare, side });

    const tGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: 0xff2b45,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tGlow.scale.set(1.3, 0.7, 1);
    fxGroup.add(tGlow);
    tailGlows.push({ sprite: tGlow, side });
  }

  // 仅玩家车启用真实 SpotLight 与尾灯 PointLight，AI 保持零动态光源省性能
  let headSpot = null;
  let tailLight = null;
  let diffuserLight = null;
  let nitroLight = null;
  if (!isAi) {
    headSpot = new THREE.SpotLight(0xcbeeff, 220, 125, 0.66, 0.82, 1.45);
    headSpot.target.position.set(0, 0.05, -34);
    fxGroup.add(headSpot, headSpot.target);

    tailLight = new THREE.PointLight(0xff2942, 7.5, 16, 1.8);
    fxGroup.add(tailLight);

    diffuserLight = new THREE.PointLight(0xff3048, 2.5, 6, 2);
    fxGroup.add(diffuserLight);

    nitroLight = new THREE.PointLight(0x45c8ff, 0, 13, 1.8);
    fxGroup.add(nitroLight);
  }

  // 排气喷火（EV 改为电光青能量尾焰）
  const flame = new THREE.Group();
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 1.05, 8),
    new THREE.MeshBasicMaterial({
      color: 0x3ebeff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameOuter.rotation.x = Math.PI / 2;
  flameOuter.position.z = 0.46;
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.6, 8),
    new THREE.MeshBasicMaterial({
      color: 0xf0fbff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameInner.rotation.x = Math.PI / 2;
  flameInner.position.z = 0.28;
  flame.add(flameOuter, flameInner);
  flame.visible = false;
  fxGroup.add(flame);

  // 动态三角面片尾灯流光带
  const trailSegments = isAi ? 12 : 22;
  const vertCount = trailSegments * 2 * 6;
  const trailPositions = new Float32Array(vertCount * 3);
  const trailColors = new Float32Array(vertCount * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trails = new THREE.Mesh(
    trailGeo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isAi ? 0.55 : 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  trails.frustumCulled = false;
  scene.add(trails);

  function fitFxToBounds(b) {
    currentBounds = b;
    const lampX = Math.max(0.55, b.width * 0.34);
    const frontY = Math.max(0.55, b.height * 0.52);
    const tailY = Math.max(0.58, b.height * 0.56);
    const frontZ = b.minZ - 0.04;
    const tailZ = b.maxZ + 0.06;

    for (const h of headBeams) {
      h.mesh.position.set(h.side * lampX, frontY, frontZ);
      h.mesh.rotation.x = 0.045;
    }
    for (const f of headFlares) {
      f.sprite.position.set(f.side * lampX, frontY + 0.02, frontZ - 0.06);
    }
    for (const tg of tailGlows) {
      tg.sprite.position.set(fToX(tg.side, lampX), tailY, tailZ + 0.05);
    }
    if (headSpot) {
      headSpot.position.set(0, frontY + 0.15, frontZ + 0.1);
      headSpot.target.position.set(0, 0.05, frontZ - 32);
    }
    if (tailLight) tailLight.position.set(0, tailY, tailZ + 0.65);
    if (diffuserLight) diffuserLight.position.set(0, 0.28, tailZ + 0.18);
    if (nitroLight) nitroLight.position.set(-lampX * 0.65, 0.42, tailZ + 0.4);
    flame.position.set(-lampX * 0.65, 0.38, tailZ - 0.04);
  }

  function fToX(side, x) {
    return side * x;
  }

  fitFxToBounds(currentBounds);

  function applyLoadedModel(proto, spec) {
    currentSpec = spec;
    while (modelSlot.children.length) modelSlot.remove(modelSlot.children[0]);
    const inst = cloneFromPrototype(proto, isAi);
    modelSlot.add(inst);
    tailMats = inst.userData.tailMats || [];
    wheelPivots = inst.userData.wheelPivots || [];
    fitFxToBounds(inst.userData.bounds || currentBounds);

    // 区分 EV 电光青尾焰 vs 燃油蓝白回火
    flameOuter.material.color.setHex(spec.isEv ? 0x2cf0e6 : 0x3ebeff);
  }

  function setLightState({ brake = false, drift = false, boost = false } = {}, dt = 0.016) {
    if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
    const flashBoost = flashTimer > 0 ? 1 + (flashTimer / 0.28) * 1.45 : 1;

    const beamVis = headlightsOn || flashTimer > 0;
    for (const h of headBeams) h.mesh.visible = beamVis;
    for (const f of headFlares) {
      f.sprite.visible = beamVis;
      f.sprite.scale.setScalar((isAi ? 0.9 : 1.15) * (flashTimer > 0 ? 1.55 : 1));
    }
    if (headSpot) {
      headSpot.intensity = beamVis ? 225 * flashBoost : 0;
    }

    const tailMul = headlightsOn ? 1 : 0.62;
    const scaleX = brake ? 1.9 : drift ? 1.55 : 1.25;
    const scaleY = brake ? 0.98 : drift ? 0.84 : 0.68;
    const op = (brake ? 1.0 : drift ? 0.88 : 0.68) * tailMul;
    for (const tg of tailGlows) {
      tg.sprite.scale.set(scaleX, scaleY, 1);
      tg.sprite.material.opacity = op;
    }

    // 真车尾灯材质自发光增亮
    const targetEmissive = brake ? 3.2 : drift ? 2.1 : 1.05 * tailMul;
    for (let i = 0; i < tailMats.length; i++) {
      const m = tailMats[i];
      if ('emissiveIntensity' in m) {
        m.emissiveIntensity = targetEmissive;
      }
      if ('emissive' in m && m.emissive && m.emissive.r + m.emissive.g + m.emissive.b < 0.05) {
        m.emissive.setHex(0xff1e35);
      }
    }

    if (tailLight) {
      const target = (brake ? 22 : drift ? 14 : 7.5) * tailMul;
      tailLight.intensity += (target - tailLight.intensity) * 0.25;
    }
    if (diffuserLight) {
      const targetD = (brake ? 9.5 : drift ? 6.0 : 2.2) * tailMul;
      diffuserLight.intensity += (targetD - diffuserLight.intensity) * 0.25;
    }
    if (nitroLight) {
      const targetN = boost ? 18 : 0;
      nitroLight.intensity += (targetN - nitroLight.intensity) * 0.3;
    }
  }

  function setHeadlightsOn(on, triggerFlash = false) {
    headlightsOn = !!on;
    if (triggerFlash && on) flashTimer = 0.28;
  }

  function updateWheels(speedKmh, steeringRad, dt) {
    if (!wheelPivots.length) return;
    // 车辆朝 -Z 行驶，向前滚动对应绕 X 轴负方向旋转
    const spinDelta = -speedKmh * dt * 0.048;
    for (let i = 0; i < wheelPivots.length; i++) {
      const wp = wheelPivots[i];
      wp.spinPivot.rotation.x += spinDelta;
      if (wp.front) {
        wp.steerPivot.rotation.y = -steeringRad * 0.34;
      }
    }
  }

  function updateTrails(history, { visible = false, boost = false, brake = false, drift = false, overdrive = false } = {}) {
    trails.visible = visible && history.length >= 2;
    if (!trails.visible) return;
    const lampX = Math.max(0.55, currentBounds.width * 0.34);
    const tailZ = currentBounds.maxZ + 0.06;
    const baseHalfW = overdrive ? 0.24 : brake ? 0.175 : drift ? 0.155 : boost ? 0.135 : 0.11;

    // 暴走流光（卡拍 PERFECT）切为金红/霓虹亮色
    const r0 = overdrive ? 1.0 : currentSpec.isEv && boost ? 0.18 : 1.0;
    const g0 = overdrive ? 0.56 : currentSpec.isEv && boost ? 0.92 : boost ? 0.12 : brake ? 0.04 : 0.06;
    const b0 = overdrive ? 0.16 : currentSpec.isEv && boost ? 1.0 : boost ? 0.14 : brake ? 0.06 : 0.08;

    let ptr = 0;
    for (let side = 0; side < 2; side++) {
      const shift = side === 0 ? lampX : -lampX;
      for (let i = 0; i < trailSegments; i++) {
        const a = history[Math.min(i, history.length - 1)];
        const b = history[Math.min(i + 1, history.length - 1)];
        const t0 = 1 - i / trailSegments;
        const t1 = 1 - (i + 1) / trailSegments;
        const w0 = 0.015 + (baseHalfW - 0.015) * t0;
        const w1 = 0.015 + (baseHalfW - 0.015) * t1;
        const c0 = t0 * t0;
        const c1 = t1 * t1;

        const ca = Math.cos(a.heading);
        const sa = Math.sin(a.heading);
        const cb = Math.cos(b.heading);
        const sb = Math.sin(b.heading);

        const ax = a.x + ca * shift + sa * tailZ;
        const az = a.z - sa * shift + ca * tailZ;
        const bx = b.x + cb * shift + sb * tailZ;
        const bz = b.z - sb * shift + cb * tailZ;

        const aLx = ax - ca * w0;
        const aLz = az + sa * w0;
        const aRx = ax + ca * w0;
        const aRz = az - sa * w0;
        const bLx = bx - cb * w1;
        const bLz = bz + sb * w1;
        const bRx = bx + cb * w1;
        const bRz = bz - sb * w1;

        trailPositions[ptr] = aLx; trailPositions[ptr + 1] = a.y; trailPositions[ptr + 2] = aLz;
        trailColors[ptr] = r0 * c0; trailColors[ptr + 1] = g0 * c0; trailColors[ptr + 2] = b0 * c0; ptr += 3;
        trailPositions[ptr] = bLx; trailPositions[ptr + 1] = b.y; trailPositions[ptr + 2] = bLz;
        trailColors[ptr] = r0 * c1; trailColors[ptr + 1] = g0 * c1; trailColors[ptr + 2] = b0 * c1; ptr += 3;
        trailPositions[ptr] = aRx; trailPositions[ptr + 1] = a.y; trailPositions[ptr + 2] = aRz;
        trailColors[ptr] = r0 * c0; trailColors[ptr + 1] = g0 * c0; trailColors[ptr + 2] = b0 * c0; ptr += 3;

        trailPositions[ptr] = aRx; trailPositions[ptr + 1] = a.y; trailPositions[ptr + 2] = aRz;
        trailColors[ptr] = r0 * c0; trailColors[ptr + 1] = g0 * c0; trailColors[ptr + 2] = b0 * c0; ptr += 3;
        trailPositions[ptr] = bLx; trailPositions[ptr + 1] = b.y; trailPositions[ptr + 2] = bLz;
        trailColors[ptr] = r0 * c1; trailColors[ptr + 1] = g0 * c1; trailColors[ptr + 2] = b0 * c1; ptr += 3;
        trailPositions[ptr] = bRx; trailPositions[ptr + 1] = b.y; trailPositions[ptr + 2] = bRz;
        trailColors[ptr] = r0 * c1; trailColors[ptr + 1] = g0 * c1; trailColors[ptr + 2] = b0 * c1; ptr += 3;
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    scene.remove(root);
    scene.remove(trails);
    trailGeo.dispose();
  }

  return {
    root,
    shell,
    flame,
    trails,
    trailSegments,
    get bounds() { return currentBounds; },
    get spec() { return currentSpec; },
    get headlightsOn() { return headlightsOn; },
    get flashActive() { return flashTimer > 0; },
    applyLoadedModel,
    setLightState,
    setHeadlightsOn,
    updateWheels,
    updateTrails,
    dispose,
  };
}
