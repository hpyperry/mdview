# mirador 文档地图

这里是当前文档的入口。mirador 是单文件、离线、零外部请求的只读目录/工作区浏览
服务器，Markdown 是一等渲染能力；产品入口见根目录的
[`README.md`](../README.md)，改动指南见 [`AGENTS.md`](../AGENTS.md)，术语表见
[`GLOSSARY.md`](../GLOSSARY.md)，版本变化见 [`CHANGELOG.md`](../CHANGELOG.md)。

## 按用途查找

| 目录 | 内容 | 入口 |
|---|---|---|
| `architecture/` | 当前架构总览与 ADR 决策记录 | [overview.md](architecture/overview.md) · [ADRs](architecture/adr/README.md) |
| `guides/` | 安装/运行/Trust、渲染边界、代码块专项、本地构建卫生 | [install.md](guides/install.md) · [advanced.md](guides/advanced.md) · [code-blocks.md](guides/code-blocks.md) · [build-hygiene.md](guides/build-hygiene.md) |
| `manual/` | 面向使用者的功能手册与截图 | [README.md](manual/README.md) |
| `reference/` | 功能矩阵与追踪编号 | [features.md](reference/features.md) |
| `../tests/` | 自动化套件、feature/fix 人工复测文档与夹具 | [tests/README.md](../tests/README.md) · [fixtures/README.md](../tests/fixtures/README.md) |
| `testing/` | 当前自测记录、浏览器验收报告与截图证据 | [selftest.md](testing/selftest.md) · [reports/README.md](testing/reports/README.md) · [agent-guide.md](testing/agent-guide.md) |
| `research/` | 历史研究笔记：comrak 差分、旧浏览器兼容审计 | [comrak-vs-markdown-it.md](research/comrak-vs-markdown-it.md) · [legacy-engine-compatibility.md](research/legacy-engine-compatibility.md) |
| `archive/` | 历史 Python 台账、旧浏览器验收、已完成的重写计划与旧名时期记录 | [README.md](archive/README.md) |
| `releases/` | 版本发布说明（旧版本保留更名前的 `mdview` 名称） | [3.3.0.md](releases/3.3.0.md) · [3.2.0.md](releases/3.2.0.md) · [3.1.1.md](releases/3.1.1.md) · [3.1.0.md](releases/3.1.0.md) · [3.0.4.md](releases/3.0.4.md) · [3.0.3.md](releases/3.0.3.md) · [3.0.2.md](releases/3.0.2.md) · [3.0.1.md](releases/3.0.1.md) · [3.0.0.md](releases/3.0.0.md) · [2.6.0.md](releases/2.6.0.md) · [2.5.2.md](releases/2.5.2.md) · [2.5.1.md](releases/2.5.1.md) · [2.5.0.md](releases/2.5.0.md) · [2.4.0.md](releases/2.4.0.md) · [2.3.0.md](releases/2.3.0.md) · [2.2.3.md](releases/2.2.3.md) · [2.2.2.md](releases/2.2.2.md) · [2.2.1.md](releases/2.2.1.md) · [2.2.0.md](releases/2.2.0.md) · [2.1.0.md](releases/2.1.0.md) · [2.0.1.md](releases/2.0.1.md) |
| `agents/` | Agent skills 配置：Issue tracker、triage 标签、domain docs | [issue-tracker.md](agents/issue-tracker.md) · [triage-labels.md](agents/triage-labels.md) · [domain.md](agents/domain.md) |
| `index.md` + `preview/` | 作为服务根时使用的示例文档与夹具，不是产品文档 | [index.md](index.md) · [preview/](preview/) |

## 文档状态

- **current**：描述当前实现，改代码时优先依据它。`README.md`、`AGENTS.md`、
  `GLOSSARY.md`、`architecture/overview.md`、`architecture/adr/`（状态为 accepted 且
  未被取代的部分）、`guides/`、`manual/`、`reference/features.md`、`testing/`。
- **historical**：归档内容与旧发布说明，保留当时的命令、计数、旧名 `mdview` 与行为，
  不代表当前实现。`archive/`、`releases/`、`CHANGELOG.md`、ADR 中标记为 superseded
  或“部分由新 ADR 取代”的段落、`research/` 里的旧审计。
- **fixture**：用于演示渲染、目录、源码、搜索和二进制处理的样例。`index.md`、
  `guides/` 与 `preview/` 中的文件同时也是 `--root docs` 的演示内容。

项目于 2026-12-19 由 `mdview` 更名为 `mirador`，不保留旧名兼容；历史文档中的旧名、
旧配置目录与旧查询标记只用于追溯。

## 维护规则

1. 改变用户可见行为时，更新 [`reference/features.md`](reference/features.md) 对应行的
   验收口径与测试映射；新功能追加新编号，不重排旧编号。
2. 每个 feature/fix 在 `tests/fixtures/<slug>/README.md` 留一份人工复测文档；有夹具
   时目录可服务，纯修复可只放 README。PR 与受影响 `F-xx` 链接它；`docs/testing/`
   只放执行记录与报告。
3. 做出难以回退、且未来读者会问“为什么”的选择时，新增 ADR；ADR 放在
   [`architecture/adr/`](architecture/adr/)，并更新相关指南。新 ADR 要明确写出它取代
   或修订了旧 ADR 的哪一部分，并在 ADR 索引同步状态。
4. 测试结果写入 [`testing/`](testing/)；自动化命令、临时服务、fixture 与浏览器证据
   见 [`testing/agent-guide.md`](testing/agent-guide.md)。被新报告取代的旧报告和
   证据文件夹应删除，不留在现行索引里。
5. 文档内部链接由 `node tests/check-doc-links.mjs` 检查；移动文档后必须同时更新
   所有相对链接。
6. 历史文档不重写行为；如需修正，只加“历史说明”并指向当前文档。
