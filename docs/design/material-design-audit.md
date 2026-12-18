# mdview 项目梳理与 Material 3 改造范围（2026-12-17）

关联设计原型：[`docs/prototypes/material/`](../prototypes/material/README.md) ·
ADR：[0042](../architecture/adr/0042-material-design-system.md) ·
后续阶段测试报告见 [`docs/testing/reports/browser-report-2026-12-17-material-prototype.md`](../testing/reports/browser-report-2026-12-17-material-prototype.md)。
2026-12-18 起色彩与文件图标改以 [ADR 0045](../architecture/adr/0045-unified-material-3-language.md) 为准（低饱和雾蓝灰单一种子色 + MDI 单色文件图标与统一中性底块），本文历史分析保留。

## 技术栈事实

- 前端不是 React，是 **Preact 10.29.8** + TypeScript，esbuild 单入口打成 IIFE
  `app.js`；只有有局部状态的岛屿用 Preact，其余直接操作 DOM。
- 样式不是 Tailwind，是 **手写 CSS 1708 行** `web/src/styles/app.css`，加上 vendor
  `assets/markdown.css`、`assets/highlight.css`。没有 Tailwind 依赖与配置。
- 服务端页面 HTML 全部由 Rust `src/server.rs` 拼接，`html_page` 是统一外壳；
  `PageHead` / `PageMeta` / `PageAction` 负责页头结构。
- 浏览器基线 Chromium 88（ADR 0024）；`tests/check-css-baseline.mjs` 拦截
  `light-dark()`、`color-mix()`、`:has()`、`@layer`、CSS 嵌套、`accent-color` 等。
- 单文件、零外部请求：所有 CSS/JS/图片通过 `include_str!`/`include_bytes!` 嵌入二进制，
  `src/assets.rs` 用 FNV-1a 计算资产版本，内部资产走
  `/_assets/<name>?__mdview=asset&v=<hash>`。
- CSP 的 `font-src` 已允许 `'self' https: data:`；同源内嵌字体不需要放宽 CSP。

## 页面清单

| 页面 | 模板 / 入口 | 主要结构 | 挂载岛屿 | 原型 |
|---|---|---|---|---|
| 目录页 | `list_dir` / `list_dir_with`（`PageKind::Dir`） | `.content-card` 内 `.dir-list`：`.dir-head` 五列表头 + `.dir-row` 目录/文件行；面包屑在顶栏下方缝隙；压缩包页额外有 `.zip-header` 与顶部下载按钮 | appearance, nav, search, dirrows, dirzip, media, more, totop, scrollbar | `pages/directory.html` |
| 压缩包目录页 | 同上 `archive` 视图 | 包信息横幅 + 虚拟路径条目；`--safe` 与未信任根关闭文件夹打包 | 同上 | `pages/archive.html` |
| Markdown 文档页 | `render_page`（`PageKind::Doc`） | 顶栏居中文件名 + 缝隙面包屑；`.content-card` 内 sticky `.island-head`（搜索/复制/下载/导出 HTML+PDF+图片等）、正文 `.markdown-body`、TOC 侧栏/细轨/内联目录；导出菜单 | appearance, nav, search, islandhead, more, totop, scrollbar, filetools, toc, code, linetarget, media, export | `pages/doc.html` |
| 源码页（文本 / Markdown） | `source_page`（`PageKind::Source`） | 顶栏文件名 + 面包屑；sticky `.island-head`（查找、复制、预览/更多）；行号 gutter + 高亮源码、分块源码、右侧 minimap、页内查找面板；≤900px 隐藏 minimap | appearance, nav, search, islandhead, more, totop, filetools, source, minimap | `pages/source.html` |
| HTML 源码页 | 同上，`Kind::Html` | 额外「预览 / 源码」入口（预览指向主 origin 或第二 origin），`?raw=1` 始终是源码页 | 同上 | `pages/source-html.html` |
| 搜索页 | `search` / `render_search`（`PageKind::Search`） | 页头 `PageHead` + 搜索表单；结果按文件分组 `.result-group`，整行 `.hit` 链接；分批「继续搜索」；空态/未命中 | appearance, nav, search, totop, scrollbar | `pages/search.html` |
| 未信任中断页 | `interstitial_page`（`PageKind::Other`） | `.trust-panel`：锁图标、说明、路径、取消 / 仍要打开（一次性令牌） | appearance, nav, search, totop, scrollbar | `pages/trust.html` |
| 错误页 | `error_page`（400/403/404/405/500） | `.empty-state` 标题、说明、返回首页 | appearance, nav, search, totop, scrollbar | `pages/error.html` |
| 离线包 / 短错误（非 HTML 外壳） | `plain_error`、`mode_error(Static)` | 纯文本响应；第二 origin 静态镜像不挂外壳 | 无 | 不适用 |

## 浮层与交互区

- 顶栏：品牌标记（24px，蓝色 M）、全站导航按钮、居中文件名、全局搜索按钮与
  `.search-pop`、外观按钮与 `.appearance-pop`（原「风格 xcode/classic + 明暗」）。
- 全站导航：左侧 `.nav-panel`（分层预载、当前路径脊柱、展开目录）+ `.nav-scrim`。
- 文档/源码主岛头：操作按钮（搜索、复制、下载、预览、导出）、`.more-menu` +
  `.more-panel`、`.island-meta` 元信息、`.find-panel` 页内查找。
- 文档页：常驻 TOC 岛（≥1280px）、24px 细轨 + 悬停浮层（1100–1279px）、
  `<details>` 内联目录（<1100px）、回到顶部；导出菜单（图片/PDF/HTML/离线包）；
  代码块语言条 + 复制按钮；图片 `zoom` 链接与媒体预览对话框。
- 目录页：排序表头（`aria-sort`）、行内源码/下载/更多操作、媒体弹层、文件夹 ZIP
  打包进度对话框、返回目录高亮行。
- 搜索页：页头搜索表单、结果分组、分页链接/继续搜索。
- 通用：自定义主岛滚动条（10px）、媒体查看器、错误与 Trust 面板。

## 岛屿清单（`web/src/islands.ts`，共 17 个）

`appearance`、`nav`、`search`、`islandhead`、`filetools`、`dirzip`、`dirrows`、
`more`、`totop`、`toc`、`linetarget`、`code`、`media`、`source`、`minimap`、
`scrollbar`、`export`。

`body[data-islands]` 由服务端按页面类型输出；`web/src/app.ts` 按清单挂载，
`immediate` / `idle` / `visible` 三种时机。

## 现有视觉与资产 inventory

- `app.css`：`:root` 为默认 Xcode 浅色；`html[data-style="classic"]` 为经典浅色；
  深色各写两份（系统偏好 `@media screen` 与 `[data-theme="dark"]`），
  `check-css-baseline.mjs` 校验两份一致；半透明层级用静态 rgba token。
- 字体：系统字体栈；代码使用 `--vscode-editor-font-family` 系统等宽栈；
  当前没有任何内嵌字体文件。
- 图标：`web/src/icons.tsx` 18 个手写内联 SVG；`src/server.rs::icon` 25 个手写内联
  SVG；`assets/file-icons/` 40 个来自 `vscode-material-icon-theme` 5.41.0 的彩色
  Material 文件类型图标（`src/file_icons.rs` 内联，F-120）。
- 品牌：`assets/favicon.svg` / `favicon.png` 蓝色圆角 M 方块（ADR 0037）。
- 导出：`web/src/islands/export.ts` 产出 PNG/PDF/单文件 HTML/离线包；
  `src/offline.rs` 离线包复用 `APP_CSS`/`MARKDOWN_CSS`/`HIGHLIGHT_CSS`；
  导出 CSS 会按正文 DOM 裁剪，当前不含字体嵌入，字体切换后需要同步。

## 与现有约定的冲突点

| 现有约定 | 改造后 |
|---|---|
| ADR 0039 两套风格预设 xcode / classic + 明暗三态 | 删除两套预设，只保留单一 Material 3 风格与系统/浅色/深色 |
| 三份色板副本（Xcode + classic 各两份深色） | 一套 Material 3 色板：浅色 GitHub + 深色 Dracula，只保留系统深色与手动深色两份，按同一规则校验 |
| 只用系统字体栈、不打包字体 | 内嵌 Roboto、Roboto Mono 拉丁子集，中文回退系统字体；导出 HTML 也内嵌两套字体 |
| 18 + 25 个手写线性 SVG 图标 | 全量 Material Symbols Rounded 可变字体离线内嵌；保留 40 个彩色文件类型图标 |
| 静态视觉、hover 仅换背景 | M3 状态层 + ripple + 标准 M3 动效，尊重 `prefers-reduced-motion` |
| 布局类 ADR（0008/0012/0026/0028/0029/0034/0036/0037/0041） | 保留外壳结构、滚动容器、TOC 位置、操作顺序与岛屿边界，只替换视觉与组件形态 |

## 受影响的验收面

- `tests/check-css-baseline.mjs`：色板校验从 xcode/classic 双预设改为单一 Material
  深色双写比对；仍需拦截基线外 CSS。
- 浏览器探针 `node tests/browser-probe.mjs` 577 项：依赖 class 名、布局尺寸、外观预设
  文案（Xcode/经典）、按钮图标文本等断言需要在实现阶段更新。
- 黑盒 `tests/selftest-rust.sh`：外观状态、导出 HTML 样式与字体、CSP、资产路由测试。
- Rust 单测：`html_page` 顶栏/外观浮层、资产版本 hash、导出 CSS 裁剪、图标输出。
- `tests/fixtures/appearance-presets/`、`tests/fixtures/file-type-icons/` 等人工复测文档。
- 文档站示例 `docs/` 中的说明与截图。

## 本阶段交付边界

已完成：项目梳理（本文）、目标 token 与共享组件 CSS、全部页面 + 主要浮层的可交互
HTML 原型画廊、全量 Material Symbols Rounded 图标目录页、图标与字体接入方案、
ADR 0042、原型测试报告与证据。

未开始（下一阶段）：把 token/页面样式迁入 `web/src/`，迁移 Rust 模板与 Preact 岛屿
到 M3 结构、ripple 与动效，替换生产图标为全量字体，更新导出字体嵌入、测试、夹具与
旧 ADR 状态。本原型阶段不改生产路由与二进制，现有 3.1.1 行为保持不变。


## 2026-12-17 生产迁移记录

本日第二阶段已完成：生产 `web/src/styles/app.css` 已切换为 Material 3 token 与
Rust/Preact 模板迁移；`assets/fonts/` 内嵌 4 个字体并注册 `font/woff2` 资产路由；
服务端与前端图标统一为 `.icon.material-symbols-rounded[data-icon]`；外观浮层只保留
Material 3 固定风格与明暗三态；单文件 HTML 与离线包内嵌 Roboto / Roboto Mono。
单文件二进制约 14 MB，浏览器探针 575 项、黑盒 339 项、Rust 测试与性能/冒烟/信任
套件全部通过。复测入口见 `tests/fixtures/material-design/README.md`，报告见
`docs/testing/reports/browser-report-2026-12-17-material-design-migration.md`。
