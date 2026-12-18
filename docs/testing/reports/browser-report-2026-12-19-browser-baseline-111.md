# Chromium 111 基线升级 回归报告（2026-12-19）

- 关联：Issue [#136](https://github.com/hpyperry/mirador/issues/136) / F-93 / F-31 / F-121 / F-102 / F-104 / F-115
- 夹具：[`tests/fixtures/browser-baseline-111/README.md`](../../../tests/fixtures/browser-baseline-111/README.md)
- 方案：[`docs/architecture/browser-baseline-111-plan.md`](../../architecture/browser-baseline-111-plan.md)、[ADR 0046](../../architecture/adr/0046-browser-baseline-chromium-111.md)
- 类型：browser（基线/视觉/交互回归）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-19 |
| 分支 | `feat/browser-baseline-111`（基线 `main` @ `1edbd1b`） |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | Rust 1.96.0 / Node 22.22.3 |
| 浏览器 | 本机 Google Chrome 159.0.8154.108（headless）；真实基线 Chromium 111.0.5563.19（Playwright rev 1048，Linux x64，Docker/qemu Ubuntu 24.04） |
| 被测根 | `tests/browser-probe.mjs` 临时夹具、`docs/`、`tests/fixtures/browser-baseline-111/` |
| 端口 | 探针自动分配 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| Web 类型 | `npm --prefix web run typecheck` | 通过 |
| Rust fmt/clippy | `cargo fmt --all --check` / `cargo clippy --all-targets -- -D warnings` | 通过 |
| 单元/集成 | `cargo test` | 140 单元 + 138 渲染 + 32 golden 通过（见 run-all 日志） |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok` |
| CSS 基线 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 111+)` |
| JS/构建基线 | `node tests/check-js-baseline.mjs` | `js baseline: ok (target chrome111, API baseline 111+)` |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | **PASS=362 FAIL=0** |
| TTY 信任 | `bash tests/trust-tty.sh` | **PASS=10 FAIL=0** |
| 浏览器探针 | `node tests/browser-probe.mjs` | **PASS=631 FAIL=0**（含缺失可选 API 降级模拟 4 项） |
| 源码页性能 | `node tests/perf-source.mjs` | 4 项预算通过（259/126/192/92 ms） |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | **PASS=7 FAIL=0** |
| 111/109/105 基线自检 | 本机 Chrome 159 + Docker/qemu 真实 111.0.5563.19 / 109.0.5414.46 / 105.0.5195.19 跑 `probe.html --dump-dom` | **全部 PASS**（111：colorMix/container/has/dvh/overflowClip 支持，lightDark/allowDiscrete 不支持；109：colorMix 回退，dvh 支持；105：colorMix/dvh 回退，container/has 支持；三者回退色与 vh 高度有效） |
| 视觉巡览 | `node tests/visual-walkthrough.mjs` | **TOTAL=34 PASS=34 FAIL=0**；画册 [`../evidence/2026-12-19/walkthrough/index.html`](../evidence/2026-12-19/walkthrough/index.html) |
| 本地全量 | `bash tests/run-all.sh` | **ALL LOCAL CHECKS PASSED**（`/tmp/mirador-run-all.log`） |

## 变更点与复测证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-93 | 构建目标 | 修改 `web/build.mjs`、`tools/build-assets` target `chrome111`；重建 `assets/highlight.min.js` | 产物可由 111 解析；JS/CSS 检查通过 | 通过 | `check-js-baseline.mjs`、`run-all.sh` 日志 |
| F-93 | `color-mix()` 主题 token | app.css `@supports (color: color-mix(...))` 派生 accent-soft/topbar-bg/surface-translucent/media-bg/accent-wash/hover-state，静态 rgba 保留 | 111/最新 Chrome 使用派生值；105/109 走静态值；半透明与明暗主题不丢 | Chrome 159 通过；`browser-probe.mjs` 面板半透明/主题断言通过 | 探针日志；`baseline-probe.mjs` 回退 token |
| F-93 | `dvh` 视口高度 | 媒体预览网页全屏/系统全屏、导航抽屉最大高度、TOC 细轨、固定外壳 `.app` 增加 `dvh` 覆盖并保留 `vh` | 111 使用 `dvh`，旧内核保留 `vh` | Chrome 159 通过；105 由自检页验证 `dvh` 缺席 + `vh` 回退 | `baseline-probe.mjs --profile=105`（CI） |
| F-93 | `overflow: clip` | 媒体预览舞台与 minimap 裁切加 `clip` 覆盖 | 不产生多余滚动容器，裁切正常 | 探针媒体/缩略图断言通过 | `browser-probe.mjs` |
| F-93 | 超时 API | `search.ts`/`export.ts` 的超时改用 `AbortSignal.timeout`（103）并保留 AbortController 回退 | 搜索继续加载/导出超时仍工作 | 探针渐进搜索与导出超时断言通过 | `browser-probe.mjs` |
| F-93 | 缺失 API 降级 | CDP 注入删除 `replaceChildren`/`ResizeObserver`/`IntersectionObserver`/`requestIdleCallback`/`showModal`/`clipboard` 后重载 | 源码页、文档页仍挂载，无岛屿错误 | 4 项新增断言全部通过 | `browser-probe.mjs` 「缺失可选 API 时…」 |
| F-104/F-115/F-95 | 导出链路 | 单文件 HTML 裁剪、PNG（SVG foreignObject）、离线包在含 `@supports color-mix` 的 CSS 下运行 | 主题变量/样式裁剪/图片/字体/签名正常 | Chrome 159 探针全部导出断言通过 | `browser-probe.mjs` 导出段 |
| F-31 | content-visibility 门禁 | 保留 intrinsic-size `@supports` 门禁，更新注释 | 111/旧内核均不塌陷 | 源码页性能与探针通过 | `perf-source.mjs`、`check-css-baseline.mjs` |

## 低版本回归（< 111）

- 已交付固定脚本与 CI 任务：
  - `node tests/baseline-probe.mjs --profile=111|109|105`，其中 111 为门禁、109/105 为低版本诊断与回退 token 检查；
  - CI 新增 `baseline (chromium 111/109)` job：下载固定 Playwright Chromium 1048（111.0.5563.19）与 1041（109.0.5414.46）二进制，在 Ubuntu 24.04 运行 111/109 自检；
  - `tests/browser-probe.mjs` 增加 `CHROME_HEADLESS_FLAG` 以便旧版本 headless 启动；低版本真实引擎复测步骤见夹具 README（111 snapshot revision 1097615、109 = 1070088、105 = 1027018 备选）。
- Docker 排查：Docker daemon 正常；最初失败原因是本地 `ubuntu:24.04` 只有 arm64 层，`--platform linux/amd64` 会触发远端拉取且当时网络超时，看起来像“连不上”。拉取 amd64 镜像换用 USTC apt 镜像并安装依赖后，容器可正常启动。
- **真实 Chromium 111.0.5563.19 已实测通过**：在 Ubuntu 24.04 amd64（Docker/qemu）中用 `--headless=new --no-sandbox --no-zygote --disable-gpu --disable-dev-shm-usage --disable-features=AudioServiceOutOfProcess --dump-dom` 跑 `tests/fixtures/browser-baseline-111/probe.html`，结果 `PASS`；`colorMix=true container=true has=true dvh=true overflowClip=true lightDark=false allowDiscrete=false startViewTransition=true`，计算色 `color(srgb 0.309804 0.372549 0.45098 / 0.1)`，`dvhHeight=508px`，回退 token 与 vh 高度均正常。旧 `--headless` 单进程模式在 qemu 下崩溃，换 `--headless=new` 正常。
- **109/105 真实引擎也已实测通过**：Chromium 109.0.5414.46（`--headless --no-zygote --single-process`）与 105.0.5195.19（`--headless=new`）在同一 Docker/qemu 容器跑 `probe.html --dump-dom` 均 PASS；109/105 的 `color-mix` 走静态 rgba 回退，105 的 `dvh` 走 `vh` 回退，`@container`/`:has()` 在 105/109 支持；CI `baseline` job 已把 105 加入固定下载与自检。

## 发现

- 变化：`color-mix()` 主题 token 使 `getComputedStyle` 的透明色序列化为 `color(srgb ... / alpha)`（Chrome 111+），原探针只接受 `rgba(...)`；已把两条断言放宽为接受两种序列化，反映基线特性而非放松透明度检查。
- 未发现导出/源码/媒体/搜索/导航回归；Chrome 159 上 `browser-probe` 631/631 通过，`visual-walkthrough` 34/34 通过。
- 已查看截图证据：浅色文档页 `../evidence/2026-12-19/walkthrough/10-doc-light.png`、深色文档页 `../evidence/2026-12-19/walkthrough/11-doc-dark.png`，主题 token 派生后浅/深色背景、文字、TOC 与代码块正常。
- `baseline-probe --profile=111` 在本机 Chrome 159 通过，并如实报告高于 111 的特性（`light-dark()`/Popover/`--allow-discrete`）在当前浏览器已支持，但产品未使用。

## 覆盖缺口

- 本机已完成真实 Chromium 111/109/105 自检页（Docker/qemu）；完整 631 项浏览器探针在真实 111 上仍需 CI 或现场补跑；CI `baseline` job 已接入固定版本下载与 111/109/105 自检，首次 PR 需要观察其运行结果。
- 未在 Chromium 111 上跑完整 631 项浏览器探针与视觉巡览截图对比；真实 111 目前覆盖基线能力与回退 token，后续可在 CI 或现场 Chrome 111 上补跑 `CHROME=... CHROME_HEADLESS_FLAG=--headless=new node tests/browser-probe.mjs`（qemu 下需上述 headless/new 参数）。
- 未测试低于 105 的现场 360/UOS 内核（不在新承诺范围）。
- 导出 PNG 在 111 SVG foreignObject 下使用 `color-mix()` 的行为仅由 Chrome 159 验证；111 首次实测时重点复核导出 PNG/单文件 HTML/离线包。

## 结论

- 最新 Chrome 全量套件、CSS/JS 基线检查、缺失 API 降级模拟与导出/性能回归通过；真实 Chromium 111.0.5563.19 自检页通过；静态基线与测试夹具/ADR/功能矩阵已更新。
- 新基线为 Chromium 111（ADR 0046）；109/105 仅作诊断与低成本回退。本机已实测 111/109/105 自检页全通过；CI `baseline` job 会继续在每次 PR 运行固定版本 111/109/105 自检。
