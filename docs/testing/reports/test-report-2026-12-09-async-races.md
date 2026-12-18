# 异步竞态与超时缺失 测试报告（2026-12-09）

- 关联：Issue #95 / PR #96 / F-30 / F-101 / F-108
- 夹具：[`async-races`](../../../tests/fixtures/async-races/README.md)
- 类型：test（浏览器行为，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/async-races` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.58（headless） |
| 被测根 | 浏览器探针临时根；入口 `/page.md`、`/page.md?raw=1` |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 104 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=480 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增断言：

- `延迟高亮后查找仍保留命中`：延迟 `highlight.js` 700ms，打开查找并输入代码词，
  等高亮替换 `<code>` 后仍能重新生成 `mark.find-hit`。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-108 | 查找与延迟高亮 | 延迟 hljs 700ms，打开查找输入 `return` | 高亮后仍命中，计数不悬空 | 通过 | 探针断言 |
| F-30 | 高亮就绪 | 延迟 hljs 700ms | 代码块与源码仍补色 | 通过 | 探针断言 |
| F-101 | worker 超时隔离 | 多个大代码块，单块超 3s | 只当前块回落，其他块独立超时 | 代码审查 | 本次改为串行队列 |
| F-30 | 导航超时 | 挂起 `/_nav` >8s | 显示加载失败，可重试 | 代码审查 | 新增 AbortController |
| F-108 | 压缩取消 | 压缩中点击关闭 / 120s | 遮罩收起，页面恢复 | 代码审查 | 新增取消与超时 |

## 根因与修复

- `worker-highlight.ts` 超时无条件 terminate 全局 worker，并让其他 pending 计时器
  继续指向新 worker；现在请求串行，一次只跑一个块，超时只终止当前块并重建 worker。
- `whenHljsReady` 原来等 `load`，慢图会拖住补色；改为 `DOMContentLoaded`（defer
  脚本已执行）并保留 `load` 兜底。
- `filetools` 的 mark 在 `hljs` 整块替换后脱离 DOM；高亮完成派发
  `mirador:highlighted`，打开中的查找 80ms 后重跑；关闭时清掉防抖定时器。
- `nav.tsx` 的 `/_nav` 加 8s AbortController；`dirzip.ts` 在压缩期保留关闭按钮，
  加 120s 超时和取消，旧请求完成不会覆盖新请求状态。

## 覆盖缺口

- 导航 8s 与压缩 120s 超时没有在探针里真实等待，只做了代码审查和手工步骤。
- worker 串行队列没有用真实超时块做多块压力测试。
- 没有真实低端 CPU 的 CPU 降速。

## 结论

第一组异步竞态与超时问题已修，探针 480 项全过，可以进入下一组（压缩包缓存、
render 缓存键、minimap dpr/主题/rAF）。
