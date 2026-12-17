# Material 3 设计原型复测文档

- 关联：Issue [#132](https://github.com/hpyperry/mdview/issues/132) / F-121
- 关联测试报告：[`browser-report-2026-12-17-material-prototype.md`](../../../docs/testing/reports/browser-report-2026-12-17-material-prototype.md)
- 证据：`docs/testing/evidence/2026-12-17/`
- 夹具类型：README-only（本阶段不修改 Rust 服务与生产页面，不需要 `--root` 夹具）
- 被测入口：`docs/prototypes/material/index.html`

## 启动

```bash
# 仓库根目录
python3 -m http.server 4173 --bind 127.0.0.1
```

浏览器打开 `http://127.0.0.1:4173/docs/prototypes/material/index.html`。
不要用 `file://` 直接打开（字体与 iframe 会被浏览器 CORS 拦截）。

## 复测步骤

1. 画廊页：桌面 1440px 打开入口，确认 9 个页面卡片缩略图齐全，顶部可切换浅色/深色，
   「390px 预览」进入手机框预览。
2. 目录页：打开 `pages/directory.html`，确认彩色文件类型图标、五列表头与行操作对齐；
   点击右上外观按钮切换深色，确认色彩角色变化且不丢内容；点击导航按钮打开抽屉、
   遮罩关闭；点击行「更多」出现 M3 菜单；点击图片行预览打开媒体弹层并缩放/关闭；
   按钮出现 ripple。
3. 压缩包目录页：`pages/archive.html` 确认包信息横幅与「下载压缩包」按钮。
4. 文档页：`pages/doc.html` 在 1440px 下确认 TOC 岛与主岛同高、正文单列居中；
   1180px 左右出现 24px 细轨与悬停大纲；<1100px 出现内联目录；点击导出按钮出现 M3
   菜单；点击正文图片打开预览；复制按钮出现 Snackbar；390px 预览器内正文铺满且
   顶部内容不溢出。
5. 源码页：`pages/source.html` 确认 minimap、行号/高亮与底部状态条；点击查找按钮，
   输入 `root` 出现非 0/0 计数并高亮目标行。
6. HTML 源码页：`pages/source-html.html` 确认预览/源码分段按钮与说明条。
7. 搜索页：`pages/search.html` 确认页头搜索栏、结果分组与高亮；超出一屏可滚动。
8. Trust / 错误页：`pages/trust.html`、`pages/error.html` 确认居中面板与按钮。
9. 图标目录：`pages/icons.html` 初始显示 180 / 3949；搜索 `home` 结果只含 home 相关；
   点击图标出现「已复制图标名」Snackbar。
10. 浅色与深色对照：`pages/doc.html?theme=dark` 与 `?theme=light` 两套色板均正确；
    开启系统 `prefers-reduced-motion: reduce` 时无 ripple/动效。

## 自动化覆盖

- 原型 CSS Chromium 88 基线黑名单扫描（见测试报告）；
- CDP 交互断言 23 项（字体加载、主题、浮层、菜单、媒体、查找、复制、图标目录、
  390px iframe 隐藏评审条、无页面 JS 错误）；
- 文档链接检查 `node tests/check-doc-links.mjs`。

## 已知限制

- 原型使用静态假数据，不接后端；复制/导出/下载/继续搜索只做前端演示。
- 字体 5.2 MB 内嵌在原型 assets 中，生产接入步骤尚未执行（下一阶段）。
- 未做 Chromium 88 真机像素截图回归，只做 CSS 基线扫描与现代 Chrome 截图检查。

## 清理

停止本地静态服务器（Ctrl-C）。截图与缩略图为交付物，保留在仓库中。
