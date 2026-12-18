# ADR 索引

按编号顺序列出全部决策记录；状态以各文件顶部的 `Status` 为准。2026-12-19 做过
一次逐篇状态核对：索引与正文状态统一，被取代或部分取代的条目写明现行入口；历史
决策正文不重写。

- `accepted`：现行决定（若标“部分被取代”，只保留未取代部分；看正文 `Status`）。
- `superseded`：已被新 ADR 取代，保留作历史；不要按它改代码。
- 项目于 2026-12-19 由 `mdview` 更名为 `mirador`，不保留旧名兼容。ADR 正文中的
  `mdview`、旧配置目录 `~/.config/mdview`、旧环境变量 `MDVIEW_*` 与旧查询标记
  `__mdview` 都是决策当时的写法；现行名称、配置目录 `mirador`、`MIRADOR_*`、
  `__mirador` 与当前布局以代码、`AGENTS.md` 与 `docs/architecture/overview.md` 为准。
- 设计评审原型（`docs/prototypes/`、`docs/design/`）与过期夹具/报告已在 2026-12-19
  整理删除；涉及它们的 ADR 只在正文保留历史说明。

| 编号 | 决策 | 状态 | 日期 |
|---|---|---|---|
| [0001](0001-markdown-target-encoding.md) | markdown 目标路径的编码语义：以 VS Code 预览为准 | superseded by [0005](0005-vscode-1.142-as-oracle.md) | 2026-10-20 |
| [0002](0002-image-zoom.md) | 图片放大：手写遮罩，不引入 lightbox | accepted | 2026-10-20 |
| [0003](0003-data-uri-images.md) | data URI 图片：只对图片 src 放行 base64 | superseded by [0005](0005-vscode-1.142-as-oracle.md) | 2026-10-20 |
| [0004](0004-rust-rewrite-and-dependencies.md) | Rust 原生重写：单文件可执行、成熟 crate、全平台 | accepted | 2026-10-19 |
| [0005](0005-vscode-1.142-as-oracle.md) | VS Code 1.142 作为 Markdown 语义与视觉基准 | superseded by [0040](0040-comrak-as-baseline.md) | 2026-10-20 |
| [0006](0006-html-trust-and-csp.md) | 裸 HTML、Trust 与 CSP | accepted（form-action 见 [0009](0009-search-scope-and-form-csp.md)，connect-src 见 [0013](0013-full-site-navigation-island.md)，未信任 HTML 见 [0025](0025-html-second-origin.md)） | 2026-10-19 |
| [0007](0007-hard-edge-cases-use-comrak.md) | 硬边角采用 comrak 行为 | superseded by [0040](0040-comrak-as-baseline.md) | 2026-10-19 |
| [0008](0008-docs-shell-and-reading-typography.md) | 文档站外壳与阅读排版优先 | accepted（外壳/宽度由 [0012](0012-island-frontend-architecture.md) / [0028](0028-full-width-shell-and-toc-split.md) / [0036](0036-wide-content-group.md) 更新） | 2026-10-19 |
| [0009](0009-search-scope-and-form-csp.md) | 搜索：同源表单、文本文件、文档优先 | accepted（分批见 [0030](0030-progressive-search-batches.md)，行定位见 [0014](0014-markdown-line-target.md)） | 2026-10-19 |
| [0010](0010-three-column-layout-and-sticky-shell.md) | 宽屏三列布局与 sticky 外壳 | superseded by [0012](0012-island-frontend-architecture.md) | 2026-10-20 |
| [0011](0011-chunked-source-viewer.md) | 大文本源码页：全文分块 + content-visibility | accepted（超限轻量模式见 [0044](0044-oversized-preview-lite-source.md)） | 2026-10-19 |
| [0012](0012-island-frontend-architecture.md) | 岛屿前端与内容主导的全宽外壳 | accepted；后续修订见 [0013](0013-full-site-navigation-island.md) / [0027](0027-page-head-component.md) / [0034](0034-topbar-title-gap-crumb-island-head.md) / [0036](0036-wide-content-group.md) / [0042](0042-material-design-system.md) / [0045](0045-unified-material-3-language.md) | 2026-10-20 |
| [0013](0013-full-site-navigation-island.md) | 全站导航浮岛：默认收起、空闲预取、只导航文件 | accepted（URL 标记由 [0017](0017-internal-url-query-disambiguation.md) 取代，预载与展开由 [0020](0020-nav-layered-preload.md) 修订） | 2026-10-20 |
| [0014](0014-markdown-line-target.md) | Markdown 搜索命中定位到渲染块 | accepted | 2026-10-20 |
| [0015](0015-html-file-preview-and-sandbox.md) | HTML 文件：Trust 门控的静态原文与未信任沙箱 | superseded（部分）by [0025](0025-html-second-origin.md) | 2026-11-06 |
| [0016](0016-archive-virtual-paths.md) | 压缩包预览：虚拟包路径 + 临时解压缓存 | accepted | 2026-10-21 |
| [0017](0017-internal-url-query-disambiguation.md) | 内部 URL 用查询参数消歧，真实文件优先 | accepted | 2026-10-21 |
| [0018](0018-markdown-extension-scope.md) | Markdown 扩展名口径：`.md`/`.markdown` 渲染，`.mdx` 源码 | accepted | 2026-10-21 |
| [0019](0019-file-encoding-detection.md) | 文件编码检测与 UTF-8 预览 | accepted | 2026-10-27 |
| [0020](0020-nav-layered-preload.md) | 全站导航分层预载与按需展开 | accepted | 2026-10-26 |
| [0021](0021-archive-format-expansion.md) | 压缩包格式扩展：tar 家族与 ZIP 容器 | accepted | 2026-10-26 |
| [0022](0022-browser-baseline-chromium-86.md) | 浏览器兼容基线：Chromium 86 与静态色板 | superseded by [0024](0024-browser-baseline-chromium-88.md) | 2026-11-04 |
| [0023](0023-dev-build-artifact-size.md) | 开发构建体积：`debug = 1` 与清理纪律 | accepted | 2026-10-31 |
| [0024](0024-browser-baseline-chromium-88.md) | 浏览器兼容基线：Chromium 88 | superseded by [0046](0046-browser-baseline-chromium-111.md) | 2026-11-04 |
| [0025](0025-html-second-origin.md) | 未信任 HTML：第二 origin 静态镜像 | accepted（取代 [0015](0015-html-file-preview-and-sandbox.md) 未信任沙箱部分；裸 HTML 仍归 [0006](0006-html-trust-and-csp.md)） | 2026-11-06 |
| [0026](0026-toc-island-layout.md) | 右侧 TOC：常驻目录岛 + 折叠细轨 | accepted（断点/宽度由 [0028](0028-full-width-shell-and-toc-split.md) / [0036](0036-wide-content-group.md) 调整） | 2026-11-06 |
| [0027](0027-page-head-component.md) | 四类页面共用服务端 PageHead 构建器 | accepted（页头布局由 [0034](0034-topbar-title-gap-crumb-island-head.md) 调整：文档/源码/目录改用顶栏文件名 + 缝隙面包屑 + 主岛功能区，PageHead 仍生成元信息/操作） | 2026-11-06 |
| [0028](0028-full-width-shell-and-toc-split.md) | 内容岛铺满外壳；Markdown 分栏只收右边缘 | accepted（部分被 [0036](0036-wide-content-group.md) 取代） | 2026-11-06 |
| [0029](0029-fixed-island-inner-scroll.md) | 固定主岛：内容在岛内滚动 | accepted | 2026-11-06 |
| [0030](0030-progressive-search-batches.md) | 搜索分批扫描与渐进追加 | accepted | 2026-11-07 |
| [0031](0031-fixed-page-head-island.md) | 文档页头固定为独立页头岛 | superseded by [0032](0032-topbar-page-context.md) | 2026-11-07 |
| [0032](0032-topbar-page-context.md) | 页面身份与操作迁入全局顶栏 | superseded by [0033](0033-clean-topbar-page-head.md) | 2026-11-07 |
| [0033](0033-clean-topbar-page-head.md) | 顶栏只保留外壳控制，页面身份回到底部页头岛 | accepted（部分被 [0034](0034-topbar-title-gap-crumb-island-head.md) 取代） | 2026-11-07 |
| [0034](0034-topbar-title-gap-crumb-island-head.md) | 顶栏文件名、缝隙面包屑与主岛功能区 | accepted | 2026-11-07 |
| [0035](0035-source-page-fill-and-worker-highlight.md) | 源码页铺满主岛与大块高亮 Worker | accepted | 2026-11-07 |
| [0036](0036-wide-content-group.md) | 超宽屏外壳铺满，进入 Markdown 时主岛让出目录岛宽度 | accepted | 2026-11-11 |
| [0037](0037-brand-mark-and-favicon.md) | 品牌标记：蓝色 M 方块与嵌入 favicon | superseded by [0043](0043-home-icon-no-brand-mark.md) | 2026-11-11 |
| [0038](0038-resource-loading-and-compression.md) | 资源按需加载与文本压缩 | accepted | 2026-11-11 |
| [0039](0039-appearance-presets.md) | 外观预设：风格与明暗分离 | superseded by [0042](0042-material-design-system.md) | 2026-12-07 |
| [0040](0040-comrak-as-baseline.md) | Markdown 基准：以 comrak 为准 | accepted | 2026-12-07 |
| [0041](0041-media-preview-island.md) | 媒体预览岛：弹层查看器，原字节不变 | accepted | 2026-12-07 |
| [0042](0042-material-design-system.md) | Material 3 视觉系统：GitHub 浅色 + Dracula 深色、单一风格、内嵌字体与全量图标 | accepted（色彩/文件图标部分被 0045 取代） | 2026-12-17 |
| [0043](0043-home-icon-no-brand-mark.md) | 顶栏首页入口改用 home 图标，移除品牌标与 favicon | accepted | 2026-12-17 |
| [0044](0044-oversized-preview-lite-source.md) | 超大文件取消自动下载，源码切换轻量模式 | accepted | 2026-12-17 |
| [0045](0045-unified-material-3-language.md) | 统一 Material 3 设计语言：低饱和雾蓝灰单一种子色与统一文件图标 | accepted | 2026-12-18 |
| [0046](0046-browser-baseline-chromium-111.md) | 浏览器兼容基线：Chromium 111 | accepted | 2026-12-19 |
