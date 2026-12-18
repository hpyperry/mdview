# 外观预设：风格与明暗分离

- Status: superseded by [0042](0042-material-design-system.md)（2026-12-17 起单一 Material 3 风格，移除 xcode/classic 预设与 data-style；对应夹具、报告与截图已随 2026-12-19 文档整理删除）
- Date: 2026-12-07

现有外观只有主题三态（[F-54](../../reference/features.md)），排版与配色写死在
一套 GitHub Docs / VS Code 观感里。用户希望能在不同观感之间切换，而不是只有一个
深浅开关。

## 决定

1. **两层但一次选择**：`<html data-style>` 承载风格预设（`xcode` / `classic`），
   `data-theme` 继续承载明暗（system / light / dark）。界面上只给一个「外观」浮层，
   里面分成「风格」与「明暗」两组单选。
2. **预设是整站的**：顶栏、目录、搜索页、源码页、正文共用同一套 token；风格只换
   token 值与少量正文组件规则，不复制页面结构。
3. **`xcode` 是默认值**：服务端直接在 `<html data-style="xcode">` 里写出默认，
   无 JS 时也是 Xcode；`classic` 由 head 里的内联脚本按 `mdview-style` 修正，
   CSS 在脚本之后加载，因此不闪。
4. **每套预设写三份色板**：`:root`（Xcode 浅色）+ `[data-style="classic"]`（经典浅色），
   以及每套两份深色（系统偏好、手动切换）。`tests/check-css-baseline.mjs` 逐项比对
   每套的两份深色。
5. **打印与导出永远浅色**：深色规则放进 `@media screen`，打印时自然回落到当前预设的
   浅色 token；`export.ts` 按 `data-style` 取 `:root` 或
   `[data-style="classic"]` 的浅色变量。不再在打印样式里复制第三份色板。
6. **只换色板，保留岛的外壳**：主岛卡片、边框、圆角、阴影、TOC 岛与顶栏结构都沿用
   现有实现，预设不删除卡片边框，也不改正文行宽；风格差异只来自色板与代码块容器。
7. **代码高亮不跟预设走**：仍用 VS Code 配色（[ADR 0005](0005-vscode-1.142-as-oracle.md)），
   预设只调整代码块容器（底色、圆角、边框）。
8. **只用系统字体栈**：不打包字体，不引入外部请求；风格差异靠字号、字重、留白、
   边框与配色。

## 考虑过的替代方案

- **两维自由组合（配色 × 排版）**：组合更多，但 UI、存储与验收翻倍，收益有限。
- **直接替换旧观感**：实现最省，但用户失去回退与对比路径。
- **打包 webfont 做视觉差异**：会破坏单文件体积与零外部请求的收益。
- **在打印样式里再写一份浅色色板**：三份副本难维护，且会和预设脱节。

## 后果

- [ADR 0024](0024-browser-baseline-chromium-88.md) 的「静态双色板」扩展为「每个风格
  两份深色」；新风格必须同时补齐三份。
- `theme` 岛改名为 `appearance`，负责浮层、偏好存储与状态说明；`data-islands` 清单
  与相关测试同步更新。
- 明暗按钮从「点一下循环」变成浮层里的三选一，F-54 的交互口径随之更新。
- 新增 [F-103](../../reference/features.md)。原复测夹具
  `tests/fixtures/appearance-presets/` 与报告
  `docs/testing/reports/browser-report-2026-12-07-appearance-presets.md` 已随
  2026-12-19 文档整理删除；本 ADR 已被 ADR 0042 取代。
