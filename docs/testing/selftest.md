# SELFTEST —— Rust 实现验证记录

本文件只记录**当前 Rust 实现**跑出来的结果。旧 Python 实现的 217 + 345 项台账
已归档到 [`../archive/python/selftest-python.md`](../archive/python/selftest-python.md)。
当前浏览器验收报告索引见 [`reports/README.md`](reports/README.md)；
自主测试流程见 [`agent-guide.md`](agent-guide.md)。

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-19 |
| 分支 | `docs/reposition-and-rename`（基于 `main`；包含 Chromium 111 基线，功能基线 3.3.0） |
| 平台 | macOS 27.2.1 arm64 |
| Rust | 1.96（edition 2024，`rust-version = 1.93`） |
| 产物 | `target/release/mirador`，约 **14 MB**（LTO + strip，内嵌 highlight.js、岛屿前端、Material Symbols Rounded 5.2 MB、Roboto/Roboto Mono 与压缩包解码器） |

## 自动化结果

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test --lib` | **140 passed** |
| Golden | `cargo test --test golden` | **32 cases passed** |
| 渲染兼容 | `cargo test --test render_compat` | **138 passed** |
| 静态检查 | `cargo clippy --all-targets -- -D warnings` | **通过** |
| 格式 | `cargo fmt --all --check` | **通过** |
| CSS 基线 | `node tests/check-css-baseline.mjs` | **通过**（Chromium 111 感知 + 深色色板同步） |
| JS/构建基线 | `node tests/check-js-baseline.mjs` | **通过**（target chrome111，无未检测的 >111 API） |
| 111/109/105 基线自检 | 本机 Chrome 159 + Docker/qemu 真实 111.0.5563.19 / 109.0.5414.46 / 105.0.5195.19 | **全部 PASS**（111 门禁 + 109/105 回退诊断；CI 同步固定版本执行） |
| Web 类型 | `npm --prefix web run typecheck` | **通过** |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | **PASS=362 FAIL=0** |
| 浏览器验收 | `node tests/browser-probe.mjs` | **PASS=631 FAIL=0**（含缺失可选 API 降级模拟） |
| 视觉巡览 | `node tests/visual-walkthrough.mjs` | **34 状态 / 34 通过**（截图画廊在 `evidence/2026-12-19/walkthrough/index.html`） |
| 源码页性能 | `node tests/perf-source.mjs` | **4 项预算通过** |
| TTY 信任 | `bash tests/trust-tty.sh` | **PASS=10 FAIL=0** |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | **PASS=7 FAIL=0** |
| 依赖漏洞 | `cargo audit` | **无已知漏洞** |
| 许可证/来源 | `cargo deny check advisories licenses bans sources` | **全部 ok** |

`cargo test` 总耗时约 1.5 秒（debug）；黑盒套件约 15 秒（含 release 构建）。

本次 HTML 第二 origin 的浏览器/视觉验收（夹具 + AirGap 发送/接收 + 源码页，
4 张截图）见
[browser-report-2026-11-06-html-second-origin.md](reports/browser-report-2026-11-06-html-second-origin.md)。

右侧 TOC 目录岛的浏览器/视觉验收（1600 常驻岛、1440 细轨、悬停浮层、
多 h1 跳转）见
[browser-report-2026-11-06-toc-island.md](reports/browser-report-2026-11-06-toc-island.md)。

## 黑盒覆盖

- 目录索引：无分组的统一列表（目录在前）、大小、下载按钮只给文件、面包屑、空目录、301 编码；
- 静态兼容：文件带尾斜杠（含 `%2f`）404；目录始终列目录、不自动 index；`.markdown`
  渲染并进 Doc 搜索，`.mdx` 是源码页；内部 URL 带 `__mirador` 标记，同名 `search`、
  `_nav`、`_assets/app.css` 文件优先，无标记缺失即 404；
- 文件编码：GBK Markdown/文本正确预览并显示编码；GBK 正文可搜；UTF-16LE BOM
  可预览；UTF-32 BOM 按二进制下载；非 HTML 文本下载/raw 的 charset 为检测值，
  HTML 下载不带 charset；
- HTML：trusted 根原文；untrusted 302 到 HTML 第二 origin；第二 origin 原文、
  真实 MIME、无 mirador 内部路由；源码页“预览”指向第二 origin；包内 HTML 同样
  302 并在第二 origin 原文运行；端口冲突回退源码页；
- Markdown：标题/粗体/删除线/任务列表只读 checkbox/裸 HTML/表格 `style` 与四边描边/标题带 id 与锚点；
- 源码页：文件名为标题、类型/大小/行数/修改时间标签、行锚点、第 5 行内容、`预览`、无下载入口（轻量源码按 F-122 保留复制与下载）；大于 256 KB 的文件
  全文输出为 24 个分块、服务端保留末行、无 `?text=1` 文本通道；
- 轻量源码：超过 `--max-preview` 不再强制下载；Markdown 直接显示轻量源码，HTML 正常渲染而源码页轻量，源码页关闭语法高亮、minimap、页内查找和行锚点；显式 `?download=1` 仍为附件；
- 岛屿清单：文档页 `appearance nav search totop toc linetarget code media`，源码页
  `appearance nav search totop source`，搜索页与 `--no-search` 各自收敛；
- 导航分层：初始只到三层、第三层目录占位、`dir=` 只返回直接子项、`active` 脊柱
  含深页当前文件；`dir` 拒绝 `..`/绝对路径/文件/隐藏目录/`SKIP_DIRS`；safe 与隐藏过滤；
- 下载：Content-Disposition、原始字节、Markdown 类型；
- 搜索：正文/文件名/大小写/中文/跳过隐藏目录与 `node_modules`；表单真实提交、
  按文件分组、每条结果整行可点击；Markdown 内容行到渲染页 `#L<n>`，文本内容行
  到源码行，文件标题/文件条目到文件开头；
- 文案：目录统计用“个项目”，搜索页用“条结果”且不出现“命中/实时扫描”，
  404/Trust 页面使用用户语言；
- MIME 与嗅探：JSON/TS/Makefile/Dockerfile/.gitignore/无扩展名文本与二进制；
- URL 现场往返：空格目录、中文文件名、`%23`、尖括号目标；
- 安全：路径穿越、FIFO 404、symlink 逃逸 403、根内 symlink 200、`--safe`
  （含搜索只覆盖放行类型）；
- Trust：拦截面、一次性令牌、复用拒绝、raw/download 绕过；
- CSP：nonce、`form-action 'self'`、`base-uri`、nosniff；
- 参数：`--no-search`、`--max-preview`（超限 Markdown 直接轻量源码、源码页轻量、搜索跳过、不再强制下载；图片/音视频仍预览）、端口占用回退。

## 渲染一致性

P0 差分报告：1035 条计分语料 **1015 条精确匹配（98.07%）**，0 条未解释差异。
25 条 accepted deviations（23 comrak + 2 vscode）已由 `tests/render_compat.rs`
的正反断言固定，分类见 [`../research/comrak-vs-markdown-it.md`](../research/comrak-vs-markdown-it.md)。

后续复核修正了一条记录：尖括号引用定义 `[r]: <a b.md>` 只在**文件末尾没有换行**
时 comrak 解析失败；有结尾换行的正常文件会解析，markdown-it 也能解析。
对应断言已拆成“行尾换行可解析”与“EOF quirk”两条。

## 浏览器验证

`tests/browser-probe.mjs` 在真实 headless Chrome 里跑 **631 项**断言：

- 岛屿：文档页按需水合 toc/linetarget/code/media，目录页挂 media 给媒体行弹层；
- HTML 文件：trusted 根原文顶层、脚本/localStorage/同源 fetch 正常；untrusted 根 302 到第二 origin，module/sessionStorage/Service Worker/同源 fetch/相对 CSS 全部正常，主 origin 无 iframe 外壳；源码页切换、SVG 直开脚本不执行、目录大小/时间列对齐；
- 压缩包：包根页、包内 Markdown/HTML/源码、相对图片、嵌套 zip/tar 不递归、整包/条目下载；
  tar.bz2/tar.xz、JAR/EPUB/CBZ 容器、`.xhtml` 源码页；
- 文档站外壳：全宽内容面、干净顶栏（home/导航、顶栏居中文件名、搜索/外观）、
  缝隙面包屑、主岛顶部 sticky 功能区（元信息/操作）、搜索页内容区 PageHead、
  默认收起的全站导航浮岛、完整面包屑、代码语言条、移动端抽屉与遮罩；
- 布局：内容岛铺满并与顶栏对齐；≥901 桌面端主岛固定、正文在岛内滚动，顶栏只保留导航/居中文件名/搜索/外观；≥1280 的两列轨道 + TOC 岛（挂载淡入）、1100–1279 的 24px 细轨、TOC 悬停文字大纲/固定/scroll-spy；
  TOC 覆盖 h1–h6 全层级、逐级缩进、长文档细轨独立滚动且当前刻度自动可见；
- 引用块：底色内上下留白对称（单段、多段、嵌套、含列表），块内末元素不留多余下边距，
  块后与后续段落间距仍为 16px、多段引用段间距仍为 16px；
- 导出：文档页 PNG 长图的有效签名、白底与尺寸，以及打印媒体下顶栏/页头隐藏、
  背景强制浅色、正文不限宽；
- 旧引擎回退：删除 `Element.prototype.replaceChildren` 后源码分块仍生成行号；
  `:modal` 未知伪类按跳过处理；`content-visibility` 的 intrinsic-size `@supports`
  门禁由 CSS lint 覆盖；
  1200 单列并回到内联目录；导航浮层不挤压正文；搜索表单在页头右侧。
- 分块源码页：全文 31 块、末行可达、`#L` 深链与目标行高亮、无自动语言探测、
  可见块按空闲逐块高亮、长行横向滚动；
- 性能预算：100 KB/1 MB/10 MB/1 MB Rust 源码页。
- 导航空闲预取/三层预载与第三层占位/`dir=` 单层懒加载/悬停预热与点击合并请求/
  深页 `active` 脊柱自动展开/目录只展开/文件导航/展开记忆/默认收起/移动抽屉；
- 搜索图标弹层、统一键帽提示、真实提交、搜索页独立表单、结果分组与查询词高亮、
  渐进搜索首批 40 / 继续追加 45 / 计数更新；
  搜索结果整行点击、Markdown 渲染块行定位与滚动/高亮；
- 编码：GBK Markdown 正文与页头标签、GBK 源码页标签与正文、UTF-16LE 源码页标签、
  GBK 搜索结果行；
- 源码页文件名标题、类型/大小/行数/时间标签、预览入口（非轻量源码页无下载入口）与 H1 无下划线；
- highlight.js 实际着色、复制按钮与剪贴板反馈；
- 目录文件图标：40 种代表后缀显示对应 MDI 单色 SVG（22px、`currentColor`、无外链），
  文件与文件夹共用统一中性 `surface-container-highest` 底块（浅色 `#E0E3E8` / 深色
  `#343840`），未知/无后缀回退 `draft`，文件夹用 `folder`；
- 图片放大：`href === src`、`showModal()`、焦点落在 dialog、关闭后焦点归还、
  修饰键不拦截；
- 外观浮层的开关与 Esc/点击外部关闭、风格与明暗切换、单选态互斥、状态提示反馈，以及 localStorage 写入失败时仍能前进；
  深色下文件导航展开三角保持 `currentColor` 描边，TOC 未选中刻度用 `--border-strong`；
- 目录页/源码页的回到顶部按钮与平滑滚动；
- 无 JS 基线：无 `<dialog>`/复制/语言条/回顶/目录死按钮，隐藏主题开关，
  正文可读，服务端不输出高亮 span；大源码仍读得到末行与总行数；
- 页面请求全部是本机资源，无外部请求。

另用 headless Chrome 截图核对过文档站外壳、最多 1200px 阅读行（16px、1.7 行高）、Material 3 单一风格与明暗三态、vs/vs2015 代码配色、
源码页行号、深色/浅色与移动端布局。

## CI（GitHub Actions）

- 最近一次远程完整绿色：`CI · 41444350375`（2026-11-02，PR #35），8/8 job
  成功；macOS/Ubuntu/Windows 测试、Node 类型检查、4 目标构建全绿。
- 本地 `run-all.sh` 当前为 362/631。
- Release 由 annotated tag `v*` 触发 `release.yml`；发布结果以对应 GitHub Release
  为准。
- 岛屿架构首跑 `39421064321` 暴露两个 CI 问题：Linux Chrome 因新增的
  headless 启动参数没有在 15s 内暴露 DevTools；musl 的 cross 容器默认不传递
  `MIRADOR_WEB_PREBUILT`，导致 build.rs 在容器内找 npm。修复为移除多余启动
  参数、DevTools 超时 30s，并加 `Cross.toml` 透传预构建路径。
- 更早的 `39285530389` 曾受 GitHub Actions `degraded_performance` 影响，
  8 个 job 长时间 queued；那是平台事件，不是代码失败。
- 测试矩阵覆盖：`cargo test`、黑盒 362、TTY 10、浏览器 631、视觉巡览 34、源码页性能 4；
  Windows 跳过 pty/浏览器/性能，其余全跑。
- artifact 冒烟：macOS arm64、Linux x86_64 musl、Windows x86_64 通过；
  Linux arm64 musl 只构建（x86 runner 无法执行 arm64）。
- 4 个 artifact 大小：macOS 2.8 MB、Windows 3.3 MB、Linux x64 3.3 MB、
  Linux arm64 3.0 MB。
- tag `v2.0.0` 首次触发 `release.yml`（SHA256SUMS + GitHub Release）；
  产物列表与校验和以该 Release 页面为准。

## 尚未验证 / 待办

- v2.0.0 Release 的 artifact 下载与 SHA256SUMS 需在发布后核对一次。
- 完整 P0 语料的 golden 生成器仍以 `tools/spike/` 为准（当前为 32 条 curated golden）。

## 复现

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --all --check
bash tests/selftest-rust.sh
bash tests/trust-tty.sh
node tests/browser-probe.mjs
bash tests/smoke-artifact.sh target/release/mirador
```

黑盒脚本可用 `MIRADOR_BIN=` 指向已有二进制、`PORT=` 换端口组。
