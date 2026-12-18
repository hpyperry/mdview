# 3.0.3 窄屏目录行与归档测试（2026-12-08）

- 关联：F-56 / F-82 / F-83 / F-107
- 夹具：[`archives`](../../../tests/fixtures/archives/README.md)、现有目录测试根
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `release/v3.0.3` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 104 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=477 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 修复与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-107 | 缩略图字形与窗口 | 打开 `/AGENTS.md?raw=1` 与 15000 行 `/big.txt?raw=1` | 字形有粗细层次、CJK 不再整块，2px/行窗口随滚动移动 | 通过 | `minimap-proportional.png` |
| F-107 | 缩略图加载顺序 | 首次打开 `/AGENTS.md?raw=1` | 外壳随岛屿启动出现，源码列不回流；模型与图块下一帧绘制 | 通过 | DOM 观测：boot 79ms / host 82ms / boot end 117ms |
| F-56 | 390 长文件名 | 打开含超长文件名的目录 | 名称两行截断，`title` 保存全名，行高约 60px，操作不挤压 | 通过 | `long-name-390.png` |
| F-82 | LRU 清理 | 单元测试构造超 4 GB 缓存 | 淘汰最久未用条目并删除临时目录 | 通过 | `cargo test --lib archive` |
| F-83 | 体积上限 | 单元测试超过单条/总解压上限 | 返回 too_large，不写文件 | 通过 | `cargo test --lib archive` |

## 覆盖缺口

- 未信任 HTML 的第二 origin 会暴露整个 root（含隐藏文件与 `.git`）。

## 结论

390px 目录长名固定两行并保留完整标题；源码缩略图对齐 VS Code 的字形与
proportional 窗口；归档单条/总上限与 LRU 淘汰加入单元测试。全量本地套件与
浏览器探针 477 项通过。
