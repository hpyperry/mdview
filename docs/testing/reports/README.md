# 当前测试报告

每个 feature/fix 一份报告，按日期与主题登记在下面；浏览器/视觉用
`browser-report-<YYYY-MM-DD>-<slug>.md`，后端/其他用
`test-report-<YYYY-MM-DD>-<slug>.md`。模板见 [`TEMPLATE.md`](TEMPLATE.md)。

当前测试计数与命令见 [`../selftest.md`](../selftest.md)，测试方法见
[`../agent-guide.md`](../agent-guide.md)。历史快照见
[`../../archive/testing/README.md`](../../archive/testing/README.md)。

| 日期 | 主题 | 报告 | 证据 | 功能 |
|---|---|---|---|---|
| 2026-10-26 | 导航分层预载 | [browser-report-2026-10-26-nav-lazy.md](browser-report-2026-10-26-nav-lazy.md) | [`../evidence/2026-10-26/`](../evidence/2026-10-26/) | F-46 / F-47 / F-49 |
| 2026-10-26 | 压缩包格式扩展 | [browser-report-2026-10-26-archive-formats.md](browser-report-2026-10-26-archive-formats.md) | [`../evidence/2026-10-26/`](../evidence/2026-10-26/) | F-81 / F-92 |
| 2026-10-27 | 文件编码检测 | [browser-report-2026-10-27-encodings.md](browser-report-2026-10-27-encodings.md) | [`../evidence/2026-10-27/`](../evidence/2026-10-27/) | F-89 / F-90 |
| 2026-11-04 | 旧引擎（Chromium 88）兼容 | [legacy-chromium-88-2026-11-04.md](legacy-chromium-88-2026-11-04.md) | 无截图（CDP 断言） | F-31 / F-76 / F-93 |
| 2026-11-06 | HTML 第二 origin | [browser-report-2026-11-06-html-second-origin.md](browser-report-2026-11-06-html-second-origin.md) | [`../evidence/2026-11-06/`](../evidence/2026-11-06/) | F-75 / F-77 / F-96 |
| 2026-11-06 | 右侧 TOC 目录岛与工具栏反馈 | [browser-report-2026-11-06-toc-island.md](browser-report-2026-11-06-toc-island.md) | [`../evidence/2026-11-06/`](../evidence/2026-11-06/) | F-50 / F-51 / F-52 / F-95 |
| 2026-11-06 | 统一页头 PageHead | [browser-report-2026-11-06-page-head.md](browser-report-2026-11-06-page-head.md) | [`../evidence/2026-11-06/`](../evidence/2026-11-06/) | F-29 / F-45 |
| 2026-11-06 | 全宽内容岛与 TOC 分栏动效 | [browser-report-2026-11-06-shell-layout.md](browser-report-2026-11-06-shell-layout.md) | [`../evidence/2026-11-06/`](../evidence/2026-11-06/) | F-29 / F-35 / F-45 / F-50 / F-51 / F-52 |
| 2026-11-07 | 渐进搜索与扫描上限 | [browser-report-2026-11-07-search-progressive.md](browser-report-2026-11-07-search-progressive.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-99 |
| 2026-11-07 | 固定页头岛（已被顶栏方案取代） | [browser-report-2026-11-07-fixed-head.md](browser-report-2026-11-07-fixed-head.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-100 |
| 2026-11-07 | 顶栏页面上下文（已被干净顶栏取代） | [browser-report-2026-11-07-topbar-context.md](browser-report-2026-11-07-topbar-context.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-29 / F-45 / F-100 |
| 2026-11-07 | 干净顶栏与页头岛 | [browser-report-2026-11-07-clean-topbar.md](browser-report-2026-11-07-clean-topbar.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-29 / F-45 / F-100 |
| 2026-11-07 | 大源码高亮空闲调度 | [test-report-2026-11-07-large-source-highlight.md](test-report-2026-11-07-large-source-highlight.md) | 无截图（CDP 长任务数据） | F-101 |
| 2026-11-07 | 布局 v5（顶栏/缝隙/主岛功能区）与文件工具 | [browser-report-2026-11-07-layout-v5.md](browser-report-2026-11-07-layout-v5.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-100 / F-22 |
| 2026-11-07 | 源码页铺满与大块高亮 Worker | [browser-report-2026-11-07-source-worker.md](browser-report-2026-11-07-source-worker.md) | [`../evidence/2026-11-07/`](../evidence/2026-11-07/) | F-101 / F-100 |
| 2026-11-11 | 宽屏外壳铺满与主岛让位 | [browser-report-2026-11-11-wide-layout.md](browser-report-2026-11-11-wide-layout.md) | [`../evidence/2026-11-11/`](../evidence/2026-11-11/) | F-50 / F-20 / F-30 / F-33 / F-52 |
| 2026-11-11 | 主岛纵向滚动回弹修复 | [browser-report-2026-11-11-overscroll.md](browser-report-2026-11-11-overscroll.md) | 无截图（计算样式 + 触控板人工确认） | F-98 |
| 2026-11-11 | 面包屑返回文件位置 | [browser-report-2026-11-11-return-position.md](browser-report-2026-11-11-return-position.md) | [`../evidence/2026-11-11/`](../evidence/2026-11-11/) | F-09 |
| 2026-11-11 | 能力降级兜底（复制/放大/默认监听） | [browser-report-2026-11-11-capability-fallbacks.md](browser-report-2026-11-11-capability-fallbacks.md) | [`../evidence/2026-11-11/`](../evidence/2026-11-11/) | F-25 / F-53 / F-74 / F-03 |
| 2026-11-11 | 品牌标记与 favicon | [browser-report-2026-11-11-logo-favicon.md](browser-report-2026-11-11-logo-favicon.md) | [`../evidence/2026-11-11/`](../evidence/2026-11-11/) | F-100 |
| 2026-11-11 | 资源按需加载与压缩 | [test-report-2026-11-11-performance.md](test-report-2026-11-11-performance.md) | [`../evidence/2026-11-11/`](../evidence/2026-11-11/) | F-102 |
| 2026-12-07 | 外观预设（Xcode / 经典） | [browser-report-2026-12-07-appearance-presets.md](browser-report-2026-12-07-appearance-presets.md) | [`../evidence/2026-12-07/`](../evidence/2026-12-07/) | F-54 / F-57 / F-103 |
| 2026-12-07 | 导出 PDF 只含正文 / 单文件 HTML 导出 | [browser-report-2026-12-07-export-standalone.md](browser-report-2026-12-07-export-standalone.md) | [`../evidence/2026-12-07/`](../evidence/2026-12-07/) | F-95 / F-104 |
| 2026-12-07 | 媒体预览岛 | [browser-report-2026-12-07-media-viewer.md](browser-report-2026-12-07-media-viewer.md) | [`../evidence/2026-12-07/`](../evidence/2026-12-07/) | F-105 |
| 2026-12-07 | 非文档页无阴影与源码行号 | [browser-report-2026-12-07-source-page-style.md](browser-report-2026-12-07-source-page-style.md) | [`../evidence/2026-12-07/`](../evidence/2026-12-07/) | F-106 |
| 2026-12-08 | 窄屏顶栏提示、单列正文与宽表格 | [browser-report-2026-12-08-audit-mobile-and-doc-width.md](browser-report-2026-12-08-audit-mobile-and-doc-width.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-100 / F-110 |
| 2026-12-08 | 代码与文档陈旧内容整理 | [test-report-2026-12-08-code-cleanup.md](test-report-2026-12-08-code-cleanup.md) | 无截图（计算样式快照对比） | F-100 / F-110 |
| 2026-12-08 | 源码页 VS Code 式缩略图 | [browser-report-2026-12-08-source-minimap-vscode.md](browser-report-2026-12-08-source-minimap-vscode.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-107 |
| 2026-12-08 | 主岛自定义滚动条（文档/目录/搜索） | [browser-report-2026-12-08-card-scrollbar.md](browser-report-2026-12-08-card-scrollbar.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-111 |
| 2026-12-08 | 搜索结果跳转定位 | [browser-report-2026-12-08-search-jump.md](browser-report-2026-12-08-search-jump.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-40 |
| 2026-12-08 | 3.0.1 行级定位与覆盖补齐 | [browser-report-2026-12-08-3.0.1-line-target.md](browser-report-2026-12-08-3.0.1-line-target.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-34 / F-40 / F-73 / F-83 |
| 2026-12-08 | 3.0.2 代码行锚点与 CP437 | [browser-report-2026-12-08-3.0.2-code-anchors.md](browser-report-2026-12-08-3.0.2-code-anchors.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-40 / F-83 |
| 2026-12-08 | 3.0.3 窄屏目录行与归档测试 | [browser-report-2026-12-08-3.0.3-narrow-layout-archive.md](browser-report-2026-12-08-3.0.3-narrow-layout-archive.md) | [`../evidence/2026-12-08/`](../evidence/2026-12-08/) | F-56 / F-82 / F-83 |
| 2026-12-09 | highlight.js 延迟就绪与高亮竞态 | [test-report-2026-12-09-highlight-readiness.md](test-report-2026-12-09-highlight-readiness.md) | 无截图（命令输出与断言） | F-30 / F-109 / F-101 |
| 2026-12-09 | 异步竞态与超时缺失（worker/查找/导航/压缩） | [test-report-2026-12-09-async-races.md](test-report-2026-12-09-async-races.md) | 无截图（命令输出与断言） | F-30 / F-101 / F-108 |
| 2026-12-09 | minimap 生命周期（dpr/主题/rAF） | [test-report-2026-12-09-minimap-lifecycle.md](test-report-2026-12-09-minimap-lifecycle.md) | 无截图（命令输出与断言） | F-107 / F-111 |
| 2026-12-09 | 缓存竞态（压缩包驱逐 / render rel） | [test-report-2026-12-09-cache-races.md](test-report-2026-12-09-cache-races.md) | 无截图（命令输出与单测） | F-26 / F-82 |
| 2026-12-09 | UI 异步就绪（导出/搜索/目录/媒体/高亮 root） | [test-report-2026-12-09-ui-readiness.md](test-report-2026-12-09-ui-readiness.md) | 无截图（命令输出与手工步骤） | F-95 / F-99 / F-104 / F-105 / F-109 |
| 2026-12-09 | 缓存锁中毒与下载 token 误消费 | [test-report-2026-12-09-cache-robustness.md](test-report-2026-12-09-cache-robustness.md) | 无截图（命令输出与单测） | F-12 / F-82 |
| 2026-12-15 | 导出 HTML 裁剪未使用 CSS | [browser-report-2026-12-15-export-html-css-prune.md](browser-report-2026-12-15-export-html-css-prune.md) | [`../evidence/2026-12-15/`](../evidence/2026-12-15/) | F-104 |
| 2026-12-15 | 导出 HTML 图片离线内嵌与导出限制参数 | [browser-report-2026-12-15-export-html-image-inline.md](browser-report-2026-12-15-export-html-image-inline.md) | [`../evidence/2026-12-15/`](../evidence/2026-12-15/) | F-112 / F-104 |
| 2026-12-15 | 导出 HTML 原始内容行为与代码复制按钮 | [browser-report-2026-12-15-export-html-raw-copy.md](browser-report-2026-12-15-export-html-raw-copy.md) | [`../evidence/2026-12-15/`](../evidence/2026-12-15/) | F-113 / F-104 |
| 2026-12-15 | 单文件 HTML 链接文档递归内嵌与文件内导航 | [browser-report-2026-12-15-export-html-linked-docs.md](browser-report-2026-12-15-export-html-linked-docs.md) | [`../evidence/2026-12-15/`](../evidence/2026-12-15/) | F-114 / F-104 |
| 2026-12-15 | 完整离线包导出 | [browser-report-2026-12-15-export-offline-package.md](browser-report-2026-12-15-export-offline-package.md) | [`../evidence/2026-12-15/`](../evidence/2026-12-15/) | F-115 / F-104 / F-114 |
| 2026-12-15 | HTTPS/TLS 服务与证书私钥命令行参数 | [test-report-2026-12-15-https-tls.md](test-report-2026-12-15-https-tls.md) | 无截图（命令输出与断言） | F-116 |
| 2026-12-16 | 目录表头排序与文件夹时间显示 | [browser-report-2026-12-16-dir-header-sort.md](browser-report-2026-12-16-dir-header-sort.md) | [`../evidence/2026-12-16/`](../evidence/2026-12-16/) | F-118 |
| 2026-12-16 | 导出 HTML 选择菜单与离线包中文链接修复 | [browser-report-2026-12-16-export-html-menu.md](browser-report-2026-12-16-export-html-menu.md) | [`../evidence/2026-12-16/`](../evidence/2026-12-16/) | F-119 / F-115 |
| 2026-12-16 | 目录列表文件类型图标 | [browser-report-2026-12-16-file-type-icons.md](browser-report-2026-12-16-file-type-icons.md) | [`../evidence/2026-12-16/`](../evidence/2026-12-16/) | F-120 |
| 2026-12-17 | Material 3 可交互原型与全量图标目录 | [browser-report-2026-12-17-material-prototype.md](browser-report-2026-12-17-material-prototype.md) | [`../evidence/2026-12-17/`](../evidence/2026-12-17/) | F-121 |
| 2026-12-17 | Material 3 生产迁移（样式/图标字体/导出内嵌） | [browser-report-2026-12-17-material-design-migration.md](browser-report-2026-12-17-material-design-migration.md) | [`../evidence/2026-12-17/`](../evidence/2026-12-17/) | F-121 |
| 2026-12-17 | 超大文件轻量源码（取消自动下载） | [test-report-2026-12-17-large-file-lite.md](test-report-2026-12-17-large-file-lite.md) | [`../evidence/2026-12-17/`](../evidence/2026-12-17/) | F-05 / F-122 |
| 2026-12-18 | 审计发现修复（安全/压缩包/导出/交互/测试） | [browser-report-2026-12-18-audit-fixes.md](browser-report-2026-12-18-audit-fixes.md) | [`../evidence/2026-12-18/walkthrough/`](../evidence/2026-12-18/walkthrough/) | F-29 / F-122 等 |
| 2026-12-18 | Material 3 统一设计语言原型画廊 | [browser-report-2026-12-18-material-unified.md](browser-report-2026-12-18-material-unified.md) | [`../evidence/2026-12-18/material-unified/`](../evidence/2026-12-18/material-unified/) | F-121 |
| 2026-12-18 | Material 3 统一设计语言生产开发 | [browser-report-2026-12-18-material-unified-production.md](browser-report-2026-12-18-material-unified-production.md) | [`../evidence/2026-12-18/material-unified-production/`](../evidence/2026-12-18/material-unified-production/) | F-121 |
| 2026-12-19 | Chromium 111 基线升级 | [browser-report-2026-12-19-browser-baseline-111.md](browser-report-2026-12-19-browser-baseline-111.md) | [`../evidence/2026-12-19/`](../evidence/2026-12-19/) | F-93 / F-31 / F-121 / F-102 / F-104 / F-115 |
