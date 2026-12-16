# file-type-icons 复测夹具

对应目录列表按后缀显示 Material Icon Theme 常用子集图标（F-120）。

## 启动

```bash
cargo build --release
target/release/mdview \
  --root tests/fixtures/file-type-icons/root \
  --trust \
  --host 127.0.0.1 --port 8308 --port-tries 0
```

夹具根：`tests/fixtures/file-type-icons/root/`。

## 复测入口

| 场景 | 操作 | 预期 |
|---|---|---|
| 类型图标 | 打开 `/` | 每个代表后缀显示对应彩色图标（40 类：Markdown/JSON/JS/TS/Python/Go/Rust/Java/Kotlin/C/C++/C#/Ruby/PHP/Lua/Shell/HTML/CSS/Sass/Less/XML/YAML/TOML/设置/Docker/Makefile/归档/JAR/EPUB/PDF/Word/PowerPoint/表格/图片/SVG/音频/视频/字体/文本/数据库）；大小写混用如 `UPPER.PDF` 仍用 PDF 图标 |
| 文件名映射 | 查看 `Dockerfile`、`Makefile`、`Cargo.toml`、`.env`、`README` | `Dockerfile`、`Makefile`、`.env` 分别用 Docker/Makefile/设置图标；`Cargo.toml` 用 TOML；`README` 无后缀回退通用线性图标 |
| 未知后缀回退 | 查看 `unknown.xyz` | 使用通用线性 `file` 图标，不显示彩色类型图标 |
| 文件夹不变 | 查看 `folder` 行 | 保留蓝色线性文件夹图标与打包下载入口，不使用彩色类型图标 |
| 行行为保持 | 查看 `page.html`、`photo.png`、`clip.mp4`、`song.mp3` 行 | HTML 仍有源码操作；图片/视频/音频仍有 `data-media-*` 预览属性；下载/更多菜单与 `data-file` 不变 |
| 主题与布局 | 切换浅色/深色/经典预设，视口 1440px 与 390px | 彩色图标填充色保留、不丢 fill；18px 图标在 30px 底块中居中；五列表头/列宽不变，窄屏无横向溢出 |
| 离线单文件 | 查看页面源码/网络 | 图标全部为内联 SVG，无外部图标请求；单二进制内置 |

自动化覆盖：`src/file_icons.rs` 单测（扩展名大小写、文件名映射、未知回落、内嵌 SVG 自包含）、
服务端单测与 `tests/selftest-rust.sh` 图标类名/无外链断言、`tests/browser-probe.mjs`
`== file type icons ==` 段与 390px 检查。

关联测试报告：
[`docs/testing/reports/browser-report-2026-12-16-file-type-icons.md`](../../../docs/testing/reports/browser-report-2026-12-16-file-type-icons.md)。

截图证据：
[`docs/testing/evidence/2026-12-16/`](../../../docs/testing/evidence/2026-12-16/)。
