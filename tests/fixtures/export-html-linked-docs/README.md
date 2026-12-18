# 单文件 HTML 链接文档递归内嵌复测文档

- 关联：Issue [#110](https://github.com/hpyperry/mirador/issues/110) / F-114 / F-104
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-15-export-html-linked-docs.md`](../../../docs/testing/reports/browser-report-2026-12-15-export-html-linked-docs.md)
- 夹具根：`tests/fixtures/export-html-linked-docs/`（可直接作为 `--root`）
- 启动（已信任根）：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-html-linked-docs --trust --port 8003 --port-tries 0
```

- 入口：`/doc.md`
- 夹具结构：`doc.md` 链接 `a.md`、`b.html`、`c.html`、缺失的 `missing.md` 与外链；
  `a.md` 链接回根文档与 `b.html` 并带 `#section-a` 跨页锚点；`b.html` 是完整 HTML
  （head 样式 + 经典 `assets/app.js` + `assets/site.css` + `@import` + CSS `url()` +
  `img`/`srcset`/`picture` + 音频/视频 + iframe + 回链）；`c.html` head/body 都有脚本。
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== export linked docs ==` 与
  `== export linked limits ==` 段；`src/server.rs` 的导出渲染端点单测；`tests/selftest-rust.sh`
  的 trusted/untrusted `data-export-follow-links` 断言

## 复测步骤

1. 操作：打开 `/doc.md`，点「导出 HTML」，断网用 `file://` 打开下载的 `doc.html`。
   预期：根文档正文只含正文；链接 `A 文档` 与 `A 根相对` 指向同一个 `#pN`，`B HTML`
   / `C HTML` 也是内部 `#pN`；`missing.md` 保留绝对 URL，外链和图片链接保持原
   URL；地址栏 hash 不暴露源路径或文件名。
2. 操作：点击「A 文档」，再点「根锚点」，再点「B HTML」。
   预期：A 页正文、代码高亮与复制按钮、图片 data URI 正常，不出现外壳/文件名/TOC；
   跨页锚点切回根文档并定位 `#root-section`；B HTML 作为完整文档呈现，head 样式、
   `site.css` 与 `@import`、CSS `url()` 背景、`assets/app.js` 脚本与 DOMContentLoaded/
   load 回调、图片/srcset/picture 均离线可用；音频/视频保留绝对 URL 不内嵌；B 页
   DOM 中没有 `.code-bar`/`.copy-btn`/`.markdown-body`。
3. 操作：在 B HTML 页点「到 A 文档锚点」，再点「回到根文档」；使用浏览器后退/前进，
   或直接打开 `file://.../doc.html#p2-section-a`。
   预期：切回 Markdown 后正文样式、主题与复制按钮恢复；B 页样式不残留；后退/前进
   与直接带 `#pN-锚点` 打开都能定位到对应页面；地址栏 hash 始终为不透明 `#pN`。
4. 操作：切深色/经典预设导出并打开。
   预期：Markdown 页跟随当前主题/预设；内嵌 HTML 页按自身 head 样式呈现；切回
   Markdown 后恢复导出主题。
5. 操作：无头探针夹具 `/many.md`（201 个链接）导出；或打开 `/deep.md` 的 18 层链。
   预期：默认最多内嵌 200 篇链接文档，第 201 篇保留绝对 URL；默认最大 16 层
   （根为第 0 层），第 17 层及之后保留绝对 URL；导出仍成功并出现 toast
   「内容较大，建议改用导出离线包」；不自动切换模式。
6. 操作：用 `--untrusted` 启动，打开 `/doc.md` 通过一次性令牌进入后导出；
   或用 `--trust --export-max-pages 1 --export-max-depth 1 --export-max-bytes 1K` 启动导出。
   预期：未信任根只导出当前文档，所有链接目标保留绝对 URL，不抓取链接文档或第二
   origin；超出篇数/层数/字节预算的范围保留绝对 URL 并提示离线包。
7. 操作：禁用 JS 打开导出的 `doc.html`。
   预期：根 Markdown 正文可读，复制按钮隐藏；跨页切换与 HTML 脚本来依赖 JS，不在
   无 JS 保证范围，浏览器原生锚点 `#pN-anchor` 可跳到根页对应元素。

## 已知限制

- 仅递归同源根内 `.md`/`.markdown`/`.html`/`.htm`；`.mdx`、`.xhtml`/`.xht`/`.mf`、
  文本源码、PDF、图片链接、目录和外站链接不内嵌，同源非文档链接改写成绝对 URL。
- 未信任根不跟随链接；`--export-max-pages`/`--export-max-depth`/`--export-max-bytes`
  为 `0` 表示不限制；默认 200 篇 / 16 层 / 50 MB。
- 内嵌 HTML 只内嵌静态可解析子资源；同源 iframe 页面、ES module 相对 import、Worker
  脚本、JS 运行时 fetch/XHR/动态创建资源不保证离线；音视频保留绝对 URL。
- 完整文档切换复用同一 Document（替换 head/body 并重新挂载脚本），不同页面挂到
  `document`/`window` 上的事件监听可能保留；这是单文件模式的已知边界。
- 外部资源受页面 Strict CSP（`connect-src 'self'`）与 CORS 限制，导出时默认保留原 URL。

## 清理

- 停止临时服务，释放端口（8003）。
- 夹具目录没有生成物；构建产物按
  [构建卫生](../../../docs/guides/build-hygiene.md) 清理 `target/`。
