# 2026-12-18 审计发现修复测试报告（2026-12-18）

- 关联：分支 `fix/audit-findings` / 审计发现清单（无单独 Issue/PR 时以此报告与分支为准）
- 夹具：[`tests/fixtures/audit-fixes-2026-12-18/README.md`](../../../tests/fixtures/audit-fixes-2026-12-18/README.md)
- 类型：browser（含后端/安全修复）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-18 |
| 分支 / commit | `fix/audit-findings` @ 未提交工作区 |
| 平台 | macOS arm64 |
| Rust / Node | rustc 1.96.0 / Node 22 |
| 浏览器 | Google Chrome 159.0.8154.108（headless） |
| 被测根 | `tests/fixtures/audit-fixes-2026-12-18/`，`target/release/mirador --trust` |
| 端口 | 8003 / 8004（第二 origin，自动） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test --locked` | **138 passed**（lib）/ **138 passed**（render_compat）/ golden 通过 |
| 静态检查 | `cargo fmt --all -- --check`、`cargo clippy --all-targets --locked -- -D warnings` | 通过 |
| Web 类型 | `npm --prefix web run typecheck` | 通过 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | 通过（含深色屏幕/打印分离） |
| 文档链接 | `node tests/check-doc-links.mjs` | 通过（修复后 882 checked） |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | **PASS=361 FAIL=0** |
| TTY 信任 | `bash tests/trust-tty.sh` | **PASS=10 FAIL=0** |
| 浏览器探针 | `node tests/browser-probe.mjs` | **PASS=619 FAIL=0** |
| 视觉巡览 | `node tests/visual-walkthrough.mjs` | **34/34 通过** |
| 源码页性能 | `node tests/perf-source.mjs` | **4 项预算通过**（100 KB 216 ms、1 MB 123 ms、10 MB 154 ms、1 MB Rust 185 ms） |

关键新增单测：`encoding` 64 KiB UTF-8 边界与 ADR 0019、`trust` 非 TTY 不持久化、`render_compat` 仅查询串相对链接、`archive` `./` tar 根目录项 / 7z 4 GiB 字典拒绝、`offline` GBK HTML 解码 + 实体/文件名转义 + `#`/`&` 路径编码、`server` 目录 zip 规范化前缀 / HTML 子资源不绕过第二 origin / 重定向无双斜杠 / 日志脱敏 / open 与 zip token 配额 / TLS 空闲连接不阻塞 / 源码页 charset 与下载按钮策略 / `&amp;` 文件名 href 转义。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| 审计-1 | 深色打印与顶栏背景 | 视觉巡览 print-doc + 浏览器探针打印断言 | 打印白底浅色正文；顶栏使用已定义 `--topbar-bg` | 通过 | `../evidence/2026-12-18/walkthrough/34-print-doc.png` |
| 审计-2 | 离线包 GBK HTML / 标题转义 | 打开 `/doc.md` 导出离线包检查 `page.html`、`index.html`；单测 `build_zip_decodes_gbk_html_and_escapes_titles` | GBK 解码为 UTF-8 且 meta 更新；链接可达；标题转义 | 通过 | `cargo test --locked offline::tests` |
| 审计-3 | 复制编码与源码页下载策略 | `/doc.md`、`/gbk.txt` 源码页复制编码属性；黑盒 `源码页无下载入口`、`轻量源码页保留下载入口` | 复制按检测编码解码；普通源码页无下载按钮、轻量模式保留 | 通过 | `cargo test --locked`、`bash tests/selftest-rust.sh` |
| 审计-4 | 压缩包 `./` 与 7z 字典上限 | `/dot-root.tar.gz/`；单测 `tar_archive_with_dot_root_entry_extracts`、`sevenz_high_dictionary_is_rejected_before_decode` | 正常列出条目；4 GiB 字典小包被拒绝 | 通过 | `cargo test --locked archive::tests` |
| 审计-5 | 目录 zip 前缀与归档子目录 | `/sub/../?download=zip`、`/sample.zip/docs/`；单测对应断言 | 无 `../` 条目；包内目录无 `?download=zip` | 通过 | `cargo test --locked server::tests` |
| 审计-6 | HTML 子资源与 TLS | 未信任 HTML `Sec-Fetch-Dest: empty/script` 仍 302；空闲 TCP 不阻塞明文 308；单测 | 不绕过第二 origin；TLS accept 不串行阻塞 | 通过 | `cargo test --locked server::tests` |
| 审计-7 | 前端交互 | 视觉巡览全页 + 浏览器探针媒体/查找/导出/打印 | 目录/源码/导出/媒体关键路径无回归；视觉 34/34 | 通过 | `../evidence/2026-12-18/walkthrough/index.html` |

## 发现

- 全部自动套件通过。视觉巡览旧的「目录行更多菜单」步骤因 `!el?.hidden` 在元素缺失时恒真而掩盖了 demo.html 行只有两个槽位、无更多菜单的事实；已改为验证真实存在的文件行源码入口并加严格存在性断言。
- `check-doc-links` 现可检查尖括号空格链接（`docs/guides/install.md` 已纳入）。
- 依赖更新：`sevenz-rust2` 0.21.6 -> 0.28.0（改用上游 `ExtractLimits`，删除本地 `vendor` 补丁）、`lzma-rust2` 0.22 -> 0.26.1、`rand` 0.9 -> 0.10.5、`toml` 0.8 -> 1.2.3、`tower-http` 0.6 -> 0.7.1、`walkdir` 2 -> 3.1.1，并通过 `cargo update` 更新其余兼容范围内的传递依赖；`comrak` 0.56.0 -> 1.4.0（适配 3 处 formatter API，更新 empty front matter 的 golden、render_compat、ADR 0040 与 AGENTS；1.4 含二次时间解析修复）。

## 覆盖缺口

- 浏览器探针已新增审计回归段：GBK/UTF-16 复制解码、查找 `İ`、导航搜索框焦点、跨 900px TOC、滚动条内容增高、导出 body 超时恢复、音视频工具栏按钮空格激活、深色打印与导出色板作用域、顶栏背景 token。
- `comrak` 0.56 -> 1.4.0 的唯一测试可见语义变化是空 front matter `---\n---` 被消费为空输出；已同步 golden、render_compat、ADR 0040 与 AGENTS，并回归全部套件。
- 未在 Windows/旧版 Chromium 88 实机复测；CI 已补跑 CSS 基线、文档链接与视觉巡览。

## 结论

- 审计列出的高危问题与成立的中危问题已修复，现有三端自动套件全绿；可进入 PR 评审（按仓库流程补 Issue/PR 关联）。
