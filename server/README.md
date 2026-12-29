# Yulabu Blog 后端

博客后端服务：Express 5 + Sequelize 6（MySQL 协议，生产跑 MariaDB），部署在 Nginx 之后，监听 `127.0.0.1:3000`，同时服务博客前台（Astro SSR 回源）与管理后台。

提供：文章（草稿 / 发布 / 回收站、多标签）、关键词搜索（标题 / 摘要 / 正文）、标签、专栏（专栏内排序与上下篇）、日记、友链（外链图片 + 一键抓 OG）、图片上传与图片库、访问统计、站点设置、备份管理、管理员账号与 JWT 登录。

本文件是后端的**开发入口**：先看「快速开始」和「目录结构」把项目跑起来，再按「架构约定」改代码；生产部署命令与踩坑清单在仓库根 [AGENTS.md](../AGENTS.md) 与 [deploy/](../deploy/)。

## 技术栈

| 类别 | 技术 |
|---|---|
| 运行时 | Node.js 22 / 24 LTS（生产 **22.23.4**；Node ≥ 22.23.4，含 eMudhra G3 根移除；前端包用 `engines` 声明，后端请用同一版本） |
| 框架 | Express 5（识别 async 抛错，控制器无需 try-catch） |
| 数据库 | MySQL 协议：生产 MariaDB 10.11，本地 MySQL / MariaDB 均可 |
| ORM | Sequelize 6（`timestamps` + `underscored`，时区固定 +08:00） |
| 认证 | JWT（jsonwebtoken + bcrypt） |
| 图片 | multer（流式落盘）+ sharp（webp 转码 / 缩略图） |
| 限流 | express-rate-limit 8.x（`trust proxy` 已设 `loopback`） |
| 模块别名 | module-alias（`@config` / `@services` … 见 package.json 的 `_moduleAliases`） |

> **生产运行基线（2026-10）**：Node 必须 ≥ 22.23.4（移除 eMudhra `emSign ECC Root CA - G3`，不要降级）；系统 CA 已禁用 `emSign_ECC_Root_CA_-_G3` 与 `Comodo_AAA_Services_root`，每次 `apt upgrade` 升级 `ca-certificates` 后按根 [README.md](../README.md#生产部署) 复查；只重启应用用 `pm2 restart blog-server blog-web`，需要重启 PM2 服务/systemd 托管时用 `systemctl restart pm2-root`；**不要用 `pm2 update`**（实测会卡住并停应用）。

## 快速开始

### 1. 环境要求

- Node.js 22.23.4+ 或 24 LTS（生产 22.23.4；不要用奇数版，peer 依赖解析会出问题）
- 一个可连的 MySQL / MariaDB，库的字符集用 utf8mb4

### 2. 安装依赖

```bash
cd server
npm install
```

### 3. 配置环境变量

```bash
cp .env_example .env
```

常用变量（完整清单与注释见 `.env_example`）：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DB_NAME` / `DB_USER` | — | **必填** |
| `DB_PASSWORD` | 空 | 允许空密码（本机 MariaDB root 走 unix_socket 时就是空的） |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | |
| `JWT_SECRET` | — | **必填** |
| `JWT_EXPIRES_IN` | `7d` | 签发与验签共用 `config/auth.js` |
| `PORT` | `3000` | |
| `UPLOAD_DIR` | 仓库根 `uploads/` | 生产为 `/var/www/yulabu_blog/uploads` |
| `UPLOAD_MAX_SIZE` | 25 MB | 单张图片上限 |
| `UPLOAD_MAX_TOTAL_SIZE` | 100 MB | 单次请求总量；经 nginx 的请求先受 `client_max_body_size 30m` 限制 |
| `UPLOAD_MAX_FILES` | 50 | 单次张数护栏（前端已分片上传） |
| `THUMB_WIDTH` / `IMAGE_QUALITY` | `400` / `85` | 缩略图宽（高按比例）、webp 质量 |
| `BACKUP_DIR` / `BACKUP_KEEP` | 仓库根 `backups/` / `30` | 备份目录与 dump 保留份数 |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_PASSWORD` | `yulabu` / `yulabu123` | 仅 `node seed.js` 使用 |

必填项（`DB_NAME` / `DB_USER` / `JWT_SECRET`）缺失时**启动即失败**并写明缺哪个——配置缺失不再伪装成「登录 500、其它接口 401」。所有变量只由 `config/env.js` 读取，详见「配置（config/）」。

### 4. 建库

```sql
CREATE DATABASE blog CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 5. 启动

```bash
npm run dev     # nodemon 热重载
npm start       # 直接跑 app.js（生产由 PM2 守护）
```

启动顺序：`sequelize.sync()` 建表 → `scripts/sync-schema.js` 补齐 sync 不做的 ALTER → `startJobs()` 起定时任务 → **最后才 `app.listen()`**（端口开着 = 服务可用）。任一步失败都会记 `[err]`（含堆栈）并 `exit(1)`，交 PM2 按退避策略重启——不会再出现「端口开着但接口全 503」的半死状态。健康检查：`curl localhost:3000/` 返回 `Hello, Blog Backend!`。

### 6. 创建管理员

```bash
node seed.js
```

## 目录结构

```
server/
├── app.js                  # 进程入口：组装管道 → 路由 → 同步表结构 → 启动定时任务
├── seed.js                 # 创建初始管理员
├── .env / .env_example     # 环境变量（.env 不提交）
├── config/                 # 外部输入边界：环境配置（env 派生）+ 站点设置契约
├── errors/                 # 共享内核：AppError、错误响应形状、第三方错误翻译表
├── utils/                  # 共享内核：纯函数（无 I/O / DB / 副作用）
├── models/                 # 表定义与关联（sequelize.define）
├── dto/                    # 入参：白名单提取 + 校验，非法输入抛 AppError
├── vo/                     # 出参：组装成前端契约形状（命名以各文件为准，见「请求生命周期」）
├── services/               # 领域能力：碰 I/O/DB、被 ≥2 个调用方共用、不认识 req/res
├── jobs/                   # 定时任务：进程内调度、批量、幂等自愈
├── middleware/             # 管道层：鉴权、限流、上传解析、404、错误出口
├── controllers/            # 业务编排：dto → service/model → vo（只有这层认 req/res）
├── routes/                 # 路由挂载（含写操作的 auth）
└── scripts/                # 人触发的入口：护栏 / CLI 壳 / 幂等迁移
```

各目录的详细职责、允许的依赖方向与「新文件放哪儿」的判据见下一节。上传目录默认是**仓库根**的 `uploads/`（`server/` 的同级，git 已忽略），生产用 `UPLOAD_DIR` 指向 `/var/www/yulabu_blog/uploads`。

### 数据表

13 张表，全部由 `sequelize.sync()` 建。**结构出处**：列 / 索引 / 外键都由模型声明（`models/*.js` 的 `indexes`、`models/index.js` 的关联）——`sync()` 建表时内联外键，并对**已存在**的表补齐「模型声明了但库里没有」的索引；它**不补列、不追加 ENUM 值**，这两类漂移归 `scripts/sync-schema.js`。**外键只在建表那一刻生成**，老库缺的关联外键用 `scripts/reconcile-schema.js` 补齐（幂等，默认 dry-run）；老库/开发机可能还带一批无模型的遗留表（各环境不是同一批），实测基线与对账结果见 [deploy/schema.md](../deploy/schema.md)。

| 表 | 说明 |
|---|---|
| `post` | 文章。`post_status` = `published` / `draft` / `trash`；`post_cover` 是封面 URL 的真相源，`cover_image_id` 是保存时派生的引用指针；`post_category_id` 是旧单分类遗留列（保留不删、新代码不读写） |
| `Tag` | 标签。库里真实表名就是首字母大写的 `Tag`（历史原因，别改名） |
| `post_tag` | 文章-标签关联（多对多）；`(post_id, tag_id)` 联合唯一，标签 id 建索引；一篇最多 8 个标签 |
| `blog_column` · `column_post` | 专栏与「专栏-文章」关联；`column_post.post_id` 唯一，一篇文章只属于一个专栏，专栏内顺序看 `sort_order` |
| `diary` | 日记。`images` 是单图契约（≤1 张，与 `cover_image_id` 一一对应） |
| `friend_link` | 友链。`avatar` / `preview_image` 只存外链，不进图片系统 |
| `image` | 图片元数据（`storage_path` / `thumb_path` / `original_name` / `original_path` / `file_size` / `width` / `height` / `orphan_since`），**不含引用语义**；`original_name` / `original_path` 可空、老图为 NULL、不回填，新上传自动写入 |
| `post_image` | 文章正文图关联（1:N），与各 `*_image_id` 列同为图片引用来源 |
| `admin` | 管理员账号（bcrypt 哈希） |
| `visit_log` · `daily_stat` | 访问明细（保留 90 个完整自然日）/ 每日聚合（永久保留） |
| `setting` | 站点设置 key/value，键定义在 `config/settings.js` |

## 架构约定

### 请求生命周期

```
HTTP 请求
  └─ express（app.js 的挂载顺序即语义）
       cors → express.json({limit:'2mb'}) → 空 body 补丁（还原 Express 4 的 req.body 契约）
       → 路由限流（登录 5/15min、公开 60/min、后台与图片 120/min、/uploads 静态 120/min；
         公开桶对 **127.0.0.1 / ::1** 放行——blog-web 的 SSR 回源自本机，一次文章页渲染要打 4 个
         公开接口，不给它单独开口就会把访客的正常浏览挤成 429。访客经 nginx 带 XFF 按真实 IP 分桶，不受影响）
       → 路由匹配（未命中 → notFound：JSON 404）
       → auth（/api/admin/* 整前缀；文章与标签的写操作单挂）
       → multer（仅上传路由：先按扩展名白名单 jpg/jpeg/png/webp 过滤，再流式落到 UPLOAD_DIR/.tmp）
       → controller → dto 校验 → service / model → vo 组装 → res.json

任何一层 throw
  └─ errorHandler 统一兜底（唯一出口，形状 { message }）→ 5xx 记 stderr
```

对接的三个契约：

- **成功响应**：**写操作一律 `{ id?, message }`**——对具体资源操作时带 `id`；**批量 → `{ count, message }`**；读接口回 `vo/*` 组装的对象（命名以各 vo 为准：文章 / 图片 / 访问日志是驼峰，专栏 / 友链 / 日记沿用 snake_case）。例外只有四类：登录回 `{ token, admin }`、上传回 `{ images: […] }`、导出回二进制、`PUT /settings` 与友链 `preview` 回结果对象——它们都不是「可定位资源的写」。入参统一 snake_case 且只取白名单字段
- **错误响应**：恒为 `{ "message": "人话" }`，HTTP 状态码表意；形状只在 `errors/contract.js` 定义
- **分页**：统一走 `dto/common.dto.js` 的 `paginate` / `paginateBySize`。文章 / 图片等用 `page` + `limit`（`limit` 上限 50），返回 `{ page, total, totalPages }`；日记用 `page` + `pageSize`（默认 20）；公开搜索用严格模式 `paginate(query, { strict: true, pageSize: 5 })`（`page` 缺省 1、非法直接 400，页大小固定、不读 `query.limit`），DTO 不另写页码解析

### 分层与依赖方向

依赖只能向下（`scripts/check-layers.js` 断言②会扫 require 边并拦下违规）：

| 层 | 职责 | 只能依赖 |
|---|---|---|
| `config/` | 外部输入边界（见下） | **不依赖任何项目模块**（共享内核） |
| `errors/` | `AppError` + 错误翻译表 + 响应形状 | 仅额外允许 `@config` |
| `utils/` | 纯函数 / 纯常量：`date.js`（北京时间日界）、`imageMeta.js`（图片原始元数据清洗与长度常量）、`log.js`（日志行格式）、`uploadUrl.js`（`/uploads/` 契约）、`imageRefTypes.js`（图片引用类型名）、`searchKeywords.js`（搜索关键词拆词去重与 LIKE 模式转义） | node 内置 + `@config` / `@errors` |
| `models/` | 表定义与关联 | `@config` / `@errors` |
| `dto/` `vo/` | 入参校验 / 出参格式化 | 共享内核 `@errors` / `@utils` / `@config`（护栏断言⑩ 钉成白名单；utils 已保证是纯函数：vo 取 URL 前缀、dto 取图片类型白名单与设置 schema） |
| `services/` | 领域能力：碰 I/O/DB、被 ≥2 个调用方共用、**不认识 req/res**（可用 `AppError` 表达状态，见下） | `models` / `config` / `errors` / `utils` |
| `jobs/` | 定时任务：进程内调度、批量、幂等自愈、**不认识 req/res** | `services` 及其以下 |
| `middleware/` | 管道层：只被 `routes/*` 与 `app.js` 挂载，不放错误类型与业务逻辑 | `errors` / `config` / `utils` |
| `controllers/` `routes/` | HTTP 边界（只有这层认 req/res）：**只做「取参(DTO) → 调 service/model → 组装(VO) → 响应」** | 不设限（路径：route → controller → service → model） |

**共享内核 = `config/` / `errors/` / `utils/`**：三者都没有副作用与进程引导，各层均可依赖（`config/` 是外部输入边界、`errors/` 是错误类型与响应形状、`utils/` 是纯函数）。所以 `models/`、`dto/`、`vo/` 允许 `@config` 不是例外而是这条规则的体现——改前 README 把 dto/vo 写成「只依赖 `@errors`」，而 `dto/setting.dto.js`、`vo/setting.vo.js` 一直在用 `@config/settings`，护栏也不报，属文档与护栏各说一套；现在断言⑩ 把 dto/vo 的 `@` 依赖收成白名单。

**services / jobs 与 HTTP 的关系**：两者都**不认识 req/res**（流式导出由 controller 接管管道），但**可以用 `AppError` 表达结果状态**——4xx 语义由抛错方选定（例：备份导出磁盘不足挑 507、备份进行中挑 409），5xx 与无状态的意外错误由 `errorHandler` 兜底。「不认识 HTTP」指不碰请求对象，不是不能决定状态码。

**新文件放哪儿（2026-09 三分判据）**：只看两件事——

1. **碰 I/O 吗？**（磁盘 / DB / 网络 / 子进程）不碰 → `utils/`；碰了 → 问 ②。护栏断言④会挡住往 utils 塞 I/O
2. **由时间驱动还是由调用方驱动？** 进程内定时器调度、批量改数据、幂等自愈 → `jobs/`；被请求或其它代码按需调用 → `services/`

边界补充：`migrate-*` / `sync-schema` / `seed` 这类**有终点、人触发、跑完即弃**的脚本属于 `scripts/`，不是 job；备份由系统 cron / 后台按钮触发（不是进程内调度），所以是「CLI 壳 + `services/backup`」而不是 job。

**controller 里能留什么（2026-10 收口）**：controller 只做「取参(DTO) → 调 service / model → 组装(VO) → 响应」。命中任一条就必须进 `services/`：① 聚合 / 分组 SQL（`fn` / `col` / `group` / `raw`）② 一次请求写多张表（必须带事务）③ 被 ≥2 个调用方复用 ④ 领域派生逻辑（如 URL→image_id、按北京年月分组）。单模型单条查询 / 写入可以留在 controller。现状：controller 里 **0 事务、0 聚合**——0 事务由护栏断言⑫ 机械把守（`controllers/` 出现 `sequelize.transaction` 即违规）。

### 配置（config/）

`config/` 只收「外部能定的值」，分两类：

- **环境配置（运维在部署时定）**：`config/env.js` 是**后端唯一读 `process.env` 的文件**，负责默认值、类型转换与必填校验。`config/{database,image,backup,auth}.js` 只从它派生语义，自己不读 env；`config/timezone.js` 是北京时间偏移（+08:00）的唯一事实
- **站点设置（管理员在后台定）**：`config/settings.js` 是 setting 表的键定义、「文本 ↔ 强类型」编解码与**值类型校验**（`validateSettingValue`，返回 `{ ok, message }`——config 属共享内核，护栏② 禁止它依赖 `@errors`，所以抛 AppError 仍在 dto）三者的唯一入口。新增一个布尔设置项只需在这里登记一行（`dto/setting.dto.js` 直接读这份契约），**不需要改表结构**（key/value 表，缺行即用默认值）；要加非布尔类型，也只改这一处（改前 dto 自己硬写一份 `type !== 'boolean'`，加类型要动两处）

**不进 config/ 的**：内部实现常量随代码走——限流阈值留在 `middleware/rateLimiter.js`、GC 保留期留在 `jobs/imageGc.js`、访问日志保留期留在 `jobs/visitGc.js`、任务间隔留在 `jobs/index.js`、抓图超时留在 `services/ogImage.js`、上传扩展名白名单由 `middleware/imageUpload.js`（按后缀拒绝非法文件）与 `services/image/store.js`（sharp 真实格式解码）各按职责持有（前端共享判断在 `frontend/admin/src/utils/imageFiles.ts`）、图表窗口白名单留在 `dto/dashboard.dto.js`（它只约束「外面能传什么」，属 DTO；2026-10-02 修正，旧文写的是 controllers/adminController.js）。判据：**这个值外部能定吗？被两层以上共用吗？**都不满足就留在自己的模块里。

两条配套不变量：

- `config/database.js` 具名导出 `{ sequelize, dbConfig }`：备份链（`services/backup/run.js`）的 dump 凭据与库名必须取 `dbConfig`，两套默认值会让「应用连的库」与「dump 备的库」分叉
- 时区偏移只在 `config/timezone.js` 写一次：Sequelize 的 `timezone` 与 `utils/date.js` 的偏移量都从它派生——错开会出现「图表日期与 DB 分组差一天」

### 错误处理（唯一出口）

- 业务错误统一 `throw new AppError(status, message)`，**不在中间件 / 控制器里自己写错误响应**（401 也 throw，429 用 `errors/contract.js` 的形状）；Express 5 会自动接住 async 抛错，全站没有一处手工 `next(err)`
- `middleware/errorHandler.js` 是唯一出口，四步：`res.headersSent` 守卫（流式导出端点需要）→ 翻译表命中 → 通用兜底（**只放 4xx 通过**，5xx 与无 status 的意外错误一律 500）→ 写响应；日志策略只在这一处按最终状态码判定
- 翻译表 `errors/translate/*` 把第三方错误映射成 `{ status, message }`：multer（超限 413 / 字段名错 400）、body-parser（JSON 语法 400 / 超限 413 / charset 415）、Sequelize（唯一约束 **409** / 外键 400 / 校验 400 / 连接类 **503**）。新增错误源 = 加一个文件 + 在 `errors/translate/index.js` 数组里加一行
- 两条顺序约束（**具体类必须排在基类之前**）：`UniqueConstraintError` 在 `ValidationError` 前、`ForeignKeyConstraintError` 在 `DatabaseError` 前——顺序错了状态码会静默退化（409→400、400→500）

### 日志（只写 stdout/stderr，由 PM2 收集）

| 记什么 | 记在哪 | 说明 |
|---|---|---|
| 5xx（含 `AppError(5xx)` 与 DB 连接类 503） | stderr | 带请求上下文 + 堆栈 |
| 限流命中（写明哪个桶） | stderr | 应用层唯一的节流 / 暴破信号 |
| 启动、图片 GC、统计聚合、访问日志清理、备份进度 | stdout | 一律 `[info]` 行；定时任务启动时先跑一次，再进周期 |
| 任务/备份/抓图失败 | stderr | `[err]` 或 `[warn]` 行（带 tag），与请求内的 5xx 同为 `^\[err\]` 可 grep |
| 4xx 业务拒绝、`/uploads/*` 静态请求 | **不记** | nginx access log 已有状态码 / IP / UA |
| 请求体、`Authorization` 头 | **绝不记** | 登录与改密接口的 body 是明文密码 |

行格式唯一出处是 `utils/log.js`（时间戳带 `+08:00`，便于和 nginx 对齐；**每行都带时间戳**）。五种行：
`[info]`（常规，stdout）、`[warn] <ts> [tag]`（非致命异常）、`[err] <ts> [tag]`（非请求上下文失败）、`[err] <ts> <方法> <URL> …`（请求内 5xx，带上下文）、`[warn] <ts> 限流命中 …`。运行期代码不许直接 `console` 写字符串（护栏断言⑥），写 stdout/stderr 由调用点完成：

```
[info] 2026-09-29T20:15:03.123+08:00 [daily-stat] 已聚合 12 天
[err] 2026-09-29T20:15:03.123+08:00 GET /api/admin/backups 500 ip=203.0.113.7 name=SequelizeConnectionRefusedError :: <message>
[warn] 2026-09-29T20:15:03.123+08:00 [backup] 上传目录不存在，跳过图片镜像: /var/www/yulabu_blog/uploads
[warn] 2026-09-29T20:15:03.123+08:00 限流命中 login ip=203.0.113.7 POST /api/auth/login
```

dotenv 的启动提示行（`◇ injected env …`）已用 `config({ quiet: true })` 关掉，不混进 out 日志。

**运维怎么看（生产）**：应用只写 stdout/stderr，PM2 分流成两个文件——stdout → `/root/.pm2/logs/blog-server-out.log`，stderr → `blog-server-error.log`；请求级信息（含 4xx）在 nginx access log。

```bash
pm2 logs blog-server                                                  # 实时看两个流
pm2 logs blog-server --err                                            # 只看 warn / err
grep '^\[err\]'  /root/.pm2/logs/blog-server-error.log | tail -50      # 请求内外所有失败
grep '^\[info\]' /root/.pm2/logs/blog-server-out.log | grep '\[image-gc\]'   # 某一类任务的历史
```

- tag 词表固定这几个：`server` / `sync-schema` / `image-gc` / `daily-stat` / `visit-gc` / `backup` / `image-ref` / `image-store` / `og-image` / `process`（请求链之外的未处理拒绝 / 未捕获异常）/ `seed`
- 轮转：`pm2 install pm2-logrotate` + `max_size 10M` / `retain 7`（**未安装的话 out 日志会无限增长**；生产安装步骤见 `deploy/astro.md` 第八节）
- `pm2 flush blog-server` 会清空日志文件，排查前先确认不需要留现场

不自己写文件日志、不引日志库。`AppError` 的 message 会**原样返回给客户端**（含 5xx），只写可执行的运维人话（例「未找到 mysqldump，请先安装 mariadb-client」），绝不塞堆栈、密钥、内部路径。

## 领域机制

### 图片系统（引用归业务表，image 只存元数据）

上传链路：`POST /api/images/upload` → multer 按扩展名白名单（`jpg / jpeg / png / webp`，不区分大小写）过滤并由 `middleware/imageUpload.js` 在写入 `UPLOAD_DIR/.tmp` 前拒绝非法后缀（400「只支持上传 jpg/jpeg/png/webp 图片」）→ 流式落到 `UPLOAD_DIR/.tmp` → sharp 转 webp（+ 400px 缩略图 `*.thumb.webp`）并校验真实格式，落到 `UPLOAD_DIR/YYYY/MM/` → 写 `image` 表（只存 `storage_path` / `thumb_path` / `original_name` / `original_path` / `file_size` / `width` / `height` / `orphan_since`；宽高取 sharp **EXIF 旋转后**的输出尺寸）→ 每张返回 `{ image_id, url, thumb_url }`（形状唯一出处 `vo/image.vo.js` 的 `uploadedImageVO`，专栏封面上传共用同一形状）。编排（单请求总量校验 / 顺序落库 / 临时文件收尾）与失败补偿都在 `services/image/upload.js`：**建行失败会回删刚落盘的原图与缩略图**——否则这对文件在 `image` 表里没有任何记录，GC 的三条路径都碰不到（会永久占盘且从库里看不出来）。批量上传保持「任一张失败即中断、已成功的留库由 GC 宽限回收」的语义（前端分片上传同样不回滚、不重试）。

- **上传校验与原始元数据**：只有 `imageUpload.js` 的扩展名白名单通过后才进入转码，sharp 解码仍会拒绝伪装后缀的真实非图片；普通单张/批量上传（封面、日记封面、编辑器上传）记录 `original_name` 为上传文件 basename（multer 设 `defParamCharset: 'utf8'`，中文等非 ASCII 文件名按 UTF-8 保存）、`original_path` 为空；图片管理页批量导入经 multipart 文本字段 `original_paths`（JSON 字符串数组，与本次文件逐项对应）提交相对文件夹路径（不含文件名），DTO 要求数组长度与文件数一致、每项为字符串、剥离控制字符且 ≤512 字，空串按无路径处理。控制字符剥离、原始文件名 basename / 255 截断与相对路径归一化统一在 `utils/imageMeta.js`（DTO 与上传落库共用，中文按码点安全截断）。两列只用于展示与匹配，不参与磁盘读写；老图片两列为 NULL。
- **后台图片库与删除**：`GET /api/admin/images` 支持 `type=post_content|cover|diary|other`（白名单派生自 `utils/imageRefTypes.js`）、`q` 按 `original_name` 大小写不敏感模糊搜索（≤100 字符，LIKE 通配符经 `utils/searchKeywords.js` 转义）、`page` / `limit`（分页走 `dto/common.dto.js`）与 `page` 响应；列表 / 详情 VO 在原有字段上增加 `original_name`、`original_path`、`width`、`height`，上传响应形状不变。单张与批量删除都由 `services/image/remove.js` 在同一事务内完成引用守卫与删行（任一被引用整体 400），提交后再删磁盘文件。
- **正文图片匹配**：`POST /api/admin/images/match` 受登录保护，请求体 `{ paths: string[] }`（DTO 限 ≤500 项，每项 trim 后非空且 ≤512 字），响应 `{ matched: [{ index, image }], unmatched: [{ index, path }], conflicts: [{ index, path, candidates }] }`，`image` 与 `candidates` 经 `imageMatchVO` 只含元数据（`id` / `url` / `thumb_url` / `original_name` / `original_path` / `width` / `height`）。规则集中在 `services/image/match.js`：路径归一化（URL 解码、反斜杠转正斜杠、丢弃空段与 `./`）后取 basename 小写比较，先匹配完整 `original_name`，否则退到去掉扩展名的主干；只让 `original_name` 非空的记录参与（老图不参与）；同名多候选时用请求路径与 `original_path` 消歧：无目录候选只匹配无目录且完整路径相等的请求，带目录候选不匹配无目录请求，双方都有目录才按完整路径相等 / 同后缀 / 目录边界匹配；仍非唯一则完整列出候选归 `conflicts`（不自动选第一张），零张归 `unmatched`。接口只读、不读磁盘、不改图片引用，文章保存时仍由 `services/image/derive.js` 派生引用指针。
- **上传目录只读审计**：`node scripts/audit-uploads.js` 只读扫描 `UPLOAD_DIR` 与 `image` 表，分类输出异常布局/后缀文件（允许布局 `YYYY/MM/<时间戳>-<随机>.webp` 与可选 `.thumb.webp`）、历史遗留目录、磁盘有但库无记录、库有但磁盘缺原图/缩略图、`.tmp` 残留，带汇总计数与每类样例（最多 20 条）；不删除或移动文件、不写数据库。

引用与回收：

- **引用由业务表持有**，`image` 表没有任何引用语义：1:1 封面类用 `post.cover_image_id` / `blog_column.cover_image_id` / `diary.cover_image_id`，1:N 正文图用 `post_image(post_id, image_id)`
- **API 契约全是 URL，id 只是内部派生结果**：保存文章 / 专栏 / 日记时，用 `services/image/derive.js` 把业务表里的 URL 与正文解析成 `image_id`（正文图全量 replace，幂等）；URL 归一化（相对路径 / 本站绝对域名 / 协议相对 / markdown title 后缀）只此一处，派生失败会在保存时打 `[image-ref]` 告警——「图显示着却被 GC 删」类问题先查这里
- **孤儿回收交给 `jobs/imageGc.js`**（启动即跑 + 每 24 小时）：按 `services/image/refs.js` 的账本 SQL 对账，三态处理——有引用清标记（复活）/ 无引用打标 / **标记超 24h 且文件创建超 72h** 才删文件与记录（**删除前还会重取一次新鲜引用集合**：对账快照之后刚被重新引用的图会被救回）。所以删除文章、专栏、日记**不会即时删图**，后台图片库会短暂出现无主图，属正常
- **图片引用账本的唯一出处是 `services/image/refs.js` 的 `REFERENCE_SOURCES`**：它同时派生孤儿对账 SQL、后台图片库按类型筛图、反查引用位置。**新增持图业务只改这一处**（详见「常见改动指引」）——但账本不是全部：模型关联（查询取缩略图那侧）与 `FK_TARGETS`（老库外键基准）是另外两份描述，三方一致性由 `node scripts/check-refs.js` 四向断言（2026-10-02 加），改完持图业务跑一次即知有没有漏改
- **图片类型名（`post_content` / `cover` / `diary` + 伪类型 `other`）的唯一出处是 `utils/imageRefTypes.js`**：HTTP 白名单（`type=` 参数）与反查字段 `reference_type` 都从这里派生——改前三处各写一份且已漂移（账本叫 diary、白名单里没有、标签写成 cover），只作日记封面的图因此任何筛选都查不到
- 缩略图的消费者都是**小尺寸展示位**：首页文章列表的小卡封面与日记照片卡 / 日记本过渡封面（VO 的 `coverThumb`，日记同时返回 `coverWidth` / `coverHeight` 供照片卡作 img width/height 预留；卡片按列宽缩放、不裁切）——大图卡、文章页、日记本内页与灯箱仍用原图
- 友链图片**彻底外链化、完全退出图片系统**：`avatar` / `preview_image` 只收 `http(s)://` 或 `//`（拒绝 `/uploads/`——没有引用指针的本站路径会被 GC 当孤儿回收）；`url` 只收绝对 `http(s)://`。「抓图」= `services/ogImage.js` 抓 `og:image` 与 favicon，不下载不落盘
- **抓图的出站加固（2026-10）**：目标必须是**公网**——DNS 解析出的每个地址都过 `ipaddr.js` 判定（私网/环回/链路本地/ULA/CGNAT/保留段，含 `::ffff:127.0.0.1` 这类映射地址）；`redirect: 'manual'` **逐跳复检**（≤3 跳，改前 `follow` 一跳就能被带去内网）；响应体积上限 512KB（流式读，到上限就停止读取但**按已读部分照常解析**——meta 都在 `<head>` 里，大首页不该因此抓不到图）；只接受 `text/html`；非 2xx / 非 HTML / 超限 / 超时**一律记 `[warn] [og-image]`**（改前这些路径静默）；`og:image` 的相对地址按**最终跳**的 URL 解析

结构变更的部署顺序：`node scripts/sync-schema.js` → `node scripts/migrate-image-ref.js`（两个都幂等）→ `pm2 restart blog-server`。**图片宽高列（2026-11）另跑 `node scripts/backfill-image-dimensions.js`**（幂等，读 uploads 原图回填历史图；新上传自动写入），顺序：sync-schema → backfill → restart。**`image.original_name` / `image.original_path` 是纯增量可空列**：由 `sync-schema.js` 幂等补齐（启动时结构同步自动执行），不改老数据、无需回填，重复执行不会重复 ALTER。

### 访问统计（visit_log + daily_stat）

- `visit_log` 存原始明细（公开写入、后台分页查看、今日实时统计），保留 90 个**完整自然日**；`daily_stat` 存每日聚合（一天一行，**永久保留**）
- `jobs/dailyStat.js` 每 10 分钟全量重算并 UPSERT（幂等自愈，启动即跑一次自动回填）；`jobs/visitGc.js` 每 24 小时清理过期明细，**必须先聚合成功才清理**（依赖声明在 `jobs/index.js`）
- 工作台折线图与「总浏览量 / 总独立访客」读 `daily_stat`；「今日 PV / UV」实时读 `visit_log`
- 口径取舍：总量是「各日去重 UV 之和」，长期访客会被逐日重复计入（偏大但永不缩水）；「清空访问日志」只删明细，不影响已归档总量
- **文章被彻底删除 / 废弃草稿被 GC 清理时，`visit_log` 只断开归属、不删行**（`post_id` 置 NULL）：按日 PV 与文章归属无关，删行会让下一次全量重算把保留期内那天的 pv 改小（违反「历史只增不减」）。这段语义由 `services/post.js` 的 `forceRemove` 与 `jobs/imageGc.js` 的 `gcAbandonedDrafts` 显式保证——**不再依赖各环境不一致的 `visit_log` 外键**（改前：有外键的库靠 DB 静默 SET NULL、缺外键的库留悬挂 `post_id`，本机开发库 2026-10 就是这么攒出 3 行脏数据并挡住结构对账的）
- 后端判定「今天」一律走 `utils/date.js` 的 `beijingDateStr` / `beijingDayStart` / `beijingYearMonth`：库里 DATETIME 按 +08:00 存墙钟，而生产 Node 进程时区可能是 UTC，用 `new Date().setHours(0,0,0,0)` 会错开 8 小时
- 三处曾用进程本地口径、2026-09-30 已统一为北京自然日：后台访问日志筛选（`today` / `7days`（含今天共 7 天）/ `30days`）、工作台「今日新增」卡、文章归档的年月分组。规则由护栏断言⑤ 守着：取日期部件 / 本地格式化（`setHours` / `getFullYear` / `getMonth` / `getDate` / `toLocaleString` …）只允许出现在显式白名单里
- **时间口径的有意例外（2026-10 登记）**：命名 / 展示类时间用**进程本地时间**，不参与北京日界——上传分片目录（`services/image/store.js` 的 `dateShardPath`，`UPLOAD_DIR/YYYY/MM`）、备份 dump 文件名（`services/backup/run.js` 的 `formatStamp`）、导出说明里的「生成时间」（`services/backup/export.js`）。白名单在 `scripts/check-layers.js` 的 `LOCAL_CALENDAR_ALLOWLIST`：新代码要用本地日历必须先去登记并写明理由，否则断言⑤ 会拦
- `visit_log` 的 `created_at` 索引在 `models/VisitLog.js` 里声明（范围筛选与 `visitGc` 的删除都走它；`post_id` 的索引由外键自带，不重复声明）——改索引＝改模型 + 重启，`sync()` 会补上

### 文章搜索

- 公开接口 `GET /api/search` 只收 `q` 与 `page`，不接收 `pageSize` / `limit`（未知参数忽略）；每页固定 5 条。`q` 必须是非空单个字符串（≤64 字符），按空白拆词去重后最多 5 个；`page` 默认 1，必须是 1–1000 的整数，否则 400（走 `dto/common.dto.js` 的 `paginate(query, { strict: true, pageSize: 5 })`）
- 匹配范围是标题、摘要、正文三字段（**不匹配标签名**），多词 AND，`%` / `_` / `\` 按字面转义；相关度标题 3 / 摘要 2 / 正文 1 累加（打分与关键词定位用 NFD 去变音 + 小写归一化，与数据库 `utf8mb4_unicode_ci` 口径对齐），同分按创建时间倒序、文章 id 倒序；公开接口只查 `published`
- 片段在服务端剥掉 Markdown 与 HTML 标签为纯文本、压缩空白，优先截取正文关键词附近约 100 字符（前后截断加省略号）；正文无命中时同样围绕摘要中的关键词截取，再回退摘要或正文开头，空时返回空串；不返回可执行 HTML
- 旧 `GET /api/posts?q=` 与后台 `GET /api/admin/posts?q=` 复用同一套三字段匹配（`utils/searchKeywords.js` 拆词与 LIKE 转义、`services/search.js` 构造条件），但保留各自原有排序、分页与 `tag_id` / `status` 筛选
- 分层：`dto/search.dto.js`（入参严格校验，分页走 `common.dto` 的严格模式，拆词走 `utils/searchKeywords.js`）→ `controllers/searchController.js` → `services/search.js`（匹配 / 打分 / 片段 / 查询）→ `vo/search.vo.js`（列表项 + `snippet`）；文章标签 include 统一用 `services/post.js` 的 `tagInclude`

### 备份

- 触发：系统 cron（每天 04:00，见 `deploy/backup.md`）或后台「备份管理」页 → 都落到 `services/backup/run.js`
- 产物在 `BACKUP_DIR`（默认 `<仓库根>/backups`）：`db/` 存 dump（保留 `BACKUP_KEEP` 份，超出从最旧清理）、`uploads/` 为 rsync 镜像；`<1KB` 的 dump 视为失败并删除
- dump 命令自动探测 `mariadb-dump` → `mysqldump`，凭据经临时 `defaults-extra-file`（chmod 600）传入；库名与凭据取 `config/database.js` 的 `dbConfig`
- 备份与导出经 `backups/.lock` 文件锁跨进程互斥（cron 与 PM2 是两个进程），重复触发返回 409；导出包 = dump + uploads 镜像 + `restore.sh` + 恢复说明，**不含 `.env`**
- 后台导出走流式下载，客户端断开时会结束 tar 进程并释放锁（`services/backup/export.js`）

### 音乐歌单（网易云公开歌单）

- 数据源是站长在 `NETEASE_PLAYLIST_IDS` 里配的一个或多个网易云公开歌单；**不做 DB 表、不加定时任务**，缓存全在进程内存（歌单 60s，过期即**阻塞刷新**、取不到才退回旧数据并记 warn；直链缓存到过期前 60s；`vip` 负缓存 10 min）——它是可再生的外部内容，重启后第一个访客多等一次取数即可
- 唯一的网易云实现是 `services/music/netease.js`（协议、cookie、`X-Real-IP`、字段名都锁在这一个文件；接口变更或切自建 `NETEASE_API_BASE` 只改它）；`services/music/index.js` 管缓存、白名单守卫与降级；`vo/music.vo.js` 是出参形状唯一出处
- **地区校验靠 `X-Real-IP` 头**：本服务器在境外，网易云对版权曲目按请求 IP 判地区（裸请求一律 404）。默认转发访客真实 IP（大陆访客天然可播）；`NETEASE_REGION_IP` 可固定一个大陆 IP（海外访客也听全，属绕过地区校验，风险自担）
- **不代理音频**：直链 CDN 支持 Range、无 Referer 校验、带 CORS 头，访客浏览器直连即可（服务器在境外的代理只会让每字节跨洋绕一圈）。直链 **20 分钟过期**（响应 `expi`），前端到点重新解析并 seek 回原进度
- 解析接口**只对配置歌单内的曲目放行**（`services/music/index.js` 的白名单守卫）——没有它这就是个公开的网易云直链代理
- 上游不可用时：有旧缓存用旧的（记 `[warn] [music]`），完全没有才 503；前端再把播放器退化成页内自带的那首本地曲目
- 手工入口：`node scripts/music.js [--ip=大陆IP]`（打印歌单、逐首解析结果与直链 CDN 可达性；**服务器在境外时不带 `--ip` 会看到版权曲目「地区受限」，那是预期**）

## 定时任务

| 任务 | 间隔 | 启动即跑 | 做什么 |
|---|---|---|---|
| `image-gc` | 24h | 是 | 孤儿图片三态回收 + 废弃草稿清理（连带清 `post_image` / `column_post` 并断开 `visit_log` 归属）+ `.tmp` 残留兜底 |
| `daily-stat` | 10min | 是 | `visit_log` → `daily_stat` 全量重算 |
| `visit-gc` | 24h | 是 | 按北京自然日清理过期访问明细（依赖 `daily-stat` 成功） |

调度声明（间隔 / 启动即跑 / 依赖谁成功）集中在 `jobs/index.js`，`app.js` 只调 `startJobs()`；任务自带进度与失败日志、失败只记不抛（一个任务挂掉不影响 HTTP 服务与其它任务）。手工入口统一为 CLI 壳：`node scripts/gc.js` / `daily-stat.js` / `visit-gc.js`（壳负责 module-alias + dotenv + 退出码，任务模块本身不是程序）。

**任务防护（2026-10 起，都在 `runGuarded` 里）**：

- **重入守卫**：同一任务在途时，定时器再触发就跳过并打 `[warn] … 上一轮尚未结束，跳过本轮`；**被当作依赖调用则复用同一轮结果**（改前 visit-gc 的前置检查与 daily-stat 的首跑会各跑一次全量聚合——每次重启必双跑）
- **连续失败计数**：连续失败 ≥2 次补一行 `[warn] … 已连续失败 N 次`，恢复时补 `[info] … 已恢复正常（此前连续失败 N 次）`（失败本身仍由任务自己记）
- **耗时告警**：单轮超过任务声明的 `warnAfterMs`（daily-stat 2min / visit-gc 1min / image-gc 30min）补一行 warn；**不中断任务**——JS 里无法安全取消在途 I/O
- **依赖名保护 / 异常兜底**：`requires` 指向不存在的任务记 `[err]` 跳过；任务万一抛异常也转成失败 + `[err]`，不会变成进程级未捕获异常
- **写前重查（GC）**：删草稿前重读该行、删图前重取一次新鲜引用集合——对账是一次读快照，快照后刚被恢复的草稿、刚被重新引用的图不再被误删
- **跨进程无互斥**：手工 CLI 与常驻任务同跑没有锁（PM2 是单实例 fork，进程内守卫已够）；手工跑之前先确认没有正在进行的同名任务

`image-gc` 的三件事各有阈值（常量集中在 `jobs/imageGc.js` 顶部）：孤儿打标后宽限 24 小时、文件创建不足 72 小时不删、草稿超 30 天未更新即清理、`.tmp` 残留超 1 小时清理。

## API 一览

认证约定：`/api/admin/*` 整个前缀受 auth 保护（`routes/adminRoutes.js` 里 `router.use(auth)`）；挂在公开路由下的写操作（文章、标签）单独挂 auth——历史路径如此，**不改 URL**（前台与后台是各自独立的构建产物，改路径要一起上线）。请求头 `Authorization: Bearer <token>`。

令牌默认 7 天有效。每个请求验签后按 `admin_id` 查一次库：账号不存在、或库里的 `token_version` 与令牌里的不一致 → 401。因此**删号与改密立即生效**（改密把版本号 +1），不需要等令牌到期，也不需要额外的退出接口。后台分 `super` / `admin` 两种角色：建删管理员、备份全部接口、`PUT /settings`、`DELETE /visits` 仅 `super`，其余接口登录即可。

### 公开接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/login` | 管理员登录（限流 5 次 / 15 分钟） |
| GET | `/api/posts` | 文章列表（`page` / `limit` / `tag_id` / `q`；`q` 匹配标题 / 摘要 / 正文，旧参数 `category_id` 兼容为 `tag_id`） |
| GET | `/api/search` | 文章搜索（`q` 必填，≤64 字符、拆词去重后 ≤5 个关键词；`page` 默认 1，1–1000；每页固定 5；仅已发布；返回列表项 + 纯文本 `snippet`） |
| GET | `/api/posts/archive` | 归档（按年月分组计数） |
| GET | `/api/posts/:id` | 文章详情（仅 `published`） |
| GET | `/api/posts/:id/prev` · `/next` | 同专栏上一篇 / 下一篇 |
| GET | `/api/tags` · `/api/tags/:id` | 标签列表（含文章数，按多标签口径去重）/ 详情（两处 count 同源、只算已发布） |
| GET | `/api/columns` · `/api/columns/:id` | 专栏列表 / 详情（`post_count` 与详情的文章数同口径：**只算已发布**，草稿不计） |
| GET | `/api/diaries` | 日记书架（`page` / `pageSize`） |
| GET | `/api/friendlinks` | 友链列表（仅 `show`） |
| GET | `/api/settings` | 公开站点设置（如 `comments_enabled`） |
| GET | `/api/music/playlists` | 音乐歌单（含全部曲目；数据源是网易云公开歌单，未配置歌单时返回空数组） |
| GET | `/api/music/tracks/:id/url` | 逐曲解析播放直链。`playable:false`（VIP/版权/地区）是**正常的 200**；不在配置歌单内的曲目回 404（防开放直链代理） |
| POST | `/api/visits` | 记录一次访问（`page_path` 必填，`post_id` 可选） |

登录（`POST /api/auth/login`）请求体与成功响应：

```json
{ "admin_name": "yulabu", "admin_password": "******" }
```

```json
{ "token": "eyJhbG...", "admin": { "id": 1, "name": "yulabu", "avatar": null, "role": "super" } }
```

### 内容写操作（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/posts` | 创建文章（`post_status` 只接受 `draft` / `published`；草稿允许空标题正文；`tag_ids` 为标签 id 数组，最多 8 个，旧参数 `post_category_id` 兼容为一个标签） |
| PUT | `/api/posts/:id` | 更新文章（可切 `draft` / `published` / `trash`；传 `tag_ids` 则全量替换标签） |
| PUT | `/api/posts/:id/unbind-images` | 按当前正文重建图片引用（同步用） |
| DELETE | `/api/posts/:id` | 移入回收站（软删） |
| POST | `/api/tags` | 创建标签 |
| PUT · DELETE | `/api/tags/:id` | 更新 / 删除标签（仍有文章使用的标签拒绝删除） |
| POST | `/api/images/upload` | 批量上传图片（`multipart/form-data`，字段 `images`，最多 50 张；扩展名白名单 `jpg / jpeg / png / webp`；可选字段 `original_paths` 为与文件一一对应的 JSON 字符串数组） |

上传响应（`UploadedImage` 契约，后台批量上传与专栏封面上传共用同一形状；`original_name` / `original_path` 写入图片记录，不上传响应）：

```json
{ "images": [ { "image_id": 12, "url": "/uploads/2026/09/xxx.webp", "thumb_url": "/uploads/2026/09/xxx.thumb.webp" } ] }
```

### 管理后台 `/api/admin/*`（全部需登录）

高敏端点仅超级管理员（`admin_role = super`，其余角色 403）：账号管理（`GET /admins` 列表、`POST /admins` 创建、`DELETE /admins/:id` 删除）、备份全部四个端点、`PUT /settings`、`DELETE /visits`。`GET /admins/me` 与 `PUT /admins/:id`（本人资料 / 改密）不受角色限制；改密只能本人。

| 分组 | 端点 |
|---|---|
| 账号 | `GET /admins`、`GET /admins/me`、`POST /admins`、`PUT /admins/:id`（资料 / 密码）、`DELETE /admins/:id` |
| 工作台 | `GET /dashboard`、`GET /dashboard/charts?range=7days\|30days\|90days\|365days` |
| 文章 | `GET /posts`（含草稿 / 回收站；`q` 匹配标题 / 摘要 / 正文）、`GET /posts/:id`、`PUT /posts/:id/restore`（恢复为草稿）、`DELETE /posts/:id/force`（彻底删除） |
| 专栏 | `GET /columns`、`POST /columns`、`PUT /columns/:id`、`DELETE /columns/:id`、`POST /columns/:id/cover`（multipart，字段 `image`）、`GET /columns/:id/posts`、`POST /columns/:id/posts`、`DELETE /columns/:id/posts/:postId`、`PUT /columns/:id/order` |
| 日记 | `GET /diaries`、`GET /diaries/:id`、`POST /diaries`、`PUT /diaries/:id`、`DELETE /diaries/:id` |
| 友链 | `GET /friendlinks`、`GET /friendlinks/:id`、`POST /friendlinks`、`PUT /friendlinks/:id`、`PUT /friendlinks/:id/preview`（抓 OG 图）、`DELETE /friendlinks/:id` |
| 图片库 | `GET /images?type=post_content\|cover\|diary\|other&q=&page=&limit=`（`q` 按 `original_name` 搜索）、`GET /images/:id`、`POST /images/match`（正文图片路径匹配）、`DELETE /images/batch`、`DELETE /images/:id` |
| 访问 | `GET /visits`（`dateRange` / `ip` / `post_id` / `q` / `referrer` / `onlyPost` / `excludeBot`）、`GET /visits/overview`（`dateRange` / 可选 `trendDays=7\|30\|90` / `excludeBot`，只读多维概览）、`GET /visits/stats`（`totalPV` / `totalUV` 取早于北京今日的 `daily_stat` 之和 + `max(今日实时, 当日已归档)`，防止 `clear()` 后跌破已归档基线且不滞后于实时流量）、`DELETE /visits`（清空明细） |
| 设置 | `GET /settings`、`PUT /settings` |
| 备份 | `GET /backups`、`POST /backups`、`GET /backups/:filename/export`（流式下载）、`DELETE /backups/:filename` |

出错时所有接口返回同一形状（状态码表意：400 / 401 / 404 / 409 / 413 / 429 / 500 / 503 …）：

```json
{ "message": "标题不能为空" }
```

## 脚本与护栏

零依赖、不连库、不占端口，随时可跑（动了错误层 / 依赖边 / 配置读法 / 任务分层 / 持图业务 / 出站抓取或地址段就顺手跑一遍）：

| 命令 | 作用 |
|---|---|
| `node scripts/check-errors.js` | 错误层回归 25 条断言：翻译表与「5xx 必记日志」+ 限流/回环放行（SSR 回源免限流、访客按 XFF 命中 429 并记 warn）；**升级 body-parser / sequelize / multer 后必须重跑**（翻译表依赖它们内部的常量与错误类） |
| `node scripts/check-layers.js` | 分层护栏 12 类断言：① `process.env` 只出现在 `config/env.js` ② 依赖只能向下 ③ `@config/env` 只有 config 内部与 app.js / seed.js 能引用 ④ `utils/` 必须是纯函数 ⑤ 时间口径白名单（取日期部件 / 本地格式化只允许出现在登记的例外文件） ⑥ 运行期日志必须经 `utils/log.js`（不许直接 `console` 写字符串） ⑦ `/uploads/` 前缀只允许在 `utils/uploadUrl.js` ⑧ controller 的入参一律经 DTO（不许 `req.body.X` / `req.query.X`） ⑨ 口令哈希只允许在 `services/auth/password.js` ⑩ dto/vo 的 `@` 依赖只允许共享内核（`@errors` / `@utils` / `@config`） ⑪ `package.json` 的 `_moduleAliases` 与 `jsconfig.json` 的 `paths` 别名表一致 ⑫ `controllers/` 不许自己开事务（多步写 / 无 DB 兜底的 check-then-act 一律下沉 services） |
| `node scripts/check-refs.js` | 引用图四向一致：`REFERENCE_SOURCES`（账本，引用语义权威）↔ `models/index.js` 的关联（只服务查询）↔ `reconcile-schema.js` 的 `FK_TARGETS`（老库外键基准）两两对齐；有意分歧必须登记进该脚本的 `EXCEPTIONS` 并写明理由。**新增/改动持图业务后跑一次**——只改账本会漏掉另两份，这个脚本就是拦这种静默漂移的 |
| `node scripts/check-ssrf.js` | 抓图出站 SSRF 27 条断言：地址段（回环 / 私网 / 链路本地 / CGNAT / IPv4 映射 / NAT64 / 6to4 / Teredo / IPv4 兼容 / 废弃 site-local）判定、连接器用 `lookup` 钉 IP 且保留 Host、抓图模块不得再出现裸 `fetch`。**改出站抓取或地址段后跑一次** |

需要连库的脚本（幂等可重复执行；`audit-uploads.js` 为只读）：

| 命令 | 作用 |
|---|---|
| `node scripts/sync-schema.js` | 补齐 `sequelize.sync()` 不做的 ALTER（新增列 / ENUM 追加，含 `image.original_name` / `image.original_path`）。**ENUM 新值必须追加在末尾**（MySQL 按索引存储，插中间会让存量数据错位） |
| `node scripts/migrate-image-ref.js` | 一次性数据迁移：把图片引用从废弃的 `image.reference_type/reference_id` 迁到业务表外键 / 关联表（以 URL 匹配为准） |
| `node scripts/gc.js` · `daily-stat.js` · `visit-gc.js` | 三个定时任务的手工入口 |
| `node scripts/music.js` | 音乐歌单的手工入口（需网络，不连库）：打印配置歌单、逐首解析结果与直链 CDN 可达性；`--ip=大陆IP` 可模拟大陆访客（境外服务器上不带它，版权曲目会显示「地区受限」，属预期） |
| `node scripts/backup.js` | 备份 CLI（cron 调用的就是它） |
| `node scripts/audit-uploads.js` | 只读审计 `UPLOAD_DIR` 与 `image` 表：分类报告异常布局/后缀文件、历史遗留目录、磁盘有但库无记录、库有但磁盘缺原图/缩略图、`.tmp` 残留；**不删除/移动文件、不写数据库** |

新增表由 `sequelize.sync()` 启动时自动创建；**已有表的新列 / 新 ENUM 值 sync 不管**，要写进 `sync-schema.js`。

## 常见改动指引

**新增一个接口**：`routes/` 挂路径（写操作挂 `auth`）→ `controllers/` 编排 → 入参走 `dto/`（分页用 `dto/common.dto.js` 的 `paginate`；需要严格页码和固定页大小时传 `{ strict: true, pageSize }`）→ 出参走 `vo/` → 需要碰 DB / 磁盘的领域逻辑放 `services/`。错误一律 `throw new AppError(status, message)`，不要在控制器里写错误响应。

**归属判据（2026-10-02 第四次收口，与「分层与依赖方向」的 controller 判据配套；此前「守卫一律在 services」的绝对表述已废——它盖住了三类性质不同的守卫，其中一类被复制到了没有兜底的场景）**：

1. **守卫按「依据」分派**：
   - 依据**业务数据关系**（还有没有外部引用、有没有关联行）→ `services/`：查引用 → 有引用 `throw new AppError(4xx, …)`。样板：`services/image/remove.js`（删图前查引用）、`services/tag.js` 的 `deleteTagWithGuard`（标签下有文章则拒）。controller 只调它，不自己写守卫。
   - 依据**请求身份**（只能改自己的密码、不能删自己）→ controller（services 不认识 `req`）。但**没有 DB 兜底的部分必须下沉 services 且同事务**：样板 `services/admin.js` 的 `deleteAdminWithGuard`——「至少保留一个管理员」没有唯一约束那样的兜底，计数还得是**锁读**（`FOR UPDATE`），只包事务挡不住并发（两个管理员同时删对方会双双读到 2）。
   - **唯一性预检**可留 controller，**前提是 DB 有唯一约束兜底**（`Tag.tag_name` / `admin.admin_name` 都有）；没有兜底的一律按第一条处理。
2. **名字唯一性**：预检命中也用 **409** 并给具体文案（如「标签名称已存在」）；DB 唯一约束是并发兜底，由翻译表统一回 **409**「数据已存在，请勿重复提交」。**两条路的状态码必须一致**——改前分类重名在预检路径回 400、并发路径回 409，同一个错误两种语义。
3. **一次请求内的多步写**（写多张表、check-then-act、主行 + 关联行）**必须同事务且落在 `services/`**；单模型单条查询 / 写入可以留在 controller。样板：`services/post.js` 的 `createWithRefs` / `updateWithRefs` / `softRemove`（业务行 + 正文图片关联 + 专栏关联同一事务）。
4. **级联删除只有一个实现**：文章关联清理（`post_image` / `column_post` / `visit_log` 断归属 / `post`）的唯一出处是 `services/post.js` 的 `removePostCascade(postId, transaction)`；`jobs/` 不自己写多表删除，只挑候选 + 事务内重读确认后委派（样板 `jobs/imageGc.js` 的 `gcAbandonedDrafts`）。以后加关联表只改这一处。
5. **引用账本为唯一权威**：引用语义以 `services/image/refs.js` 的 `REFERENCE_SOURCES` 为准；`models/index.js` 的关联只服务查询取数；`reconcile-schema.js` 的 `FK_TARGETS` 是外键补齐基准（一次性快照）。三方一致性由 `node scripts/check-refs.js` 四向断言，有意分歧必须登记进它的 `EXCEPTIONS`。
6. **可选值归属**：只约束入参形状（键名 / 长度 / 上限 / 枚举合法性）→ `dto/`；一个值要驱动行为（值→窗口、值→类型编解码）→ **值与行为同处一层，不许跨层分居**。改前两处踩过：访问日志的窗口白名单在 `dto/visit.dto.js`、值→偏移的映射在 `services/visit.js`（给白名单加个窗口就静默变成「不筛选」）；设置项的类型校验在 dto 硬写一份、schema 在 config（加类型要动两处），现在两者都已归位。

**新增持图业务**（缺一处会把在用的图当成孤儿删掉，或让它在筛选里消失）：

1. 业务表加 `*_image_id` 列（1:1）或建关联表（1:N）
2. 保存逻辑用 `services/image/derive.js` 从 URL 派生 `image_id`
3. 在 `services/image/refs.js` 的 `REFERENCE_SOURCES` 加一条（孤儿对账、按类型筛图、反查引用位置都从它派生）
4. 若是**新类型**，先在 `utils/imageRefTypes.js` 登记类型名（HTTP 白名单与展示标签都由它派生）
5. 跑 `node scripts/check-refs.js`：它会把「账本条 / 模型关联 / `FK_TARGETS`」三方对一遍并按提示指哪补哪（新库外键由 `sync()` 建表时内联生成，**老库要往 `FK_TARGETS` 加一行**；确属有意不建关联/外键的，登记进该脚本的 `EXCEPTIONS` 并写明理由）

**新增环境变量**：只改 `config/env.js`（默认值 + 类型转换 + 必填校验）与 `.env_example`；消费者从 `@config/<domain>` 取，不要直接读 `process.env`；改完跑 `check-layers.js`。

**改表结构**：新表不用管（`sync()` 自动建）；**索引与外键写进模型**——索引对已存在的表**重启即补**，但**外键只对「建表那一刻」生效**（老库的表不会被补上，靠 `scripts/reconcile-schema.js` 批量对齐，默认 dry-run）；新列 / ENUM 值写进 `scripts/sync-schema.js`，部署时执行；涉及图片引用的变更按「图片系统」一节的顺序跑迁移。结构出处的完整规则与实测基线见 [deploy/schema.md](../deploy/schema.md)。

**新增定时任务**：写 `jobs/<name>.js`（导出 `run()`，自带进度与失败日志、失败返回 `false` 不抛）→ 在 `jobs/index.js` 登记间隔、是否启动即跑、依赖谁成功 → 需要手工入口就在 `scripts/` 加一个 CLI 壳（`module-alias` + `dotenv` + 退出码）。内部阈值留在任务文件里，不进 `config/`。**任务里不写多表级联删除**：挑候选 + 事务内重读确认后委派给 `services/`（样板见判据 4）。

## 相关文档

- 仓库根 [AGENTS.md](../AGENTS.md)：生产环境清单、部署流程、开发惯例（部署只走 GitHub 推送这一条路径）
- 仓库根 [README.md](../README.md)：生产部署最小清单、Node/系统 CA 基线、PM2 重启方式
- [deploy/schema.md](../deploy/schema.md)：数据库结构基线与对账（外键生成规则、遗留对象清单、reconcile 脚本用法与回滚）
- [deploy/astro.md](../deploy/astro.md)：前台 Astro 的 nginx / PM2 配置与回滚、上传链路的三层上限、日志与运行时环境
- [deploy/backup.md](../deploy/backup.md)：备份 cron 配置、恢复与异机迁移步骤
- [frontend/home/README.md](../frontend/home/README.md) · [frontend/admin/README.md](../frontend/admin/README.md)：两个前端的开发说明
