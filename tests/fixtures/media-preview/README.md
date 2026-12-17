# 媒体预览岛 复测文档

- 关联：Issue [#85](https://github.com/hpyperry/mdview/issues/85) / F-105 / [ADR 0041](../../../docs/architecture/adr/0041-media-preview-island.md)
- 关联测试报告：[browser-report-2026-12-07-media-viewer.md](../../../docs/testing/reports/browser-report-2026-12-07-media-viewer.md)
- 关联最新修复报告：[browser-report-2026-12-17-material-design-migration.md](../../../docs/testing/reports/browser-report-2026-12-17-material-design-migration.md)
- 夹具根：`tests/fixtures/media-preview/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/media-preview --trust --port 8003 --port-tries 0
```

- 入口：`/`（目录页）、`/demo.md`（媒体嵌入用例）
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== media viewer ==` 段与图片段、`src/server.rs` 的目录行断言；本页为人工视觉复测

## 文件

`demo.md` 把 Markdown 里能嵌入媒体的写法集中摆出来：图片语法、引用式图片、
链接到媒体文件、裸 HTML `<video>/<audio>/<img>`、链接里包图片、带标题的图片。
当前只有图片语法与裸 `<img>` 会弹预览岛；媒体链接、裸 `<video>/<audio>` 保持原样。

| 文件 | 类型 | 用途 |
|---|---|---|
| `wide.png` | 800×450 彩条图 | 检查适应窗口、1:1、缩放、旋转、拖动 |
| `pixel.png` | 64×64 纯色图 | 小图不放大（适应窗口上限 1:1） |
| `clip.mp4` | 320×180、1 秒、纯蓝 | 原生 `<video controls>` 与全屏 |
| `tone.wav` | 440Hz、0.4 秒 | 原生 `<audio controls>` |

## 复测步骤

1. 操作：打开 `/`，看四个媒体行的图标与普通文件行是否对齐。
   预期：图片行用图片图标，视频/音频仍用文件图标；大小、时间、下载列不移动。

2. 操作：左键点 `wide.png`。
   预期：弹出居中、圆角、半透明的预览面板，背后目录行清楚可见；顶部 110px 渐变
   从工具条淡入图片区，没有分隔线；约 220ms 淡入上浮入场，关闭时缩小淡出；
   浅色主题是浅色面板，切深色后面板变深色，不再固定黑色；
   顶部显示文件名与「− 100% + 适应 1:1 旋转 网页全屏 全屏 关闭」；图片居中，比例 100%。

3. 操作：点「放大」两次、再滚轮缩放。
   预期：比例上升到 156% 左右并继续增加；滚轮以指针位置为中心放大；图片超出舞台后可拖动平移。

4. 操作：点「旋转」「1:1」「适应窗口」。
   预期：每次都按 90° 递增；1:1 回到 100%；适应窗口回到适配比例（大图缩小、小图不放大）。

5. 操作：点「网页全屏」再点一次；点「全屏」退出；按 `+`、`-`、`0`、`1`、`r`、`w`、`f`、方向键、Esc。
   预期：网页全屏立即铺满视口且不触发系统全屏，可再点恢复窗口；全屏走浏览器 Fullscreen API；
   缩放、适应、1:1、旋转、平移都生效；Esc 关闭并把焦点还给 `wide.png` 行。
   再点「关闭」按钮关闭，列表行不应留下蓝色焦点框。

6. 操作：点 `clip.mp4`。
   预期：岛内出现原生视频控件并自动播放；工具栏只剩「网页全屏」「全屏」「关闭」，没有缩放按钮。

7. 操作：点 `tone.wav`。
   预期：岛内出现原生音频控件与文件名；按 Esc 关闭。

8. 操作：Ctrl/⌘ 点击图片行、点行内「下载」。
   预期：不弹岛；前者在新标签打开原图，后者下载原文件。

9. 操作：直接访问 `/wide.png`、`/clip.mp4`，再用 `<img src="/wide.png">`（Markdown 正文）查看。
   预期：都是原字节，MIME 正确；媒体预览不改变任何子资源响应。

10. 操作：禁用 JavaScript 后打开 `/`，点媒体行。
    预期：普通链接，直接打开原文件。

11. 操作：启动 `mdview --root . --trust --max-preview 1K`，把一个超过 1 KB 的
    PNG/MP4/WAV 放进根目录，打开 `/` 点击媒体行，再直接访问媒体 URL。
    预期：目录行仍弹出预览岛；直接访问返回原字节与正确 MIME、不带附件头；
    点「下载」或访问 `?download=1` 才返回 `Content-Disposition: attachment`。
    同一根目录下超过 1 KB 的 `.md`/`.txt`/源码仍强制下载，`?raw=1` 也不能绕过。

## 已知限制

- 只识别扩展名白名单：图片 png/jpg/jpeg/gif/webp/avif/bmp/ico/svg，视频 mp4/m4v/webm/ogv/mov，音频 mp3/wav/ogg/oga/flac/m4a/aac/opus。
- 音视频播放能力完全依赖浏览器，未做格式转码或回退提示。
- 关闭弹层后不保留缩放比例与旋转角度；网页全屏状态也随之复位。
- 拖动没有边界限制，可以把图片拖出可视区后用「适应窗口」找回。

## 清理

- 停止临时服务，释放端口。
