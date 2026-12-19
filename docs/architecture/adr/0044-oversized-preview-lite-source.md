# 超大文件预览：取消自动下载，源码页切换轻量模式

- Status: accepted
- Date: 2026-12-17

## 背景

`--max-preview`（默认 20 MiB）早期规定超过上限的文件一律加 `Content-Disposition:
attachment` 强制下载。媒体预览岛引入后，图片/音视频通过浏览器原生请求绕过该规则，
而 HTML、Markdown 与源码页仍按旧规则下载，造成同类“超大文件”行为不一致：HTML
本应正常渲染，Markdown 本可直接看源码，媒体本应放行，却都被大小闸门改为下载。

## 决定

1. **取消按大小强制下载**：删除 handle_file 里基于 `size > max_preview` 的
   `attachment` 分支；只有显式 `?download=1` / 下载按钮才返回附件。二进制类型本身
   仍按 MIME/扩展名决定浏览器下载或内联（例如未知二进制仍是 `application/octet-stream`）。
2. **`--max-preview` 作为轻量阈值**：默认 `20M`，`0` 表示不限制；搜索仍跳过超过
   该阈值的正文文件。
3. **直接点击行为**：
   - 图片/音视频：放行原字节内联，目录媒体行仍弹出媒体预览岛；
   - HTML：可信根直接返回原文/未信任根 302 到第二 origin，正常渲染；其源码视图
     （`?raw=1` 或第二 origin 不可用时的回退）遵循源码规则；
   - Markdown：未超限正常渲染；超过 `--max-preview` 直接显示源码页，不渲染 Markdown；
   - 其他源码与文本：仍输出全文，超过阈值进入轻量源码模式。
4. **轻量源码模式**：服务端在 `.source-wrap` 输出 `data-source-lite="1"`，关闭
   比较耗性能的功能：
   - 不输出语言 class，不加载 `highlight.js`/`highlight.css`，不挂 `source` 岛；
   - 不挂 `minimap` 岛（改用普通 `scrollbar` 岛）；
   - 不出页内查找按钮与 `find-panel`（保留复制与下载）；
   - 不生成 `#L` 行锚点，行号只作为纯文本输出；`source.ts`/`minimap.ts` 也做
     防御性跳过；
   - 仍输出完整文本，保留按 500 行的分块、`content-visibility` 跳过离屏布局、复制
     与显式下载；页面顶部显示轻量模式说明。
5. **Markdown 源码页入口**：超限 Markdown 的源码页不再显示“预览”按钮（避免回到
   同一源码页）；超限 HTML 源码页保留“预览”按钮指向正常渲染的 HTML。

## 后果

- `--max-preview` 不再是“超限下载”开关，而是“超大文件轻量阈值”；文档、CLI 帮助、
  功能矩阵 F-05 与新增 F-122、预览测试页与 ADR 0002/0016 同步更新。
- 超限源码页首次可用但仍可能因完整输出 20 MiB+ 文本占用较多内存/时间；轻量模式
  只去除客户端高亮、缩略图、查找和行锚点等高开销功能，不做服务端截断。
- 浏览器探针现有大小文件（<20 MiB）继续走完整源码/渲染路径；轻量模式由单测与
  `node tests/run-feature.mjs source` 覆盖，夹具 `tests/fixtures/source/README.md` 可手工复测。
