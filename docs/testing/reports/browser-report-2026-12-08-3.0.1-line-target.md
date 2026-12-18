# 3.0.1 行级定位与覆盖补齐（2026-12-08）

- 关联：F-34 / F-40 / F-73 / F-83
- 夹具：[`search-jump`](../../../tests/fixtures/search-jump/README.md)、
  [`source-page-style`](../../../tests/fixtures/source-page-style/README.md)、
  [`archives`](../../../tests/fixtures/archives/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `release/v3.0.1` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根、`tests/fixtures/archives` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=474 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 修复与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-40 | Markdown 文本行锚点 | 搜索 `minimap`，点 `AGENTS.md#L182` | 目标行锚点顶部 161，页头底边 154 | 通过 | `../evidence/2026-12-08/search-jump-line-anchor.png` |
| F-40 | 中段命中 | 搜索 `第 60 段` 并跳转 | 行锚点存在，目标停在页头下方 4–20px | 通过 | 探针断言 |
| F-34 | 小源码目标行 | 打开 `/build.rs#L5` | 行号高亮 + 目标行黄色底色 | 通过 | `small-source-target.png` |
| F-73 | 减少动态效果 | 模拟 `prefers-reduced-motion: reduce` | 卡片 animation=none、transition=0s | 通过 | 探针断言 |
| F-83 | 加密压缩包 | 打开 `/encrypted.zip/` | 返回“请求无法处理”，不列条目 | 通过 | 探针断言 |
| — | 文档更新 | 查看手册 §17 / F-66 | 不再声称标题无 id、任务列表字面量；Release 状态已实跑 | 通过 | 文件内容 |

## 覆盖缺口

- 行级锚点依赖文本节点：纯代码块、只含行内代码的行没有 `L<n>`，仍按最小块定位。
- 缩略图仍是 1px 点近似 glyph；短文件顶部显示全文、下面留空。
- Chromium 88 只有 CSS 基线 lint 与人工复测；压缩包体积上限、CP437 文件名和
  LRU 清理仍没有完整自动夹具。
- 390px 超长文件名换行与触屏目录操作仍只有视觉检查。

## 结论

3.0.1 为 Markdown 文本行补上 `L<n>` 锚点，搜索结果优先跳到目标行；小源码
`#L` 补目标行底色；增加 reduced-motion 与加密 ZIP 的自动断言，并修正 3.0 后
过时的手册/矩阵。浏览器探针 474 项与全量本地套件通过。
