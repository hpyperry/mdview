# 主岛自定义滚动条（文档 / 目录 / 搜索，2026-12-08）

- 关联：F-111；源码页缩略图轨道见 F-107
- 夹具：[`card-scrollbar`](../../../tests/fixtures/card-scrollbar/README.md)、
  [`source-minimap`](../../../tests/fixtures/source-minimap/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `feat/comrak-baseline` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根 |
| 端口 | 8618 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=470 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 问题与范围

`.content-card` 是桌面端的滚动容器，原生滚动条属于整个卡片。Markdown 文档、
源码页的主岛顶部是 sticky 的 `.island-head`，原生轨道会从主岛最顶部（页头/
工具栏旁边）一直画到底，而不是只出现在正文区；给轨道着色后浏览器还会让它
常显。目录/搜索页没有 sticky 页头，但同样使用整个卡片的原生轨道。

源码页的轨道已在缩略图岛中改成正文区内自定义轨道；本轮把同一套轨道抽到
`cardscroll` 岛，覆盖所有非源码页面：文档、目录、搜索、错误/空态。源码页仍由
`minimap` 岛管理轨道与缩略图的相对位置。

## 实现

- 新增 `web/src/islands/cardscroll.ts`，服务端在非源码页的 `data-islands`
  追加 `scrollbar`。
- JS 挂载后在 `.content-card` 右边缘创建 10px 轨道和 6px 滑块：
  - 有 `.island-head` 的页面从页头下边缘开始；目录/搜索从主岛顶部内侧 8px 开始；
  - 高度减去 8px，避免压到主岛圆角；
  - 默认 `opacity: 0`，滚动或悬停轨道时显示，停止滚动约 900ms 后淡出；
  - 支持拖动滑块与在轨道上滚轮。
- 有 JS 且 ≥901px 时隐藏原生滚动条；no-JS 不加载岛，原生滚动条保留。
- 源码页的 `minimap.ts` 使用同一 `.card-scrollbar` 样式与可见性规则。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-111 | 文档静止 | 打开 `/AGENTS.md` | 无任何滚动条；原生 `scrollbar-width: none` | 通过 | `../evidence/2026-12-08/card-scrollbar-doc-rest.png` |
| F-111 | 文档滚动 | 滚到 1200px | 轨道从页头下边缘出现，滑块可见 | 通过 | `card-scrollbar-doc.png` |
| F-111 | 目录页 | 打开 `/tests/fixtures/` 并滚动 | 右侧 10px 轨道，从主岛顶部内侧 8px 开始，默认隐藏 | 通过 | `card-scrollbar-dir.png` |
| F-111 | 搜索页 | 打开搜索结果并滚动 | 同上 | 通过 | `card-scrollbar-search.png` |
| F-111 | 页头隔离 | 量轨道 top/主岛 | 文档轨道 top = 页头 bottom，目录/搜索 = 主岛 top | 通过 | 探针断言 |
| F-111 | 默认隐藏 | 页面静止 | 轨道 computed opacity 为 0 | 通过 | 探针断言 |
| F-111 | 滚动显示 | `scrollTop = 400` | 轨道 opacity 为 1 | 通过 | 探针断言 |
| F-111 | 拖动 | 轨道 pointerdown/move | 源码位置跟随；滑块不跳变 | 通过 | 探针断言 |
| F-111 | 源码页 | `/AGENTS.md?raw=1` | 仍由 minimap 管理同款轨道 | 通过 | F-107 报告 |
| F-111 | no-JS | 禁用 JS | 原生滚动条可用 | 通过 | 探针 no-JS 段 |

## 覆盖缺口

- 只在 Chrome 158 上验证；Chromium 88 不做真机视觉检查，只由 CSS 基线 lint 覆盖。
- 目录/搜索页的页头不是 sticky，轨道从主岛顶部内侧 8px 开始；如果以后把它们的页头
  改成 sticky，需要把 `cardscroll` 的 `island-head` 选择器扩展到对应页头。
- 自定义轨道不进入 Tab 焦点顺序，键盘依赖 PageDown/方向键滚动；原生 no-JS
  回退保留滚动条。
- 触屏窄屏不显示自定义轨道，使用页面原生的文档滚动。

## 结论

Markdown、目录、搜索等非源码页统一使用正文区内的按需滚动条，不再出现横跨
页头、常显的原生滚动条；源码页继续由缩略图岛管理。新增 5 条浏览器断言
（470 项），全量本地套件通过。
