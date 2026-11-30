# Issue tracker：本地 Markdown

本仓库的 issue 和 spec 以 markdown 文件存放在 `.scratch/` 下。

## 约定

- 一个功能一个目录：`.scratch/<feature-slug>/`
- spec 是 `.scratch/<feature-slug>/spec.md`
- 实现 ticket 是一票一个文件：`.scratch/<feature-slug>/issues/<NN>-<slug>.md`，从 `01` 开始编号，不要合并成一个 tickets 文件
- 每个 issue 文件顶部用一行 `Status:` 记录 triage 状态（角色字符串见 `triage-labels.md`）
- 评论和对话历史追加到文件末尾的 `## Comments` 标题下

## 技能说「发布到 issue tracker」时

在 `.scratch/<feature-slug>/` 下新建文件（目录不存在就创建）。

## 技能说「取出相关 ticket」时

读取指定路径的文件。用户通常会直接给路径或 issue 编号。

## Wayfinding 操作

供 `/wayfinder` 使用。**地图**是一个文件，每个 **child** 是一个 ticket 文件。

- **地图**：`.scratch/<effort>/map.md`（Notes / Decisions-so-far / Fog 正文）
- **Child ticket**：`.scratch/<effort>/issues/NN-<slug>.md`，从 `01` 编号，正文写问题。顶部 `Type:` 行记录 ticket 类型（`research`/`prototype`/`grilling`/`task`）；`Status:` 行记录 `claimed`/`resolved`
- **阻塞**：顶部附近的 `Blocked by: NN, NN`。只有列出的文件全部 `resolved`，这个 ticket 才算 unblocked
- **Frontier**：扫描 `.scratch/<effort>/issues/`，找 open、unblocked、unclaimed 的文件；编号最小的先做
- **认领**：把 `Status:` 改成 `claimed` 并保存，再开始工作
- **解决**：在 `## Answer` 标题下追加答案，把 `Status:` 改成 `resolved`，再把一条上下文指针（要点 + 链接）追加到 `map.md` 的 Decisions-so-far
