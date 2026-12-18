# 完整离线包导出复测文档

- 关联：Issue [#111](https://github.com/hpyperry/mirador/issues/111) / F-115 / F-104 / F-114
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-15-export-offline-package.md`](../../../docs/testing/reports/browser-report-2026-12-15-export-offline-package.md)
- 证据：[`docs/testing/evidence/2026-12-15/`](../../../docs/testing/evidence/2026-12-15/)
- 夹具根：复用 `tests/fixtures/export-html-linked-docs/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-html-linked-docs --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== export ==` 段新增「导出离线包下载 zip / 文件名」断言；`src/server.rs` 的 `offline_package_builds_zip_and_requires_trust` 覆盖 zip 条目、Markdown/HTML 改写、未信任/safe 拒绝；人工解压 file:// 打开入口/内嵌 Markdown/HTML 页面

## 复测步骤

1. 操作：打开 `/doc.md`，点「导出 HTML」→「离线包」，等待下载 `doc.zip`；解压到任意目录。
   预期：包含 `index.html`（根文档入口）、`a.md.html`、`b.html`、`c.html`、图片/CSS/JS/字体/媒体原文件与 `_mirador/offline.css`、`_mirador/highlight.min.js`；不包含无关目录、隐藏文件或 `.git`；资源按原始字节复制，不是 data URI。
2. 操作：断网 `file://` 直接打开 `index.html`，点击「A 文档」「B HTML」。
   预期：Markdown 页排版、代码高亮与复制按钮正常，图片与链接使用包内相对路径；HTML 页保留原始 head 脚本、CSS `@import`/`url()`、图片、音频/视频原文件；链接可跳转到其他生成页或原始 HTML 页。
3. 操作：检查条目大小与 `prepare=1` JSON。
   预期：返回 `token`、`name`、`size`、`files`；实际 zip 大小与 `size` 一致；超过 1 GiB 时浏览器弹确认后再下载，不设硬上限。
4. 操作：用 `--untrusted` 启动，打开 `/doc.md` 经一次性令牌进入后点「导出 HTML」→「离线包」；再试 `--safe`（离线选项禁用）。
   预期：未信任根只打包当前文档及其直接静态资源，不跟随链接文档；`--safe` 返回 403 不提供打包；token 一次性下载后失效，临时 zip 清理。
5. 操作：离线包内打开 `a.md.html` 的代码块点复制，点击 `b.html` 里的链接。
   预期：复制按钮状态正常；相对链接与资源均在包内可用。

## 已知限制

- 只打包当前文档可达集合同源文件；JS 运行时动态请求、ES module 相对 import、Worker 不保证离线可用。
- 包为原始文件 zip（压缩方式 Stored），大媒体体积接近源文件总大小；不设硬上限但 >1 GiB 需确认。
- 生成 Markdown 页使用共享 `_mirador/offline.css` 与 `highlight.min.js`，不依赖 mirador 服务。

## 清理

- 停止临时服务，释放端口（8003）；解压目录可删除。
