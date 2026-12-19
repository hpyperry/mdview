# 定位重整、ADR 审计与更名 mirador 测试报告（2026-12-19）

- 关联：Issue [#137](https://github.com/hpyperry/mirador/issues/137) / 文档与项目名整改
- 夹具：`tests/fixtures/rename-mirador/README.md`（README-only；浏览入口使用仓库 `docs/`）
- 类型：test（文档/配置/标识改名；不含功能行为变更）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-19 |
| 分支 / commit | `docs/reposition-and-rename`（rebase 到 `main` `9a3a366`，含 Chromium 111 基线；本地未 push） |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.108 headless |
| 被测根 | `docs/`（人工复测）；自动探针自带临时夹具 |
| 端口 | 8006（复测文档示例）/ 自动探针随机端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| Web 类型 | `npm --prefix web run typecheck` | 通过 |
| 格式 | `cargo fmt --all --check` | 通过 |
| Clippy | `cargo clippy --all-targets -- -D warnings` | 通过 |
| 单元/集成 | `cargo test --lib` | 140 passed |
| Golden | `cargo test --test golden` | 32 cases passed |
| 渲染兼容 | `cargo test --test render_compat` | 138 passed |
| 文档链接 | `node tests/check-doc-links.mjs` | `doc links: ok` |
| CSS 基线 | `node tests/check-css-baseline.mjs` | `css baseline: ok (3 stylesheets, Chromium 111+)` |
| JS/构建基线 | `node tests/check-js-baseline.mjs` | `js baseline: ok (target chrome111, API baseline 111+)` |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | `PASS=362 FAIL=0` |
| TTY 信任 | `bash tests/trust-tty.sh` | `PASS=10 FAIL=0` |
| 浏览器探针 | `node tests/browser-probe.mjs` | `PASS=631 FAIL=0` |
| 源码页性能 | `node tests/perf-source.mjs` | 4 项预算通过 |
| 产物冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | `PASS=7 FAIL=0` |
| 全量验收 | `bash tests/run-all.sh` | `ALL LOCAL CHECKS PASSED` |

## 复测步骤与结果

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| 1 | 二进制名与帮助 | `./target/release/mirador --version`、`--help` | 输出 `mirador 3.3.0` 与“单文件离线只读目录与工作区浏览服务器” | 通过 | 命令输出 |
| 2 | 内部 URL 新标记 | 访问 `/_nav?__mirador=nav`、`/search?__mirador=search` | 带 `__mirador` 标记工作；无标记按普通文件路径（真实文件优先、缺失 404） | 通过 | `cargo test` 的 `internal_routes_require_marker_and_real_files_win`、黑盒断言 |
| 3 | 页面外壳与内容渲染 | 打开 `docs/` 的 `/index.md`、目录/源码/搜索页 | 标题/meta/启动横幅使用 mirador；标题锚点、只读任务列表、裸 HTML 透传、无外部请求 | 通过 | 黑盒 + 浏览器探针 |
| 4 | 前端偏好与导出资产 | 切换外观、刷新、导出离线包 | localStorage 使用 `mirador-theme`/`mirador-nav-expanded`；离线包资产目录 `_mirador/` | 通过 | 浏览器探针；`offline::build_zip_*` 单测 |
| 5 | 配置目录 | 检查 `src/trust.rs` 的 `ProjectDirs::from("", "", "mirador")` 及信任配置往返单测 | 配置落在 `mirador/trust.toml`，不再使用 `mdview` | 通过 | `trust::tests::config_round_trips_and_creates_parent_dirs` |
| 6 | 字体/资产版本 | `asset_version`、`/_assets/*?__mirador=asset` | 资产 URL 带 `__mirador=asset` 标记与版本号 | 通过 | `assets::tests`、黑盒资产断言 |
| 7 | 旧名残留检查 | `rg -n 'mdview|MDVIEW'`（排除历史/迁移说明/二进制示例） | 活跃代码、测试与现行文档零命中；历史区保留旧名并注明 | 通过 | 其余命中仅为迁移说明、历史区引用与 `docs/preview/binary/real.pdf` 样本 |
| 8 | ADR 对齐检查 | 对照实现检查 `docs/architecture/adr/` 与索引 | 只保留 22 篇与当前实现一致的 ADR；无已删除 ADR 的链接或旧名残留 | 通过 | `node tests/check-doc-links.mjs`；ADR 目录人工核对 |

## 文档与结构改动摘要

- 定位统一为“单文件、离线、零外部请求的只读目录/工作区浏览服务器，Markdown 是一等渲染能力”：重写 `README.md`、`docs/architecture/overview.md`、`docs/README.md`，更新 `AGENTS.md`、`GLOSSARY.md`、`docs/manual/README.md`、`docs/guides/*`、`docs/index.md`、`docs/reference/features.md`。
- 修正过期事实：TLS 现状、Material 3 单一种子色（替换 GitHub/Dracula 与 VS Code 主题说法）、任务列表只读 checkbox、标题 id/锚点、front matter 空块 comrak 1.4 行为、1200px 阅读行、全角标点/U+3000 autolink 裁尾、17 个岛的清单、SourcePage/头部布局（顶栏文件名 + 缝隙面包屑 + 主岛功能区）。
- ADR 审计：首轮逐篇核对 46 篇状态；随后按用户要求将 24 篇已被取代、与当前实现偏离较远、或只是旧版本测量值/阈值快照的 ADR 整体移除（编号不复用；包括大源码分块阈值旧方案、压缩包格式扩展清单、构建体积测量快照、搜索分批数字快照），剩余 22 篇保留并同步清理正文中的旧名、旧 ADR 引用与过期数字（Chromium 111、1200px 阅读行、顶栏/主岛布局、Mirador 命名空间等）；`docs/architecture/adr/README.md` 只列现行决策。
- 删除过期文档/夹具/报告：`docs/prototypes/`（94 文件）、`docs/design/`（2 文件）、`docs/manual/testing-issues-2026-11-07.md`、`tests/fixtures/material-prototype/`、`tests/fixtures/material-unified/`、`tests/fixtures/appearance-presets/`、5 份被取代/原型报告及 `material-unified` 原型证据目录/`gallery.png`，同步更新 `reports/README.md`、`features.md`、`tests/README.md`、`tests/fixtures/README.md` 等引用。
- 更名 `mdview` → `mirador`：Cargo crate/二进制/version 输出、CLI about、启动横幅、页面 title/meta description、配置目录、`MIRADOR_*` 环境变量、`__mirador` 内部查询标记、localStorage key、离线包 `_mirador/` 资产目录、临时文件前缀、Web/资产构建包名、GitHub Actions artifact 名、脚本与测试夹具、全部活跃文档。不做旧名兼容；历史发布说明/归档/CHANGELOG 保留旧名并在 `docs/README.md`/ADR 索引说明。

## 覆盖缺口

- 未重新截取 `docs/manual/images/` 的旧界面截图；手册文本已按当前实现修正，截图内容仍可能显示更名前 UI，后续可单独用视觉巡览更新。
- 历史报告/发布说明/归档中仍保留旧 ADR 编号与更名前的称呼作为历史语境；现行文档与 ADR 索引已不再链接已移除的 ADR。
- 未改 GitHub 远端仓库名、未 push、未创建 PR；Issue 链接在新仓库名生效前依赖 GitHub 的旧仓库重定向。

## 结论

通过。文档定位、ADR 状态与 `mirador` 更名在本地 `docs/reposition-and-rename` 分支一致落地，自动套件全绿；可在用户确认后 push/合并并另行处理 GitHub 远端仓库改名。
