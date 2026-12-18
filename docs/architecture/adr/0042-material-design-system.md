# Material 3 视觉系统：GitHub 浅色 + Dracula 深色、单一风格、内嵌字体与全量图标

- Status: accepted（已落地；2026-12-18 起色彩体系与文件图标部分被 [ADR 0045](0045-unified-material-3-language.md) 取代）
- Date: 2026-12-17

## 背景

现有界面由手写 `app.css` 与 18 + 25 个内联线性 SVG 图标组成，外观有 `xcode` /
`classic` 两套风格预设和三份手写色板。用户希望统一为 Material Design 3 观感，
并引入更多官方图标。2026-12-17 的 grilling 轮次确认了路线、兼容基线与交付方式。

## 决定

1. **采用 Material 3**（Material You）视觉语言，不引入 Tailwind 与 `@material/web`；
   继续手写 CSS + M3 token（color roles、type scale、shape、elevation、state layer、
   motion），由 esbuild 打包，保持单文件、零外部请求与 Chromium 88 基线（ADR 0024）。
2. **换皮 + M3 组件升级，保留外壳布局**：不改变全宽外壳、顶栏 + 缝隙面包屑 + 主岛 +
   TOC 岛结构、`.content-card` 滚动容器、操作顺序（搜索/复制/下载/其余）、岛屿边界
   与交互契约。组件升级为 M3 视觉、状态层、ripple 与标准 M3 动效，并在
   `prefers-reduced-motion: reduce` 下关闭动效与 ripple。
3. **单一 Material 风格**：删除 `xcode` / `classic` 两套预设，只保留 Material 风格
   与系统 / 浅色 / 深色三态；`data-style` 与 `mdview-style` 迁移阶段移除。
4. **浅色 GitHub + 深色 Dracula**：继续只保留单一 Material 3 组件/shell 风格，但
   明暗两套使用不同取色。浅色沿用 GitHub 配色（`#f6f8fa` 背景 / `#ffffff` 表面 /
   `#0969da` 主色 / `#ddf4ff` 容器 / `#cf222e` 错误红 / `#fff8c5` 搜索高亮）；
   深色使用 Dracula 配色（`#282a36` 背景/表面 / `#44475a` 当前行/最高容器 /
   `#bd93f9` 紫色主色 / `#8be9fd` 青色次色 / `#ff79c6` 粉色第三色 /
   `#ff5555` 错误红），代码高亮 token 也切到 Dracula 主题色。错误态保留红色；
   logo 与 favicon 保留现有品牌蓝。浅色与深色各一份完整 color roles，系统深色与
   手动深色两份 token 继续由 `tests/check-css-baseline.mjs` 逐项比对。
5. **字体**：全站界面与正文统一内嵌 Roboto 可变字体（拉丁子集，OFL 1.1），中文回退
   系统中文字体；代码块、源码页与行号内嵌 Roboto Mono（OFL 1.1）。导出单文件 HTML
   也内嵌 Roboto 与 Roboto Mono，避免每个导出文件多出数 MB 的图标字体（仅界面使用
   Material Symbols）。
6. **图标**：全量引入 Material Symbols Rounded 可变字体（npm `material-symbols@0.51.0`，
   3,949 个图标，Apache-2.0，woff2 约 5.2 MB），离线内嵌进二进制，通过
   `/_assets/...?__mdview=asset&v=<hash>` 提供；界面图标统一用字形连字渲染；保留
   `assets/file-icons/` 的 40 个彩色 Material 文件类型图标。产品内不新增图标目录路由，
   可搜索图标目录只作为原型评审页存在。
7. **原型先行**：全部页面类型、桌面 / 390px 移动布局与主要浮层以可交互 HTML 原型
   评审，原型直接复用目标 token 文件与接近生产的 DOM 结构（评审原型已完成使命，
   随 2026-12-19 文档整理删除，生产实现以代码与现行文档为准）。
8. **交付流程**：主 Issue + `feat/material-design` 分支；按项目梳理、原型、图标接入、
   页面迁移分阶段本地提交，阶段评审后再 push / 开 PR；同步更新受影响的 ADR、F-xx、
   夹具、浏览器探针与测试报告。

## 考虑过的替代方案

- **Tailwind v3 / v4**：Tailwind 只提供原子类，不提供 Material 组件与观感；v4 需要
  Chromium 111+，与 88 基线冲突；v3 需大改 Rust 模板类名与导出取色逻辑，收益低。
- **`@material/web` Web Components**：组件完整，但依赖现代浏览器特性与额外运行时，
  与 Chromium 88 和单文件体积约束冲突。
- **M3 默认紫 / 纯单色灰 / 冷灰主色 / 全站同一种蓝**：纯灰与冷灰主色观感沉闷，
  全站同一种蓝又被认为缺少层次；最终采用浅色 GitHub + 深色 Dracula 两套取色，
  组件与布局仍共用同一套 Material 3 结构。
- **全量 SVG sprite 代替字体**：无字体闪烁，但每页 HTML 都携带数 MB sprite；可变字体
  一次缓存且支持 FILL/wght 轴。
- **只补 UI 所需图标**：不满足“全量引入”的目标。

## 后果

- 迁移阶段需重写 `app.css` 的色板与组件规则，调整 `export.ts` 裁剪与 `offline.rs`，
  更新 `tests/check-css-baseline.mjs` 的深色比对与大量浏览器探针断言。
- 发布二进制预计增加约 5.5 MB 字体体积；导出 HTML 增加约 170 KB 内嵌字体。
- 现有 40 个彩色文件类型图标与 Trust / CSP / 路径 / 搜索等非视觉硬约束保持不变。
- 现行视觉以 [ADR 0045](0045-unified-material-3-language.md) 与
  [生产测试报告](../../testing/reports/browser-report-2026-12-18-material-unified-production.md)
  为准；设计评审时期的项目梳理、接入方案与原型画廊已在 2026-12-19 文档整理中删除。
