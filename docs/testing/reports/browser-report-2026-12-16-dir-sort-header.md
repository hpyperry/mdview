# 目录表头排序与文件夹时间测试报告（2026-12-16）

- 关联：Issue [#121](https://github.com/hpyperry/mdview/issues/121) / F-118
- 夹具：[`tests/fixtures/dir-sort-header/README.md`](../../../tests/fixtures/dir-sort-header/README.md)
- 类型：browser（含 Rust 单测、黑盒 HTTP 与桌面/窄屏截图）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-16 |
| 分支 / commit | `feat/dir-sort-header` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 浏览器 | Chrome 159.0.8154.59（headless） |
| 被测根 | `tests/fixtures/dir-sort-header/` |
| 端口 | 临时空闲端口 / 截图 8003 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 测试 | `cargo test` | 113 单元 + 137 渲染兼容 + golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=327 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=560 FAIL=0 |
| CSS 基线 | `node tests/check-css-baseline.mjs` | 通过 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增 Rust 单测：`parses_sort_query_and_sorts_entries` 覆盖默认/大小/时间升降序、单列点击切换方向与换列重置、文件夹在前、同值名称升序、非法及多列参数回退默认、排序链接保留无关参数。
新增浏览器探针断言（`== directory sort ==` 段）：五列表头与三列排序链接、操作表头不可排序与表头字体一致、表头对齐参考 Mac Finder（四个表头文字都左对齐到列缘，数据行大小数值右对齐）、修改时间字号一致且使用等宽数字、无序号与 Shift 属性、默认目录在前名称升序、文件夹显示时间与 `—`、默认名称 `aria-sort`/↑、大小降序顺序与再次点击升序链接、其他列单列默认链接、时间降序顺序与箭头、名称降序、点击其他表头替换为单列、非法与多列参数回退默认、排序链接保留无关查询参数、空目录空状态、≤720px 隐藏表头大小/时间列。
新增黑盒断言：表头五列/`role=columnheader`/操作表头/文件夹占位大小/默认名称升序/大小降序与再次点击升序/普通点击换列替换单列/时间升序/多列参数回退/排序链接无 Shift 属性。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-118 | 默认桌面列表 | 打开 `/` | 五列网格表头名称/大小/修改时间/操作；四个表头文字都左对齐到各自列缘，数据行大小数值右对齐；名称 ↑；文件夹在前、时间显示、大小 `—`；文件默认名称升序 | 通过 | [`F-118_dir-sort-default.png`](../evidence/2026-12-16/F-118_dir-sort-default.png) |
| F-118 | 按大小降序 | 打开 `/?sort=size&order=desc` | 文件夹仍在前（组内名称升序）；文件按大小降序，大小表头 ↓ | 通过 | [`F-118_dir-sort-size-desc.png`](../evidence/2026-12-16/F-118_dir-sort-size-desc.png) |
| F-118 | 按修改时间降序 | 打开 `/?sort=time&order=desc` | 文件夹在组内按时间降序（new-folder 在前）；文件按时间降序（gamma > beta > alpha），时间表头 ↓ | 通过 | [`F-118_dir-sort-time-desc.png`](../evidence/2026-12-16/F-118_dir-sort-time-desc.png) |
| F-118 | 窄屏 ≤720px | 720px 窗口打开 `/` | 表头与行隐藏大小/时间，只留图标/名称/操作 | 通过 | [`F-118_dir-sort-narrow.png`](../evidence/2026-12-16/F-118_dir-sort-narrow.png) |
| F-118 | 时间/名称排序与参数 | 探针切换 `sort=time&order=desc/asc`、`sort=name&order=desc`、非法与多列参数、保留 `foo=bar`、点击换列 | 单列切换/方向/箭头/aria/URL 参数符合预期，非法与多列参数回退默认 | 通过 | 探针 `PASS=560 FAIL=0` |
| F-118 | 压缩包/空目录回归 | 既有归档目录与空目录断言 | 压缩包目录同样表头；空目录仍空状态无错位表头 | 通过 | 探针与 selftest |

## 发现

- 表头复用 `.dir-row` 五列 grid，使用 `.dir-head` 样式；文件夹行补齐 `.meta-size`（`—`）与 `.meta-time`（metadata 修改时间）两列，与文件行列对齐。
- 调研主流文件管理器后确定采用单列排序：Finder、GNOME Files、Dolphin 默认都是单列，点列头替换当前列、同值用名称升序兜底。排序状态通过目录 URL `sort`/`order` 单值由服务端解析；点击列头按该列排序，已是当前排序列时切换升/降序，不累加、不移除；文件夹始终分组在前，组内按当前排序键排序，同值用名称升序作次级键；非法、缺参或多列参数回退默认名称升序。
- 表头四个单元格（名称/大小/修改时间/操作）统一字体样式，最后一列「操作」为不可排序表头。
- 排序链接会保留当前目录查询中除 `sort`/`order` 外的无关参数；目录页空目录不渲染表头，避免空表与错位。
- 移动端沿用 ≤720px 隐藏 `.meta-size`/`.meta-time` 的规则，表头两个排序链接同样被隐藏；截图验证无横向溢出。
- 对齐参考 macOS Finder 列表视图并抓 Finder 截图核对：四个表头文字全部左对齐到各自列缘（名称从图标列左缘开始并跨前两列），数据行名称/日期左对齐、大小数值右对齐、操作图标右对齐；排序箭头统一跟在文字后面，有无箭头都不挤偏文字；日期与大小使用 `tabular-nums` 等宽数字，表头与数据行日期字号统一为 12px；提高 `.dir-row.dir-head` 选择器优先级，避免表头样式被后续 `.dir-row` 数据行规则覆盖。探针新增表头列缘对齐、大小数值右对齐、字号一致与等宽数字断言。

## 覆盖缺口

- 未在真机 Chromium 88 上手动截图；新样式只使用 baseline 允许的 grid/flex/媒体查询，`check-css-baseline.mjs` 通过。
- 未对超大目录（数万条）做性能基准；排序在服务端读取 metadata 后一次排序，沿用现有目录遍历成本。
- 压缩包虚拟目录的时间显示依赖解压后条目的文件系统 metadata，可能不等于压缩包内原始时间戳（沿用现有解压行为）。

## 结论

通过。目录列表已提供五列表头与单列名称/大小/时间排序、文件夹修改时间与占位大小，桌面与窄屏截图及自动测试均通过。
