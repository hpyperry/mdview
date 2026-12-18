# minimap 生命周期（dpr/主题/rAF） 测试报告（2026-12-09）

- 关联：Issue #99 / PR #100 / F-107 / F-111
- 夹具：[`minimap-lifecycle`](../../../tests/fixtures/minimap-lifecycle/README.md)
- 类型：test（浏览器行为，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/minimap-lifecycle` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.58（headless） |
| 被测根 | 浏览器探针临时根；入口 `/page.md?raw=1`、`/big.txt` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 104 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=482 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增断言：

- `minimap dpr 变化重建画布`：CDP 把 deviceScaleFactor 从 1 切到 2，canvas 背板按新 dpr 重建。
- `minimap 跟随系统明暗重绘`：模拟 `prefers-color-scheme: dark`，canvas 像素校验和变化。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-107 | DPR 变化 | deviceScaleFactor 1 → 2 | canvas 宽度 = clientWidth × 2，滚动不裁切 | 通过 | 探针断言 |
| F-107 | 系统明暗 | 模拟 prefers-color-scheme: dark | 缩略图颜色跟随重绘 | 通过 | 探针断言 |
| F-107 | resize 与滚动 | 滚动中改尺寸 | 布局帧不被滚动帧吞掉 | 通过 | 代码审查 + 既有布局断言 |
| F-111 | 滚动条布局帧 | 滚动中改尺寸 | rail/thumb 与卡片对齐 | 通过 | 代码审查 + 既有断言 |

## 根因与修复

- `minimap.layout` 只在宽高变化时重建 canvas/tile，dpr 变化被忽略；现在 `dprChanged` 走同一段重建。
- `themeObserver` 只监听 `data-theme` 属性；系统明暗只改 media query；新增 `prefers-color-scheme` change 监听。
- minimap/cardscroll 的 `frame` 同时服务 layout 和 scroll render，滚动帧未跑时 resize 会提前返回；拆成 `layoutFrame` / `scrollFrame`。
- 字体族变化只清 glyph atlas；现在同时清 tile。
- 源码 `nearViewport` 每次现算滚动容器，card 滚动监听常驻，跨 900px 断点不再误判全部 chunk。

## 覆盖缺口

- 代码块 IntersectionObserver 的 root 仍在挂载时抓取，跨 900px 断点后可能过度预取；本次未改。
- 没有真实多显示器拖窗测试，dpr 由 CDP 模拟。
- 未做截图基线，只比较 canvas 像素校验和。

## 结论

DPR、系统明暗与布局/滚动帧冲突已修，探针 482 项全过。
