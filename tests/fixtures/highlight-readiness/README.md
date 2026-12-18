# highlight.js 延迟就绪复测

- 关联：Issue #92 / PR #93 / F-30 / F-109 / F-101
- 关联测试报告：`docs/testing/reports/test-report-2026-12-09-highlight-readiness.md`
- 证据：报告内命令输出与断言名（非可视化改动）
- 夹具根：无新增静态夹具；使用浏览器探针生成的临时根
- 入口：`/page.md`、`/page.md?raw=1`

## 复测步骤

1. 跑 `node tests/browser-probe.mjs`，确认包含两项延迟高亮断言：
   `highlight.js 延迟加载后代码块仍着色`、`highlight.js 延迟加载后源码仍着色`。
   探针会通过 CDP `Fetch` 把 `/_assets/highlight.js` 延迟 700ms，模拟慢机器上
   `app.js` 先启动、高亮包后到达的情况。
   预期：代码块与 Markdown 源码都出现 `hljs` 类和语法 `span`，控制台无 island 错误。

2. 手工复现可使用任意含代码围栏的 Markdown 文件：
   - 启动 `./target/release/mirador --root <含 md 的目录> --trust --port 8003 --port-tries 0`；
   - DevTools Network 里把 `/_assets/highlight.js` 限速到 Slow 3G 或加 700ms 延迟；
   - 打开 `/page.md` 与 `/page.md?raw=1`。
   预期：等脚本到达后自动补高亮，不需要刷新。

## 已知限制

- 只验证网络/脚本到达延迟，没有在真实低端 CPU 上做 CPU 降速。
- 超大代码块的 Worker 3 秒超时回落纯文本是既有策略，不在本次修复范围。
