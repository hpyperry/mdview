# mdview Material 3 可交互原型画廊

本目录是设计评审原型，不是生产产物，不接入 `mdview` 服务与二进制。
入口：`docs/prototypes/material/index.html`。

## 如何查看

在仓库根目录启动静态服务器（不要直接 `file://` 打开，浏览器会拦截字体与 iframe）：

```bash
python3 -m http.server 4173 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:4173/docs/prototypes/material/index.html
```

画廊顶部可切换浅色/深色与打开 390px 预览；每个页面底部有评审条：返回画廊、
切换明暗、打开 390px 手机框预览。

## 页面原型

| 页面 | 文件 | 说明 |
|---|---|---|
| 画廊 / 设计基础 | `index.html` | 页面索引、缩略图、色板、字体尺度、组件、图标入口 |
| 目录页 | `pages/directory.html` | 五列表头、彩色文件图标、行操作/更多菜单、导航抽屉、搜索浮层、媒体弹层 |
| 压缩包目录页 | `pages/archive.html` | ZIP 包信息横幅、顶部下载按钮、虚拟条目列表 |
| Markdown 文档页 | `pages/doc.html` | 居中文件名、缝隙面包屑、sticky 操作栏、M3 正文/代码块/提示块、TOC 岛、细轨、内联目录、导出菜单、图片预览 |
| 源码页 | `pages/source.html` | Roboto Mono 行号与高亮、minimap、状态条、页内查找面板 |
| HTML 源码页 | `pages/source-html.html` | 预览/源码分段按钮、HTML 高亮、Trust 说明 |
| 搜索页 | `pages/search.html` | 页头搜索栏、结果分组/徽标/高亮、继续搜索 |
| 未信任中断页 | `pages/trust.html` | 锁图标 tonal 底块、路径、取消/仍要打开 |
| 错误页 | `pages/error.html` | 404 模板（400/403/405/500 共用） |
| 图标目录（评审页） | `pages/icons.html` | 全量 3,949 个 Material Symbols Rounded，按名搜索、点击复制 |
| 390px 预览器 | `viewer.html` | 390×844 手机框 iframe 预览，内部隐藏评审条 |

## 交互清单

- 明暗切换：系统 / 浅色 / 深色（`localStorage` 键 `mdview-proto-theme`，支持
  `?theme=light|dark|system`），外观浮层与评审条联动。
- 导航抽屉：打开/遮罩关闭/Esc，导航分组展开收起。
- 全局搜索浮层、外观浮层、导出菜单、目录行「更多」菜单。
- 媒体/图片预览：打开、放大/缩小/适应/原始大小、遮罩或 Esc 关闭。
- 页内查找面板：输入统计并跳到命中行（源码页）。
- 复制按钮：写入剪贴板并显示 M3 Snackbar。
- Material ripple：所有按钮、图标按钮、菜单项、导航项、芯片、分段按钮与图标格子。
- 图标目录：按名称搜索全量图标、分批加载、点击复制图标名。
- 所有过渡/ripple 在 `prefers-reduced-motion: reduce` 下关闭。

## 目录结构与实现边界

```
docs/prototypes/material/
├── index.html, viewer.html
├── pages/*.html
├── styles/
│   ├── tokens.css      # 目标 M3 token（实现阶段迁入 web/src/styles/）
│   ├── material.css    # 目标组件与页面样式
│   └── prototype.css   # 仅原型评审条/画廊/预览器
└── assets/
    ├── fonts/          # Material Symbols Rounded + Roboto + Roboto Mono + LICENSE
    ├── icons.js        # 3,949 个图标名（仅目录页用）
    ├── prototype.js    # 原型交互脚本（主题/浮层/ripple/查找/图标目录）
    ├── file-icons/     # 从 assets/file-icons/ 复制的 40 个彩色文件图标
    └── thumbs/         # 画廊缩略图（由页面截图生成）
```

- 目标 token 文件是 `styles/tokens.css`；实现阶段迁入 `web/src/styles/tokens.css`
  并删除原型专用 `prototype.css`/`prototype.js`。
- 原型使用现有夹具/文档中的代表性假数据（目录 docs/、设计规范.md、main.rs、搜索
  “主题”等），不接后端，不执行真实复制/导出/下载。
- CSS 遵循 Chromium 88 基线（未使用 `color-mix()`、`light-dark()`、`:has()`、
  `@layer`、CSS 嵌套、`accent-color` 等）。
- 字体来源与许可见 `assets/fonts/LICENSE-*.txt`；生产接入步骤见
  [`docs/design/icon-integration.md`](../../design/icon-integration.md)。

## 关联

- 项目梳理：[`docs/design/material-design-audit.md`](../../design/material-design-audit.md)
- 接入方案：[`docs/design/icon-integration.md`](../../design/icon-integration.md)
- ADR：[0042 Material 3 视觉系统](../../architecture/adr/0042-material-design-system.md)
- 测试报告：[`browser-report-2026-12-17-material-prototype.md`](../../testing/reports/browser-report-2026-12-17-material-prototype.md)
- 复测夹具：[`tests/fixtures/material-prototype/README.md`](../../../tests/fixtures/material-prototype/README.md)
