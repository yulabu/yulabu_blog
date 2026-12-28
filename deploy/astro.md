# 前台 Astro 群岛架构部署（2026-09 重构后）

frontend/home 已从 Vue 3 SPA 迁移为 Astro 7 群岛架构（混合渲染：静态预渲染 + 文章/专栏页 SSR）。
admin 与 server 不变。本文记录 home 的构建产物形态、pm2/nginx 配置与上线/回滚步骤。

## 一、产物形态

```
frontend/home/dist/
├── client/     # 静态资源：预渲染页面 HTML、/_astro/* 带哈希资源、public/ 拷贝（cursor、og-image.jpg 等）
└── server/entry.mjs   # SSR 入口（@astrojs/node standalone 模式）
```

渲染分工：
- 构建时预渲染（纯静态）：`/`、`/archive`、`/about`、`/friends`、`/columns`、`/diary`、404 除外
  - **这些页面的内容在构建阶段就从后端取好、烘焙进 HTML**（`src/utils/serverData.ts`），产物 HTML 里就有真实文章/标签/专栏/日记/友链，首屏不再先闪「加载中」空壳
  - **构建时必须后端可达**（pm2 blog-server 在跑）。取数失败不会让构建失败（fail-soft，打印 `[serverData]` 告警），但那一页会退化成空壳 + 客户端取数，丢掉预渲染红利 → 部署时留意构建日志有没有 `[serverData]`
  - 新内容无需重建：岛挂载后按指纹静默对账（`src/utils/liveData.ts`），数据一致则完全不动 DOM
- 按需 SSR（prerender = false）：`/post/[id]`、`/columns/[id]`、`/404`
  - 服务端 fetch 本机后端拼完整 HTML（per-post og:title / og:image / canonical）
  - 后端不可达或文章不存在 → Astro.rewrite('/404')
- 页面骨架 `components/astro/PageFrame.astro` 只剩「刊头 + 内容容器」：`framed`（默认）给内容页统一的 1120px 阅读宽度，`framed={false}` 的页面自己给容器。**个人卡片与 300px 左栏已在 2026-11 删除**（连同 `transition:persist="personal-card"`）；旧的部署检查项「左栏 persist key 必须一致」随之作废

SSR 取数环境变量：`API_BASE_URL`（默认 `http://127.0.0.1:3000/api`）。
standalone 产物**不自动读 .env**，必须由 pm2 环境变量注入。

## 二、pm2 配置

新增进程 `blog-web`（与 blog-server 并存）：

```bash
cd /var/www/yulabu_blog/frontend/home
pm2 start dist/server/entry.mjs --name blog-web \
  --max-memory-restart 300M \
  --update-env
pm2 save
```

环境变量（写入 pm2 env，或用 ecosystem 文件）：

```
HOST=127.0.0.1
PORT=4321
API_BASE_URL=http://127.0.0.1:3000/api
```

注意：
- HOST 必须是 127.0.0.1（只对内，nginx 反代）；PORT 4321 与现有 3000 不冲突
- `--max-memory-restart 300M` 兜底（服务器仅 1G 内存，上线后用 `free -h` 观察）
- pm2 save 固化进程列表，重启机器后随 pm2-root.service 自动拉起

## 三、nginx 改造（yulabu 站点）

原「全静态 + try_files /index.html」改为「静态优先 → 未命中反代 SSR」：

```nginx
server {
    # ... server_name / 证书 / gzip 等保持不变 ...

    root /var/www/yulabu_blog/frontend/home/dist/client;

    # /api、/uploads 反代 127.0.0.1:3000 —— 不变

    # 带哈希的静态资源：强缓存（Astro 已加 immutable 头，这里双保险）
    location /_astro/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # 先找静态文件（预渲染页面），找不到交给 SSR
    location / {
        try_files $uri $uri/ @ssr;
    }

    location @ssr {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

要点：
- 旧配置的 `try_files ... /index.html`（SPA History 路由兜底）**必须移除**，否则所有路径都会命中 index.html
- yulabu 与 blog.yulabu.cn 共用该 server 块（server_name 不变）
- admin 站点不动
- **`client_max_body_size 30m` 必须保留**（`/etc/nginx/sites-available/yulabu` 与 `yulabu-admin` 都配了）：后台在 admin 域名下上传图片，走的就是这两个 server 块的反代；nginx 默认只有 1m，缺这行会把上传请求直接拦成 HTML 413，前端只能显示「上传失败」，后端的具体提示根本到不了浏览器。30m 覆盖单张 25MB 加 multipart 开销
- 改完：`sudo nginx -t && sudo systemctl reload nginx`

## 四、上线步骤

```bash
# 0. 本地验证通过后提交，服务器拉取
cd /var/www/yulabu_blog && git pull

# 1. 构建前台（服务器上直接 build；内存峰值与 vite build 同量级）
cd frontend/home && npm install && npm run build

# 2. 启动/重启 SSR 进程
pm2 restart blog-web || pm2 start dist/server/entry.mjs --name blog-web --max-memory-restart 300M --update-env

# 3. nginx 切流量（首次上线才需要；改前备份 /etc/nginx/sites-available/yulabu）
sudo nginx -t && sudo systemctl reload nginx

# 4. 验证
curl -s https://blog.yulabu.cn/ | grep -o '<title>[^<]*</title>'          # 首页静态
curl -s https://blog.yulabu.cn/post/<真实id> | grep -E 'og:title|og:image' # 文章 SSR + per-post OG
curl -s -o /dev/null -w '%{http_code}\n' https://blog.yulabu.cn/post/999999  # 应为 404
free -h && pm2 monit                                                        # 内存观察
pm2 logs blog-web --err
```

## 五、回滚（10 分钟内）

```bash
# 1. nginx 恢复旧静态配置（改前务必备份），reload —— 流量立即回到纯静态
sudo cp /etc/nginx/sites-available/yulabu.bak /etc/nginx/sites-available/yulabu
sudo nginx -t && sudo systemctl reload nginx

# 2. 停 SSR 进程（可选，回滚期间不耗内存）
pm2 delete blog-web

# 3. 代码回退到迁移前 tag 并重建旧 SPA
cd /var/www/yulabu_blog && git checkout <迁移前tag>
cd frontend/home && npm install && npm run build
```

上线前先打 tag：`git tag pre-astro-migration && git push origin pre-astro-migration`

## 六、日常变更

- 仅前台代码变更：git pull → `cd frontend/home && npm run build` → `pm2 restart blog-web`（SSR 包变更需重启；纯静态产物不重启也会生效，但统一重启最稳）
- 发新文章/改文章：**无需任何构建与重启**（文章页是 SSR 实时渲染）
- admin / server 变更流程不变

## 七、上传限制（改任一层都要三层一起看）

| 层 | 位置 | 当前值 |
| --- | --- | --- |
| nginx 请求体 | `/etc/nginx/sites-available/yulabu`、`yulabu-admin` 的 `client_max_body_size` | 30m |
| 单张图片 | `server/.env` 的 `UPLOAD_MAX_SIZE`（默认 25MB） | 25MB |
| 单请求总量 | `server/.env` 的 `UPLOAD_MAX_TOTAL_SIZE`（默认 100MB） | 100MB |
| 单请求张数 | `server/.env` 的 `UPLOAD_MAX_FILES`（默认 50） | 50 |
| 前端分片 | `frontend/admin/src/utils/imageUpload.ts` 的 `UPLOAD_CHUNK_MAX_FILES` / `UPLOAD_CHUNK_MAX_BYTES` | 10 张 / 8MB |
| 单张像素 | `server/services/image/store.js` 的 `MAX_INPUT_PIXELS` | 8000 万 |
| JSON 请求体 | `server/app.js` 的 `express.json({ limit })`（正文以 JSON 提交） | 2mb |

- admin 的上传（文章编辑器粘贴/上传多张、封面与图片管理导入队列）由前端**分片串行**发送，每片 ≤10 张且 ≤8MB——单个超大文件独占一片（不切分），所以单片请求体最大就是单张上限 25MB，落在 nginx 的 30m 与后端 100MB 之内
- nginx 若小于单张上限，超限时用户看到的是 nginx 的 HTML 413（前端只显示「上传失败」），后端写好的文案被跳过
- 文件字节与像素是两道独立限制：25MB 的图仍可能像素过大（高压缩），后端按 8000 万像素拒绝并提示「图片像素过大」
- 长正文走 JSON（2mb），图片走 multipart，两者额度互不影响

## 八、日志与运行时环境（2026-09 补）

应用只往 stdout/stderr 写，由 PM2 收集——**不自己写文件日志**（避免自管轮转与并发写）。完整策略（哪些记、行格式）见 `server/README.md` 的「错误处理与日志」。

| 日志 | 位置 | 内容 |
| --- | --- | --- |
| 应用错误 | `/root/.pm2/logs/blog-server-error.log` | 5xx（含 AppError(5xx) 与 DB 连接类 503）、限流命中 warn |
| 应用常规 | `/root/.pm2/logs/blog-server-out.log` | 启动、GC / 统计聚合 / 访问日志清理、备份进度 |
| 前端 SSR | `/root/.pm2/logs/blog-web-{out,error}.log` | Astro SSR 进程输出 |
| 请求级 | nginx access log | 状态码 / IP / UA / 耗时（4xx 只看这里，应用层刻意不记） |
| 备份作业 | `/var/log/blog-backup.log`（cron 重定向） | 每日 04:00 备份 CLI |

维护命令（**pm2-logrotate 已于 2026-10-01 装好**：`max_size 10M` / `retain 7` / `compress true`，并已 `pm2 save`；**`NODE_ENV` 仍未设**，见下面第 2 条）：

```bash
# 1) 日志轮转（已装，下面是当时的命令，供新环境/重装时照抄）
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
pm2 set pm2-logrotate:compress true
pm2 save          # 模块与进程列表一起持久化，重启后仍生效

# 2) 固定 NODE_ENV=production（Express 默认处理器在 production 下不把堆栈写进响应体；
#    本项目自己的 errorHandler 从不外发堆栈，所以这条属补强而非必需）
NODE_ENV=production pm2 restart blog-server --update-env
pm2 save

# 3) 排查错误（应用只记 5xx，4xx/429 看 nginx access log）
pm2 logs blog-server --err
grep '^\[err\]' /root/.pm2/logs/blog-server-error.log | tail -50
```

日志行格式（唯一出处 `server/utils/log.js`，**每行都带** +08:00 偏移以便与 nginx 对上；level 后只有一个空格，改动格式要跑 `server/scripts/check-errors.js`）：

```
[info] 2026-09-29T20:15:03.123+08:00 [daily-stat] 已聚合 12 天
[err] 2026-09-29T20:15:03.123+08:00 GET /api/admin/backups 500 ip=203.0.113.7 name=SequelizeConnectionRefusedError :: <message> + 堆栈
[warn] 2026-09-29T20:15:03.123+08:00 限流命中 login ip=203.0.113.7 POST /api/auth/login
```

- 任务/备份/抓图失败也是 `[err]`/`[warn]` 行（带 `[tag]`），所以 `grep '^\[err\]'` 能一次抓到请求内外所有失败
- `pm2 flush blog-server` 会清空日志文件（排查前先确认不需要保留现场）
- 临时排查完记得 `start` 时用 `--time` 可给 PM2 自己的输出加时间戳；应用侧的日志行本来就有时间戳，不依赖它

### 启动顺序与失败策略（2026-10 起）

后端启动顺序：`sequelize.sync()` → `scripts/sync-schema.js` → 定时任务 → **最后才 `app.listen()`**。语义是「端口开着 = 服务可用」——改前 listen 在最前面，数据库没起来时端口已经接受连接、接口全 503，属说不清状态的半死态。

任一步失败（含端口占用）都会记 `[err]` + 堆栈后 `process.exit(1)`，交 PM2 重启。因此**要给 PM2 配退避**，否则 DB 长时间不可用时会变成紧凑重启循环：

```bash
cd /var/www/yulabu_blog/server
pm2 delete blog-server
pm2 start app.js --name blog-server --exp-backoff-restart-delay=2000
pm2 save
```

排查启动问题：`pm2 logs blog-server --out` 看是否有 `[err] [server] 启动失败` 或 `[err] [server] 端口 … 监听失败`；重启窗口内 nginx 会 502、前台文章页（SSR）短暂返回 404——这是「宁可连接被拒，也不假装活着」的预期代价。

## 九、前台改动的视觉回归对照（2026-10 起）

重构/改版前台时，「视觉没变」不能靠肉眼。可复用的做法（本次分层重构就是这样逐页验的）：

1. **留一份改造前的产物**：在动手前 `git stash push -- frontend/home` → `npm run build` →
   `cp -R dist .baseline-dist` → `git stash pop`。（直接改目录名 `dist` 会被 .gitignore 忽略，
   但 `.baseline-dist` 不会，收尾时记得删。）
2. **起两个预览 + 一个代理**：`node .baseline-dist/server/entry.mjs`（PORT=4321）与
   `node dist/server/entry.mjs`（PORT=4322）各起一份；预览服不带 `/api` 反代，用一个 20 行的
   本地代理把 `/api`、`/uploads` 转到 `:3000`（否则岛内取数失败，两侧都会退化，对照失去意义）。
   `.baseline-dist` 的 SSR 依赖外置包，必须放在 frontend/home 目录内才能解析到 node_modules。
3. **采集「计算样式签名」而不是截图**：用浏览器工具对每页每个元素（`body *`）取
   `getComputedStyle` 的 70 余项属性 + `getBoundingClientRect`，写成 JSON 落盘，再逐元素对账。
   比截图更精确（能定位到具体属性）且不受渲染时机影响。三个必须归一化的噪声源：
   - 打字机刊头（`.banner` 内文本长度随时间变化）→ 跳过几何、只比其余样式；
   - 动画（`.wave`）→ 跳过盒模型；
   - 第三方注入（giscus iframe、按需加载的动画光标、外链头像是否加载成功）→ 比对前隐去/剔除。
4. **结构按标签序对齐**：类名重构（`category-tag` → `ui-chip`）不该算视觉变化，
   所以结构比对只看 `tagName` 序列，视觉差异交给第 3 步的逐项比对。
