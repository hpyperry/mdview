# 单列正文宽度与宽表格复测

关联：F-110；报告
[`browser-report-2026-12-08-audit-mobile-and-doc-width.md`](../../../docs/testing/reports/browser-report-2026-12-08-audit-mobile-and-doc-width.md)。

夹具根：`tests/fixtures/doc-width-table/root`

```bash
./target/release/mirador --root tests/fixtures/doc-width-table/root --trust --port 8619
```

打开 `http://127.0.0.1:8619/wide.md`。

1. 把窗口宽度调到 390px（或 320px）。正文左右留白应基本对称，不再出现
   “左边贴边、右边空一大条”的情况；段落应铺满主岛可用宽度。
2. 页面里的宽表格应能在正文列内左右滑动：先看到左侧两列，向右滑动能看到
   “说明”列末尾的完整文字；主岛不会把表格直接裁掉。
3. 把窗口拉到 900px、1000px 复查同样的左右留白；正文仍铺满单列主岛。
4. 把窗口拉到 1280px 以上，正文回到居中、最大 1200px 阅读行，表格恢复
   桌面宽度。探针会同时检查这些宽度。
