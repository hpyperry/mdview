# mirador

mirador 是一个**单文件、离线、零外部请求**的只读目录/工作区浏览服务器。用 Rust 写成一个
可执行文件，把一个目录变成可浏览的站点：目录浏览、全文搜索、Markdown 渲染、
源码/HTML/媒体/压缩包预览与离线导出都在浏览器里完成，Markdown 是一等渲染能力。

## 能力

- **目录与工作区浏览**：统一目录列表、文件类型图标、表头排序、面包屑、文件下载；
  可信根下可以把整个文件夹打包成 zip 下载，全站导航分层预载、按需展开。
- **Markdown 预览**：语义以 comrak 为准，支持表格、删除线、自动链接、任务列表、
  脚注、提示块、定义列表、emoji、上下标、高亮/插入/剧透与标题锚点；支持右侧 TOC、
  代码块复制、图片放大、导出图片 / PDF / 单文件 HTML 与离线包。
- **源码查看**：行号、`#L<n>` 行锚点、语法高亮；大文件按可见分块懒加载，超大单块
  交给同源 Web Worker 在后台高亮，超时自动回落纯文本。
- **全文搜索**：文件名覆盖所有文件，正文覆盖 Markdown 与文本；分批扫描、渐进追加。
- **文件内查找与复制**：在文档/源码页内查找并上下切换匹配，一键复制原始全文。
- **HTML 与媒体**：可信根下独立 HTML 按原文返回；未信任 HTML 在独立的第二 origin
  运行；图片、视频、音频可在媒体预览岛中查看。
- **压缩包浏览**：ZIP（含 JAR/EPUB/CBZ 等容器）、tar 家族与 7z 以虚拟目录浏览，
  包内条目复用 Markdown、源码、图片与下载管线。
- **编码检测**：GBK、Shift_JIS、UTF-16 等文本先检测再预览，下载与 raw 保留原始字节。
- **Trust 与 CSP**：未信任目录有一次性确认；CSP 默认严格，脚本只信任 per-response nonce。
- **主题与导航**：跟随系统 / 浅色 / 深色，全站导航、TOC、快捷键与响应式布局。
- **离线单文件**：所有 CSS、JavaScript、高亮包与 Worker 都内嵌在二进制里，运行时
  不请求任何外部资源；支持 HTTPS 与同端口 HTTP 308 跳转。

使用手册（含每个功能的操作步骤与截图）：
[`docs/manual/README.md`](docs/manual/README.md)。

## 手动编译与运行

需要 Rust 1.93+ 与 Node.js 22+。

```bash
npm --prefix web ci
cargo build --release
```

启动：

```bash
./target/release/mirador --root ./docs --host 127.0.0.1 --port 8000
# 打开 http://127.0.0.1:8000/
```

`--root` 可以是任意目录；默认只监听本机，需要局域网访问时把 `--host` 改成
`0.0.0.0`。其余参数（`--trust`、`--safe`、`--max-preview`、`--export-max-bytes`、
`--export-max-pages`、`--export-max-depth`、`--no-search`、`--security-level`、
`--tls-cert` / `--tls-key`（同端口明文 HTTP 自动 308 跳转 HTTPS）等）见使用手册。

交叉编译 Linux musl 目标时，先构建 Web 资产并复用：

```bash
npm --prefix web run build:web
MIRADOR_WEB_PREBUILT=web/dist cross build --release --locked \
  --target x86_64-unknown-linux-musl
```

产物只有一个 `mirador` 可执行文件，部署时不需要 Node、Python 或任何动态资源。

## License

MIT。见 [`LICENSE`](LICENSE)。
