import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { roadAt, roadPos, wrapS, signedTrackDelta, isInTunnel } from './world.js';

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
    url: '/models/pedestrians/thanos/scene.gltf',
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
    url: '/models/pedestrians/minato-penguin.glb',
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

/** 生成一道随机锯齿分叉 3D 闪电几何体（从高空直劈路面落点） */
function buildBoltGeometry(height = 54, jitter = 2.6, segments = 12) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const taper = Math.sin(t * Math.PI);
    const x = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * jitter * 2 * taper;
    const z = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * jitter * 2 * taper;
    const y = (1 - t) * height;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments * 2, 0.26, 6, false);
}

export function createEventManager(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // =========================================================================
  // 1. 秋名山暴雨落雷（预警环 + 3D 分叉闪电 + 电弧爆闪环）
  // =========================================================================
  const warnGroup = new THREE.Group();
  warnGroup.visible = false;
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.8, 3.6, 36),
    new THREE.MeshBasicMaterial({ color: 0x62e8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  outerRing.rotation.x = -Math.PI / 2;
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 2.7, 32),
    new THREE.MeshBasicMaterial({ color: 0xbef6ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  innerRing.rotation.x = -Math.PI / 2;
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.75, 22, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x72ecff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  beaconBeam.position.y = 11;
  warnGroup.add(outerRing, innerRing, beaconBeam);
  root.add(warnGroup);

  const strikeGroup = new THREE.Group();
  strikeGroup.visible = false;
  const boltMatCore = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const boltMatGlow = new THREE.MeshBasicMaterial({ color: 0x5be8ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  let boltCoreMesh = new THREE.Mesh(buildBoltGeometry(54, 2.2, 12), boltMatCore);
  let boltGlowMesh = new THREE.Mesh(buildBoltGeometry(54, 3.4, 12), boltMatGlow);
  const impactRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 4.4, 32),
    new THREE.MeshBasicMaterial({ color: 0x8ef4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  impactRing.rotation.x = -Math.PI / 2;
  impactRing.position.y = 0.08;
  const strikeLight = new THREE.PointLight(0x88f0ff, 0, 75, 1.5);
  strikeLight.position.y = 6.5;
  strikeGroup.add(boltCoreMesh, boltGlowMesh, impactRing, strikeLight);
  root.add(strikeGroup);

  const lightning = {
    phase: 'idle', // 'idle' | 'warning' | 'strike'
    timer: 0,
    cooldown: 7.5,
    s: 0,
    offset: 0,
    targetedPlayer: false,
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
    lightning.timer = 0.48;
    lightning.strikesTotal += 1;
    warnGroup.visible = false;

    // 重建随机锯齿闪电形状，每次落雷都形态独特
    boltCoreMesh.geometry.dispose();
    boltGlowMesh.geometry.dispose();
    boltCoreMesh.geometry = buildBoltGeometry(54, 2.2, 12);
    boltGlowMesh.geometry = buildBoltGeometry(54, 3.6, 12);

    strikeGroup.position.copy(lightning.pos);
    strikeGroup.visible = true;
    strikeLight.intensity = 120;
    impactRing.scale.setScalar(0.5);
  }

  function preloadShibuyaModels() {
    loadPedestrianPrototype('thanos').catch(() => {});
    loadPedestrianPrototype('penguin').catch(() => {});
  }

  function reset(mapId) {
    warnGroup.visible = false;
    strikeGroup.visible = false;
    strikeLight.intensity = 0;
    lightning.phase = 'idle';
    lightning.timer = 0;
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
        outerRing.rotation.z += dt * 4.5;
        innerRing.scale.setScalar(Math.max(0.12, 1 - prog * 0.86));
        beaconBeam.material.opacity = 0.16 + prog * 0.45;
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
        const fade = Math.max(0, lightning.timer / 0.48);
        strikeLight.intensity = 120 * fade * fade;
        boltMatGlow.opacity = 0.78 * fade;
        impactRing.scale.setScalar(0.6 + (1 - fade) * 2.4);
        impactRing.material.opacity = 0.9 * fade;
        if (lightning.timer <= 0) {
          strikeGroup.visible = false;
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

  return {
    reset,
    preloadShibuyaModels,
    update,
    forceTrigger,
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
