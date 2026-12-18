# 3.0.2 代码行锚点与归档覆盖（2026-12-08）

- 关联：F-40 / F-83
- 夹具：[`search-jump`](../../../tests/fixtures/search-jump/README.md)、
  [`archives`](../../../tests/fixtures/archives/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `release/v3.0.2` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根、`tests/fixtures/archives` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=476 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 修复与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-40 | 代码块行锚点 | 打开含 fenced code 的文档，等待代码条注入 | `pre code` 内有 `L<n>` 锚点 | 通过 | `../evidence/2026-12-08/code-line-anchor.png` |
| F-40 | 代码行跳转 | 搜索命中代码行后跳转 | 行锚点存在并滚动到页头下方 | 通过 | `code-line-anchor.png` · 探针断言 |
| F-83 | 加密包 | 打开 `/encrypted.zip/` | 请求无法处理，不列条目 | 通过 | 探针断言 |
| F-83 | CP437 包 | 打开 `/cp437.zip/` | 条目名显示 `café.txt` | 通过 | 探针断言 |
| — | 无 JS | 禁用 JS 打开文档 | 代码块有行锚点，但没有 hljs span | 通过 | 探针 no-JS 段 |

## 覆盖缺口

- 缩略图仍是 1px 点近似 glyph；极短源码在缩略图顶部显示全文、下面留空。
- 390px 超长文件名与触屏目录操作仍只有视觉检查。
- Chromium 88 只有 CSS 基线 lint 与人工复测，没有真机视觉回归。
- 压缩包体积上限与 LRU 清理仍没有大型/长时间夹具。
- 代码行锚点在代码高亮后由 `linetarget` 补回；没有 JavaScript 时使用服务端
  源码渲染的锚点。

## 结论

3.0.2 把 Markdown 代码块行纳入 `L<n>` 定位，搜索命中代码行不再只能落到块首；
加密 ZIP 与 CP437 文件名加入自动覆盖。浏览器探针 476 项与全量本地套件通过。
