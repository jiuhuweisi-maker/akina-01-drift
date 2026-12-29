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
| **第 4 阶段** | `c20f440` | 生产构建（`vite preview`）桌面端 1280×720 与移动端 390×844 全量走查；真实按键一米不跳跑通整圈 1615m 闭环赛并验证结算/Ghost 复制弹窗/一键重开；修复移动端合成指针事件下 `setPointerCapture` 边界异常至 100% 零报错；沉淀全套改后对比图与交付文档 |
| **第 5 阶段（第二轮定向升级）** | `f120d20` | 彻底重写纯玩家主控双航向物理（消除一切自动拐弯与乒乓反弹）；重做全 6 车柔和低通音效（重点救回 Tesla Model 3）；升级双地图高低起伏、平滑可变路宽与多元主题地标分段；拧紧单圈玩法闭环（最佳走线引导、Apex 贴弯奖励、Boost Pads 加速带、紧咬 vs AI + 尾流/超车正反馈） |
| **第 6 阶段（第三轮体验与趣味升级）** | `e87c6de` | 重构轻盈跟手操控（转向角速度提轻至 2.1+ rad/s、新增「轻盈街机 / 硬核手动」模式）；全面重做手机端大尺寸键位与单拇指滑动转向；新增车库金币与 6 车 4 维改装升级系统（持久化 `localStorage`）；新增跑图突发事件（秋名山暴雨落雷劈中/避雷 + 赛博涩谷 4 处斑马线灭霸/凑企鹅 3D 模型过马路） |
| **第 7 阶段（第四轮物理晃动、真实 BGM 节拍与亲录强力 AI）** | `21e7ef0` | 引入二阶弹簧阻尼悬架物理晃动（Roll/Pitch/Heave + 路面微振）并增强轮胎咬地感；将用户上传的《Tokyo Drift》MP3（`127.0 BPM`, `offset 0.1323s`）接入为游戏 BGM 及卡拍漂移真实节拍时钟；升级氮气点火推背冲击与耗尽空槽完整声画反馈；拉强 3 档默认 AI（自带真实漂移蓄能与直道氮气火焰）并新增 `src/aiRecorder.js` 支持玩家亲自跑图录制 AI 对手数据在人机对战 1:1 回放 |
| **第 8 阶段（无人值守深度 QA 找 Bug 与录制体验打磨）** | *(本提交)* | 排查并修复 12 处真实 Bug 与细节（录制模式圈数误显 `REC 1/1`、录制期纯净赛道免事件干扰、冲线末帧接缝去抖、结算一键跳转挑战刚录 AI、车库单条槽位显示与精准删改、多台亲录 AI 错位防叠模、玩家与 AI 陡坡纵坡贴地角、节拍光门陡坡对齐、涩谷发车 2.2s 事件保护窗、`world.dispose()` 与 `events.js` GPU 资源回收、390×844 手机端全展开零溢出与紧凑顶栏、返回车库即刻复位镜头与清理残留 toast） |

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
> 3. 按 `WASD` 驾驶、`Space` 手刹起漂、`Shift` 氮气、`G` 开关走线引导、`L` 关灯盲跑、`C` 切换 3 档视角（远/近/引擎盖）、`R` 一键重开、`F3` 开启性能监控。

---

## 六、第二轮定向升级实测记录（手感 / 音效 / 多元路段 / 玩法闭环）

在保留既有画质、6 车贴地校准与闭环架构的前提下，围绕 4 个实测核心痛点完成针对性重构并在 `vite build` + `vite preview` 生产环境完成全量硬测：

### 1. 彻底根治「车自己乱转弯」（纯玩家主控双航向物理）
- **根因清除（`src/main.js`）**：彻底删除旧物理中的 `curveFollow`（按道路曲率自动打方向）、`-difference * alignRate`（强行自动回正掰车头）、`centrifugal`（无输入横向甩偏）、排水渠自动内拐与护栏硬弹飞逻辑。
- **新模型（`yaw + velHeading`）**：车头 `yaw` 100% 由玩家左右按键线性控制；正常行驶高抓地指哪走哪，按 `Space` 手刹或高速满舵入弯拉出可控 `15°–36°` 侧滑角，反打柔和控角，松手后 `velHeading` 平滑收敛至当前 `yaw`；护栏碰撞改为沿墙切线温和滑行（仅压平扎墙偏角、推离 `0.06m`），绝不发生乒乓球式弹飞或粘墙卡死。
- **实机硬测数据（已实测通过）**：
  - **秋名山直道松手零自转**：仅按 `KeyW` 行驶 `84.3m`（`125 → 164.7 km/h`），`startYaw = 0.02342 rad` → `endYaw = 0.02342 rad`，**`deltaYaw = 0.000001 rad`（真正零自转）**；
  - **赛博涩谷直道松手零自转**：仅按 `KeyW` 行驶 `68.9m`，`startYaw = 0.00944 rad` → `endYaw = 0.00944 rad`，**`deltaYaw = 0.000003 rad`**；
  - **起漂 → 松手回正 → 出弯涡轮爆发**：在 21.2m 宽十字广场无撞墙手刹起漂，实测最大侧滑角 **`29.08°`**，松手后侧滑角收敛至 **`0.00°`**，触发 **`EXIT TURBO`** 加速至 **`191.3 km/h`**（`hitWall: false, turboTriggered: true`）；
  - **护栏温和滑墙**：右墙边缘斜擦护栏行驶 `42.1m`，横向位置稳在 `4.94m ~ 6.00m`（`noPingPong: true`），绝不弹向对面车道、绝不卡死。

### 2. 全车音效重做与高频审计（重点救回 Tesla Model 3）
- **主总线保护（`src/audio.js`）**：总输出串接 **`3200 Hz` 暖声低通滤波器**（`masterWarmLpf`）+ 柔和压缩器，消除所有合成高频毛刺与破音。
- **Tesla Model 3（EV）**：砍掉原 `1040/2080Hz` 尖锐高频电音，改为双纯正弦波超轻柔磁浮微嗡（`68–178Hz` + `lowpass 220–430Hz`），并新增湿柏油路面滚动胎噪通道（`rollFilter 190–430Hz`），整体以柔和雨声、风噪与滚胎噪为主；
- **其余 5 台燃油车**：全面淘汰双 `sawtooth` 锯齿波，改为 `sine(0.5× 次低频) + triangle + triangle + sine` 搭配温和三阶软饱和、`+6.5dB @ 160Hz` 低频搁架增强与 `<= 920Hz` 低通滤波，并柔和化涡轮泄压阀（`980→420Hz`）与出弯推背音。
- **全 6 车极限工况（190 km/h + 氮气 + 漂移）实机节点审计结果（已实测通过）**：

| 车型 | 引擎类型 | 振荡器波形 | 目标滤波上限 | 主总线低通 | 最高主频 / 音量控制 |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **Tesla Model 3** | `ev` | `sine` + `sine`（零锯齿） | `evCutoff = 430 Hz` | `3200 Hz` | `evSub = 196 Hz`, `evVol = 0.11`（以雨/风/滚胎噪 `240Hz` 为主） |
| Toyota AE86 | `i4` | `sine, triangle, triangle, sine` | `engineCutoff = 908 Hz` | `3200 Hz` | `maxOsc = 292 Hz`（次低频浑厚排气） |
| Mazda RX-7 | `rotary` | `sine, triangle, triangle, sine` | `engineCutoff = 920 Hz` | `3200 Hz` | `maxOsc = 345 Hz`（柔和转子 + 暖泄压） |
| 2027 Nissan Z | `v6` | `sine, triangle, triangle, sine` | `engineCutoff = 866 Hz` | `3200 Hz` | `maxOsc = 269 Hz` |
| Maybach 57s | `v12` | `sine, triangle, triangle, sine` | `engineCutoff = 764 Hz` | `3200 Hz` | `maxOsc = 224 Hz`（厚重沉稳） |
| 2017 C63 DTM | `v8` | `sine, triangle, triangle, sine` | `engineCutoff = 861 Hz` | `3200 Hz` | `maxOsc = 260 Hz` |

### 3. 赛道多元分段、可变路宽与立体高低起伏（`src/track.js` / `src/world.js` / `src/textures.js`）
- **赛博涩谷（周长 `1949m`，高程 `-4.4m ~ +9.3m`，动态路宽 `13.0m ~ 21.2m`）**：
  - 区分 **明治通商业霓虹街** → **21.2m 超宽涩谷全向十字广场** → **+9.2m 首都高高架快速路**（贴合纵坡箱梁 + 混凝土 T 型桥墩 + 蓝青高架导光条 + `C1 首都高速 // SKYWAY` 蓝底龙门牌 + 退远楼群）→ **表参道 S 弯** → **宫益坂明亮现代地下隧道**（白瓷砖壁 + 冰蓝腰线 + 双排冷白荧光灯带）→ **原宿发卡回转** → **青山冲刺大道**。
- **秋名山（周长 `1656m`，高程 `-6.5m ~ +15.6m`，动态路宽 `11.8m ~ 14.4m`）**：
  - 区分 **山顶出发台** → **悬崖观景绝景弯**（撤除左侧挡土墙与密林彻底打开悬崖视野 + 远景雨夜山城灯海）→ **深林连续发卡区**（收窄至 11.8m + 密林合围 + 黑黄 `>>>` 箭头牌）→ **山谷红色钢桁架跨谷大桥** → **山腹暖橙隧道** → **宽阔回山爬坡冲刺弧**。
- **多元路段实机截图确认（全部肉眼检视无穿帮，保存于 `docs/screenshots/round2/`）**：

| 地图 | 分段地标 | 实时路宽 | 帧率 / DrawCalls | 实机截图 |
| :--- | :--- | :---: | :---: | :--- |
| 赛博涩谷 | 明治通商业霓虹街 | `15.2m` | `158 FPS / 320` | `docs/screenshots/round2/shibuya_01_commercial.png` |
| 赛博涩谷 | 涩谷全向十字广场 | `21.2m` | `160 FPS / 176` | `docs/screenshots/round2/shibuya_02_plaza.png` |
| 赛博涩谷 | 首都高高架快速路（+9.2m） | `13.0m` | `164 FPS / 116` | `docs/screenshots/round2/shibuya_03_elevated.png` |
| 赛博涩谷 | 宫益坂明亮地下隧道（-4.4m） | `13.8m` | `164 FPS / 137` | `docs/screenshots/round2/shibuya_04_bright_tunnel.png` |
| 赛博涩谷 | 紧咬 vs 2 AI 尾灯追逐 | `15.2m` | `162 FPS / 301` | `docs/screenshots/round2/shibuya_05_ai_chase.png` |
| 秋名山 | 悬崖观景绝景弯 | `13.8m` | `162 FPS / 102` | `docs/screenshots/round2/akina_01_overlook.png` |
| 秋名山 | 深林连续发卡区 | `11.8m` | `164 FPS / 109` | `docs/screenshots/round2/akina_02_forest_hairpin.png` |
| 秋名山 | 山谷红色钢桁架大桥 | `12.4m` | `165 FPS / 109` | `docs/screenshots/round2/akina_03_truss_bridge.png` |
| 秋名山 | 山腹暖橙隧道出口爬坡 | `13.7m` | `165 FPS / 93` | `docs/screenshots/round2/akina_04_tunnel_climb.png` |
| 车库外观 | Tesla Model 3 贴地与新选项确认 | — | — | `docs/screenshots/round2/model3_garage.png` |

### 4. 单圈玩法闭环拧紧与紧凑 vs AI 追逐
- **动态最佳走线 + 弯心 Apex + 加速带**：新增可随时用菜单按钮或 `G` 键开关的平滑渐变最佳走线（直道冷青 / 重刹暖琥珀 / 弯心青绿）；双地图各布设 5 处发光 **Apex 贴弯心**（实测触发 `PERFECT APEX // 贴弯心 +35% 氮气`、`apexHits = 1`、续满连击与漂移蓄能）与 4 处 **Boost Pads 路段加速带**（实测触发 `BOOST PAD // 路段加速 +20 KM/H`、`padHits = 1`）；HUD 右上小地图下方实时显示当前路段名称徽章。
- **紧凑 vs AI 追逐 + 尾流/超车正反馈**：重构 AI 发车同步起步与理想走线切弯，采用双向有界橡皮筋将缠斗区间稳固在视野内 `12m ~ 34m`（冲线前 130m 解除落后强拉确保公平夺冠）；实测 5 秒发车追逐中两台 AI 稳定保持在前方 **`15m ~ 33m`**（零掉队消失、零原地发呆），并支持后方 `5–26m` 触发 `SLIPSTREAM +15` 尾流吸气与干净超车 `OVERTAKE +500` 奖励提示。
- **报错审计**：第二轮全部自动化与截图走查期间 **`0 console error` / `0 uncaught exception`**。

---

## 七、第三轮升级实测记录（轻盈手感 / 手机滑动大键位 / 车库改装 / 突发事件）

围绕实测中提出的「手感偏重、手机端不好按、需要车辆升级系统与跑图突发事件」4 项需求完成落地，并在 `vite build` + `vite preview` 桌面端（1280×720）与移动端（390×844）全项实机硬测通过：

### 1. 轻盈跟手操控重构（PC + 手机双端好开，保持直道零自转）
- **核心优化（`src/main.js`）**：
  - 将满舵转向角速度由之前笨重的 `~1.05 rad/s` 大幅提轻至 **`2.13 rad/s`**（实测 160 km/h 满舵响应），转向阻尼提速至 `19.5 / 24.5`，点按立转、松手秒停；
  - 新增菜单可切换的 **「操控: 轻盈街机 / 硬核手动」** 档位（默认轻盈街机，手刹稳锁 `~28.6°` 黄金易控漂移角，反打极宽容；移动端叠加短按柔化曲线便于微调车道）；
  - **实测数据（已实测通过）**：`straightDeltaYaw = 0`（直道松手绝对零自转）、`highSpeedTurnRateRadPerSec = 2.13 rad/s`、`maxArcadeSlipDeg = 28.65°`。

### 2. 手机端触控大键位与单拇指滑动转向
- **全新排版（`index.html` / `src/style.css` / `src/main.js`）**：
  - 左下双大圆角转向键（`68×64px × 2`）装入统一 `#steerPad` 容器，支持**单拇指在左/右键之间直接滑动无缝切方向**；
  - 右下主排专注超大高频操作键 **`NITRO` (`72×62px`) + `DRIFT` (`82×68px`)**，将 `BRAKE / LIGHT / AUTO: ON` 收拢至右侧上方紧凑胶囊，触屏视口自动启用 `AUTO: ON`；
  - **移动端 390×844 实机校验（已实测通过）**：`overlapLeft = false`、`overlapRight = false`（速度表底 `698px` < 触控顶 `722px`）、左右大键中间透气间距 **`33px`**、突发事件横幅下移至 `top: 198px` 零遮挡 HUD；单拇指左按→右滑实测 `yaw: 0.064 → +0.869 → -0.825`（`turnedLeftThenRight = true`）。

### 3. 车子改装升级系统（`src/upgrades.js`）
- **完整成长闭环**：首次赠送 `500 CR` 启动改装金；完赛结算、漂移总分、Apex 贴弯（`+25 CR`）、加速带（`+15 CR`）、超车（`+35 CR`）、闪避落雷（`+55 CR`）、丝滑避让灭霸/凑企鹅（`+60~65 CR`）均赚取车库金币 `¥ CR`。
- **6 车独立 4 项 Lv.0→Lv.5 改装**：引擎动力（极速/加速）、轻量化操控（敏捷/抓地）、漂移套件（蓄能/出弯涡轮）、氮气系统（容量/续航/推力），持久化至 `localStorage` 并真实生效。
- **实测结果（已实测通过）**：初始 `500 CR` → 实机点击购买 AE86 引擎 Lv.1 + 操控 Lv.1 → 余额扣至 `140 CR`、四维属性条同步增长 → 刷新页面后 `persistedCredits = 140`、`engine = 1, handling = 1` 完整保留。

### 4. 跑图突发事件系统（`src/events.js` + `src/world.js` + `src/audio.js`）
- **秋名山 · 暴雨落雷**：每隔 `11–17s` 触发雷鸣预警，路面提前 `1.55s` 亮起青白电弧预警环与光柱，随后劈下随机锯齿 3D 分叉闪电 + 暖低通轰雷声；劈中触发短路失速 `1.25s` 与电弧火花，变道闪避触发 `THUNDER DODGE +55 CR / +25% 氮气`。
- **赛博涩谷 · 4 处斑马线「灭霸 / 凑企鹅」横穿马路**：
  - 从 `D:\游戏测试\抖音小站游戏` 只读导入 `minato-penguin.glb`（凑企鹅，1.04MB）与 `thanos.zip`（灭霸，1.2MB）至 `public/models/pedestrians/` 按需懒加载（不改动原目录；已在 `CREDITS.md` 补全 Thanos CC BY 4.0 署名）；
  - 使用 `SkeletonUtils.clone` 正确保留凑企鹅 `SkinnedMesh` 骨骼绑定并做夜视柔和补亮，确保双角色在雨夜斑马线上实体清晰、摇摆/踏步自然；
  - 实测惊险避让灭霸触发 `pedDodges = 1`、`runCredits = +65 CR`；撞上灭霸触发稳如泰山闷撞减速，撞上凑企鹅触发搞笑翻滚弹飞特效（不卡死）。
- **第三轮实机截图验收（全部肉眼检视通过，`0 console error / 0 uncaught`，`144–165 FPS`）**：

| 验收项目 | 实机截图 |
| :--- | :--- |
| 桌面端车库改装升级面板（AE86 升至 Lv.2/20） | `docs/screenshots/round3/garage_upgrades.png` |
| 秋名山 · 高能落雷预警光柱与缩圈环 | `docs/screenshots/round3/akina_lightning_warn.png` |
| 秋名山 · 3D 分叉闪电直劈赛道 | `docs/screenshots/round3/akina_lightning_strike.png` |
| 赛博涩谷 · 灭霸大步横穿商业街斑马线 | `docs/screenshots/round3/shibuya_crosswalk_thanos.png` |
| 赛博涩谷 · 凑企鹅摇摆横穿青山大道斑马线 | `docs/screenshots/round3/shibuya_crosswalk_penguin.png` |
| 移动端 390×844 车库改装竖屏排版 | `docs/screenshots/round3/mobile_menu_upgrades.png` |
| 移动端 390×844 单拇指滑动大键位与零遮挡预警 | `docs/screenshots/round3/mobile_play_controls.png` |

---

## 八、第四轮升级实测记录（悬架物理晃动 / 《Tokyo Drift》BGM 节拍 / 氮气反馈 / 强力与亲录 AI）

在 `vite build` + `vite preview` 生产环境完成全项实机硬测与截图肉眼核验：

### 1. 二阶弹簧悬架晃动模拟 + 轮胎咬地重量感（`src/main.js`）
- 日常抓地阻尼提至 `15.8`（收漂 `16.8`），消除浮滑冰面感；引入 120Hz 二阶弹簧-阻尼悬架（`suspRoll / suspPitch / suspHeave`）驱动车身侧倾、重刹点头、氮气坐尾抬头与路面颗粒/排水渠/桥缝微颠簸，并将适度重量惯性柔和传递给追尾镜头。
- **实测硬数据（已实测通过）**：直道零自转 `straightDeltaYaw = 0`、重刹点头 `brakePitch = -0.11`、急弯侧倾 `turnRoll = -0.17`、氮气点火抬头 `nitroPitch = +0.11`、路面悬架微振生效。

### 2. 氮气手感升级与耗尽后完整反馈（`src/main.js` / `src/audio.js` / `src/style.css`）
- **点火冲击**：按下氮气瞬间触发 `0.28s` 推背脉冲（`+34 km/h` 极速上限、`suspPitchVel` 抬头、FOV 拉远、`playNitroIgnite()` 增压吸气声；开启卡拍漂移时踩点点火同步触发 `PERFECT BEAT` 弹射）。
- **耗尽反馈**：烧干瞬间进入 `0.72s` 空槽防抽搐锁定，触发车头轻回落卸力、排气管吐出废气烟雾、`playNitroEmpty()` 断气泄压 + 双短低音提示，HUD 氮气条切入红闪抖动 `EMPTY · DRIFT!`；空槽时强按氮气键触发短提示音与红闪提醒。
- **实测结果（已实测通过）**：`boostingActive = true` → 烧干触发 `emptyTriggered = true`、`emptyCount = 1`、`hasEmptyClass = true`、`label = "EMPTY · DRIFT!"`。

### 3. 《Tokyo Drift》真实 BGM + `127 BPM` 卡拍漂移同步（`src/audio.js` + `public/audio/bgm-tokyo-drift.mp3`）
- 收入用户提供的 MP3（时长 `4:15`，经频谱起音分析实测精准 **`127.0 BPM`**，首拍相位 `0.1323s`），通过 `MediaElementAudioSourceNode + AnalyserNode` 实时驱动低频重鼓点脉冲，支持车库与 HUD 顶栏 `BGM ON/OFF` 独立切换。
- **实测结果（已实测通过）**：`bgmReadyState = 4 (HAVE_ENOUGH_DATA)`、`bpm = 127`、`beatOffset = 0.1323`、节拍条显示 `127 BPM · TOKYO DRIFT` 且实测踩点触发 `PERFECT BEAT // 卡拍弹射 +20`。

### 4. 强力 3 档默认 AI（真实开氮气）+ 玩家亲自录制 AI 数据（`src/aiRecorder.js` / `src/main.js`）
- **强力默认 AI**：新增 **新秀 / 老手 / 车神** 3 档难度；AI 内置氮气能量槽，弯道漂移蓄能 → 直道/追击果断点燃氮气喷射蓝白尾焰；实测车神档 AI 真实触发 `boosting = true` 并飙至 **`262 km/h`**。
- **玩家亲录 AI 闭环**：菜单模式选择 **「录制 AI」** 跑完 1 圈，系统以 `20Hz` 记录完整轨迹、漂移、刹车与氮气操作并持久化保存（支持按图存 3 条、导出/导入 JSON、一键清空）；切回 **「人机对战」** 勾选「亲录AI: 开」即以玩家亲录数据 1:1 复刻同款车型、走线与氮气火焰同台竞技。
- **实测结果（已实测通过）**：录制保存 `55` 帧（`savedHasBoostFrames = true`）→ 切回人机对战后场上出现 **`★亲录AE86`**（`recorded = true`）并真实复现 `recAiBoostReplayed = true`；全程 **`0 console error / 0 uncaught`**。

| 第四轮验收项目 | 实机截图 |
| :--- | :--- |
| `127 BPM · TOKYO DRIFT` 节拍条与 `BGM ON` | `docs/screenshots/round4/rhythm_127bpm_bgm.png` |
| 氮气点火推背 + `PERFECT BEAT` 卡拍弹射 | `docs/screenshots/round4/nitro_active.png` |
| 氮气烧干耗尽 `EMPTY · DRIFT!` 红闪反馈 | `docs/screenshots/round4/nitro_empty_feedback.png` |
| 录制 AI 模式 HUD（`● REC AI` + 氮气录制中） | `docs/screenshots/round4/ai_recording_hud.png` |
| 车库 3 档 AI 难度 / 亲录 AI 管理 / BGM 开关 | `docs/screenshots/round4/menu_ai_controls.png` |
| 人机对战亲录王牌 AI 上场同台飙车 | `docs/screenshots/round4/ai_recorded_vs_race.png` |

---

## 九、无人值守深度 QA 与 Bug 修复打磨记录

围绕「准备由玩家亲自录制 AI 数据 + 双端长期稳定流畅游玩」，完成了全代码库深度审计、12 项真实 Bug/细节修复与纯按键整圈录制压力 QA：

### 修复的 12 项 Bug 与体验细节
1. **录制 AI 圈数误显修复（`src/main.js`）**：`mode === 'record_ai'` 时左上角圈数徽章改为 `REC 1 / 1`（原误显 `LAP 1 / 3`）。
2. **录制期纯净赛道保护（`src/main.js` / `src/events.js`）**：录制 AI 期间自动屏蔽落雷与斑马线行人干扰，确保玩家专心录出干净高速的标准王牌圈。
3. **录制末帧跨圈接缝去抖（`src/main.js`）**：冲线瞬间若末帧里程已 wrap 回 `0` 附近则自动归一至 `trackLen - 0.05`，保证多圈循环回放丝滑零跳变。
4. **录制完赛一键挑战流（`index.html` / `src/main.js`）**：录制完赛结算页新增亮青主按钮 **「立即去人机对战挑战刚录制的 AI」**，并将下方分享按钮智能切为 **「导出亲录 AI (JSON)」**。
5. **车库亲录 AI 槽位可视化与单条删改（`index.html` / `src/style.css` / `src/main.js`）**：直接展示每条已录 AI 的车型与精确圈速（如 `★ 亲录AE86 · 00:35.84 [×]`），支持单条精准删除。
6. **多台亲录 AI 同场防叠模（`src/main.js`）**：为第 `i` 台亲录 AI 加入 `i * 0.38s` 错位起步，避免多条亲录 AI 重叠穿车。
7. **陡坡四轮贴地纵坡俯仰角（`src/main.js`）**：玩家车与 AI 车均叠加路面真实纵坡角 `asin(road.slope)`，在秋名山 `6.1%` 陡坡与涩谷 `4.6%` 高架引桥上四轮紧咬路面不翘头插地。
8. **节拍光门纵坡与动态路宽对齐（`src/world.js`）**：`createBeatGates` 按各点实时 `roadHalf` 和 `slope` 贴地对齐，消除坡道光门翘边。
9. **赛博涩谷 2.2s 发车事件保护窗 + 秋名山进隧道取消落雷（`src/events.js`）**：避免刚起步运镜期间秒刷灭霸，并杜绝落雷劈穿隧道顶。
10. **WebGL 资源回收防显存泄漏（`src/world.js` / `src/events.js`）**：`world.dispose()` 遍历回收场景几何体；`events.js` 行人标牌/底盘/占位体改为复用共享几何体与材质。
11. **移动端 390×844 菜单全展开防溢出 & 顶栏瘦身（`src/style.css` / `src/main.js`）**：移动端 `.menu-shell` 支持平滑滚动且排版紧凑到 `scrollHeight = 844 === clientHeight`，顶栏 `BGM` 按钮自动缩为 `♪BGM`（顶栏高 `42px` 零折行）。
12. **返回车库瞬间复位镜头与清残留提示 & 桌面端菜单不孤单折行（`src/main.js` / `src/style.css`）**：点击返回车库立即隐藏残留 toast、重置爱车居中近景镜头，桌面端 `.menu-panel` 拓宽至 `396px` 使「对手 + 3 档难度」整行对齐。

### 无人值守全链路压力 QA 实测结果（全部已实测通过）
- **高频切图 6 次（秋名山 ↔ 赛博涩谷）**：DrawCalls（`89–112`）与三角面数恒定无泄漏，帧率 `135–165 FPS`。
- **纯按键零作弊跑通秋名山 1656m 整圈「录制 AI」**：耗时 **`00:35.84`**，行驶 `1665m`，最高速 `238 km/h`，氮气喷射 `85` 拍，`stuckTicks = 0`，`REC 1 / 1` 显示正确，录制期 `lightningStrikes = 0` 纯净无干扰；冲线自动保存并点亮「立即去人机对战挑战刚录制的 AI」（`19,406 bytes` 完整 20Hz JSON，单条删除生效）。
- **一键挑战亲录 AI + 发车保护窗**：点击按钮一步直达 `mode = race`，`★亲录AE86` 与开氮气 `231 km/h` 的 `NISSAN Z` 同场竞速；涩谷发车 `t = 1.01s` 实测 `activePedEarly = null` 保护窗生效。
- **移动端 390×844 全展开验证**：展开全部人机+亲录槽位+车库改装后整屏完美容纳（`844/844px`），底部大键中间间距 `33px`，**全程 `0 console error / 0 uncaught`**。

| 无人值守 QA 实机确认图 | 文件路径 |
| :--- | :--- |
| 纯按键跑通整圈录制 AI 结算页（含一键挑战按钮） | `docs/screenshots/qa_polish/qa_rec_result.png` |
| 一键跳转秋名山人机对战（与刚录制的 `★亲录AE86` 并驾齐驱） | `docs/screenshots/qa_polish/qa_akina_slope_vs_rec_ai.png` |
| 车库亲录 AI 槽位标签与单删入口 | `docs/screenshots/qa_polish/qa_garage_rec_slots.png` |
| 移动端 390×844 展开完整人机 + 亲录 + 改装菜单 | `docs/screenshots/qa_polish/qa_mobile_race_menu.png` |
| 移动端 390×844 紧凑顶栏 + 与亲录 AI 吸尾流同屏 | `docs/screenshots/qa_polish/qa_mobile_play_hud.png` |


---

## Round 5.5：车头翘起根治 + 零卡顿电影级分叉落雷 + 进游戏即播 BGM

### 本轮核心修复与优化

1. **彻底根治加速 / 氮气 / 坡道时车头翘起（`src/main.js`）**
   - 原因排查：此前纵向悬架俯仰上限高达 `+0.11 rad`（6.3°）且氮气点火赋予 `+0.92 rad/s` 剧烈抬头冲量，导致整个 `playerCar.shell`（含车轮）翘头拉孤轮，前轮离地约 25cm。
   - 修复方案：
     - 氮气点火冲击 `suspPitchVel` 收紧为 `+0.08` 并叠加 `suspHeaveVel -= 0.14` 贴地压低感；耗尽回落收紧为 `-0.12`。
     - 纵向俯仰 `suspPitch` 严控在 **`[-0.022, +0.014] rad`**（抬头上限 `0.80°`、重刹点头 `1.25°`），横向侧倾收紧至 `±0.072 rad`，垂向微颠收紧至 `[-0.012, +0.022] m`。
     - 玩家车与 AI 车坡度角均改由**前后车轴 3.2m 跨距精确高差**计算（`Math.atan2(pFront.y - pRear.y, 3.2) * cos(yaw - heading)`），保证秋名山陡坡与赛博涩谷高架引桥四轮紧贴地面。

2. **零卡顿电影级写实分形落雷特效（`src/events.js`, `src/main.js`）**
   - 消除卡顿根因：彻底移除劈雷瞬间的动态 `TubeGeometry` 重建/销毁、动态 `PointLight` 切换与 DOM `flashFx` 重绘；改为**初始化一次性预构建 4 套合批分形闪电模板池**，并在启动时调用 `eventManager.warmUp(renderer, camera)` 预编译 Shader 与上传纹理至 GPU，确保连第 1 道闪电也零分配、零编译卡顿。
   - 写实视觉重构：
     - 5 级中点位移高频自然锯齿主干 + 8 条黄金角分布树状分支 + 毛细二级细须叉 + 6 条路面放射爬行电弧，采用**连续无缝双正交丝带 + 横向高斯羽化贴图 + 顶点色末端自然淡出**，彻底告别硬边灯管感与落点实心法阵圆盘感；
     - 配套高空雷云透光爆闪、落点炽白击穿核心、湿滑地面柔和反光池、自然三段回击频闪包络（首击强闪 → 瞬暗 → 二次回击抖动 → 余晖消散），并由 `renderer.toneMappingExposure` 驱动零开销环境曝光脉冲；
     - 落雷前预警砍掉旧版科幻粗圆柱，升级为 4 道高斯羽化跳动静电前兆弧 + 蓄电云闪 + 缩圈警示环。

3. **进游戏即播 BGM 与全程无缝续播（`src/audio.js`, `src/main.js`, `index.html`, `src/style.css`）**
   - 页面加载完毕即调用 `audio.bootEarlyBgm()` 预加载并尝试自动播放《Tokyo Drift》（`bgmReadyState: 4`）；若浏览器首次自动播放策略拦截，主菜单顶栏自动浮现轻巧可点胶囊 `♪ 点击任意处开启 BGM`，用户首次点击菜单/选车/按键即 0 延迟起播并自动隐藏提示。
   - 新增 `audio.setMenuAmbient(inMenu)`：主菜单与结算界面静音行驶引擎与路噪、保留车库柔和音量（`0.34`）播放 BGM；点火进入赛道平滑升至满燃音量（`0.46`）且**不重头切歌**；返回车库/完赛结算继续连贯播放不中断。

### 实机硬测数据（已实测通过 · `vite preview` 1280×720）

| 验收项目 | 实测结果 | 结论 |
| --- | --- | --- |
| 生产构建 `npm.cmd run build` | `17 modules transformed`，`1.08s` 零报错 | PASS |
| 页面控制台报错 | `0 error` | PASS |
| 全油门 + 氮气点火 232 帧（118→212 km/h） | `maxSuspPitch = +0.014 rad`（0.80°）、`minHeave = -0.0097m` | PASS（绝不翘头） |
| 秋名山陡坡 / 涩谷首都高高架引桥（172~199 km/h） | 斜侧近景四轮紧贴坡面平行贴合 | PASS |
| 连续 4 次劈雷 JS 触发耗时 | `0.1ms` / `0ms` / `0.1ms` / `0.1ms` | PASS（零分配） |
| 连续 4 次劈雷 510 帧逐帧耗时 | `avg = 6.06ms`（**165 FPS**）、`p95 = 6.3ms`、`max = 6.8ms` | PASS（绝对零卡顿） |
| 进游戏即播 BGM + 全程续播 | 首屏 `bgmReadyState = 4`，菜单首触即播（`1.80s`）→ 进赛道无缝续播（`3.39s`）→ 回车库不断（`11.38s`） | PASS |

### 本轮实拍证据截图

| 场景 | 截图路径 |
| --- | --- |
| 秋名山近距氮气爆发全油门贴地（144 km/h） | `docs/screenshots/round5_fix/car_nitro_flat.png` |
| 秋名山悬崖观景弯坡道斜侧四轮贴地（172 km/h） | `docs/screenshots/round5_fix/car_slope_flat.png` |
| 赛博涩谷首都高高架引桥上坡氮气贴地（199 km/h） | `docs/screenshots/round5_fix/car_shibuya_ramp_flat.png` |
| 秋名山新版静电前兆弧预警 | `docs/screenshots/round5_fix/lightning_warn_v2.png` |
| 秋名山新版电影级分叉闪电首击 + 雷云爆闪 + 湿滑路面反光 | `docs/screenshots/round5_fix/lightning_strike_v2.png` |
| 秋名山新版闪电三段回击频闪余电帧 | `docs/screenshots/round5_fix/lightning_strike_v2_alt.png` |


---

## Round 6：主界面彻底瘦身 + 果冻弹性动效 + 「车神」AI 绑定亲录跑圈基准

### 一、界面瘦身与分层重构（`index.html`, `src/style.css`, `src/main.js`）
- **主界面极简留白**：从原先左侧堆叠 8 排按钮彻底收拢为 4 块克制布局——顶栏（标题 + `★ 亲录 AI` / `⚙ 设置` 抽屉入口）、左下角（`AKINA 01` + 一行紧凑状态胶囊 + 车神基准状态副行 + 醒目「点火出发」大按钮）、右下角（简洁属性卡 + 一键果冻折叠/展开的 4 维车库改装区）、底部 6 车横向切换条。中央 3D 雨夜实车与黑白起跑格 100% 完整让出（桌面中央留白宽 `576px` × 高 `384px`；移动端上半屏留白 `387px` 整车完整入镜）。
- **低频功能收进独立弹簧抽屉**：
  - **快捷赛制浮条**（点击主屏状态胶囊从上方果冻弹开）：快速切换地图 / 模式 / 圈数 / 对手数量 / 难度。
  - **设置抽屉（`#settingsDrawer`）**：收拢高/低画质、减弱震动、操控风格（街机/手动）、BGM 开关、走线引导、车型机制、卡拍漂移、外部 Ghost 残影码导入与清除。
  - **亲录 AI 管理抽屉（`#recorderDrawer`）**：展示当前赛道亲录基准说明、一键发起 1 圈录制、所有已保存跑圈卡片（支持点击指定任意一条设为「车神」基准 + 单条删除）、导出 JSON、导入 JSON、清空当前地图。
  - 移动端（`<= 750px`）抽屉自动切换为顺手的底部圆角弹性 Bottom Sheet（`max-height: 78vh`，含安全区内边距）。
- **统一 GPU 果冻弹性过渡（仅 `transform` / `opacity`）**：
  - 统一使用 `--spring-jelly: cubic-bezier(0.34, 1.56, 0.64, 1)`、`@keyframes jellyPop` 与 `.jelly-btn` 按下微压扁（Squash `scale(1.035, 0.90)`）松开过冲回弹；
  - 覆盖设置/亲录抽屉展开收起、快捷赛制浮条、车库改装折叠、结算/暂停/复制弹窗、底部 6 车卡片、赛制与设置开关切换，以及点击「点火出发」时按钮果冻回弹 + 菜单四向弹性退场 + 3D 镜头阻尼弹簧推进切入赛道；自动尊重系统 `prefers-reduced-motion` 与内置减弱震动开关。

### 二、「车神」AI 直接绑定玩家亲录跑圈基准（`src/aiRecorder.js`, `src/main.js`）
- 新增 `getPreferredRecordedAi(mapId)` / `setPreferredRecordedAi(mapId, id)`：当选择「人机对战 → 车神 ★」时，直接读取玩家指定（或默认自动取本图最快单圈）的亲录跑圈作为核心基准。
- **贴合真人跑法、拒绝生硬橡皮筋**：主车神 AI 1:1 复刻亲录的走线偏移、弯前刹车点、漂移角、氮气点火时机与目标圈速；多台车神 AI（2/3 AI）优先读取多条不同亲录，若仅 1 条则对第 2/3 台做自然发车相位错位（`+0.36s / +0.62s`）、柔和横向路线呼吸偏移（`±1.25m` 夹在护栏安全内）与极微弱 pace 浮动（`0.988 / 0.976` ± `0.6%`）并配防贴身重叠侧移，避免叠成鬼影。
- **多圈平滑闭环**：`sampleRecordedAi` 补强跨起终点接缝（末帧 → 第 0 帧）连续插值，多圈衔接零跳变。
- **优雅回退与清晰提示**：若当前地图暂无亲录数据，自动回退高水平默认车神智能 AI，并在主屏副行与亲录抽屉中明确提示「当前无亲录数据，使用默认车神」。

### 三、实机自检结果（已实测通过）
- `npm.cmd run build`：`17 modules transformed`，耗时 `1.17s`，0 报错。
- 控制台报错：桌面端与移动端全流程 `0 error`。
- 桌面端 `1280×720`：中央无遮挡留白 `576px × 384px`，`overflowX = 0`，设置抽屉 11 个按钮均无溢出，3 AI 车神实跑 `156~165 FPS` 全部 `recorded = true` 且纵横向自然错位。
- 移动端 `390×844`：上半屏 3D 车身留白 `387px`，主界面 `stripBottom = 832 <= 844` 零滚动溢出；设置与亲录 Bottom Sheet 抽屉均完全在视口内零裁切。

### 四、本轮实拍证据截图
| 验收视图 | 路径 |
| --- | --- |
| 桌面端极简主界面（车身与起点 100% 完整无遮挡） | `docs/screenshots/ui_ace_upgrade/desktop_menu_clean.png` |
| 桌面端快捷赛制浮条 + 无亲录车神默认回退提示 | `docs/screenshots/ui_ace_upgrade/desktop_quick_ace_fallback.png` |
| 桌面端右侧车库改装折叠展开态 | `docs/screenshots/ui_ace_upgrade/desktop_garage_expanded.png` |
| 桌面端独立设置中心抽屉 | `docs/screenshots/ui_ace_upgrade/desktop_settings_drawer.png` |
| 桌面端独立亲录 AI 管理抽屉（含车神基准标识） | `docs/screenshots/ui_ace_upgrade/desktop_recorder_drawer.png` |
| 桌面端 3 AI 车神（亲录基准）发车实跑（自然错位防叠影） | `docs/screenshots/ui_ace_upgrade/desktop_ace_race.png` |
| 移动端 390×844 极简主界面（上半屏整车无遮挡 + 零溢出） | `docs/screenshots/ui_ace_upgrade/mobile_menu_clean.png` |
| 移动端 390×844 设置中心 Bottom Sheet 抽屉 | `docs/screenshots/ui_ace_upgrade/mobile_settings_drawer.png` |
| 移动端 390×844 亲录 AI 管理 Bottom Sheet 抽屉 | `docs/screenshots/ui_ace_upgrade/mobile_recorder_drawer.png` |


---

## Round 7：上线前全量排雷修复 + 通用网站发布包 + 抖音小站首次摸底

### 一、上线级 Bug 与隐患全量修复（9 项）
1. **子路径静态托管零 404（`vite.config.js`, `src/assetUrl.js`, `src/cars.js`, `src/world.js`, `src/events.js`, `src/audio.js`）**：配置 `base: './'`，将 15 处硬编码根路径 `/models/`、`/textures/`、`/audio/` 统一改由 `assetUrl()` 基于 `import.meta.env.BASE_URL` 解析，兼容根域名与任意子路径部署（如 GitHub Pages `/akina-01-drift/`）。
2. **移除国内易阻塞的 Google Fonts 外链 & 补齐内联 SVG Favicon（`index.html`, `src/style.css`）**：零外链离线秒开，彻底消灭 `/favicon.ico` 404。
3. **补全后台切换暂停 BGM 机制（`src/main.js`）**：接入 `document.addEventListener('visibilitychange')`，切标签页或手机锁屏自动静音暂停，回前台主菜单/结算自动恢复播放。
4. **WebGL 上下文丢失保护（`src/main.js`）**：监听 `webglcontextlost` / `webglcontextrestored`，防长时游玩或移动切回黑屏。
5. **修复切地图 GPU 纹理/材质内存泄漏（`src/world.js`）**：`world.dispose()` 改为同时释放当前地图局部创建的材质与程序化 `CanvasTexture`（跳过全局共享路面/墙面缓存贴图）。
6. **修复分享链接参数未同步菜单（`src/main.js`）**：打开 `?ghost=...&map=...&car=...` 时自动同步地图芯片、车辆芯片与对应实车加载。
7. **替换移动端易失效的 `window.prompt()` + 屏蔽输入框快捷键冲突（`index.html`, `src/style.css`, `src/main.js`）**：将 `#copyModal` 升级为复制/导入双模式果冻弹窗，支持多行粘贴亲录 JSON 与 Ghost 挑战码，并在输入框聚焦时屏蔽游戏快捷键。
8. **生产调试接口门控（`src/main.js`）**：`window.__AKINA__` 改为仅在 `import.meta.env.DEV` 或 URL 显式携带 `?debug=1` 时挂载。
9. **新增 GitHub Pages 自动部署工作流 & 清理 `.gitignore`（`.github/workflows/deploy-pages.yml`, `.gitignore`）**：合并推送至 `main` 即可一键触发 GitHub Pages 自动构建发布，同时忽略 `release/` 与未纳入版本的根目录 `Tokyo Drift.mp3`。

### 二、通用网站上线包与实机验收（已实测通过）
- **生产构建**：`npm.cmd run build`（18 modules，耗时 `1.44s`，0 报错）。
- **子路径模拟托管验收**（`http://127.0.0.1:4176/akina-01-drift/`）：
  - 裸 URL 访问：`hasDebugHook = false`、`externalFonts = 0`；
  - 分享参数 `?map=shibuya&car=rx7&debug=1`：地图、车型、4 轮与 BGM（`readyState = 4`）自动同步；
  - 连续切换 6 台车 + 3 次往返切地图 + 双模式导入弹窗 + 落雷与涩谷灭霸懒加载：**33 / 33 静态请求全部 200/206 OK（0 个 404），0 控制台报错，158 FPS**。
- **可直接上线网站压缩包**：`release/akina-01-drift-web.zip`（由 `dist/` 打包生成，根目录即 `index.html`，解压即可部署至任意静态主机/CDN/Pages）。

### 三、抖音小站首次摸底记录（只读副本检查，未改动主工程）
- CLI 登录与使用资格已核验通过（`douyin-interact-bridge-cli 1.3.1`，`access_granted: true`）。
- 准入结果：原版具备完整移动端触控，核心渲染为原生 Three.js，**放行 · Three.js 转换路线**；原版 `dist/` 总计 `39.8 MB`（< 50 MiB 硬限）。
- 首次 `check --json` 识别的 5 项必改项：锁定本地 `three@0.160.1`、`GLTFLoader`/`BufferGeometryUtils` 切 r160、Web Audio 实时合成离线渲染为 44.1 kHz MP3 + 播放器池（清零 `common.runtime-audio`）、拆出 `scenes/feed.js` 与 `scenes/detail.js` 接入 `dy` 首屏就绪/安全区/生命周期/云存档、可见 HTML UI 迁至离屏 Canvas + `OrthographicCamera` 叠层并移除文本输入。待用户确认转换后于独立目录实施。
