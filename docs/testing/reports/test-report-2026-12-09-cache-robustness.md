# 缓存锁中毒与下载 token 误消费 测试报告（2026-12-09）

- 关联：Issue #103 / PR #104 / F-12 / F-82
- 夹具：[`cache-robustness`](../../../tests/fixtures/cache-robustness/README.md)
- 类型：test（服务端，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/cache-poison` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 108 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=482 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增单测：

- `poisoned_cache_lock_is_recoverable`：锁中毒后仍可恢复。
- `directory_zip_download_and_token` 扩展：错误 URL 不消费 token，正确 URL 仍可下载。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-82 | 锁中毒 | 持锁线程 panic 后取锁 | 不 panic，继续服务 | 通过 | `cargo test --lib archive` |
| F-12 | token 误消费 | 用错误目录请求 token | GONE，但 token 未消费 | 通过 | `cargo test --lib directory_zip` |
| F-12 | 搜索任务崩溃 | join 失败 | 500 错误页，不假装空结果 | 通过 | 代码审查 |

## 根因与修复

- archive 的 `temp`/`cache`/`extract_lock` 统一走 `lock_recover`，`PoisonError::into_inner` 取回状态。
- `serve_dir_zip_token` 先校验 `rel` 再 `remove`。
- 搜索 `spawn_blocking` 失败返回 500 并记录日志。

## 覆盖缺口

- 搜索任务 panic 的 500 错误页没有黑盒夹具。
- 跨进程 `cleanup_stale`、mtime+size 碰撞、cursor 漂移仍未处理。

## 结论

锁中毒与 token 误消费已修，全量套件通过。
