# 缓存锁与下载 token 复测

- 关联：Issue #103 / PR #104 / F-12 / F-82
- 关联测试报告：`docs/testing/reports/test-report-2026-12-09-cache-robustness.md`
- 证据：报告内命令输出与单测名（非视觉）
- 夹具根：现有 `tests/fixtures` 根；服务端单测
- 入口：`cargo test --lib archive`、`cargo test --lib directory_zip`

## 复测步骤

1. `cargo test --lib archive`，确认 `poisoned_cache_lock_is_recoverable`：
   线程持锁 panic 后，`lock_recover` 仍能取回锁并继续服务。

2. `cargo test --lib directory_zip`，确认 `directory_zip_download_and_token`：
   用错误目录拼写请求 token 返回 GONE 但不消费；随后正确 URL 仍能下载。

3. 手工：打开目录页点文件夹下载，复制 token 后先用别的路径请求，
   再用原路径下载；原 token 仍有效。

## 已知限制

- 搜索任务 panic 的错误页没有自动化黑盒用例。
- 跨进程 `cleanup_stale` 和 mtime+size 碰撞仍不在本次范围。
