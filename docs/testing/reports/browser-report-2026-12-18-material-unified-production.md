# 统一 Material 3 设计语言生产开发测试报告（2026-12-18）

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 夹具：`tests/fixtures/material-design/README.md`（可直接作为 `--root`）
- 原型：[`docs/prototypes/material-unified/README.md`](../../prototypes/material-unified/README.md) ·
  [原型报告](browser-report-2026-12-18-material-unified.md)
- ADR：[0045 统一 Material 3 设计语言](../../architecture/adr/0045-unified-material-3-language.md)
- 类型：browser（视觉 + 交互 + 导出）、Rust 单测、黑盒与性能/冒烟

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-18 |
| 分支 / commit | `release/3.3.0`（自 `0a301fa` 起，包含审计修复与统一 Material 3 生产改动，发布 3.3.0） |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0（edition 2024）/ Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.108 headless |
| 被测根 | `tests/fixtures/material-design/`（`./target/debug/mdview --root ... --trust --port 8005`；全量探针自带临时夹具） |
| 证据 | `docs/testing/evidence/2026-12-18/material-unified-production/` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 140 lib + 1 golden（32 cases）+ 138 render_compat 通过 |
| 代码风格 | `cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings` | 通过 |
| Web 类型 | `npm --prefix web run typecheck` | 通过 |
| CSS 基线 / 深色色板 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 88+)`（系统深色与手动深色逐项一致） |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok (906 checked)` |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | `PASS=362 FAIL=0` |
| TTY 信任 | `bash tests/trust-tty.sh` | `PASS=10 FAIL=0` |
| 浏览器探针 | `node tests/browser-probe.mjs` | `PASS=627 FAIL=0`（含 TOC 尾部、搜索高亮、按需字体、斜体、目录导出与文件图标回归断言） |
| 视觉巡览 | `node tests/visual-walkthrough.mjs` | 34/34 通过（雾蓝灰深浅主题与中性文件图标） |
| 源码页性能 | `node tests/perf-source.mjs` | 4 项预算通过 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mdview` | `PASS=7 FAIL=0` |
| 全量本地验收 | `bash tests/run-all.sh` | `ALL LOCAL CHECKS PASSED` |

## 实现摘要

- `web/src/styles/app.css`：浅色/系统深色/手动深色 token 使用低饱和雾蓝灰种子色
  `#5E6E82` 派生色板（浅色 primary `#4F5F73`、primary-container `#DDE5F0`、
  background `#F8F9FB`、container-lowest `#FFFFFF`；深色 primary `#B9C8DD`、
  primary-container `#37475A`、background `#121417`、container-lowest `#0D0F12`），
  中性色为蓝灰冷灰；链接使用 primary 深一档角色（对比度 6.2:1 / 10.9:1）并保留下划线；
  补齐 link/code 语义 token 与代码高亮配色；末尾追加统一 M3
  视觉层：28px 顶栏/主岛圆角、40×40 圆形图标按钮、tonal meta chips、无竖线圆角
  表格、500 字重标题、M3 引用/提示/代码块/搜索页/目录页/错误页/导航与媒体预览样式。
- `src/server.rs`：
  - `PageMeta` 新增图标 `data-icon` 与 `meta-chip`/`meta-chip--primary` class，
    通过 CSS `::before` 连字渲染图标，保持 `textContent` 干净；移除分隔点；
    文档/源码/搜索元信息分别使用 description/database/translate/
    format_list_numbered/schedule/folder/format_list_bulleted 图标；错误页补充
    tonal 错误图标。
  - 目录行使用 `file_icons::file_icon_for(name)` 输出对应的内嵌单色 SVG 图标
    （Material Design Icons / Pictogrammers，`fill="currentColor"`），所有文件与
    文件夹都放在统一的 40px 中性 `surface-container-highest` 圆角底块内，不输出
    按类型区分底色的 `file-icon--*` 类；未知后缀回退 Material Symbols `draft`，
    文件夹保留 `folder` class 且共用同一底块；图标形状本身承担类型识别。
- `src/file_icons.rs`：40 个内嵌单色 SVG 来自 Material Design Icons 7.4.47
  （Pictogrammers，Apache-2.0，`currentColor`），保留扩展名/文件名映射与
  `file_icon_for`；不设 tonal 分类函数；文件夹与未知类型用 Material Symbols；
  许可记录在 `THIRD-PARTY-NOTICES.md` 与 `assets/file-icons/LICENSE-material-design-icons.txt`。
- `web/src/styles/app.css`（统一层）：保留生产既有几何（38px 顶栏-主岛间距、32px
  主岛-TOC 间距、TOC 断点与目录 1100px 限宽）；媒体面板保留 `--media-bg` 半透明
  明暗响应以维持媒体预览岛的淡入淡出与探针约束。
- 后续修复（2026-12-18 同一轮）：
  - **TOC 尾部与首击**：修复短页面末尾标题无法滚到 sticky 阈值导致的选中失效。
    `toc.tsx` 记录点击后的目标滚动位置，程序化滚动匹配期间保持点击项激活；滚动
    到底部时自动将最后一项设为当前项（新增 `toc-tail.md` 回归夹具与 2 项探针断言）。
  - **搜索高亮统一**：全站搜索 `.hit-snippet mark` 统一 primary-container /
    on-primary-container；文档与源码页内查找 `mark.find-hit` 普通命中用
    primary-container、当前命中用 primary / on-primary；Markdown 行内 `==hl==`
    仍保留 warning-container 语义色，不再混用黄色与紫色。
  - **源码页与缩略图**：源码行号 gutter 改为透明底、outline 色数字，与白色代码面
    统一；minimap 从 VS Code 式字符点阵改为 M3 tonal 条形概览（按缩进/行宽绘制
    语法色条，保留原有点击/拖动/视口框/分屏重构行为），更贴合 Material 3。
  - **导出链接与体积**：夹具 README 改为链接根内可解析的 `guide.md` 与
    `sub/child.md`，导出单文件嵌入为 `#p2`/`#p3` 页面、离线包生成 `*.md.html`
    并改写链接（原先是根外相对路径 `../../../docs/...` 导致悬空）；离线 ZIP
    从 Stored 改为 Deflate 压缩；单文件 HTML 与离线包只内嵌实际使用的字体
    （正体必选，斜体按 `em/i/cite/var/dfn`，Roboto Mono 按 `code/pre/kbd/samp`），
    README 导出由 205KB/1.4MB 降为约 151KB/417KB，含斜体与代码的文档仍内嵌 3 套字体。
  - **导出目录内链**：`guide.md` 的 `[子目录](sub/)` 原先在单文件导出里指向
    `http://127.0.0.1:8003/sub`（跳出离线文件），离线包里保留相对 `sub/` 导致
    404。现在 `export.ts` 识别同源目录链接，抓取目录页并生成内嵌的目录列表页
    （单文件为 `#pN`，条目继续映射到内嵌文档 `#pM`）；`offline.rs` 新增
    `DocKind::Dir` / `safe_dir` / `dir_listing_html`，离线包生成
    `<目录>/index.html` 并改写条目链接为 `*.md.html`。夹具 README 导出验证：
    单文件 `guide.md` 的“子目录”跳到 `#p4` 显示 `sub/` 列表，列表内 `child.md`
    指向 `#p3`；离线包生成 `sub/index.html`，链接为 `child.md.html`。新增
    `export-dir.md` 浏览器回归断言与 `build_zip_exports_linked_directories_as_html`
    Rust 单测。
  - **文件图标统一风格**：按用户反馈最终采用方案一（现成 Material 风格图标库），
    目录改用 40 个 MDI 单色 SVG，并取消按类别的 tonal 底色：所有文件与文件夹共用
    同一个 40px 中性 `surface-container-highest` 底块与 `on-surface-variant` 前景，
    仅靠图标形状识别类型；未知/无后缀回退 Material Symbols `draft`。移除
    `tone_for` 与 `file-icon--*` 类，同步单测、黑盒、浏览器探针、夹具与文档；探针
    新增“统一中性容器/文件夹共用底块”断言。
  - 同步更新 `src/offline.rs` 字体计数断言、`tests/browser-probe.mjs` 按需字体与
    新回归断言，以及夹具 README/示例文档。
- 测试口径更新（设计变化，不是绕过）：浅/深色板断言改为雾蓝灰新值；顶栏按钮
  32→40px；表格由竖线改为横向分隔线；TOC 选中底色改为 secondary-container；
  文件类型图标由彩色 SVG 断言改为 40 个单色 MDI SVG + 统一中性底块（`currentColor`、统一背景/前景、无 `file-icon--*` 类、未知回退 `draft`）；打印正文色改为
  `#1B1C1E`；深色导出 surface 改为 `#121417`；搜索页头内边距改为 22px（`.head-inner`
  清零）保持左侧标题与右侧表单几何断言通过。
- 文档：新增 ADR 0045，更新 ADR 0042 状态、AGENTS 硬约束、F-121、项目梳理注记、
  夹具 README/示例文档与 `docs/testing/selftest.md` 计数。

## 复测步骤与证据

证据位于 `docs/testing/evidence/2026-12-18/material-unified-production/`，共 9 张已查看截图。

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-121 | 目录页（浅色） | 1440px 打开 `/` | 雾蓝灰顶栏/蓝灰冷灰主岛、40px 圆形按钮、按文件类型区分的 Material Design Icons 单色图标 + 统一中性底块、五列对齐 | 通过 | `../evidence/2026-12-18/material-unified-production/directory.png` |
| F-121 | 文档页（浅色） | 打开 `/guide.md` | 带图标的 tonal meta chips、500 字重标题、无竖线圆角表格、tonal 引用与提示块、TOC 岛选中 pill | 通过 | `../evidence/2026-12-18/material-unified-production/doc.png` |
| F-121 | 文档页（深色） | 深色主题打开 `/guide.md` | 蓝灰炭黑 surface、深色更新后的 chips/代码/表格/TOC 对比度正常 | 通过 | `../evidence/2026-12-18/material-unified-production/doc-dark.png` |
| F-121 | 外观浮层 | 点击 `#appearance-toggle` | M3 menu 圆角浮层、固定 Material 3 与系统/浅色/深色三态、选中态 tonal 底色 | 通过 | `../evidence/2026-12-18/material-unified-production/appearance.png` |
| F-121 | 源码页 | 打开 `/demo.rs` | 行号/源码 Roboto Mono 对齐且行号区无独立底色、M3 条形 minimap、带图标 meta chips、无旧下载按钮 | 通过 | `../evidence/2026-12-18/material-unified-production/source.png` |
| F-121 | 搜索页 | 打开 `/search?__mdview=search&q=Material` | 52px M3 搜索条、带图标结果徽标、圆角结果分组、统一 primary-container 雾蓝灰高亮 mark | 通过 | `../evidence/2026-12-18/material-unified-production/search.png` |
| F-121 | 错误页 | 打开 `/missing.md` | 居中 tonal 错误图标、标题、说明与 filled 返回首页按钮 | 通过 | `../evidence/2026-12-18/material-unified-production/error.png` |
| F-121 | 目录页 390px | 390×844 打开 `/` | 隐藏大小/时间列，统一中性底块的单色图标与下载按钮可见，无横向溢出 | 通过 | `../evidence/2026-12-18/material-unified-production/mobile-directory.png` |
| F-121 | 文档页 390px | 390×844 打开 `/guide.md` | 顶栏 40px 按钮、元信息保留类型/大小/行数并隐藏可选 chips、操作收起为更多、表格横向滚动不溢出 | 通过 | `../evidence/2026-12-18/material-unified-production/mobile-doc.png` |

## 发现与修复

- 浏览器探针首轮共 12 项失败：表格竖线/顶栏 32px/浅深色板/打印色/深色导出 surface/
  链接内嵌导出背景/TOC 选中底色/390 图标尺寸属于旧视觉口径，已更新断言；媒体面板
  两个失败是因为统一层误把 `.media-panel` 改为不透明 surface，已恢复
  `var(--media-bg)` 保留半透明明暗响应；搜索页头两个几何失败因叠加 `.head-inner`
  30px 内边距，已对 `.search-head .head-inner` 清零左右内边距后恢复 22px 设计内距。
- 黑盒首轮失败：旧 `class="file-icon folder"` 与 `file-type-icon-*` 断言已更新为
  `file-icon folder`、`file-icon` + SVG 类型图标、无 `file-icon--` 类与无 `data-icon`
  回退校验，最终 `PASS=362`。
- 单测首轮 4 项失败：`Cargo.toml`（toml→settings）、旧的 `island-meta-item doc-kind"`
  完整 class 断言与旧 `file-type-icon` 目录断言；已更新，140/140 通过。
- 构建注意：`cargo build` 在仅修改 CSS 后曾复用旧 `OUT_DIR/app.css` 内嵌产物，已用
  `touch build.rs` 触发 build script 重跑并确认产物；正式 `run-all.sh` 会由
  `selftest-rust.sh` 重编 release。
- 文件图标按“每种类型一个专属图标 + 统一 Material 风格”落地：选用 Material Design
  Icons 7.4.47（Pictogrammers 社区 Material 风格库，覆盖 Rust/Python/TypeScript 等
  官方 Symbols 缺失的语言标识），全部单色 `currentColor`；按用户反馈取消按类别的
  tonal 底色，所有文件与文件夹共用 40px 中性 `surface-container-highest` 圆角底块，
  文件夹/未知类型仍用 Material Symbols。
- 旧 `tests/visual-walkthrough.mjs` 未纳入 `run-all.sh`，本次未重跑；其生成夹具文案
  仍含旧主题说明，后续可同步更新并重新巡览。
- 导出字体按需内嵌后，单文件导出只包含实际使用的字体；README 等纯代码文档为
  正体 + 等宽 2 套，含斜体的文档为 3 套；离线包 ZIP 采用 Deflate 压缩，解压后
  内容不变。
- 为降低长时间阅读疲劳，种子色由柔雾紫 `#7D62C4` 调整为低饱和雾蓝灰 `#5E6E82`；
  浅/深色 token、探针色值断言、夹具示例与证据截图同步更新，交互与布局契约不变。

## 覆盖缺口

- 未在 Chromium 88 真机/旧内核做像素截图回归，仅通过 CSS 基线黑名单扫描与现代
  Chrome 159 探针。
- `visual-walkthrough.mjs` 的 34 状态画册已更新为雾蓝灰配色与统一中性文件图标并纳入 `run-all.sh`/CI。
- 后续换种子色仍需按 ADR 0045 重新派生全部 color roles 并同步探针色值断言。
- 共享工作区仍包含同日早先未提交的审计修复改动；本报告只验证当前工作区组合结果。

## 结论

统一 Material 3 设计语言生产开发通过：低饱和雾蓝灰单一种子色色板、统一组件/字体/图标、
tonal meta chips 与统一中性底块的 MDI 文件图标已落地，`tests/run-all.sh` 全绿；作为
3.3.0 发布。颜色如需再调，按 `app.css` token 与探针断言同步替换即可。
