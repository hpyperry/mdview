# 导出 HTML 裁剪未使用 CSS 测试报告（2026-12-15）

- 关联：Issue [#106](https://github.com/hpyperry/mirador/issues/106) / F-104
- 夹具：[`tests/fixtures/export-html-css-prune/README.md`](../../../tests/fixtures/export-html-css-prune/README.md)（复用 `tests/fixtures/export-artifact/` 根，入口 `/doc.md`）
- 类型：browser（含浏览器探针与导出前后计算样式检查）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `fix/export-html-css-prune` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless，CDP） |
| 被测根 | `tests/fixtures/export-artifact/` |
| 端口 | 临时空闲端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=490 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED（cargo test 108 + 137、HTTP PASS=310、TTY PASS=9、探针 PASS=490、性能预算与 artifact PASS=7、文档链接 727 项通过） |

`== export ==` 段新增断言：

- `导出 HTML 剪掉外壳样式`：CSS 不含 `.topbar {`、`.toc-island {`、`.dir-row {`、`.nav-panel {`、`.source-chunk {`、`.minimap {`、`.export-progress {`
- `导出 HTML 只留当前主题色板`：浅色 Xcode 导出不含 `html[data-theme="dark"]` 与 `html[data-style="classic"]`
- `导出 HTML 保留主题变量`：CSS 仍含 `--fg:`
- `导出 HTML 保留代码高亮样式`：CSS 仍含 `.hljs`
- `深色导出 HTML 跟随主题`、`深色导出保留深色色板`、`深色导出只留当前预设`、`深色导出不再保留浅色色板`

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-104 | 浅色 Xcode 导出 | `/doc.md` 点「导出 HTML」后打开 | 排版、高亮、表格、引用、列表正常；只含正文样式与当前浅色色板 | 通过 | [`F-104_export-html-css-prune-light.png`](../evidence/2026-12-15/F-104_export-html-css-prune-light.png) |
| F-104 | 深色 Xcode 导出 | 切深色后导出并打开 | 底色 `rgb(38, 38, 40)`（`#262628`），正文 `rgb(232, 232, 237)`，代码关键字 `rgb(86, 156, 214)` | 通过 | [`F-104_export-html-css-prune-dark.png`](../evidence/2026-12-15/F-104_export-html-css-prune-dark.png) |
| F-104 | 经典预设导出 | 切经典浅色后导出 | 含 `html[data-style="classic"]`，不含 `html[data-theme="dark"]`，无外壳规则 | 通过 | 脚本输出（见下） |
| F-104 | 导出体积 | 对比导出前页面规则 CSS 文本与导出后 `<style>` | 只保留命中规则；外壳规则与无关主题块被裁剪 | 通过 | 脚本输出（见下） |

导出前后测量（同一 `/doc.md`）：

```json
{
  "beforeCss": 67378,
  "light": { "totalBytes": 18696, "cssBytes": 9809, "hasShell": false, "hasDarkPalette": false, "hasClassicPalette": false, "hasLightExplicit": true },
  "classic": { "totalBytes": 19261, "cssBytes": 10372, "hasShell": false, "hasDarkPalette": false, "hasClassicPalette": true, "hasLightExplicit": true },
  "dark": { "totalBytes": 20319, "cssBytes": 11433, "hasShell": false, "hasDarkPalette": true, "hasClassicPalette": false, "hasLightExplicit": false },
  "lightComputed": {
    "bg": "rgb(29, 29, 31)",
    "body": "rgb(255, 255, 255)",
    "maxWidth": "1168px",
    "overflow": "visible",
    "highlight": "rgb(0, 0, 255)",
    "tableBorder": "rgb(217, 217, 222)"
  },
  "darkComputed": {
    "body": "rgb(38, 38, 40)",
    "color": "rgb(232, 232, 237)",
    "highlight": "rgb(86, 156, 214)"
  }
}
```

导出 CSS 从约 67.4 KB 降到 9.8 KB（浅色）/ 11.4 KB（深色），主要去掉外壳、目录、搜索、源码、TOC 等无关规则与其他主题/预设色板块。

## 发现

- `collectExportCss()` 原来逐条收集所有样式表的顶层规则，仅跳过 `@media print`，整站 49 KB 的 `app.css` 几乎全量进入导出文件。
- 裁剪后仍保留 `@media` 外壳并递归过滤内部规则；`@supports` 也递归过滤，避免整块源码页规则被带入。
- 动态状态伪类剥离时要注意 `:focus-visible` 与 `:focus` 的匹配顺序，否则残留 `-visible` 会让 `querySelector` 抛错并触发保留兜底。
- 含逗号选择器列表的规则只要任一选择器命中就整条保留，因此 `highlight.css` 的 `.source-chunk .code code.hljs` 等混合列表仍会出现在导出 CSS 中，属于预期行为且不改变渲染。

## 覆盖缺口

- 未在真机 Chromium 88 上重跑导出；用到的 `CSSSupportsRule`/`CSSMediaRule`/`:is` 均在基线内。
- 未对 PNG 导出做裁剪（按约定保持全量 `collectCss()`，不影响 PNG 产物）。
- 未做多篇文档的导出回归；夹具 `/doc.md` 覆盖常见块级元素、代码块、表格、引用、列表与图片。

## 结论

通过。导出 HTML 只保留当前正文实际命中的样式与当前主题/预设色板，浅色、深色与经典预设的外观和计算样式保持正确。
