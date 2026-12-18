# Material 3 统一设计语言原型测试报告（2026-12-18）

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 夹具：`tests/fixtures/material-unified/README.md`（README-only；入口为原型画廊）
- 原型：[`docs/prototypes/material-unified/README.md`](../../prototypes/material-unified/README.md)
- 类型：browser（原型视觉 + 交互演示）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-18 |
| 分支 / commit | `fix/audit-findings` @ `0a301fa` + 工作区（含审计修复未提交改动与本次新增原型） |
| 平台 | macOS 27.2.1 arm64 |
| Node / Chrome | Node v22.22.3 / Google Chrome 159.0.8154.108 headless |
| 被测入口 | `http://127.0.0.1:4173/docs/prototypes/material-unified/index.html`（仓库根 `python3 -m http.server 4173`） |
| 端口 | 4173（临时静态服务器，复测后已停止） |

## 自动检查

| 套件 | 命令 | 结果 |
|---|---|---|
| 仓库 CSS 基线 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 88+)`（生产样式未改动） |
| 原型 CSS 基线扫描 | 对 `docs/prototypes/material-unified/styles/*.css` 按 Chromium 88 黑名单规则扫描 | 0 violation（未使用 `light-dark()`/`color-mix()`/`:has()`/`@layer`/`@container`/CSS 嵌套/`accent-color`/`dvh` 等） |
| 深色 token 双写比对 | 解析 `tokens.css` 系统深色块与 `html[data-theme="dark"]` 块 | 49 项 token 逐项一致 |
| 图标名校验 | 扫描 11 个原型 HTML 的 `data-icon` 对照 `assets/icons.js` | 60 个使用中的名称全部存在；全量 3,949 个 |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok (893 checked)` |
| CDP 交互断言 | 临时脚本在 Chrome 159 headless 打开原型页 | 45/45 PASS |

本轮原型交付只新增 `docs/prototypes/material-unified/`、证据、报告与 README 登记，
未再改动 Rust 与 `web/` 生产代码，未重跑 `cargo test` / 黑盒 / 浏览器探针；这些
套件在后续页面迁移阶段统一执行。

## CDP 交互断言结果（45/45）

```text
PASS 原型 CSS 通过 Chromium 88 基线黑名单扫描
PASS 深色 token 系统与手动双写逐项一致 :: 49 tokens
PASS 原型使用到的图标名全部存在 :: 60 used / 3949 total; missing:
PASS 画廊渲染 9 个页面卡片
PASS 画廊主题切换浅→深→浅
PASS 文档页加载 Roboto 与 Material Symbols 字体 :: Roboto:loaded,Roboto:unloaded,Roboto Mono:loaded,Material Symbols Rounded:loaded
PASS 文档页可见文字只用 Roboto 与 Material Symbols
PASS 图标统一 Material Symbols Rounded :: {"count":33,"allFamily":true,"optical":true,"sizes":["16px","18px","20px","24px"],"metaChips":5}
PASS 文档页标题/正文/标签字重层级
PASS TOC 岛与主岛等高
PASS 外观浮层打开
PASS 切换深色主题
PASS 切回浅色主题
PASS 导航抽屉打开
PASS 导航遮罩关闭
PASS 全局搜索浮层打开
PASS 导出菜单打开
PASS 图片媒体预览打开
PASS 媒体预览缩放
PASS 媒体预览关闭
PASS 复制按钮显示 Snackbar
PASS 文档查找面板打开
PASS 文档查找有结果高亮
PASS 目录页 11 行且统一图标
PASS 目录行操作列对齐
PASS 目录行更多菜单打开
PASS 目录行更多菜单关闭
PASS 目录图片预览打开
PASS 目录图片预览关闭
PASS 源码页 Roboto Mono 行号与代码对齐
PASS 源码页 minimap 可见
PASS 源码页查找 root 有结果
PASS HTML 源码分段切换到预览说明
PASS HTML 源码分段切回源码
PASS 搜索页结果分组 3 组
PASS Trust 页居中面板与按钮
PASS 错误页空态组件
PASS 图标目录初始 180 / 3949
PASS 图标目录搜索 home 过滤
PASS 点击图标复制并显示 Snackbar
PASS 文档页 390px 无横向溢出
PASS 目录页 390px 无横向溢出
PASS 390px 预览器 iframe 与隐藏评审条
PASS 无页面 JS 错误
PASS 无 4xx/5xx 资源请求
TOTAL=45 PASS=45 FAIL=0
```

## 复测步骤与证据

所有证据位于 [`../evidence/2026-12-18/material-unified/`](../evidence/2026-12-18/material-unified/)，
共 20 张已查看截图。

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-121 | 原型画廊（浅色） | 打开 `index.html?theme=light` | 9 个页面缩略图、统一色板/字体/组件基础区 | 通过 | `../evidence/2026-12-18/material-unified/gallery.png` |
| F-121 | 原型画廊（深色） | 打开 `index.html?theme=dark` | 同一雾蓝灰色相切换浅/深色阶，卡片与色板不丢内容 | 通过 | `../evidence/2026-12-18/material-unified/gallery-dark.png` |
| F-121 | 目录页 | 打开 `pages/directory.html` | 11 行统一 Material Symbols Rounded tonal 图标、五列对齐、媒体行预览入口、行更多菜单可开合 | 通过 | `../evidence/2026-12-18/material-unified/directory.png` |
| F-121 | 目录页媒体预览 | 点击媒体行预览按钮 | M3 媒体预览对话框打开、标题/缩放读数/关闭按钮正常，遮罩关闭 | 通过 | `../evidence/2026-12-18/material-unified/directory-media.png` |
| F-121 | 压缩包目录页 | 打开 `pages/archive.html` | ZIP 横幅、下载压缩包按钮与虚拟条目列表 | 通过 | `../evidence/2026-12-18/material-unified/archive.png` |
| F-121 | Markdown 文档页（浅色） | 1440px 打开 `pages/doc.html?theme=light` | 主岛与 TOC 岛等高、5 个带图标 meta chips、M3 正文/表格/callout/代码块 | 通过 | `../evidence/2026-12-18/material-unified/doc.png` |
| F-121 | Markdown 文档页（深色） | 打开 `pages/doc.html?theme=dark` | 深色 tonal surface、callout 与 TOC 选中态清晰，无旧双主题混色 | 通过 | `../evidence/2026-12-18/material-unified/doc-dark.png` |
| F-121 | 文档页细轨 | 1180px 打开 `pages/doc.html` | 1100–1279px 显示右侧 24px 细轨、刻度与底部 FAB 回顶 | 通过 | `../evidence/2026-12-18/material-unified/doc-tablet-1180.png` |
| F-121 | 导航抽屉 | 点击 `#nav-toggle` | 左侧 M3 drawer 打开，当前文档高亮，遮罩关闭 | 通过 | `../evidence/2026-12-18/material-unified/doc-nav.png` |
| F-121 | 图片媒体预览 | 点击正文图片，放大后关闭 | M3 对话框打开、缩放读数变化、可关闭 | 通过 | `../evidence/2026-12-18/material-unified/doc-media.png` |
| F-121 | 外观浮层 + 深色 | 打开外观按钮并选深色 | 浮层为 M3 menu，选中项状态层与状态文字正确 | 通过 | `../evidence/2026-12-18/material-unified/doc-appearance-dark.png` |
| F-121 | 文档页 390px | 经 `viewer.html` 打开 390px 预览 | 390px 手机框、单列正文、内联目录、无横向溢出、隐藏内部评审条 | 通过 | `../evidence/2026-12-18/material-unified/mobile-doc.png` |
| F-121 | 目录页 390px | 经 `viewer.html` 打开 390px 预览 | 隐藏大小/时间列，操作列完整，无横向溢出 | 通过 | `../evidence/2026-12-18/material-unified/mobile-directory.png` |
| F-121 | 源码页 | 打开 `pages/source.html`，查找 `root` | Roboto Mono 行号/源码对齐、minimap、状态条，查找计数非 0/0 并高亮 | 通过 | `../evidence/2026-12-18/material-unified/source.png` |
| F-121 | HTML 源码页 | 打开 `pages/source-html.html`，切换分段 | 预览/源码分段按钮与 Trust 说明条正常 | 通过 | `../evidence/2026-12-18/material-unified/source-html.png` |
| F-121 | 搜索页 | 打开 `pages/search.html` | M3 搜索条、3 组结果、mark 高亮与继续搜索按钮 | 通过 | `../evidence/2026-12-18/material-unified/search.png` |
| F-121 | 未信任中断页 | 打开 `pages/trust.html` | 居中 tonal 面板、锁图标、路径、outlined/filled 按钮 | 通过 | `../evidence/2026-12-18/material-unified/trust.png` |
| F-121 | 错误页 | 打开 `pages/error.html` | 与 Trust 共用的空态组件与错误角色 | 通过 | `../evidence/2026-12-18/material-unified/error.png` |
| F-121 | 图标目录 | 打开 `pages/icons.html`，搜索 `home` | 初始 180 / 3949；搜索只保留 26 个 home 相关图标；点击复制出现 Snackbar | 通过 | `../evidence/2026-12-18/material-unified/icons.png`、`../evidence/2026-12-18/material-unified/icons-search.png` |
| F-121 | 复制/动效 | 点击文档代码块复制；检查 reduce-motion CSS | Snackbar 显示「已复制代码」；`prefers-reduced-motion` 下关闭 ripple 与过渡 | 通过（CDP 断言 + CSS 规则） | CDP 输出 + `styles/material.css` |

## 发现

- 原型统一为目标新设计语言：移除旧双主题色板与 40 个彩色文件图标，色调统一采用
  低饱和雾蓝灰种子色 `#5E6E82`（浅色 primary `#4F5F73`，深色 primary `#B9C8DD`，中性色
  为淡紫调冷灰）；颜色、字体、图标、形状、阴影、状态层、菜单/对话框/分段按钮/
  Snackbar 均由同一套 M3 token 推导；顶栏、面包屑、主岛、TOC 岛与操作顺序保持
  岛状布局不变。
- 已修复：页面引用的 `smartphone`、`auto_awesome`、`expand_more` 不在 3,949 个
  图标名清单内，分别替换为 `mobile`、`palette`、`keyboard_arrow_down`，60 个使用中
  图标全部通过校验。
- 已修复：任务列表 checkbox 移除了基线外 `accent-color`；`tokens.css` 仅在注释中
  出现黑名单关键字，扫描时先剥离注释后 0 violation。
- 已修复：源码页行号与代码曾因多余换行错位，改为逐行 inline span 后行号 top 对齐
  误差 ≤1px；文档页桌面滚动容器改为整高内滚，避免底部评审条压住内容滚动区。
- 已修复：复制脚本对代码块内 `data-copy="auto"` 优先取 `pre code` 文本，解决整页
  复制与代码复制取错来源的问题。
- 已补齐：目录页与压缩包目录页的媒体行预览入口（Visibility 图标）与共用 `#media-dialog`，此前只有文档正文图片可打开预览；目录操作列扩到 132px，390px 下操作列自动宽度无溢出。
- 原型与生产差异：原型采用静态假数据，导出菜单/继续搜索/打包下载只演示交互；
  图标目录页面只作评审，产品内不新增路由；本轮不改生产 `src/`、`web/`。

## 覆盖缺口

- 未在 Chromium 88 真机/旧内核上做像素截图回归，仅做 CSS 基线黑名单扫描与现代
  Chrome 159 视觉截图。
- 未接入后端与真实导出流程；导出 HTML 内嵌字体与离线包在迁移阶段验证。
- 新设计目前停留在原型；生产页面迁移、ADR 更新与全量浏览器探针尚未执行。
- 未逐一截图浅色/深色所有页面对照，重点是文档页深色、画廊深色、外观浮层及各页
  浅色基准与 390px 预览。

## 结论

原型阶段通过：统一 Material 3 设计语言的画廊、9 个页面原型、390px 预览器、
图标目录、交互脚本与设计 token 已交付，43/43 交互断言与静态扫描通过，可进入评审；
评审确认后再立项迁移生产页面并更新规范/ADR/测试。
