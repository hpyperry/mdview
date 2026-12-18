# 搜索结果跳转定位（2026-12-08）

- 关联：F-40
- 夹具：[`search-jump`](../../../tests/fixtures/search-jump/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `feat/comrak-baseline` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根 |
| 端口 | 8618 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=470 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 原因

点击搜索内容结果跳到 `/doc.md#L<n>` 后，`linetarget` 会找包含该行的最小块并
`scrollIntoView({block:'start'})`。问题有两层：

1. `linetarget` 是 immediate 岛，在 `code` idle 岛之前运行。`code` 岛之后会给
   页面上方的代码块插入语言条/复制按钮，内容高度增加，目标块被向下推了约
   22px，于是看似“定位偏下”。
2. 桌面端还有一条后置的 `scroll-margin-top: 20px` 覆盖了前面的 80px；目标块
   会顶到 sticky 页头下面，块的第一行被页头遮住。

## 修复

- `linetarget` 改为 idle 岛，服务端清单把 `code` 排到它前面；先插代码条，
  再定位。
- 不再依赖 `scrollIntoView` 的 CSS 外边距：直接按 `.content-card.scrollTop`
  计算，把目标块顶部放在 sticky 页头下边缘 + 8px。
- 删除后置的 `scroll-margin-top: 20px` 覆盖，标题/TOC 锚点恢复 80px。
- 新增探针：`搜索结果跳到 Markdown 行`、`行定位停在页头下方`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-40 | 搜索跳转 | 搜索 `minimap`，点 `AGENTS.md#L182` | 目标块顶部在页头下方约 8px | 通过 | `../evidence/2026-12-08/search-jump-target.png` |
| F-40 | 中段命中 | 搜索 `第 60 段` 并跳转 | 同上，不因代码条注入偏移 | 通过 | 探针断言 |
| F-40 | 页头遮挡 | 量 target/head | target.top = 161，head.bottom = 154 | 通过 | 探针断言 |
| F-40 | 末尾命中 | 搜索末尾段落 | 目标可见；近页面底部时允许被最大滚动量限制 | 通过 | 既有探针 |

## 覆盖缺口

- `linetarget` 仍是**块级**定位：目标行在一个很长的列表项/段落内部时，块顶部
  会在目标行之前，实际行可能仍靠下。这是 F-40 的既有边界，没有在本轮做
  行内像素级定位。
- 只在 Chrome 158 上验证；移动端使用普通文档滚动，没有单独的视觉截图。

## 结论

搜索跳转的目标块现在稳定停在 sticky 页头下方 8px，不再被页头遮住或被后注入
的代码条推下去。浏览器探针 470 项与全量本地套件通过。
