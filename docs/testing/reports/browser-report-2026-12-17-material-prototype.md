# Material 3 可交互原型测试报告（2026-12-17）

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 夹具：`tests/fixtures/material-prototype/README.md`（README-only；入口为原型画廊）
- 类型：browser（原型视觉 + 交互演示）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-17 |
| 分支 / commit | `feat/material-design` @ 工作区（原型阶段本地提交前） |
| 平台 | macOS 27.2.1 arm64 |
| Node / Chrome | Node v22.22.3 / Google Chrome 159.0.8154.60 headless |
| 被测入口 | `http://127.0.0.1:4173/docs/prototypes/material/index.html`（仓库根 `python3 -m http.server 4173`） |
| 端口 | 4173（临时静态服务器，复测后已停止） |

## 自动检查

| 套件 | 命令 | 结果 |
|---|---|---|
| 仓库 CSS 基线 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 88+)`（生产样式未改动） |
| 原型 CSS 基线扫描 | 对 `docs/prototypes/material/styles/*.css` 按 `check-css-baseline.mjs` 的 13 条黑名单规则扫描 | 0 violation（未使用 `light-dark()`/`color-mix()`/`:has()`/`@layer`/CSS 嵌套/`accent-color` 等） |
| 深色 token 双写比对 | 解析 `tokens.css` 系统深色与 `[data-theme="dark"]` 块 | 84 项 token 逐项一致 |
| 图标名校验 | 扫描原型页面 `material-symbols-rounded` 内容对照 `assets/icons.js` | 55 个使用中的名称全部存在；全量 3,949 个 |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok (839 checked)` |
| Web 类型检查 | `npm --prefix web run typecheck` | 通过（未改 `web/`，回归确认） |
| CDP 交互断言 | 临时脚本（见下文）在 Chrome 159 headless 打开原型页 | 23/23 PASS |

原型阶段未修改 Rust 与 `web/` 生产代码，未重跑 `cargo test` / 黑盒 / 577 项浏览器
探针；这些套件在页面迁移阶段按改造内容更新后统一执行。

## CDP 交互断言结果（23/23）

```text
PASS fonts loaded
PASS file icon font rendered
PASS appearance pop opens
PASS theme switches to dark
PASS theme switches back light
PASS nav opens
PASS nav closes on scrim
PASS row more menu opens
PASS search pop opens
PASS media opens
PASS media zoom
PASS media closes
PASS toc island matches card height
PASS export menu opens
PASS doc find panel opens
PASS doc image preview opens
PASS copy snackbar appears
PASS source find counts :: 1/6
PASS icons catalog initial count :: 显示 180 / 3949 个图标（共 3949）
PASS icons search filters :: 显示 26 / 26 个图标（共 3949）
PASS icon click copies snackbar
PASS viewer renders 390 iframe and hides embedded proto bar :: {"w":390,"cls":"viewer-frame-mobile","doc":true,"bar":"none"}
PASS no page JS errors
TOTAL=23 PASS=23 FAIL=0
```

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-121 | 原型画廊 | 打开 `docs/prototypes/material/index.html` | 9 个页面卡片缩略图齐全，设计基础区展示色板/字体/组件/图标入口 | 通过 | `../evidence/2026-12-17/gallery.png` |
| F-121 | 目录页 | 打开 `pages/directory.html`，切换深浅、打开导航/搜索/更多菜单/媒体预览 | 浅色 GitHub 配色表面 + 彩色文件图标，五列对齐，浮层与媒体预览可开合，按钮 ripple 正常 | 通过 | `../evidence/2026-12-17/directory.png` |
| F-121 | 压缩包目录页 | 打开 `pages/archive.html` | 包信息横幅与下载压缩包按钮显示正常 | 通过 | `../evidence/2026-12-17/archive.png` |
| F-121 | Markdown 文档页（浅色） | 1440px 打开 `pages/doc.html` | 顶栏居中文件名、sticky 操作栏、M3 正文/表格/代码块/提示块，TOC 岛与主岛同高 | 通过 | `../evidence/2026-12-17/doc.png` |
| F-121 | Markdown 文档页（深色） | `pages/doc.html?theme=dark` | 深色 Dracula surface、紫色/青色链接与选中、正文与 TOC 对比度正常 | 通过 | `../evidence/2026-12-17/doc-dark.png` |
| F-121 | 文档页细轨 | 1180px 打开 `pages/doc.html` | 1100–1279px 显示右侧 24px 细轨与悬停大纲 | 通过 | `../evidence/2026-12-17/doc-tablet-1180.png` |
| F-121 | 文档页 390px | 经 `viewer.html` 打开 390px 预览 | 正文单列铺满、内联目录、无横向溢出，预览内隐藏评审条 | 通过 | `../evidence/2026-12-17/mobile-doc.png` |
| F-121 | 目录页 390px | 经 `viewer.html` 打开 390px 预览 | 隐藏大小/时间列，行操作完整可见，名称最多两行 | 通过 | `../evidence/2026-12-17/mobile-directory.png` |
| F-121 | 源码页 | 打开 `pages/source.html`，点击查找输入 `root` | Roboto Mono 行号/高亮、minimap、状态条；查找计数 1/6 并高亮命中行 | 通过 | `../evidence/2026-12-17/source.png` |
| F-121 | HTML 源码页 | 打开 `pages/source-html.html` | 预览/源码分段按钮显示，源码高亮与 Trust 说明正常 | 通过 | `../evidence/2026-12-17/source-html.png` |
| F-121 | 搜索页 | 打开 `pages/search.html` | 页头搜索栏、结果分组/徽标/高亮与继续搜索按钮正常 | 通过 | `../evidence/2026-12-17/search.png` |
| F-121 | 未信任中断页 | 打开 `pages/trust.html` | 锁图标、路径、取消/仍要打开按钮居中显示 | 通过 | `../evidence/2026-12-17/trust.png` |
| F-121 | 错误页 | 打开 `pages/error.html` | 404 徽标、说明与返回首页/搜索按钮居中显示 | 通过 | `../evidence/2026-12-17/error.png` |
| F-121 | 图标目录 | 打开 `pages/icons.html`，搜索 `home`，点击图标 | 显示 180 / 3949；搜索只保留 home 相关 26 个；点击出现 Snackbar | 通过 | `../evidence/2026-12-17/icons.png` |
| F-121 | 复制/动效 | 文档页点击复制，系统开启 reduce motion | 复制出现 Snackbar；reduce motion 下关闭 ripple 与动画 | 通过（Snackbar 自动断言，reduce motion 见 CSS 规则） | CDP 输出 + `styles/material.css` |

## 发现

- 通过项：字体（Material Symbols Rounded / Roboto / Roboto Mono）均加载成功；
  17 个原型交互场景无 JS 报错、无 favicon 404。
- 已修复：移动端文档正文因 `--read-width` 计算过窄导致居中列塌缩，已在 ≤1100px
  改为铺满单列；目录页行操作列在含源码入口时宽度不足，已由 96px 调到 128px；
  源码页 minimap 初始 `display:none` 已修正；原型页面补充 favicon 链接消除
  `/favicon.ico` 404。
- 已修复：原型页面的主题脚本原先在 `prototype.js`（defer）里才读取
  `localStorage`，深色模式下点击链接切页会先按系统浅色绘制再切深色，造成闪烁；
  现已在全部原型页 `<head>` 的 CSS 之前加入内联主题脚本，与生产 `html_page`
  的预绘制主题逻辑一致，跨页切换不再闪明暗。
- 原型与生产差异：原型采用静态假数据，导出菜单/继续搜索/打包下载只演示交互；
  图标目录只存在于原型，产品内不新增路由。

## 覆盖缺口

- 未在 Chromium 88 真机/旧内核上做像素截图回归，仅做 CSS 基线黑名单扫描与现代
  Chrome 159 视觉截图。
- 未接入后端与真实导出流程；导出 HTML 内嵌字体的效果在迁移阶段验证。
- 未做浅色/深色所有页面逐像素对比，仅抽查文档页深色、文档页/目录页 390px 与
  1180px 细轨。

## 结论

原型阶段通过：项目梳理、可交互原型画廊、全量图标目录、图标/字体接入方案与 ADR
已交付，可进入评审；评审确认后按方案进入生产迁移阶段（下一阶段再跑全量测试并
更新受影响 ADR / 夹具 / 探针）。
