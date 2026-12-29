import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { roadAt, roadPos, wrapS, signedTrackDelta, isInTunnel } from './world.js';
import { assetUrl } from './assetUrl.js';

/**
 * 跑图突发事件系统（秋名山暴雨落雷 + 赛博涩谷斑马线灭霸/凑企鹅过马路）
 * - 行人 3D 模型全部按需懒加载，不拖慢首屏
 * - 强视觉预警 + 清晰闪避收益（积分/氮气/金币）与趣味碰撞反馈（绝不卡死）
 */

const gltfLoader = new GLTFLoader();
const pedProtoCache = new Map();
const pedLoading = new Map();

const PED_SPECS = {
  thanos: {
    id: 'thanos',
    name: '灭霸',
    url: assetUrl('models/pedestrians/thanos/scene.gltf'),
    targetHeight: 2.65,
    walkSpeed: 3.3,
    badgeBg: '#2e0d42',
    badgeBorder: '#c468ff',
    badgeText: '⚡ 灭霸过马路',
    fallbackColor: 0x7b3fb2,
    dodgeReward: { score: 650, credits: 65, nitro: 0.25 },
  },
  penguin: {
    id: 'penguin',
    name: '凑企鹅',
    url: assetUrl('models/pedestrians/minato-penguin.glb'),
    targetHeight: 2.15,
    walkSpeed: 4.1,
    badgeBg: '#0b2538',
    badgeBorder: '#5ef0ff',
    badgeText: '🐧 凑企鹅过街',
    fallbackColor: 0x3ec8e8,
    dodgeReward: { score: 600, credits: 60, nitro: 0.25 },
  },
};

function createPedBadgeTexture(text, bg, border) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(4, 8, 248, 48);
  g.strokeStyle = border;
  g.lineWidth = 4;
  g.strokeRect(4, 8, 248, 48);
  g.fillStyle = '#ffffff';
  g.font = '900 28px "Noto Sans SC", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function loadPedestrianPrototype(kind) {
  if (pedProtoCache.has(kind)) return Promise.resolve(pedProtoCache.get(kind));
  if (pedLoading.has(kind)) return pedLoading.get(kind);
  const spec = PED_SPECS[kind];
  if (!spec) return Promise.reject(new Error(`Unknown ped ${kind}`));

  const p = new Promise((resolve, reject) => {
    gltfLoader.load(
      spec.url,
      (gltf) => {
        const root = new THREE.Group();
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const h = Math.max(0.01, size.y);
        const scale = spec.targetHeight / h;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

        model.traverse((obj) => {
          if (obj.isMesh) {
            obj.frustumCulled = false;
          }
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if ('envMapIntensity' in m) m.envMapIntensity = 1.4;
              // 雨夜中适当保留角色柔和受光补亮，确保灭霸紫甲与凑企鹅黑白轮廓一眼看清
              if (m.map && 'emissiveMap' in m && !m.emissiveMap) {
                m.emissiveMap = m.map;
                m.emissive = new THREE.Color(0xffffff);
                m.emissiveIntensity = kind === 'penguin' ? 0.52 : 0.36;
              } else if ('emissive' in m && m.color) {
                m.emissive = m.color.clone();
                m.emissiveIntensity = kind === 'penguin' ? 0.48 : 0.32;
              }
            }
          }
        });

        root.add(model);
        const entry = { root, animations: gltf.animations || [] };
        pedProtoCache.set(kind, entry);
        pedLoading.delete(kind);
        resolve(entry);
      },
      undefined,
      (err) => {
        pedLoading.delete(kind);
        reject(err);
      }
    );
  });
  pedLoading.set(kind, p);
  return p;
}

/** 确定性伪随机（供初始化一次性预构建 4 套分形多叉闪电模板，运行期零分配零卡顿！） */
function makeSeededRnd(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 横向高斯羽化电弧贴图（u=0.5 炽白中心，u=0/1 丝滑渐隐到 0，彻底消除硬边灯管感！） */
function createBoltBeamTexture(sharpness = 2.6, edgeColor = [110, 200, 255]) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 8);
  for (let x = 0; x < 64; x++) {
    const u = x / 63;
    const d = Math.abs(u - 0.5) * 2; // 0 at center, 1 at edge
    const falloff = Math.exp(-Math.pow(d * sharpness, 2)) * Math.max(0, 1 - Math.pow(d, 4));
    const coreMix = Math.exp(-Math.pow(d * (sharpness * 1.85), 2));
    const r = Math.round(edgeColor[0] + (255 - edgeColor[0]) * coreMix);
    const gr = Math.round(edgeColor[1] + (255 - edgeColor[1]) * coreMix);
    const b = Math.round(edgeColor[2] + (255 - edgeColor[2]) * coreMix);
    const a = Math.round(Math.max(0, Math.min(1, falloff)) * 255);
    for (let y = 0; y < 8; y++) {
      const idx = (y * 64 + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = gr;
      img.data[idx + 2] = b;
      img.data[idx + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 用中点位移递归生成高频自然锯齿闪电折线点序列（还原真实高压击穿的细碎拐折） */
function subdivideBolt(start, end, depth, disp, rng) {
  let pts = [start.clone(), end.clone()];
  let spread = disp;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      // 横向剧烈高频尖锐锯齿，末级保留微妙颤抖感
      const jitter = (rng() - 0.5) * 2 * spread;
      const jitterZ = (rng() - 0.5) * 2 * spread;
      mid.x += jitter;
      mid.z += jitterZ;
      mid.y += (rng() - 0.5) * spread * 0.2;
      next.push(mid, b);
    }
    pts = next;
    spread *= 0.52;
  }
  return pts;
}

/**
 * 将折线以“连续无缝双正交丝带”写入合批缓冲（带 UV 羽化坐标与顶点色末端自然淡出）
 * 拐角处节点共用边缘点，绝无折口锯齿或矩形塑料条感！
 */
function appendRibbonSegments(buf, pts, widthStart, widthEnd, alphaStart = 1.0, alphaEnd = 1.0) {
  const n = pts.length;
  if (n < 2) return;
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const refAxes = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)];

  for (let axisIdx = 0; axisIdx < 2; axisIdx++) {
    const refAxis = refAxes[axisIdx];
    const leftPts = new Array(n);
    const rightPts = new Array(n);
    const intensities = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const halfW = (widthStart + (widthEnd - widthStart) * t) * 0.5;
      intensities[i] = alphaStart + (alphaEnd - alphaStart) * t;

      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      tangent.subVectors(next, prev);
      if (tangent.lengthSq() < 1e-6) tangent.set(0, -1, 0);
      else tangent.normalize();

      side.crossVectors(tangent, refAxis);
      if (side.lengthSq() < 0.04) {
        side.crossVectors(tangent, axisIdx === 0 ? refAxes[1] : new THREE.Vector3(0, 1, 0));
      }
      side.normalize().multiplyScalar(halfW);

      leftPts[i] = pts[i].clone().sub(side);
      rightPts[i] = pts[i].clone().add(side);
    }

    for (let i = 0; i < n - 1; i++) {
      const l0 = leftPts[i];
      const r0 = rightPts[i];
      const l1 = leftPts[i + 1];
      const r1 = rightPts[i + 1];
      const c0 = intensities[i];
      const c1 = intensities[i + 1];

      buf.pos.push(
        l0.x, l0.y, l0.z,
        r0.x, r0.y, r0.z,
        r1.x, r1.y, r1.z,
        l0.x, l0.y, l0.z,
        r1.x, r1.y, r1.z,
        l1.x, l1.y, l1.z
      );
      buf.uv.push(
        0, 0, 1, 0, 1, 1,
        0, 0, 1, 1, 0, 1
      );
      buf.col.push(
        c0, c0, c0, c0, c0, c0, c1, c1, c1,
        c0, c0, c0, c1, c1, c1, c1, c1, c1
      );
    }
  }
}

function buildRibbonGeometry(buf) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  return geo;
}

/** 预构建一套包含高频锯齿主干 + 8 条自然树状分支 + 细须神经叉 + 贴地电弧的写实分形闪电 */
function createFractalLightningVariant(seed, coreMat, glowMat) {
  const rng = makeSeededRnd(seed);
  const coreBuf = { pos: [], uv: [], col: [] };
  const glowBuf = { pos: [], uv: [], col: [] };

  // 1. 主闪电干道：5 级中点位移（33 个高频尖锐拐点），从高空雷云 y=52m 劈向地面落点
  const top = new THREE.Vector3((rng() - 0.5) * 14, 52, (rng() - 0.5) * 14);
  const ground = new THREE.Vector3(0, 0.08, 0);
  const mainPts = subdivideBolt(top, ground, 5, 4.4, rng);
  // 炽白电弧芯细而锐利，外层羽化电离晕宽而柔和（无任何硬边！）
  appendRibbonSegments(coreBuf, mainPts, 0.34, 0.18, 1.0, 1.0);
  appendRibbonSegments(glowBuf, mainPts, 2.55, 1.55, 0.95, 1.0);

  // 2. 8 条高中低空自然树状分叉枝干 + 毛细二级分叉（末端亮度自然羽化消失）
  const branchIndices = [4, 7, 10, 13, 16, 19, 22, 26];
  for (let bIdx = 0; bIdx < branchIndices.length; bIdx++) {
    const idx = branchIndices[bIdx];
    const origin = mainPts[idx];
    const angle = (bIdx * 2.39996) + (rng() - 0.5) * 0.9; // 黄金角分散，任意视角都层次饱满
    const reach = 5.5 + rng() * 11.5;
    const drop = 7 + rng() * 14;
    const tip = new THREE.Vector3(
      origin.x + Math.cos(angle) * reach,
      Math.max(1.4, origin.y - drop),
      origin.z + Math.sin(angle) * reach
    );
    const bPts = subdivideBolt(origin, tip, 4, 2.1, rng);
    const bCoreW = idx < 18 ? 0.16 : 0.12;
    const bGlowW = idx < 18 ? 1.15 : 0.85;
    appendRibbonSegments(coreBuf, bPts, bCoreW, 0.02, 0.92, 0.08);
    appendRibbonSegments(glowBuf, bPts, bGlowW, 0.16, 0.78, 0.04);

    // 二级毛细细须叉（每条主分支抽 1~2 条细叉）
    for (const frac of [0.35, 0.62]) {
      if (frac > 0.5 && rng() < 0.45) continue;
      const subOrigin = bPts[Math.floor(bPts.length * frac)];
      const subAng = angle + (rng() < 0.5 ? 0.55 + rng() * 0.4 : -(0.55 + rng() * 0.4));
      const subTip = new THREE.Vector3(
        subOrigin.x + Math.cos(subAng) * (3.2 + rng() * 4.8),
        Math.max(0.8, subOrigin.y - (3.5 + rng() * 6)),
        subOrigin.z + Math.sin(subAng) * (3.2 + rng() * 4.8)
      );
      const sPts = subdivideBolt(subOrigin, subTip, 3, 1.05, rng);
      appendRibbonSegments(coreBuf, sPts, 0.08, 0.015, 0.68, 0.0);
      appendRibbonSegments(glowBuf, sPts, 0.56, 0.08, 0.55, 0.0);
    }
  }

  // 3. 路面落点 6 条放射状贴地爬行电弧丝（照亮湿滑沥青，取代生硬法阵圆盘）
  for (let g = 0; g < 6; g++) {
    const a = (g / 6) * Math.PI * 2 + rng() * 0.5;
    const len = 4.2 + rng() * 3.8;
    const endG = new THREE.Vector3(Math.cos(a) * len, 0.1, Math.sin(a) * len);
    const gPts = subdivideBolt(new THREE.Vector3(0, 0.22, 0), endG, 3, 0.65, rng);
    for (const pt of gPts) pt.y = Math.max(0.08, Math.min(0.48, pt.y));
    appendRibbonSegments(coreBuf, gPts, 0.16, 0.025, 1.0, 0.0);
    appendRibbonSegments(glowBuf, gPts, 0.92, 0.14, 0.88, 0.0);
  }

  const group = new THREE.Group();
  const coreMesh = new THREE.Mesh(buildRibbonGeometry(coreBuf), coreMat);
  const glowMesh = new THREE.Mesh(buildRibbonGeometry(glowBuf), glowMat);
  coreMesh.frustumCulled = false;
  glowMesh.frustumCulled = false;
  group.add(glowMesh, coreMesh);
  group.visible = false;
  return group;
}

/** 柔和径向渐变贴图（供高空雷云爆闪与地面电光池零开销渲染） */
function createRadialFlashTexture(innerRgba, midRgba) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.32, midRgba);
  grad.addColorStop(0.7, 'rgba(90,190,255,0.12)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEventManager(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // =========================================================================
  // 1. 秋名山暴雨真实落雷（全部预构建模板池：劈雷瞬间 0 分配、0 GC、0 卡顿！）
  // =========================================================================
  const flashTex = createRadialFlashTexture('rgba(255,255,255,1)', 'rgba(155,222,255,0.72)');
  const cloudTex = createRadialFlashTexture('rgba(224,242,255,0.95)', 'rgba(128,176,255,0.46)');
  const boltCoreTex = createBoltBeamTexture(3.1, [210, 240, 255]);
  const boltGlowTex = createBoltBeamTexture(1.9, [118, 178, 255]);

  const warnGroup = new THREE.Group();
  warnGroup.visible = false;
  const outerRingMat = new THREE.MeshBasicMaterial({ color: 0x76e8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.55, 36), outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  const innerRingMat = new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 2.8, 32), innerRingMat);
  innerRing.rotation.x = -Math.PI / 2;

  // 替换旧版科幻粗圆柱：改为路面 4 道高斯羽化跳动静电前兆弧 + 高空微弱云层蓄电闪光
  const preArcMat = new THREE.MeshBasicMaterial({ map: boltCoreTex, vertexColors: true, color: 0xbaf4ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const preArcBuf = { pos: [], uv: [], col: [] };
  const preRng = makeSeededRnd(7731);
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2;
    const pts = subdivideBolt(
      new THREE.Vector3(Math.cos(ang) * 2.8, 0.08, Math.sin(ang) * 2.8),
      new THREE.Vector3((preRng() - 0.5) * 0.8, 2.6 + preRng() * 1.8, (preRng() - 0.5) * 0.8),
      3,
      0.55,
      preRng
    );
    appendRibbonSegments(preArcBuf, pts, 0.16, 0.04, 0.95, 0.1);
  }
  const preArcMesh = new THREE.Mesh(buildRibbonGeometry(preArcBuf), preArcMat);
  const preCloudMat = new THREE.SpriteMaterial({ map: cloudTex, color: 0xbce6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const preCloudSprite = new THREE.Sprite(preCloudMat);
  preCloudSprite.position.set(0, 32, 0);
  preCloudSprite.scale.set(66, 26, 1);
  warnGroup.add(outerRing, innerRing, preArcMesh, preCloudSprite);
  root.add(warnGroup);

  // 预构建 4 套形态各异的多叉写实分形闪电（高斯羽化双层光带，零硬边，劈下耗时 <0.1ms 绝对不卡！）
  const strikeGroup = new THREE.Group();
  strikeGroup.visible = false;
  const boltMatCore = new THREE.MeshBasicMaterial({ map: boltCoreTex, vertexColors: true, color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const boltMatGlow = new THREE.MeshBasicMaterial({ map: boltGlowTex, vertexColors: true, color: 0x9ecaff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const boltVariants = [1013, 2089, 3541, 4919].map((sd) => {
    const v = createFractalLightningVariant(sd, boltMatCore, boltMatGlow);
    strikeGroup.add(v);
    return v;
  });

  // 高空雷云透光爆闪（双层宽幅云雾光团）+ 落点白热电弧爆心 + 湿滑路面爆裂光盘 + 扩张电弧环
  const cloudFlashMat = new THREE.SpriteMaterial({ map: cloudTex, color: 0xd4e8ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const cloudFlash = new THREE.Sprite(cloudFlashMat);
  cloudFlash.position.set(0, 30, 0);
  cloudFlash.scale.set(110, 44, 1);

  const impactSparkMat = new THREE.SpriteMaterial({ map: flashTex, color: 0xffffff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const impactSpark = new THREE.Sprite(impactSparkMat);
  impactSpark.position.set(0, 1.4, 0);
  impactSpark.scale.set(11, 7.5, 1);

  const groundFlashMat = new THREE.MeshBasicMaterial({ map: flashTex, color: 0xbce6ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const groundFlash = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), groundFlashMat);
  groundFlash.rotation.x = -Math.PI / 2;
  groundFlash.position.y = 0.08;

  // 极细柔和电离冲击波细丝环（告别生硬实心法阵圆盘）
  const impactRingMat = new THREE.MeshBasicMaterial({ map: flashTex, color: 0xaeeaff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const impactRing = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.45, 36), impactRingMat);
  impactRing.rotation.x = -Math.PI / 2;
  impactRing.position.y = 0.09;

  strikeGroup.add(cloudFlash, impactSpark, groundFlash, impactRing);
  root.add(strikeGroup);

  const lightning = {
    phase: 'idle', // 'idle' | 'warning' | 'strike'
    timer: 0,
    duration: 0.44,
    cooldown: 7.5,
    s: 0,
    offset: 0,
    targetedPlayer: false,
    activeVariant: 0,
    flashBoost: 0,
    pos: new THREE.Vector3(),
    strikesTotal: 0,
    hitsTotal: 0,
    dodgesTotal: 0,
  };

  // =========================================================================
  // 2. 赛博涩谷斑马线行人过马路（灭霸 Thanos & 凑企鹅 Minato Penguin）
  // =========================================================================
  const badgeTextures = {
    thanos: createPedBadgeTexture(PED_SPECS.thanos.badgeText, PED_SPECS.thanos.badgeBg, PED_SPECS.thanos.badgeBorder),
    penguin: createPedBadgeTexture(PED_SPECS.penguin.badgeText, PED_SPECS.penguin.badgeBg, PED_SPECS.penguin.badgeBorder),
  };
  const sharedBadgeMats = {
    thanos: new THREE.SpriteMaterial({ map: badgeTextures.thanos, transparent: true, depthWrite: false, toneMapped: false }),
    penguin: new THREE.SpriteMaterial({ map: badgeTextures.penguin, transparent: true, depthWrite: false, toneMapped: false }),
  };
  const sharedFootRingGeo = new THREE.RingGeometry(0.85, 1.25, 24);
  const sharedFootRingMats = {
    thanos: new THREE.MeshBasicMaterial({ color: 0xc468ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    penguin: new THREE.MeshBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  };
  const sharedFallbackGeo = new THREE.CapsuleGeometry(0.45, 1.1, 6, 10);
  const sharedFallbackMats = {
    thanos: new THREE.MeshStandardMaterial({ color: PED_SPECS.thanos.fallbackColor, roughness: 0.45, emissive: PED_SPECS.thanos.fallbackColor, emissiveIntensity: 0.2 }),
    penguin: new THREE.MeshStandardMaterial({ color: PED_SPECS.penguin.fallbackColor, roughness: 0.45, emissive: PED_SPECS.penguin.fallbackColor, emissiveIntensity: 0.2 }),
  };

  let activePed = null;
  let pedAlternate = 0;
  const crosswalkCooldowns = new Map();
  let pedSpawnsTotal = 0;
  let pedHitsTotal = 0;
  let pedDodgesTotal = 0;

  function clearActivePed() {
    if (!activePed) return;
    root.remove(activePed.group);
    activePed = null;
  }

  function spawnPedestrian(cw, forcedKind = null) {
    clearActivePed();
    const kind = forcedKind && PED_SPECS[forcedKind] ? forcedKind : (pedAlternate++ % 2 === 0 ? 'thanos' : 'penguin');
    const spec = PED_SPECS[kind];
    const p = roadAt(cw.s, 'shibuya');
    const rh = p.roadHalf;
    const fromSide = Math.random() < 0.5 ? -1 : 1; // -1 从左侧走向右侧；+1 从右侧走向左侧
    const startOff = fromSide * (rh - 0.35);

    const group = new THREE.Group();
    const modelSlot = new THREE.Group();
    group.add(modelSlot);

    // 极简占位体（复用共享几何体/材质避免内存碎片）
    const fallback = new THREE.Mesh(sharedFallbackGeo, sharedFallbackMats[kind]);
    fallback.position.y = spec.targetHeight * 0.5;
    modelSlot.add(fallback);

    // 头顶醒目标签牌 + 脚下发光警示底盘（共享材质零泄漏）
    const badge = new THREE.Sprite(sharedBadgeMats[kind]);
    badge.position.y = spec.targetHeight + 0.85;
    badge.scale.set(3.4, 0.85, 1);
    group.add(badge);

    const footRing = new THREE.Mesh(sharedFootRingGeo, sharedFootRingMats[kind]);
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = 0.07;
    group.add(footRing);

    root.add(group);

    const ped = {
      kind,
      spec,
      cwId: cw.id,
      s: cw.s,
      offset: startOff,
      dir: -fromSide, // 横穿方向（+1 往右，-1 往左）
      roadHalf: rh,
      group,
      modelSlot,
      badge,
      footRing,
      walkPhase: 0,
      modelReady: false,
      hit: false,
      dodged: false,
      flyTimer: 0,
      flyVel: new THREE.Vector3(),
      age: 0,
    };
    activePed = ped;
    pedSpawnsTotal += 1;

    // 懒加载真实 3D 模型并无缝替换占位体（使用 SkeletonUtils.clone 正确保留 SkinnedMesh 骨骼绑定！）
    loadPedestrianPrototype(kind)
      .then((entry) => {
        if (activePed !== ped) return;
        modelSlot.clear();
        const clone = SkeletonUtils.clone(entry.root);
        clone.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        modelSlot.add(clone);
        ped.modelReady = true;
      })
      .catch(() => {});

    updatePedTransform(ped, 0);
    return ped;
  }

  function updatePedTransform(ped, dt) {
    const p = roadAt(ped.s, 'shibuya');
    const pos = roadPos(ped.s, ped.offset, 0.03, 'shibuya');
    if (ped.hit && ped.kind === 'penguin') {
      // 凑企鹅被撞飞喜剧翻滚效果
      ped.flyTimer += dt;
      ped.group.position.addScaledVector(ped.flyVel, dt);
      ped.flyVel.y -= 18 * dt;
      ped.modelSlot.rotation.x += dt * 7.5;
      ped.modelSlot.rotation.z += dt * 5.2;
      return;
    }
    ped.group.position.copy(pos);
    // 让行人正脸朝向横向过马路的方向（dir=+1 朝右 +right，dir=-1 朝左 -right）
    const walkYaw = p.heading + (ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    ped.group.rotation.y = walkYaw;

    // 生动程序步态动画：企鹅经典左右摇摆 + 灭霸大步沉稳前行
    ped.walkPhase += dt * (ped.kind === 'penguin' ? 8.5 : 5.4);
    if (ped.kind === 'penguin') {
      ped.modelSlot.rotation.z = Math.sin(ped.walkPhase) * 0.16;
      ped.modelSlot.position.y = Math.abs(Math.sin(ped.walkPhase)) * 0.14;
    } else {
      ped.modelSlot.rotation.z = Math.sin(ped.walkPhase) * 0.055;
      ped.modelSlot.position.y = Math.abs(Math.sin(ped.walkPhase)) * 0.09;
    }
    ped.footRing.scale.setScalar(1 + Math.sin(ped.walkPhase * 1.2) * 0.1);
  }

  function startLightningWarning(targetS, targetOff, targetedPlayer) {
    const pos = roadPos(targetS, targetOff, 0.06, 'akina');
    lightning.phase = 'warning';
    lightning.timer = 1.55;
    lightning.s = targetS;
    lightning.offset = targetOff;
    lightning.targetedPlayer = targetedPlayer;
    lightning.pos.copy(pos);
    warnGroup.position.copy(pos);
    warnGroup.visible = true;
    strikeGroup.visible = false;
  }

  function fireLightningStrike() {
    lightning.phase = 'strike';
    lightning.timer = lightning.duration;
    lightning.strikesTotal += 1;
    lightning.flashBoost = 0.72;
    warnGroup.visible = false;

    // 零分配零卡顿：直接从预构建的 4 套分形闪电模板池中切换并随机绕 Y 轴旋转！
    lightning.activeVariant = (lightning.activeVariant + 1 + Math.floor(Math.random() * 2)) % boltVariants.length;
    for (let i = 0; i < boltVariants.length; i++) {
      boltVariants[i].visible = i === lightning.activeVariant;
    }
    strikeGroup.position.copy(lightning.pos);
    strikeGroup.rotation.y = Math.random() * Math.PI * 2;
    strikeGroup.visible = true;
    boltMatCore.opacity = 1.0;
    boltMatGlow.opacity = 0.92;
    cloudFlashMat.opacity = 0.92;
    impactSparkMat.opacity = 0.98;
    impactSpark.scale.set(11, 7.5, 1);
    groundFlashMat.opacity = 0.96;
    impactRing.scale.setScalar(0.5);
    impactRingMat.opacity = 0.42;
  }

  function preloadShibuyaModels() {
    loadPedestrianPrototype('thanos').catch(() => {});
    loadPedestrianPrototype('penguin').catch(() => {});
  }

  function reset(mapId) {
    warnGroup.visible = false;
    strikeGroup.visible = false;
    lightning.phase = 'idle';
    lightning.timer = 0;
    lightning.flashBoost = 0;
    lightning.cooldown = 7.0;
    lightning.strikesTotal = 0;
    lightning.hitsTotal = 0;
    lightning.dodgesTotal = 0;
    clearActivePed();
    crosswalkCooldowns.clear();
    pedSpawnsTotal = 0;
    pedHitsTotal = 0;
    pedDodgesTotal = 0;
    if (mapId === 'shibuya') preloadShibuyaModels();
  }

  /**
   * 每帧更新突发事件并返回给 main.js 的反馈事件列表与 HUD 预警文本
   */
  function update(dt, ctx) {
    const { mapId, s, offset, speed, trackLen, crosswalks = [], playing, disabled = false, elapsed = 99 } = ctx;
    const events = [];
    let banner = null;

    if (!playing || disabled) {
      if (disabled) {
        warnGroup.visible = false;
        strikeGroup.visible = false;
        if (activePed) clearActivePed();
      }
      return { events, banner };
    }

    // ---------------------------------------------------------
    // 秋名山：暴雨落雷突发事件
    // ---------------------------------------------------------
    if (mapId === 'akina') {
      if (lightning.phase === 'idle') {
        lightning.cooldown -= dt;
        if (elapsed > 2.6 && lightning.cooldown <= 0 && !isInTunnel(s, 'akina') && speed > 55) {
          const fwdMs = speed / 3.6;
          const lookS = wrapS(s + Math.max(48, fwdMs * 1.48), trackLen);
          if (!isInTunnel(lookS, 'akina')) {
            const pTgt = roadAt(lookS, 'akina');
            const rh = pTgt.roadHalf;
            const targeted = Math.random() < 0.62;
            const tgtOff = targeted
              ? THREE.MathUtils.clamp(offset + (Math.random() - 0.5) * 1.8, -(rh - 1.5), rh - 1.5)
              : (Math.random() < 0.5 ? -1 : 1) * (rh - 1.4);
            startLightningWarning(lookS, tgtOff, targeted);
            events.push({ type: 'lightning_warn', targeted });
          } else {
            lightning.cooldown = 2.0;
          }
        }
      } else if (lightning.phase === 'warning') {
        // 如果落雷点位于隧道内或玩家已驶入隧道，平滑取消避免闪电劈穿隧道顶！
        if (isInTunnel(s, 'akina') || isInTunnel(lightning.s, 'akina')) {
          warnGroup.visible = false;
          lightning.phase = 'idle';
          lightning.cooldown = 3.0;
        } else {
        lightning.timer -= dt;
        const prog = 1 - Math.max(0, lightning.timer) / 1.55;
        outerRing.rotation.z += dt * 4.2;
        innerRing.scale.setScalar(Math.max(0.12, 1 - prog * 0.86));
        // 静电前兆弧随倒计时高频跳动、高空雷云微闪
        preArcMesh.rotation.y += dt * (8 + prog * 18);
        preArcMesh.scale.setScalar(0.75 + prog * 0.65);
        preArcMat.opacity = (0.35 + prog * 0.6) * (0.55 + Math.abs(Math.sin(prog * 38)) * 0.45);
        preCloudMat.opacity = prog > 0.45 ? Math.max(0, Math.sin(prog * 28)) * 0.48 : 0;
        const distS = signedTrackDelta(s, lightning.s, trackLen);
        banner = {
          kind: 'lightning',
          icon: '⚡',
          title: '高能落雷预警 · 变道躲避！',
          sub: `${Math.max(0, Math.round(distS))}M · ${lightning.timer.toFixed(1)}S 后劈落`,
        };
        if (lightning.timer <= 0) {
          fireLightningStrike();
          const playerPos = roadPos(s, offset, 0.2, 'akina');
          const hitDist = Math.hypot(playerPos.x - lightning.pos.x, playerPos.z - lightning.pos.z);
          if (hitDist <= 3.9) {
            lightning.hitsTotal += 1;
            events.push({ type: 'lightning_hit', pos: lightning.pos.clone() });
          } else if (lightning.targetedPlayer && hitDist <= 18) {
            lightning.dodgesTotal += 1;
            events.push({ type: 'lightning_dodge', score: 550, credits: 55, nitro: 0.25 });
          } else {
            events.push({ type: 'lightning_ambient' });
          }
        }
        }
      } else if (lightning.phase === 'strike') {
        lightning.timer -= dt;
        const age = lightning.duration - Math.max(0, lightning.timer);
        const fade = Math.max(0, lightning.timer / lightning.duration);
        // 真实自然落雷三段回击频闪（首击强闪 -> 瞬暗 -> 二次回击强闪 -> 余电消散）
        let flicker = 0;
        if (age < 0.06) flicker = 1.0;
        else if (age < 0.11) flicker = 0.24;
        else if (age < 0.19) {
          flicker = 0.96;
          // 二次回击时轻微抖动角让主干有真实等离子颤动感
          strikeGroup.rotation.y += dt * 1.4;
        } else if (age < 0.25) flicker = 0.42;
        else flicker = fade * 1.15;

        boltMatCore.opacity = Math.min(1, flicker * 1.1);
        boltMatGlow.opacity = Math.min(0.95, flicker * 0.92);
        cloudFlashMat.opacity = Math.min(1, flicker * 0.9);
        impactSparkMat.opacity = Math.min(1, flicker * 1.05 * fade);
        impactSpark.scale.set(10 + (1 - fade) * 5, 7 + (1 - fade) * 3.5, 1);
        groundFlashMat.opacity = Math.min(1, flicker * 0.95);
        groundFlash.scale.setScalar(0.85 + (1 - fade) * 0.75);
        impactRing.scale.setScalar(0.55 + (1 - fade) * 2.4);
        impactRingMat.opacity = Math.min(0.45, flicker * 0.42 * fade);
        lightning.flashBoost = flicker * 0.62 * fade;

        if (lightning.timer <= 0) {
          strikeGroup.visible = false;
          lightning.flashBoost = 0;
          lightning.phase = 'idle';
          lightning.cooldown = 10.5 + Math.random() * 6.5;
        }
      }
    }

    // ---------------------------------------------------------
    // 赛博涩谷：斑马线灭霸 / 凑企鹅横穿马路事件
    // ---------------------------------------------------------
    if (mapId === 'shibuya') {
      for (const [k, rem] of crosswalkCooldowns) {
        if (rem - dt <= 0) crosswalkCooldowns.delete(k);
        else crosswalkCooldowns.set(k, rem - dt);
      }

      // 发车前 2.2 秒给予沉浸起步窗，之后正常在斑马线前 42~145m 触发过街行人
      if (!activePed && elapsed > 2.2 && crosswalks.length > 0) {
        for (const cw of crosswalks) {
          if (crosswalkCooldowns.has(cw.id)) continue;
          const distAhead = signedTrackDelta(s, cw.s, trackLen);
          if (distAhead >= 42 && distAhead <= 145) {
            crosswalkCooldowns.set(cw.id, 14.0);
            const ped = spawnPedestrian(cw);
            events.push({ type: 'ped_spawn', kind: ped.kind, name: ped.spec.name });
            break;
          }
        }
      }

      if (activePed) {
        const ped = activePed;
        ped.age += dt;
        if (!ped.hit) {
          ped.offset += ped.dir * ped.spec.walkSpeed * dt;
          // 走到对岸时稍微来回多待一点，保证路过一定能看到
          if (Math.abs(ped.offset) > ped.roadHalf + 2.0) {
            ped.dir *= -1;
            ped.offset = Math.sign(ped.offset) * (ped.roadHalf + 1.8);
          }
        }
        updatePedTransform(ped, dt);

        const dS = signedTrackDelta(s, ped.s, trackLen); // >0 斑马线在玩家前方
        const dOff = Math.abs(offset - ped.offset);

        if (!ped.hit && dS > -8 && dS < 145) {
          banner = {
            kind: ped.kind,
            icon: ped.kind === 'thanos' ? '🟣' : '🐧',
            title: `斑马线注意 · ${ped.spec.name}正在过马路！`,
            sub: `${Math.max(0, Math.round(dS))}M · 提前变道避让可赚金币`,
          };
        }

        // 碰撞判定（纵向 2.8m 内且横向 1.75m 内）
        if (!ped.hit && Math.abs(dS) <= 2.8 && dOff <= 1.75) {
          ped.hit = true;
          pedHitsTotal += 1;
          if (ped.kind === 'penguin') {
            const p = roadAt(ped.s, 'shibuya');
            ped.flyVel.set(-Math.sin(p.heading) * 14 + p.rightX * (ped.offset >= offset ? 5 : -5), 11.5, -Math.cos(p.heading) * 14 + p.rightZ * (ped.offset >= offset ? 5 : -5));
          }
          events.push({ type: 'ped_hit', kind: ped.kind, name: ped.spec.name, pos: ped.group.position.clone() });
        } else if (!ped.hit && !ped.dodged && dS < -4.5 && dS > -25 && Math.abs(ped.offset) < ped.roadHalf + 0.6) {
          // 平安丝滑绕过正在路面的行人！
          ped.dodged = true;
          pedDodgesTotal += 1;
          events.push({ type: 'ped_dodge', kind: ped.kind, name: ped.spec.name, ...ped.spec.dodgeReward });
        }

        // 驶离超过 45m 或飞出超过 1.3s 后自动退场
        if ((ped.hit && ped.kind === 'penguin' && ped.flyTimer > 1.25) || dS < -45 || ped.age > 16) {
          clearActivePed();
        }
      }
    }

    return { events, banner };
  }

  /** 供自动化验证与调试立即触发指定事件 */
  function forceTrigger(kind, ctx) {
    const { s, offset, trackLen, crosswalks = [] } = ctx;
    if (kind === 'lightning_warn' || kind === 'lightning_strike') {
      const targetS = wrapS(s + 38, trackLen);
      startLightningWarning(targetS, offset, true);
      if (kind === 'lightning_strike') fireLightningStrike();
      return { ok: true, kind, s: targetS, offset };
    }
    if (kind === 'thanos' || kind === 'penguin') {
      let bestCw = crosswalks[0] || { id: 0, s: wrapS(s + 26, trackLen) };
      let bestDist = Infinity;
      for (const c of crosswalks) {
        const d = Math.abs(signedTrackDelta(s, c.s, trackLen));
        if (d < bestDist) { bestDist = d; bestCw = c; }
      }
      const ped = spawnPedestrian(bestCw, kind);
      ped.offset = kind === 'thanos' ? 1.4 : -1.2;
      updatePedTransform(ped, 0);
      return { ok: true, kind, cwS: bestCw.s, offset: ped.offset };
    }
    return { ok: false };
  }

  /** 预编译全部落雷/预警 Shader 并上传贴图至 GPU，确保第一道劈雷也 0 卡顿 */
  function warmUp(renderer, camera) {
    if (!renderer || !camera) return;
    try {
      if (typeof renderer.initTexture === 'function') {
        renderer.initTexture(flashTex);
        renderer.initTexture(cloudTex);
        renderer.initTexture(boltCoreTex);
        renderer.initTexture(boltGlowTex);
      }
      const prevWarn = warnGroup.visible;
      const prevStrike = strikeGroup.visible;
      const prevVars = boltVariants.map((v) => v.visible);
      warnGroup.visible = true;
      strikeGroup.visible = true;
      for (const v of boltVariants) v.visible = true;
      renderer.compile(root, camera);
      warnGroup.visible = prevWarn;
      strikeGroup.visible = prevStrike;
      boltVariants.forEach((v, idx) => { v.visible = prevVars[idx]; });
    } catch {
      // 忽略旧环境不支持 initTexture 的情况
    }
  }

  return {
    reset,
    warmUp,
    preloadShibuyaModels,
    update,
    forceTrigger,
    getFlashBoost() {
      return lightning.flashBoost;
    },
    getStats() {
      return {
        lightningPhase: lightning.phase,
        lightningStrikes: lightning.strikesTotal,
        lightningHits: lightning.hitsTotal,
        lightningDodges: lightning.dodgesTotal,
        activePed: activePed ? { kind: activePed.kind, s: Math.round(activePed.s), offset: +activePed.offset.toFixed(2), modelReady: activePed.modelReady, hit: activePed.hit, dodged: activePed.dodged } : null,
        pedSpawns: pedSpawnsTotal,
        pedHits: pedHitsTotal,
        pedDodges: pedDodgesTotal,
      };
    },
  };
}
