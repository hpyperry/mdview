# Chromium 111 基线自检 复测文档

- 关联：Issue [#136](https://github.com/hpyperry/mirador/issues/136) / F-93、F-31、F-121 · [测试报告](../../../docs/testing/reports/browser-report-2026-12-19-browser-baseline-111.md)
- 基线：Chromium 111（ADR 0046）
- 入口：`tests/fixtures/browser-baseline-111/probe.html`（自包含，不发网络请求）
- 自动化：`node tests/baseline-probe.mjs --profile=111|109|105`、`node tests/check-css-baseline.mjs`、`node tests/check-js-baseline.mjs`、`node tests/browser-probe.mjs`

## 背景

3.3 是最后一个支持 Chromium 88 的版本。4.0 起最低支持 Chromium 111，跟随
Vite 8 / Next.js / Tailwind v4 的默认 Baseline 线。允许 111 以内语法
（`color-mix()`、`@container`、`:has()`、`dvh`、`overflow: clip` 等），高于 111 的
`light-dark()`、`text-wrap`、`subgrid`、`@starting-style`、完整 CSS 嵌套等不得裸用。
`color-mix()` 主题 token 放在 `@supports` 中并保留静态 rgba 旧值，`dvh` 前保留 `vh`。

## 启动/复测

自检页可直接用任意 Chrome/Chromium 打开；自动化用 `CHROME` 指定目标二进制：

```bash
# 最新 Chrome（111+ 基线能力都应支持）
node tests/baseline-probe.mjs --profile=111

# 低版本诊断（不承诺完整视觉，只验证基线能力与回退）
CHROME=/path/to/chromium-109 node tests/baseline-probe.mjs --profile=109
CHROME=/path/to/chromium-105 node tests/baseline-probe.mjs --profile=105
```

固定版本来源（2026-12-19 实测通过）：

| 版本 | Playwright revision | 实际引擎 |
|---|---|---|
| 111 | 1048 | Chromium 111.0.5563.19 |
| 109 | 1041 | Chromium 109.0.5414.46 |
| 105 | 1019 | Chromium 105.0.5195.19 |

下载路径形如 `https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/<revision>/chromium-linux.zip`。
Linux 二进制在 Apple Silicon 上用 Docker amd64 容器 + qemu 运行；本机验证结果：
111 与 105 用 `--headless=new --no-sandbox --no-zygote --disable-gpu --disable-dev-shm-usage --disable-features=AudioServiceOutOfProcess --dump-dom file:///work/tests/fixtures/browser-baseline-111/probe.html`；109 在 qemu 下用旧 `--headless --no-sandbox --no-zygote --single-process --disable-gpu --disable-dev-shm-usage --dump-dom ...`（`--headless=new` 在 109 的 qemu 下会卡住）。原生 Linux/CI 上直接 `node tests/baseline-probe.mjs --profile=...`；Chromium 111 没有 Chrome for Testing（113 起才有），使用上述 Playwright 固定构建。

## 预期

| 检查项 | 111 | 109 | 105 |
|---|---|---|---|
| `color-mix()` | 支持 | 不支持（静态 rgba 回退） | 不支持（静态 rgba 回退） |
| `@container` / `:has()` | 支持 | 支持 | 支持 |
| `dvh` | 支持 | 支持 | 不支持（`vh` 回退） |
| `overflow: clip` | 支持 | 支持 | 支持 |
| 回退 token 计算色 | 非透明 | 非透明 | 非透明 |
| 高于 111 的 `light-dark()` / `popover` / `@starting-style` | 最新浏览器支持但不使用；111 上预期不支持 | 只报告 | 只报告 |

页面底部 `#verdict` 应显示 `PASS`；`#result` JSON 记录 UA、各特性支持与计算色。

实测记录（2026-12-19，Ubuntu 24.04 amd64 Docker/qemu）：

| 版本 | 结果 | 特性矩阵要点 |
|---|---|---|
| 111.0.5563.19 | PASS | colorMix=true container=true has=true dvh=true overflowClip=true lightDark=false allowDiscrete=false startViewTransition=true；计算色 `color(srgb ... / 0.1)`，dvh 高度 508px |
| 109.0.5414.46 | PASS | colorMix=false（rgba 回退），dvh=true，container/has=true |
| 105.0.5195.19 | PASS | colorMix=false（rgba 回退），dvh=false（vh 回退），container/has=true |

## 关联产品复测

- 站点页面：`./target/release/mirador --root docs --trust --port 8003 --port-tries 0`
  （或仓库根），检查暗色主题、移动端媒体预览全屏、代码块与 minimap 裁切、主题切换。
- 导出：文档页导出单文件 HTML / PNG / 离线包，确认新 CSS 在 111 下主题色与裁剪正常。
- 浏览器探针：`node tests/browser-probe.mjs` 内含缺失可选 API 的降级模拟
  （删除 `replaceChildren`/`ResizeObserver`/`IntersectionObserver`/`requestIdleCallback`/
  `showModal`/`clipboard` 后源码页与文档页仍可用）；旧版本启动 headless 可加
  `CHROME_HEADLESS_FLAG=--headless`。

## 已知限制

- 109/105 仅诊断与低成本回退验证，不作为发布门槛；低于 111 不承诺完整视觉。
- 多版本真实引擎需对应 Chromium 快照；CI 以 Linux 111/109/105 快照 + `browser-probe`
  与 `baseline-probe` 为准，其他平台以实际浏览器复测。
- 高于 111 的特性（`light-dark()`、Popover、`@starting-style`、完整嵌套等）尚未启用，
  自检页只报告支持状态。
