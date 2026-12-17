# 主 Issue 草稿（因 gh 认证失效暂未发布）

> 使用 `docs/agents/issue-tracker.md` 的 `gh issue create` 发布；正文可直接作为 Issue body。

## 目标

把 mdview 全站视觉统一为 Material Design 3，引入全量 Material Symbols Rounded
图标与 Roboto / Roboto Mono 字体，同时保持单文件、零外部请求、Chromium 88 基线
与现有外壳布局约定。

## 范围

- 设计系统：冷灰为主 + 蓝点缀的 M3 token（color roles / type scale / shape /
  elevation / state layer / motion），单一 Material 风格，删除 xcode / classic 预设。
- 组件：按钮、图标按钮、芯片、徽标、搜索栏、菜单、浮层、对话框、分段按钮、TOC 岛、
  源码页、目录页、搜索页、Trust / 错误页与主要浮层统一 M3 形态；标准 M3 动效 + ripple，
  支持 `prefers-reduced-motion`。
- 图标：全量内嵌 Material Symbols Rounded 可变字体（3,949 个，woff2 约 5.2 MB）；
  保留 40 个彩色文件类型图标；产品内不新增图标目录页。
- 字体：全站 Roboto / Roboto Mono 拉丁子集内嵌，中文回退系统字体；导出 HTML 与
  离线包也内嵌两套字体。
- 布局：保留全宽外壳、顶栏 + 缝隙面包屑 + 主岛 + TOC 岛、`.content-card` 滚动容器、
  操作顺序与岛屿边界（ADR 0026/0028/0029/0034/0036/0041）。
- 分阶段：项目梳理 → 可交互原型画廊 → 图标字体接入 → 页面与岛屿迁移 → 导出/测试/
  文档收尾。

## 验收标准

1. 原型阶段：`docs/prototypes/material/index.html` 画廊覆盖全部页面类型、桌面与 390px
   布局、暗色主题、主要浮层与全量可搜索图标目录；原型 CSS 通过 Chromium 88 基线扫描；
   交互测试通过（见 `browser-report-2026-12-17-material-prototype.md`）。
2. 迁移阶段：生产页面使用 `web/src/styles/tokens.css` 与 M3 组件，不再输出
   `data-style` / `mdview-style`；`tests/check-css-baseline.mjs` 通过并校验唯一
   Material 深色双写一致。
3. 图标/字体阶段：字体经 `/_assets/*?__mdview=asset&v=<hash>` 嵌入与缓存，资产 hash
   覆盖新字体；`THIRD-PARTY-NOTICES.md` 更新；页面零外部请求、无 CSP violation。
4. 导出阶段：单文件 HTML 与离线包内嵌 Roboto / Roboto Mono，导出样式裁剪不丢正文
   与代码高亮。
5. 测试阶段：Rust 单测、渲染兼容、golden、黑盒 HTTP、浏览器探针、CSS 基线、旧内核
   断言与性能/体积预算全部更新并通过；夹具与测试报告登记到 `docs/testing/`。
6. 文档阶段：ADR 0042 接受，受影响 ADR（0008/0024/0039 等）、`features.md`、
   `AGENTS.md` 与复测文档同步更新。

## 备注

- 设计决策：ADR `docs/architecture/adr/0042-material-design-system.md`
- 项目梳理：`docs/design/material-design-audit.md`
- 图标与字体接入方案：`docs/design/icon-integration.md`
- 原型画廊：`docs/prototypes/material/README.md`
- 原型测试报告：`docs/testing/reports/browser-report-2026-12-17-material-prototype.md`
- 本地分支：`feat/material-design`（阶段本地提交，评审后 push / 开 PR）
