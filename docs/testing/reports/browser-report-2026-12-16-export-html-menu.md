# 导出 HTML 选择菜单与离线包中文链接修复 测试报告（2026-12-16）

- 关联：Issue #125 / PR #127 / F-119
- 夹具：`tests/fixtures/export-html-menu/README.md`
- 类型：browser（含 Rust 单测、服务端断言）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-16 |
| 分支 / commit | `feat/export-html-chooser` @ 未提交工作区 |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.60 |
| 被测根 | `tests/fixtures/export-html-menu/root`（`target/release/mirador --root ... --trust --port 8307`） |
| 端口 | 8321（截图临时服务） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 115 lib + 137 render_compat + 32 golden 通过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=321 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=564 FAIL=0 |
| 类型 / 静态检查 | `npm --prefix web run typecheck`、`cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings`、`node tests/check-css-baseline.mjs` | 通过 |

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-119 | 下拉选项 | 打开 `/doc.md`，点击工具栏「导出 HTML」 | 弹出「单文件 HTML」「离线包」两项菜单；菜单在视口内；工具栏只剩 3 个导出按钮 | 通过 | `../evidence/2026-12-16/export-html-menu.png` |
| F-119 | 菜单交互 | Esc / 点击外部 / 方向键 | Esc 收起并归还焦点；点击外部收起；首项自动聚焦，上下键在两选项间切换 | 通过 | 浏览器探针断言 |
| F-119 | 单文件 HTML | 菜单选「单文件 HTML」 | 下载 `.html`，内嵌样式、图片、链接文档与复制按钮；浅色/深色/原始行为回归通过 | 通过 | 浏览器探针断言 |
| F-119 | 离线包 | 菜单选「离线包」 | prepare 返回 token，下载 zip 200/PK；含入口 HTML、`_mirador/offline.css`、`highlight.min.js` 与可达资源 | 通过 | 浏览器探针、服务端单测 |
| F-119 | 中文链接回归 | 导出含 `` `[说明](目录/标.md)` `` 的文档；启动线上仓库根点离线包 | 不再 panic 或返回「无法生成离线包」；离线包包含 `目录/标.md.html` 且入口链接改写为相对路径 | 通过 | `offline::tests`、`offline_package_builds_zip_and_requires_trust`；仓库根 `README.md` prepare 返回 395 文件并下载成功 |
| F-119 | 安全模式 | `--safe` 打开文档并展开菜单 | 离线包选项禁用并显示“当前模式下不可用”；服务端仍返回 403 | 通过 | 服务端单测（`data-export-offline-disabled`）与前端禁用分支 |

## 发现

- 离线包失败根因：`src/offline.rs` 的 `extract_markdown_refs` 按字节扫描 Markdown 链接目标，却把 UTF-8 续字节转成 `char` 做 `is_whitespace()` 判断（如 `标` 的 `0xA0` 变成 `U+00A0`），随后在字符中间切片 `text[start..cursor]` 导致 panic；`spawn_blocking` 得到 JoinError，接口统一返回 500「无法生成离线包，请稍后重试」。
- 修复：链接扫描改为按 `chars().next()` 前进并累加 `len_utf8()`，保证切片始终落在字符边界；补充中文链接提取与中文文档打包单测、服务端离线包中文目标回归、浏览器菜单/离线包断言。
- 入口调整：「导出 HTML」改为菜单入口，原独立「导出离线包」按钮移除，离线 URL/open token 数据挂到「导出 HTML」按钮；安全模式禁用离线选项。

## 覆盖缺口

- 未测超多文件（数万）离线包的真实 UI 等待体验；沿用既有 `>1 GiB` 确认逻辑。
- 离线包内动态 JS 请求、ES module 相对 import、Worker 仍不保证离线。

## 结论

- 通过；F-119 与 F-115 回归全部通过，可交付。
