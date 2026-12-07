# 非文档页无阴影与源码行号 复测文档

- 关联：Issue #86 / #87 / F-106 / F-107
- 夹具根：本目录（README-only，复用现有源码夹具）
- 启动：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/large-source-highlight/root --trust --port 8003 --port-tries 0
# 小源码与目录页用仓库根：
./target/release/mdview --root . --trust --port 8004 --port-tries 0
```

- 入口：`/big.rs`（分块源码）、`/wide.txt`（长行文本）、`/src/render.rs`（仓库根的小源码）、
  `/`（仓库根目录页）
- 自动化覆盖：`tests/browser-probe.mjs` 的源码分块段（主岛无阴影、行号 12px、无分隔线、
  横向吸顶）；本页为人工视觉复测

## 背景

源码页的主岛一直带一层投影，行号栏是 13px、带 1px 分隔线。投影让非文档页看起来像
悬浮卡片，和铺满的源码/目录页不搭；行号在横向滚动时也会跟着代码滑走。

行号元素是 `<pre class="gutter">`，`assets/markdown.css` 里有一条全局 `pre { border: 1px }`，
所以只删 `border-right` 不够，必须显式 `border: 0`。

## 复测步骤

1. 操作：打开 `/big.rs`（大源码分块）。
   预期：主岛没有投影，只有 1px 描边；行号 12px、右对齐，行高与代码统一 21px；
   行号栏和代码之间没有竖线。

2. 操作：在源码区横向滚动（长行文件 `/wide.txt`）。
   预期：行号栏停在左侧不动，代码从它下面滑过；行号背景始终遮住滚动内容。

3. 操作：点某一行行号（`#L123`）。
   预期：目标行仍高亮，行号 hover 仍变强调色。

4. 操作：打开 `/`、`/search?__mdview=search`、`/src/render.rs`。
   预期：目录、搜索、小源码页的主岛都没有投影，只留描边。

5. 操作：看源码页右侧（窗口宽 ≥901px）。
   预期：出现 80px 宽的 minimap，只占内容区域、从页头下方开始；源码页不显示原生
   滚动条；按行画出缩略色块，注释更淡，中间有视口框；滚动时视口框同步移动。
   打开页内查找（工具栏放大镜）时，查找框停在 minimap 左侧，不盖住缩略图。
   滚动正文时视口框同步移动；点击 minimap 后段能跳过去；拖动能连续定位。

6. 操作：切到深色主题再看一遍。
   预期：行号、minimap、视口框与描边都跟随主题，没有残留的浅色块。

7. 操作：点工具栏放大镜打开页内查找，输入 `options`；再点一次放大镜。
   预期：第二次点击收起面板；输入框仍是 `options`，再点放大镜打开时结果次数不变；
   切换文件后查询随页面重置。

8. 操作：把源码滚到最底部，看右下角的回顶按钮。
   预期：按钮停在 minimap 左侧，两者之间有间隙，不压住缩略图。

9. 操作：把窗口收窄到 900px 以下，或打开 Markdown/目录页。
   预期：minimap 隐藏；非源码页完全不出现。

## 已知限制

- 分块源码的 `content-visibility: auto` 与 `position: sticky` 在 Chromium 86–97 的
  组合行为没有单独真机验证；不支持 `contain-intrinsic-*` 时走全量渲染。
- 行号宽度随位数增长，5 位以上行号会比 42px 更宽，属预期。
- 缩略图宽度与贴边距离由 `--minimap-width`/`--minimap-gap` 控制；改成别的值后，
  查找框与回顶按钮会按新宽度重新计算间距。

## 清理

- 停止临时服务，释放端口。
