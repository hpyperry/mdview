# export-html-menu 复测夹具

对应「导出 HTML」选择菜单与离线包中文链接修复（F-119）。

## 启动

```bash
cargo build --release
target/release/mirador \
  --root tests/fixtures/export-html-menu/root \
  --trust \
  --host 127.0.0.1 --port 8307 --port-tries 0
```

夹具根：`tests/fixtures/export-html-menu/root/`。

## 复测入口

| 场景 | 操作 | 预期 |
|---|---|---|
| 导出菜单 | 打开 `/doc.md`，点击工具栏「导出 HTML」 | 弹出含「单文件 HTML」「离线包」的菜单，工具栏没有独立「导出离线包」按钮；菜单不超出视口 |
| 菜单关闭 | 按 Esc 或点击菜单外空白处 | 菜单收起，`aria-expanded="false"`；Esc 关闭后焦点回到「导出 HTML」按钮 |
| 单文件 HTML | 菜单选「单文件 HTML」 | 下载 `doc.html`，内嵌当前文档、中文链接目标、图片与样式，可离线打开 |
| 离线包 | 菜单选「离线包」 | 准备请求返回 200 与 token，下载 `doc.zip`；包含 `index.html`、`中文/标.md.html`、`pic.svg`、`_mirador/offline.css` 与 `_mirador/highlight.min.js`，不再提示「无法生成离线包」 |
| 安全模式 | `--safe` 启动后打开 `/doc.md` 并展开菜单 | 「离线包」选项禁用并说明当前模式下不可用；服务端离线接口仍拒绝 |
| 中文链接回归 | 导出含 `` `[说明](中文/标.md)` `` 的文档 | 不再因多字节字符切片 panic；下载包内链接为相对路径且可打开 |

自动化覆盖：Rust 单测（`src/offline.rs` 多字节链接提取与中文文档打包）、服务端单测（导出菜单标记、安全模式禁用、离线包含中文目标页）、`tests/browser-probe.mjs` 导出菜单与离线包断言。

关联测试报告：
[`docs/testing/reports/browser-report-2026-12-16-export-html-menu.md`](../../../docs/testing/reports/browser-report-2026-12-16-export-html-menu.md)。

截图证据：
[`docs/testing/evidence/2026-12-16/`](../../../docs/testing/evidence/2026-12-16/)。
