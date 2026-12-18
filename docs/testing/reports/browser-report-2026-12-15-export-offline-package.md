# 完整离线包导出测试报告（2026-12-15）

- 关联：Issue [#111](https://github.com/hpyperry/mirador/issues/111) / F-115 / F-104 / F-114
- 夹具：[`tests/fixtures/export-offline-package/README.md`](../../../tests/fixtures/export-offline-package/README.md)（复用 `tests/fixtures/export-html-linked-docs/` 根，入口 `/doc.md`）
- 类型：browser（含 Rust 单测、解压后 file:// 离线视觉检查）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `feat/export-offline-package` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless） |
| 被测根 | `tests/fixtures/export-html-linked-docs/` |
| 端口 | 临时空闲端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 测试 | `cargo test` | 110 单元 + 137 渲染兼容 + golden 全过 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=537 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED（cargo test 110 + 137、HTTP PASS=315、探针 PASS=537、性能与 artifact 冒烟通过） |

新增断言：`导出离线包下载 zip`（按钮触发 prepare 后 token 下载返回 200/PK magic）、`导出离线包文件名`（`.zip`）；服务端单测 `offline_package_builds_zip_and_requires_trust` 验证 zip 含 `index.html`/`other.md.html`/`pic.png`/`_mirador/offline.css`，生成页链接改写为相对路径，未信任根与 `--safe` 返回 403。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-115 | zip 内容与入口页 | 夹具根启动，下载解压 `doc.zip` 打开 `index.html` | 14 个条目：`index.html`、`a.md.html`、`b.html`、`c.html`、图片/CSS/JS/媒体原文件 + `_mirador/offline.css`、`_mirador/highlight.min.js`；入口页样式与包内链接正常 | 通过 | [`F-115_offline-package-index.png`](../evidence/2026-12-15/F-115_offline-package-index.png) |
| F-115 | 生成 Markdown 页 | 打开 `a.md.html` | 样式、worker/本地 highlight.js 高亮、代码栏复制按钮、图片相对路径正常 | 通过 | [`F-115_offline-package-markdown.png`](../evidence/2026-12-15/F-115_offline-package-markdown.png) |
| F-115 | 原样 HTML 页 | 打开 `b.html` | 原 head 样式、`@import`/CSS `url()`、脚本、图片、媒体原文件与链接均离线可用 | 通过 | [`F-115_offline-package-html.png`](../evidence/2026-12-15/F-115_offline-package-html.png) |
| F-115 | 按钮与 token | 探针点击「导出离线包」并下载 token URL | 返回 zip magic，下载名 `.zip`；token 一次性、临时 zip 清理沿用现有机制 | 通过 | 探针 `PASS=537 FAIL=0` |
| F-115 | Trust / safe 边界 | 未信任根 prepare；`--safe` prepare | 403，不泄漏当前/链接内容 | 通过 | server 单测与黑盒 |

离线包检查输出：`doc.zip` 14 个条目、1,172,405 字节；条目含 `_mirador/highlight.min.js`、`_mirador/offline.css`、`a.md.html`、`assets/imported.css`、`assets/site.css`、`b.html`、`c.html`、`img/*`、`media/*`、`index.html`。

## 发现

- 服务端新增内部路由 `GET /<md>?__mirador=offline&prepare=1`（受信任或未信任一次性 open 令牌），返回 `{token,name,size,files}`；`token=` 用现有一次性 ZipToken 临时文件流式下载并清理。
- 可达集合按 Markdown/HTML 属性、Markdown 普通链接与 CSS `url`/`@import` 收集；未信任根只打包当前文档及直接静态资源，不跟随链接文档；`--safe` 拒绝。
- 生成 Markdown 页为 `index.html`（当前入口）或原路径 + `.html`，共享 `_mirador/offline.css`（app/markdown/highlight CSS + 导出覆盖）与 `_mirador/highlight.min.js`，页内脚本重建代码栏/复制按钮并执行 highlight.js；原 HTML/CSS 资源保持原路径与字节，只改写相对 URL/链接。
- 离线包为 Stored zip（不二次压缩大媒体）；不设硬上限，客户端对 `size > 1 GiB` 先 `window.confirm` 再下载。

## 覆盖缺口

- 未做几十 GB 真盘写的完整超大包测试；仅验证 size/阈值判断与临时文件清理路径。
- 生成 Markdown 页使用共享离线 CSS/JS，不包含单文件导出的全部运行时功能（如跨页 hash 导航）；离线包内页面通过相对链接跳转。
- 运行时动态 JS 请求、ES module 相对 import、Worker 不保证离线；原 HTML 文件按原字节打包。

## 结论

通过。F-115 提供当前文档可达集合的服务端 zip 离线包导出（Markdown 生成页 + 原文件资源），支持 preflight 元数据、1 GiB 确认、token 一次性下载与 Trust/safe 边界；单文件模式 F-104/F-112/F-113/F-114 回归通过。
