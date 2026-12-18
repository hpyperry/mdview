# 媒体预览岛 测试报告（2026-12-07）

- 关联：Issue [#85](https://github.com/hpyperry/mirador/issues/85) / F-105 / [ADR 0041](../../architecture/adr/0041-media-preview-island.md)
- 夹具：[`tests/fixtures/media-preview/README.md`](../../../tests/fixtures/media-preview/README.md)
- 类型：browser（含服务端断言）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-07 |
| 分支 / commit | `feat/comrak-baseline` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 158.0.8127.108（headless，CDP + 应用内浏览器） |
| 被测根 | `tests/fixtures/media-preview/`，`./target/debug/mirador --root tests/fixtures/media-preview --trust --port 8617` |
| 入口 | `/` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 单元 + 137 渲染兼容 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=424 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |

新增断言：

- 目录页 `媒体行带类型标记`、`媒体类型齐全`（image/video/audio）、`媒体预览岛已挂载`。
- `目录图片打开预览岛`、`目录图片地址正确`、`下载链接不打开预览岛`。
- 图片：`图片控件齐全`（缩小/放大/适应窗口/原始大小/旋转/网页全屏/全屏/关闭）、
  `默认不是全屏覆盖`、`面板半透明`、`面板跟随明暗主题`、`打开有入场动画`、`网页全屏铺满视口`、
  `网页全屏可退出`、`全屏按钮调用 Fullscreen API`、`放大改变百分比`、
  `旋转写入 transform`、`适应窗口恢复比例`、`关闭按钮生效`、`鼠标关闭不留下焦点框`、
  `Esc 取消关闭预览岛`、`键盘关闭把焦点还给图片链接`、
  `修饰键不打开预览岛`、`预览岛使用 modal`。
- 视频：`视频用原生控件`、`视频隐藏图片工具`、`Esc 关闭视频预览`。
- 音频：`音频用原生控件`。
- `媒体 URL 仍返回原字节`（fetch 校验 `image/png` 与 `video/mp4`）。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-105 | 图片查看器 | 点目录里的 `wide.png`，再放大到 125% | 居中、圆角、半透明面板，背后页面可见；文件名与完整工具条，图片居中、比例实时显示 | 通过 | [`media-image-viewer.png`](../evidence/2026-12-07/media-image-viewer.png) |
| F-105 | 深色主题 | 切深色后再打开图片 | 面板、工具条、按钮与舞台跟随深色 token，不再是固定黑底 | 通过 | [`media-image-viewer-dark.png`](../evidence/2026-12-07/media-image-viewer-dark.png) |
| F-105 | 网页全屏 | 点「网页全屏」 | 面板铺满视口、圆角归零，不触发系统全屏；再点恢复窗口 | 通过 | [`media-image-webfull.png`](../evidence/2026-12-07/media-image-webfull.png) |
| F-105 | 视频 | 点 `clip.mp4` | 原生 `<video controls>` 自动播放，工具条只剩全屏/关闭 | 通过 | [`media-video-viewer.png`](../evidence/2026-12-07/media-video-viewer.png) |
| F-105 | 音频 | 点 `tone.wav` | 原生 `<audio controls>` + 文件名卡片 | 通过 | [`media-audio-viewer.png`](../evidence/2026-12-07/media-audio-viewer.png) |
| F-105 | 快捷键与关闭 | `+/-/0/1/r/f/方向键`、Esc、遮罩、关闭按钮 | 缩放/适应/旋转/全屏/平移生效；Esc 与关闭后焦点回触发行 | 通过 | 探针断言 |
| F-105 | 原字节不变 | 直接访问 `/wide.png`、`/clip.mp4`，以及下载链接 | MIME 正确、内容原样；下载链接不弹岛 | 通过 | 探针 `媒体 URL 仍返回原字节` |
| F-105 | 无 JS | 禁用 JavaScript 打开目录页 | 媒体行是普通链接，直接打开原文件 | 通过 | `== no-JS baseline ==` 段 |

## 发现

- `zoom` 岛改名 `media` 后，旧的 `<dialog class="zoomdlg">` 测试全部要重写；新岛同时
  服务 Markdown 图片与目录媒体。
- 初版给舞台加了 `media-${kind}` 类，和图片元素自己的 `.media-image` 撞名，舞台被
  套上图片的 `display:block/max-width:none`，图片不居中也不缩放。改成
  `media-kind-${kind}` 后恢复 grid 居中。
- 关闭逻辑先依赖 `<dialog>` 的 `close` 事件清状态，快速连续打开时上一轮的 `close`
  会把新弹层关掉。改成关闭时同步清 `item`，Esc 走 `cancel` 事件，竞态消失。
- 音视频没有自定义控制器，`--safe`/无 JS/第二 origin 都不受影响：媒体 URL 始终原字节。
- 初版默认铺满视口、面板不透明，看起来像独立全屏页。改成居中窗口 + 半透明模糊后，
  背后页面仍然可见；系统全屏与网页全屏拆成两个按钮。
- 动画先做过四种原型（淡入上浮、弹性回弹、从触发点生长、模糊聚焦），最终选
  淡入上浮：220ms、10px 上浮、`.985` 缩放，`cubic-bezier(.2,.8,.3,1)`；关闭
  140ms 缩小淡出，遮罩 180ms 淡入。原型页用后删除，没有留在仓储里。
- 面板原来是写死的深色，浅色主题下和页面割裂。改用主题 token 后跟随明暗与预设；
  又把面板底色降到 `--media-bg` 浅色 18%/深色 30%，模糊 10px，工具条与舞台透明、
  遮罩 18%；面板顶部用 110px 的 `--media-scrim` 渐变从工具条淡入主体，去掉
  分隔线，背后目录行能明显透出来，按钮区也不再是硬边。
- 动画全部撤掉后，弹层打开/关闭是瞬时的，焦点与滚动行为不变。
- 关闭后目录行残留一圈蓝色 focus ring：点击链接会把焦点给 `<a>`，`<dialog>` 关闭时
  浏览器又把焦点还原给它。现在打开前先 `blur()`，鼠标关闭不主动 focus；只有 Esc/键盘
  取消才把焦点还给触发行。

## 覆盖缺口

- 无头浏览器里只能验证 `<video>/<audio>` 元素与控件存在，未验证真实解码播放与
  全屏切换；全屏需要人工点一次。
- 触屏双指缩放未实现，也未测；当前只支持滚轮、按钮与拖动。
- 快捷键只自动覆盖了 Esc 与按钮路径，`+/-/0/1/r/f/方向键` 的部分组合靠人工复测。
- 目录媒体行在 1100px 以下列宽的表现只做了目视，未加几何断言。

## 结论

通过。图片查看器功能完整，音视频走原生控件，媒体 URL 与原字节服务保持不变；
可以进入 PR 阶段。
