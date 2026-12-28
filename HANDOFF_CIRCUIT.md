# AKINA 01 // 雨夜漂移环线升级交付日志 (HANDOFF_CIRCUIT)

- **工作分支**：`feat/circuit-upgrade`（基于 `main` `ad104e3` 切出，仅本地分阶段提交，严禁 push / 部署）
- **核心目标**：将 `akina-01-drift` 从单程断头路拼装半成品，迭代升级为「好玩、好看、可连续刷圈」的雨夜漂移闭环环线竞速游戏。
- **合规保留**：完整保留 `README.md`、`CREDITS.md` 与 `public/models/` 6 车懒加载机制。

---

## 改前基线摸底（Baseline @ `ad104e3`）

- 改前实机基线截图已留档：`docs/screenshots/before/`
  - `before_menu_ae86.png`、`before_garage_model3.png`、`before_garage_c63.png`
  - `before_akina_curve.png`
  - `before_shibuya_straight.png`、`before_shibuya_crossing.png`、`before_shibuya_drift.png`
- 摸底发现核心痛点：
  1. 双地图均沿 `-Z` 单向延伸（`z = -s`），非闭环、无多圈赛制、无单圈/最佳单圈记录，小地图仅画眼前 135m。
  2. 驾驶物理在撞墙与大角度反打时易贴墙减速/偏航滞顿，缺少连续漂移蓄能 → 出弯氮气爆发与清晰的入弯预警反馈。
  3. 6 车 `.glb` 仅对 `rx7`/`model3`/`c63-dtm` 做了部分轮轴绑定，`ae86`/`nissan-z`/`maybach` 车轮完全未旋转/转向，且需实测校准全部 6 车贴地高度与旋转轴。
  4. 赛博涩谷大楼底端悬空、商店立面为纯灰蓝贴片、路面被暖黄环境光糊成蜡黄色；秋名山松树为单调圆锥、车头大灯圆锥光束与方块雨点穿帮明显。

---

## 第一阶段：地基与闭环赛道（环线）+ 多圈赛制

### 核心改动
1. **新增闭环赛道数学引擎 `src/track.js`**：
   - 使用 `THREE.CatmullRomCurve3(..., true, 'centripetal')` + 1200 点等弧长重采样 LUT 构建两条真正 $C^2$ 连续无缝闭合的 3D 环线赛道（首尾接缝误差 `0.001m`）：
     - **秋名山环线 (`akina`)**：周长 `1615m`，路半宽 `6.6m`，最小转弯半径 `26.6m`，最大坡度 `3.8%`，非相邻赛段最小间距 `94.9m`。节奏涵盖：山顶直道 → 下坡长右弧 → 东侧发卡 → 山谷连续左弧 → 秋名核心发卡 → 山腹隧道 → 林间回山长弧 → 冲刺直道。
     - **赛博涩谷环线 (`shibuya`)**：周长 `1909m`，路半宽 `7.6m`，最小转弯半径 `35.7m`，最大坡度 `1.4%`，非相邻赛段最小间距 `117.9m`。节奏涵盖：明治通大直道 → 涩谷全向十字路口（红绿灯窗口） → 首都高长弧漂移弯 → 表参道连续 S 弯 → 宫益坂地下隧道 → 原宿发卡回转 → 青山出弯冲刺。
   - 新增全局闭环净空检测 `minDistanceToTrackXZ()` 与前方弯道扫描 `lookAheadCorner()`，杜绝建筑/树木穿插到邻近赛段。
2. **无缝闭环世界构建 (`src/world.js`)**：
   - `roadRibbon` 改为闭环首尾严丝合缝连接、UV 整周期对齐；护栏、猫眼反光柱、路灯池、积水带、信号灯全部使用闭环循环最短距离 `signedTrackDelta`。
   - 替换断头终点拱门为单一 `START · FINISH` 闭环主拱门；移除方块点粒子雨滴，保留斜向雨丝。
3. **完整多圈赛制与闭环小地图 (`src/main.js`, `src/ghost.js`, `src/audio.js`, `index.html`, `src/style.css`)**：
   - 菜单支持选择圈数（`1 / 3(默认) / 5 圈`），支持 Time Attack 与 vs AI（1–3 AI）完整多圈竞速。
   - 实现三扇区防跳圈校验、圈数显示（`LAP 1 / 3`）、当前单圈计时、最佳单圈（`BEST LAP`）、总成绩（`TOTAL`）、单圈切圈音效与冲线 Toast、各圈分段明细结算弹窗与一键重开（`R` / `再次出发`）。
   - 小地图升级为**完整闭环赛道轮廓图**，实时标注起终点线、幽灵车、AI 与玩家位置。

### 第一阶段实机验证结果
- 生产构建：`npm run build` 通过（1.33s）。
- 浏览器自动化验证（1280×720，Chrome）：
  - **零控制台报错 / 零页面异常**。
  - 秋名山 1 圈 Time Attack 实机跑过三扇区并全油门冲过起终点拱门，正常进入结算面板（`FPS 162`，`DrawCalls 200`，`Tris 77k`），点击「再次出发」正常归零重开。
  - 赛博涩谷 3 圈 vs 2 AI 正常起跑并实时显示排名 `POS 3 / 3`（`FPS 78`，`DrawCalls 382`——待第 3 阶段用 Instancing 压降至 ≤ 180）。
- 阶段 1 实机截图：`docs/screenshots/stage1/stage1_akina_circuit.png`、`stage1_result.png`、`stage1_shibuya_ai.png`。

---

## 第二阶段：驾驶手感、核心爽感、Ghost 兜底与 6 车车轮校准

> 进行中…
