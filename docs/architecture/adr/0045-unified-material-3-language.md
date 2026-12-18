# 统一 Material 3 设计语言：低饱和雾蓝灰单一种子色与统一文件图标

- Status: accepted（已落地：生产样式/模板/图标/测试同步完成）
- Date: 2026-12-18
- 取代：[ADR 0042](0042-material-design-system.md) 的第 4 条（GitHub 浅色 + Dracula 深色）与第 6 条中“保留 40 个彩色文件图标”部分；其余仍有效。

## 背景

2026-12-17 的生产迁移虽然引入了 M3 token 与 Roboto / Material Symbols，但浅色
GitHub 蓝与深色 Dracula 紫仍是两套色相，文件类型仍使用 40 个彩色 SVG，主岛元信息
仍是点分隔纯文本。2026-12-18 的 `docs/prototypes/material-unified/` 原型重新收束
设计语言，用户确认进入生产开发；因长时间阅读紫罗兰色易疲劳，种子色后调整为低饱和雾蓝灰 `#5E6E82`，并保留“后续可调整种子色”的空间。

## 决定

1. **单一种子色 tonal 色板**：以低饱和雾蓝灰 `#5E6E82` 作为唯一颜色种子。
   浅色 primary `#4F5F73` / primary-container `#DDE5F0` / background `#F8F9FB` /
   surface-container-lowest `#FFFFFF`；深色 primary `#B9C8DD` /
   primary-container `#37475A` / background `#121417` / surface-container-lowest `#0D0F12`。
   中性色为蓝灰冷灰（浅色 `#F8F9FB`–`#E0E3E8`，深色 `#121417`–`#343840`），
   成功/警告/错误保留语义色容器；系统深色与手动深色两份 token 保持逐项一致。
   链接使用 primary 深一档角色并保留正文下划线：浅色 `#4F5F73` 对 `#F8F9FB` 对比度
   6.2:1，深色 `#B9C8DD` 对 `#121417` 对比度 10.9:1。
2. **保持壳层几何与交互契约**：顶栏、缝隙面包屑、主岛、TOC 岛、目录列宽、操作
   顺序、岛屿清单与滚动规则不变；顶栏/主岛/文件按钮调整为 40×40 圆形图标按钮，
   主岛与顶栏圆角 28px，主岛无描边（保留 elevation-1）。
3. **组件语言统一**：按钮/菜单/弹层/搜索条/输入框统一 M3 圆角、状态层与 ripple；
   主岛元信息由纯文本改为带 Material Symbols 图标的 tonal assist chips
   （primary-container 高亮文件类型，编码与时间在窄屏隐藏）。
4. **文件图标按类型独立 + 统一中性容器**：用户明确要求“每一种文件类型都有它自己的
   图标”，而 Material Symbols 官方库没有各编程语言/配置格式的专属标识，因此
   `src/file_icons.rs` 内嵌 40 个 Material Design Icons（Pictogrammers 社区
   Material 风格图标库，Apache-2.0）单色 SVG（`fill="currentColor"`，`file_icon_for`），
   全部渲染在统一的 40px 中性 `surface-container-highest` 圆角底块内，不按文件类别
   区分底色，图标形状本身承担类型识别；未知/无后缀回退 Material Symbols `draft`，
   文件夹保留 Material Symbols `folder` 且共用同一中性底块。其余界面与元信息图标
   继续统一 Material Symbols Rounded。
5. **字体与基线不变**：继续内嵌 Roboto / Roboto Mono / Material Symbols Rounded，
   Chromium 88 基线、单文件零外部请求与导出内嵌字体策略不变；正文标题统一 500
   字重，表格改为横向分隔线与圆角 tonal 容器。
6. **颜色可调整**：颜色集中在 `web/src/styles/app.css` 的 `:root` 与两份深色 token
   块；后续更换种子色时重新派生整组明暗 color roles 即可，组件不写死色值。

## 后果

- `web/src/styles/app.css` 追加统一 M3 视觉覆盖层并替换全部 color roles/别名与代码
  高亮 token；`src/server.rs::PageMeta`、`list_dir` 与 `file_icons.rs` 改为 tonal
  chips 与“SVG 文件图标 + 统一中性底块”；单测/黑盒/浏览器探针的旧色值、32px 顶栏、
  表格竖线与图标断言同步更新。原型画廊保留评审时的分类色底稿，生产按后续反馈统一
  为中性底块。
- `assets/file-icons/` 的 40 个 Material Design Icons 单色 SVG 随二进制打包
  （约 29 KB）并计入图标体积；`THIRD-PARTY-NOTICES.md` 与
  `assets/file-icons/LICENSE-material-design-icons.txt` 记录 Apache-2.0 来源。
- 种子色调整仍需重新生成浅/深/系统深色 token 并同步缩略图/证据；原型与生产共用
  同一套语义角色。
- 关联：[统一原型画廊](../../prototypes/material-unified/README.md) ·
  [原型报告](../../testing/reports/browser-report-2026-12-18-material-unified.md) ·
  [生产测试报告](../../testing/reports/browser-report-2026-12-18-material-unified-production.md)
