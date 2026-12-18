# highlight.js 延迟就绪与高亮竞态 测试报告（2026-12-09）

- 关联：Issue #92 / PR #93 / F-30 / F-109 / F-101
- 夹具：[`highlight-readiness`](../../../tests/fixtures/highlight-readiness/README.md)
- 类型：test（浏览器行为，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/highlight-readiness` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.58（headless） |
| 被测根 | 浏览器探针临时根；源码入口 `/page.md`、`/page.md?raw=1` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 104 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=479 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增断言：

- `highlight.js 延迟加载后代码块仍着色`：CDP `Fetch` 把 `/_assets/highlight.js`
  延迟 700ms，`/page.md` 仍出现 `pre code.hljs span`。
- `highlight.js 延迟加载后源码仍着色`：同样延迟下，`/page.md?raw=1` 仍出现
  `.source .code code.hljs span`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-30 / F-109 | 代码块延迟高亮 | 延迟 `highlight.js` 700ms 后打开 `/page.md` | 高亮包到达后自动补色，无需刷新 | 通过 | `pre code.hljs span > 0` |
| F-30 / F-109 | 源码延迟高亮 | 延迟 `highlight.js` 700ms 后打开 `/page.md?raw=1` | `code` 带 `hljs`，语法 span 出现 | 通过 | `.source .code code.hljs span > 0`（README 手工复测 49 个 span） |

修复前手工复现：README 源码页在延迟 900ms 时是
`class="language-markdown"`、`spans=0`；修复后为 `class="language-markdown hljs"`、
`spans=49`。

## 根因

- `source.ts` 的 `ensureHighlight` / `highlightChunk` 在 `window.hljs` 未就绪时仍写
  `highlightReady=1`，之后永久跳过；`mountSource` 的小文件路径也直接返回。
- 3.0.3 起 `app.js` 先于 `highlight.js` 执行，慢机器/慢网络下岛屿启动时高亮包尚未
  执行，竞态从“很少见”变成可复现。
- `code.tsx` 已在 3.0.3 用 `whenHljsReady` 兜底；本次把源码路径补齐，并让未就绪时
  不写完成标记，`load` 后重新扫描可见块。

## 覆盖缺口

- 未在真实低端 CPU 上做 CPU 降速，只验证脚本到达延迟。
- 大源码 Worker 3 秒超时回落纯文本是既有策略，未改变。
- 已发布的 3.0.3 artifact 仍含此问题，需要下一个补丁版本。

## 结论

延迟 700ms 下代码块与源码都能补高亮，浏览器探针 479 项全过，可以进入补丁发布流程。
