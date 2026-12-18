# 图标与字体接入方案（原型 → 生产）

关联：[项目梳理](material-design-audit.md) · [ADR 0045](../architecture/adr/0045-unified-material-3-language.md) ·
原型图标目录：`docs/prototypes/material/pages/icons.html`

> 2026-12-18 更新：生产文件图标已改为 40 个 Material Design Icons（Pictogrammers，
> 单色 `currentColor`）+ 统一中性 40px 底块，见 ADR 0045；本文下方为 2026-12-17
> 接入时的历史记录，保留供追溯。

## 目标

1. 全量引入 Material Symbols Rounded（3,949 个图标）作为界面图标体系，离线可用、零外部请求。
2. 全站字体统一为 Roboto（界面/正文）与 Roboto Mono（代码/源码/行号），中文回退系统字体。
3. 保留现有 40 个彩色文件类型图标（`assets/file-icons/`，`vscode-material-icon-theme`）。
4. 继续保持单文件二进制与 Chromium 88 基线。

## 已确认来源与许可

| 资产 | 来源版本 | 许可 | 原型内文件 | 体积 |
|---|---|---|---|---|
| Material Symbols Rounded 可变字体 | npm `material-symbols@0.51.0` | Apache-2.0 | `assets/fonts/material-symbols-rounded.woff2` | 5,440,120 B |
| 全量图标名清单 | 同上 `index.d.ts` 提取 | Apache-2.0 | `docs/prototypes/material/assets/icons.js`（3,949 个名称） | ~60 KB |
| Roboto 可变字体（拉丁子集，正体/斜体） | `@fontsource-variable/roboto@5.3.1` | OFL 1.1 | `assets/fonts/roboto-latin-wght-normal.woff2`、`assets/fonts/roboto-latin-wght-italic.woff2` | 43,136 B / 47,208 B |
| Roboto Mono 可变字体（拉丁子集） | `@fontsource-variable/roboto-mono@5.3.1` | OFL 1.1 | `assets/fonts/roboto-mono-latin-wght-normal.woff2` | 32,796 B |
| 许可全文 | 各包 `LICENSE` | — | `assets/fonts/LICENSE-*.txt` | — |

中文不打包字体，回退 `PingFang SC` / `Hiragino Sans GB` / `Microsoft YaHei` /
`Noto Sans CJK SC`。字体文件均来自 npm 固定版本，升级时必须同步 LICENSE 与
`THIRD-PARTY-NOTICES.md`。

## 原型已验证

- `tokens.css` 已用 `@font-face` 声明四套字体并加载成功（CDP 断言
  `document.fonts.check` 通过）。
- 图标目录页按名称搜索 3,949 个图标、分批渲染（180/批 + 滚动续载）、点击复制图标名。
- 所有原型页面（目录/压缩包/文档/源码/HTML 源码/搜索/Trust/错误）使用同一套 token、
  组件与图标字体，暗色/390px/细轨状态已截图检查。
- 原型 CSS 通过 Chromium 88 基线黑名单扫描（见测试报告）。

## 生产接入结果（2026-12-17 已完成）

以下步骤已落地到 `src/assets.rs`、`src/server.rs`、`web/src/styles/app.css`、
`web/src/icons.tsx`、`web/src/islands/export.ts`、`src/offline.rs` 与
`THIRD-PARTY-NOTICES.md`；字体文件位于 `assets/fonts/`，原型通过相对路径复用同一份。
实际验证见 [`browser-report-2026-12-17-material-design-migration.md`](../testing/reports/browser-report-2026-12-17-material-design-migration.md)。

原始接入步骤保留如下供维护参考：

1. **资产迁移**：把 `docs/prototypes/material/assets/fonts/` 的四个 woff2 与三份
   LICENSE 移到 `assets/fonts/`；`assets/icons.js` 只用于原型评审页，不进入生产依赖。
2. **Rust 嵌入与路由**：
   - `src/assets.rs` 新增
     `MATERIAL_SYMBOLS_FONT: &[u8] = include_bytes!("../assets/fonts/material-symbols-rounded.woff2")`
     以及 Roboto / Roboto Mono 常量，并全部加入 `asset_version()` 的 FNV-1a 哈希；
   - `asset_or_file` 白名单增加字体文件名，返回 `font/woff2` 与既有 immutable 缓存头；
     内部 URL 仍必须带 `?__mdview=asset&v=<hash>`。
3. **CSS 注入版本号**：`tokens.css` 的 `@font-face` 使用
   `url("/_assets/<font>.woff2?__mdview=asset&v=__MDVIEW_ASSET_VERSION__")` 占位符；
   服务端返回 `app.css` 时替换为当前 `asset_version()`（或在构建时生成同样效果），
   避免字体 URL 被 immutable 缓存锁在旧版本。
4. **图标迁移**：
   - 新增统一的 `Icon` 渲染：服务端 `icon(name)` 输出
     `<span class="material-symbols-rounded icon" aria-hidden="true">symbol_name</span>`，
     建立旧名 → Symbols 名映射表（如 `panel` → `menu`、`palette` → `palette`、
     `copy` → `content_copy`、`more` → `more_vert`、`check` → `check`、`delete` 等）；
   - `web/src/icons.tsx` 的 `IconName` 类型与映射改为 Symbols 名，Preact 组件输出同一
     种 `<span>`；删除 18 + 25 个手写 SVG（保留 `file_icons.rs` 的彩色文件图标）；
   - 图标尺寸统一通过 `.icon` 的 18/20/22/24px 档位与 `--icon-fill` /
     `--icon-weight` 控制；不使用内联 SVG 路径。
5. **字体排版**：正文/界面/标题用 Roboto，代码/源码/行号用 Roboto Mono；中文回退
   系统字体栈；移除 `--vscode-editor-font-family` 的系统等宽首选。
6. **导出**：
   - 单文件 HTML 导出嵌入 Roboto 正体/斜体与 Roboto Mono 的拉丁子集（data URI），
     不嵌入 5.2 MB 的 Material Symbols 字体（导出正文不含界面图标；若裸 HTML 使用
     `.material-symbols-rounded` 则保留名称文本并提示）；
   - 离线包同样在 `_mdview/` 中写入两套字体与 `@font-face`；
   - 更新 `export.ts` 的 CSS 裁剪白名单与 `offline.rs` 的 `OFFLINE_EXTRA_CSS`，
     保留新的 token/@font-face。
7. **许可与体积**：
   - `THIRD-PARTY-NOTICES.md` 增加 Material Symbols（Apache-2.0）与 Roboto /
     Roboto Mono（OFL 1.1）来源、版本、版权与许可文件路径；
   - 单文件二进制预计增加约 5.5 MB（字体 5.56 MB 减去删除的内联图标 SVG）；
     导出 HTML 预计增加约 170 KB（base64 字体）。`docs/guides/build-hygiene.md`
     与性能/体积断言同步更新。
8. **CSS token 迁移**：`docs/prototypes/material/styles/tokens.css` 迁入
   `web/src/styles/tokens.css`（由 `app.ts` 引入），`material.css` 的组件规则并入
   `app.css` 或拆分后由 `web/build.mjs` 打包；删除 `data-style="xcode|classic"`
   与 `mdview-style` 存储逻辑；`check-css-baseline.mjs` 改为校验唯一 Material
   色板的系统/手动深色一致。
9. **测试**：
   - 资产路由：字体 MIME、缓存头、版本 hash、无标记 404；
   - CSP：确认 `font-src 'self'` 下页面无 console violation；
   - `tests/check-css-baseline.mjs` 扫描新样式并校验深色双写一致；
   - 浏览器探针更新图标选择器（`.icon` 文本连字）、外观浮层（移除风格组）、
     字体加载、ripple/动效与 `prefers-reduced-motion`；
   - 黑盒/单测更新导出 HTML 内嵌字体、外观状态与页面 HTML 中的图标输出；
   - 性能预算记录新二进制与首屏字体加载指标。

## 原型阶段的已知简化

- 原型的「查找」「复制」「导出」「分页继续搜索」「打包下载」等只做前端演示与静态
  假数据，不接后端。
- 原型页面用 `?theme=light|dark|system` 与 `localStorage` 演示明暗切换，生产沿用
  现有 `mdview-theme` 存储键与 `data-theme` 机制。
- 导出 HTML 的内嵌字体尚未在原型中实现（原型不是导出产物），实现阶段按第 6 步
  处理。
- 图标字体 5.2 MB，首次加载会有短暂字体切换（`font-display: block` 用于图标，
  `swap` 用于 Roboto）；实现阶段在首屏模板中只引用必需图标名，并评估 preload。
