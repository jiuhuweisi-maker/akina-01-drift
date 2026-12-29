import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from './assetUrl.js';

export const CARS = [
  {
    id: 'ae86',
    name: 'Toyota AE86 Trueno',
    shortName: 'AE86',
    tag: '轻巧易甩尾 · 秋名山传说',
    url: assetUrl('models/ae86.glb'),
    targetLength: 4.35,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ff7258',
    stats: { speed: 74, drift: 96, grip: 72, boost: 80 },
    physics: {
      maxSpeed: 212,
      accel: 23.0,
      boostAccel: 34,
      turnBase: 0.92,
      turnSpeedFactor: 0.0086,
      handbrakeTurnMul: 1.48,
      driftGain: 1.24,
      alignNormal: 2.65,
      alignHandbrake: 1.18,
      latDampNormal: 4.4,
      latDampHandbrake: 2.35,
      rollFactor: 0.068,
      pitchFactor: 0.044,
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
    url: assetUrl('models/rx7.glb'),
    targetLength: 4.42,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#4cd8ff',
    stats: { speed: 88, drift: 94, grip: 82, boost: 90 },
    physics: {
      maxSpeed: 228,
      accel: 25.5,
      boostAccel: 37,
      turnBase: 0.94,
      turnSpeedFactor: 0.0088,
      handbrakeTurnMul: 1.46,
      driftGain: 1.2,
      alignNormal: 2.75,
      alignHandbrake: 1.24,
      latDampNormal: 4.8,
      latDampHandbrake: 2.55,
      rollFactor: 0.058,
      pitchFactor: 0.04,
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
    url: assetUrl('models/nissan-z.glb'),
    targetLength: 4.48,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ffd066',
    stats: { speed: 90, drift: 86, grip: 86, boost: 92 },
    physics: {
      maxSpeed: 232,
      accel: 26.2,
      boostAccel: 38.5,
      turnBase: 0.86,
      turnSpeedFactor: 0.0082,
      handbrakeTurnMul: 1.42,
      driftGain: 1.12,
      alignNormal: 2.85,
      alignHandbrake: 1.3,
      latDampNormal: 5.0,
      latDampHandbrake: 2.68,
      rollFactor: 0.054,
      pitchFactor: 0.046,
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
    tag: '电驱瞬扭 · 静谧低沉微嗡',
    url: assetUrl('models/model3.glb'),
    targetLength: 4.72,
    yawOffset: 0,
    isEv: true,
    accent: '#6ff0e8',
    stats: { speed: 86, drift: 78, grip: 90, boost: 96 },
    physics: {
      maxSpeed: 224,
      accel: 30.2,
      boostAccel: 40,
      turnBase: 0.8,
      turnSpeedFactor: 0.0078,
      handbrakeTurnMul: 1.38,
      driftGain: 1.05,
      alignNormal: 3.0,
      alignHandbrake: 1.4,
      latDampNormal: 5.4,
      latDampHandbrake: 2.95,
      rollFactor: 0.042,
      pitchFactor: 0.034,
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
    url: assetUrl('models/maybach.glb'),
    targetLength: 5.2,
    yawOffset: -Math.PI / 2,
    isEv: false,
    accent: '#d8b47c',
    stats: { speed: 94, drift: 76, grip: 84, boost: 88 },
    physics: {
      maxSpeed: 238,
      accel: 23.8,
      boostAccel: 35.5,
      turnBase: 0.72,
      turnSpeedFactor: 0.0074,
      handbrakeTurnMul: 1.36,
      driftGain: 1.08,
      alignNormal: 2.9,
      alignHandbrake: 1.32,
      latDampNormal: 4.2,
      latDampHandbrake: 2.3,
      rollFactor: 0.062,
      pitchFactor: 0.048,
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
    url: assetUrl('models/c63-dtm.glb'),
    targetLength: 4.82,
    yawOffset: Math.PI,
    isEv: false,
    accent: '#ff5268',
    stats: { speed: 98, drift: 84, grip: 96, boost: 94 },
    physics: {
      maxSpeed: 248,
      accel: 28.0,
      boostAccel: 39,
      turnBase: 0.94,
      turnSpeedFactor: 0.009,
      handbrakeTurnMul: 1.4,
      driftGain: 1.12,
      alignNormal: 3.15,
      alignHandbrake: 1.44,
      latDampNormal: 5.8,
      latDampHandbrake: 3.0,
      rollFactor: 0.034,
      pitchFactor: 0.028,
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

export const AI_LIGHT_POOL = ['ae86', 'rx7', 'nissan-z'];

let glowMapCache = null;
function getGlowTexture() {
  if (glowMapCache) return glowMapCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.94)');
  grad.addColorStop(0.2, 'rgba(255,236,210,0.46)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.1)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  glowMapCache = new THREE.CanvasTexture(canvas);
  return glowMapCache;
}

/** 柔和无硬边地面前照灯光斑（全方向渐隐到 0，零矩形切边） */
let roadBeamTexCache = null;
function getRoadBeamTexture() {
  if (roadBeamTexCache) return roadBeamTexCache;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 256, 256);

  for (const cx of [104, 152]) {
    c.save();
    c.translate(cx, 154);
    c.scale(0.55, 1.0);
    const g = c.createRadialGradient(0, 56, 4, 0, 0, 102);
    g.addColorStop(0.0, 'rgba(220,242,255,0.44)');
    g.addColorStop(0.35, 'rgba(182,224,255,0.2)');
    g.addColorStop(0.72, 'rgba(145,198,248,0.06)');
    g.addColorStop(1.0, 'rgba(140,195,255,0.0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 102, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  roadBeamTexCache = new THREE.CanvasTexture(canvas);
  return roadBeamTexCache;
}

/** 柔化车底接触阴影（让 6 台车稳稳扎根湿滑柏油路面，绝不浮空） */
let contactShadowTexCache = null;
function getContactShadowTexture() {
  if (contactShadowTexCache) return contactShadowTexCache;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(64, 128, 14, 64, 128, 62);
  g.addColorStop(0.0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.56)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.18)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  c.save();
  c.scale(1, 2);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  c.restore();
  contactShadowTexCache = new THREE.CanvasTexture(canvas);
  return contactShadowTexCache;
}

const loader = new GLTFLoader();
const modelCache = new Map(); // carId -> Promise<THREE.Group>

/** 严格尾灯材质识别：排除刹车盘/卡钳(Brakes/brake_rotor/brake_caliper)，杜绝 Model 3/Nissan Z 轮毂误亮红光 */
function isTailMaterialName(name) {
  const n = (name || '').toLowerCase();
  if (!n) return false;
  if (/caliper|rotor|disc|disk|pad|^brakes$/.test(n)) return false;
  return /tail|taillight|brake_?light|brek_?emiss|stop_?light|lamps_emissive/.test(n);
}

const isMobileRuntime = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer:coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600);

/**
 * 优化材质：
 * - 关闭 transmission 额外渲染 pass，保留车漆镜面与轮胎哑光对比；
 * - 移动端将 glTF 扩展生成的重型 MeshPhysicalMaterial（clearcoat/specular）无损收敛为高效 PBR MeshStandardMaterial，
 *   完整保留全部颜色/法线/粗糙度/金属度/自发光贴图与高反光车漆质感，显著减轻手机 GPU 负载、切车卡顿与发热。
 */
function tuneMaterial(mat) {
  if (!mat) return mat;
  const mobile = isMobileRuntime();
  let m;
  if (mobile && mat.isMeshPhysicalMaterial) {
    m = new THREE.MeshStandardMaterial({
      name: mat.name || '',
      color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
      map: mat.map || null,
      normalMap: mat.normalMap || null,
      normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
      roughnessMap: mat.roughnessMap || null,
      metalnessMap: mat.metalnessMap || null,
      aoMap: mat.aoMap || null,
      aoMapIntensity: mat.aoMapIntensity ?? 1,
      emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: mat.emissiveMap || null,
      emissiveIntensity: mat.emissiveIntensity ?? 1,
      roughness: mat.roughness ?? 0.38,
      metalness: mat.metalness ?? 0.22,
      transparent: mat.transparent || (mat.transmission > 0),
      opacity: mat.transmission > 0 ? Math.min(mat.opacity ?? 1, 0.52) : (mat.opacity ?? 1),
      alphaTest: mat.alphaTest ?? 0,
      side: mat.side ?? THREE.FrontSide,
      vertexColors: !!mat.vertexColors,
      flatShading: !!mat.flatShading,
    });
  } else {
    m = mat.clone();
  }
  const name = (m.name || '').toLowerCase();

  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
    if (m[k]) m[k].anisotropy = mobile ? 2 : 4;
  }

  if ('transmission' in m && m.transmission > 0) {
    m.transmission = 0;
    m.transparent = true;
    m.opacity = Math.min(m.opacity || 1, 0.52);
    m.roughness = 0.08;
    m.metalness = 0.25;
  }

  if ('envMapIntensity' in m) {
    if (/glass|window|windshield|lens|clear/.test(name)) {
      m.envMapIntensity = 1.75;
      m.roughness = Math.min(m.roughness ?? 0.1, 0.12);
    } else if (/tyre|tire|rubber|profiel|carpet|interior/.test(name)) {
      m.envMapIntensity = 0.45;
      m.roughness = Math.max(m.roughness ?? 0.82, 0.78);
    } else if (/caliper|rotor|brakes/.test(name)) {
      m.envMapIntensity = 0.9;
      m.roughness = 0.35;
      m.metalness = 0.72;
    } else if (/paint|body|chrome|trim|metal|rim|wheel|exterior/.test(name)) {
      m.envMapIntensity = mobile ? 1.55 : 1.45;
      if (mobile) {
        m.roughness = Math.min(m.roughness ?? 0.24, 0.22);
      } else if ('clearcoat' in m) {
        m.clearcoat = Math.max(m.clearcoat || 0, 0.75);
        m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.12, 0.14);
      }
    } else {
      m.envMapIntensity = 1.15;
    }
  }
  return m;
}

/**
 * 针对合并了四轮三角形的车型（如 Maybach materialmerger），按 wrapper 空间的 4 象限把轮胎/轮毂/刹车盘
 * 精准拆分成 4 个独立子网格，使其与其余 5 台车同样具备前轮转向与四轮滚动。
 */
function splitMergedWheelMeshes(wrapper, source) {
  const wheelMatRe = /^(disk|monoblockecentre|monoblockerim|profiel02|tyre_side)$/i;
  const toSplit = [];
  source.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const matName = Array.isArray(o.material) ? o.material.map((m) => m.name).join(',') : (o.material?.name || '');
    if (wheelMatRe.test(matName.trim())) toSplit.push(o);
  });
  if (!toSplit.length) return { FL: [], FR: [], RL: [], RR: [] };

  wrapper.updateMatrixWorld(true);
  const invWrapper = new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
  const buckets = { FL: [], FR: [], RL: [], RR: [] };
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const matToWrapper = new THREE.Matrix4();

  for (const mesh of toSplit) {
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    if (!pos) continue;
    const norm = geom.getAttribute('normal');
    const uv = geom.getAttribute('uv');
    const idx = geom.getIndex();
    matToWrapper.multiplyMatrices(invWrapper, mesh.matrixWorld);

    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    const quadVerts = { FL: [], FR: [], RL: [], RR: [] };
    const quadNorms = { FL: [], FR: [], RL: [], RR: [] };
    const quadUvs = { FL: [], FR: [], RL: [], RR: [] };
    const normalMat = new THREE.Matrix3().getNormalMatrix(matToWrapper);
    const nTmp = new THREE.Vector3();

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(matToWrapper);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matToWrapper);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matToWrapper);

      const cx = (vA.x + vB.x + vC.x) / 3;
      const cz = (vA.z + vB.z + vC.z) / 3;
      const key = `${cz < 0 ? 'F' : 'R'}${cx < 0 ? 'L' : 'R'}`;

      const pv = quadVerts[key];
      pv.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);

      if (norm) {
        const pn = quadNorms[key];
        for (const vi of [i0, i1, i2]) {
          nTmp.fromBufferAttribute(norm, vi).applyMatrix3(normalMat).normalize();
          pn.push(nTmp.x, nTmp.y, nTmp.z);
        }
      }
      if (uv) {
        const pu = quadUvs[key];
        for (const vi of [i0, i1, i2]) pu.push(uv.getX(vi), uv.getY(vi));
      }
    }

    const isTire = /profiel|tyre/i.test(mesh.material?.name || '');
    for (const key of ['FL', 'FR', 'RL', 'RR']) {
      if (!quadVerts[key].length) continue;
      const subGeo = new THREE.BufferGeometry();
      subGeo.setAttribute('position', new THREE.Float32BufferAttribute(quadVerts[key], 3));
      if (quadNorms[key].length) {
        subGeo.setAttribute('normal', new THREE.Float32BufferAttribute(quadNorms[key], 3));
      } else {
        subGeo.computeVertexNormals();
      }
      if (quadUvs[key].length) {
        subGeo.setAttribute('uv', new THREE.Float32BufferAttribute(quadUvs[key], 2));
      }
      const subMesh = new THREE.Mesh(subGeo, mesh.material);
      subMesh.name = `${mesh.name}_${key}`;
      subMesh.userData.isTirePart = isTire;
      wrapper.add(subMesh);
      buckets[key].push(subMesh);
    }

    // 隐藏并移除原合并大网格，防止双份重叠
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  return buckets;
}

/**
 * 为全部 6 台车建立精确同心的 4 轮枢轴（wheel_pivot_FL/FR/RL/RR -> wheel_spin_*）
 * - 旋转轴心严格取【轮胎/轮毂几何中心】，避免被刹车卡钳或偏心零件拉偏
 * - 前轮刹车卡钳挂载到 steerPivot（随前轮转向，不随车轮滚转）
 * - 自动把 4 轮实测最低点精确校准至 y = 0.000
 */
function attachAndCalibrateWheels(wrapper, oriented, source, carId) {
  wrapper.updateMatrixWorld(true);
  const spinBuckets = { FL: [], FR: [], RL: [], RR: [] };
  const centerBuckets = { FL: [], FR: [], RL: [], RR: [] }; // 仅轮胎/轮毂，用于精确算圆心与接地高度
  const steerOnlyBuckets = { FL: [], FR: [], RL: [], RR: [] }; // 仅前轮卡钳，随转向不滚转

  const tmpBox = new THREE.Box3();
  const tmpCtr = new THREE.Vector3();
  const classifyKey = (obj) => {
    tmpBox.setFromObject(obj);
    if (tmpBox.isEmpty()) return null;
    tmpBox.getCenter(tmpCtr);
    const localCtr = wrapper.worldToLocal(tmpCtr.clone());
    return `${localCtr.z < 0 ? 'F' : 'R'}${localCtr.x < 0 ? 'L' : 'R'}`;
  };

  if (carId === 'maybach') {
    const split = splitMergedWheelMeshes(wrapper, source);
    for (const key of ['FL', 'FR', 'RL', 'RR']) {
      for (const m of split[key]) {
        spinBuckets[key].push(m);
        if (m.userData.isTirePart) centerBuckets[key].push(m);
      }
      if (!centerBuckets[key].length) centerBuckets[key].push(...spinBuckets[key]);
    }
  } else {
    const spinCandidates = [];
    const centerCandidates = [];
    const steerCandidates = [];

    if (carId === 'ae86') {
      source.traverse((o) => {
        if (/^Circle\.?00[1235]_/.test(o.name)) {
          spinCandidates.push(o);
          centerCandidates.push(o);
        }
      });
    } else if (carId === 'rx7') {
      source.traverse((o) => {
        if (['FL', 'FR', 'RL', 'RR'].includes(o.name)) {
          spinCandidates.push(o);
          centerCandidates.push(o);
        }
      });
    } else if (carId === 'nissan-z') {
      source.traverse((o) => {
        if (/^wheel_(FL|FR|RL|RR)_mesh_wheel_/i.test(o.name) && o.isMesh) {
          spinCandidates.push(o);
          if (/tire/i.test(o.name)) centerCandidates.push(o);
        } else if (/^mesh_rotor_/i.test(o.name) && o.isMesh) {
          spinCandidates.push(o);
        } else if (/^mesh_(caliper|brake_logo)_/i.test(o.name) && o.isMesh) {
          steerCandidates.push(o);
        }
      });
    } else if (carId === 'model3') {
      source.traverse((o) => {
        if (/^Wheel_Pinwheel_No_Cap_\d+$/.test(o.name)) {
          spinCandidates.push(o);
          centerCandidates.push(o);
        } else if (/^Rotor_Std_[FR]_[LR][FR]_\d+$/.test(o.name)) {
          spinCandidates.push(o);
        } else if (/^Caliper_Std_F_[LR]F_\d+$/.test(o.name)) {
          steerCandidates.push(o);
        }
      });
    } else if (carId === 'c63-dtm') {
      source.traverse((o) => {
        if (!o.isMesh) return;
        if (/STEERING/i.test(o.name)) return;
        if (/TYRE/i.test(o.name)) {
          spinCandidates.push(o);
          centerCandidates.push(o);
        } else if (/WHEEL|ROTOR/i.test(o.name)) {
          spinCandidates.push(o);
        } else if (/BRAKE_CALIPER_FRONT/i.test(o.name)) {
          steerCandidates.push(o);
        }
      });
    }

    for (const o of spinCandidates) {
      const k = classifyKey(o);
      if (k) spinBuckets[k].push(o);
    }
    for (const o of centerCandidates) {
      const k = classifyKey(o);
      if (k) centerBuckets[k].push(o);
    }
    for (const o of steerCandidates) {
      const k = classifyKey(o);
      if (k && k.startsWith('F')) steerOnlyBuckets[k].push(o);
    }
  }

  // 先用四轮轮胎真实包围盒校准整体接地高度（确保四轮底面贴合 y = 0.000）
  wrapper.updateMatrixWorld(true);
  let lowestWheelY = Infinity;
  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const refObjs = centerBuckets[key].length ? centerBuckets[key] : spinBuckets[key];
    for (const o of refObjs) {
      tmpBox.setFromObject(o);
      if (!tmpBox.isEmpty() && tmpBox.min.y < lowestWheelY) lowestWheelY = tmpBox.min.y;
    }
  }
  if (Number.isFinite(lowestWheelY) && Math.abs(lowestWheelY) > 0.0005) {
    oriented.position.y -= lowestWheelY;
    // 若是拆分到 wrapper 顶层的子网格（Maybach），同步下移
    if (carId === 'maybach') {
      for (const key of ['FL', 'FR', 'RL', 'RR']) {
        for (const o of spinBuckets[key]) o.position.y -= lowestWheelY;
      }
    }
    wrapper.updateMatrixWorld(true);
  }

  const pivots = [];
  const wheelReport = {};

  for (const key of ['FL', 'FR', 'RL', 'RR']) {
    const spinObjs = spinBuckets[key];
    if (!spinObjs.length) continue;
    const refObjs = centerBuckets[key].length ? centerBuckets[key] : spinObjs;

    const mergedRef = new THREE.Box3();
    for (const o of refObjs) mergedRef.expandByObject(o);
    if (mergedRef.isEmpty()) continue;

    const worldCenter = mergedRef.getCenter(new THREE.Vector3());
    const localCenter = wrapper.worldToLocal(worldCenter.clone());
    const refSize = mergedRef.getSize(new THREE.Vector3());
    const radius = Math.max(0.24, refSize.y * 0.5);

    const steerPivot = new THREE.Group();
    steerPivot.name = `wheel_pivot_${key}`;
    steerPivot.userData.wheelFront = key.startsWith('F');
    steerPivot.userData.wheelRadius = radius;
    steerPivot.position.copy(localCenter);

    const spinPivot = new THREE.Group();
    spinPivot.name = `wheel_spin_${key}`;
    steerPivot.add(spinPivot);

    wrapper.add(steerPivot);
    wrapper.updateMatrixWorld(true);

    for (const o of spinObjs) {
      spinPivot.attach(o);
    }
    for (const o of steerOnlyBuckets[key]) {
      steerPivot.attach(o);
    }

    // 二次微调单个轮组（防前后轮胎微小制造公差导致的 5~8mm 悬空）
    wrapper.updateMatrixWorld(true);
    const checkBox = new THREE.Box3().setFromObject(spinPivot);
    if (!checkBox.isEmpty() && Math.abs(checkBox.min.y) < 0.025 && checkBox.min.y > 0.002) {
      steerPivot.position.y -= checkBox.min.y;
    }

    wrapper.updateMatrixWorld(true);
    const verifiedBox = new THREE.Box3().setFromObject(spinPivot);
    wheelReport[key] = {
      center: steerPivot.position.toArray().map((v) => +v.toFixed(3)),
      radius: +radius.toFixed(3),
      minY: +verifiedBox.min.y.toFixed(4),
      parts: spinObjs.length,
    };

    pivots.push({ steerPivot, spinPivot, front: key.startsWith('F'), radius });
  }

  return { pivots, wheelReport };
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
  const { pivots: wheelPivots, wheelReport } = attachAndCalibrateWheels(wrapper, oriented, source, spec.id);

  wrapper.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const bounds = {
    minX: finalBox.min.x,
    maxX: finalBox.max.x,
    minY: finalBox.min.y,
    maxY: finalBox.max.y,
    minZ: finalBox.min.z,
    maxZ: finalBox.max.z,
    width: finalBox.max.x - finalBox.min.x,
    height: finalBox.max.y - finalBox.min.y,
    length: finalBox.max.z - finalBox.min.z,
  };

  wrapper.userData = { bounds, tailMats, wheelPivots, wheelReport, carId: spec.id };
  return wrapper;
}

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

function cloneFromPrototype(proto, isAi = false) {
  const clone = proto.clone(true);
  const srcTail = new Set(proto.userData.tailMats || []);
  const tailMats = [];
  const wheelPivots = [];

  if (!isAi) {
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

  clone.traverse((o) => {
    if (o.name && o.name.startsWith('wheel_pivot_')) {
      const key = o.name.slice('wheel_pivot_'.length);
      const spin = o.children.find((ch) => ch.name === `wheel_spin_${key}`) || o.children[0];
      if (spin) {
        wheelPivots.push({
          steerPivot: o,
          spinPivot: spin,
          front: key.startsWith('F'),
          radius: o.userData.wheelRadius || 0.33,
        });
      }
    }
  });

  clone.userData = {
    bounds: { ...proto.userData.bounds },
    tailMats,
    wheelPivots,
    wheelReport: proto.userData.wheelReport || {},
    carId: proto.userData.carId,
  };
  return clone;
}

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
    wheelReport: {},
    isPlaceholder: true,
  };
  return g;
}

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
  let wheelReport = {};
  let currentSpec = CARS[0];
  let headlightsOn = true;
  let flashTimer = 0;

  // 车底柔化接触阴影（紧贴地面，不随车身侧倾抬起）
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 4.95),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.022;
  root.add(contactShadow);

  const fxGroup = new THREE.Group();
  shell.add(fxGroup);

  // 柔和地面前照灯扇形光斑（彻底替代硬质穿帮圆锥喇叭）
  const roadBeamMat = new THREE.MeshBasicMaterial({
    map: getRoadBeamTexture(),
    color: 0xcbeaff,
    transparent: true,
    opacity: isAi ? 0.24 : 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const roadBeam = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 22), roadBeamMat);
  roadBeam.rotation.x = -Math.PI / 2;
  roadBeam.position.set(0, 0.04, -12.6);
  root.add(roadBeam);

  const headFlares = [];
  const tailGlows = [];

  for (const side of [-1, 1]) {
    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: 0xc4ebff,
        transparent: true,
        opacity: isAi ? 0.48 : 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.scale.set(0.95, 0.62, 1);
    fxGroup.add(flare);
    headFlares.push({ sprite: flare, side });

    const tGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: 0xff2b45,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tGlow.scale.set(1.18, 0.62, 1);
    fxGroup.add(tGlow);
    tailGlows.push({ sprite: tGlow, side });
  }

  let headSpot = null;
  let tailLight = null;
  let diffuserLight = null;
  let nitroLight = null;
  if (!isAi) {
    headSpot = new THREE.SpotLight(0xd4f0ff, 210, 125, 0.64, 0.85, 1.45);
    headSpot.target.position.set(0, 0.05, -34);
    fxGroup.add(headSpot, headSpot.target);

    tailLight = new THREE.PointLight(0xff2942, 7.2, 16, 1.8);
    fxGroup.add(tailLight);

    diffuserLight = new THREE.PointLight(0xff3048, 2.4, 6, 2);
    fxGroup.add(diffuserLight);

    nitroLight = new THREE.PointLight(0x45d2ff, 0, 16, 1.6);
    fxGroup.add(nitroLight);
  }

  // 双层动态排气/电驱喷焰
  const flame = new THREE.Group();
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 8),
    new THREE.MeshBasicMaterial({
      color: 0x3ec8ff,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameOuter.rotation.x = Math.PI / 2;
  flameOuter.position.z = 0.58;
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.78, 8),
    new THREE.MeshBasicMaterial({
      color: 0xf4fcff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  flameInner.rotation.x = Math.PI / 2;
  flameInner.position.z = 0.34;
  flame.add(flameOuter, flameInner);
  flame.visible = false;
  fxGroup.add(flame);

  // 动态柔边尾灯流光带（长度与亮度随氮气/漂移增强）
  const trailSegments = isAi ? 12 : 26;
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
      opacity: isAi ? 0.45 : 0.78,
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
    const frontY = Math.max(0.54, b.height * 0.5);
    const tailY = Math.max(0.58, b.height * 0.55);
    const frontZ = b.minZ - 0.04;
    const tailZ = b.maxZ + 0.06;

    contactShadow.scale.set(b.width / 1.92, b.length / 4.35, 1);
    roadBeam.position.set(0, 0.036, frontZ - 10.6);

    for (const f of headFlares) {
      f.sprite.position.set(f.side * lampX, frontY + 0.02, frontZ - 0.05);
    }
    for (const tg of tailGlows) {
      tg.sprite.position.set(tg.side * lampX, tailY, tailZ + 0.05);
    }
    if (headSpot) {
      headSpot.position.set(0, frontY + 0.16, frontZ + 0.1);
      headSpot.target.position.set(0, 0.05, frontZ - 32);
    }
    if (tailLight) tailLight.position.set(0, tailY, tailZ + 0.65);
    if (diffuserLight) diffuserLight.position.set(0, 0.28, tailZ + 0.18);
    if (nitroLight) nitroLight.position.set(-lampX * 0.65, 0.42, tailZ + 0.45);
    flame.position.set(-lampX * 0.62, 0.36, tailZ - 0.02);
  }

  fitFxToBounds(currentBounds);

  function applyLoadedModel(proto, spec) {
    currentSpec = spec;
    while (modelSlot.children.length) modelSlot.remove(modelSlot.children[0]);
    const inst = cloneFromPrototype(proto, isAi);
    modelSlot.add(inst);
    tailMats = inst.userData.tailMats || [];
    wheelPivots = inst.userData.wheelPivots || [];
    wheelReport = inst.userData.wheelReport || {};
    fitFxToBounds(inst.userData.bounds || currentBounds);
    flameOuter.material.color.setHex(spec.isEv ? 0x2cf0e6 : 0x3ec8ff);
  }

  function setLightState({ brake = false, drift = false, boost = false, turboBurst = false } = {}, dt = 0.016) {
    if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
    const flashBoost = flashTimer > 0 ? 1 + (flashTimer / 0.28) * 1.45 : 1;

    const beamVis = headlightsOn || flashTimer > 0;
    roadBeam.visible = beamVis;
    roadBeamMat.opacity = (isAi ? 0.22 : 0.4) * (flashTimer > 0 ? 1.45 : 1);
    for (const f of headFlares) {
      f.sprite.visible = beamVis;
      f.sprite.scale.setScalar((isAi ? 0.78 : 0.96) * (flashTimer > 0 ? 1.5 : 1));
    }
    if (headSpot) {
      headSpot.intensity = beamVis ? 215 * flashBoost : 0;
    }

    const tailMul = headlightsOn ? 1 : 0.62;
    const scaleX = brake ? 1.85 : boost || turboBurst ? 1.65 : drift ? 1.48 : 1.18;
    const scaleY = brake ? 0.94 : boost || turboBurst ? 0.86 : drift ? 0.78 : 0.62;
    const op = (brake ? 1.0 : boost || turboBurst ? 0.94 : drift ? 0.85 : 0.64) * tailMul;
    for (const tg of tailGlows) {
      tg.sprite.scale.set(scaleX, scaleY, 1);
      tg.sprite.material.opacity = op;
    }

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
      const target = (brake ? 22 : drift ? 14 : 7.2) * tailMul;
      tailLight.intensity += (target - tailLight.intensity) * 0.25;
    }
    if (diffuserLight) {
      const targetD = (brake ? 9.5 : drift ? 6.0 : 2.2) * tailMul;
      diffuserLight.intensity += (targetD - diffuserLight.intensity) * 0.25;
    }
    if (nitroLight) {
      const targetN = boost || turboBurst ? 24 : 0;
      nitroLight.intensity += (targetN - nitroLight.intensity) * 0.32;
    }
  }

  function setHeadlightsOn(on, triggerFlash = false) {
    headlightsOn = !!on;
    if (triggerFlash && on) flashTimer = 0.28;
  }

  /** 按物理线速度 v / r 精准滚动四轮，前轮随转向角摆动 */
  function updateWheels(speedKmh, steeringRad, dt) {
    if (!wheelPivots.length) return;
    const vMetersPerSec = speedKmh / 3.6;
    for (let i = 0; i < wheelPivots.length; i++) {
      const wp = wheelPivots[i];
      const rad = wp.radius || 0.33;
      // 车头朝 -Z 行进，滚动绕 +X 负方向
      wp.spinPivot.rotation.x -= (vMetersPerSec / rad) * dt;
      if (wp.front) {
        wp.steerPivot.rotation.y = -steeringRad * 0.42;
      }
    }
  }

  function updateTrails(history, { visible = false, boost = false, brake = false, drift = false, overdrive = false, turboBurst = false } = {}) {
    trails.visible = visible && history.length >= 2;
    if (!trails.visible) return;
    const lampX = Math.max(0.55, currentBounds.width * 0.34);
    const tailZ = currentBounds.maxZ + 0.06;
    const energized = boost || turboBurst || overdrive;
    const activeSegs = energized ? trailSegments : drift || brake ? Math.min(trailSegments, 18) : Math.min(trailSegments, 9);
    const baseHalfW = overdrive ? 0.21 : boost || turboBurst ? 0.17 : brake ? 0.14 : drift ? 0.125 : 0.068;

    const r0 = overdrive ? 1.0 : turboBurst ? 0.36 : boost ? (currentSpec.isEv ? 0.18 : 0.95) : 0.95;
    const g0 = overdrive ? 0.62 : turboBurst ? 0.92 : boost ? (currentSpec.isEv ? 0.94 : 0.28) : brake ? 0.05 : 0.08;
    const b0 = overdrive ? 0.18 : turboBurst ? 1.0 : boost ? (currentSpec.isEv ? 1.0 : 0.42) : brake ? 0.08 : 0.1;

    const intensityScale = energized ? 1.15 : drift ? 0.82 : 0.34;

    let ptr = 0;
    for (let side = 0; side < 2; side++) {
      const shift = side === 0 ? lampX : -lampX;
      for (let i = 0; i < trailSegments; i++) {
        const idxA = Math.min(i, activeSegs - 1, history.length - 1);
        const idxB = Math.min(i + 1, activeSegs - 1, history.length - 1);
        const a = history[idxA];
        const b = history[idxB];
        const t0 = i < activeSegs ? 1 - i / activeSegs : 0;
        const t1 = i + 1 < activeSegs ? 1 - (i + 1) / activeSegs : 0;
        const w0 = 0.012 + (baseHalfW - 0.012) * t0;
        const w1 = 0.012 + (baseHalfW - 0.012) * t1;
        const c0 = t0 * t0 * intensityScale;
        const c1 = t1 * t1 * intensityScale;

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
    get wheelCount() { return wheelPivots.length; },
    get wheelReport() { return wheelReport; },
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
