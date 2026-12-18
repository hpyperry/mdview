# 浏览器兼容基线调研：Chromium 88 之后的路线

- 调研日期：2026-12-18
- 背景：3.3 版本是最后一个承诺支持 Chromium 88 的版本；后续版本考虑放弃 88 基线、使用更新 API。本文只记录外部数据与成熟方案，不包含代码改动。
- 方法：优先引用官方文档、官方仓库与公开统计数据；统计口径与限制见各节。

## 1. Chromium 88 的市场占有率

### 公开 Web 数据

- Chrome 88 发布于 2021-01-19（Google Chrome Releases 博客）。
  <https://chromereleases.googleblog.com/2021/01/stable-channel-update-for-desktop_19.html>
- StatCounter 2026-11 全球桌面浏览器版本份额（CSV）：
  - 报告表的前六名是 Chrome 157 17.97%、Chrome 156 12.15%、Chrome 158 8.74%、Chrome 154 5.52%、Edge 157 5.10%、Edge 158 3.03%。
  - Chrome 88 没有单独出现在 CSV 中（低于 0.01% 的报告行；Chrome 86/87 各约 0.01%–0.02%）。
  - 按版本汇总：Chrome 80–88 合计约 0.03%，Chrome 89–104 约 0.56%，Chrome 105–110 约 2.41%，Chrome 111+ 约 62.33%（Chrome 口径，不含其他浏览器 34.56%）。
  - 数据：`https://gs.statcounter.com/chart.php?device=Desktop&...&region=Worldwide&fromInt=202611&toInt=202611&csv=1`（StatCounter Global Stats，Desktop Browser Version Market Share，2026-11）。
- StatCounter 2026-11 中国桌面浏览器版本份额（同口径 CSV）：
  - 360 Safe Browser 0 占 9.65%（StatCounter 只给外壳版本，无法从中拆分 360 内置 Chromium 内核版本）。
  - Chrome 109 占 1.69%；Chrome 80–88 合计约 0.34%，89–104 约 2.29%，105–110 约 5.55%，Chrome 111+ 约 38.45%。
  - 数据：同一接口，`region_hidden=cn&region=China`。
- Can I Use `:has()` 支持数据（2026-12-18 读取）：`usage_perc_y` 为 96.04%；Chrome 在 105 才支持 `:has()`，Chrome 88 不支持。
  <https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/css-has.json>

### 口径限制

- StatCounter 是公开网站采样，不是内网/企业客户端统计；无法识别 360 信创版、UOS 内置浏览器、离线部署的旧 Chromium 内核具体版本。
- 公开 Web 上 Chrome 88 本身已低于 0.01% 的可见行；中国桌面端仍能观察到一批 105–110 的旧 Chrome（约 5.55%）以及大量 360 外壳流量，说明“旧内核长尾”仍存在，但 88 这个精确版本的公开份额很小。
- 对内网场景，唯一可靠数据是用户自己的访问日志/客户端清单；本文数据只能说明“公开市场已几乎没有 88”。

## 2. 成熟框架与产品当前怎么做

### Web Platform Baseline（行业共同语言）

- MDN：Baseline 将特性分为 widely available / newly available / limited availability；**widely available** 指在全部 Baseline 浏览器中有至少 2.5 年的一致支持。Baseline 浏览器包括 Safari（iOS/macOS）、Chrome（Android/桌面）、Edge、Firefox（Android/桌面）。
  <https://developer.mozilla.org/en-US/docs/Glossary/Baseline/Compatibility>
- web-features 规范文档：widely available 以 `@mdn/browser-compat-data` 为准（排除 partial implementation），从所有核心浏览器都支持该特性的最后日期起经过 30 个月（并早于当前 Firefox ESR 发布日期）才进入 wider-support；30 个月覆盖全球约 95% 用户。Browserslist 已支持 `baseline widely available` 查询。
  <https://raw.githubusercontent.com/web-platform-dx/web-features/main/docs/baseline.md>
  <https://web.dev/blog/baseline-definition-update>
  <https://web.dev/articles/use-baseline-with-browserslist>
- web.dev 的 polyfill 原则：Widely available 默认不需要 polyfill；Newly available 结合自有用户数据判断；Limited availability 即使有 polyfill 也要谨慎，因为 polyfill 可能有性能/无障碍成本且无法完全模拟原生行为（文中以容器查询 polyfill 增加 INP 为例）。
  <https://web.dev/articles/baseline-and-polyfills>
- Baseline 不替代测试，也不覆盖旧设备、系统 WebView、辅助技术；但它是当前框架选择默认目标版本的共同基准。

### Vite 8（默认目标已是 Baseline Widely Available）

- 官方文档：`vite build` 默认 `build.target: 'baseline-widely-available'`，该大版本固定对应日期 2026-01-01，即：
  - Chrome >= 111、Edge >= 111、Firefox >= 114、Safari >= 16.4。
- Vite 默认只做语法转换，**不自动加 polyfill**；需要更旧浏览器时用 `@vitejs/plugin-legacy`。
- `@vitejs/plugin-legacy` 面向的是“不支持原生 ESM dynamic import / `import.meta`”的旧浏览器：生成 SystemJS legacy chunk，并用 `@babel/preset-env` 按目标生成 core-js polyfill；其默认 `modernTargets` 也是 Edge/Firefox/Chrome 105+、Safari 16.4+。它需要内联脚本，严格 CSP 下要配 hash；文档还明确提醒 modern build 不建议盲目开启全量 core-js polyfill 自动检测。
  <https://vite.dev/guide/build>
  <https://vite.dev/config/build-options>
  <https://github.com/vitejs/vite/tree/main/packages/plugin-legacy>
- Vite 的 CSS 压缩默认用 Lightning CSS，并提供独立的 `build.cssTarget`；这说明成熟工具把 JS 语法目标、CSS 目标、polyfill 分开处理。

### Next.js

- 官方安装文档写明：默认支持现代浏览器，零配置支持 Chrome 111+、Edge 111+、Firefox 111+、Safari 16.4+；可通过配置（browserslist / polyfills）调整目标。其“polyfills”主要针对 JS 运行库，不解决 CSS/HTML 能力。
  <https://nextjs.org/docs/app/getting-started/installation>
- 官方 browser support 文档的默认 browserslist 是 `["chrome 111","edge 111","firefox 111","safari 16.4"]`；自动注入的 polyfill 只有 fetch、URL、Object.assign 三个，其他按需条件加载（如 `if (!('structuredClone' in globalThis))` 再动态 import）。
  <https://nextjs.org/docs/architecture/supported-browsers>
- 这与 Vite、Tailwind 的默认目标基本重合，说明 2026 年主流默认区间是 Chrome 111 / Safari 16.4 左右，而不是“每个最新 API 都要求最新浏览器”。

### CSS 构建工具能降级什么

- Lightning CSS：默认不转换；设置 targets（常用 `browserslistToTargets`）后可按目标降级 CSS nesting、`color-mix()`（仅静态已知颜色值）、`light-dark()`、现代颜色函数、`:is()`/`:not()`、数学函数等；但 `@container` 查询行为不在转换列表里，CSS nesting 的原生完整支持也要 Chrome 120（112–119 为部分实现）。
  <https://lightningcss.dev/transpilation.html>
  <https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/at-rules/container.json>
  <https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/selectors/nesting.json>
- PostCSS Preset Env：由 browserslist 驱动，功能表里的 `@container` 相关只有语法处理插件，不提供查询行为的 polyfill；需要客户端 JS 的某些特性（`:has` 等）需额外开关且默认关闭。
  <https://github.com/csstools/postcss-plugins/tree/main/plugin-packs/postcss-preset-env>

### Angular（补充实例）

- Angular 从 v22 起也改用 Baseline widely available，按大版本发布日取固定日期（v22 为 2026-05-07，v21 为 2025-10-20）；更早版本用“最近两个大版本 + Firefox latest/ESR”。文档同时提醒 polyfill 不能把旧慢浏览器变成现代快浏览器。
  <https://angular.dev/reference/versions>

### Babel / core-js

- `@babel/preset-env` 通过 browserslist 映射语法转换；Babel 8 已移除 preset-env 内的 `useBuiltIns`/`corejs`，改用 `babel-plugin-polyfill-corejs3` 注入 polyfill。
  <https://babeljs.io/docs/babel-preset-env>
- 这再次说明：polyfill 层只覆盖 JS 语法/API；CSS 选择器、布局和 HTML 行为不能靠 core-js 补。

### GitHub（成熟产品实例）

- GitHub 支持页面：推荐最新版 Chrome/Edge/Firefox/Safari；对 Chrome Extended Stable、Edge Extended Stable、Firefox ESR 仅保证尽量在最新 ESR 版本可用，更早 ESR 不保证。
  <https://docs.github.com/en/get-started/using-github/supported-browsers>
- `github/browser-support` 仓库：
  - 支持目标就是 `browserslist: baseline widely available`，随日历滚动；
  - 用少量 polyfill + `isSupported()` 做最低能力判定；
  - `check:features` 用 web-features + MDN browser-compat-data 校验目标浏览器是否缺少 Baseline Widely Available 的 JS/Web API；
  - 明确写着 **CSS 和 HTML 特性不在该 polyfill 层范围内**（无法 polyfill）；
  - 当新基线覆盖某 polyfill 后，自动同步流程会删除 polyfill。
  <https://github.com/github/browser-support>

### Tailwind CSS v4

- 官方兼容性页：为现代浏览器设计与测试，核心要求 Chrome 111（2023-03）、Safari 16.4（2023-03）、Firefox 128（2024-07）。
- `field-sizing: content`、`@starting-style`、`text-wrap: balance` 等更新特性属于可选增强：如果目标浏览器不支持，就不用这些 utility；不承诺统一 polyfill。
  <https://tailwindcss.com/docs/compatibility>

### Bootstrap 5.3（另一条路线）

- 支持最新稳定版主流浏览器与 Firefox ESR；browserslist 比 Vite/Next 更宽（Chrome >= 60、Firefox >= 60、Safari >= 12 等），依赖 Autoprefixer 处理前缀；对实验性 CSS 明确只做 progressive enhancement。
  <https://getbootstrap.com/docs/5.3/getting-started/browsers-devices/>

### 各框架“最新版”的基线确认（2026-12-18）

| 框架/工具（最新文档版本） | 默认/要求的浏览器下限 | 说明 |
|---|---|---|
| Vite 8（文档 8.4.2） | Chrome 111、Edge 111、Firefox 114、Safari 16.4 | 固定为 2026-01-01 的 Baseline Widely Available；Vite 7 是 Chrome 107 / Edge 107 / Firefox 104 / Safari 16.0；Vite 8 每大版本按日期固定 |
| Next.js（文档 lastUpdated 2026-07-28） | Chrome 111、Edge 111、Firefox 111、Safari 16.4 | 默认 browserslist `["chrome 111","edge 111","firefox 111","safari 16.4"]` |
| Tailwind CSS v4（文档 4.3） | Chrome 111、Safari 16.4、Firefox 128 | 核心要求；更新特性按浏览器支持由使用者取舍 |
| Angular v22 | Chrome 119、Edge 119、Firefox 119、Safari 17 | 使用 2026-05-07 的 Baseline Widely Available；v21 用 2025-10-20 |
| 当前滚动 Baseline Widely Available（2026-12-18） | Chrome 125、Edge 125、Firefox 127、Safari 17.5 | `baseline-browser-mapping` 查询结果；GitHub 这类滚动目标会随日历上升 |

查询工具：`npx baseline-browser-mapping@latest --widely-available-on-date <date> --include-downstream-browsers`（W3C WebDX `baseline-browser-mapping`），以及上述官方文档页。

结论：**Vite 8、Next.js、Tailwind v4 这三家当前主流默认共同线确实是 Chrome 111 / Safari 16.4**，可以视为“跟随成熟框架”的合理新基线；但并非所有框架都统一在 111：Angular v22 已到 Chrome 119，按今天日期滚动的 Baseline 是 Chrome 125。Vite 选择按大版本固定日期，所以 111 会保持到下一个大版本，这正是“可预测”的成熟做法。

## 3. 对 mirador 的直接启示（待决策）

1. **“用新 API”在成熟生态里的实际含义**：不是“每个 API 都追最新”，而是选一个固定的现代基线（当前主流默认是 Baseline Widely Available，约 Chrome 111 / Safari 16.4），基线内的 API 直接用；高于基线的特性（如 `light-dark()` 123、Popover 114、`@starting-style` 117、CSS nesting 112/120、`text-wrap: balance` 114 等）要么等基线涨上来，要么显式特性检测/降级。
2. **构建层**：mirador 用 esbuild IIFE，不依赖 ESM dynamic import，`@vitejs/plugin-legacy` 这类双构建对它收益不大。更贴合的做法是把 `web/build.mjs` 与 `tools/build-assets` 的 target 统一抬到新基线（例如 `chrome111`），而不是引入双 bundle/SystemJS。esbuild 只降语法，不 polyfill API；新基线外的 JS API 仍要运行时检测，或继续抬基线。
3. **CSS 层**：CSS/HTML 特性无法被 core-js 类 polyfill 覆盖；主流方案是固定基线 + 对超基线特性和选择器做特性检测/`@supports`，或直接不使用。旧 `check-css-baseline.mjs` 的“88 禁止列表”应改成“新基线感知”的检查，而不是简单删掉。
4. **市场决策数据**：公开桌面端 Chromium 88 已低于可见统计行（80–88 合计约 0.03%），但中国桌面端 105–110 仍有约 5.55%、89–104 约 2.29%，且 360/UOS 内核不可从外壳份额拆分。若新基线选 Chrome 111，会同时放弃这批 89–110 的旧客户端；这对内网部署是否可接受需要单独确认。
5. **新基线建议**：采用 Vite 8 / Next.js / Tailwind v4 的共同线 **Chrome 111 / Edge 111 / Safari 16.4（Firefox 114）**，而不是内网观察到的 105，也不追当前滚动 Baseline 的 125。理由：这是当前三大主流工具明确固定的默认下限，比 88 放开一大截，又比 119/125 更稳。
   - Chrome 111 可直接使用：`@container`、`:has()`、`color-mix()`、`dvh`、View Transitions（同文档）等。
   - Chrome 111 仍不包含：Popover（114）、`@starting-style`（117）、CSS nesting 完整版（120）、`light-dark()`（123）、`text-wrap: balance`（114）；这些按成熟框架做法先不做或做轻量特性检测/降级，不强行追最新。
   - 若必须直接用 `light-dark()`、Popover、`@starting-style`，则需要把基线抬到相应版本（最高为 `light-dark()` 的 Chrome 123），并接受更小覆盖面；这是产品决策，不应靠无保护的写法绕过。
