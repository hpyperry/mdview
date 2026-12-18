# 导出 HTML 图片离线内嵌复测文档

- 关联：Issue [#108](https://github.com/hpyperry/mirador/issues/108) / F-112
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-15-export-html-image-inline.md`](../../../docs/testing/reports/browser-report-2026-12-15-export-html-image-inline.md)
- 夹具根：`tests/fixtures/export-html-image-inline/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-html-image-inline --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`、`/fallback.md`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== export image inline ==` 段（原字节/MIME 保真、GIF/SVG/JPEG/PNG、srcset/picture、data URI 原样、404/外链/超预算回退、后续图片仍内嵌、导出后 file:// 断网可见）；`src/cli.rs` 与 `src/server.rs` 的单测覆盖 `--export-max-bytes` / `--export-max-pages` 与页面 data 属性

## 复测步骤

1. 操作：打开 `/doc.md`，点「导出 HTML」，用浏览器打开下载的 `doc.html`，断网刷新。
   预期：PNG、GIF 动画、SVG 矢量、JPEG 都正常显示；导出 HTML 的 `<img src>` 为
   `data:image/png;base64,...`、`data:image/gif;base64,...`、`data:image/svg+xml;base64,...`、
   `data:image/jpeg;base64,...`，不再是 canvas 统一转出的 `data:image/png`；GIF 仍是
   动画；SVG 解码后仍是 `<svg ...>` 文本；原图字节与下载的原文件一致。
2. 操作：检查裸 HTML 的 `srcset` 和 `<picture><source srcset>`。
   预期：候选 URL 全部改成对应 MIME 的 data URI，描述符 `1x/2x` 保留；data URI
   图片保持原始字符串不变。
3. 操作：打开 `/fallback.md` 导出；确认缺失图片、外链图片、超大响应仍以绝对 URL
   出现在导出 HTML 中，超大图片后的正常图片仍内嵌为 data URI，导出没有失败。
4. 操作：启动时加 `--export-max-bytes 1K --export-max-pages 3`，打开文档页检查
   `#export-html` 按钮。
   预期：按钮带 `data-export-max-bytes="1024"` 与 `data-export-max-pages="3"`；预算内的
   小图内嵌，超出剩余预算的图片保留绝对 URL。`0` 表示不限制（与 `--max-preview` 一致）。
5. 操作：分别复用深色与经典预设导出 `/doc.md`。
   预期：图片仍全部内嵌，配色跟随当前外观；`file://` 断网打开不请求原服务器图片。

## 已知限制

- 外链图片受浏览器 CORS 与 mirador 页面 Strict CSP（`connect-src 'self'`）限制：默认
  安全级别下外部 fetch 会被 CSP 拦截并保留绝对 URL；放宽到无 CSP 且外链允许 CORS
  时才可能内嵌。
- 预算按最终 data URI 字符数计入，上限来自 `--export-max-bytes`（默认 50 MB，0 不限制）；
  PNG/PDF 导出不经过本预算，PNG 仍使用 canvas 路径。
- 超大图片/超预算图片降级为绝对 URL 时导出不会提示失败；离线打开这些图片仍不可用。

## 清理

- 停止临时服务，释放端口（8003）。
- 夹具目录没有生成物；构建产物按
  [构建卫生](../../../docs/guides/build-hygiene.md) 清理 `target/`。
