# 导出 HTML 图片离线内嵌与导出限制参数测试报告（2026-12-15）

- 关联：Issue [#108](https://github.com/hpyperry/mirador/issues/108) / F-112 / F-104 / F-95
- 夹具：[`tests/fixtures/export-html-image-inline/README.md`](../../../tests/fixtures/export-html-image-inline/README.md)
- 类型：browser（含 Rust 单测、黑盒 HTTP 与 file:// 离线视觉检查）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `feat/export-html-image-inline` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless，CDP） |
| 被测根 | `tests/fixtures/export-html-image-inline/` |
| 端口 | 临时空闲端口 / 黑盒默认随机端口 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 单测/渲染/集成 | `cargo test` | 108 + 137 + golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=312 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=504 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增浏览器探针断言（`== export image inline ==` 段）：
PNG/GIF/SVG/JPEG 的 MIME 前缀与原始字节逐字节比对、GIF 动画头保留、SVG 保留
`<svg` 文本、裸 HTML `<img>` 与 `<picture>` 内嵌、`srcset`/`source` 候选内嵌并保留
`1x/2x` 描述符、`data:image` 原样保留、导出图片不指向原服务器、缺失/外链/超 50 MB
预算图片回退绝对 URL、超预算后的正常图片仍内嵌。

新增服务端/黑盒断言：
`data-export-max-bytes="52428800"`、`data-export-max-pages="50"` 默认值；启动参数
`--export-max-bytes 1K --export-max-pages 3` 注入页面为 `1024`/`3`；CLI 大小解析
与默认值单测。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-112 | 浅色导出图片离线 | `/doc.md` 点「导出 HTML」，断网用 `file://` 打开 | PNG/GIF/SVG/JPEG 与裸 HTML、picture 图片全部显示，`img src` 为原 MIME data URI | 通过 | [`F-112_export-html-image-inline-light.png`](../evidence/2026-12-15/F-112_export-html-image-inline-light.png) |
| F-112 | 深色导出图片离线 | 切深色导出后断网打开 | 8 张图片均 `naturalWidth>0`，底色 `#262628` | 通过 | [`F-112_export-html-image-inline-dark.png`](../evidence/2026-12-15/F-112_export-html-image-inline-dark.png) |
| F-112 | 原字节保真 | 探针逐字节比对 data URI 解码结果与原文件 | 字节与文件一致，GIF 仍为 `GIF89a` 动画字节，SVG 仍是矢量文本 | 通过 | 探针输出（`PASS=504 FAIL=0`） |
| F-112 | 失败与预算回退 | `/fallback.md` 含缺失图、外链、超 50 MB 响应 | 三者保留绝对 URL，后续图片仍内嵌，导出成功 | 通过 | 探针输出 |
| F-112 | 命令参数限制 | `--export-max-bytes 1K --export-max-pages 3` 启动 | 页面按钮带 `data-export-max-bytes="1024"`、`data-export-max-pages="3"` | 通过 | `selftest-rust.sh` PASS=312 |
| F-104 | CSS 裁剪与导出回归 | 既有 `导出 HTML` 断言 | 外壳 CSS 仍被裁剪、主题/代码高亮保留 | 通过 | 探针输出 |

离线脚本输出：

```json
{
  "lightMimes": ["image/gif", "image/jpeg", "image/png", "image/svg+xml"],
  "darkMimes": ["image/gif", "image/jpeg", "image/png", "image/svg+xml"],
  "lightBytes": 16362,
  "darkBytes": 17985,
  "lightState": { "images": 8, "body": "rgb(255, 255, 255)" },
  "darkState": { "images": 8, "body": "rgb(38, 38, 40)" }
}
```

检查时通过 CDP `Network.setBlockedURLs` 阻断全部 `http://*`/`https://*` 后打开
`file://` 导出文件，8 张图片均从本地 data URI 加载成功。

## 发现

- 原 `inlineImages()` 通过 canvas 统一转 PNG，导致 GIF 变静态、SVG 被栅格化、JPEG/WebP
  膨胀；改为 fetch 原始字节 + `FileReader.readAsDataURL` 后保留原始 MIME 与字节。
- 默认 Strict CSP 的 `connect-src 'self'` 会拦截外链 fetch，因此默认安全级别下外链图片
  会按“尽力失败”回退为绝对 URL；这是预期边界，外链图片在放宽 CSP（如安全级别 2）
  且允许 CORS 时才可能内嵌。
- 单 HTML 导出限制做成命令参数：`--export-max-bytes`（默认 `50M`，支持 K/M/G，`0`
  不限制）和 `--export-max-pages`（默认 `50`，`0` 不限制），通过 `#export-html`
  按钮的 `data-export-max-bytes`/`data-export-max-pages` 传给前端；PNG/PDF 导出不经过
  该预算。
- 图片抓取按 DOM 顺序串行，超出剩余预算时立即回退绝对 URL，不读取/编码超大 blob；
  同一导出内的图片共享 50 MB（或自定义）预算。

## 覆盖缺口

- 外链 CORS 允许时的成功内嵌未在默认 Strict CSP 探针里覆盖（被 `connect-src 'self'`
  拦截）；代码路径已实现 fetch+CORS，失败回退已覆盖。
- 未在真机 Chromium 88 上重跑导出；使用 `AbortController`/`FileReader`/`TextDecoder`
  均为基线内 API。
- 未针对极大数量图片（数百张）做性能基准；预算测试使用假响应验证超限分支。

## 结论

通过。F-112 已按原字节保留图片格式与动画/矢量，失败/超限降级稳定，单 HTML 导出限制
可通过命令行参数配置；F-104/F-95 原有行为保持通过。
