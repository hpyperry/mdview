# 导出 HTML 裁剪未使用 CSS 复测文档

- 关联：Issue [#106](https://github.com/hpyperry/mirador/issues/106) / F-104
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-15-export-html-css-prune.md`](../../../docs/testing/reports/browser-report-2026-12-15-export-html-css-prune.md)
- 证据：[`docs/testing/evidence/2026-12-15/`](../../../docs/testing/evidence/2026-12-15/)
- 夹具根：复用 `tests/fixtures/export-artifact/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-artifact --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== export ==` 段新增导出 CSS 断言（不含外壳规则、只留当前主题与预设色板、保留主题变量和代码高亮）；既有 `导出 HTML …` 断言保持通过

## 复测步骤

1. 操作：打开 `/doc.md`，在浅色 Xcode 外观下点「导出 HTML」，用浏览器打开下载的 `doc.html`。
   预期：标题、代码高亮、表格、引用、列表、图片排版与预览一致；查看源码中的 `<style>`，不含 `.topbar {`、`.toc-island {`、`.dir-row {`、`.nav-panel {`、`.source-chunk {`、`.minimap {`、`.export-progress {` 等外壳规则，不含 `html[data-theme="dark"]` 与 `html[data-style="classic"]` 色板块；正文样式、`:root` 与当前浅色变量仍在。
2. 操作：切到深色主题后再次导出 HTML 并打开。
   预期：页面底色 `#262628`、正文与代码高亮保持深色；`<style>` 含 `html[data-theme="dark"]` 色板块，不含 `html[data-theme="light"]` 与 `html[data-style="classic"]`。
3. 操作：切到经典预设（浅色）后导出 HTML 并打开。
   预期：配色与经典预设预览一致；`<style>` 含 `html[data-style="classic"]`，不含 `html[data-theme="dark"]`。
4. 操作：打开导出的 HTML，断网刷新并缩窄窗口。
   预期：无需外部请求；窄屏下正文排版仍跟随响应式规则，页面可正常滚动。

## 已知限制

- PNG 导出仍走 `collectCss()` 的全量样式，仅影响临时 SVG 序列化，不改变最终 PNG 文件。
- 导出 HTML 固定为导出时的外观与主题，文件打开后不随系统 `prefers-color-scheme` 切换。

## 清理

- 停止临时服务并释放端口（8003）。
- 夹具目录没有生成物；如需清理构建产物，按
  [构建卫生](../../../docs/guides/build-hygiene.md) 处理 `target/`。
