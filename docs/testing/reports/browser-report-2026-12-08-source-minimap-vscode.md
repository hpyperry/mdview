# 源码页 VS Code 式缩略图（2026-12-08）

- 关联：F-107
- 夹具：[`source-minimap`](../../../tests/fixtures/source-minimap/README.md)、
  [`source-page-style`](../../../tests/fixtures/source-page-style/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `feat/comrak-baseline` @ `c1657e9` + 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根、`tests/fixtures/large-source-highlight/root` |
| 端口 | 8618 / 8003 / 8004 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=463 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | ok（3 stylesheets） |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 改了什么

旧实现把整个文件按 `scrollHeight` 压进可视高度，只画前后景两色的 1px 横条，
456 行会落到约 1.6px/行，面板里实际只用到 40–80px；视口框常驻且最小 18px，
原生滚动条被隐藏，切换 `data-style` 不重绘。

新实现按 VS Code 默认的 proportional 模式：120px 宽、2px/行、1px/字符、最多
120 列；从高亮后的 DOM 读取每个字符的语法颜色，按可视窗口绘制，长文件按
1024 行分块缓存。视口框高度按源码可视行数计算（约 70px），悬停或滚动时淡入；
点击/拖动/滚轮都能定位。原生滚动条属于 `.content-card`，会从页头一直画到
主岛底边，而且一旦着色就一直显示；现在 JS 挂载后隐藏原生滚动条，在正文区右侧
（页头下方、缩略图右侧）绘制 10px 自定义滚动条，默认隐藏，悬停或滚动时显示，
可拖动或滚轮定位。no-JS 不挂自定义轨道，原生滚动条仍可用。

查找框和回顶按钮从缩略图实际左边缘再向左留 14px（原来 8px）。

短文件内容不足一屏时在缩略图顶部按真实行数绘制，不显示视口框；主题、外观
风格和分块高亮变化都会触发重绘；900px 以下隐藏，源码页退回普通滚动。

复核时发现缩略图会从主岛底部露出：它是 `.main` 的绝对定位子元素，不在
`.content-card` 的圆角裁剪范围内；旧布局用 `getBoundingClientRect()` 在卡片
240ms 入场动画期间取 top/height，底部多出约 2px，方角会压到主岛圆角外面。
现在改用 `offsetTop/offsetLeft + clientTop/clientHeight` 计算，高度再减 8px，
底部与右侧都留在主岛内；探针新增 `minimap 不超出主岛`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-107 | 旧实现对比 | 打开 `/AGENTS.md?raw=1` | 旧版只有横条，面板右侧大面积空白 | 记录 | `../evidence/2026-12-08/source-minimap-before.png` |
| F-107 | 新版顶部 | 同上，悬停缩略图 | 缩小文字与语法色，视口框约 70px | 通过 | `source-minimap-top.png` |
| F-107 | 新版中段 | 滚到 50% | 视口框下移，缩略图窗口同步平移、只画附近内容 | 通过 | `source-minimap-mid.png` |
| F-107 | 深色 | 切深色 | 背景、文字色、视口框跟随 | 通过 | `source-minimap-dark.png` |
| F-107 | 短文件 | 打开 `/Cargo.toml?raw=1` | 顶部显示全文，无视口框 | 通过 | `source-minimap-short.png` |
| F-107 | 间距 | 打开查找并滚到底 | 查找框、回顶按钮均在缩略图左侧 14px | 通过 | `source-minimap-spacing.png` |
| F-107 | 长文件 | `/big.rs`（15001 行） | `data-lines=15001`，窗口从 0 开始，滚动后只换窗口 | 通过 | 探针断言 |
| F-107 | 点击/拖动 | 点 80% 位置、拖动视口框 | 跳转与连续定位 | 通过 | 探针断言 |
| F-107 | 语法色 | `/small.rs` | 画布上至少 4 种颜色 | 通过 | 探针断言 |
| F-107 | 滚动条 | 源码页 | 页头下方出现自定义滚动条，默认隐藏，滚动时显示 | 通过 | `source-minimap-scrollbar-scroll.png` · `source-minimap-scrollbar-rest.png` · 探针断言 |
| F-107 | 原生滚动条 | 旧版对比 | 原生滚动条从页头贯穿到底、常显；现在 JS 挂载时隐藏 | 记录 | `source-minimap-native-before.png` |

## 覆盖缺口

- 字符是用 1px 点近似 VS Code 的字形图集，不是逐像素 glyph atlas；在极低缩放下
  仍比真实字形粗，但已经不是色条。
- 只在 Chrome 158 上做了自动与视觉检查；Chromium 88 只由 CSS 基线 lint 覆盖，
  没有真机截图。
- 15001 行以内的分块路径有探针；更大的数十万行文件只做了分块缓存与 LRU 设计，
  没有真实性能基线和长任务断言。
- 悬停淡入/滚轮定位目前靠人工复测；自动断言覆盖了 slider 位置、点击、拖动和
  主题色，未单独断言 CSS transition 的透明度曲线。

## 结论

缩略图从“压缩条形码”改为 VS Code 式 proportional 文本缩略图：真实字符、语法色、
比例窗口、悬停视口框、可点击拖动；滚动条改为正文区内、默认隐藏的自定义轨道。
查找框与回顶按钮的间距从 8px 调到 14px。浏览器探针 463 项与全量本地套件通过。
