# 超大文件轻量源码复测文档

- 关联：PR #133 / F-05 / F-122 / [ADR 0044](../../../docs/architecture/adr/0044-oversized-preview-lite-source.md)
- 关联测试报告：[test-report-2026-12-17-large-file-lite.md](../../../docs/testing/reports/test-report-2026-12-17-large-file-lite.md)
- 夹具根：`tests/fixtures/large-file-lite/`（可直接作为 `--root`，本目录 big.* 文件各约 1.5 MiB，配合 `--max-preview 1M` 进入轻量模式）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/large-file-lite --trust --max-preview 1M --port 8003 --port-tries 0
```

- 入口：`/`、`/big.md`、`/big.rs`、`/big.txt`、`/big.html`、`/big.html?raw=1`、`/pixel.png`
- 自动化覆盖：`cargo test --lib max_preview_uses_lightweight_source`、`bash tests/selftest-rust.sh` 的 `== max-preview server ==` 段

## 复测步骤

1. 操作：打开 `/`，点击 `big.md`。
   预期：直接进入源码页，不渲染 Markdown，不弹出下载；顶部出现轻量模式提示；
   页面不加载 `highlight.js`/`highlight.css`，没有 minimap、页内查找按钮和 `#L` 行锚点；
   行号仍显示，源码全文可读。
2. 操作：点击 `big.rs` 与 `big.txt`。
   预期：同样进入轻量源码页，关闭语法高亮、缩略图、页内搜索和行锚点，保留复制与下载。
3. 操作：点击 `big.html`，再点源码入口或访问 `/big.html?raw=1`。
   预期：`big.html` 正常渲染 HTML 原文（无 mirador 外壳）；源码页进入轻量模式，并保留“预览”入口。
4. 操作：查看 `big.md`、`big.rs` 的下载按钮或访问 `?download=1`；打开 `pixel.png`。
   预期：显式下载仍返回附件；图片仍内联，目录行仍可打开媒体预览岛。
5. 操作：在 `--max-preview 0` 下打开同一组文件。
   预期：禁用轻量模式，`big.md` 正常渲染，源码页恢复语法高亮、缩略图、页内搜索和行锚点。

## 已知限制

- 轻量模式仍输出完整文件内容，不做服务端截断；超大单行文件仍可能占用较多布局时间。
- 搜索仍跳过超过 `--max-preview` 的正文文件。
- 媒体（图片/音视频）不受 `--max-preview` 限制，不属于轻量源码模式。

## 清理

- 停止临时服务，释放 8003 端口；删除临时生成的导出文件。
