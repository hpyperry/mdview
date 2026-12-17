# 外观预设（Xcode / 经典）复测文档

> 历史说明（2026-12-17）：F-103 的外观预设已被 [F-121](../../../docs/reference/features.md) /
> [ADR 0042](../../../docs/architecture/adr/0042-material-design-system.md) 取代，
> `data-style` 与 classic 预设已移除；当前外观复测见
> [`tests/fixtures/material-design/README.md`](../material-design/README.md)。本文保留作历史记录。

- 关联：Issue [#82](https://github.com/hpyperry/mdview/issues/82) / F-103
- 关联测试报告：[browser-report-2026-12-07-appearance-presets.md](../../../docs/testing/reports/browser-report-2026-12-07-appearance-presets.md)
- 夹具根：`tests/fixtures/appearance-presets/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/appearance-presets --trust --port 8003 --port-tries 0
```

- 入口：`/`（本页），`/demo.md`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== appearance ==` 段（浮层开关、风格与明暗切换、写入失败、Esc 与点击外部关闭）、`src/server.rs` 的 `markdown_renders_when_trusted`、`tests/check-css-baseline.mjs`（两套预设各两份深色逐项一致）；本页为人工视觉复测

## 背景

改之前外观只有主题三态，配色写死在一套 GitHub / VS Code 观感里。现在
`<html data-style>` 承载风格预设：`xcode`（默认）与 `classic`（原来的观感）。
顶栏的主题按钮换成「外观」，浮层里同时选风格与明暗。

预设只换色板：主岛卡片、边框、圆角、阴影、TOC 岛与顶栏结构都保留，不把内容区
压平成一张白纸。每套预设都要手写浅色与两份深色（系统深色、手动深色），打印与
导出只取当前预设的浅色 token。取舍见
[ADR 0039](../../../docs/architecture/adr/0039-appearance-presets.md)。

## 复测步骤

1. 操作：按上面的命令启动，打开 `/`。
   预期：默认是「Xcode」——窗口浅灰底、白色内容卡片带细边框、蓝色强调
   `#007aff`；卡片、TOC 岛与顶栏的外壳都还在，没有被压成无边框白页。

2. 操作：滚动到「表格」与「任务列表」两节。
   预期：表格每个单元格都有四边细线（竖线可见），表头浅灰底、下边框略深；
   任务列表显示只读复选框，`[x]` 是勾选态、`[ ]` 是空框，标记本身不出现。

3. 操作：滚动到「提示块」「脚注」「定义列表」「行内扩展」「数学」五节。
   预期：提示块是左侧色条 + 淡底（Note/Tip/Warning/Caution 颜色不同）；脚注在文末
   汇总成区块，上标编号可点；定义列表是术语 + 缩进定义；`==高亮==` 有底色、
   `++插入++` 有下划线、`||剧透||` 是浅底可见文字；emoji 短码变成表情；
   数学是等宽内联块，不做公式排版。

4. 操作：在「标题锚点」一节点「跳到「代码」」。
   预期：页面滚到「代码」一节，标题前出现 `#` 锚点（悬停时可见）。

5. 操作：点右上角「外观」，在浮层里选「经典」。
   预期：配色变回 GitHub 灰底与 `#0969da` 强调；卡片、边框与圆角结构不变。

6. 操作：在浮层里依次选「浅色」「深色」「跟随系统」。
   预期：明暗立刻切换，三选一互斥；「跟随系统」跟随操作系统的深浅色。

7. 操作：把外观切到「Xcode」，用开发者工具看 `:root`。
   预期：`--bg` 是 `#f5f5f7`，`--accent` 是 `#007aff`；切到「经典」后同一组变量
   变成 `#f6f8fa` / `#0969da`。

8. 操作：切到深色再看一遍。
   预期：Xcode 深色是 `#1c1c1e` 窗口底与 `#262628` 卡片面，强调色 `#0a84ff`；
   代码块、表格与引用块的边框仍然可见。

9. 操作：刷新页面。
   预期：风格与明暗都记住；首屏没有从「Xcode」跳到「经典」的闪烁。

10. 操作：断网或在开发者工具里禁用 localStorage 写入，再切换。
   预期：外观本地仍然切换，只是刷新后回到默认。

11. 操作：文档页点「导出图片」，再切到「深色」导出一次；随后用浏览器打印预览。
   预期：两次导出的 PNG 都是当前风格的浅色配色；打印预览不出现深色底。

12. 操作：禁用 JavaScript 后打开 `/`。
   预期：默认「Xcode」照常阅读，右上角外观按钮隐藏。

## 已知限制

- 只用系统字体栈，不打包字体；Xcode 观感靠色板、分隔线与系统字体近似，不是
  逐像素复刻 Xcode。
- 代码高亮沿用 VS Code 配色（[ADR 0005](../../../docs/architecture/adr/0005-vscode-1.142-as-oracle.md)），
  预设只改代码块容器。
- 正文行宽上限仍是 1200px（[ADR 0028](../../../docs/architecture/adr/0028-full-width-shell-and-toc-split.md)）。

## 清理

- 停止临时服务，释放端口。
