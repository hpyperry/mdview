# minimap 生命周期复测

- 关联：Issue #99 / PR #100 / F-107 / F-111
- 关联测试报告：`docs/testing/reports/test-report-2026-12-09-minimap-lifecycle.md`
- 证据：报告内命令输出与断言名（非视觉）
- 夹具根：无新增静态夹具；使用浏览器探针临时根
- 入口：`/AGENTS.md?raw=1` 或任意源码页

## 复测步骤

1. `node tests/browser-probe.mjs`，确认：
   - `minimap dpr 变化重建画布`：把 deviceScaleFactor 从 1 切到 2，
     `canvas.width === clientWidth * 2`；
   - `minimap 跟随系统明暗重绘`：模拟 `prefers-color-scheme: dark`，canvas 像素校验和变化。

2. 手工：源码页拖到不同 DPR 显示器，滚动缩略图不应出现纵向比例错或裁切；
   系统切深色/浅色，缩略图颜色应立刻跟随。

3. 拖窗改变尺寸时快速滚动，缩略图与右侧滚动条应与卡片保持对齐。

## 已知限制

- 代码块 IntersectionObserver 的 root 仍在挂载时抓取，跨 900px 断点后可能过度预取；
  本次只修了源码分块的 `scrollRoot`。
