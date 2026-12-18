# 非文档页无阴影与源码行号 测试报告（2026-12-07）

- 关联：Issue [#86](https://github.com/hpyperry/mirador/issues/86) / [#87](https://github.com/hpyperry/mirador/issues/87) / F-106 / F-107
- 夹具：[`tests/fixtures/source-page-style/README.md`](../../../tests/fixtures/source-page-style/README.md)
- 类型：browser（含服务端断言）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-07 |
| 分支 / commit | `feat/comrak-baseline` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 158.0.8127.108（headless，CDP + 应用内浏览器） |
| 被测根 | 仓库根 `--root .`、`tests/fixtures/large-source-highlight/root` |
| 入口 | `/src/render.rs`、`/big.rs`、`/`、`/search?__mirador=search` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 单元 + 137 渲染兼容 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=445 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |

新增断言（源码分块段）：`源码页主岛无阴影`、`行号 12px 且无分隔线`、
`行号列横向吸顶`、`源码页挂载 minimap 岛`、`minimap 有图形与视口框`、
`minimap 视口跟随滚动`、`minimap 点击跳转`、`minimap 不覆盖页头`、`查找框让开 minimap`；
文档页另有 `查找面板打开`、`查找有结果`、`再次点击查找按钮收起`、`收起后保留查询`、
`重开保留结果次数`；Markdown 源码段有 `Markdown 源码高亮不跨行`、
`Markdown 粗体按行识别`、`源码内容止于缩略图左侧`；源码段另有 `回顶按钮让开 minimap`；小源码段另有
`行号行高与代码一致`、`末行也有行号`；文档页有 `文档页不挂 minimap`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-106 | 小源码页 | 打开 `/src/render.rs` | 主岛无阴影、只留描边；行号 12px、无竖线；行号与代码基线对齐 | 通过 | [`source-page-style.png`](../evidence/2026-12-07/source-page-style.png) |
| F-106 | 目录与搜索页 | 打开 `/`、`/search?__mirador=search` | 主岛无阴影，列表/结果区只留描边 | 通过 | [`non-doc-card-flat.png`](../evidence/2026-12-07/non-doc-card-flat.png) |
| F-106 | 分块源码 | 打开 `/big.rs`，横向滚动长行文件 | 行号栏 `position: sticky`、不随代码滑走；仍可点 `#L<n>` 高亮 | 通过 | 探针 `行号列横向吸顶` |
| F-106 | 深色主题 | 切深色后看源码页 | 行号、minimap、视口框与描边跟随主题 | 通过 | 人工目视 |
| F-107 | 源码 minimap | 打开 `/src/render.rs`，滚动到 45%，再打开页内查找 | 右侧 128px 缩略图只占内容区域；查找框右移让开缩略图；原生滚动条在源码页隐藏；视口框跟随滚动；回顶按钮左移不重叠 | 通过 | [`source-minimap.png`](../evidence/2026-12-07/source-minimap.png) |
| F-107 | 回顶按钮避让 | 源码页滚到最底 | 回顶按钮在缩略图左侧，二者不重叠，留出约 46px 间隙 | 通过 | [`source-minimap-totop.png`](../evidence/2026-12-07/source-minimap-totop.png) |
| F-109 | Markdown 源码高亮 | 打开 `/AGENTS.md?raw=1`，看含 `**加粗**` 与超长引用的段落 | 没有跨行 italic/加粗块；`**...**` 按行高亮；超长行在缩略图左侧截止 | 通过 | [`markdown-source-highlight.png`](../evidence/2026-12-07/markdown-source-highlight.png) |
| F-108 | 页内查找切换 | 点放大镜打开，输入 `options`，再点一次收起，再点打开 | 第二次点击收起；查询与次数保留，重开后结果次数一致 | 通过 | [`find-panel-toggle.png`](../evidence/2026-12-07/find-panel-toggle.png) |
| F-107 | 点击/拖动定位 | 点 minimap 80% 处、拖动视口框 | 正文跳到接近文末/连续滚动 | 通过 | 探针 `minimap 点击跳转`、`minimap 视口跟随滚动` |
| F-107 | 非源码页 | 打开 Markdown/目录页、收窄到 900px 以下 | 不渲染 minimap | 通过 | 探针 `文档页不挂 minimap`、人工目视 |

## 发现

- 行号是 `<pre class="gutter">`，`assets/markdown.css` 里有全局 `pre { border: 1px }`；
  只删 `border-right` 会残留其余三边和右侧 1px，必须显式 `border: 0`。这一点已补进
  `AGENTS.md` 的源码页坑位。
- 行号从 13px 降到 12px 后，`line-height: 1.65` 只有 19.8px，而代码是 13px/21px。
  行高不一致会让行号逐行错位并提前“用完”，表现就是文件后段没有行号。
  现在两侧统一 21px，末行行号与代码末行对齐。
- 行号宽度 46px 收到 42px 后，5 位行号仍能放下；再长会自然变宽。
- 阴影只从非文档页移除；Markdown 文档页的卡片投影保持不变。

## 覆盖缺口

- Chromium 86–97 下 `content-visibility: auto` 与 `position: sticky` 的组合没有真机
  验证；不支持 intrinsic size 的引擎走全量渲染。
- 横向滚动吸顶只做了样式断言与目视，没有逐像素几何断言。
- minimap 是简化版：按行长度与缩进画单色条，不做 VS Code 的 token 级着色；
  超长文件按像素行聚合，不保证每一行都单独可见。
- 初版把 minimap 高度算成「主岛高度 − 页头高度」，而原生滚动条按主岛全高算，两个
  滚动指示器错位；改成全高对齐后，视口框又会盖到页头上。最终改为只占内容区域、
  从页头下方开始，并在源码页隐藏原生滚动条，避免两个指示器同时存在。
- 宽度先 64 → 80px，再按 VS Code 的默认值定到 128px（`editor.minimap.maxColumn` 120 +
  8px gutter）；页内查找框原来固定 `right: 30px`，会和
  缩略图重叠，源码页改为 `right: 96px`，留出 8px 间隙。
- 源码页对 Markdown 用 highlight.js 整篇着色时，`_kind` 这类代码里的下划线会和很远
  后面的 `_` 配成强调，一个 `hljs-emphasis` 跨几十行，后面的 `**加粗**` 全被吞掉。
  主线程与 Worker 都改成按行高亮 Markdown，强调不跨行，粗体能正常识别。
- 超长行会画到右侧缩略图下面。现在源码内容区右侧留出缩略图宽度 + 间距 + 8px，
  长行在源码区内部横向滚动，不再压到缩略图。
- 回顶按钮是 `position: fixed; right: 22px`，按视口定位；缩略图按主岛右边缘定位。
  源码页曾把按钮写死到 150px、查找框写死到 96px，缩略图加宽或换断点就会再次
  重叠。现在宽度/边距来自 `--minimap-width` 与 `--minimap-gap`，回顶按钮与查找框
  的 `right` 由缩略图实际左边缘在 layout 时算出来，改宽度或窗口尺寸都会重新对齐。
- 页内查找按钮原来第二次点击只是重新聚焦，不会收起。现在改成开关式；关闭时只
  隐藏面板并清掉当前高亮，输入框与次数保留，重开按原查询重新标记。

## 结论

通过。非文档页主岛改为描边、无投影；行号更小、无分隔线并横向吸顶，深浅主题都跟随。
