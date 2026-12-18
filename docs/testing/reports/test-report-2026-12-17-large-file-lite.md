# 超大文件轻量源码测试报告（2026-12-17）

- 关联：PR [#133](https://github.com/hpyperry/mirador/pull/133) / F-05 / F-122 / [ADR 0044](../../architecture/adr/0044-oversized-preview-lite-source.md)
- 夹具：`tests/fixtures/large-file-lite/README.md`（可直接作为 `--root`，`--max-preview 1M`）
- 类型：test（后端/HTTP + 浏览器 DOM 验证）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-17 |
| 分支 / commit | `feat/material-design` @ 本地提交 |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.60 headless |
| 被测根 | `tests/fixtures/large-file-lite/`（`target/release/mirador --root ... --trust --max-preview 1M --port 18420`） |
| 端口 | 18420 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test --lib` | 121 passed |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=360 FAIL=0（max-preview 段新增轻量源码/HTML/下载断言） |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=603 FAIL=0（默认阈值下的完整源码/媒体路径回归） |
| CSS 基线 | `node tests/check-css-baseline.mjs` | 通过 |
| 文档链接 | `node tests/check-doc-links.mjs` | 通过 |
| 手工 DOM 验证 | `lite-check.mjs` | 通过（见下） |

关键输出：

```text
cargo test --lib: test result: ok. 121 passed; 0 failed
bash tests/selftest-rust.sh: PASS=360 FAIL=0
node tests/browser-probe.mjs: PASS=603 FAIL=0
lite-check big.rs (1.5 MiB fixture): chunks=35 islands="appearance nav search islandhead more totop scrollbar filetools"
  lite="1" anchors=0 hljs=0 minimap=false findOpen=false findPanel=false highlightReq=false
lite-check big.md: page="source" markdownBody=false lite="1" notice=直接显示源码
lite-check big.html: h1="fixture html marker"（正常渲染，无 mirador 外壳）
lite-check big.html?raw=1: lite="1" anchors=0 hljs=0 minimap=false findOpen=false
```

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-05 / F-122 | Markdown 超限 | 点击 `big.md`（约 1.5 MiB > 1 MiB 上限） | 直接进入源码页，不渲染 Markdown、不下载；`data-source-lite="1"`，无 highlight.js/css、无 minimap、无页内查找、无 `#L` 锚点，顶部显示轻量提示 | 通过 | `../evidence/2026-12-17/lite-markdown-source.png`、黑盒 `超限 Markdown 直接显示轻量源码` |
| F-122 | 源码/文本超限 | 打开 `big.rs`、`big.txt` | 完整全文 + 行号；轻量模式关闭语法高亮、minimap、页内查找和行锚点；保留复制/下载 | 通过 | `../evidence/2026-12-17/lite-source-desktop.png`、单测 `max_preview_uses_lightweight_source` |
| F-122 | HTML 超限 | 打开 `big.html`，再访问 `big.html?raw=1` | 正常渲染原文；源码页轻量并保留“预览”入口 | 通过 | 黑盒 `超限 HTML 正常渲染` / `超限 HTML 源码轻量模式` |
| F-05 | 显式下载 | `big.md?download=1` | 仍返回 `Content-Disposition: attachment` 与完整原字节 | 通过 | 黑盒 `超限 Markdown 仍可显式下载` |
| F-122 | 分块轻量源码 | 单测创建 >256 KB、600 行文本并设上限 5 字节 | 仍按 500 行分块、全文可读，但 `data-source-lite="1"`，无 `#L` 锚点、不加载 highlight.js | 通过 | `cargo test --lib max_preview_uses_lightweight_source` |
| F-105 | 媒体放行 | 打开 `pixel.png` / 目录媒体行 | 图片/视频/音频继续按原字节内联，媒体预览岛不受影响 | 通过 | 黑盒 `超限媒体直接打开仍内联`、浏览器探针媒体段 |
| F-05 | 默认阈值回归 | 运行浏览器探针（默认 20 MiB） | 完整源码页仍保留语法高亮、minimap、行锚点、页内查找；大源码分块与懒高亮不回归 | 通过 | `PASS=603 FAIL=0` |
| F-122 | 轻量源码滚动条 | 轻量服务器（`--max-preview 256K`）打开 `big.txt` | 无原生滚动条；自定义滚动条轨道从 sticky 页头下方到岛底部上方，默认隐藏、滚动时显示 | 通过 | 浏览器探针 `轻量源码滚动条在正文区内` / `轻量源码滚动条滚动时显示` |

## 发现

- 轻量源码滚动条：`web/src/islands/cardscroll.ts` 原先对 `data-page="source"` 直接返回（普通源码页由 minimap 岛管理滚动条）；轻量源码移除 minimap 后回退到原生滚动条，轨道跨过 sticky 页头并超出正文区。现仅普通源码页跳过，轻量源码页由 `scrollbar` 岛接管：隐藏原生滚动条，自定义轨道从 `.island-head` 底部开始到主岛底部上方 8px，默认隐藏、滚动时显示；新增 3 项浏览器探针断言（`轻量源码已关闭高亮/minimap/查找/行锚点`、`轻量源码滚动条在正文区内`、`轻量源码滚动条滚动时显示`）。
- 实现落点：`src/server.rs` 移除按大小强制下载，Markdown 超过 `--max-preview` 直接走 `source_page`；轻量源码页检测 `source_lite`，不输出语言 class、不加载 highlight 资产、不挂 `source`/`minimap` 岛、不渲染 find 面板和行锚点，保留复制/下载/分块全文；`PageHead::no_find()` 用于保留 filetools 复制工具而省略查找面板；`web/src/islands/source.ts` 与 `minimap.ts` 对 `data-source-lite` 做防御性跳过；CSS 取消 lite 源码页的 minimap 列预留。
- 兼容说明：未超限的大源码（>256 KB 且 >500 行）仍沿用原分块 + 懒高亮/缩略图路径；超过 `--max-preview` 才进入去除高开销功能的轻量模式；`--max-preview 0` 不启用轻量模式。

## 覆盖缺口

- 未在 20 MiB 以上真实多行超大地文件上做手工交互性能采样（自动化用低阈值 + >256 KB/600 行覆盖分块轻量分支）；超大单行稀疏文件仍可能受浏览器单行布局限制。
- 未覆盖 Chromium 88 真机截图；已通过 CSS 基线扫描。

## 结论

通过。`--max-preview` 不再触发强制下载，链接/点击行为按媒体放行、HTML 正常渲染源码轻量、Markdown 超限直接轻量源码、所有源码超限关闭高开销功能落地；本地单元、黑盒、浏览器探针与手工 DOM 验证通过，可合入 PR #133。
