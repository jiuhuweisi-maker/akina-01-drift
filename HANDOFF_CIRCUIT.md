# AKINA 01 // 雨夜漂移环线升级交付日志 (HANDOFF_CIRCUIT)

- **工作分支**：`feat/circuit-upgrade`（基于 `main` `ad104e3` 切出；全部在本地分阶段提交，未执行 `git push`，未部署，未改动其他项目）
- **核心目标**：将 `akina-01-drift` 从单程断头路拼装半成品，迭代升级为「好玩、好看、可连续刷圈」的雨夜漂移闭环环线竞速游戏。
- **合规保留**：完整保留 `README.md`、`CREDITS.md` 的 6 车 CC 署名记录与 `public/models/*.glb` 按需懒加载策略。

---

## 一、各阶段提交摘要（本地分阶段提交）

| 阶段 | Commit | 核心内容 |
| :--- | :--- | :--- |
| 基线摸底 | `ad104e3` (`main`) | 留档改前 7 张基线实机对比截图（`docs/screenshots/before/`），拆解 6 车 `.glb` 车轮节点 |
| **第 1 阶段** | `c94a17f` | 新增 `src/track.js` 闭环曲线与等弧长 LUT；双地图改为无缝闭环环线；完整多圈赛制（1/3/5 圈、单圈/最佳单圈/总成绩/分段明细结算重开）、全图闭环小地图、Time Attack & vs AI 全适配 |
| **第 2 阶段** | `8517f45` | 漂移起漂/反打/出弯与防粘墙弹性回弹重调；新增连续漂移蓄能 → 出弯 `EXIT TURBO` 涡轮爆发 + 速度线 + 前方入弯预警条；非 HTTPS Ghost 复制弹窗兜底；全部 6 车 24 轮精确同心旋转与 `minY=0` 贴地校准（修复 Model 3/Nissan Z 刹车盘误亮红光、Maybach 合并四轮拆分为 4 独立轮组） |
| **第 3 阶段** | `c135b32` | 新增 `src/textures.js` 贴图与冷峻雨夜环境反射工厂；彻底重做赛博涩谷为高对比度雨夜东京街景（切砖人行道、1F 便利店/拉面/橱窗/贩卖机、3 档高低错落塔楼、8 款立体竖排霓虹灯箱、十字路口悬臂红绿灯/菱形标线/高架导视牌、湿路碎波纹倒影、远景天际线）；全面润色秋名山（波纹护栏、加密反光柱、成组 `>>>` 弯道箭头、泄水孔挡土墙、深林与连绵起伏远山山脊、暖橙钠灯倒影）；全量 Instancing 合批压低 DrawCalls |
| **第 4 阶段** | *(本提交)* | 生产构建（`vite preview`）桌面端 1280×720 与移动端 390×844 全量走查；真实按键一米不跳跑通整圈 1615m 闭环赛并验证结算/Ghost 复制弹窗/一键重开；修复移动端合成指针事件下 `setPointerCapture` 边界异常至 100% 零报错；沉淀全套改后对比图与交付文档 |

---

## 二、修改前后实机对比截图

所有对比图均由真实浏览器渲染采集，保存在仓库 `docs/screenshots/` 下：

| 对比场景 | 修改前（Baseline @ `ad104e3`） | 修改后（Final 生产构建） | 核心变化 |
| :--- | :--- | :--- | :--- |
| **赛博涩谷 · 明治通直道** | `docs/screenshots/before/before_shibuya_straight.png` | `docs/screenshots/after/after_shibuya_straight.png` | 消除暖黄泥浆路面与悬空灰块楼；升级为深墨湿滑四车道双黄线、1F 便利店/拉面/贩卖机、高低错落东京大厦、清晰立体竖排霓虹店招与雨面拉丝倒影 |
| **赛博涩谷 · 十字路口** | `docs/screenshots/before/before_shibuya_crossing.png` | `docs/screenshots/after/after_shibuya_crossing.png` | 新增高架绿色 `渋谷 SHIBUYA LOOP` 导视龙门、四角围合商厦、L 型悬臂三色红绿灯、白色菱形减速预告标线与全向斑马线 |
| **赛博涩谷 · 漂移弯道** | `docs/screenshots/before/before_shibuya_drift.png` | `docs/screenshots/after/after_shibuya_drift.png` | 真闭环大弧弯道 + 前方弯道入弯预警条 + `NITRO READY` / `EXIT TURBO` 正反馈 + 弯道导向箭头牌 + 全图闭环小地图 |
| **秋名山 · 雨夜山弯** | `docs/screenshots/before/before_akina_curve.png` | `docs/screenshots/after/after_akina_curve.png` | 真闭环起伏山道 + 波纹钢护栏 + 加密猫眼反光柱 + 成组黑黄 `>>>` 弯道箭头牌 + 泄水孔山壁挡土墙 + 深暗杉林与连绵远山山脊 + 暖橙钠灯湿路倒影 |
| **整圈闭环完赛结算** | *(改前无闭环多圈与单圈记录)* | `docs/screenshots/after/after_full_lap_result.png` | 完整展示总成绩、最佳单圈、漂移总分、最高连击、各圈分段明细（`L1 00:43.70 ★`）与一键重开/Ghost 分享 |
| **移动端适配 (390×844)** | *(改前未验证)* | `docs/screenshots/after/after_mobile_menu.png`<br>`docs/screenshots/after/after_mobile_play.png` | 菜单、闭环小地图、漂移连击、速度表与触控按钮零遮挡、安全区间距合理、触控转向与氮气实测生效 |

### 6 车贴地与车轮旋转实测确认

| 车型 | 改前对比 | 改后实机确认图 | 独立轮组数 | 四轮接地实测 `minY` (m) | 校准亮点 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| Toyota AE86 | `before/before_menu_ae86.png` | `after/after_car_ae86.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.000 / 0.000` | 补齐 4 轮滚动与前轮转向 + 柔化接触阴影 |
| RX-7 RE-Amemiya | — | `after/after_car_rx7.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.000 / 0.000` | 物理 `v/r` 精准轮速 + 接触阴影 |
| 2027 Nissan Z | — | `after/after_car_nissan-z.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.000 / 0.000` | 补齐 4 轮 + 刹车盘同心滚转 + 前卡钳随转向不滚转 + 消除刹车盘误亮红光 |
| **Tesla Model 3** | `before/before_garage_model3.png` | `after/after_car_model3.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.000 / 0.000` | 彻底消除轮内刹车盘误亮强红光；轮毂+轮胎+刹车盘精确同心滚转，前卡钳随转向 |
| Maybach 57s Brabus | — | `after/after_car_maybach.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.000 / 0.000` | 算法自动将合并网格按四象限拆分为 4 个独立转向/滚动轮组 |
| **2017 C63 AMG DTM** | `before/before_garage_c63.png` | `after/after_car_c63-dtm.png` | 4 (`FL/FR/RL/RR`) | `0.000 / 0.000 / 0.0009 / 0.0009` | 严格以 `TYRE` 几何圆心定轴，4 轮零错位、零缺失、稳稳贴地 |

---

## 三、第四阶段全端验收结果（基于 `vite build` + `vite preview` 生产构建）

1. **完整闭环赛跑通验证（零瞬移、纯按键自主跑完一整圈）**：
   - 地图：秋名山环线（`1615m`，1 圈 Time Attack，AE86）
   - 成绩：自主试驾员仅靠 `KeyW / KeyA / KeyD / ShiftLeft` 真实行驶 **`1624m`** 冲过 `START · FINISH` 拱门，完赛耗时 **`00:43.70`**，漂移得分 **`5,392`**，最高车速 **`224 km/h`**，全程触发出弯涡轮爆发计数 `272` 帧，**卡墙停滞帧数 `stuckTicks = 0`**。
   - 结算/分享/重开：自动切入 `result` 结算面板；点击「复制 Ghost 分享链接」在非 HTTPS `http://127.0.0.1:4174` 下成功弹出自动全选复制兜底弹窗；点击「再次出发」立即归零重开（`state: "playing", lap: 1, totalS: 12, score: 0`）。
2. **vs AI 闭环竞速验证**：
   - 赛博涩谷 3 圈 vs 2 AI 正常发车、AI 自主按弯道曲率切弯漂移、实时排位徽章（`POS 3 / 3`）与小地图蓝点同步正常（`165 FPS`）。
3. **桌面端 & 移动端性能与报错结果**：
   - **桌面端 1280×720（高画质）**：
     - 赛博涩谷直道：`165 FPS` | `DrawCalls 159` | `Triangles 78,481`
     - 赛博涩谷漂移弯：`165 FPS` | `DrawCalls 117` | `Triangles 78,147`
     - 秋名山夜弯：`165 FPS` | `DrawCalls 86` | `Triangles 111,596`
   - **移动端 390×844（自动低画质稳帧档）**：
     - 赛博涩谷实机：`165 FPS` | `DrawCalls 151`
     - 布局防重叠校验：`overlapLeft = false`、`overlapRight = false`（速度表底边 `712px` < 触控区顶边 `730px`）
     - 触控响应与零报错复测（已实测通过）：修复 `setPointerCapture` 保护后，按下触控 `right` + `boost` 实测速度拉升至 `121 km/h`、氮气由 `1.00` 实时消耗至 `0.80`、帧率 `140 FPS`，**桌面端与移动端全程 0 console error / 0 uncaught exception**。

---

## 四、已知注意点与后续可扩展方向

- `public/models/c63-dtm.glb` 原始文件包内仍无单独许可声明文件（已在 `CREDITS.md` 保留原注记，对外公开分发前请按需核对）。
- 生产打包时 `three` 独立 chunk 为 `529.87 kB`（gzip `134.85 kB`），属于 Three.js 核心库常规体积，6 辆 `.glb` 模型均放在 `public/models/` 保持运行时按需懒加载。
- 自动化测试定位接口 `window.__AKINA__.jumpTo` / `setInput` 仅挂载于全局调试对象，不影响正常游玩；如需正式上线发布，可在 `src/main.js` 末尾加 `import.meta.env.DEV` 门控。

---

## 五、本地验收启动方式

在项目根目录 `d:\游戏测试\赛车` 运行：

```bash
# 方式 1：开发模式热更新（默认端口 5173）
npm run dev

# 方式 2：生产构建并预览（与最终验收一致）
npm run build
npm run preview
```

> 推荐玩法验收路径：
> 1. 车库依次切换 6 台车查看贴地与灯光效果；
> 2. 选「赛博涩谷环线」+「3 圈」+「限时刷圈 / 人机对战」体验明治通直道 → 涩谷红绿灯十字路口 → 长弧漂移蓄能 → 出弯 `EXIT TURBO` 爆发 → 地下隧道 → 原宿发卡回转；
> 3. 按 `WASD` 驾驶、`Space` 手刹起漂、`Shift` 氮气、`L` 关灯盲跑、`C` 切换 3 档视角（远/近/引擎盖）、`R` 一键重开、`F3` 开启性能监控。
