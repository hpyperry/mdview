# 导出 PDF 只含正文 / 单文件 HTML 导出 测试报告（2026-12-07）

- 关联：Issue [#84](https://github.com/hpyperry/mdview/issues/84) / F-95 / F-104
- 夹具：[`tests/fixtures/export-artifact/README.md`](../../../tests/fixtures/export-artifact/README.md)
- 类型：browser（含服务端断言）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-07 |
| 分支 / commit | `feat/comrak-baseline` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 158.0.8127.108（headless，CDP + 应用内浏览器） |
| 被测根 | `tests/fixtures/export-artifact/`、`tests/fixtures/appearance-presets/` |
| 入口 | `/doc.md`、`/demo.md` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 单元 + 137 渲染兼容 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=400 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mdview` | PASS=7 FAIL=0 |

新增断言（`== export ==` 段）：工具栏 7 个动作、`导出 PDF 直接下载`（Blob 的
`%PDF-` 签名与体积）、`导出显示进度条`、`导出完成后收起进度条`、
`导出 HTML 下载文件`、`导出 HTML 是完整文档`、`导出 HTML 内嵌样式`、
`导出 HTML 只有正文`、`导出 HTML 不含脚本`、`导出 HTML 内联图片`、
`导出 HTML 保留代码块`、`导出 HTML 可直接滚动`、`导出 HTML 跟随主题`；
预览页另加 `剧透默认可见`。服务端单测断言 `id="export-html"`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-104 | 浅色导出 HTML | 点「导出 HTML」，把下载的 `doc.html` 用浏览器打开 | 单文件、无外部请求；Xcode 排版、代码高亮、表格竖线、图片都在；无顶栏/文件名/目录/按钮；可正常滚动 | 通过 | [`appearance-export-html.png`](../evidence/2026-12-07/appearance-export-html.png) |
| F-104 | 深色导出 HTML | 切深色后导出并打开 | 页面底色 `#262628`，正文与代码高亮仍是深色，与预览一致 | 通过 | [`appearance-export-html-dark.png`](../evidence/2026-12-07/appearance-export-html-dark.png) |
| F-95 | PDF 只含正文 | 打印媒体下检查页面 | `.island-head`、顶栏、缝隙面包屑、TOC 全部 `display:none`；卡片无边框；白底 | 通过 | [`appearance-export-print.png`](../evidence/2026-12-07/appearance-export-print.png) |
| F-95 | PDF 直接下载 | 点「导出 PDF」 | 不弹对话框，直接下载 `demo.pdf`；A4 四页，正文、提示块、脚注、行内扩展、数学都在 | 通过 | [`appearance-export-pdf-page1.png`](../evidence/2026-12-07/appearance-export-pdf-page1.png) · [`appearance-export-pdf-page3.png`](../evidence/2026-12-07/appearance-export-pdf-page3.png) · [`appearance-export-pdf-page4.png`](../evidence/2026-12-07/appearance-export-pdf-page4.png) |
| F-95 | 导出进度条 | 点「导出 PDF」 | 底部出现进度条，显示阶段与百分比，完成后自动收起 | 通过 | [`appearance-export-progress.png`](../evidence/2026-12-07/appearance-export-progress.png) |
| F-104 / F-22 | 剧透可见 | 打开 `/demo.md` 的「行内扩展」一节，并查看导出的 HTML | `||剧透内容||` 显示为浅底文字，不再是整块黑色遮挡 | 通过 | [`appearance-export-html-spoiler.png`](../evidence/2026-12-07/appearance-export-html-spoiler.png) |
| F-104 | 导出安全 | 检查导出的 HTML 文本 | 无 `<script>`、无事件属性、非图片 `data:`/`javascript:` 目标被移除 | 通过 | 探针 `导出 HTML 不含脚本` |
| F-104 | 无 JS | 禁用 JavaScript 打开文档页 | 三个导出按钮隐藏，正文照常阅读 | 通过 | `== no-JS baseline ==` 段 |

## 性能

`demo.md`（约 6500px、4 页 A4）实测：

| 版本 | 耗时 | 文件 |
|---|---|---|
| 初版（PNG 每页 + jsPDF 压缩） | 5401 ms | 1.13 MB |
| JPEG 0.92 + 1.5x | 240 ms | 0.91 MB（发虚） |
| 现在（JPEG 0.95 + 2x + 批量空白行扫描） | 520 ms | 1.50 MB |

慢不是渲染超时，是两个实现选择：每页 `toDataURL('image/png')`，以及 jsPDF 对
PNG 走 JS 里的 zlib 重压缩。改成 JPEG（DCTDecode 直接写入）后不再重压缩；分页扫描从逐行 `getImageData` 改成一次读取页尾 120px 的条带。
1.5x 只有约 230 DPI，实测发虚，已回到 2x（A4 下约 300 DPI）、JPEG 质量 0.95。导出 HTML 同步加了阶段进度；PNG 导出仍是 2x 无损，
耗时约 260 ms。

## 发现

- PDF 之前走 `window.print()`，打印样式漏了 `.island-head`，文件信息与操作按钮会
  被打进 PDF。现在打印样式补上 `.island-head`、`.gap-crumb`、`.find-panel`，
  卡片去背景与圆角。
- 浏览器没有静默生成 PDF 的 API。没有引入 html2canvas（它克隆文档要用 iframe，
  会撞 `frame-src 'none'`），而是复用 PNG 的 `foreignObject` 管线拿 canvas，
  再用 jsPDF 分页直接保存；代价是位图 PDF、文字不可选，app.js 约增加 340KB。
- 导出的 HTML 继承了整站 `html, body { height:100%; overflow:hidden }`，打开后
  不能滚动；导出样式覆盖为 `height:auto; overflow:visible`。
- 导出的 HTML 脱离 CSP，生成前剥离 `script`/`iframe`/事件属性与非图片
  `data:`/`javascript:` 目标，否则 raw HTML 里的脚本会在本地文件里执行。
- 导出样式跳过页面里的 `@media print`，否则深色导出会被「打印强制浅色」覆盖；
  PNG 导出仍固定浅色。
- 剧透原来渲染成整块黑色遮挡条，预览和导出都像没显示；改为浅底可见文字。
- PDF 分页在目标高度附近向上找整行空白再切，`裸 HTML` 那段不再出现半行截断。
- 相对链接在导出文件里改写为绝对 URL；目标文件不在包里，离线打开仍可能失效。

## 覆盖缺口

- 没有逐字节比对 PDF；探针只校验 `%PDF-` 签名、体积与页数间接结果，版式靠截图
  人工确认。
- PDF 是位图，超高的单个元素仍可能被页边切开。
- 导出 HTML 的体积随内联图片增长，未设上限。
- 未在真机 Chromium 88 上跑一次完整导出。

## 结论

通过。PDF 只输出正文、直接下载、带进度条；HTML 导出是自包含单文件且与预览一致，
浅色/深色都覆盖。
