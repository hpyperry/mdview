# 导出 PDF 只含正文 / 单文件 HTML 导出 测试报告（2026-12-07）

- 关联：Issue [#84](https://github.com/hpyperry/mdview/issues/84) / F-95 / F-104
- 夹具：[`tests/fixtures/export-artifact/README.md`](../../../tests/fixtures/export-artifact/README.md)
- 类型：browser（含服务端断言）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-07 |
| 分支 / commit | `feat/comrak-baseline`（未提交改动） |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 158.0.8127.108（headless，CDP + 应用内浏览器） |
| 被测根 | `tests/fixtures/export-artifact/`，`./target/debug/mdview --root tests/fixtures/export-artifact --trust --port 8615 --port-tries 0` |
| 入口 | `/doc.md` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 单元 + 137 渲染兼容 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=398 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mdview` | PASS=7 FAIL=0 |

新增断言（`== export ==` 段）：工具栏 7 个动作、`导出 PDF 打开独立打印窗口`、
`导出 HTML 下载文件`、`导出 HTML 是完整文档`、`导出 HTML 内嵌样式`、
`导出 HTML 只有正文`、`导出 HTML 不含脚本`、`导出 HTML 内联图片`、
`导出 HTML 保留代码块`、`导出 HTML 跟随主题`。服务端单测断言 `id="export-html"`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-104 | 浅色导出 HTML | 点「导出 HTML」，把下载的 `doc.html` 用浏览器打开 | 单文件、无外部请求；Xcode 排版、代码高亮、表格竖线、图片都在；无顶栏/文件名/目录/按钮 | 通过 | [`appearance-export-html.png`](../evidence/2026-12-07/appearance-export-html.png) |
| F-104 | 深色导出 HTML | 切深色后导出并打开 | 页面底色 `#262628`，正文与代码高亮仍是深色，与预览一致 | 通过 | [`appearance-export-html-dark.png`](../evidence/2026-12-07/appearance-export-html-dark.png) |
| F-95 | PDF 只含正文 | 打印媒体下检查页面 | `.island-head`、顶栏、缝隙面包屑、TOC 全部 `display:none`；卡片无边框；白底 | 通过 | [`appearance-export-print.png`](../evidence/2026-12-07/appearance-export-print.png) |
| F-95 | PDF 直接下载 | 点「导出 PDF」 | 不弹对话框，直接下载 `demo.pdf`；A4 四页，正文与脚注完整，提示块/行内扩展/数学都在 | 通过 | [`appearance-export-pdf-page1.png`](../evidence/2026-12-07/appearance-export-pdf-page1.png) · [`appearance-export-pdf-page3.png`](../evidence/2026-12-07/appearance-export-pdf-page3.png) · [`appearance-export-pdf-page4.png`](../evidence/2026-12-07/appearance-export-pdf-page4.png) |
| F-104 / F-22 | 剧透可见 | 打开 `/demo.md` 的「行内扩展」一节，并查看导出的 HTML | `||剧透内容||` 显示为浅底文字，不再是整块黑色遮挡 | 通过 | [`appearance-export-html-spoiler.png`](../evidence/2026-12-07/appearance-export-html-spoiler.png) |
| F-95 | 独立打印窗口 | 点「导出 PDF」 | 新窗口只含正文并弹出打印对话框；弹窗被拦截时回退当前页打印 | 通过 | 探针 `导出 PDF 打开独立打印窗口` |
| F-104 | 导出安全 | 检查导出的 HTML 文本 | 无 `<script>`、无事件属性、非图片 `data:`/`javascript:` 目标被移除 | 通过 | 探针 `导出 HTML 不含脚本` |
| F-104 | 无 JS | 禁用 JavaScript 打开文档页 | 三个导出按钮隐藏，正文照常阅读 | 通过 | `== no-JS baseline ==` 段 |

## 发现

- PDF 之前走 `window.print()`，打印样式只隐藏了 `.page-head`/`.doc-head`，漏了
  `.island-head`，所以文件信息与「搜索/复制/下载/源码/导出」按钮会被打进 PDF。
  现在打印样式补上 `.island-head`、`.gap-crumb`、`.find-panel`，卡片去背景与圆角。
- 浏览器没有静默生成 PDF 的 API。这里没有引入 html2canvas：直接复用 PNG 的
  `foreignObject` 渲染管线拿到 canvas，再用 jsPDF 按 A4 切片，点一下直接下载，
  不弹打印对话框。代价是 PDF 是位图、文字不可选；app.js 约增加 340KB。
- 导出的 HTML 继承了整站 `html, body { height:100%; overflow:hidden }`，打开后
  不能滚动。导出样式里覆盖为 `height:auto; overflow:visible` 后恢复。
- 导出的 HTML 脱离了 CSP，所以生成前必须自己剥离 `script`/`iframe`/事件属性与非
  图片 `data:`/`javascript:` 目标，否则 raw HTML 里的脚本会在本地文件里执行。
- 导出样式跳过页面里的 `@media print` 规则，否则深色导出会被页面的「打印强制浅色」
  改成白底。PNG 导出仍然固定浅色（F-95 不变）。
- 相对链接在导出文件里改写为绝对 URL；但目标文件不在导出包里，离线打开仍可能失效，
  这是单文件导出的已知边界。

## 覆盖缺口

- 未自动生成真实 PDF 文件对比字节：浏览器打印对话框不可脚本化，只验证了打印媒体
  样式与独立窗口调用。人工验证走夹具 README 第 4 步。
- PDF 是位图，分页在目标高度附近向上找整行空白再切，避免把文字切成两半；
  超高的单个元素仍可能被页边切开。
- 导出大图/超长文档时 HTML 体积会随图片内联增长，未设上限。

- 剧透语法原来渲染成整块黑色遮挡条，预览和导出看着都像“没显示”。改为浅底
  可见文字，不再需要悬停才显形。
- 导出的 HTML 与 PDF 都以浅色/深色 token 渲染；PDF 页面在空白行处下刀，
  `裸 HTML` 那段不再出现半行截断。

## 结论

通过。PDF 只输出正文，HTML 导出是自包含单文件且与预览一致，浅色/深色都覆盖；
可以进入 PR 阶段。
