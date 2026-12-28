import * as THREE from 'three';

/**
 * 程序化高精度贴图与雨夜环境贴图工厂
 * 统一服务赛博涩谷（高对比度雨夜东京街景）与秋名山（湿滑夜山峠道）
 */

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, c: canvas.getContext('2d') };
}

function finalizeTex(canvas, { repeat = false, srgb = true, aniso = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = aniso;
  return tex;
}

/**
 * 高对比度雨夜 PMREM 环境反射贴图
 * 避免暖黄全景把整条沥青染黄：保持深蓝黑冷基调 + 几条锐利窄高光带，让车漆犀利、柏油深沉。
 */
export function createNightEnvMap(renderer, isShibuya) {
  if (!renderer) return null;
  const { canvas, c } = makeCanvas(512, 256);

  const sky = c.createLinearGradient(0, 0, 0, 256);
  if (isShibuya) {
    sky.addColorStop(0.0, '#03050d');
    sky.addColorStop(0.38, '#081022');
    sky.addColorStop(0.49, '#15243e');
    sky.addColorStop(0.51, '#0e1728');
    sky.addColorStop(0.65, '#070a14');
    sky.addColorStop(1.0, '#030408');
  } else {
    sky.addColorStop(0.0, '#030812');
    sky.addColorStop(0.4, '#0a1828');
    sky.addColorStop(0.49, '#193046');
    sky.addColorStop(0.52, '#0e1822');
    sky.addColorStop(1.0, '#04080e');
  }
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 256);

  // 克制的城市/月夜锐利反射带（赋予车身金属漆清晰高光线）
  const strips = isShibuya
    ? [
        [40, 114, 70, 5, 'rgba(130,220,255,0.65)'],
        [155, 110, 46, 4, 'rgba(255,190,120,0.55)'],
        [240, 116, 84, 5, 'rgba(210,235,255,0.55)'],
        [355, 112, 42, 4, 'rgba(255,80,130,0.52)'],
        [435, 114, 56, 4, 'rgba(120,210,255,0.58)'],
      ]
    : [
        [80, 92, 24, 24, 'rgba(185,220,255,0.6)'], // 冷月光高光
        [210, 118, 42, 4, 'rgba(255,172,90,0.45)'], // 远方钠灯点
        [360, 118, 36, 4, 'rgba(255,165,80,0.42)'],
      ];
  for (const [x, y, w, h, col] of strips) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }

  const eq = new THREE.CanvasTexture(canvas);
  eq.mapping = THREE.EquirectangularReflectionMapping;
  eq.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(eq);
  eq.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** 东京 1F 商业街道裙楼立面图集（4 格组合：24H 便利店、暖光拉面店、暗黑潮牌橱窗、夜间卷帘门+贩卖机） */
export function createTokyoStorefrontTexture() {
  const { canvas, c } = makeCanvas(1024, 256);
  c.fillStyle = '#0c1018';
  c.fillRect(0, 0, 1024, 256);

  // 顶部混凝土楣梁与雨棚阴影
  c.fillStyle = '#141a24';
  c.fillRect(0, 0, 1024, 38);
  c.fillStyle = '#06080d';
  c.fillRect(0, 38, 1024, 12);

  // 1) 24H 便利店 (x: 0..256)
  c.fillStyle = '#16202c';
  c.fillRect(10, 54, 236, 194);
  // 便利店招牌灯条（冷白 + 经典青绿细条）
  c.fillStyle = '#eaf6ff';
  c.fillRect(10, 52, 236, 26);
  c.fillStyle = '#1cb89a';
  c.fillRect(10, 74, 236, 5);
  c.fillStyle = '#ff6a3c';
  c.fillRect(10, 52, 236, 4);
  c.fillStyle = '#0d1b28';
  c.font = '900 16px sans-serif';
  c.fillText('24H MART // 渋谷', 24, 70);
  // 玻璃窗内微弱暖白货架光
  const g1 = c.createLinearGradient(0, 86, 0, 240);
  g1.addColorStop(0, 'rgba(220,242,255,0.42)');
  g1.addColorStop(0.6, 'rgba(180,215,235,0.22)');
  g1.addColorStop(1, 'rgba(40,60,80,0.28)');
  c.fillStyle = g1;
  c.fillRect(18, 86, 220, 152);
  // 门窗竖框
  c.fillStyle = '#0d121a';
  for (const x of [76, 134, 192]) c.fillRect(x, 84, 5, 160);
  c.fillRect(18, 184, 220, 4);

  // 2) 深夜拉面/居酒屋 (x: 256..512)
  c.fillStyle = '#141114';
  c.fillRect(266, 54, 236, 194);
  c.fillStyle = '#24150d';
  c.fillRect(266, 52, 236, 32);
  c.fillStyle = '#ffb862';
  c.font = '900 18px sans-serif';
  c.fillText('深夜拉麺  RAMEN', 298, 74);
  // 暖琥珀木格窗光
  const g2 = c.createLinearGradient(0, 92, 0, 236);
  g2.addColorStop(0, 'rgba(255,176,84,0.52)');
  g2.addColorStop(1, 'rgba(140,68,24,0.24)');
  c.fillStyle = g2;
  c.fillRect(276, 94, 216, 140);
  // 深靛蓝门帘（暖帘）
  c.fillStyle = '#121d30';
  for (let i = 0; i < 4; i++) c.fillRect(280 + i * 54, 92, 46, 46);
  // 格子窗框
  c.fillStyle = '#18100c';
  for (let x = 276; x <= 492; x += 27) c.fillRect(x, 94, 3, 140);
  for (let y = 138; y <= 234; y += 28) c.fillRect(276, y, 216, 3);

  // 3) 夜间暗黑精品橱窗 / 酒吧入口 (x: 512..768)
  c.fillStyle = '#10131c';
  c.fillRect(522, 54, 236, 194);
  c.fillStyle = '#191f2c';
  c.fillRect(522, 54, 236, 28);
  c.fillStyle = '#d4e2f0';
  c.font = '700 14px sans-serif';
  c.fillText('STUDIO AOYAMA  //  B1F', 546, 73);
  c.fillStyle = '#090d14';
  c.fillRect(532, 92, 146, 148);
  // 克制射灯光锥
  const g3 = c.createRadialGradient(605, 118, 6, 605, 152, 74);
  g3.addColorStop(0, 'rgba(120,224,255,0.34)');
  g3.addColorStop(1, 'rgba(20,40,60,0)');
  c.fillStyle = g3;
  c.fillRect(532, 92, 146, 148);
  // 右侧金属入口门 + 微弱门牌红光
  c.fillStyle = '#1c222e';
  c.fillRect(688, 92, 62, 152);
  c.fillStyle = '#ff3864';
  c.fillRect(694, 108, 48, 8);

  // 4) 深夜打烊卷帘门 + 发光自动贩卖机 (x: 768..1024)
  c.fillStyle = '#141820';
  c.fillRect(778, 54, 156, 194);
  for (let y = 62; y < 246; y += 8) {
    c.fillStyle = y % 16 === 0 ? '#1d222c' : '#0f131a';
    c.fillRect(782, y, 148, 4);
  }
  // 路边发光自动贩卖机（东京街头灵魂细节！）
  c.fillStyle = '#1a2434';
  c.fillRect(942, 102, 70, 146);
  c.fillStyle = '#d8f4ff';
  c.fillRect(948, 112, 58, 58);
  c.fillStyle = '#2ce0ff';
  c.fillRect(952, 124, 50, 8);
  c.fillStyle = '#ff5468';
  c.fillRect(952, 142, 50, 8);
  c.fillStyle = '#ffd060';
  c.fillRect(952, 156, 50, 7);
  c.fillStyle = '#0b1018';
  c.fillRect(950, 192, 54, 34);

  // 柱间分割暗柱
  c.fillStyle = '#0a0d14';
  for (const x of [0, 252, 508, 764, 1018]) c.fillRect(x, 0, 8, 256);

  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 3 款高对比东京中高层建筑立面贴图（绝非波点格子：深沉体块 + 结构柱 + 克制稀疏窗光） */
export function createTokyoTowerTexture(style = 0) {
  const { canvas, c } = makeCanvas(512, 1024);
  let seed = 8821 + style * 6133;
  const pr = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };

  if (style === 0) {
    // 风格 0：深炭黑现代玻璃幕墙写字楼（冷蓝黑基底 + 清晰楼层带 + 18% 暖白/冷白办公光）
    c.fillStyle = '#090e18';
    c.fillRect(0, 0, 512, 1024);
    for (let y = 0; y < 1024; y += 32) {
      // 楼层混凝土板阴影带
      c.fillStyle = '#05080f';
      c.fillRect(0, y, 512, 9);
      // 玻璃窗带
      c.fillStyle = '#111b2c';
      c.fillRect(0, y + 9, 512, 21);
      // 稀疏办公区灯光（整排连续或半排，极克制真实）
      if (pr() < 0.34) {
        const colStart = Math.floor(pr() * 4) * 128;
        const colSpan = (1 + Math.floor(pr() * 2)) * 128;
        const warm = pr() > 0.35;
        const g = c.createLinearGradient(0, y + 9, 0, y + 30);
        g.addColorStop(0, warm ? 'rgba(255,222,175,0.62)' : 'rgba(155,222,255,0.52)');
        g.addColorStop(1, warm ? 'rgba(180,130,85,0.18)' : 'rgba(65,130,180,0.16)');
        c.fillStyle = g;
        c.fillRect(colStart + 4, y + 10, colSpan - 8, 19);
      }
    }
    // 清晰竖向金属幕墙挺杆
    for (let x = 0; x < 512; x += 32) {
      c.fillStyle = x % 128 === 0 ? '#060910' : 'rgba(8,12,20,0.85)';
      c.fillRect(x, 0, x % 128 === 0 ? 8 : 3, 1024);
    }
  } else if (style === 1) {
    // 风格 1：东京灰黑混凝土商住/办公综合楼（带横向阳台槽、粗结构柱、零星暖光）
    c.fillStyle = '#131720';
    c.fillRect(0, 0, 512, 1024);
    for (let y = 0; y < 1024; y += 44) {
      c.fillStyle = '#1d222e';
      c.fillRect(0, y, 512, 14);
      c.fillStyle = '#090c12';
      c.fillRect(0, y + 14, 512, 26);
      for (let x = 18; x < 496; x += 82) {
        const lit = pr() < 0.24;
        c.fillStyle = lit
          ? (pr() > 0.3 ? 'rgba(255,204,142,0.58)' : 'rgba(162,216,255,0.45)')
          : '#0e141f';
        c.fillRect(x, y + 17, 64, 20);
        // 窗棂细线
        c.fillStyle = '#080b10';
        c.fillRect(x + 31, y + 17, 2, 20);
      }
    }
    // 两侧粗混凝土角柱
    c.fillStyle = '#181e28';
    c.fillRect(0, 0, 14, 1024);
    c.fillRect(498, 0, 14, 1024);
    c.fillRect(250, 0, 12, 1024);
  } else {
    // 风格 2：垂直铝板格栅高塔（细密竖肋 + 低调冷蓝反光 + 少量高层窄条灯）
    c.fillStyle = '#0b0f19';
    c.fillRect(0, 0, 512, 1024);
    for (let x = 0; x < 512; x += 16) {
      c.fillStyle = x % 64 === 0 ? '#1c2434' : '#121826';
      c.fillRect(x, 0, 4, 1024);
    }
    for (let y = 0; y < 1024; y += 28) {
      c.fillStyle = 'rgba(4,6,12,0.86)';
      c.fillRect(0, y, 512, 7);
      if (pr() < 0.22) {
        const sx = Math.floor(pr() * 3) * 160 + 16;
        c.fillStyle = pr() > 0.4 ? 'rgba(140,224,255,0.48)' : 'rgba(255,212,168,0.5)';
        c.fillRect(sx, y + 8, 128, 14);
      }
    }
  }

  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 高设计感东京竖排霓虹灯箱店招（明确版式：顶部编号 + 竖排粗体日文 + 底部英文副标 + 清晰边框） */
export function createTokyoVerticalSign({ chars, sub = 'SHIBUYA', tag = '24H', bg = '#0b0912', border = '#ff3868', fg = '#f8fbff', accent = '#ff3868' }) {
  const { canvas, c } = makeCanvas(256, 768);

  // 深色高对比底板
  c.fillStyle = bg;
  c.fillRect(0, 0, 256, 768);

  // 细微金属暗边框 + 锐利单色内灯框
  c.strokeStyle = '#1e2633';
  c.lineWidth = 10;
  c.strokeRect(5, 5, 246, 758);

  c.shadowColor = border;
  c.shadowBlur = 16;
  c.strokeStyle = border;
  c.lineWidth = 5;
  c.strokeRect(18, 18, 220, 732);
  c.shadowBlur = 0;

  // 顶部色块编号标签（如 24H / B1F / 01）
  c.fillStyle = accent;
  c.fillRect(28, 30, 200, 46);
  c.fillStyle = '#080a10';
  c.font = '900 28px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(tag, 128, 55);

  // 竖排核心日文店招（高对比锐利排版）
  const topY = 104;
  const availH = 548;
  const step = availH / Math.max(1, chars.length);
  c.shadowColor = border;
  c.shadowBlur = 10;
  c.fillStyle = fg;
  c.font = `900 ${chars.length >= 5 ? 86 : 102}px "Noto Sans SC", sans-serif`;
  chars.forEach((ch, idx) => {
    c.fillText(ch, 128, topY + step * (idx + 0.5));
  });
  c.shadowBlur = 0;

  // 底部英文副标 + 细分隔线
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.fillRect(36, 668, 184, 3);
  c.fillStyle = fg;
  c.font = '800 24px "Barlow Condensed", sans-serif';
  c.fillText(sub, 128, 708);

  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 东京横排商业招牌灯箱 */
export function createTokyoHorizontalSign({ title, sub = 'TOKYO CIRCUIT', bg = '#0a0f18', accent = '#3ce8ff', fg = '#f2f9ff' }) {
  const { canvas, c } = makeCanvas(512, 160);
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 160);
  c.fillStyle = accent;
  c.fillRect(0, 0, 14, 160);
  c.fillRect(0, 148, 512, 12);
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 3;
  c.strokeRect(4, 4, 504, 152);

  c.fillStyle = fg;
  c.font = '900 52px "Noto Sans SC", sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(title, 34, 68);

  c.fillStyle = accent;
  c.font = '800 24px "Barlow Condensed", sans-serif';
  c.fillText(sub, 36, 122);
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 日本都市绿色高架道路导视龙门牌 */
export function createHighwaySignTexture() {
  const { canvas, c } = makeCanvas(640, 192);
  c.fillStyle = '#084c42';
  c.fillRect(0, 0, 640, 192);
  c.strokeStyle = '#eef7f5';
  c.lineWidth = 8;
  c.strokeRect(10, 10, 620, 172);

  c.fillStyle = '#f4fbfa';
  c.font = '900 44px "Noto Sans SC", sans-serif';
  c.fillText('渋谷  SHIBUYA LOOP', 36, 68);
  c.fillStyle = '#ffffff';
  c.fillRect(36, 94, 568, 3);
  c.fillStyle = '#c8f0e8';
  c.font = '700 26px "Noto Sans SC", sans-serif';
  c.fillText('↑ 明治通り     ↗ 表参道     ← 原宿', 36, 144);
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 东京人行道灰色切砖 + 边石 + 黄色盲道条贴图 */
export function createSidewalkTexture() {
  const { canvas, c } = makeCanvas(256, 256);
  c.fillStyle = '#1b202a';
  c.fillRect(0, 0, 256, 256);
  // 砌块砖缝
  c.strokeStyle = '#0e1218';
  c.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke();
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = off; x < 256; x += 32) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 32); c.stroke();
    }
  }
  // 靠近路缘石一侧的克制东京盲道暗黄线
  c.fillStyle = 'rgba(186,156,56,0.45)';
  c.fillRect(28, 0, 18, 256);
  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 涩谷十字路口全向斑马线 + 停车线 */
export function createCrosswalkTexture() {
  const { canvas, c } = makeCanvas(512, 512);
  c.clearRect(0, 0, 512, 512);
  c.fillStyle = 'rgba(232,240,246,0.88)';
  for (let i = 44; i < 468; i += 34) {
    c.fillRect(i, 18, 18, 86);
    c.fillRect(i, 408, 18, 86);
    c.fillRect(18, i, 86, 18);
    c.fillRect(408, i, 86, 18);
  }
  // 粗实停止线
  c.fillRect(28, 118, 456, 10);
  c.fillRect(28, 384, 456, 10);
  // 全向斜穿斑马线
  c.save();
  c.translate(256, 256);
  c.rotate(Math.PI / 4);
  for (let i = -132; i <= 132; i += 32) c.fillRect(i, -162, 13, 324);
  c.restore();
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 路面白色导向箭头贴图（直行 / 右转 / 左转） */
export function createRoadArrowTexture(dir = 'straight') {
  const { canvas, c } = makeCanvas(128, 256);
  c.clearRect(0, 0, 128, 256);
  c.fillStyle = 'rgba(235,243,248,0.82)';
  if (dir === 'straight') {
    c.beginPath();
    c.moveTo(64, 14); c.lineTo(106, 86); c.lineTo(78, 86);
    c.lineTo(78, 240); c.lineTo(50, 240); c.lineTo(50, 86); c.lineTo(22, 86);
    c.closePath();
    c.fill();
  } else {
    const flip = dir === 'left' ? -1 : 1;
    c.save();
    c.translate(64, 128);
    c.scale(flip, 1);
    c.beginPath();
    c.moveTo(-14, 112); c.lineTo(-14, -18); c.lineTo(14, -46);
    c.lineTo(14, -74); c.lineTo(52, -32); c.lineTo(14, 10);
    c.lineTo(14, -16); c.lineTo(10, -12); c.lineTo(10, 112);
    c.closePath();
    c.fill();
    c.restore();
  }
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 日本道路经典白色菱形减速/前方斑马线预告标线 */
export function createDiamondMarkingTexture() {
  const { canvas, c } = makeCanvas(128, 256);
  c.clearRect(0, 0, 128, 256);
  c.strokeStyle = 'rgba(232,240,248,0.78)';
  c.lineWidth = 14;
  c.beginPath();
  c.moveTo(64, 16);
  c.lineTo(108, 128);
  c.lineTo(64, 240);
  c.lineTo(20, 128);
  c.closePath();
  c.stroke();
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 湿滑沥青纵向倒影光柱贴图（带细微雨面横向碎波纹，还原真实雨夜街道水面倒影） */
export function createWetReflectionStreakTexture() {
  const { canvas, c } = makeCanvas(128, 256);
  c.clearRect(0, 0, 128, 256);
  const g = c.createRadialGradient(64, 128, 4, 64, 128, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.34)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.09)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  c.save();
  c.scale(0.68, 2.0);
  c.translate(30, 0);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  c.restore();

  // 叠加细密横向雨面涟漪碎裂条纹，避免倒影像纯平滑椭圆
  c.globalCompositeOperation = 'destination-out';
  for (let y = 8; y < 248; y += 7) {
    const alpha = 0.14 + ((y * 13) % 10) * 0.025;
    c.fillStyle = `rgba(0,0,0,${alpha.toFixed(2)})`;
    c.fillRect(0, y, 128, 2);
  }
  c.globalCompositeOperation = 'source-over';
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 2 });
}

/** 日本山道经典黑底亮黄/橙反光弯道导向箭头牌 (>>> / <<<) */
export function createChevronBoardTexture(pointingRight = true) {
  const { canvas, c } = makeCanvas(256, 128);
  c.fillStyle = '#0c1014';
  c.fillRect(0, 0, 256, 128);
  c.strokeStyle = '#ffbe30';
  c.lineWidth = 6;
  c.strokeRect(4, 4, 248, 120);

  c.fillStyle = '#ffcb38';
  const dir = pointingRight ? 1 : -1;
  for (const cx of [64, 134, 204]) {
    c.beginPath();
    c.moveTo(cx - 24 * dir, 20);
    c.lineTo(cx + 2 * dir, 20);
    c.lineTo(cx + 28 * dir, 64);
    c.lineTo(cx + 2 * dir, 108);
    c.lineTo(cx - 24 * dir, 108);
    c.lineTo(cx + 2 * dir, 64);
    c.closePath();
    c.fill();
  }
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 波纹钢护栏（W-beam）质感贴图 */
export function createGuardrailTexture() {
  const { canvas, c } = makeCanvas(256, 64);
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.0, '#728492');
  g.addColorStop(0.18, '#b4c6d4');
  g.addColorStop(0.35, '#465664');
  g.addColorStop(0.5, '#8fa4b4');
  g.addColorStop(0.68, '#3f4f5c');
  g.addColorStop(0.84, '#a2b6c4');
  g.addColorStop(1.0, '#5a6b78');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 64);
  // 螺栓接缝
  c.fillStyle = 'rgba(18,24,30,0.6)';
  for (let x = 0; x < 256; x += 64) {
    c.fillRect(x, 0, 3, 64);
    c.fillRect(x + 8, 28, 5, 8);
  }
  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 秋名山带泄水孔与区块接缝的混凝土山体挡土墙贴图 */
export function createRetainingWallTexture() {
  const { canvas, c } = makeCanvas(512, 256);
  c.fillStyle = '#2a333c';
  c.fillRect(0, 0, 512, 256);
  // 水平混凝土模板线与竖向伸缩缝
  c.strokeStyle = 'rgba(10,14,18,0.65)';
  c.lineWidth = 4;
  for (let y = 0; y < 256; y += 64) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke();
  }
  // 顶部与底部潮湿青苔水渍渐变
  const mossTop = c.createLinearGradient(0, 0, 0, 52);
  mossTop.addColorStop(0, 'rgba(10,20,18,0.75)');
  mossTop.addColorStop(1, 'rgba(10,20,18,0)');
  c.fillStyle = mossTop;
  c.fillRect(0, 0, 512, 52);
  const wetBot = c.createLinearGradient(0, 190, 0, 256);
  wetBot.addColorStop(0, 'rgba(8,14,18,0)');
  wetBot.addColorStop(1, 'rgba(6,10,14,0.85)');
  c.fillStyle = wetBot;
  c.fillRect(0, 190, 512, 66);

  // 圆形泄水孔 + 向下水痕
  for (let x = 64; x < 512; x += 128) {
    for (const y of [112, 196]) {
      c.fillStyle = '#0a0f14';
      c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(8,12,16,0.45)';
      c.fillRect(x - 4, y + 6, 8, 42);
    }
  }
  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 路段加速带（Boost Pad）高辨识度前向三连发光箭头贴图 */
export function createBoostPadTexture(accent = '#3ef2ff') {
  const { canvas, c } = makeCanvas(256, 512);
  c.clearRect(0, 0, 256, 512);
  // 边缘微弱导轨边框
  const grad = c.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(62,242,255,0.0)');
  grad.addColorStop(0.2, 'rgba(62,242,255,0.28)');
  grad.addColorStop(0.8, 'rgba(62,242,255,0.28)');
  grad.addColorStop(1, 'rgba(62,242,255,0.0)');
  c.fillStyle = grad;
  c.fillRect(18, 16, 12, 480);
  c.fillRect(226, 16, 12, 480);

  // 三枚醒目向上（前向）加速箭头
  c.fillStyle = accent;
  c.shadowColor = accent;
  c.shadowBlur = 18;
  for (const cy of [120, 256, 392]) {
    c.beginPath();
    c.moveTo(128, cy - 52);
    c.lineTo(206, cy + 16);
    c.lineTo(174, cy + 16);
    c.lineTo(128, cy - 22);
    c.lineTo(82, cy + 16);
    c.lineTo(50, cy + 16);
    c.closePath();
    c.fill();
  }
  c.shadowBlur = 0;
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 弯心 Apex 发光贴弯标靶贴图 */
export function createApexMarkerTexture() {
  const { canvas, c } = makeCanvas(128, 256);
  c.clearRect(0, 0, 128, 256);
  const g = c.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(72,255,204,0.85)');
  g.addColorStop(0.45, 'rgba(72,255,204,0.45)');
  g.addColorStop(1, 'rgba(72,255,204,0.0)');
  c.fillStyle = g;
  c.fillRect(8, 16, 112, 224);
  // 醒目红白/青白赛道路肩切点条纹
  for (let y = 20; y < 236; y += 36) {
    c.fillStyle = y % 72 === 20 ? '#5affd2' : '#eefcff';
    c.fillRect(10, y, 22, 24);
  }
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 明亮现代东京隧道内壁瓷砖贴图（白灰反光块 + 亮蓝安全腰线） */
export function createBrightTunnelWallTexture() {
  const { canvas, c } = makeCanvas(512, 256);
  c.fillStyle = '#334050';
  c.fillRect(0, 0, 512, 256);
  // 瓷砖网格
  c.strokeStyle = 'rgba(18,24,34,0.55)';
  c.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke();
  }
  for (let x = 0; x < 512; x += 64) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke();
  }
  // 底部灰黑防撞护脚墙 + 中段冷白反光带 + 醒目冰蓝引导线
  c.fillStyle = '#1b222d';
  c.fillRect(0, 186, 512, 70);
  c.fillStyle = '#9be8ff';
  c.fillRect(0, 162, 512, 10);
  c.fillStyle = 'rgba(220,240,255,0.22)';
  c.fillRect(0, 26, 512, 128);
  return finalizeTex(canvas, { repeat: true, srgb: true, aniso: 4 });
}

/** 高架快速路分段路牌贴图（首都高风格） */
export function createElevatedGantryTexture() {
  const { canvas, c } = makeCanvas(512, 160);
  c.fillStyle = '#093c5e';
  c.fillRect(0, 0, 512, 160);
  c.strokeStyle = '#eef8ff';
  c.lineWidth = 7;
  c.strokeRect(8, 8, 496, 144);
  c.fillStyle = '#ffffff';
  c.font = '900 40px "Noto Sans SC", sans-serif';
  c.fillText('C1 首都高速 // SKYWAY', 32, 64);
  c.fillStyle = '#9be4ff';
  c.font = '700 24px "Noto Sans SC", sans-serif';
  c.fillText('高架快速段 · 限速解除 · ↗ 表参道出口', 32, 118);
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}

/** 东京街道横向斑马线 + 停止线贴图（供赛博涩谷多处行人过街突发事件使用） */
export function createZebraStripTexture() {
  const { canvas, c } = makeCanvas(512, 256);
  c.clearRect(0, 0, 512, 256);
  // 前后醒目停止线
  c.fillStyle = 'rgba(235,244,252,0.88)';
  c.fillRect(10, 12, 492, 12);
  c.fillRect(10, 232, 492, 12);
  // 宽大高对比白色斑马线条纹
  for (let x = 22; x < 490; x += 48) {
    c.fillStyle = 'rgba(240,248,255,0.92)';
    c.fillRect(x, 44, 28, 168);
  }
  return finalizeTex(canvas, { repeat: false, srgb: true, aniso: 4 });
}
