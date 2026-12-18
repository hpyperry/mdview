# 导出 HTML 原始内容行为与代码复制按钮复测文档

- 关联：Issue [#109](https://github.com/hpyperry/mirador/issues/109) / F-113 / F-104
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-15-export-html-raw-copy.md`](../../../docs/testing/reports/browser-report-2026-12-15-export-html-raw-copy.md)
- 夹具根：`tests/fixtures/export-html-raw-behavior/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-html-raw-behavior --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== export raw behavior ==` 段（原文脚本/事件属性/iframe/form/javascript 链接保留、导出器唯一白名单脚本、复制按钮剪贴板/回退/失败与恢复、无 JS 隐藏复制按钮与正文可读、打印隐藏代码栏）；`src/server.rs` 既有导出按钮断言

## 复测步骤

1. 操作：打开 `/doc.md`，确认预览页里裸 HTML `<script>` 不执行（`window.__miradorRawScript` 为
   `undefined`，由 mirador CSP 拦截）；点「导出 HTML」，把下载的 `doc.html` 用浏览器打开
   （`file://`，不需要 mirador 服务）。
   预期：原始 `<script>` 执行，控制台/页面可读到 `window.__miradorRawScript === 'raw-ok'`；
   `#raw-onclick` 的 `onclick` 属性保留且点击后 `data-clicked="yes"`；`#raw-frame`、
   `#raw-form`、`href="javascript:void(0)"` 都未被剥离。
2. 操作：检查导出 HTML 源码里的 `<script>`。
   预期：除了原文里的 `<script>`，只有导出器追加的一段白名单内联脚本，没有外链
   `script src`；`<html>` 初始带 `no-export-js`，脚本执行后移除。
3. 操作：点击 Python/JavaScript 代码块的「复制」按钮。
   预期：剪贴板得到 `<code>` 原始文本（不含语言标签与按钮文字），按钮文字短暂变为
   「已复制」约 1.2 秒后恢复「复制」；模拟剪贴板拒绝时走 textarea + execCommand 回退；
   回退也失败时显示「复制失败」。
4. 操作：禁用 JavaScript 打开导出的 `doc.html`。
   预期：正文与代码块仍可阅读，复制按钮 `display:none`（由 `html.no-export-js .copy-btn`
   规则隐藏）；跨页/脚本行为不要求。
5. 操作：切换深色主题与经典预设导出，并查看浏览器打印预览。
   预期：复制按钮/代码栏样式跟随当前主题；打印时 `.code-bar` 隐藏（F-57/F-95 回归）。
6. 操作：导出后检查字体/颜色/布局与预览一致（正文样式、主题变量、代码高亮仍保留）。
   预期：样式与 F-104 裁剪规则一致，无同源服务器请求（原文显式外链除外）。

## 已知限制

- 导出文件脱离 mirador 的 Trust/CSP，原文脚本与事件属性按原 HTML 行为执行，打开来源不明的
  导出 HTML 需自行确认内容可信；mirador 服务端页面的 CSP/Trust 不变。
- 导出器只补 Markdown 代码块的复制按钮；独立 HTML 页面不注入复制 UI（F-114 起同样不注入）。
- 无 JS 时复制不可用，仅保证根正文可读。

## 清理

- 停止临时服务，释放端口（8003）。
- 夹具目录没有生成物；构建产物按
  [构建卫生](../../../docs/guides/build-hygiene.md) 清理 `target/`。
