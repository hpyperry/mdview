# 手动测试夹具与复测文档

每个 feature/fix 至少一份人工复测文档。有夹具时放在 `tests/fixtures/<slug>/`，
目录内是可被 mdview 直接服务的测试文件和一份 README；纯修复可以只放 README，但要在
文档里说明实际使用的 root/入口。自动化测试可以使用这些目录中的夹具；人工复测直接
用目录启动服务。

README 是**复测文档**，不是测试执行报告。必须包含：

1. 关联 Issue/PR 与 F-xx（没有 F-xx 的修复写 Issue/PR）；
2. 启动命令与入口 URL；
3. 复测步骤与每一步预期；
4. 自动化覆盖（单测/黑盒/浏览器探针）；
5. 已知限制与清理方式（临时服务、端口、临时文件）。

| 目录 | 覆盖 |
|---|---|
| `archives/` | ZIP 容器（JAR/EPUB/CBZ）、tar.bz2/tar.xz、包内 Markdown/HTML、嵌套包 |
| `toc-all-levels/` | 主岛铺满/分栏动效、TOC 常驻岛/细轨断点、悬停标题、多 h1、长文档滚动（Issue #63 / #65） |
| `large-source-highlight/` | 大源码滚动高亮单块空闲调度；`big.rs`/`oversize.rs`/`wide.txt` 分块、超限与无语言夹具（Issue #70） |
| `search-progressive/` | 搜索分批：45 个文件首批 40、继续搜索追加 5、计数更新与无 JS 链接（Issue #66） |
| `page-head/` | Markdown/源码/目录/搜索四类页头统一结构、文件名 H1、元信息徽标与 800px 表单布局（Issue #65） |
| `html-preview/` | HTML Trust 原文、未信任第二 origin、子资源、SVG |
| `html-second-origin/` | 应用型 HTML：module/sessionStorage/Service Worker/fetch；302 与只读静态镜像（Issue #52） |
| `encodings/` | GBK/UTF-16/UTF-32、编码标签、搜索与 charset |
| `nav-lazy/` | 三层预载、当前路径脊柱、`dir=` 按需展开、深层目录占位 |
| `static-parity/` | 内部 URL 与同名文件、文件尾斜杠、Markdown 扩展名、目录 index 非目标 |
| `chromium-baseline/` | 3.3 历史基线：Chromium 88 CSS 回退自检页（README + `probe.html`） |
| `browser-baseline-111/` | Chromium 111 基线自检：111/109/105 特性矩阵与回退 token 计算值（README + `probe.html`） |
| `blockquote-spacing/` | 引用块底色内上下留白对称；多段、嵌套与含列表引用块末元素收口；块后间距 16px |
| `export-artifact/` | 文档页导出 PNG 长图与打印 PDF：白底、无外壳、分页、代码/表格/图片完整（Issue #39） |
| `legacy-subresource-mime/` | 无 `Sec-Fetch-*` 的旧客户端请求 `.js`/`.json` 子资源返回真实 MIME；`text/html` 导航仍是源码页（Issue #41） |
| `legacy-baseline-fallbacks/` | `content-visibility` 的 intrinsic-size 门禁、`replaceChildren` 回退与 `:modal` 探针兼容（Issue #43） |
| `dev-build-size/` | dev profile `debug = 1`、干净构建体积基线、行号表检查（README-only） |
| `target-auto-clean/` | post-merge hook：超阈值清理 `target/debug`、开关与阈值覆盖（README-only） |
| `material-prototype/` | Material 3 可交互原型画廊：全页面/浮层/390px/暗色与全量图标目录（README-only，静态入口 `docs/prototypes/material/index.html`） |
| `material-unified/` | Material 3 统一设计语言原型画廊：新色板/组件/图标与 9 页面 + 390px 预览（README-only，静态入口 `docs/prototypes/material-unified/index.html`） |
| `material-design/` | Material 3 统一设计语言生产复测：雾蓝灰单一种子色、tonal 元信息 chips、统一中性底块的 MDI 文件图标、目录/文档/源码/搜索/导出（F-121） |

通用启动方式（使用子目录 root 的以该目录 README 为准）：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/<feature> --trust --port 8003 --port-tries 0
```

新增 feature/fix 夹具时：

1. 新建 `tests/fixtures/<slug>/`，复制 [`TEMPLATE.md`](TEMPLATE.md) 为 README；
   纯修复可以先只建 README；
2. README 写清上面的五项内容；
3. 有夹具时目录必须能作为 `--root` 启动；需要子目录 root 的，在 README 写明确切命令；
4. 自动测试从该目录复制文件，不另生成同名夹具；
5. 二进制夹具在 `.gitattributes` 标为 `binary`；
6. PR 描述链接该 README；新增/修改 F-xx 时功能矩阵也链接它。
