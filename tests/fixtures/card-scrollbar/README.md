# 主岛自定义滚动条复测

- 关联：F-111；报告
  [`browser-report-2026-12-08-card-scrollbar.md`](../../../docs/testing/reports/browser-report-2026-12-08-card-scrollbar.md)
- 夹具根：本目录（README-only，复用仓库根）
- 启动：

```bash
cargo build --release
./target/release/mirador --root . --trust --port 8004 --port-tries 0
```

## 复测步骤

1. 打开 `http://127.0.0.1:8004/AGENTS.md`，窗口宽度 ≥901px。
   预期：主岛右侧没有原生滚动条；静止时不显示任何滚动条。
2. 向下滚动正文。预期：主岛右边缘出现 10px 宽的浅色滑块，从页头下边缘开始，
   不覆盖页头工具栏；停止滚动约 900ms 后淡出。
3. 把鼠标移到主岛最右侧 10px 区域。预期：滚动条出现，可按住上下拖动；
   在滚动条上滚轮也能滚正文。
4. 打开 `http://127.0.0.1:8004/tests/fixtures/` 和
   `http://127.0.0.1:8004/search?__mirador=search&q=minimap`。
   预期：目录页、搜索页同样使用右侧自定义滚动条，默认隐藏；这两页的页头
   会随内容滚走，轨道从主岛顶部开始。
5. 打开 `http://127.0.0.1:8004/AGENTS.md?raw=1`。
   预期：源码页仍由缩略图岛管理滚动条，与 Markdown 页的轨道外观一致。
6. 禁用 JavaScript 后重开 Markdown 页。预期：回退到原生滚动条，页面仍可滚动。
7. 把窗口收窄到 900px 以下。预期：不显示主岛自定义轨道，回到普通文档滚动。
