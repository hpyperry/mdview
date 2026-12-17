# Material 3 生产迁移复测文档

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 关联测试报告：[`browser-report-2026-12-17-material-design-migration.md`](../../../docs/testing/reports/browser-report-2026-12-17-material-design-migration.md)
- 原型画廊：[`docs/prototypes/material/`](../../../docs/prototypes/material/README.md) · 原型报告：[`browser-report-2026-12-17-material-prototype.md`](../../../docs/testing/reports/browser-report-2026-12-17-material-prototype.md)
- 证据：`docs/testing/evidence/2026-12-17/`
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

1. 目录页：打开 `/`，确认顶栏最左是 home 图标按钮、无品牌 M 标与 favicon 请求；浅蓝灰底色、白色主岛、彩色文件类型图标、文件夹使用 Material
   Symbols Rounded 图标；目录表头五列对齐，操作图标为圆形 M3 图标按钮。
2. 顶栏与外观：点击右上角外观按钮，浮层只显示固定「Material 3」风格与
   跟随系统/浅色/深色三组明暗按钮；切换深色后整站变为深色 token，刷新保持；
   检查 `:root` 的 `--bg`/`--surface`/`--accent` 为 `#eef1f8`/`#fdfcff`/`#005bc0`。
3. 文档页：打开 `/guide.md`，确认标题、链接、表格、引用块、提示块、代码块为 M3
   样式；代码块与源码字体为 Roboto Mono，界面与正文为 Roboto（中文回退系统字体）；
   主岛顶部操作图标使用 Material Symbols 字体；点击按钮可见 ripple/状态层；
   开启系统「减少动态效果」后动画与 ripple 关闭。
4. 源码页：打开 `/demo.rs`，确认行号 12px、语法高亮、右侧 minimap 与回顶按钮位置
   正确；页内查找与复制仍工作。
5. 导出：在文档页导出单文件 HTML 与离线包，确认 HTML 内含 3 个
   `data:font/woff2;base64,` 的 `@font-face` 且不引用 `/_assets/*.woff2`；离线包
   `_mdview/offline.css` 同样内嵌三套字体。
6. 字体资产：`curl -I 'http://127.0.0.1:8003/_assets/material-symbols-rounded.woff2?__mdview=asset'`
   返回 `font/woff2` 与 immutable 缓存头；无 `__mdview=asset` 时 404。
7. 窄屏：390px 宽度下目录、文档、源码页无横向溢出；顶栏、主岛与 TOC 行为符合
   F-50/F-56/F-110。
8. 大图预览：打开含 2400×1600 图片的文档并点击预览，图片应居中且完整落在预览舞台内。
9. 表格与打印：三列中短列不被压成竖排；打印/导出 PDF 时宽表格不被右侧裁切。
10. 导出图片：导出长文档 PNG，确认底部最后一行与底边留白完整、没有半行裁切。
11. 顶部间距：分别打开根目录 `/` 与子目录 `/sub/`，顶栏与主岛之间的距离应一致（38px）。
12. 清晰度：标题字重、图标平滑与顶栏/主岛头的背景不透明度应稳定，无小字发虚。
13. 顶栏图标：home、导航、搜索、外观四个按钮均为 32×32，左侧与右侧图标间距都为 4px，四个图标中心在同一水平线上。
14. 字体：界面与正文为 Roboto（中文系统回退），代码与源码行号/搜索片段为 Roboto Mono，图标为 Material Symbols Rounded；源码页行号与代码同字体（12px/21px 与 13px/21px）。
15. 图片预览关闭：打开任意图片预览后点击关闭，内容与背景应同步平滑淡出，不应出现闪白、闪暗或滤镜突然消失。

## 已知限制

- 图标字体约 5.2 MB，首次加载会有短暂字体切换；导出 HTML 不嵌入图标字体（仅正文
  使用 Roboto/Roboto Mono，正文不含界面图标）。
- 未做 Chromium 88 真机像素截图回归，仅通过 CSS 基线黑名单扫描与现代 Chrome 探针。

## 清理

停止临时服务，释放 8003 端口；删除临时生成的导出文件。夹具文件保留在仓库。
