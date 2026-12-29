# 管理后台

博客管理后台前端（admin.yulabu.cn）：Vue 3 + Vite 8 + TypeScript，只保留浅色主题（纸白底 + 新芽绿），不依赖外网字体与图标服务。

## 技术栈

- Vue 3.5（Composition API + `<script setup>`）
- Vite 8 + TypeScript（`vue-tsc`）
- Vue Router 4（History 模式）
- Pinia（仅认证状态 `stores/auth.ts`）
- axios（统一封装在 `utils/http.ts`）
- md-editor-v3（Markdown 编辑器，`utils/mdEditorSetup.ts` 全局关闭原始 HTML 与 mermaid 渲染）
- ECharts（工作台趋势图与标签分布饼图）
- SortableJS（专栏内文章拖拽排序）
- 本地离线图标：`components/common/AppIcon.vue` + 入库的 `assets/icons.json`（由 `scripts/build-icons.mjs` 从 `@iconify-json/material-symbols` 抽取子集）；不引入 `@iconify/vue`，无外链字体、脚本或样式

## 功能

- 登录：管理员账号登录，支持显示/隐藏密码（含 Edge 原生双图标抑制）、提交中禁用防重复、浮动标签、内联错误提示、登录成功全屏扫幕加载转场与返回原目标页；背景为单张全幅 WebP 插画 + 右侧深苔绿毛玻璃幕墙（移动端转为底部上拉玻璃幕）
- 工作台：欢迎卡、今日新增 / 文章总数 / 已发布 / 回收站统计、最近 7/30 天文章与访问趋势图、标签分布饼图、最近文章、快捷操作
- 文章管理：全部 / 已发布 / 草稿 / 回收站标签页（与地址栏 `status` 同步）与搜索、分页；编辑器支持封面上传、摘要（≤128 字）、多标签（≤8 个，可现场新建）、作者、所属专栏、Markdown 正文与图片粘贴/上传；按状态分流保存草稿 / 发布 / 移至回收站 / 恢复为草稿 / 彻底删除；回收站内只读。编辑卡片右上角提供「导入文章图片」（弹出复用 `ImageImportQueue` 的批量上传队列，支持多图/多文件夹连续添加、拖拽递归展开、去重与格式过滤、分片上传带 `original_paths`、失败对账、手动「清空队列」及部分中断时保留队列并提供「先匹配已上传」）和「自动匹配文中图片」（解析标准 `![]()`、双链 `![[...]]`、HTML `<img>` 本地引用，跳过代码块、行内代码、HTML 注释及外链和 `/uploads/` 地址，按原文件名忽略扩展名匹配图片库，同名按相对路径消歧，成功项改写为标准 Markdown 并保留 alt/title）。全部上传成功后自动关闭弹窗，若正文已有待匹配本地引用则自动执行一次匹配并展示结果条（成功 / 未匹配 / 冲突，常驻「继续上传图片」并支持重新匹配、关闭，以及用于兜底排查的次要「去图片管理」新标签页链接）；回收站只读时禁用，匹配后正文按未保存改动处理
- 图片管理：作为兜底监视与清理库（不再放置日常导入面板）。网格展示缩略图、原文件名（老图显示「历史图片 #id」）、大小与像素、上传时间、引用类型与所属文章；支持全部 / 文章正文 / 封面 / 日记 / 未引用筛选（与地址栏 `type` 双向同步）、按原文件名搜索、分页、大图预览、复制图片地址与 Markdown 图片语法；未引用图片可单张或勾选后批量删除，被引用图片禁用删除并可跳转所属文章编辑页，删除冲突由后端引用保护兜底
- 标签管理：新建 / 编辑 / 删除，显示各标签文章数量
- 专栏管理：新建 / 编辑 / 删除、封面上传、排序与显示状态；专栏文章排序页可拖拽调整顺序（松手自动保存）、添加或移出文章
- 日记管理：日记列表分页；新建 / 编辑（内容 ≤3000 字、单图封面）/ 删除
- 友链管理：新建 / 编辑 / 删除、排序与显示状态；头像与背景图为外链 URL，可用「抓图」让后端抓取站点图片回填（背景图覆盖，头像仅空时填）
- 访问日志：时段/今日/历史累计 KPI 概览、7/30/90 天访问趋势图、热门文章 / 来源域名 / 设备与浏览器分布；支持按时间范围、排除爬虫、仅文章页、关键词搜索及点击下钻筛选，筛选条件与 URL query 同步；明细分页列表与仅超级管理员可执行的清空明细（保留历史归档总量，需确认）
- 系统设置：文章页评论区总开关（保存后立即生效）
- 备份管理：数据库备份列表与上传镜像统计、立即备份、导出完整包下载、删除备份
- 用户与权限：管理员列表、新建 / 编辑 / 删除管理员、当前登录者修改密码

## 目录结构

```
frontend/admin/
├── index.html
├── vite.config.ts              # 端口 5175，/api、/uploads 代理；@ → src
├── package.json
├── public/favicon.ico
├── scripts/
│   ├── build-icons.mjs         # 图标清单 → src/assets/icons.json
│   ├── check-ui-rules.mjs      # 零依赖 UI 规则检查
│   └── ui-rules-baseline.json  # UI 规则存量基线（只减不增）
└── src/
    ├── api/                    # 接口封装（admin/auth/backup/column/diary/friendLink/image/post/setting/tag/visit）
    ├── assets/
    │   ├── icons.json          # 本地图标子集（入库）
    │   ├── ico/ img/           # 登录页、工作台与默认头像等图片
    ├── components/
    │   ├── admin/
    │   │   ├── AdminButton.vue / AdminDataTable.vue / AdminHeader.vue
    │   │   ├── AdminImageUpload.vue / AdminLayout.vue / AdminModal.vue
    │   │   ├── AdminPageCard.vue / AdminSearchBar.vue / AdminSidebar.vue
    │   │   ├── AdminStatusBadge.vue / AdminTagMultiSelect.vue
    │   │   ├── DashboardTagPieChart.vue / DashboardTrendChart.vue
    │   │   ├── DashboardWelcomeCard.vue / ImageImportQueue.vue
    │   │   ├── forms/          # AdminForm / Field / Input / Select / Checkbox / Group / Row / MarkdownField
    │   │   └── data-table/     # 单元格：Actions / Text / Title
    │   └── common/             # AppIcon / BaseModal / MessageBox / Pagination / AdminTooltip
    ├── composables/            # useAdminList / useAsyncAction / useConfirmDelete / useMessageBox
    ├── router/index.ts         # 路由表与认证/角色守卫
    ├── stores/auth.ts          # Pinia 认证状态（token / admin）
    ├── types/api.ts            # 接口与业务类型
    ├── utils/
    │   ├── authStorage.ts      # 登录态 localStorage 读写（token / admin）
    │   ├── clipboard.ts        # 复制文本（Clipboard API + 兼容兜底）
    │   ├── cssToken.ts         # 读取运行时 CSS 令牌值（图表用）
    │   ├── date.ts             # 日期格式化
    │   ├── errorMessage.ts     # 统一读取错误对象 message 与兜底文案
    │   ├── http.ts             # axios 实例、令牌注入、ApiError 与 401 处理
    │   ├── imageFiles.ts       # 共享图片格式判断（扩展名白名单 / MIME）与跳过提示
    │   ├── imageImportQueue.ts # 导入队列纯逻辑（路径归一化、去重、拖拽目录递归、失败后已入库对账）
    │   ├── imageMeta.ts        # 图片展示、筛选与查询纯函数（名称兜底、Markdown、引用归属、筛选类型解析）
    │   ├── imageUpload.ts      # 上传分片与 original_paths 表单构造
    │   ├── importMarkdown.ts   # 正文图片引用解析与改写（自动匹配用）
    │   └── mdEditorSetup.ts    # md-editor-v3 全局安全配置
    ├── views/
    │   ├── LoginView.vue
    │   └── admin/              # AdminDashboard / AdminPostList / AdminPostEdit / AdminTagList
    │                           # AdminColumnList / AdminColumnEdit / AdminColumnPosts
    │                           # AdminDiaryList / AdminDiaryEdit / AdminFriendLinkList
    │                           # AdminImageList / AdminVisitLogList / AdminSettings
    │                           # AdminBackupList / AdminUserList
    ├── App.vue                 # router-view + MessageBox，无切页全屏遮罩
    ├── main.ts
    └── main.css                # 唯一设计令牌与全局基础样式
```

## 路由

| 路径 | 页面 | 权限 |
|------|------|------|
| `/login` | 登录页 | 公开 |
| `/` | 重定向 `/admin` | — |
| `/admin` | 后台外壳（重定向 `/admin/dashboard`） | 需登录 |
| `/admin/dashboard` | 工作台 | 需登录 |
| `/admin/posts` | 文章列表 | 需登录 |
| `/admin/posts/new` | 新建文章 | 需登录 |
| `/admin/posts/:id/edit` | 编辑文章 | 需登录 |
| `/admin/tags` | 标签管理 | 需登录 |
| `/admin/columns` | 专栏列表 | 需登录 |
| `/admin/columns/new` | 新建专栏 | 需登录 |
| `/admin/columns/:id/edit` | 编辑专栏 | 需登录 |
| `/admin/columns/:id/posts` | 专栏文章排序 | 需登录 |
| `/admin/diaries` | 日记列表 | 需登录 |
| `/admin/diaries/new` | 写日记 | 需登录 |
| `/admin/diaries/:id/edit` | 编辑日记 | 需登录 |
| `/admin/images` | 图片管理 | 需登录 |
| `/admin/friendlinks` | 友链管理 | 需登录 |
| `/admin/visits` | 访问日志 | 需登录 |
| `/admin/users` | 用户与权限 | 仅超级管理员（`requiresSuper`） |
| `/admin/settings` | 系统设置 | 仅超级管理员（`requiresSuper`） |
| `/admin/backups` | 备份管理 | 仅超级管理员（`requiresSuper`） |
| 其它路径 | 重定向 `/admin` | — |

未登录访问受保护路由会跳转 `/login?redirect=<原路径>`；普通管理员访问仅超级管理员路由会被重定向到工作台并弹出警告提示，侧栏也会隐藏系统组的三项菜单。权限的最终校验始终在后端 `requireSuper`，前端只负责可见性与引导。

## 开发与构建

要求 Node.js `^22.18.0 || >=24.12.0`，后端已启动并监听 `http://localhost:3000`。

```bash
cd frontend/admin
npm install
npm run dev          # 开发服务器，默认端口 5175，/api 与 /uploads 代理到 VITE_API_TARGET
npm run build        # 并行执行类型检查 + UI 规则检查 + Vite 生产构建（任一失败即构建失败）
npm run build-only   # 仅 Vite 生产构建
npm run type-check   # 仅 vue-tsc 类型检查
npm run check:ui     # 单独运行 UI 规则检查（零依赖、不连库、不占端口）
npm run icons        # 按 scripts/build-icons.mjs 清单重新生成 src/assets/icons.json
npm run preview      # 预览生产包
```

环境变量见 `.env.example` / `.env.development`：`VITE_API_BASE_URL`（默认 `/api`）、`VITE_API_TARGET`（开发代理目标，默认 `http://localhost:3000`）。

图标变更流程：在 `scripts/build-icons.mjs` 的 `ICONS` 清单中增删图标名 → 运行 `npm run icons` → 提交更新后的 `src/assets/icons.json`。脚本只抽取 24×24 图标、解析别名，清单里有找不到的图标会直接报错。

## 认证与角色

- 登录调用 `POST /api/auth/login`，返回 `{ token, admin }`（`admin.role` 为 `admin` 或 `super`）。`stores/auth.ts` 经 `utils/authStorage.ts` 将 `token` 与 `admin` 写入 `localStorage`；路由守卫与 `App.vue` 启动时调用 `hydrate()`。
- `utils/http.ts` 的 axios 实例自动附加 `Authorization: Bearer <token>`；错误统一抛出 `ApiError`（含 `status`、`data` 与服务端 `message`），优先展示后端文案，兼容下载接口的 blob / 字符串 JSON 错误体；超时、断网与 5xx 转为中文提示。
- 401 处理：登录接口带 `skipAuthRedirect`，登录页直接展示服务端文案、不跳转不刷新；其它接口 401 时清除 `token` / `admin` 并跳转 `/login?redirect=<当前路径+查询>`（已在登录页或并发 401 不重复跳转）。
- 路由守卫：`requiresAuth` 未登录 → `/login?redirect=<fullPath>`；访问 `requiresSuper` 路由时若已登录但本地缓存的管理员资料缺少 `role`，先 `refreshProfile()` 拉取最新资料再判断，仍非 super → 警告轻提示 + `/admin/dashboard`（replace）。`isSuper` 仅当 `admin.role === 'super'` 时为真，缺省或未知角色按普通管理员处理。
- 登录成功后以 `replace` 跳回 `redirect` 指定的站内后台路径（仅接受 `/admin` 开头，缺失或不合法时进入 `/admin/dashboard`）。

## 图片上传

- 统一入口：`api/image.ts` 的 `uploadImages({ files, originalPaths, onProgress })` → `POST /api/images/upload`，`FormData` 字段名 `images`，可选 `original_paths`（与文件一一对应的相对文件夹路径数组的 JSON 字符串，随每个分片携带；仅 `ImageImportQueue` 导入队列传入）；返回 `{ images: [{ image_id, url, thumb_url }] }`（保持既有上传响应形状）。
- 扩展名白名单：只接受 `jpg / jpeg / png / webp`（不区分大小写）。服务端 `middleware/imageUpload.js` 在写入临时目录前按扩展名过滤并拒绝非法文件（400「只支持上传 jpg/jpeg/png/webp 图片」），落盘后仍由 sharp 按真实格式解码校验；前端共享 `utils/imageFiles.ts`（扩展名白名单，存在 MIME 时校验为 `image/*`）在发请求前跳过非图片并提示忽略数量与类型，封面上传（`AdminImageUpload`）、编辑器上传/粘贴（`AdminMarkdownField` 与文章编辑页）及文章编辑页批量导入弹窗（`ImageImportQueue`）统一使用。
- 原始元数据：上传时记录 `original_name`（原始文件名，含扩展名，取上传文件的 basename，中文等非 ASCII 按 UTF-8 保存）与 `original_path`（相对文件夹路径，不含文件名；普通单张/批量上传为空，文章编辑页批量导入弹窗经 `original_paths` 提交，DTO 要求数组长度与本次文件数一致、剥离控制字符、单项 ≤512 字）。二列只用于展示与匹配，不参与磁盘读写；老图片为空，显示为「历史图片 #id」。存储仍使用随机 `.webp` 文件名（`uploads/YYYY/MM/<随机>.webp` 与 `.thumb.webp`）。
- 限制与分片：单张 ≤25MB；按「≤10 张且 ≤8MB」分片串行上传（单个超大文件独占一片），超时 120s，多片时通过回调汇报进度；`utils/imageUpload.ts` 负责分片与表单构造。任一请求失败即中断，已上传成功的图片留在图片库；失败分片里已按顺序落库的图片会通过一次列表对账（`utils/imageImportQueue.ts` 的 `reconcileLandedQueueItems`）从队列移除，避免重复上传，其余未完成项保留供重试；全部上传成功后清空队列并收起弹窗，中断时保留弹窗与队列（关闭弹窗也会保留，仅全成功或点击「清空队列」时清空），若已有图片落库则在页脚提供「先匹配已上传」。
- 正文粘贴/上传图片、文章/专栏/日记封面与文章编辑页批量导入都走上述接口；`AdminImageUpload` 与 `AdminMarkdownField` 均支持 `disabled` / `readonly`，两者都阻止编辑、上传与移除。
- 图片管理与匹配接口：`api/image.ts` 的 `getAdminImages(page, limit, type, q)` / `getAdminImage(id)` / `deleteAdminImage(id)` / `deleteAdminImagesBatch(ids)` 分别对应 `GET /api/admin/images`（按引用类型与分页筛选）、`GET /api/admin/images/:id`、`DELETE /api/admin/images/:id`、`DELETE /api/admin/images/batch`；列表 `q` 只按 `original_name` 模糊搜索。`matchImages(paths)` 对应 `POST /api/admin/images/match`，文章编辑页「自动匹配文中图片」把解析出的本地路径按顺序提交，按返回的输入下标改写正文并在结果条展示成功、未匹配、冲突项。
- 只读审计：`cd server && node scripts/audit-uploads.js` 对照上传目录与 `image` 表输出分类报告（异常布局或后缀文件、历史遗留目录、磁盘有但库无记录、库有但磁盘缺原图/缩略图、`.tmp` 残留），不删除或移动文件、不写数据库；后端脚本清单见 `server/README.md`。
- 友链头像与背景图是外链 URL，不进入本站图片系统；「抓图」调用 `PUT /api/admin/friendlinks/:id/preview` 由后端抓取站点 `og:image` / favicon 回填。

## 视觉与兜底规则

### 视觉规则（`npm run check:ui` 把守）

- 设计令牌唯一出处是 `src/main.css`：只保留浅色一套，包含品牌色、语义色、面与线、阴影、圆角、间距、字号与焦点环；全局系统中文界面字体（`--font-sans`）与等宽字体（`--font-mono`）也在其中定义。颜色、字面量字体栈、圆角与阴影必须走令牌；间距（`--space-*`）与字号（`--font-size-*`）令牌供新组件使用，历史页面不强制替换间距/字号字面量。
- 除 `src/main.css` 外的 `.vue` / `.ts` / `.js` / `.css` 与 `index.html` 不允许写死颜色（十六进制、`rgb/rgba/hsl/hsla` 字面量、CSS 具名颜色）；颜色一律用令牌（含 `rgba(var(--color-*-rgb), alpha)` 派生）。
- 不允许字面量字体栈，也不允许组件 CSS 里的 `font:` 简写声明；只允许 `font-family: var(--font-*)` 令牌（如等宽文本的 `var(--font-mono)`），全局字体由 `src/main.css` 的 `--font-sans` 提供。
- 不允许外链字体、脚本、样式资源（CSS `url()` / `@import`、HTML `<link>` / `<script>`、动态 `src` / `href` 赋值）。
- 不允许 `@iconify/vue`（含 `package.json` 依赖）或 `iconify.design` 运行时图标；图标用本地 `AppIcon`，新增图标走 `scripts/build-icons.mjs` 清单 + `npm run icons`。源码中字面量 `material-symbols:<name>` 必须都能在 `src/assets/icons.json` 的 icons / aliases 中解析到。
- 存量违规记入 `scripts/ui-rules-baseline.json`（按文件 → 规则 → 数量），只许减少不许增加；新增违规或超出基线会令 `check:ui` 与 `build` 失败并打印修复指引。`npm run check:ui -- --update-baseline` 只允许收紧/减少基线（任何文件或规则的计数增加都会被拒绝并退出非 0），不能把新增违规写进基线；仅在基线文件缺失时允许首次生成。
- 当前基线剩余：`src/components/admin/DashboardTagPieChart.vue` 的 10 处图表扩展色板（ECharts 语义配色，暂不令牌化）；登录页写死颜色已清零。

### 公共组件与兜底规则

- `AdminPageCard`：统一页面卡片与加载 / 空 / 失败三态；失败态展示错误文案与重试按钮（触发 `retry` 事件），支持 `loading`、`error`、`empty` 插槽与标题、搜索、操作区插槽。
- `AdminDataTable`：窄屏横向滚动容器、浅色表头与行悬停；单元格通过插槽渲染，另有 `Actions` / `Text` / `Title` 单元格组件。
- `AdminButton`：`primary` / `secondary` / `text` / `danger` 四种样式；`loading` 时禁用并显示转圈，提交型动作配合 `useAsyncAction` 防重复触发。
- `BaseModal` / `AdminModal`：打开后焦点进入弹窗、Tab 焦点循环、Esc 只关最上层、遮罩关闭、关闭后恢复焦点；多弹窗共享打开栈并计数锁定页面滚动，全部关闭才解锁。
- 表单组件：`AdminFormField` 统一标签、必填星号、提示与错误文案；`AdminFormInput` 支持 `disabled` / `readonly` / `maxlength`；上传与 Markdown 编辑器真实响应 `disabled` / `readonly`（均阻止编辑、上传与移除）。
- `http`：统一的 `ApiError` 与 401 清理/跳转，见「认证与角色」；登录态 localStorage 键（`token` / `admin`）读写统一走 `utils/authStorage.ts`。
- `useMessageBox`：`toast` 是独立队列，支持 success / error / warning / info 四种样式并自动消失，与对话框相互独立、不会顶掉对话框；`confirm` / `alert` 共用一个对话框槽位，新的 confirm / alert 会替换旧对话框并让旧 confirm 立即 resolve(false)（不悬空）；`confirm` 在确定、取消、遮罩、Esc 及被新弹窗替换时都会返回布尔值，不留悬空 Promise。
- `useAdminList`：提供 `items / loading / page / totalPages / error / fetch / refresh`；递增请求序号丢弃过期响应与错误，同一事件循环内的重复调用合并为一次请求；失败保留可读错误供卡片展示（标签 / 友链 / 专栏 / 日记 / 图片 / 访问日志 / 用户列表已接入 `AdminPageCard` 的 `error` / `retry`），同时兼容尚未接入的页面弹出错误轻提示（备份管理）。
- `useAsyncAction`：内置 loading 互斥防止重复提交，捕获异常转为轻提示；`useConfirmDelete` 封装确认框与删除动作。
- `App.vue` 不提供切页全屏遮罩，页面加载由页面/卡片自身状态展示；登录页直接显示表单，不预加载图片。
- 登录页采用全幅插画（`login_bg.webp`）+ 右侧深苔绿毛玻璃幕墙（配轻量 Canvas 光尘、慢呼吸与阻尼鼠标视差、流动光晕、2 颗边缘小玻璃方片，以及 `prefers-reduced-motion` 自动降级）；登录成功幕墙向左横扫铺满全屏（手机端自下向上）并展示加载环；密码显隐、提交禁用与内联错误提示齐全。
- 角色菜单与路由拦截只是体验收敛，接口权限以后端为准。
- 上述底座机制已落在公共组件与工具层，各列表与编辑页按这套组件与三态约定组织；工作台沿用自有卡片与图表组件。

## 部署注意事项

- 后台前端构建：`cd frontend/admin && npm install && npm run build`，将 `dist/` 发布到 `admin.yulabu.cn`。后台功能依赖的后端改动按根 `AGENTS.md` 与 `server/README.md` 部署：图片管理所需的 `image.original_name` / `image.original_path` 由后端启动时结构同步幂等补齐，无需回填；后端有改动时重启 `blog-server`。
- 构建门槛已包含类型检查、UI 规则检查与 Vite 构建，任何一项失败都不会产出可发布的包。
- 生产环境前端默认以同源 `/api` 访问后端，由 Nginx 反代到 `127.0.0.1:3000`；无需在后台产物中配置外链域名。
