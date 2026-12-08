# 外观预设（Xcode / 经典）测试报告（2026-12-07）

- 关联：Issue [#82](https://github.com/hpyperry/mdview/issues/82) / F-103（并更新 F-54、F-57）
- 夹具：[`tests/fixtures/appearance-presets/README.md`](../../../tests/fixtures/appearance-presets/README.md)
- 决策：[ADR 0039](../../architecture/adr/0039-appearance-presets.md)
- 类型：browser（含后端断言）

## 修订记录

- 初版默认预设去掉了主岛卡片边框，看起来把岛的外壳风格显示没了；已整组替换为
  Xcode 并保留卡片、边框与阴影，色板、文案、断言与截图同步更新。
- 补上任务列表复选框渲染（只读、保留勾选状态），表格改为四边描边、表头浅底；
  `render_compat`、golden、浏览器探针同步更新。
- 按 ADR 0040 把语义基准从 VS Code 换成 comrak，开启脚注、提示块、定义列表、
  行内扩展、emoji、数学标记与标题 id；golden 重生为 32 例。

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-07 |
| 分支 / commit | `feat/appearance-presets`（未提交改动） |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 158.0.8127.108（headless，CDP） |
| 被测根 | `tests/fixtures/appearance-presets/`，`./target/debug/mdview --root tests/fixtures/appearance-presets --trust --port 8612 --port-tries 0` |
| 端口 | 8612（主 origin；本次未涉及第二 origin） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 单元 + 137 渲染兼容 + 1 golden（27 例）全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=309 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=387 FAIL=0 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | ok（3 个样式表，Chromium 88+，两套预设各两份深色逐项一致） |
| Web 类型检查 | `npm --prefix web run typecheck` | 通过 |

新增/改写的自动断言：

- `src/server.rs` 的 `markdown_renders_when_trusted`：`<html data-style="xcode">`、
  `#appearance-toggle`、`#appearance-pop`、两组单选、`mdview-style` 预热脚本，
  且不存在旧的 `#theme-toggle`。
- `tests/browser-probe.mjs` 的 `== preview page ==` 段：表格单元格四边 1px、表头浅底、
  任务列表两个只读复选框（一个未勾选、一个已勾选）、条目无项目符号、`[ ]`/`[x]`
  标记不出现在文本里；提示块结构、定义列表、脚注、行内扩展、emoji、标题 id 与锚点。
- TOC 相关断言改为按标题顺序取实际 `id`，不再假定 `toc-N` 临时 id。
- `tests/browser-probe.mjs` 的 `== appearance ==` 段：浮层开关、明暗三选一、
  风格切换后 `--bg`/`--accent` 变化（`#f5f5f7` / `#007aff`）、单选态互斥、
  `Storage.setItem` 抛错仍切换、Esc 与点击外部关闭、按钮 aria-label 同步。
- `tests/check-css-baseline.mjs`：按预设分别比对系统深色与手动深色两份色板。
- 两处原先写死 GitHub 深色值的断言（导航三角、TOC 刻度）改为与当前 token 计算值比较。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-103 | Xcode 浅色（默认） | 打开 `/demo.md` | 窗口灰底 `#f5f5f7`、白色内容卡片带细边框、系统蓝 `#007aff`；卡片与 TOC 岛外壳保留 | 通过 | [`appearance-xcode-light-1440.png`](../evidence/2026-12-07/appearance-xcode-light-1440.png) |
| F-103 / F-54 | 外观浮层 | 点顶栏调色板按钮 | 浮层分「风格」「明暗」两组，当前项高亮 | 通过 | [`appearance-popover-1440.png`](../evidence/2026-12-07/appearance-popover-1440.png) |
| F-103 | 经典浅色 | 浮层里选「经典」 | 配色回到 GitHub 灰底与 `#0969da`，卡片结构不变 | 通过 | [`appearance-classic-light-1440.png`](../evidence/2026-12-07/appearance-classic-light-1440.png) |
| F-103 | 经典深色 | 再选「深色」 | 深色色板 + 经典组件规则，正文与 TOC 可读 | 通过 | [`appearance-classic-dark-1440.png`](../evidence/2026-12-07/appearance-classic-dark-1440.png) |
| F-103 | Xcode 深色 | 选回「Xcode」 | `#1c1c1e` 窗口底、`#262628` 卡片面、`#0a84ff` 强调；边框与卡片仍在 | 通过 | [`appearance-xcode-dark-1440.png`](../evidence/2026-12-07/appearance-xcode-dark-1440.png) |
| F-103 | 目录页 | 打开 `/` | 目录行长、大小、时间、下载操作对齐；卡片边框保留 | 通过 | [`appearance-index-1440.png`](../evidence/2026-12-07/appearance-index-1440.png) |
| F-23 | 表格描边 | 打开 `/demo.md` 的「表格」一节 | 每个单元格四边 1px 细线，竖线可见；表头浅灰底、下边框略深；对齐仍生效 | 通过 | [`appearance-table-1440.png`](../evidence/2026-12-07/appearance-table-1440.png) |
| F-24 | 任务列表 | 打开 `/demo.md` 的「任务列表」一节 | 只读复选框，`[x]` 勾选、`[ ]` 空框，嵌套项缩进正确，项目符号消失 | 通过 | [`appearance-task-list-1440.png`](../evidence/2026-12-07/appearance-task-list-1440.png) |
| F-22 | 提示块与脚注 | 打开 `/demo.md` 的「提示块」「脚注」两节 | Note/Tip/Warning/Caution 四种左侧色条，脚注在文末汇总成区块、上标编号可点 | 通过 | [`appearance-alerts-1440.png`](../evidence/2026-12-07/appearance-alerts-1440.png) |
| F-22 | 定义列表与行内扩展 | 打开「定义列表」「行内扩展」「数学」三节 | 术语 + 缩进定义；`==高亮==` 有底色、`++插入++` 有下划线、`||剧透||` 默认遮挡、上下标与 emoji 生效；数学是等宽块 | 通过 | [`appearance-extensions-1440.png`](../evidence/2026-12-07/appearance-extensions-1440.png) |
| F-24 | 标题锚点 | 在「标题锚点」点 `#代码` 链接 | 滚到「代码」一节，标题 id 与锚点存在 | 通过 | `browser-probe.mjs` 的 `标题 id 与锚点` 断言 |
| F-56 | 移动端 | 390×1600 | 单列、内联目录、表格收窄不溢出 | 通过 | [`appearance-xcode-mobile-390.png`](../evidence/2026-12-07/appearance-xcode-mobile-390.png) |
| F-54 | 偏好保留 | 选经典 + 浅色后刷新 | 刷新后仍是经典 + 浅色，首屏无闪烁 | 通过 | 采集脚本输出 `kept`（脚本末尾已还原默认） |
| F-57 | 打印 | 浏览器打印预览 | 顶栏/页头/TOC 隐藏，白底，当前预设的浅色 token | 通过 | `browser-probe.mjs` 的打印媒体断言 |

## 发现

- 预设必须保留 `.content-card` 的边框与阴影；初版去掉之后，岛的层次消失，目录页和
  文档页都糊成一片白。现在 Xcode 只替换 token，卡片、TOC 岛、顶栏结构不动。
- 深色规则改到 `@media screen` 之后，打印不再需要第三份色板；原先 `@media print`
  里写死的 GitHub 浅色 token 已删除，打印自动取当前预设的浅色。
- `export.ts` 原先只认 `:root` 一条浅色规则；现在按 `data-style` 追加
  `html[data-style="classic"]`，导出图与当前风格一致。
- 初次打开浮层时自动聚焦当前选项，鼠标打开也会出现焦点环；已改为不抢焦点。

## 覆盖缺口

- 未在真机 Chromium 88 上验证新色板（`check-css-baseline.mjs` 只拦语法与深色同步，
  真机走 `tests/fixtures/chromium-baseline/` 的人工流程）。
- 未验证第二 origin 的 HTML 静态镜像在 Xcode / 经典下的观感（第二 origin 不挂外壳，
  理论上不受影响，未单独截图）。
- 对比度只做了人工目视：Xcode 浅色 `--muted` `#6e6e73` 在 `#f5f5f7` 上约 4.9:1，
  深色 `#9b9ba3` 在 `#1c1c1e` 上约 6.7:1，均达到 AA 正文要求。

## 结论

通过。Xcode 与经典两套预设、明暗三态、浮层交互、打印与导出路径都有自动与人工
覆盖；保留岛外壳后，目录页与文档页的层次恢复正常。可以进入 PR 阶段。
