# 目录表头排序与文件夹时间显示 测试报告（2026-12-16）

- 关联：Issue #123 / PR #124 / Issue #128 / PR #129 / F-118
- 夹具：`tests/fixtures/dir-sort/README.md`
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-16 |
| 分支 / commit | `feat/directory-header-sort` @ 未提交工作区 |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.60 |
| 被测根 | `tests/fixtures/dir-sort/root`（`target/release/mirador --root ... --trust --port 8306`） |
| 端口 | 8311（截图临时服务） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 113 lib + 137 render_compat + 32 golden 通过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=321 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=558 FAIL=0 |
| 类型 / 静态检查 | `npm --prefix web run typecheck`、`cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings` | 通过 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | 通过 |

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-118 | 表头、文件夹时间 | 打开 `/` | 顶部显示名称 / 大小 / 修改时间 / 操作四列；文件夹行显示 `—` 大小与修改时间；列与目录行右对齐 | 通过 | `../evidence/2026-12-16/dir-header-sort-default.png` |
| F-118 | 按时间排序 | 点击“修改时间”两次 | 升序时间 `beta-folder`、`alpha-folder`、`b-large.txt`、`a-small.txt`、`c-medium.txt`，再点切到降序；箭头与 `aria-sort` 同步，文件夹始终在前 | 通过 | `../evidence/2026-12-16/dir-header-sort-time-asc.png` |
| F-118 | 按大小排序 | 点击“大小”两次 | 升序 `a-small.txt`、`c-medium.txt`、`b-large.txt`，再点切到降序；文件夹按名称排并保持在前 | 通过 | `../evidence/2026-12-16/dir-header-sort-size-asc.png` |
| F-118 | 名称排序复位 | 点击“名称” | 恢复名称升序，其他列箭头与 `aria-sort` 清空 | 通过 | 浏览器探针断言 |
| F-118 | 窄屏 | 390px 打开 `/` | 表头只保留名称列，大小/时间列与目录行一致隐藏，无横向溢出 | 通过 | 浏览器探针断言 |
| F-118 | 无 JS / 空目录 | 禁用 JS 或打开空目录 | 表头文字仍可读且无排序箭头/可点击样式；空目录不渲染表头 | 通过 | 服务端单测、浏览器探针/CSS 规则 |

## 2026-12-16 补充：#128 默认不选中表头

- 默认行顺序仍为文件夹在前 + 名称升序，但三列表头均为 `aria-sort="none"`，无强调色、无箭头；默认截图已更新为 `../evidence/2026-12-16/dir-header-sort-default.png`。
- 默认未选中时首次点击“名称”直接切到名称倒序（↓），再次点击回升序（↑），第三次再降序；大小/时间仍首次升序；其他列活跃时点击“名称”首次升序。
- 无 JS 场景下三列表头保持 `aria-sort="none"`、无箭头且按钮禁用，行顺序保持名称升序。
- 自动套件：`cargo test` 115 lib + 137 render_compat + 32 golden；黑盒 HTTP PASS=321；浏览器探针 PASS=570；typecheck/fmt/clippy/CSS 基线/文档链接通过。

## 发现

- 通过项：表头列宽与现有目录行五列网格共用同一模板，文件夹行补齐大小占位与时间列。
- 通过项：排序仅重排 `.dir-list` 内的行节点，表头保持在首位，目录行返回定位与操作菜单不受影响。
- 已知限制：排序状态仅当前页面生效，不跨目录或刷新持久化。

## 覆盖缺口

- 未验证真实触屏设备上的表头点击；桌面与 390px 视口由 headless Chrome 覆盖。
- 压缩包内目录的修改时间沿用解压后的文件系统时间，不是归档条目原始时间。

## 结论

- 通过；可作为 F-118 验收依据，自动套件全绿。
