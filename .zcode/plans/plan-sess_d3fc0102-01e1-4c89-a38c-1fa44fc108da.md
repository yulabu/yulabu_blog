# 播放器面板推广到所有 banner（结构统一）

## Context

上一轮只把首页 banner 的右中嵌入了播放面板（`HomeHero → HeroPlayer`），另外 7 个使用 `PageFrame` 的页面仍然只有右下角迷你条。本轮按你的要求：**凡是用到 banner 的页面，都呈现「banner 右中内嵌完整面板」的同一形态**；播放器本身的样式一行不改（后续统一改样式时会一起重做）。

## 现状事实（已核对）

- 全站 banner 只有一个组件 `WelcomeBanner.vue`，`variant` 只选文案组；8 个页面用到：首页经 `HomeHero` 嵌套，其余 7 页由 `PageFrame` 默认插槽挂载（`client:visible`，≤768px 容器 `display:none`，永不水合、不下发 JS）。
- 面板高约 247px（歌单失败提示态约 272px）、宽 300px；360px 高的非首页 banner 上下各留约 56px，**装得下**。
- 非首页 banner 只有 360px 高：面板居中后下半部会叠在底部 140px 波浪带的上沿（面板 z4 > waves z3）。**波浪 DOM / CSS / 四层动画 / 首页折叠联动一行不动**，只是图层顺序上播放器在波浪之上。
- 非首页副标题最长 15 字（`archive` 第一句）× 42px + 4px 字距 ≈ 690px，居中后右缘在 **<1440px** 会撞到面板左缘（面板左缘 = 视口宽 − 348）。首页文案 ≤10 字、展开态字号封顶 32px，既有 1160px 断点仍然安全。

## 施工内容

1. **`src/components/home/WelcomeBanner.vue`**
   - 在 `.waves` 之后渲染 `<HeroPlayer :min-width="playerMinWidth" />`（z4，盖在波浪上；`.banner` 已是 `position: relative`，面板的 `top:50%` / `right:48px` 直接生效）。
   - 新增 prop `playerMinWidth`，默认 **1440**；首页由 `HomeHero` 传 **1160**。这样任何使用 banner 的页面自动带播放器。

2. **`src/components/home/HeroPlayer.vue`**
   - 新增 `minWidth` prop（默认 1440），`onMounted` 的取歌单守卫改用它（宽屏才请求，和「隐藏的 UI 不付请求」纪律一致）。
   - CSS 两档断点：默认 `≤1439px` 隐藏；带 `home-guard` 类（`minWidth ≤ 1160`）时只在 `≤1159px` 隐藏，保留首页既有行为。

3. **`src/components/home/HomeHero.vue`**
   - 删掉自己的 `<HeroPlayer />` 与 import（避免双面板），改为 `<WelcomeBanner variant="home" :player-min-width="1160" />`。首页视觉与行为不变。

4. **`src/components/common/MusicPlayer.vue`**（右下浮窗）
   - 把「哪些页面 / 多宽由 banner 接管」从路径白名单（`EXPAND_PATHS = ['/']` + `isWide`）改成**看真实 DOM**：`[data-banner-player]` 存在且有布局盒（`getClientRects()` 非空，天然包含 `display:none` 与断点差异）时，整根浮窗 `display:none`。
   - 刷新时机：`onMounted` / `astro:after-swap` / `resize`；移除 `expandRoute` / `EXPAND_PATHS` / `isWide` 镜像逻辑。
   - 保留：`transition:persist`、迷你条、点开浮窗/收起按钮、`isMobile` 变化时收回、歌单取数时机。404 没有 banner，自然保留迷你条。

5. **注释同步**（不改逻辑）：`Layout.astro` 的 persist 注释、`PlayerPanel.vue` 顶部「首页 banner」→「banner 内嵌形态」、`PageFrame.astro` 刊头注释。

## 行为结果

- **≥1440px**：所有 banner 页面（首页、归档、日记、关于、友链、专栏、专栏详情、文章页）banner 右中出现完整面板，右下迷你条隐藏；滚动过 banner 后面板随 banner 离屏（与首页既有取舍一致：播放不中断）。
- **首页 1160–1439px**：仍显示面板（既有行为，不动）。
- **非首页 <1440px、首页 <1160px**：面板隐藏，右下迷你条接管（原行为）。
- **≤768px**：banner 不渲染/不水合，迷你条照旧，不发歌单请求。
- **404**：无 banner，迷你条照旧。
- `Navbar` 玻璃底阈值不用改（非首页 banner 仍 360，首页仍 2/3）。

## 已知取舍（本轮不做）

- 非首页 360px banner 里，面板下半部会叠在波浪上沿；要让面板完全避开波浪需要加高非首页 banner，属于视觉改版，留到统一改样式时一起定。
- 非首页 <1440px 时不显示面板（长文案会压到面板下面），用迷你条兜底；如果你希望常见 1366 笔记本也能看到面板，那就得把文案区左移让位——同样属于后续版式改版。

## 明确不做

- 不改进/重排播放器样式；不动波浪 DOM/CSS/动画/折叠联动；不改 banner 高度、文案与居中版式；不部署、不推送、默认不提交。

## 验证

- `cd frontend/home && npm run build && npm run check && npm run check:layers` 三条全绿。
- standalone 生产构建 + 浏览器逐页实测：
  - 1440×900：/、/archive、/diary、/about、/friends、/columns、/columns/:id、/post/:id 面板右中、无迷你条、`/archive` 最长文案与面板 bounding rect 不重叠；/404 迷你条。
  - 1366×768：非首页回迷你条，首页仍有面板；1100：全部迷你条；390：迷你条、banner 不水合、无 `/api/music` 请求。
  - 面板播放/切歌/进度/音量可用；软导航后音频不断、面板显示当前曲目、控制台无新增结构性 hydration 告警；波浪动画与首页折叠 opacity 逻辑原样。