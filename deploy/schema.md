# 数据库结构基线与对账

本文是「库结构到底由谁说了算」的落地说明与实测基线，配合 `server/scripts/sync-schema.js`（补列 / ENUM）与
`server/scripts/reconcile-schema.js`（补外键，2026-10 新增）使用。改结构前先读本文。

## 结构出处规则（三条，必须一起读）

1. **列 / 索引 / 外键都声明在模型里**（`server/models/*.js` 的 `indexes`、`server/models/index.js` 的关联）。
   `sequelize.sync()` 启动时：表不存在就建表（**建表那一刻内联外键**）、对已存在的表**补齐模型声明但库里缺失的索引**。
2. `sync()` **不补列、不追加 ENUM 值** —— 这两类漂移归 `server/scripts/sync-schema.js`（幂等，可重复执行）。
3. **`sync()` 不给已存在的表补外键**：关联声明是在表建好之后才加的（如 `Post.belongsTo(Image)`），
   重启不会产生任何 ALTER。因此 **「模型里声明了关联」≠「库里一定有外键」**——同一份代码，
   老库 / 新库 / 开发机 / 生产的外键集合可能不同。2026-10 起新增 `reconcile-schema.js`
   专门把这类差异补齐（默认 dry-run）。

推论（选择结构方案时的默认取向）：**以「模型在当前代码下建表会建成什么样」为唯一基准**，
老库按它对齐，而不是反过来让模型迁就库里的历史形态。

## 2026-12 增量列：admin.admin_role / admin.token_version

| 列 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `admin.admin_role` | `ENUM('admin','super')` | 存量行补列时 `super`；模型新建 `admin` | 高敏操作只给 super |
| `admin.token_version` | `INT UNSIGNED` | `0` | 改密时 +1，旧令牌立即失效 |

由 `sync-schema.js` 幂等补列（启动顺序：sync → sync-schema → 监听端口），无数据迁移。老库补 `admin_role` 时先以 `DEFAULT 'super'` 回填存量行，随后立即把列默认值改回 `admin`——存量管理员保住 super，此后新行一律最小权限；新库由 `sync()` 按模型建表（默认 `admin`），`seed.js` 创建的初始管理员显式 `super`。两条路径的最终结构一致。

手工等价 SQL：

```sql
ALTER TABLE `admin`
  ADD COLUMN `admin_role` ENUM('admin','super') NOT NULL DEFAULT 'super' COMMENT '角色：super 可执行高敏操作' AFTER `admin_avatar`,
  ADD COLUMN `token_version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '令牌版本号，改密时 +1 使旧令牌失效' AFTER `admin_role`;
ALTER TABLE `admin`
  MODIFY COLUMN `admin_role` ENUM('admin','super') NOT NULL DEFAULT 'admin' COMMENT '角色：super 可执行高敏操作';
```

回滚需同时回退代码并 `DROP COLUMN token_version, DROP COLUMN admin_role`；只删列会让认证中间件查不到版本号，所有令牌失效。

## 2026-12 多标签：post_tag 关联表

文章与标签从「单分类列」升级为多对多关联表；旧列保留不删、不回写。

| 列 / 结构 | 说明 |
|---|---|
| `post_tag_id` | BIGINT UNSIGNED AUTO_INCREMENT 主键 |
| `post_id` | BIGINT UNSIGNED NOT NULL，文章 id |
| `tag_id` | BIGINT UNSIGNED NOT NULL，标签 id |
| `created_at` / `updated_at` | DATETIME NOT NULL |
| 唯一索引 | `(post_id, tag_id)`（Sequelize belongsToMany 生成） |
| 索引 | `tag_id` |
| 外键 | `post_id → post.post_id`、`tag_id → Tag.tag_id`，均 ON DELETE CASCADE ON UPDATE CASCADE |

- **`post.post_category_id` 保留不删**：旧代码回滚时仍能读它；新版代码不再读写这一列。
- **建表**：`models/PostTag.js` 由 `sequelize.sync()` 建表；上线前手动跑回填脚本时 `PostTag.sync()` 也会建表（含索引与外键）。
- **回填（幂等）**：启动时 `sync-schema` 会自动执行同一份回填（幂等，重启即完成迁移，不会出现标签计数全 0）；下面的独立脚本用于手动预检/单独执行：

```bash
cd /var/www/yulabu_blog/server
node scripts/backfill-post-tags.js
node scripts/reconcile-schema.js            # dry-run 应为 0 待补；若 post_tag 外键缺失按提示 --apply
```

`backfill-post-tags.js` 把每条 `post.post_category_id` 非空的文章写成一条 `post_tag`（`INSERT IGNORE`，重复执行新增 0 行，并输出仍缺条数）。回滚：代码回退到旧版即可继续读 `post_category_id`；迁移后新建/改标签的文章在旧版下没有分类（旧列不回写），需要保留时可手工补 `post_category_id`；`post_tag` 表可保留或 DROP。

## 2026-10-01 实测基线（只读 information_schema）

「全新库」= 空库上跑 `sequelize.sync()` 建出的结构，即**代码当前声明的基准**；
老库（本机开发库 / 生产）按它对齐。三者的差异就是「结构随建表时刻漂移」的证据。

> 对齐进度：**本机开发库 2026-10-01 已补齐**（3 行 `visit_log` 孤儿置 NULL → `--apply` 补 5 项）、
> **生产 2026-10-02 已补齐**（备份 → dry-run → `--apply` 补 4 项，复核 8/8，见下节）。
> 下表是首次实测（2026-10-01）时的对照快照，保留以说明漂移是怎么发生的。
> 2026-12 新增 `post_tag` 表后，全新库为 13 张表 / 10 个外键（上节）。

| 项 | 全新库（基准） | 本机开发库 | 生产 |
|---|---|---|---|
| 表清单 | 12 张（`Tag` `admin` `blog_column` `column_post` `daily_stat` `diary` `friend_link` `image` `post` `post_image` `setting` `visit_log`） | 15 张 = 12 + `post_comment`(3 行) + `notice`(0) + `status`(0) | 13 张 = 12 + `moment`(0 行，无任何代码引用) |
| 外键 | **8 个**（见下） | 4 个：`column_post`×2（CASCADE）、`post.post_category_id`（SET NULL）、`post_comment.post_id`（CASCADE，遗留表自带） | 4 个：`column_post`×2（CASCADE）、`post.post_category_id`（SET NULL）、`visit_log.post_id`（SET NULL） |
| 相对基准缺哪些外键 | — | 5 个：`post.cover_image_id`、`diary.cover_image_id`、`post_image.post_id`、`post_image.image_id`、`visit_log.post_id` | 4 个：`post.cover_image_id`、`diary.cover_image_id`、`post_image.post_id`、`post_image.image_id` |
| 待补项的脏数据（孤儿引用） | — | `visit_log.post_id` 有 **3 行**孤儿（指向已不存在的文章）→ 该项会被脚本挡住 | 4 项**全部 0 孤儿**（2026-10-01 校验）→ 可安全补齐 |
| 重复索引 | 无 | `post_image` 两对（下详） | `post_image` 两对（同左） |
| **现状（填平后）** | 8 个外键 | **8 个**（+ 遗留表 `post_comment.post_id` 一条 CASCADE）；dry-run 0 待补 | **8 个**；dry-run 0 待补 |

全新库的 8 个外键（`reconcile-schema.js` 的 `FK_TARGETS` 逐字对应）：

| 外键 | ON DELETE / ON UPDATE |
|---|---|
| `column_post.column_id → blog_column.column_id` | CASCADE / CASCADE |
| `column_post.post_id → post.post_id` | CASCADE / CASCADE |
| `post.post_category_id → Tag.tag_id` | SET NULL / CASCADE |
| `post.cover_image_id → image.image_id` | SET NULL / CASCADE |
| `diary.cover_image_id → image.image_id` | SET NULL / CASCADE |
| `visit_log.post_id → post.post_id` | SET NULL / CASCADE |
| `post_image.post_id → post.post_id` | CASCADE / CASCADE |
| `post_image.image_id → image.image_id` | **NO ACTION** / CASCADE（列 NOT NULL，不能 SET NULL） |

重复索引（两个环境都有、都不影响正确性，只占空间）：`post_image` 上 `post_image_unique` 与
`post_image_post_id_image_id` 同列 `(post_id, image_id)`、`idx_image_id` 与 `post_image_image_id`
同列 `image_id`——早期 `sync-schema` 建表 + `sync()` 只补不删共同造成。

### 遗留对象（无模型、无迁移、**各环境不是同一批**）

| 环境 | 对象 | 行数 | 说明 |
|---|---|---|---|
| 本机开发库 | `post_comment` | 3 | giscus 之前自托管评论时代的表（列含 github_id / github_login …），代码零引用 |
| 本机开发库 | `notice` | 0 | 早期「公告」雏形，从未接线 |
| 本机开发库 | `status` | 0 | 列形态像早期「说说 / 日记」原型，已被 `diary` 取代 |
| 生产 | `moment` | 0 | 列 `moment_content / moment_image / moment_status`，同样是早期「动态」原型；代码零引用 |

**注意**：本机有 `post_comment` / `notice` / `status` 而生产没有；生产有 `moment` 而本机没有
——两边的历史路径不同，「遗留表」不是同一批，清理必须**逐环境**决策，不要照着一份清单删。

**决策（2026-10 第二轮，用户已确认）**：遗留表与重复索引**本轮不动**，只登记。
`reconcile-schema.js` 明确不碰它们（删除 `post_comment` 意味着丢掉那 3 行旧评论，需单独决策与单独脚本）。

### 一处有意保留的非对称

`blog_column.cover_image_id` 没有关联声明（`Column` 未 `belongsTo(Image)`，只有 `Post` / `Diary` 有），
所以**新库也没有它的外键**，`reconcile-schema.js` 同样不补它——保持「新库什么样、老库就什么样」的口径一致。
若将来专栏封面也要用缩略图，加关联声明时要意识到：这只对新库生效，老库靠 reconcile 脚本补。

## 无消费者的导出（登记，不清理）

以下符号导出但仓库内无消费者（注释里说是留给验证脚本的，目前没有测试框架），保留以免与将来的手工脚本冲突：
`middleware/rateLimiter.js` 的 `isLoopbackIp`、`jobs/index.js` 的 `GC_INTERVAL_MS` / `STAT_INTERVAL_MS`、
`utils/uploadUrl.js` 的 `UPLOAD_URL_PREFIX`、`utils/imageRefTypes.js` 的 `REF_TYPES`、
`services/backup/lock.js` 的 `LOCK_PATH` / `LOCK_STALE_MS`、`services/auth/password.js` 的 `COST`、
`services/image/refs.js` 的 `REFERENCE_SOURCES`。

## 生产对账结果（2026-10-01，只读）

对账时部署版本：`f856daa`（与本机一致）。数据量：`post` 13 / `image` 98 / `diary` 4 / `post_image` 77 / `visit_log` 66。

- **生产缺 4 个外键**（都在图片系列，表建好之后才加的关联）：`post.cover_image_id`、`diary.cover_image_id`、`post_image.post_id`、`post_image.image_id`
- **这 4 项的孤儿引用校验全部为 0** → `reconcile-schema.js --apply` 可安全补齐（不会触发跳过项）
- `post_image` 的重复索引与全新库/本机一致（见上表）；生产另有 `moment` 这张无引用的遗留表
- 生产已有 `visit_log.post_id` 外键（SET NULL）——说明它的 `visit_log` 建表时关联已声明；本机缺这个外键且有 3 行孤儿数据

**已执行（2026-10-02，部署版本 `3e0446d`）**：按「备份 → dry-run → apply → 复核」补齐了这 4 个外键——

- 备份：`node scripts/backup.js` → `blog-20261002-001046.sql.gz`（51.2 KB，`gzip -t` 通过）
- dry-run：已存在 4、待补 4、挡住 0、跳过 0；`--apply` 一次成功（exit 0）
- 实际约束名（回滚用）：`fk_diary_cover_image_id`（`diary`）、`fk_post_cover_image_id`（`post`）、
  `fk_post_image_post_id`（`post_image`）、`fk_post_image_image_id`（`post_image`）；
  回滚 = 逐个 `ALTER TABLE <表> DROP FOREIGN KEY <名>;`
- 复核：dry-run 复跑 → 已存在 8、待补 0；information_schema 逐条与上表基准一致（含 `post_image.image_id` 的
  NO ACTION）；MariaDB 为 `post.cover_image_id` / `diary.cover_image_id` 自动建了同名索引（这两列此前无索引）；
  四项孤儿仍为 0；数据量不变（post 13 / image 98 / post_image 77 / diary 4 / blog_column 2）；重启后 err 日志 0 条
- **之后的行为变化（登记）**：删 image 行的两条路径（`services/image/remove.js` 的单删批删、`jobs/imageGc.js` 的 GC）
  正常路径不变（都有应用层引用守卫 + 写前重查），但竞态下若图仍被 `post_image` 引用会**硬报 1451**（此前是静默悬挂）；
  同期 `imageGc` 的删除顺序已改为「先删行、再删文件」（提交 `b303289`），避免这种失败留下「记录在、文件没了」

## reconcile-schema.js 用法（先读再跑）

```bash
cd server
node scripts/reconcile-schema.js            # dry-run：只报告「会补什么 / 跳过什么」，不执行
node scripts/reconcile-schema.js --apply    # 执行补齐（先校验孤儿引用，发现即跳过该项）
```

- 只补**模型已声明关联**的外键：`post.cover_image_id`、`diary.cover_image_id`、
  `post_image.post_id`、`post_image.image_id`、`visit_log.post_id`、
  `post_category_id` 与 `column_post` 的两条（这两组老库里通常已有，脚本只做幂等确认）；
  语义按 Sequelize 默认（可空 `belongsTo` → `ON DELETE SET NULL`；NOT NULL 的 `post_image.image_id` → `NO ACTION`）
- 幂等：存在性判定用 `(表, 列, 被引用表)` 而非约束名，重复执行第二次报告 0 变更
- 执行前建议先 `node scripts/backup.js`；回滚 = 对脚本报告的每个约束名执行
  `ALTER TABLE <表> DROP FOREIGN KEY <约束名>;`
- **两库现状（填平后）**：本机（2026-10-01）与生产（2026-10-02）dry-run 均为「已存在 8、待补 0、挡住 0」。
  历史情况保留在上述基线表：本机曾 4 项待补 + 1 项被 `visit_log.post_id` 的 3 行孤儿挡住（那 3 行的 post_id 后来置 NULL），
  生产曾缺 4 项、0 被挡。将来再出现「模型加了关联、老库没跟上」时，照本节的顺序重跑即可

## 2026-11 图片尺寸列（日记照片墙）

- `image.width` / `image.height`：`INT UNSIGNED NULL`，原图 **EXIF 旋转后**的像素；纯增量列，可空，无数据迁移。
- 新上传由 `services/image/store.js` 的 sharp 输出信息写入；历史图用 `node scripts/backfill-image-dimensions.js` 幂等回填（只补 null/0，读 uploads 原图；缺文件跳过并记 warn）。
- 部署顺序：`node scripts/sync-schema.js` → `node scripts/backfill-image-dimensions.js` → `pm2 restart blog-server`（sync-schema 启动时也会自动跑，但回填需要列先存在，故先手动跑一次）。
- 公开日记接口新增 `coverWidth` / `coverHeight`；只作照片卡 img 的 width/height 在加载前预留（按列宽缩放、不裁切）；缺失/null 时按图片自身比例撑开。

## 2026-12 图片原始文件名与相对路径列（图片管理与自动匹配）

- `image.original_name`：`VARCHAR(255) NULL`，上传时的原始文件名（含扩展名）；`image.original_path`：`VARCHAR(512) NULL`，上传时的相对文件夹路径（不含文件名）。二列仅用于展示与自动匹配，不参与磁盘读写。
- 纯增量可空列，无数据迁移、不回填：存量行保持 NULL，后台显示为「历史图片」，且不参与正文图片匹配。
- 新上传自动写入；图片管理页批量导入经 multipart 字段 `original_paths`（与文件一一对应的 JSON 字符串数组）同时保存相对路径，DTO 校验长度一致、剥离控制字符并限长 512。
- 部署顺序：`node scripts/sync-schema.js`（幂等；启动时结构同步自动执行）→ `pm2 restart blog-server`；无需回填脚本，重复执行不会重复 ALTER。

手工等价 SQL：

```sql
ALTER TABLE `image`
  ADD COLUMN `original_name` VARCHAR(255) NULL COMMENT '原始文件名（含扩展名）' AFTER `thumb_path`,
  ADD COLUMN `original_path` VARCHAR(512) NULL COMMENT '上传时的相对文件夹路径（仅展示与匹配用）' AFTER `original_name`;
```

回滚需同时回退代码并 `DROP COLUMN original_path, DROP COLUMN original_name`。
