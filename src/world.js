import * as THREE from 'three';

export const TRACK_LENGTH = 1650;
export const ROAD_HALF = 6.25;
const GUARDRAIL_OFFSET = 6.65;

const shoulder = new THREE.MeshBasicMaterial({ color: 0x1b2934, side: THREE.DoubleSide });
const rock = new THREE.MeshBasicMaterial({ color: 0x0e1d27 });
const rockFar = new THREE.MeshBasicMaterial({ color: 0x091420 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x7b9fb5, metalness: 0.65, roughness: 0.35 });
const edgeGlow = new THREE.MeshBasicMaterial({ color: 0x9cd2e2, side: THREE.DoubleSide });
const orange = new THREE.MeshBasicMaterial({ color: 0xffaa62, toneMapped: false });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x15222c, metalness: 0.72, roughness: 0.42 });
const pineA = new THREE.MeshBasicMaterial({ color: 0x0f252e });
const pineB = new THREE.MeshBasicMaterial({ color: 0x173139 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x3b4d58, roughness: 0.75, metalness: 0.15, side: THREE.DoubleSide });
const gutterFloorMat = new THREE.MeshStandardMaterial({ color: 0x182b38, roughness: 0.16, metalness: 0.55, envMapIntensity: 1.6, side: THREE.DoubleSide });
const glass = new THREE.MeshStandardMaterial({ color: 0x143346, metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.86, envMapIntensity: 1.5 });
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdce6e4, metalness: 0.65, roughness: 0.22, flatShading: true, envMapIntensity: 1.35 });
const bodyDark = new THREE.MeshStandardMaterial({ color: 0x22333e, metalness: 0.58, roughness: 0.28, envMapIntensity: 1.15 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x0e151c, roughness: 0.92 });
const redLight = new THREE.MeshBasicMaterial({ color: 0xff2b45, toneMapped: false });
const blueLight = new THREE.MeshBasicMaterial({ color: 0xd0efff, toneMapped: false });
const mirrorMat = new THREE.MeshBasicMaterial({ color: 0x628091 });

let seed = 48721;
function rnd() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}

export function roadAt(s) {
  const x = 17 * Math.sin(s * 0.014) + 13 * Math.sin(s * 0.032 + 0.5) + 7 * Math.sin(s * 0.058 + 1.4);
  const dx = 17 * 0.014 * Math.cos(s * 0.014) + 13 * 0.032 * Math.cos(s * 0.032 + 0.5) + 7 * 0.058 * Math.cos(s * 0.058 + 1.4);
  const ddx = -17 * 0.014 * 0.014 * Math.sin(s * 0.014) - 13 * 0.032 * 0.032 * Math.sin(s * 0.032 + 0.5) - 7 * 0.058 * 0.058 * Math.sin(s * 0.058 + 1.4);
  const y = 1.1 * Math.sin(s * 0.014) - s * 0.012;
  const heading = -Math.atan(dx);
  return { x, y, z: -s, dx, ddx, heading, rightX: Math.cos(heading), rightZ: -Math.sin(heading) };
}

export function roadPos(s, side = 0, elevation = 0) {
  const p = roadAt(s);
  return new THREE.Vector3(p.x + side * p.rightX, p.y + elevation, p.z + side * p.rightZ);
}

function box(parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

let glowMap;
function glowTexture() {
  if (glowMap) return glowMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.18, 'rgba(255,232,200,0.48)');
  grad.addColorStop(0.55, 'rgba(255,180,105,0.12)');
  grad.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  glowMap = new THREE.CanvasTexture(canvas);
  return glowMap;
}

let smokeTex;
function smokeTexture() {
  if (smokeTex) return smokeTex;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(220,236,245,0.75)');
  grad.addColorStop(0.45, 'rgba(170,198,214,0.32)');
  grad.addColorStop(1, 'rgba(120,150,170,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  smokeTex = new THREE.CanvasTexture(canvas);
  return smokeTex;
}

/** 生成轻量程序化雨夜环境贴图（PMREM） */
function createRainEnvMap(renderer) {
  if (!renderer) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const c = canvas.getContext('2d');

  // 深蓝雨夜天穹 -> 青灰雾地平线 -> 深湿路面反光
  const sky = c.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0.0, '#071324');
  sky.addColorStop(0.32, '#132a42');
  sky.addColorStop(0.49, '#2e4c63');
  sky.addColorStop(0.53, '#3b424c');
  sky.addColorStop(0.62, '#12202d');
  sky.addColorStop(1.0, '#081018');
  c.fillStyle = sky;
  c.fillRect(0, 0, 256, 128);

  // 月光冷色高光带
  const moon = c.createRadialGradient(72, 26, 2, 72, 26, 36);
  moon.addColorStop(0, 'rgba(190,224,255,0.85)');
  moon.addColorStop(0.35, 'rgba(110,165,210,0.3)');
  moon.addColorStop(1, 'rgba(40,80,120,0)');
  c.fillStyle = moon;
  c.fillRect(0, 0, 256, 128);

  // 路灯暖琥珀反射点
  for (const x of [32, 118, 178, 228]) {
    const lamp = c.createRadialGradient(x, 60, 1, x, 60, 24);
    lamp.addColorStop(0, 'rgba(255,202,138,0.85)');
    lamp.addColorStop(0.4, 'rgba(255,148,76,0.28)');
    lamp.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = lamp;
    c.fillRect(0, 0, 256, 128);
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** 程序化湿滑沥青 PBR 贴图组（color / roughness / bump） */
function createAsphaltMaterial(renderer) {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  rghCanvas.width = rghCanvas.height = size;
  bmpCanvas.width = bmpCanvas.height = size;

  const cc = colCanvas.getContext('2d');
  const rc = rghCanvas.getContext('2d');
  const bc = bmpCanvas.getContext('2d');

  // 底色
  cc.fillStyle = '#2b3c48';
  cc.fillRect(0, 0, size, size);
  rc.fillStyle = '#999999';
  rc.fillRect(0, 0, size, size);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, size, size);

  // 纵向湿润车辙暗带（低粗糙度更易拉出高光反射）
  for (const tx of [68, 188]) {
    const gradC = cc.createLinearGradient(tx - 34, 0, tx + 34, 0);
    gradC.addColorStop(0, 'rgba(18,28,36,0)');
    gradC.addColorStop(0.5, 'rgba(14,22,30,0.45)');
    gradC.addColorStop(1, 'rgba(18,28,36,0)');
    cc.fillStyle = gradC;
    cc.fillRect(tx - 34, 0, 68, size);

    const gradR = rc.createLinearGradient(tx - 32, 0, tx + 32, 0);
    gradR.addColorStop(0, 'rgba(40,40,40,0)');
    gradR.addColorStop(0.5, 'rgba(28,28,28,0.82)');
    gradR.addColorStop(1, 'rgba(40,40,40,0)');
    rc.fillStyle = gradR;
    rc.fillRect(tx - 32, 0, 64, size);
  }

  // 随机积水光滑镜面斑块
  let s = 13379;
  const pr = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 18; i++) {
    const px = pr() * size;
    const py = pr() * size;
    const rx = 14 + pr() * 26;
    const ry = 24 + pr() * 52;
    rc.save();
    rc.translate(px, py);
    rc.scale(1, ry / rx);
    const g = rc.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, 'rgba(20,20,20,0.85)');
    g.addColorStop(0.65, 'rgba(55,55,55,0.45)');
    g.addColorStop(1, 'rgba(120,120,120,0)');
    rc.fillStyle = g;
    rc.beginPath();
    rc.arc(0, 0, rx, 0, Math.PI * 2);
    rc.fill();
    rc.restore();
  }

  // 细密骨料颗粒（色差 + 粗糙度 + 凹凸）
  const imgC = cc.getImageData(0, 0, size, size);
  const imgR = rc.getImageData(0, 0, size, size);
  const imgB = bc.getImageData(0, 0, size, size);
  for (let i = 0; i < imgC.data.length; i += 4) {
    const n = (pr() - 0.5) * 28;
    imgC.data[i] = Math.max(0, Math.min(255, imgC.data[i] + n * 0.7));
    imgC.data[i + 1] = Math.max(0, Math.min(255, imgC.data[i + 1] + n * 0.8));
    imgC.data[i + 2] = Math.max(0, Math.min(255, imgC.data[i + 2] + n * 0.9));

    const rn = (pr() - 0.5) * 38;
    const rv = Math.max(18, Math.min(220, imgR.data[i] + rn));
    imgR.data[i] = imgR.data[i + 1] = imgR.data[i + 2] = rv;

    const bv = Math.max(0, Math.min(255, 128 + n * 2.2));
    imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = bv;
  }
  cc.putImageData(imgC, 0, 0);
  rc.putImageData(imgR, 0, 0);
  bc.putImageData(imgB, 0, 0);

  const maxAniso = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
  const setupTex = (canvas, isColor = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: setupTex(colCanvas, true),
    roughnessMap: setupTex(rghCanvas, false),
    bumpMap: setupTex(bmpCanvas, false),
    bumpScale: 0.032,
    roughness: 0.72,
    metalness: 0.24,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
  });
}

function roadRibbon(scene, side1, side2, mat, elevation = 0, step = 3, uvScaleX = 12.5, uvScaleY = 12) {
  const verts = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (let s = 0; s <= TRACK_LENGTH; s += step) {
    const p = roadAt(s);
    for (const side of [side1, side2]) {
      verts.push(p.x + p.rightX * side, p.y + elevation, p.z + p.rightZ * side);
      normals.push(0, 1, 0);
      uvs.push((side - side1) / uvScaleX, s / uvScaleY);
    }
    if (s > 0) {
      const n = verts.length / 3;
      indices.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function roadside(scene) {
  // 金属护栏立柱与栏杆（精准对齐 GUARDRAIL_OFFSET = 6.65，车身半宽 1.09，|offset|=5.53 刚好接触）
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.17);
  const postMesh = new THREE.InstancedMesh(postGeo, railMat, Math.floor(TRACK_LENGTH / 6) * 2 + 4);
  const postDummy = new THREE.Object3D();
  let pi = 0;
  const railSegments = [];
  for (let s = 6; s < TRACK_LENGTH - 6; s += 6) {
    for (const side of [-1, 1]) {
      const p = roadPos(s, side * GUARDRAIL_OFFSET, 0.48);
      postDummy.position.copy(p);
      postDummy.rotation.set(0, roadAt(s).heading, 0);
      postDummy.scale.set(1, 1, 1);
      postDummy.updateMatrix();
      postMesh.setMatrixAt(pi++, postDummy.matrix);
      if (s > 6) {
        const a = roadPos(s - 6, side * (GUARDRAIL_OFFSET - 0.08), 0.72);
        const b = roadPos(s, side * (GUARDRAIL_OFFSET - 0.08), 0.72);
        railSegments.push({ a, b });
      }
    }
  }
  postMesh.count = pi;
  postMesh.computeBoundingSphere();
  scene.add(postMesh);

  const railGeo = new THREE.BoxGeometry(0.11, 0.25, 1);
  const rails = new THREE.InstancedMesh(railGeo, railMat, railSegments.length);
  const railDummy = new THREE.Object3D();
  railSegments.forEach(({ a, b }, i) => {
    const delta = b.clone().sub(a);
    railDummy.position.copy(a).add(b).multiplyScalar(0.5);
    railDummy.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
    railDummy.scale.set(1, 1, delta.length() + 0.06);
    railDummy.updateMatrix();
    rails.setMatrixAt(i, railDummy.matrix);
  });
  rails.computeBoundingSphere();
  scene.add(rails);

  // 护栏反光猫眼（弯道处加密，增强夜雨辨识度）
  const reflectGeo = new THREE.BoxGeometry(0.08, 0.12, 0.34);
  const reflMesh = new THREE.InstancedMesh(reflectGeo, orange, Math.floor(TRACK_LENGTH / 12) * 2 + 4);
  let ri = 0;
  for (let s = 12; s < TRACK_LENGTH - 8; s += 12) {
    const curv = Math.abs(roadAt(s).ddx);
    if (curv < 0.015 && s % 24 !== 0) continue;
    for (const side of [-1, 1]) {
      postDummy.position.copy(roadPos(s, side * (GUARDRAIL_OFFSET - 0.14), 0.89));
      postDummy.rotation.set(0, roadAt(s).heading, 0);
      postDummy.scale.set(1, 1, 1);
      postDummy.updateMatrix();
      reflMesh.setMatrixAt(ri++, postDummy.matrix);
    }
  }
  reflMesh.count = ri;
  reflMesh.computeBoundingSphere();
  scene.add(reflMesh);

  // 弯道外侧反光导向标（Chevron），根据曲率自适应外侧放置
  for (let s = 70; s < TRACK_LENGTH - 40; s += 38) {
    const p = roadAt(s);
    const curv = p.ddx;
    if (Math.abs(curv) < 0.022 && s % 114 !== 0) continue;
    const outerSide = curv > 0 ? -1 : 1;
    const sign = new THREE.Group();
    sign.position.copy(roadPos(s, outerSide * 7.28, 0));
    sign.rotation.y = p.heading;
    box(sign, darkMetal, 0.1, 2.55, 0.1, 0, 1.25, 0);
    box(sign, orange, 0.13, 0.62, 1.32, 0, 2.2, 0);
    for (let k = -1; k <= 1; k++) {
      const stripe = box(sign, darkMetal, 0.15, 0.48, 0.13, 0, 2.2, k * 0.41);
      stripe.rotation.x = curv > 0 ? 0.65 : -0.65;
    }
    scene.add(sign);
  }

  // 路灯柱与暖琥珀发光灯罩
  const lampGeo = new THREE.CylinderGeometry(0.085, 0.135, 6.7, 6);
  const bulbGeo = new THREE.BoxGeometry(0.46, 0.1, 0.85);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc688, toneMapped: false });
  const lamps = [];
  for (let s = 48; s < TRACK_LENGTH - 24; s += 68) {
    const side = Math.floor(s / 68) % 2 === 0 ? 1 : -1;
    const group = new THREE.Group();
    group.position.copy(roadPos(s, side * 8.15, 0));
    group.rotation.y = roadAt(s).heading;
    const pole = new THREE.Mesh(lampGeo, darkMetal);
    pole.position.y = 3.35;
    group.add(pole);
    box(group, darkMetal, 0.12, 0.13, 2.1, 0, 6.65, -0.78);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 6.53, -1.42);
    group.add(bulb);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xffb366,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.set(6.2, 6.2, 1);
    halo.position.copy(bulb.position);
    group.add(halo);
    scene.add(group);
    lamps.push({ s, point: group.localToWorld(bulb.position.clone()) });
  }
  return lamps;
}

function vegetation(scene) {
  const trunkGeo = new THREE.CylinderGeometry(0.1, 0.2, 1, 5);
  const leafGeo = new THREE.ConeGeometry(1, 3.8, 5);
  const obj = new THREE.Object3D();

  // 按 110m 分块做 InstancedMesh，配合 computeBoundingSphere 让视锥高效剔除远景森林
  for (let chunkStart = 0; chunkStart < TRACK_LENGTH; chunkStart += 110) {
    const trunks = new THREE.InstancedMesh(trunkGeo, darkMetal, 80);
    const foliageA = new THREE.InstancedMesh(leafGeo, pineA, 80);
    const foliageB = new THREE.InstancedMesh(leafGeo, pineB, 80);
    let a = 0;
    let b = 0;
    let ti = 0;
    for (let s = chunkStart + 5; s < Math.min(TRACK_LENGTH, chunkStart + 110); s += 4.3) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.34) continue;
        const distance = 10.5 + rnd() * 34;
        const p = roadPos(s + (rnd() - 0.5) * 5, side * distance, -0.35);
        const size = 0.8 + rnd() * 1.75;
        obj.position.copy(p);
        obj.position.y += 0.5 * size;
        obj.scale.set(size, size, size);
        obj.rotation.set(0, rnd() * 6.28, 0);
        obj.updateMatrix();
        trunks.setMatrixAt(ti++, obj.matrix);
        obj.position.y += 2.15 * size;
        obj.updateMatrix();
        if (rnd() > 0.48) foliageA.setMatrixAt(a++, obj.matrix);
        else foliageB.setMatrixAt(b++, obj.matrix);
      }
    }
    trunks.count = ti;
    foliageA.count = a;
    foliageB.count = b;
    trunks.computeBoundingSphere();
    foliageA.computeBoundingSphere();
    foliageB.computeBoundingSphere();
    scene.add(trunks, foliageA, foliageB);
  }

  // 多层次远山剪影（近山深青 + 远山冷蓝雾化）
  const hillGeo = new THREE.ConeGeometry(1, 1, 6);
  for (let s = 0; s < TRACK_LENGTH; s += 62) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(hillGeo, rock);
      const w = 32 + rnd() * 44;
      const h = 22 + rnd() * 48;
      m.scale.set(w, h, w * 0.85);
      m.position.copy(roadPos(s, side * (54 + rnd() * 20), -3 + h * 0.2));
      m.rotation.y = rnd() * 3.14;
      scene.add(m);
    }
  }
  for (let s = 0; s < TRACK_LENGTH; s += 130) {
    for (const side of [-1, 1]) {
      const far = new THREE.Mesh(hillGeo, rockFar);
      const w = 75 + rnd() * 65;
      const h = 55 + rnd() * 68;
      far.scale.set(w, h, w * 0.9);
      far.position.copy(roadPos(s, side * (115 + rnd() * 30), -6 + h * 0.22));
      far.rotation.y = rnd() * 3.14;
      scene.add(far);
    }
  }
}

function roadMarks(scene, renderer) {
  const asphaltMat = createAsphaltMaterial(renderer);
  roadRibbon(scene, -9.2, -6.48, shoulder, -0.14, 5, 10, 10);
  roadRibbon(scene, 6.48, 9.2, shoulder, -0.14, 5, 10, 10);
  // 主沥青路面（宽 12.5m，±6.25）
  roadRibbon(scene, -ROAD_HALF, ROAD_HALF, asphaltMat, 0.015, 2, 12.5, 14);

  // 两侧立体排水渠（沟槽 ±5.15 ~ ±6.05，沟底湿水反光，外侧混凝土路沿 ±6.05 ~ ±6.48）
  for (const side of [-1, 1]) {
    const inner = side * 5.15;
    const outer = side * 6.05;
    const s1 = Math.min(inner, outer);
    const s2 = Math.max(inner, outer);
    roadRibbon(scene, s1, s2, gutterFloorMat, 0.022, 3, 2, 8);
    // 排水渠内边引导细线
    const edgeLine = side < 0 ? [-5.22, -5.08] : [5.08, 5.22];
    roadRibbon(scene, edgeLine[0], edgeLine[1], edgeGlow, 0.036, 4, 2, 10);
    // 外侧微抬起路沿
    const curbRange = side < 0 ? [-6.5, -6.04] : [6.04, 6.5];
    roadRibbon(scene, curbRange[0], curbRange[1], curbMat, 0.075, 4, 2, 8);
  }

  // 通透湿滑水洼高光斑片
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 128;
  const pc = glintCanvas.getContext('2d');
  const grd = pc.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(170,214,236,0.58)');
  grd.addColorStop(0.45, 'rgba(105,158,186,0.22)');
  grd.addColorStop(1, 'rgba(72,122,150,0)');
  pc.fillStyle = grd;
  pc.fillRect(0, 0, 128, 128);
  const glintTex = new THREE.CanvasTexture(glintCanvas);

  const puddleMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const puddles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), puddleMat, 360);
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let s = 18; s < TRACK_LENGTH - 5; s += 5) {
    if (rnd() > 0.72) continue;
    const p = roadPos(s, (rnd() - 0.5) * 8.6, 0.032);
    dummy.position.copy(p);
    dummy.rotation.set(-Math.PI / 2, 0, roadAt(s).heading);
    dummy.scale.set(0.55 + rnd() * 1.4, 2.2 + rnd() * 6.2, 1);
    dummy.updateMatrix();
    puddles.setMatrixAt(count++, dummy.matrix);
  }
  puddles.count = count;
  puddles.computeBoundingSphere();
  scene.add(puddles);

  // 路灯下方暖琥珀湿滑路面光晕倒影
  const poolMat = new THREE.MeshBasicMaterial({
    map: glintTex,
    color: 0xffb36c,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    poolMat,
    Math.floor(TRACK_LENGTH / 68) + 2
  );
  let poolCount = 0;
  for (let dist = 48; dist < TRACK_LENGTH - 24; dist += 68) {
    const side = Math.floor(dist / 68) % 2 === 0 ? 1 : -1;
    dummy.position.copy(roadPos(dist, side * 1.2, 0.038));
    dummy.rotation.set(-Math.PI / 2, 0, roadAt(dist).heading);
    dummy.scale.set(10.5, 18, 1);
    dummy.updateMatrix();
    pools.setMatrixAt(poolCount++, dummy.matrix);
  }
  pools.count = poolCount;
  pools.computeBoundingSphere();
  scene.add(pools);

  // 道路中央虚线
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xdce8e2 });
  const dashGeo = new THREE.BoxGeometry(0.11, 0.018, 3.6);
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, Math.floor(TRACK_LENGTH / 11) + 2);
  let i = 0;
  for (let s = 11; s < TRACK_LENGTH; s += 11) {
    dummy.position.copy(roadPos(s, 0, 0.038));
    dummy.rotation.set(0, roadAt(s).heading, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i++, dummy.matrix);
  }
  dashes.count = i;
  dashes.computeBoundingSphere();
  scene.add(dashes);
}

export function createWorld(scene, renderer) {
  scene.background = new THREE.Color(0x091727);
  scene.fog = new THREE.FogExp2(0x0b1b2b, 0.0108);

  const envMap = createRainEnvMap(renderer);
  if (envMap) scene.environment = envMap;

  scene.add(new THREE.HemisphereLight(0x6e92b8, 0x0c141c, 1.85));
  const moon = new THREE.DirectionalLight(0x8bb6db, 1.65);
  moon.position.set(-55, 85, -60);
  scene.add(moon);

  roadMarks(scene, renderer);
  vegetation(scene);
  const lamps = roadside(scene);

  // 扩充至 4 盏动态暖琥珀路灯池，按距离平滑淡入淡出消除跳灯
  const activeLamps = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffae66, 0, 42, 1.8);
    scene.add(l);
    return l;
  });

  const sorted = new Array(lamps.length);
  return {
    updateLights(s) {
      let n = 0;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const dist = Math.abs(l.s - s);
        if (dist < 145) sorted[n++] = { lamp: l, dist };
      }
      // 选择最近的 4 盏（数组极小，简单插入排序零分配压力）
      for (let i = 1; i < n; i++) {
        const cur = sorted[i];
        let j = i - 1;
        while (j >= 0 && sorted[j].dist > cur.dist) {
          sorted[j + 1] = sorted[j];
          j--;
        }
        sorted[j + 1] = cur;
      }
      for (let i = 0; i < activeLamps.length; i++) {
        const light = activeLamps[i];
        if (i < n) {
          const item = sorted[i];
          const fade = Math.max(0, 1 - item.dist / 145);
          light.position.copy(item.lamp.point);
          light.intensity = 42 * fade * fade;
        } else {
          light.intensity = 0;
        }
      }
    },
  };
}

export function createCar(scene) {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);
  scene.add(root);

  box(shell, bodyMat, 2.18, 0.52, 4.45, 0, 0.74, 0);
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x09121c, side: THREE.BackSide });
  const outline = box(shell, outlineMat, 2.25, 0.57, 4.52, 0, 0.74, 0);
  outline.renderOrder = 1;
  box(shell, bodyMat, 2.05, 0.13, 1.65, 0, 1.02, -1.17);
  box(shell, bodyMat, 1.79, 0.66, 2.04, 0, 1.28, 0.26);
  box(shell, outlineMat, 1.84, 0.71, 2.1, 0, 1.28, 0.26);

  const windshield = box(shell, glass, 1.65, 0.02, 0.85, 0, 1.64, -0.7);
  windshield.rotation.x = -0.62;
  const rearWindow = box(shell, glass, 1.62, 0.02, 0.64, 0, 1.6, 1.13);
  rearWindow.rotation.x = 0.59;

  // 前大灯雨雾丁达尔光锥材质（Canvas y=0 对应锥顶 v=1，y=128 对应远端圆环 v=0，远端平滑淡出为 0）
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
  const beamTex = new THREE.CanvasTexture(beamCanvas);

  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xc2e8ff,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(2.6, 20, 14, 1, true);
  beamGeo.translate(0, -10, 0);
  beamGeo.rotateX(Math.PI / 2);

  const tailGlowSprites = [];
  for (const side of [-1, 1]) {
    box(shell, glass, 0.02, 0.43, 1.13, side * 0.91, 1.43, 0.17);
    box(shell, bodyDark, 0.09, 0.05, 1.2, side * 0.94, 1.16, 0.18);
    box(shell, bodyMat, 0.34, 0.16, 0.38, side * 1.12, 1.12, -0.73);
    box(shell, bodyDark, 0.11, 0.31, 3.4, side * 1.08, 0.65, 0.06);
    box(shell, bodyDark, 0.16, 0.16, 2.6, side * 1.04, 0.43, 0.12);
    box(shell, blueLight, 0.54, 0.19, 0.09, side * 0.71, 0.92, -2.23);
    box(shell, redLight, 0.6, 0.18, 0.12, side * 0.71, 0.87, 2.24);
    const pop = box(shell, bodyMat, 0.72, 0.18, 0.42, side * 0.7, 1.04, -1.78);
    pop.rotation.x = -0.16;

    // 柔和半透明大灯雨雾光锥
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.68, 0.88, -2.28);
    beam.rotation.x = 0.045;
    shell.add(beam);

    if (side === -1) {
      const light = new THREE.SpotLight(0xcbeeff, 210, 120, 0.66, 0.82, 1.45);
      light.position.set(0, 1.15, -2.1);
      light.target.position.set(0, 0.05, -34);
      shell.add(light, light.target);
    }

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xb2e1ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flare.position.set(side * 0.7, 0.95, -2.36);
    flare.scale.set(1.25, 0.85, 1);
    shell.add(flare);

    const tailGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: 0xff3248,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    tailGlow.position.set(side * 0.72, 0.87, 2.35);
    tailGlow.scale.set(1.35, 0.72, 1);
    shell.add(tailGlow);
    tailGlowSprites.push(tailGlow);
  }

  // 车尾猩红湿润路面反光点光源（刹车/漂移时提亮）
  const tailLight = new THREE.PointLight(0xff2942, 6.5, 15, 1.8);
  tailLight.position.set(0, 0.85, 2.85);
  shell.add(tailLight);

  // 氮气排气蓝色光晕
  const nitroLight = new THREE.PointLight(0x45c8ff, 0, 12, 1.8);
  nitroLight.position.set(-0.63, 0.52, 2.9);
  shell.add(nitroLight);

  box(shell, bodyDark, 2.2, 0.18, 0.28, 0, 0.54, -2.16);
  box(shell, bodyDark, 2.2, 0.2, 0.35, 0, 0.52, 2.18);
  box(shell, bodyDark, 1.92, 0.07, 0.43, 0, 1.49, 2.05);
  for (const side of [-1, 1]) box(shell, bodyDark, 0.11, 0.3, 0.08, side * 0.84, 1.32, 2.0);
  box(shell, bodyDark, 0.73, 0.13, 0.13, 0, 0.79, -2.26);

  const wheels = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.46, 1.45]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.09, 0.51, z);
      shell.add(pivot);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 16), rubber);
      tire.rotation.z = Math.PI / 2;
      pivot.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.274, 10), mirrorMat);
      rim.rotation.z = Math.PI / 2;
      pivot.add(rim);
      wheels.push({ pivot, tire, rim, z });
    }
  }

  const exhaust = box(shell, mirrorMat, 0.18, 0.16, 0.45, -0.63, 0.48, 2.38);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.96, 8),
    new THREE.MeshBasicMaterial({
      color: 0x5ed4ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(-0.63, 0.46, 2.9);
  flame.visible = false;
  shell.add(flame);

  // 加长双侧尾灯拉丝拖尾（20 段/侧）
  const trailSegments = 20;
  const trailGeo = new THREE.BufferGeometry();
  const trailPositions = new Float32Array(trailSegments * 2 * 6);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trails = new THREE.LineSegments(
    trailGeo,
    new THREE.LineBasicMaterial({
      color: 0xff364c,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  trails.frustumCulled = false;
  scene.add(trails);

  function setLightState({ brake = false, drift = false, boost = false } = {}) {
    const tailBoost = brake ? 18 : drift ? 12 : 6.5;
    tailLight.intensity += (tailBoost - tailLight.intensity) * 0.25;
    const scaleX = brake ? 1.85 : drift ? 1.55 : 1.25;
    const scaleY = brake ? 0.95 : drift ? 0.82 : 0.68;
    const op = brake ? 1.0 : drift ? 0.9 : 0.68;
    for (const sp of tailGlowSprites) {
      sp.scale.set(scaleX, scaleY, 1);
      sp.material.opacity = op;
    }
    const targetNitro = boost ? 16 : 0;
    nitroLight.intensity += (targetNitro - nitroLight.intensity) * 0.3;
  }

  return { root, shell, wheels, flame, exhaust, trails, trailPositions, trailSegments, setLightState };
}

export function createRain(scene, camera) {
  const count = 1200;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[3 * i] = (rnd() - 0.5) * 90;
    positions[3 * i + 1] = rnd() * 38 - 9;
    positions[3 * i + 2] = (rnd() - 0.5) * 90;
    speeds[i] = 19 + rnd() * 21;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geom,
    new THREE.PointsMaterial({
      color: 0xaad0e2,
      size: 0.09,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  points.frustumCulled = false;
  scene.add(points);

  const streakCount = 320;
  const streaks = new Array(streakCount);
  const verts = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    streaks[i] = {
      x: (rnd() - 0.5) * 62,
      y: rnd() * 26 - 5,
      z: (rnd() - 0.5) * 62,
      speed: 20 + rnd() * 22,
    };
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const lines = new THREE.LineSegments(
    streakGeo,
    new THREE.LineBasicMaterial({
      color: 0x8fb9cf,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
  );
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    update(dt, speed = 0, heading = 0) {
      const c = camera.position;
      points.position.copy(c);
      lines.position.copy(c);

      const speedFactor = Math.min(1.6, speed / 120);
      const streakLenY = 0.95 + speedFactor * 0.4;
      const forwardX = -Math.sin(heading);
      const forwardZ = -Math.cos(heading);
      const slantX = -forwardX * (0.18 + speedFactor * 1.15);
      const slantZ = -forwardZ * (0.18 + speedFactor * 1.15);

      for (let i = 0; i < count; i++) {
        const yIdx = i * 3 + 1;
        positions[yIdx] -= speeds[i] * dt;
        if (positions[yIdx] < -10) positions[yIdx] += 40;
      }
      geom.attributes.position.needsUpdate = true;

      for (let i = 0; i < streakCount; i++) {
        const st = streaks[i];
        st.y -= (st.speed + speedFactor * 12) * dt;
        if (st.y < -8) st.y += 32;
        const n = i * 6;
        verts[n] = st.x;
        verts[n + 1] = st.y;
        verts[n + 2] = st.z;
        verts[n + 3] = st.x + slantX;
        verts[n + 4] = st.y - streakLenY;
        verts[n + 5] = st.z + slantZ;
      }
      streakGeo.attributes.position.needsUpdate = true;
    },
  };
}

/** 零分配火花 / 轮胎烟 / 水雾粒子池 */
export function createEffects(scene) {
  const sparkCount = 72;
  const sparkGeo = new THREE.BoxGeometry(0.036, 0.036, 0.48);
  const sparkHotMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sparkWarmMat = new THREE.MeshBasicMaterial({
    color: 0xff8d3b,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const sparks = Array.from({ length: sparkCount }, (_, idx) => {
    const m = new THREE.Mesh(sparkGeo, idx % 3 === 0 ? sparkHotMat : sparkWarmMat);
    m.visible = false; // 修复初始未隐藏问题
    scene.add(m);
    return {
      mesh: m,
      life: 0,
      maxLife: 0.3,
      floorY: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    };
  });

  const smokeCount = 64;
  const sTex = smokeTexture();
  const smokes = Array.from({ length: smokeCount }, () => {
    // 预分配独立材质，运行时零 clone()
    const mat = new THREE.SpriteMaterial({
      map: sTex,
      color: 0xbdd2de,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const m = new THREE.Sprite(mat);
    m.visible = false;
    scene.add(m);
    return {
      mesh: m,
      mat,
      life: 0,
      maxLife: 0.55,
      vx: 0,
      vy: 0,
      vz: 0,
      isSpray: false,
    };
  });

  const lookTmp = new THREE.Vector3();
  let sparkCursor = 0;
  let smokeCursor = 0;

  return {
    spark(position, velDir = null, count = 6, intensity = 1) {
      for (let j = 0; j < count; j++) {
        const p = sparks[sparkCursor++ % sparkCount];
        const life = (0.2 + rnd() * 0.28) * (0.75 + intensity * 0.35);
        p.life = life;
        p.maxLife = life;
        p.floorY = position.y - 0.14;
        p.mesh.position.copy(position);
        p.mesh.visible = true;
        if (velDir) {
          p.vx = velDir.x + (rnd() - 0.5) * 4.8 * intensity;
          p.vy = Math.max(0.8, velDir.y) + (1.2 + rnd() * 4.4) * intensity;
          p.vz = velDir.z + (rnd() - 0.5) * 4.8 * intensity;
        } else {
          p.vx = (rnd() - 0.5) * 8 * intensity;
          p.vy = 2 + rnd() * 4.5 * intensity;
          p.vz = (rnd() - 0.5) * 8 * intensity;
        }
        p.mesh.scale.set(1, 1, 0.7 + rnd() * 1.15 * intensity);
      }
    },
    smoke(position, isSpray = false, vel = null) {
      const p = smokes[smokeCursor++ % smokeCount];
      p.isSpray = isSpray;
      const life = isSpray ? 0.36 + rnd() * 0.18 : 0.55 + rnd() * 0.22;
      p.life = life;
      p.maxLife = life;
      p.mesh.position.copy(position);
      const baseScale = isSpray ? 0.36 + rnd() * 0.34 : 0.58 + rnd() * 0.45;
      p.mesh.scale.setScalar(baseScale);
      p.mat.color.setHex(isSpray ? 0xd9eef8 : 0xb2c8d6);
      p.mat.opacity = isSpray ? 0.22 : 0.16;
      p.vx = vel ? vel.x * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.vy = isSpray ? 1.4 + rnd() * 1.6 : 0.45 + rnd() * 0.55;
      p.vz = vel ? vel.z * 0.35 + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 0.9;
      p.mesh.visible = true;
    },
    update(dt) {
      for (let i = 0; i < sparkCount; i++) {
        const p = sparks[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 17 * dt;
        // 落地弹跳
        if (p.mesh.position.y < p.floorY && p.vy < 0) {
          p.mesh.position.y = p.floorY;
          p.vy = -p.vy * 0.38;
          p.vx *= 0.78;
          p.vz *= 0.78;
        }
        // 沿速度方向朝向拉伸
        lookTmp.set(p.mesh.position.x + p.vx, p.mesh.position.y + p.vy, p.mesh.position.z + p.vz);
        p.mesh.lookAt(lookTmp);
        const ratio = p.life / p.maxLife;
        p.mesh.scale.set(ratio * 0.9 + 0.2, ratio * 0.9 + 0.2, 0.55 + ratio * 1.25);
      }

      for (let i = 0; i < smokeCount; i++) {
        const p = smokes[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const grow = p.isSpray ? 1 + dt * 1.85 : 1 + dt * 1.15;
        p.mesh.scale.multiplyScalar(grow);
        const ratio = p.life / p.maxLife;
        p.mat.opacity = ratio * (p.isSpray ? 0.22 : 0.16);
      }
    },
  };
}
