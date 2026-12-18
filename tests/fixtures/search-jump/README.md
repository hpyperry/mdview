# 搜索结果跳转定位复测

- 关联：F-40；报告
  [`browser-report-2026-12-08-search-jump.md`](../../../docs/testing/reports/browser-report-2026-12-08-search-jump.md)
- 夹具根：本目录（README-only，复用仓库根）
- 启动：

```bash
cargo build --release
./target/release/mirador --root . --trust --port 8004 --port-tries 0
```

## 复测步骤

1. 打开 `http://127.0.0.1:8004/search?__mirador=search&q=minimap`。
2. 点击 `AGENTS.md` 的第 182 行结果（`#L182`）。
   预期：页面滚到“岛屿边界”所在块，块顶部停在 sticky 页头下方约 8px，
   高亮框完整可见，不会钻到页头下面，也不会多留几十像素空白。
3. 在结果里点一个页面中段的 Markdown 内容行（例如 `第 60 段`）。
   预期：同样停在页头下方，不因页面上方代码块后插入语言条而向下偏移。
4. 滚动页面后再点另一条结果。预期：仍然重新定位，不沿用上次的滚动位置。
5. 切到 900px 以下窗口。预期：回退到普通文档滚动，目标仍可见。
