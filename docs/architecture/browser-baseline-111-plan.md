# 浏览器基线升级到 Chromium 111：审计与实施方案

- 状态：已实施（2026-12-19，见 [`browser-report-2026-12-19-browser-baseline-111.md`](../testing/reports/browser-report-2026-12-19-browser-baseline-111.md)）
- 日期：2026-12-18
- 基线结论：最低支持 Chromium/Chrome/Edge 111；参照 Vite 8（固定 2026-01-01 Baseline Widely Available：Chrome 111 / Edge 111 / Firefox 114 / Safari 16.4）、Next.js 与 Tailwind v4 的默认线。
- 版本背景：3.3.x 是最后一个支持 Chromium 88 的版本；3.4/4.0 之后不再保证 88 可用。开发分支等 `release/3.3.0` 合入 `main` 后从新 `main` 拉出。
- 外部调研记录：[`../research/browser-baseline-2026-12.md`](../research/browser-baseline-2026-12.md)

## 1. 总原则

1. **单一现代构建**：继续 esbuild + Preact 单文件 IIFE；JS/CSS/高亮资源 target 统一设为 `chrome111`；不做 legacy 双构建、不引入 SystemJS、不引入外部 polyfill/CDN（单文件、零外部请求、CSP nonce-only 约束不变）。
2. **基线内直接用，基线外先检测或不做**：≤ Chrome 111 的原生能力直接使用；> 111 的能力（`light-dark()`、Popover、`@starting-style`、完整 CSS nesting、`text-wrap: balance`、`closedby` 等）默认不使用；若以后要加，必须用标准 `@supports` / 运行时能力检测并保留降级路径。
3. **降级方式只用主流做法**：CSS 用 `@supports` / 回退声明；JS 用 `'x' in window` / `typeof` 局部检测；不使用自造 polyfill 层。对现有兜底（`requestIdleCallback`、`ResizeObserver`、剪贴板、`showModal`、`replaceChildren` 等）逐项分类，保留仍覆盖非 Chromium/WebView 差异的低成本 guard，不批量删除。
4. **低于 111 只做低成本的 111-only 特性兜底 + 诊断**：不承诺 88–110；对 `color-mix()` 主题 token、`dvh`、同文档 View Transition 这类 110/111 才有的能力，保留已有的静态 token/`vh`/无动画路径，确保 105/109 上不出现整块颜色或布局失效；其余不额外维护。
5. **功能行为与安全边界不变**：Markdown 渲染、URL 重写、Trust/CSP、HTML 第二 origin、压缩包、编码、内部 URL、无 JS 基线、导出格式契约保持；改动集中在 `web/`、`assets/` 构建目标、基线检查脚本、导出 CSS 处理与测试/文档。

## 2. 代码盘点与逐功能改动

### 2.1 构建与资产

| 落点 | 现状 | 111 后改动 | 验证/风险 |
|---|---|---|---|
| `web/build.mjs` | `target: ['chrome88']` 同时管 app JS 与 `app.css`/`markdown.css`/`highlight.css` 压缩 | 改为 `chrome111`；保留 CSS target 防止 esbuild 压出基线外语法 | 检查 dist CSS/JS 语法；`MIRADOR_WEB_PREBUILT` 与 build.rs 不变 |
| `tools/build-assets/package.json` | `--target=chrome88` 重建 `assets/highlight.min.js` | 改 `chrome111`，重建 bundle | 产物语法与体积检查；`worker-highlight.ts` 的 `hlworker.js` 是手写 ES5 风格启动串，无需改 target |
| `web/tsconfig.json` | target/lib ES2020，仅 `tsc --noEmit` | 保持 ES2020 或按需加 lib；新增 API 用局部类型/能力 helper，不把浏览器能力下限交给 TS lib | `npm --prefix web run typecheck` |
| `src/assets.rs` / `build.rs` / `src/server.rs` 资产路由 | asset_version 自动按字节哈希；单文件内嵌；CSP nonce | 不改结构；确认新 CSS 体积/版本变化与 CSP 无关 | 黑盒资产版本、CSP 断言 |
| `src/offline.rs` | 离线包直接拼接完整 `APP_CSS` + `MARKDOWN_CSS` + `HIGHLIGHT_CSS`，仅剥 `@font-face` | 无需改拼接逻辑；需确认新 CSS（`@container`/`:has`/`color-mix`）在离线包内正常，导出 HTML 同样要求 111 基线 | `offline.rs` 单测 + 离线包浏览器探针 |

### 2.2 样式与主题（`web/src/styles/app.css`，3300 行）

现状：88 约束造成三处成本——静态双色板逐项重复、半透明层全用静态 rgba token、以及大量依赖 JS 量宽/视口断点的响应式逻辑。111 可消除其中一部分，但不能用 `light-dark()`（123）。

具体改动点：

- **保留双色板**：`light-dark()` 需要 Chrome 123，111 不启用；`html:not([data-theme="light"])` 与 `html[data-theme="dark"]` 两份深色继续保留，`check-css-baseline.mjs` 的逐项一致性校验保留。
- **`color-mix()` 派生 token（111）**：把 `--accent-wash`、`--hover-state`、`--accent-soft`、`--topbar-bg`、`--surface-translucent`、`--media-bg`/`--media-scrim` 等半透明/状态层改为由 M3 色板 `color-mix(in srgb, ...)` 派生；保留静态 rgba 作为 `@supports (color: color-mix(in srgb, red, blue))` 之外的旧值回退，使 105/109 仍能正常显示。先做到与原计算色等价，再评审是否需要调整视觉。
- **`@container`（105）**：给 `.content-card` / `.island-head` / 目录列表等建立容器，按卡片实际可用宽度决定工具栏折叠、隐藏元信息、目录行列收起；保留视口媒体查询处理外壳/TOC 两列布局。目标是把 `islandhead.ts` 里手写 `clientWidth`/`scrollWidth` 测量部分（至少元信息显隐）交给 CSS，并在容器变窄时覆盖无 TOC/宽屏等组合。涉及折叠菜单 DOM 搬移的部分仍需 JS，不强行 CSS 化。
- **`dvh`（108）**：移动抽屉 `.nav-panel`、媒体预览网页全屏/系统全屏、移动端高度容器从 `100vh` 改为 `100dvh`（保留 `100vh` 前置回退声明）；`max-height: calc(100vh - ...)` 同理。
- **小项**：`accent-color` 给任务列表 checkbox；非滚动裁切容器用 `overflow: clip`（替代仅视觉裁切的 `hidden`，避免产生滚动容器）；`scrollbar-gutter` 仅在确认不与自绘滚动条打架的局部使用；`:is()`/`:where()` 合并重复选择器（88 已允许，顺手降低重复）。不使用 `text-wrap: balance`（114）、`subgrid`（117）、`@starting-style`（117）、`light-dark()`（123）、field-sizing（123）、锚点定位（125）、`@scope`（118）。
- **`content-visibility` 门禁**：111 已支持 `contain-intrinsic-width/height`（95/98），保留现有 `@supports` 作为厂商内核兜底即可，更新注释与文档中的 86–97 表述。
- **`@layer` 与 CSS nesting**：`@layer`（99）可用但会改变全站级联顺序，本轮不做；CSS nesting 完整支持要 120，esbuild 可降级但会改变导出 CSSOM 结构，本轮源文件不用嵌套。
- **`@supports` 门禁**：所有 >111 特性如果以后出现，必须整条规则/声明放在 `@supports` 中或带前置回退声明；未知选择器必须独立规则，不能与基础选择器写在同一个逗号列表里；不要把 >111 新值直接塞进共享自定义属性（旧引擎 `var()` 会 invalid at computed-value time）。

### 2.3 JS / 岛屿逐功能盘点

| 功能/岛 | 文件 | 当前使用的 API/逻辑 | 111 后处理 | 测试 |
|---|---|---|---|---|
| 启动/水合 | `web/src/app.ts` | `IntersectionObserver`、`requestIdleCallback`、`matchMedia`、pointer ripple | 保留现有 fallback；不强行改用 `scheduler`；无 88 专属代码 | 探针岛水合/无 JS |
| 外观/主题 | `islands/appearance.ts`、`server.rs` 内联主题脚本 | localStorage、dataset、hidden、matchMedia（CSS） | 保持 `data-theme`/`data-theme-mode` 契约；可选增强：主题切换用 `document.startViewTransition`（111，同文档）并尊重 reduced-motion，不支持则直接切；`color-scheme` 维持 | 主题三态/写入失败/导出主题 |
| 导航 | `islands/nav.tsx` | fetch、AbortController、requestIdleCallback fallback、hover/pointer、aria、dataset.navOpen | 不改行为；`inert`（102）可作为移动抽屉打开时背景不可聚焦的增强（需确认测试/焦点契约） | 预载/懒加载/脊柱/移动抽屉/Esc/焦点 |
| 搜索 | `islands/search.ts` | fetch、AbortController+timeout、DOMParser、importNode、replaceWith | 可用 `AbortSignal.timeout(8000)`（103）简化定时器（需 finally 清理兼容）；Popover 114 不用；保留渐进搜索 DOM 逻辑 | 弹层/渐进追加/继续搜索/超时 |
| TOC/定位 | `islands/toc.tsx`、`linetarget.ts`、`totop.ts` | matchMedia、rAF、scrollIntoView、IntersectionObserver/scroll | 保持；`scrollend`（114）不用；`scrollIntoView` options 111 原生支持 | TOC 细轨/scroll-spy/锚点/回顶 |
| 代码块/复制 | `code.tsx`、`utils.ts` | `IntersectionObserver`、clipboard+execCommand fallback、toast | 保留剪贴板回退；无 88 改动 | 复制/拒权回退/高亮 |
| 源码/大源码 | `islands/source.ts`、`worker-highlight.ts`、`build.mjs` | `replaceChildren` 回退、`requestIdleCallback` 回退、Worker、rAF、scrollIntoView | 111 原生支持 `replaceChildren`/`requestIdleCallback`；可保留低成本 guard（跨浏览器/厂商），或移除已无测试价值的 88 专属分支并同步改测试；Worker 逻辑不变 | 分块/行号/懒高亮/Worker/性能预算 |
| Minimap/滚动条 | `minimap.ts`、`cardscroll.ts` | Canvas、ResizeObserver、MutationObserver、pointer capture、matchMedia、rAF | 保持；`scrollend`（114）不用；`ResizeObserver` guard 可保留 | 缩略图/拖拽/惯性/窄屏 |
| 媒体预览 | `islands/media.tsx` | `dialog.showModal`、`Element.animate`、Fullscreen API、rAF、focus 管理、pointer/wheel/keyboard | 111 原生支持全部现有依赖；`closedby`（134）/`@starting-style`（117）/`popover`（114）不启用，保留现有 WAAPI 动画和兜底 | 图片缩放/视频音频/全屏/Esc/焦点/窄屏 |
| 目录/文件操作 | `dirrows.ts`、`dirzip.ts`、`more.ts`、`islandhead.ts`、`filetools.ts` | fetch、AbortController、DOM、scrollIntoView、dataset、量宽 | `islandhead.ts` 的部分宽度逻辑可交给 `@container`；其他保持；菜单不用 Popover（114） | 排序/返回高亮/打包/更多菜单/查找 |
| 导出 HTML/离线包 | `islands/export.ts` | fetch/FileReader/Blob/URL、DOMParser、XMLSerializer、CSSOM、Canvas、fonts.ready、clipboard/execCommand | **重点改造**：`collectExportCss`/`paletteFor`/`collectCss` 处理新 CSS（见 2.4）；UI 与文件格式契约不变 | 单文件 HTML/递归文档/图片内嵌/复制/离线包/CSS 裁剪 |
| 导出 PNG | `islands/export.ts` | `canvas.toBlob`、SVG `foreignObject`、`collectCss`、`paletteFor` | **重点验证**：新 CSS（`@container`/`:has`/`color-mix` token）在 Chrome 111 的 SVG foreignObject 栅格化下是否正常；必要时为 PNG 收集路径过滤/降级 CSS；`paletteFor` 需收集新 token 定义 | 探针导出 PNG/签名/尺寸/白底/暗色；111 容器实测 |
| HTML 文件/Trust/CSP/压缩包/编码 | `src/server.rs`、`render.rs`、`archive.rs`、`encoding.rs` 等 | Rust 服务端行为；客户端仅共享壳 | 不改渲染/路由/安全/编码；只随资产与文档更新 F 矩阵/测试引用 | `cargo test`、黑盒、CSP、第二 origin、压缩包 |

### 2.4 导出链路（最容易漏的点）

`export.ts` 有三条与 CSS 强耦合的路径，升级新 CSS 前必须先处理：

1. **单文件 HTML `collectExportCss`**（`export.ts:397`）：目前只识别 `CSSMediaRule`、`CSSSupportsRule`、`CSSFontFaceRule`、`CSSStyleRule`，其他 `rule.cssText` 原样保留。新增 `@container`、`:has()` 等会让 `keepExportRule`/`selectorMatches`/`rootSelectorAllowed` 的裁剪行为不确定（`:has()` 可能匹配到 root 后代；非法/不支持的嵌套选择器会走 catch 保留；`@container` 规则不会被按 DOM 裁剪）。需要：
   - 支持/显式跳过或裁剪 `@container`（以及未来可能出现的 `@supports` 嵌套块）；
   - 处理 `:has()` / `:is()` / `:where()` 的根选择器判定与 `selectorMatches`（111 原生支持 `root.matches`，但仍需决定哪些命中应保留）；
   - `paletteFor` 收集 `:root`/深色块时，`color-mix()` 自定义属性 `getPropertyValue` 正常保留；验证 SVG 与 standalone HTML。
2. **PNG `collectCss()`**（`export.ts:214`）：把所有 CSSRule 的 `cssText` 原样塞进 SVG `<foreignObject><style>`。`color-mix()` 自定义属性、`@container`、`:has()` 在 Chrome 111 的 SVG 文档中表现需实测；若不支持，PNG 导出需在 `collectCss` 中展开/替换为计算后的静态值，或保持 PNG 使用的 CSS 子集兼容。
3. **离线包**（`src/offline.rs`）：直接嵌入完整 `app.css`（仅 strip `@font-face`），不做 DOM 裁剪；新 CSS 会整体进入离线包；验收需覆盖离线包页面在 111 下的字体、主题、代码高亮、打印样式；导出文件同样以 111 为基线（低于 111 不承诺，除非保留回退 token）。

### 2.5 服务端与离线资产中的浏览器版本假设

- `src/server.rs` 无 UA 版本判断、无浏览器分支；`html_page` 的 no-js、主题内联脚本、`data-islands` 与 CSP nonce 均不随版本变化。
- `src/server.rs` / `src/assets.rs` 只嵌入 `web/dist` 产物；CSS/JS 变化通过资产版本自动失效缓存。
- `tests/fixtures/chromium-baseline/probe.html` 需从“88 特性自检”改为“111 基线 + 高版本特性自检”（或归档旧页另建新页）；`tests/fixtures/legacy-baseline-fallbacks`、旧 88 报告归档保留，不再作为新验收门槛。

## 3. 降级与能力检测策略

参考主流方案（Vite/Next/GitHub/Bootstrap）：**基线内直接使用，基线外特性检测或不用；polyfill 只补少量 JS，CSS/HTML 不硬补**。

- **CSS**：
  - ≤111 特性（`:has` 105、`@container` 105、`color-mix` 111、`dvh` 108、`overflow: clip` 90、`accent-color` 93 等）直接写；不为了 88 加门禁。
  - 111-only 中影响整页观感的三项保留低成本回退：`color-mix` token 用 `@supports (color: color-mix(in srgb, red, blue))` 包住增强值，静态 rgba token 保留；`dvh` 前保留 `vh` 声明；同文档 View Transition 用 `document.startViewTransition` 特性判断并尊重 `prefers-reduced-motion`。
  - >111 特性默认禁用；若之后要引入（如 Popover 114、`@starting-style` 117、`light-dark()` 123），必须独立 `@supports` 块 + 基础回退，并加静态 lint 与回退测试。
- **JS**：
  - 基线内 API 直接调用；现有低成本的跨浏览器/权限兜底（clipboard→execCommand、IntersectionObserver/ResizeObserver/requestIdleCallback/Worker/`showModal` 回退）保留。
  - 需要新引入且版本不确定或厂商内核可能裁掉的 API，用局部 `typeof`/`'x' in` 检测 + 原路径回退，不写全局 polyfill。
  - 对 `AbortSignal.timeout`（103）这类基线内可替换手写 timeout 的 API 可顺手简化，但保持取消与清理语义。
- **不做的降级**：不做 88/ES5 降级构建；不引入 `@vitejs/plugin-legacy`、SystemJS、core-js 全量包、Polyfill.io；不为 105–110 承诺完整视觉；不把 >111 的 CSS 新值塞进共享自定义属性。

## 4. 回归测试方案

目标：最新 Chrome（日常/CI）全量；**Chromium 111 真实引擎**做基线验收；**低于 111（109、105）**做诊断/低成本回退验收；自动化模拟 API 缺失测 guard 分支；静态检查拦 >111 用法。

### 4.1 现有套件沿用与改造

- `cargo test` / `selftest-rust.sh` / `trust-tty.sh` / `smoke-artifact.sh`：大多不依赖浏览器版本，继续跑；更新 CSS 基线/文档/功能矩阵断言（如导出命令文案、资产版本、fixture 计数）。
- `tests/browser-probe.mjs`：
  - 参数化启动方式：Chrome 111 可能不接受固定的 `--headless=new`（旧 88 报告已记录），按版本/`--headless` 兼容探测；`CHROME=` 可指向 111/109/105 二进制。
  - 对依赖新伪类/新 API 的断言按能力跳过（`:modal` 105 起可用；`contentVisibility` 105+ 可用；`replaceChildren` 回退断言等）。
  - 新增“基线能力”断言：记录 `CSS.supports`（color-mix、@container、:has、dvh）、`typeof` API 清单，验证 111 上预期支持项与 fallback 项。
  - 新增**降级模拟模式**：`Page.addScriptToEvaluateOnNewDocument` 在页面脚本前删除可选 API（`Element.prototype.replaceChildren`、`HTMLDialogElement.prototype.showModal`、`navigator.clipboard`、`ResizeObserver`、`IntersectionObserver`、`requestIdleCallback`、`document.startViewTransition` 等），复用现有交互断言验证回退路径仍工作；与现有“缺 replaceChildren 仍有行号”段合并为统一 fallback 组。
- `tests/visual-walkthrough.mjs`：最新 Chrome 全量 34 状态截图；111 上重点页面/暗色/移动/导出截图对比（DOM/几何断言为主，字体渲染不要求像素一致）。
- `tests/perf-source.mjs`：最新 Chrome + 111 各跑一次源码性能预算（content-visibility 与分块逻辑在 111 生效）。

### 4.2 低版本（< 111）真实引擎回归

已有 88 实测证明“Chromium snapshot + Linux x64 + Docker/qemu（Apple Silicon）+ 宿主机 CDP”路线可复现；升级为可提交的固定工具，不再只留临时 harness：

- **Chromium 111（baseline，必须通过）**：
  - 选定并锁定一个 Linux x64 Chromium 111 snapshot revision（约 111.0.5563.x；记录精确 revision 与 engine 版本），脚本 `tests/legacy-browser.mjs`/shell 负责下载/解压/校验或在 CI 缓存；
  - CI `ubuntu-24.04` 为 amd64 可直接执行下载的 Linux 二进制（无需 qemu）；本机 macOS arm64 用 Docker `--platform linux/amd64`（qemu）按 88 报告步骤运行；
  - 跑 `browser-probe.mjs` 的关键子集（启动/主题/导航/TOC/搜索/复制/源码与分块/媒体/导出 PNG+单文件 HTML+离线包/HTML 第二 origin/Trust/无 JS）并跑 `perf-source.mjs`；作为 PR required job 或至少发布前门禁。
- **Chromium 109 / 105（below baseline，诊断 + 低成本回退）**：
  - 选 109（离 111 最近）和 105（实际见到过缺 API 的内核版本线）两个 snapshot；
  - 不要求全套 111 专属特性通过，只断言：JS 不出现启动异常/岛屿全部水合；页面可读可导航；静态 token 回退让主题色不丢；无未捕获错误；把 `CSS.supports`/API 差异报告进测试日志；
  - 用于发现“误用 >111 API”和验证 `color-mix`/`dvh`/View Transition 的回退分支；若某特性在 105/109 上出现不可接受的退化，再决定是加 `@supports` 回退还是明确写入已知限制。
- **静态基线检查（每次 CI，先于浏览器）**：
  - 重写 `tests/check-css-baseline.mjs`：允许 ≤111 特性；禁止 >111 特性（除非在允许的 `@supports` 门禁内且带基础回退）；保留双深色色板逐项一致校验；可用 `@mdn/browser-compat-data` 作为版本表来源或维护带 BCD key 的最小表，避免手写版本漂移。
  - 新增 JS 侧检查（同脚本或 `tests/check-browser-baseline.mjs`）：列出当前源码使用的浏览器 API 与最低 Chrome 版本，>111 的 API 必须出现在允许的能力检测列表中；同时检查构建产物 `app.js`/`hlworker.js`/`highlight.min.js` 语法能被 `chrome111` target 接受。
  - `tests/check-doc-links.mjs` 保持；新 ADR/报告/夹具链接纳入。

### 4.3 测试夹具与证据

- 新增 `tests/fixtures/browser-baseline-111/`：自检页 `probe.html` 输出 111 支持表（`CSS.supports`：color-mix/@container/:has/dvh/light-dark/popover 等 + JS API `typeof`）、静态 token 计算值、低版本降级预期；README 写清启动命令、期望表、111/109/105 结果。
- 现有夹具：`material-design/`（视觉令牌）、`export-artifact/`、`export-html-css-prune/`、`export-html-image-inline/`、`export-offline-package/`、`media-preview/`、`source-minimap/`、`source-page-style/`、`wide-layout/` 等作为回归入口；新增/更新 README 与报告登记。
- 报告：`docs/testing/reports/test-report-<date>-browser-baseline-111.md`（含 111/109/105 命令、环境、revision、结果、缺口）+ 浏览器可见改动截图证据（`docs/testing/evidence/<date>/`）。
- 旧 88 资产：`chromium-baseline/`、`legacy-baseline-fallbacks/`、`legacy-chromium-88-2026-11-04.md` 标注“3.3 历史基线”，新验收不以 88 为门槛。

## 5. 实施顺序（每一批可独立回归）

1. **批次 0：基线与测试设施**（不改界面行为）
   - 更新 `web/build.mjs`、`tools/build-assets` target 为 `chrome111`，重建高亮 bundle；
   - 重写 CSS 基线检查 + 新增 JS API 基线检查/构建产物语法检查；
   - 建立 111/109/105 Chromium snapshot 运行脚本 + `browser-probe` 参数化/能力跳过 + fallback 模拟组；
   - 新 ADR 0046（取代 Chromium 88 基线）、更新 AGENTS/F-93 等文档；写 111 probe fixture。
   - 验收：最新 Chrome 全绿；111 关键探针全绿；静态检查通过；109/105 诊断基线记录。

2. **批次 1：CSS 主题与布局能力**（行为等价优先）
   - `color-mix()` 派生 token + 静态回退；`dvh` 回退对；`accent-color`、`overflow: clip`、`:is/:where` 清理；
   - `@container` 接管主岛工具栏元信息显隐/目录行响应（保留视口断点）；评估 `islandhead.ts` 精简；
   - 保留 `content-visibility` 门禁并更新注释；
   - 验收：最新 Chrome + 111 全量视觉/探针；109/105 回退 token 检查；单文件 HTML/PNG/离线包导出回归。

3. **批次 2：JS/交互现代能力（只做基线内、可验证收益项）**
   - 可选：主题切换 View Transition（111 + reduced-motion 判断）；`AbortSignal.timeout` 替换手写 fetch timeout；移动导航 `inert`；按需清理 88 专属 fallback/测试；其余 >111 特性一律不引入或等下一基线；
   - 更新导出 CSS 裁剪/PNG 收集路径以适配批次 1/2 的所有新 CSS；
   - 验收：最新 Chrome + 111 导出三链路、媒体、导航、搜索、源码性能；fallback 模拟组通过；109/105 诊断无启动崩溃。

4. **批次 3：发布前全量验收**
   - `bash tests/run-all.sh`；111 CI 任务；视觉验收截图（最新 + 111）；更新功能矩阵 F-93/F-121/F-64/F-102/F-104/F-115 等、CHANGELOG/README/AGENTS；
   - 归档 88 兼容说明，确认 3.3 是最后支持 88 的版本。

## 6. 已知风险与待确认点

1. **导出 PNG 对现代 CSS 的支持边界**：SVG `foreignObject` + Canvas 对 `color-mix()`/`@container`/`:has` 的支持未在 111 验证；必须把 PNG 导出纳入 111 门禁，必要时保持 PNG 采集 CSS 为静态值/过滤增强规则。单文件 HTML 裁剪对 `:has()`/`@container` 的行为同样需要先加测试再改代码。
2. **Chromium 111 测试资源**：111 无 Chrome for Testing（113 起），需锁定 Chromium snapshot revision；Linux x64 可在 CI 直接跑，Apple Silicon 本地需 qemu 容器；需要把临时 harness 固化成脚本并在 CI 缓存，避免网络抖动卡 PR。
3. **低版本 105/109 的实际退化**：`color-mix` token/`dvh`/View Transition 回退后预计仅少渐变或动画；若测试发现其它 110/111-only 用法（如 `@container` 在 105 支持，但厂商裁功能无法预测），按“诊断结果决定是否加 `@supports`”处理，不扩大支持承诺。
4. **旧兜底清理力度**：保留 `requestIdleCallback`/`IntersectionObserver`/`ResizeObserver`/剪贴板等低成本 guard 以免跨浏览器回归；只清理与 88 绑定的测试/注释/门禁，不批量删逻辑。
5. **视觉变更**：`color-mix` 计算色与原 rgba 可能因舍入/色彩空间不同出现细微差异；先按等价公式验证计算值，再做截图评审；若需视觉升级另开设计变更，不混进基线升级 PR。
6. **文档/测试计数**：`run-all.sh` 的套件计数、`features.md` 的“88 基线”表述、AGENTS 硬约束 23、ADR 0045/0046、夹具 README、`tests/README.md`、CHANGELOG 等全部需要随批次更新，避免测试/文档自相矛盾。
