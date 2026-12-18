# 导出 HTML 原始内容行为与代码复制按钮测试报告（2026-12-15）

- 关联：Issue [#109](https://github.com/hpyperry/mirador/issues/109) / F-113 / F-104 / F-57 / F-95
- 夹具：[`tests/fixtures/export-html-raw-behavior/README.md`](../../../tests/fixtures/export-html-raw-behavior/README.md)
- 类型：browser（含 file:// 离线脚本执行、剪贴板交互、无 JS 与打印检查）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `feat/export-html-raw-copy` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless，CDP） |
| 被测根 | `tests/fixtures/export-html-raw-behavior/` |
| 端口 | 临时空闲端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 测试 | `cargo test` | 108 + 137 + golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=312 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=518 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增浏览器探针断言（`== export raw behavior ==` 段）：
预览页裸 HTML 脚本受 CSP 拦截不执行；导出文件 `file://` 打开后原文脚本执行
（`raw-ok`）、`onclick` 点击生效、iframe/form/`javascript:` 链接保留；除原文脚本外
只追加导出器唯一内联脚本且无外链 `src`；重建 2 个代码复制按钮；剪贴板复制内容与
`<code>` 原文一致并显示“已复制”、约 1.2 秒恢复“复制”；剪贴板不可用时走
textarea + `execCommand('copy')` 回退；回退失败显示“复制失败”；打印媒体下
`.code-bar`/`.copy-btn` 隐藏；禁用 JS 打开导出文件时根正文可读、复制按钮隐藏、
原文脚本不执行。

原有 `== export ==` 断言由“导出 HTML 不含脚本”改为“导出 HTML 只含导出器脚本”
并新增“导出 HTML 含复制按钮”。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-113 | 浅色导出原始行为与复制 | `/doc.md` 点「导出 HTML」，断网 `file://` 打开并点复制 | 原脚本执行、onclick 生效、iframe/form/js 链接保留；按钮显示“已复制” | 通过 | [`F-113_export-html-raw-copy-light.png`](../evidence/2026-12-15/F-113_export-html-raw-copy-light.png) |
| F-113 | 深色导出复制按钮 | 切深色导出后断网打开 | 底色 `#262628`；两个代码块都有复制按钮，文案为“复制” | 通过 | [`F-113_export-html-raw-copy-dark.png`](../evidence/2026-12-15/F-113_export-html-raw-copy-dark.png) |
| F-113 | 脚本与协议保留 | 探针检查导出 DOM 与运行时 | 原文脚本/事件属性/iframe/form/`javascript:` 保留；脚本共 2 个（原文 1 + 导出器 1），无外链脚本 | 通过 | 探针 `PASS=518 FAIL=0` |
| F-113 | 复制回退与失败 | 模拟 clipboard 不可用、execCommand 返回 false | 回退复制成功显示“已复制”；回退失败显示“复制失败” | 通过 | 探针输出 |
| F-113 | 无 JS 与打印 | 禁用 JS 打开导出文件；打印媒体检查 | 正文可读、复制按钮 `display:none`；打印时 `.code-bar`/`.copy-btn` 隐藏 | 通过 | 探针输出 |
| F-104/F-57/F-95 | 导出回归 | 既有导出、CSS 裁剪、打印与 PNG/PDF 断言 | 全部保持通过 | 通过 | 探针与 run-all |

离线脚本输出：

```json
{
  "lightBytes": 15857,
  "darkBytes": 17480,
  "lightState": {
    "rawPreview": "undefined",
    "rawScript": "raw-ok",
    "clicked": "yes",
    "frame": true,
    "form": true,
    "jsHref": "javascript:void(0)",
    "scripts": 2,
    "externalScripts": 0,
    "buttons": 2,
    "copiedMatches": true,
    "label": "已复制",
    "body": "rgb(255, 255, 255)"
  },
  "darkState": {
    "rawScript": "raw-ok",
    "label": "复制",
    "body": "rgb(38, 38, 40)",
    "buttons": 2
  }
}
```

## 发现

- `sanitizeExport()` 已从 HTML 导出路径移除；导出文件脱离 mirador 的 Trust/CSP，
  Markdown 裸 HTML 的 `script`/事件属性/iframe/form/协议按原始 HTML 行为保留。
  mirador 服务端页面的 CSP/Trust 不变，预览页里脚本仍不执行（探针已验证
  `window.__miradorRawScript === undefined`）。这改变了 F-104 原先“导出前剥离可执行内容”
  的约定，已同步更新 features.md 与夹具说明。
- 导出器只追加一段白名单内联脚本（无外链），负责 Markdown 代码块复制：
  使用 `code.textContent` 复制原文，支持 `navigator.clipboard` 与 textarea +
  `document.execCommand('copy')` 回退，按钮有“已复制/复制失败”及 1.2 秒恢复。
- 导出 DOM 中重建 `.code-bar`/`.copy-btn`，并在 `collectExportCss` 之前完成，保证 CSS
  裁剪保留复制按钮样式；导出额外打印样式隐藏 `.code-bar`/`.copy-btn`。
- `<html class="no-export-js">` 初始隐藏复制按钮，导出脚本执行后移除；无 JS 时正文
  仍可读。独立 HTML 页面不注入复制 UI 的约束留给 F-114，本分支只作用于根 Markdown。

## 覆盖缺口

- 未在真机 Chromium 88 上执行导出文件；导出脚本只使用 ES5 语法和
  `createElementNS`/`classList`/`Promise` 等基线能力。
- 剪贴板成功/回退/失败路径在 headless 中通过覆写 API 验证，未做系统剪贴板真机人工确认。
- 内嵌独立 HTML 页面与递归 Markdown 页的复制按钮属于 #110 / F-114，尚未在本分支覆盖。

## 结论

通过。F-113 恢复了导出 HTML 的原始可执行内容行为，并为 Markdown 代码块提供离线可用的
复制按钮与完整状态/回退/无 JS/打印处理；F-104/F-95/F-57 原有回归保持通过。
