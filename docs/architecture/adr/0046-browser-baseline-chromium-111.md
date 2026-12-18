# 浏览器兼容基线：Chromium 111

- Status: accepted；取代 [ADR 0024](0024-browser-baseline-chromium-88.md) 的 Chromium 88 基线。CSS 约束由 [`tests/check-css-baseline.mjs`](../../../tests/check-css-baseline.mjs) 执行，JS/构建目标由 [`tests/check-js-baseline.mjs`](../../../tests/check-js-baseline.mjs) 执行。
- Date: 2026-12-19
- 关联：Issue [#136](https://github.com/hpyperry/mirador/issues/136)、方案 [`../browser-baseline-111-plan.md`](../browser-baseline-111-plan.md)、调研 [`../../research/browser-baseline-2026-12.md`](../../research/browser-baseline-2026-12.md)

## 背景

3.3.x 是最后一个支持 Chromium 88 的版本。外部调研显示 2026 年 12 月主流框架的默认下限已经收敛到 Baseline Widely Available：

- Vite 8 默认 `baseline-widely-available`，固定为 2026-01-01 的 Chrome 111 / Edge 111 / Firefox 114 / Safari 16.4；
- Next.js 默认 Chrome 111+ / Edge 111+ / Firefox 111+ / Safari 16.4+；
- Tailwind CSS v4 要求 Chrome 111 / Safari 16.4 / Firefox 128；
- GitHub 使用滚动的 Baseline Widely Available 加少量按需 JS polyfill，CSS/HTML 不做 polyfill。

mirador 继续锁 88 会错过 111 已稳定支持的布局/颜色/视口能力（`@container`、`:has()`、`color-mix()`、`dvh` 等），而只为少数内网旧内核维护静态回退的成本越来越高。内部见到的 105 内核出现过“版本号够但 API 缺失”的情况，因此版本号之外仍保留关键 API 的轻量检测。

## 决定

1. **最低支持改为 Chromium 111**。4.0 起不承诺 Chromium 88–110；旧版本只保留低成本回退用于诊断，不进入验收门槛。
2. **单一现代构建**：`web/build.mjs` 与 `tools/build-assets` 的 JS/CSS target 改为 `chrome111`，重建 `assets/highlight.min.js`；不做 legacy 双构建、不引入 SystemJS/core-js 全量 polyfill/外部 CDN。
3. **CSS 111 感知**：≤111 语法（`color-mix()`、`@container`、`:has()`、`dvh`、`overflow: clip` 等）可直接使用；>111 语法（`light-dark()` 123、`text-wrap` 114、`subgrid`/@starting-style 117、完整 CSS nesting 120 等）不得裸用。`color-mix()` 主题 token 放在 `@supports` 中并保留静态 rgba 旧值；`dvh` 前保留 `vh` 声明。两份深色色板继续逐项一致。
4. **JS 与导出**：`AbortSignal.timeout` 等 ≤111 API 可使用并保留旧内核回退；现有剪贴板、观察器、`showModal`、`replaceChildren` 等低成本 guard 保留。单文件 HTML、PNG、离线包导出继续以 111 为基线并纳入回归。
5. **测试**：最新 Chrome 全量；真实 Chromium 111 为发布门禁；Chromium 109/105 做诊断与低成本回退检查；`browser-probe` 增加删除可选 API 的降级模拟；静态 CSS/JS 基线检查接入 `run-all.sh` 与 CI。
6. **历史不改写**：`CHANGELOG.md`、`docs/releases/*` 与 88 实测报告保留历史表述；当前文档、AGENTS、功能矩阵使用 111。

## 后果

- 现代浏览器可直接使用 111 基线能力，CSS 代码更短、主题派生更一致；88 的静态色板不再是唯一实现路径，但仍作为回退保留。
- 105/109 等低于 111 的客户端仍能获得主题回退与主要功能，但不再承诺完整视觉；高于 111 的能力如果以后要用，必须带 `@supports`/运行时检测和测试。
- 导出单文件 HTML/离线包与站点共享 111 基线；在低于 111 的浏览器中打开导出文件可能出现颜色/高度回退差异。
- 旧 88 夹具、报告与 `chromium-baseline/probe.html` 归档为历史资料；新增 `browser-baseline-111` 自检页与低版本探针。

## 验证

- `node tests/check-css-baseline.mjs`、`node tests/check-js-baseline.mjs`
- `node tests/browser-probe.mjs`（含缺失可选 API 降级模拟）
- `node tests/baseline-probe.mjs --profile=111|109|105`（真实 Chromium 快照；111 门禁，109/105 诊断）
- `bash tests/run-all.sh` 与测试报告（`docs/testing/reports/browser-report-2026-12-19-browser-baseline-111.md`）
