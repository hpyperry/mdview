# mdview Material 3 统一设计语言原型

本目录是新一轮设计评审原型，不是生产产物，不接入 `mdview` 服务与二进制。它保留
旧原型的岛状布局、功能位置与信息架构，视觉和组件全部收束为同一套 Material 3 语言。

入口：`docs/prototypes/material-unified/index.html`。

## 如何查看

在仓库根目录启动静态服务器（不要直接 `file://` 打开，浏览器会拦截字体与 iframe）：

```bash
python3 -m http.server 4173 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:4173/docs/prototypes/material-unified/index.html
```

画廊顶部可切换浅色/深色、打开 390px 预览；每个页面底部有评审条：返回画廊、切换
明暗、打开 390px 手机框预览。

## 与上一版原型的区别

- 色彩：单一低饱和雾蓝灰种子色（`#5E6E82`）的 Material 3 tonal roles（浅色 primary `#4F5F73`，深色
  primary `#B9C8DD`），浅色/深色及系统深色三份 token 同色相逐项一致；不再混用
  GitHub 蓝 / Dracula 紫双色板。
- 排版：Roboto 拉丁 + 中文系统回退 + Roboto Mono；界面标签与标题统一 500 字重，
  强调 600，正文 400。
- 图标：全部使用 Material Symbols Rounded，默认 20px/500、光学尺寸自适应，角色
  尺寸 16/18/20/24/32/40；原型里的文件类型图标为单色符号 + tonal 容器。
  （2026-12-18 生产实现调整：按用户要求“每种文件类型有自己的图标”，生产目录改用
  40 个内嵌单色 Material Design Icons（Pictogrammers）SVG，所有文件与文件夹统一
  使用 40px 中性 `surface-container-highest` 底块、不按类别区分底色；未知类型仍用
  Material Symbols。原型目录保留评审时的分类色底稿。）
- 组件：filled / tonal / outlined / text 按钮、40px 圆形图标按钮、chips、分段
  按钮、M3 菜单/搜索栏/对话框、底部 Snackbar、拖尾状态层与 ripple 使用同一套形状、
  阴影和动效 token；文件元信息改为带图标的 tonal assist chips。
- 布局：顶栏居中文件名、缝隙面包屑、主岛、右侧 TOC 岛/细轨/内联目录、操作栏和
  导航浮层的位置不变。

## 页面原型

| 页面 | 文件 | 说明 |
|---|---|---|
| 画廊 / 设计基础 | `index.html` | 9 个页面缩略图、单一种子色板、字体尺度、组件与图标规则 |
| 目录页 | `pages/directory.html` | M3 五列列表、tonal 文件类型图标、行操作/更多菜单、导航抽屉、搜索浮层 |
| 压缩包目录页 | `pages/archive.html` | 包信息横幅、下载压缩包按钮、虚拟条目列表 |
| Markdown 文档页 | `pages/doc.html` | 居中文件名、缝隙面包屑、sticky 操作栏、M3 正文/表格/提示块/代码块、TOC 岛/细轨/内联目录、导出菜单、图片预览 |
| 源码页 | `pages/source.html` | Roboto Mono 行号与源码、minimap、状态条、页内查找面板 |
| HTML 源码页 | `pages/source-html.html` | 预览/源码分段按钮、Trust 说明、HTML 源码视图 |
| 搜索页 | `pages/search.html` | M3 搜索条、结果分组/徽标/高亮、继续搜索 |
| 未信任中断页 | `pages/trust.html` | 圆形 tonal 图标、路径、取消/仍要打开按钮 |
| 错误页 | `pages/error.html` | 与 Trust 页共用空态面板（400/403/404/405/500） |
| 图标目录（评审页） | `pages/icons.html` | 全量 3,949 个 Material Symbols Rounded，按名搜索、点击复制 |
| 390px 预览器 | `viewer.html` | 390×844 手机框 iframe 预览，内部隐藏评审条 |

## 交互清单

- 明暗切换：系统 / 浅色 / 深色（`localStorage` 键 `mdview-unified-theme`，支持
  `?theme=light|dark|system`），内联脚本在 CSS 前执行以避免跨页闪烁；外观浮层、
  评审条与画廊联动。
- 导航抽屉：打开/关闭按钮、遮罩与 Esc 关闭，导航分组展开收起。
- 全局搜索浮层、外观浮层、导出菜单、目录行「更多」菜单。
- 媒体/图片预览：打开、放大、适应窗口、关闭；目录页与文档页共用对话框。
- 页内查找面板：输入统计并高亮命中，支持文档页与源码页。
- 复制按钮：写入剪贴板并显示 M3 Snackbar；每个代码块单独复制。
- Material ripple：按钮、图标按钮、菜单项、导航项、芯片、分段按钮与图标格子。
- 图标目录：按名称搜索全量图标、分批加载、点击复制图标名。
- 所有过渡/ripple 在 `prefers-reduced-motion: reduce` 下关闭。

## 目录结构与实现边界

```
docs/prototypes/material-unified/
├── index.html, viewer.html
├── pages/*.html
├── styles/
│   ├── tokens.css      # 统一 M3 语义 token（明暗同色相）
│   ├── material.css    # 组件与页面样式
│   └── prototype.css   # 仅原型评审条/画廊/图标目录/预览器
└── assets/
    ├── icons.js        # 3,949 个图标名（仅图标目录用）
    ├── prototype.js    # 原型交互脚本（主题/浮层/ripple/查找/图标目录）
    ├── sample-card.svg # 文档页示意图与媒体预览样例
    └── thumbs/         # 画廊缩略图（由页面截图生成）
```

- 原型使用静态假数据，不接后端，不执行真实复制/导出/下载。
- CSS 遵守 Chromium 88 基线：不使用 `color-mix()`、`light-dark()`、`:has()`、
  `@layer`、`@container`、CSS 嵌套、`accent-color`、`dvh` 等新语法。
- 字体源文件与许可位于仓库根 `assets/fonts/`，原型 CSS 以相对路径引用；
  Material Symbols Rounded 与 Roboto/Roboto Mono 均为离线本地文件。

## 关联

- 上一版原型：[`docs/prototypes/material/README.md`](../material/README.md)
- 测试报告：[`browser-report-2026-12-18-material-unified.md`](../../testing/reports/browser-report-2026-12-18-material-unified.md)
- 复测夹具：[`tests/fixtures/material-unified/README.md`](../../../tests/fixtures/material-unified/README.md)
- 截图证据：[`docs/testing/evidence/2026-12-18/material-unified/`](../../testing/evidence/2026-12-18/material-unified/)
- 项目梳理：[`docs/design/material-design-audit.md`](../../design/material-design-audit.md)
- ADR：[0042 Material 3 视觉系统](../../architecture/adr/0042-material-design-system.md)
