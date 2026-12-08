# 代码与文档陈旧内容整理（2026-12-08）

- 关联：F-100 / F-110（不新增功能编号；本轮为 refactor + docs）
- 夹具：沿用 [`source-page-style`](../../../tests/fixtures/source-page-style/README.md)、
  [`doc-width-table`](../../../tests/fixtures/doc-width-table/README.md)
- 类型：test（后端/样式/文档；附浏览器计算样式对比）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `feat/comrak-baseline` @ `baa856f` + 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 格式 / clippy | `cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings` | 通过 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | ok（3 stylesheets, Chromium 88+） |
| 文档链接 | `node tests/check-doc-links.mjs` | 652 checked，0 missing |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=453 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 整理内容

### CSS 死规则与重复定义

`web/src/styles/app.css` 里同时留着旧外壳（三列/侧栏/780px）和新岛式外壳两套
规则，后写的规则覆盖前者，但旧规则仍占体积并继续影响选择器特异性：

- 删除旧 `.topbar`、旧 `.crumbs`、旧 `.main`、旧 `.content-card` 与旧 `.shell`
  的重复块；`position: relative` 合并进新 `.shell`。
- 删除旧 `.toc-inline`、`.toc-list a` 与 `.toc-h3` 规则。旧 `.toc-list a` 的
  特异性高于 `.toc-link`，实际一直在覆盖新 TOC 链接的 5px 内边距、12.5px 字号
  和 6px 圆角；删除后这些新值才真正生效。
- 删除 `.sidebar`、`html[data-sidebar]`、`html[data-sidebar-open]`、
  `.sidebar-toggle` 与 `.dir-head` 等已无输出的选择器。服务端测试仍保留
  `!html.contains("sidebar-toggle")` 作为回归钉子。
- 合并三处 `html.no-js .shell.has-toc` 与重复的 `.page-head`；
- 删除未使用的 `--nav-width`（两处）、`--radius-md`、`--radius-sm`、`--panel`。
  `--hl-*` 与 `--vscode-*` 由 vendored CSS 使用，保留。
- 把 `:root` 的 shell 变量并入第一段色板变量，减少一处重复 `:root`。

### 注释与文档

- `src/render.rs` 顶部从“ADR 0005/0007、语义跟随 VS Code/markdown-it”改为
  “ADR 0040、语义跟随 comrak、扩展一次开启”。
- `src/trust.rs` 顶部删掉“P2 再接上 interstitial”的阶段说明，改成当前行为。
- `docs/architecture/overview.md`：视觉基准从 780px 改为“最多 1200px 阅读行、
  16px、1.7、两套预设”；代码块说明从“不再保留语言条”改为“服务端只输出
  `language-*`，语言条与复制按钮由前端岛生成”。
- `docs/testing/selftest.md`：浏览器计数 451 → 453；阅读排版从 780/16/1.7 改为
  最多 1200px 阅读行；AGENTS.md 的“309 黑盒 / 367 浏览器 / 27 golden”同步为
  “310 / 453 / 32 golden”。
- `docs/reference/features.md`：最后核对日期改为 2026-12-08；F-107 去掉不存在的
  “120 列”口径，只保留 `--minimap-width`/`--minimap-gap`；F-100 补充顶栏提示
  边界；新增 F-110 单列宽度与宽表格。

## 验证方法

清理前后各跑一次计算样式快照：12 个页面（目录/文档/源码/搜索/无 TOC/布局夹具/
404/信任页/媒体/压缩包）× 5 个宽度（390/900/1100/1440/1600）× 浅色/深色，
共 120 组，逐元素比较布局属性。命令：`node /tmp/style-snap.mjs <out.json>`。

关键结果：

- 清理后 80/120 组有差异，全部集中在三类预期变化：
  TOC 链接字号/内边距、`.crumbs .current` 的 `overflow`（新布局用换行替代截断）、
  以及随后修复的正文宽度与表格滚动；没有其他选择器的几何变化。
- 用同一份构建连续跑两次快照仍有 122 处差异，来源是 `islandhead` 在 390px 下
  meta 区域的收起/展开时序和图片加载高度，属于测量抖动，不是样式回归。
- 桌面 1440 的表格宽度、单元格边框、表头底色与清理前一致；TOC 岛页码/刻度
  位置未变。

## 发现

- 修正了一类长期被旧规则压住的样式：TOC 链接实际一直用旧值（4px 内边距、
  12px 字号、4px 圆角），新 `.toc-link` 的 5px/12.5px/6px 从未生效。清理后
  视觉略放松，但符合现行设计值。
- `docs/architecture/adr/` 内的历史 ADR（780px、三列、VS Code 基准）保持原文，
  因为文件已标注 superseded/updated；只改仍在被当现行说明使用的 overview、
  selftest、features 与 AGENTS。
- 未发现需要用户确认的取舍。宽表格选择“正文列内横向滚动”，与 GitHub 的处理
  一致；没有改成 `table-layout: fixed` 强制压缩列宽。
