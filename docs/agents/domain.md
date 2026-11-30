# Domain Docs

工程技能在探索代码库时，如何消费本仓库的领域文档。

## 探索前先读这些

- 根目录的 `GLOSSARY.md`，或
- 根目录的 `GLOSSARY-MAP.md`（如果存在）：它指向每个上下文各自的 `GLOSSARY.md`，读与当前主题相关的那些。
- `docs/adr/`：读与当前改动区域相关的 ADR。

如果这些文件不存在，**静默继续**。不要提示缺失，也不要主动建议先创建。`/domain-modeling` 技能（通过 `/grill-with-docs` 和 `/improve-codebase-architecture` 到达）会在术语或决策真正确定时按需创建。

## 文件结构

本仓库是单上下文：

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-....md
│   └── 0002-....md
├── server/
└── frontend/
```

如果以后根目录出现 `GLOSSARY-MAP.md`，说明切到了多上下文：按它指向的每个 `GLOSSARY.md` 分别读，并同时看 `docs/adr/` 与各上下文的 `docs/adr/`。

## 使用词汇表里的词

输出里命名领域概念时（issue 标题、重构提案、假设、测试名），使用 `GLOSSARY.md` 里定义的词，不要漂移到词汇表明确回避的同义词。

如果需要的概念还不在词汇表里，这是一个信号：要么你在发明项目不用的语言（重新考虑），要么存在真实缺口（记下来，交给 `/domain-modeling`）。

## ADR 冲突要显式指出

如果输出与现有 ADR 矛盾，不要静默覆盖，显式写出：

> _与 ADR-0007（event-sourced orders）矛盾，但值得重新讨论，因为……_
