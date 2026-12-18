# 2026-12-18 审计发现修复复测文档

- 关联：审计修复分支 `fix/audit-findings`（无单独 Issue/PR 时以分支与
  [测试报告](../../../docs/testing/reports/browser-report-2026-12-18-audit-fixes.md) 为准）
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-18-audit-fixes.md`](../../../docs/testing/reports/browser-report-2026-12-18-audit-fixes.md)
- 证据：`docs/testing/evidence/2026-12-18/walkthrough/`
- 夹具根：`tests/fixtures/audit-fixes-2026-12-18/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/audit-fixes-2026-12-18 --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`
- 自动化覆盖：`cargo test`（离线编码/转义、压缩包、TLS、token 与重定向、编码边界、渲染 query-only 单测）、
  `bash tests/selftest-rust.sh`、`bash tests/trust-tty.sh`、`node tests/browser-probe.mjs`、
  `node tests/visual-walkthrough.mjs`、`node tests/perf-source.mjs`、`node tests/check-css-baseline.mjs`、
  `node tests/check-doc-links.mjs`

## 复测步骤

1. 操作：打开 `/doc.md`，点击「导出 HTML」→「离线包」，打开 zip 内的 `page.html` 与 `index.html`。
   预期：`page.html`（GBK 源）已转为 UTF-8 且 `<meta charset="utf-8">`，页面中文正常，指回文档的链接可用；
   `a&b.md` 的离线链接为 `a%26b.md.html` 且可打开；导出的单文件 HTML 标题不会被文件名注入脚本。
2. 操作：打开 `/gbk.txt`，查看源码页并点击「复制」。
   预期：复制到剪贴板的是“中文 GBK 文本”而不是乱码；源码页头不再有下载按钮（轻量源码模式除外）。
3. 操作：访问 `/dot-root.tar.gz/`。
   预期：包含 `./` 根目录项的压缩包正常列出 `a.md`，不再返回 400。
4. 操作：访问 `/sub/../?download=zip` 与 `/sub/../?download=zip&prepare=1` 后下载 token 链接。
   预期：zip 条目以根目录名开头，没有 `../` 或绝对路径；token 路径可用。
5. 操作：窗口宽 ≥1280 时切到深色主题，使用浏览器打印预览；另导出单文件 HTML 后在深色下打印预览。
   预期：打印背景为白色、正文为浅色主题深字，不出现白底白字；顶栏背景在屏幕主题下正常有底色。
6. 操作：打开 `/doc.md` 页面，切换窗口从 390px 到 1440px 后滚动正文；打开导航浮层后点击搜索框；
   音视频预览中聚焦关闭/全屏按钮按空格；打开图片预览拖动中按 Esc 后重新打开移动鼠标。
   预期：TOC 高亮仍跟随滚动；搜索框保持焦点；空格激活当前按钮；重新打开后不会自动平移。
7. 操作：打开 `/empty-front-matter.md`，查看页面正文。
   预期：按 comrak 1.4 空 front matter 被消费，正文为空，不再渲染两个分割线。
8. 操作：打开 `/doc.md`，在查找框输入 `İ` 类大小写折叠字符（或由 `filetools` 自动化验证），
   在搜索结果页滚动并追加结果；导出单文件 HTML 时模拟资源请求挂起。
   预期：查找不报 `IndexSizeError`；滚动条 thumb 随内容高度更新；导出超时后按钮恢复可用。

## 已知限制

- 7z 内存上限通过上游 `sevenz-rust2` 0.28 的 `ExtractLimits::max_memory_kb(128 MiB)`、`max_entries` 与 `max_total_size` 限制；升级依赖时需确认这三项限制仍传入。
- 浏览器交互项中的剪贴板权限依赖 `localhost` 安全上下文；手动复测时需允许剪贴板。
- `dot-root.tar.gz` 与 GBK 文件为二进制夹具，避免在 Windows 上用文本模式改写。

## 清理

- 停止临时服务并释放端口 8003；删除浏览器下载的临时 zip/html 文件。
