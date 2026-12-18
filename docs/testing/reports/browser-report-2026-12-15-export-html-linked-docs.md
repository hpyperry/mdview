# 单文件 HTML 链接文档递归内嵌与文件内导航测试报告（2026-12-15）

- 关联：Issue [#110](https://github.com/hpyperry/mirador/issues/110) / F-114 / F-104 / F-112 / F-113
- 夹具：[`tests/fixtures/export-html-linked-docs/README.md`](../../../tests/fixtures/export-html-linked-docs/README.md)
- 类型：browser（含 server 单测、黑盒断言与 file:// 断网导航/视觉检查）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `feat/export-html-linked-docs` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless，CDP） |
| 被测根 | `tests/fixtures/export-html-linked-docs/` |
| 端口 | 临时空闲端口 / 黑盒随机端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 测试 | `cargo test` | 109 单元 + 137 渲染兼容 + golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=315 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=535 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增浏览器探针断言（`== export linked docs ==` / `== export linked limits ==`）：
根文档同源 md/html 链接改成不透明 `#pN`，重复链接 `/a.md` 与 `a.md` 去重；缺失/外链/
非文档保持绝对 URL；内嵌 Markdown 正文、锚点、图片 data URI、worker 高亮与复制按钮
保留且无外壳；跨页锚点跳转返回根文档；内嵌 HTML 完整文档呈现（head 样式、`@import`、
CSS `url()` 字体/图片、经典脚本执行与 DOMContentLoaded/load 回调、img/srcset/picture
离线加载），音视频不内嵌，无 `.code-bar`/`.copy-btn`/`.markdown-body`；HTML 内链改写成
内部 hash；从 HTML 切回 Markdown 恢复样式与复制；head/body 脚本都执行；201 个链接
只内嵌前 200 篇、第 201 篇保持绝对 URL 并出现离线包提示；18 层链默认只内嵌到第
16 层（根第 0 层），第 17 层保持绝对 URL 并提示；禁用 JS 根正文可读。

服务端/黑盒新增：`?__mirador=export` 仅已信任且非 safe 根返回 Markdown 渲染页；
`data-export-follow-links` trusted 为 `1`、untrusted 为 `0`；`export_markdown_render_requires_trusted_root` 单测。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-114 | 内嵌 Markdown 页 | 导出 `/doc.md`，断网 `file://` 打开点「A 文档」 | 正文/高亮/复制/图片正常，hash `#p2`，样式与根一致 | 通过 | [`F-114_export-linked-markdown-light.png`](../evidence/2026-12-15/F-114_export-linked-markdown-light.png) |
| F-114 | 内嵌 HTML 页 | 从 A 点「B HTML」 | 完整文档 head 样式与脚本生效，CSS/图片离线加载，音视频保留绝对 URL，无复制 UI | 通过 | [`F-114_export-linked-html-light.png`](../evidence/2026-12-15/F-114_export-linked-html-light.png) |
| F-114 | 深色内嵌 Markdown | 深色导出直接打开 `#p2-section-a` | 深色背景 `#262628`，代码高亮/复制按钮正常 | 通过 | [`F-114_export-linked-markdown-dark.png`](../evidence/2026-12-15/F-114_export-linked-markdown-dark.png) |
| F-114 | 跨页/深链/切回 | 点击根锚点、HTML 回链 A、直接打开 `#p2-section-a`/`#p3-html-section` | 目标页与锚点定位正确；切回 Markdown 样式恢复；hash 不含路径 | 通过 | 脚本输出（见下） |
| F-114 | 经典预设 | 经典浅色导出打开 `#p2-section-a` | `data-style="classic"`、body 浅色、A 页正常 | 通过 | 脚本输出（见下） |
| F-114 | 默认 200 篇上限/离线包提示 | `/many.md`（201 个链接）导出 | 前 200 篇内嵌，第 201 篇绝对 URL，toast 提示改用离线包 | 通过 | 探针输出（`PASS=535 FAIL=0`） |
| F-114 | 默认 16 层深度上限 | `/deep.md`（18 层链）导出 | 第 16 层内嵌，第 17 层起绝对 URL，toast 提示 | 通过 | 探针输出 |
| F-114 | 未信任根边界 | `--untrusted` 启动打开 `/doc.md` 令牌页 | `data-export-follow-links="0"`，导出不抓链接文档；`?__mirador=export` 404 | 通过 | `selftest-rust.sh` PASS=315 与 server 单测 |

离线断网脚本关键输出：

```json
{
  "lightBytes": 29487,
  "darkBytes": 31110,
  "classicBytes": 30052,
  "rootState": {
    "links": {
      "A 文档": "#p2",
      "A 根相对": "#p2",
      "B HTML": "#p3",
      "C HTML": "#p4",
      "跨页锚点": "#p2-section-a",
      "缺失文档": "http://127.0.0.1:50514/missing.md",
      "外链": "https://example.com/"
    }
  },
  "markdownPage": { "hash": "#p2", "heading": "A 文档", "highlighted": true, "copyCount": 1, "imageLocal": true },
  "htmlPage": {
    "hash": "#p3", "heading": "内嵌 HTML 页", "script": "html-script-ok",
    "domReady": "ready", "loadReady": "load", "bodyBg": "rgb(244, 247, 251)",
    "importedPad": "70px", "heroBg": true, "imgLocal": true,
    "audioSrc": "http://127.0.0.1:50514/media/tone.wav",
    "videoSrc": "http://127.0.0.1:50514/media/clip.mp4", "codeCopyCount": 0
  },
  "backToMarkdown": { "heading": "A 文档", "bodyBg": "rgb(255, 255, 255)", "copyCount": 1 },
  "deepLink": { "heading": "A 文档", "hash": "#p2-section-a", "section": true },
  "htmlDeepLink": { "heading": "内嵌 HTML 页", "script": "html-script-ok" },
  "darkPage": { "heading": "A 文档", "body": "rgb(38, 38, 40)", "copyCount": 1 },
  "classicPage": { "heading": "A 文档", "style": "classic", "theme": "light" }
}
```

检查时通过 CDP `Network.setBlockedURLs` 阻断全部 `http://*`/`https://*`，从 `file://`
打开导出文件，Markdown 与 HTML 内嵌页面、样式、脚本、图片/CSS 背景均离线可用。

## 压力测试与默认值

合成夹具 + 仓库真实 docs 图（无头 Chrome，文档导出点击到 blob 完成、JS heap 为
`performance.memory.usedJSHeapSize`，已修复根页在 body 与 runtime 数据中重复存放后）：

| 用例 | 参数 | 页面数 | 最大深度 | 耗时 | HTML 大小 | 导出后 heap | 结果 |
|---|---|---|---|---|---|---|---|
| chain-50 | 默认 | 51 | 50 | 85 ms | 0.04 MB | 2.2 MB | 无提示 |
| chain-200 | pages/bytes=0 | 201 | 200 | 271 ms | 0.13 MB | 4.7 MB | 无提示 |
| wide-50 | 默认 | 51 | 1 | 107 ms | 0.06 MB | 2.3 MB | toast |
| wide-200 | pages/bytes=0 | 201 | 1 | 275 ms | 0.21 MB | 5.1 MB | 无提示 |
| repo docs | pages/bytes=0 | 173 | 11（静态图） | 699 ms | 5.36 MB | 0.0 MB* | 无提示 |
| 20 MB 图片 | 默认 50M | 1 | 0 | 334 ms | 26.68 MB | 27.9 MB | 内嵌 |
| 40 MB 图片 | 默认 50M | 1 | 0 | 214 ms | 0.02 MB | 1.9 MB | 超预算回退 + toast |
| 40 MB 图片 | bytes=100M | 1 | 0 | 632 ms | 53.35 MB | 54.5 MB | 内嵌 |
| 75 MB 图片 | bytes=100M | 1 | 0 | 381 ms | 0.02 MB | 1.9 MB | 超预算回退 + toast |

\* repo docs 浏览器用例未读取 `performance.memory`；页面数/大小来自导出产物。真实 docs
可达图静态统计为 174 篇、最大 11 层（大部分在 8 层），50 篇默认值会截断在 8 层附近。

结论与默认值：深度本身很便宜（200 层 ≈ 0.27 s），不必用低层数限制经典递归；但为
防止异常深层站点，默认 **`--export-max-depth 16`**（覆盖真实 docs 最大 11 层并留余量），
默认 **`--export-max-pages 200`**（一轮可完整导出仓库 173 篇真实 docs，约 0.7 s / 5.4 MB），
默认 **`--export-max-bytes 50M`**（修复重复根页后输出约等于预算，最大约 50 MB / 55 MB heap /
<1 s，安全且覆盖常见文档站）。三者均可用 `0` 取消限制。

## 发现

- 浏览器 `fetch('/a.md')` 默认带 `Sec-Fetch-Dest: empty`，服务端按子资源返回原始
  Markdown 文本；新增内部路由 `GET /<md>?__mirador=export` 仅在已信任且非 safe 根返回
  已渲染页面，客户端解析 `.markdown-body` 复用 comrak 输出；未信任/安全模式返回 404。
- 服务端渲染页面的代码块带 `span.src-line` 行定位标记，内嵌 Markdown 高亮前需移除这些
  span 再用 worker highlight.js 生成离线高亮；`prepareCodeBlocks` 重建代码栏与复制按钮。
- HTML 目标按完整文档保存与切换：运行时替换 `document.head`/`document.body` 并重新
  挂载脚本（先 head 脚本后 body 脚本），随后派发 DOMContentLoaded/load；切回 Markdown
  恢复导出样式。已验证 `assets/app.js` 的 DOMContentLoaded/load 回调正常。
- 同源静态子资源：`link[rel=stylesheet]` 读取为文本、递归处理 `@import` 与 CSS `url()`
  后内联 `<style>`；经典 `script src` 内联文本执行（保留脚本顺序）；图片/srcset/picture
  沿用 F-112 原字节 data URI；同源 `audio`/`video` 保留绝对 URL 不内嵌，并触发离线包提示。
- 未信任根由服务端页面 `data-export-follow-links="0"` 控制，客户端不抓取链接文档，
  link 目标降级绝对 URL；链接发现/去重以规范化路径为键，忽略 fragment，循环回到已嵌入页。
- 超篇数（50）/超字节预算/音视频检测触发导出完成后 toast「内容较大，建议改用导出离线包」，
  不自动切换模式；完整离线包模式由 #111 / F-115 实现。

## 覆盖缺口

- 未在真机 Chromium 88 上跑完整导出；运行时脚本使用 ES5 语法与基线 API。
- 内嵌 HTML 的嵌套 iframe 页面、ES module 相对 import、Worker 脚本、运行时 fetch/XHR
  与动态创建资源按约定不保证离线（报告与夹具 README 已列明）；静态可解析 classic script
  已覆盖。
- 完整文档切换复用同一 Document，跨页面挂在 `document`/`window` 的监听可能残留，
  属单文件模式已知边界；未做多页 50 个的大型视觉截图，仅探针覆盖超限分支。
- 超大字节上限对链接文档/子资源的实际 50 MB 流式截止测试未放入默认浏览器探针
  （本地测试用假响应覆盖 F-112 超限，链接文档 budget 逻辑共享同一 reserve 实现）。

## 结论

通过。F-114 已将同源可达的 Markdown/HTML 链接递归内嵌到单个 HTML，支持不透明
`#pN`/`#pN-anchor` 文件内导航、完整 HTML 重放、静态子资源离线内嵌、去重循环、50 篇/
50 MB 降级与未信任根隔离；F-104/F-112/F-113/F-57/F-95 回归通过。
