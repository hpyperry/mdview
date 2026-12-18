# 移动端顶栏提示浮层复测

关联：F-100；报告
[`browser-report-2026-12-08-audit-mobile-and-doc-width.md`](../../../docs/testing/reports/browser-report-2026-12-08-audit-mobile-and-doc-width.md)。

本夹具是 README-only：直接使用仓库根启动即可。

```bash
./target/release/mirador --root . --trust --port 8618
```

1. 打开 `http://127.0.0.1:8618/`，把窗口调到 390px。
2. 鼠标移到右上角外观按钮（或键盘 Tab 聚焦），提示浮层“Xcode · 跟随系统”
   应整体落在视口内，右边不超出屏幕。
3. 同一窗口里横向滚动页面，页面不应出现横向滚动条；`document.documentElement
   .scrollWidth` 应等于视口宽度。
4. 对 `/AGENTS.md`、`/AGENTS.md?raw=1` 重复第 2–3 步，结果一致。
