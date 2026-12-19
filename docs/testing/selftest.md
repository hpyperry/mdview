# SELFTEST —— 自动验收记录

最近一次本地全量验收结果。测试方法和模块夹具说明见 [`agent-guide.md`](agent-guide.md)、[`../../tests/README.md`](../../tests/README.md) 与 [`../../tests/fixtures/README.md`](../../tests/fixtures/README.md)。

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-19 |
| 分支 | `feat/sticky-directory-header` |
| 平台 | macOS arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159（headless） |

## 命令与结果

```bash
npm --prefix web run typecheck
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test
node tests/check-doc-links.mjs
node tests/check-css-baseline.mjs
node tests/check-js-baseline.mjs
node tests/run-feature.mjs
bash tests/trust-tty.sh
node tests/perf-source.mjs
bash tests/smoke-artifact.sh target/release/mirador
```

- `cargo test`：140 单元 + 138 渲染兼容 + 32 golden 通过。
- 模块 feature 测试：13 个模块，179 项断言通过（`markdown` 13、`directory` 22、`search` 11、`source` 16、`encoding` 9、`layout` 15、`navigation` 15、`html` 20、`archives` 19、`media` 9、`export` 10、`security` 17、`baseline` 3）。
- 文档链接、CSS/JS 基线、TTY Trust、源码页性能 4 项预算、artifact 冒烟 7 项通过。
- 全量命令：`bash tests/run-all.sh` → `ALL LOCAL CHECKS PASSED`。

## 说明

- 模块级测试的夹具与断言以 `tests/fixtures/README.md` 与各模块 README 为准；旧日期报告和旧合并探针已移除。
- `visual-walkthrough.mjs` 与 `baseline-probe.mjs --profile=109|105` 属于可选/诊断验证，按需单独运行。
