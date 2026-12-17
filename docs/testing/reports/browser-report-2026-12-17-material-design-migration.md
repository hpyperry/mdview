# Material 3 生产迁移测试报告（2026-12-17）

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 夹具：`tests/fixtures/material-design/README.md`（可直接作为 `--root`）
- 类型：browser（视觉 + 交互 + 导出）；含 Rust 单测、黑盒与性能/冒烟

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-17 |
| 分支 / commit | `feat/material-design` @ 本地提交 |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.60 headless |
| 被测根 | `tests/fixtures/material-design/`（`target/release/mdview --root ... --trust --port 8003`） |
| 产物 | `target/release/mdview` 约 14.1 MB（14,767,760 字节）（新增 4 个内嵌字体，Material Symbols Rounded 5.2 MB） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 121 lib + 137 render_compat + golden 通过 |
| 代码风格 | `cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings` | 通过 |
| Web 类型 | `npm --prefix web run typecheck` | 通过 |
| CSS 基线 / 深色色板 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 88+)`（唯一 Material 色板两份深色逐项一致） |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok (872 checked)` |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=360 FAIL=0（含超限轻量源码与媒体预览断言） |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=603 FAIL=0（更新外观/图标断言并新增导出字体断言） |
| 源码页性能 | `node tests/perf-source.mjs` | 4 项预算通过 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mdview` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | 全部通过（见结论） |

## 实现摘要

- `web/src/styles/app.css`：Material 3 双取色 token——浅色 GitHub（`#f6f8fa` 背景 / `#ffffff` 表面 / `#0969da` 主色 / `#ddf4ff` 容器 / `#cf222e` 错误红），深色 Dracula（`#282a36` 背景与表面 / `#44475a` 当前行 / `#bd93f9` 紫色主色 / `#8be9fd` 青色次色 / `#ff79c6` 粉色第三色 / `#ff5555` 错误红，语法高亮同步 Dracula），系统深色与手动深色两份 token 同步；
  删除 `data-style` / classic 色板；补充 M3 组件视觉层、状态层与 ripple；
  `@font-face` 使用 `__MDVIEW_ASSET_VERSION__` 占位符并通过 `https://mdview.invalid`
  占位主机避免 esbuild 尝试打包字体。
- `web/src/app.ts`：全局 pointerdown ripple（尊重 `prefers-reduced-motion`）。
- `web/src/icons.tsx`、`src/server.rs::icon()`：图标统一为
  `.icon.material-symbols-rounded[data-icon]`，CSS `::before` 连字渲染，保持按钮
  `textContent` 不变；保留 40 个彩色文件类型图标。
- `src/assets.rs`、`src/server.rs`：嵌入 Roboto 正体/斜体、Roboto Mono 与
  Material Symbols Rounded，全部计入资产哈希；新增 `font/woff2` 资产路由
  `/_assets/{name}.woff2?__mdview=asset&v=<hash>`，无标记 404；`asset_app_css` 注入
  当前版本号。
- `src/offline.rs`、`web/src/islands/export.ts`：单文件 HTML 与离线包内嵌
  Roboto/Roboto Mono 三套 `@font-face`（data URI），不嵌入 5.2 MB 图标字体；
  导出 CSS 裁剪去掉站点 `@font-face` 与旧预设判断。
- `web/src/islands/appearance.ts`、`src/server.rs`：外观浮层只保留固定 Material 3
  风格与系统/浅色/深色三态；移除 `mdview-style` 与 `data-style`。

## 字体使用现状

- Roboto（正体/斜体可变字重 100–900）：界面与正文默认字体。顶栏/面包屑/页头/操作栏/目录/搜索结果/浮层使用 M3 label/body/title 级 12–16px，Markdown 正文 16px/28px、H1/H2/H3 600 字重，正文 400/600/700 均由同一可变字体文件提供。中文由 `PingFang SC` 等系统字体回退。
- Roboto Mono（可变字重 100–700）：Markdown 行内代码（约 14.1px）、代码块（13px/21px）、小源码与大源码正文（13px/21px）、源码行号（12px/21px，含分块大源码，本次把原先回退到系统 monospace/SF Mono 的行号也统一为 Roboto Mono）、搜索结果片段（12.5px/20px）与数学标记。
- Material Symbols Rounded（可变字重 100–700）：全部界面图标（`data-icon` 连字，默认 wght 500）；顶栏 22px，主岛操作 18px，目录操作 20px，文件类型保留 40 个彩色 SVG 图标。
- 运行时抽查目录、文档、源码、搜索与普通 Markdown 文档页，除上述 Roboto/Roboto Mono/Material Symbols 外无其他可见文字字体；导出单文件 HTML 与离线包继续内嵌 Roboto/Roboto Mono 两套字体。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-121 | 大图预览/表格/打印 | 2400×1600 大图居中自适应；三列短列单行；打印宽表格不裁切 | 通过 | `../evidence/2026-12-17/walkthrough/16-doc-large-image.png`、`../evidence/2026-12-17/walkthrough/34-print-doc.png` |
| F-121 | 目录页 | 打开 `/` | GitHub 浅色背景、白色主岛、彩色文件类型图标、Material Symbols 文件夹/操作图标、目录列对齐 | 通过 | `../evidence/2026-12-17/production-directory.png` |
| F-121 | 文档页（浅色） | 打开 `/guide.md` | M3 标题/表格/代码块/引用/提示块/任务列表，Roboto 与 Roboto Mono 生效，sticky 操作栏与 TOC 岛正常 | 通过 | `../evidence/2026-12-17/production-doc.png` |
| F-121 | 文档页（深色） | 深色主题打开 `/guide.md` | Dracula 深色 surface、紫色/青色交互状态、`--bg`/`--surface` token 同步 | 通过 | `../evidence/2026-12-17/production-doc-dark.png` |
| F-121 | 目录页（深色） | 深色主题打开 `/` | Dracula `#282a36` 背景、`#44475a` 容器、紫色/青色交互状态 | 通过 | `../evidence/2026-12-17/production-directory-dark.png` |
| F-121 | 源码页 | 打开 `/demo.rs` | 行号 12px、语法高亮、minimap、回顶按钮让开 minimap | 通过 | `../evidence/2026-12-17/production-source.png` |
| F-121 | 搜索页 | 打开 `/search?__mdview=search&q=Material` | M3 搜索栏、结果分组卡片、高亮与继续搜索按钮 | 通过 | `../evidence/2026-12-17/production-search.png` |
| F-121 | 文本源码页 | 打开 `/notes.txt` | 文本源码样式与图标正常 | 通过 | `../evidence/2026-12-17/production-text.png` |
| F-121 | 外观浮层 | 浏览器探针 `== appearance ==` | 仅 Material 3 风格；明暗三态、写入失败仍切换、Esc/外部关闭；无 `data-style` | 通过 | 探针输出 |
| F-121 | 图标与字体 | 探针/黑盒/单测 | 图标字体 `font/woff2`、immutable、版本 hash；无标记 404；旧图标名全部映射；文件图标保留 | 通过 | `selftest-rust.sh`、`cargo test` 输出 |
| F-121 | 导出字体 | 导出单文件 HTML / 离线包 | HTML 3 个 `data:font/woff2;base64,`、无 `/_assets/` 字体 URL；离线包 `offline.css` 同 | 通过 | 探针（浏览器）与 `build_zip_handles_chinese_markdown_links`（Rust） |
| F-121 | 减少动态效果 | 探针 `prefers-reduced-motion: reduce` | 卡片动画 `none`、过渡 `0s`、ripple 不挂载 | 通过 | 探针输出 |
| F-121 | 布局回归 | 探针 1440/1600/1280/1200/390 轮次 | 主岛/TOC/目录/源码布局与旧几何一致，603 项全过 | 通过 | 探针输出 |

## 发现与修复

- 媒体预览视频/音频居中与窄屏工具条：`.media-video` 原来用视口单位 `max-width: 92vw` / `max-height: calc(100vh - 90px)`，在 1440×900 的 1278×712 舞台里可长到 1324×810，超出舞台后被 grid 顶到左上角并裁切；改回与图片一致的绝对居中（`left/top: 50%` + `translate(-50%, -50%)`），尺寸上限改为相对舞台的 `calc(100% - 32px)`，实测 1920×1080 与 1080×1920 视频在 1440×900、390×844、1200×320 下中心偏差均为 0 且完整落在舞台内。`.media-audio-card` 同步绝对居中，宽度限制为 `min(478px, calc(100% - 32px))`、音频控件宽度 100% 上限 420px，修复 390px 下卡片宽 370px 超出 357px 舞台的问题。390px 下图片预览的 8 个按钮加文件名原来需要 428px，关闭按钮被裁到面板外；520px 以下工具条改为文件名一行、操作按钮一行并右对齐，按钮缩到 32px 且可换行，390px 下 `scrollWidth === clientWidth`。新增 6 项探针断言覆盖大视频居中、音频卡片居中、窄屏打开、窄屏工具条/图片与窄屏音频卡片。证据：`../evidence/2026-12-17/media-mobile-image.png`、`../evidence/2026-12-17/media-mobile-video.png`、`../evidence/2026-12-17/media-mobile-audio.png`。
- 压缩包超限错误页标题：`error_page` 之前只识别 403/400/405，413 `PAYLOAD_TOO_LARGE` 与 5xx 都落到默认标题“页面不存在”，导致超过 200 MB 的压缩包正文虽写着“压缩包无法预览：压缩包超过 200 MB 上限”，标题却像 404。现 413 标题为“无法预览”、5xx 为“服务异常”、未知状态为“请求无法处理”，并补单测断言标题与原因同时出现且不含“页面不存在”。该 200 MB 上限来自 `src/archive.rs` 的固定 `MAX_ARCHIVE_BYTES`，与 `--max-preview` 无关。
- 媒体预览焦点框与空格双切换：全局 `:focus-visible` 给聚焦的 `<dialog>`/`<video>` 画了蓝色描边，现对 `.media-viewer` 与 `.media-video`/`.media-audio` 的 `:focus`/`:focus-visible` 明确 `outline: none`。媒体元素自身获得焦点后，Chrome 原生控件已经处理空格，文档 keydown 再切一次会造成暂停又播放；现在 `event.target` 为媒体元素时交给原生处理，只由 dialog 聚焦时的处理器切换并忽略按键 repeat。新增 2 项探针断言：打开预览岛无蓝色描边、视频聚焦后空格只切换一次且无蓝框。
- 媒体预览空格与默认暂停：目录/文档媒体预览不再自动播放，`<video>`/`<audio>` 去掉 `autoplay` 并加 `preload="metadata"`，打开时为暂停状态；图片以外媒体在预览岛内按空格切换播放/暂停（不在图片/视频预览里锁死空格，也不让焦点按钮截走），按 Esc 仍关闭。新增 3 项探针断言覆盖视频默认暂停、空格播放/暂停切换与音频默认暂停；同步更新 `tests/fixtures/media-preview/README.md`、F-105 与 ADR 0041。
- 媒体预览退出动画与空格误触：关闭时改用 imperative class + 单次 WAAPI（不触发 Preact 重渲染），dialog 本体与 `::backdrop` 同步 `opacity 1→0 + scale(1→.97)` 140ms 淡出并加 200ms 超时收尾，避免只淡出内容层导致半透明面板留到最后一帧突然消失，也避免动画暂停时卡在 `is-closing`；screencast 帧平均亮度 193→194→198→204→215→222→232 单调过渡。工具条按钮在 `mousedown` 阻止默认聚焦，关闭前把焦点移出弹层，图片模式空格在 dialog 上不做动作，Escape 在按键处理器中也显式关闭；鼠标点旋转后焦点留在 `<dialog>`，按空格不再重复旋转，关闭后空格不再触发之前点过的按钮。新增 1 项探针断言，并更新关闭动画断言为 dialog + 遮罩同步淡出。
- 媒体预览与 `--max-preview` 冲突收敛：图片/音视频由浏览器原生解码，服务端流式发原字节，目录行始终带 `data-media`，超限仍进预览岛且直接打开仍内联，只有 `?download=1` 强制附件；后续 ADR 0044 进一步取消所有超限强制下载，源码切换轻量模式（见 [超大文件轻量源码报告](test-report-2026-12-17-large-file-lite.md)）。服务端单测覆盖 png/mp4/wav 在 5 字节上限下的直接访问、下载与目录预览标记，黑盒在 100 字节上限下用 208 字节 `big.png` 验证同一条路径；文档同步更新 `advanced.md`、`install.md`、`manual/README.md`、`preview/*`、ADR 0002/0041、F-05/F-105 与 `tests/fixtures/media-preview/README.md`。
- 图片预览关闭闪屏修复：关闭动画原来直接在 `<dialog>` 上做 `opacity: 1 → 0`，但 dialog 内含带 `backdrop-filter: blur(10px)` 的 `.media-panel`；淡出过程中滤镜/合成层被 Chrome 提前丢掉，同时 `::backdrop` 保持不透明 140ms 后才随 `dialog.close()` 瞬间消失，screencast 帧平均亮度先降到 194 再跳到 226，看起来就是闪一下。现改为与打开动画对称：dialog 只做 `transform: scale(1 → .97)`，内容层 `.media-inner` 做 `opacity: 1 → 0`，`.media-viewer.is-closing::backdrop` 用 `media-backdrop-out` 同步淡出 140ms 后关闭；帧亮度序列改为 212 → 212 → 212 → 212 → 216 → 227 平滑过渡，并新增探针断言限制关闭动画不能淡出 dialog 本体且背景动画必须为 `media-backdrop-out`。
- 顶栏图标间距与水平对齐：左侧 brand→nav 受旧 `.topbar { gap: 10px }` 影响为 10px，右侧 `.topbar-actions { gap: 4px }` 为 4px；搜索按钮包在块级 `.search-wrap` 中产生 33px 行盒，图标中心比其余三个高 0.5px。现统一 `.topbar` 与 `.topbar-actions` 间距为 4px，`search-wrap` 改为 flex 居中，`.icon-btn` 清零 UA 按钮 padding；四个按钮均为 32×32、中心同为 (cy=40)，图标与按钮中心完全一致，并新增探针断言。
- 字体使用核查：运行时抽查目录、文档、源码、搜索与普通文档页，界面/正文为 Roboto，代码/片段为 Roboto Mono，界面图标为 Material Symbols Rounded，中文回退系统字体；发现源码页行号 `<pre class="gutter">` 未指定字体，普通源码落到浏览器默认 monospace，大源码分块落到 SF Mono，与代码区 Roboto Mono 不一致；已统一为 `var(--md-ref-typeface-code)` 并加入大小源码探针断言。
- 导出图片底部裁切修复：`renderCanvas` 原来直接用 `article.scrollHeight` 作为 SVG/画布高度，但克隆体不在 `.doc-prose` 内会套用基础 `.markdown-body` 的 `padding: 30px 30px 58px`，且末尾子元素外边距不再折叠，克隆体比原文章高 79px，底部最后几行被裁掉；现在先在隐藏 host 中测量克隆体实际高度再决定 SVG/画布尺寸，同时把 Roboto/Roboto Mono 以 data URI 注入 SVG 样式（跳过站点 `@font-face` URL），并补充底部红色标记像素断言。
- 首页入口与品牌标调整（ADR 0043）：顶栏首页入口从蓝色 M 图片改为 Material Symbols `home` 图标；删除 `assets/favicon.svg`/`favicon.png`、对应资产路由与内嵌常量，页面图标链接改为 `data:,` 占位；原型同步去掉品牌图片与 favicon 依赖。
- 主岛顶部间距统一：`.gap-crumb` 作为 `.app` 的 flex 子项原先可随页面内容高度被压缩（首页 35px、子目录 38px、文档页 32px），导致进入子目录后主岛与顶栏距离变宽；现固定 `flex: 0 0 auto; height: 38px`，所有页面顶部间距恒为 38px，并补充探针断言。
- 文字/图标清晰度调整：基础正文恢复 15px / 22px，Markdown 标题与页头标题字重 500 → 600，顶栏与主岛头半透明背景提高不透明度；Material Symbols 图标去掉 `-webkit-font-smoothing: antialiased` 并将默认字重设为 500，减轻小尺寸图标的发虚感。
- 大图预览居中修复：`.media-image` 原来参与 `.media-stage` 的 grid 布局，大图把隐式轨道撑到自然尺寸后再用 `scale()` 缩放，且 dialog `display:none` 期间 `onLoad` 可能先于 `showModal()` 执行导致 fitScale 退化为 1；现在图片改为绝对定位 + `left/top: 50%` + `translate(-50%,-50%)` 居中，并在 `showModal()` 后下一帧及网页全屏/系统全屏切换时重新测量 fitScale。新增 2400×1600 SVG 断言居中、在舞台内且非 100%。
- 表格渲染修复：服务端 `render.rs` 将 Markdown 表格包进 `.table-scroll`（golden `table` 已更新），客户端 `wrapRawTables()` 补齐裸 HTML 表格；`.table-scroll > table` 恢复 `display: table; width: 100%`，单元格增加 `min-width: 4em` 与 `overflow-wrap: anywhere`，窄屏仍由外层滚动，三列中短列不再被压成竖排。
- PDF 宽表格修复：`@media print` 下表容器 `overflow: visible`，表格改为 `display: table; width: 100%; table-layout: fixed`，单元格与子元素强制断词换行并允许表格跨页（`break-inside: auto`），避免宽表格右侧在 PDF 中被裁切；新增打印媒体下宽表格不溢出断言与巡览打印截图。
- 视觉巡览发现并修正：外观浮层的三个明暗选项在 248px 宽度下折成 2+1 行，已把浮层最小宽度调到 304px，保持单行排布（后按用户要求忽略竖向排列改造）；细轨目录浮层与悬停提示越界问题见下。
- 视觉巡览/人工点击发现并修正：1100–1279px 细轨模式下 `.toc-rail` 被桌面规则设为 `position: static`，导致绝对定位的 `.toc-pop` 与 `.toc-tip` 以 `.shell` 为包含块跑到视口左侧外，点击大纲浮层看起来“不生效”；已在该断点为 `.toc-rail` 设置 `position: relative; top: 0`，并补充面板/浮层在视口内且可被 `elementFromPoint` 命中的探针断言（浏览器探针 578 项）。
- 开发中发现并修正：`.totop` 被状态层选择器误设为 `position: relative`，已显式保持
  `position: fixed`（回顶按钮让开 minimap 断言恢复通过）；目录日期/大小列 `font`
  简写覆盖了 `font-variant-numeric: tabular-nums`，已补回；通用文件回退图标尺寸
  调回 16px；`prefers-reduced-motion` 改用 `animation: none` / `transition: none`
  以保持旧探针 `0s` 断言；离线包与 HTML 导出补测字体内嵌、去除站点字体 URL。
- 新增视觉巡览脚本 `tests/visual-walkthrough.mjs`：生成独立临时夹具（目录/文档/源码/HTML/压缩包/搜索/媒体），用真实指针事件与 CDP 遍历 33 个页面与交互状态，逐一截图并检查横向溢出、字体、Console/JS/网络错误；结果 34/34 通过，画册见 `../evidence/2026-12-17/walkthrough/index.html`。
- 旧测试更新（设计口径变化，不是绕过）：外观「风格」单选改为固定 Material 3 与
  明暗三态；导出完成/下载图标从 SVG path 改为字体图标 `data-icon="check"`；
  图标回退从 `svg.icon` 改为字体图标 `draft`；TOC active 项改为 accent container
  选中底色；导出深色色板检查对应新 token。

## 覆盖缺口

- 未在 Chromium 88 真机/旧内核上做像素截图回归，只通过 CSS 基线黑名单扫描与现代
  Chrome 159 全量探针；旧内核专用回退（`content-visibility` 等）未改。
- 图标字体首次加载的字体切换（FOUT/FOIT）仅观察字体加载断言，未做低端机性能采样。
- 导出编辑验证覆盖了正文/代码块字体和离线 CSS 字体嵌入，未对每一类裸 HTML 文档
  内的自定义 `@font-face` 做专项测试。

## 结论

通过。Material 3 生产迁移完成：样式、外观三态、字体与全量图标、ripple/动效、
导出内嵌字体与离线包均已落地，全部本地套件转绿；可进入评审与 PR 阶段。主 Issue 为
[#132](https://github.com/hpyperry/mdview/issues/132)（草稿 `docs/prototypes/material/ISSUE_DRAFT.md` 保留为历史）。
