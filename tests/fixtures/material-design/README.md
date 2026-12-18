# Material 3 统一设计语言生产复测文档

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 关联测试报告（仓库文档）：`docs/testing/reports/browser-report-2026-12-18-material-unified-production.md`
- 原型（仓库文档）：`docs/prototypes/material-unified/README.md`
- 证据：`docs/testing/evidence/2026-12-18/material-unified-production/`
- 文档内链：[guide.md](guide.md)、[子文档](sub/child.md)（用于验证导出 HTML/离线包把可达 Markdown 内嵌为 HTML）
- 夹具根：`tests/fixtures/material-design/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/material-design --trust --port 8003 --port-tries 0
```

- 入口：`/`、`/guide.md`、`/demo.rs`、`/notes.txt`、`/sub/`、`/demo.rs?raw=1`
- 自动化覆盖：`cargo test`、`tests/check-css-baseline.mjs`、`tests/selftest-rust.sh`、
  `tests/browser-probe.mjs`、`tests/smoke-artifact.sh`

## 复测步骤

1. 目录页：打开 `/`，确认顶栏最左是 40×40 圆形 home 图标按钮、无品牌标与 favicon 请求；
   蓝灰冷灰背景、surface-container-low 主岛与 28px 圆角；文件类型按后缀/文件名显示
   各自的内嵌单色 Material Design Icons 图标（Markdown、Rust、TOML、图片、ZIP、PDF 等
   40 种，`currentColor`），全部放在同一个 40px 中性 `surface-container-highest`
   圆角底块内，不按文件类别区分底色；未知后缀回退单色 draft，文件夹使用 Material
   Symbols folder 且共用同一底块；目录五列对齐，操作图标 40×40 圆形。
2. 顶栏与外观：点击右上角外观按钮，浮层只显示固定「Material 3」与
   跟随系统/浅色/深色；切换深色后整站变为蓝灰炭黑 token，刷新保持；
   检查 `:root` 的 `--bg`/`--surface`/`--accent` 为 `#F8F9FB`/`#F8F9FB`/`#4F5F73`，
   深色为 `#121417`/`#121417`/`#B9C8DD`。
3. 文档页：打开 `/guide.md`，确认主岛顶部是带图标的 tonal 元信息 chips（Markdown
   为 primary-container 高亮），正文标题 500 字重，表格只有横向分隔线与圆角 tonal 容器，
   引用/提示块为 M3 tonal 容器，代码块圆角与复制按钮生效；点击操作按钮可见状态层与 ripple。
4. 源码页：打开 `/demo.rs`，确认行号/源码对齐、Roboto Mono、minimap、回顶按钮与
   带图标元信息 chips；页内查找与复制仍工作。
5. 搜索页：打开 `/search?__mdview=search&q=Material`，确认 M3 搜索条、结果分组
   圆角容器、高亮 mark 与继续搜索按钮。
6. 压缩包：在含 ZIP 的目录打开压缩包虚拟目录页，确认下载压缩包按钮与包内条目列表。
7. 导出：在 README.md 导出单文件 HTML 与离线包，确认可达的 `guide.md`、`sub/child.md`
   被内嵌为 HTML 页面（单文件链接为 `#p2`/`#p3`，离线包生成 `guide.md.html` /
   `sub/child.md.html` 且链接不再指向 `.md`）；`guide.md` 里的 `[子目录](sub/)`
   在单文件跳到 `#pN` 目录列表页、离线包生成 `sub/index.html`，列表中的
   `child.md` 指向 `sub/child.md.html`/`child.md.html`；按文档实际用到的字体内嵌
   `data:font/woff2;base64,`（README 含代码无斜体时为 2 套，含斜体与代码时为 3 套），
   离线包 `_mdview/offline.css` 同样按需内嵌并采用 Deflate 压缩；深色导出保留
   `--md-sys-color-surface: #121417`。
8. 窄屏：390px 宽度下目录、文档、源码页无横向溢出；顶栏按钮仍为 40×40；主岛元信息
   隐藏编码与时间可选 chips，操作收进更多菜单；TOC 行为符合 F-50/F-56/F-110。
9. 表格与打印：三列中短列不被压成竖排；打印强制浅色（正文 `#1B1C1E`）且宽表格不被裁切。
10. 媒体预览：打开含图片的文档或媒体目录行，预览岛居中、工具条按钮可见、关闭动画平滑。
11. 顶部间距：分别打开根目录 `/` 与子目录 `/sub/`，顶栏与主岛之间的距离恒为 38px。
12. 外观持久化：切换浅色/深色后刷新保持；localStorage 写入失败仍可切换。
13. 减少动态效果：开启系统 `prefers-reduced-motion: reduce` 后动画与 ripple 关闭。

## 已知限制

- 图标字体约 5.2 MB，首次加载会有短暂字体切换；导出 HTML 不嵌入图标字体（仅正文
  使用 Roboto/Roboto Mono，正文不含界面图标）。
- 未做 Chromium 88 真机像素截图回归，仅通过 CSS 基线黑名单扫描与现代 Chrome 探针。

## 清理

停止临时服务，释放 8003 端口；删除临时生成的导出文件。夹具文件保留在仓库。
