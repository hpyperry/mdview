# 目录列表文件类型图标 测试报告（2026-12-16）

- 关联：Issue #126 / PR #130 / F-120
- 夹具：`tests/fixtures/file-type-icons/README.md`
- 类型：browser（含 Rust 单测、黑盒 HTTP、视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-16 |
| 分支 / commit | `feat/file-type-icons` @ 工作区 |
| 平台 | macOS 27.2.1 arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.60 |
| 被测根 | `tests/fixtures/file-type-icons/root`（`target/release/mirador --root ... --trust --port 8308`） |
| 端口 | 8325（截图临时服务） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 118 lib + 137 render_compat + 32 golden 通过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=329 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=577 FAIL=0 |
| 类型 / 静态检查 | `npm --prefix web run typecheck`、`cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings`、`node tests/check-css-baseline.mjs` | 通过 |

## 资源与体积

- 图标来源：`PKief/vscode-material-icon-theme` 5.41.0（MIT），commit
  `8d12ab25bf8ba6ba0de82496c8e0462f3538875c`，取 40 个常用 SVG 存入
  `assets/file-icons/`（原始合计约 22.7 KB），由 `src/file_icons.rs` 用
  `include_str!` 内联进二进制；仅添加 `file-type-icon` 类名/属性并给渐变 ID 加前缀。
- 发布二进制 `target/release/mirador`：接入前 9,054,528 字节 → 接入后 9,087,552 字节，
  增加 33,024 字节（约 32.3 KB），低于 100 KB 预算。
- 所有图标均为内联 SVG，无外部图标请求；`THIRD-PARTY-NOTICES.md` 已补充 MIT/版权/上游。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-120 | 浅色桌面 | 打开 `/` | 40 类代表后缀/文件名显示对应 Material 彩色图标，`REPORT` 类大写后缀同样匹配；未知与无后缀回退线性通用图标；文件夹保持线性文件夹图标 | 通过 | `../evidence/2026-12-16/file-type-icons-light.png` |
| F-120 | 深色主题 | 切到 Xcode 深色 | 彩色图标保留填充色、不丢 fill，在深色底块上清晰可辨 | 通过 | `../evidence/2026-12-16/file-type-icons-dark.png` |
| F-120 | 经典预设 | 切到经典浅色 | 图标填充色不变，大小/对齐与 Xcode 一致 | 通过 | `../evidence/2026-12-16/file-type-icons-classic.png` |
| F-120 | 窄屏 | 390px 打开 `/` | 类型图标 18px 居中，五列/移动布局不溢出、不错位 | 通过 | `../evidence/2026-12-16/file-type-icons-mobile.png` |
| F-120 | 行行为 | 查看 HTML/图片/视频/音频行 | HTML 仍有源码操作；媒体行保留 `data-media-*`；下载/更多菜单与 `data-file` 不变；文件夹打包入口不变 | 通过 | 浏览器探针断言 |
| F-120 | 映射与回落 | 单测/黑盒 | 扩展名大小写不敏感；Dockerfile/Makefile/.env/go.mod 文件名映射正确；未知后缀回落通用线性图标；SVG 内联自包含且无脚本/外链 | 通过 | `cargo test --lib file_icons`、`selftest-rust.sh` |

## 发现

- 通过项：`.file-icon .file-type-icon` 独立于 `.icon` 样式，避免全局 `fill:none`/`stroke:currentColor`
  破坏 Material SVG 的填充色；30px 底块内 18px 图标居中。
- 通过项：服务端列表模板只替换文件图标分支，`data-file`、`data-media-*`、源码入口、
  下载/更多菜单和文件夹行模板未受影响。
- 已知限制：只内联 40 个常用子集，NeoVim/Git/冷门语言等后缀回落通用线性图标；
  未全量搬运上游 911 个 SVG。

## 覆盖缺口

- 未在 Chromium 88 真机/旧内核上做像素级截图回归，只做 CSS 基线与现代 Chrome 视觉检查。
- 未对 40 个图标逐个做 WCAG 对比度数值审计；已通过浅色/深色/经典预设截图人工查看与
  浏览器断言确认填充色保留。

## 结论

- 通过；F-120 图标映射、布局、主题与体积预算均满足，可交付。
