# 缓存竞态复测

- 关联：Issue #97 / PR #98 / F-26 / F-82
- 关联测试报告：`docs/testing/reports/test-report-2026-12-09-cache-races.md`
- 证据：报告内命令输出与单测名（非可视化改动）
- 夹具根：无新增静态夹具；使用服务端单测与现有 `tests/fixtures/archives/`
- 入口：`cargo test --lib archive`、`cargo test --lib render_cache`

## 复测步骤

1. `cargo test --lib archive`，确认：
   - `evict_skips_entry_with_live_reader`：持有 `Arc<Extracted>` 时驱逐不会删它的目录；
   - `cache_hit_drops_missing_root`：解压目录被删后命中缓存会丢弃条目并重新解压。

2. `cargo test --lib render_cache`，确认 `render_cache_keeps_rel_for_symlink_aliases`：
   `/sub/pic.md` 与软链接 `/alias.md` 各自生成 `/sub/pic.png`、`/pic.png`，
   不互相复用错误 HTML。

3. 手工压缩包并发复测需要构造 >4 GB 缓存（多个大包），不放进日常夹具；
   以单测覆盖驱逐路径。

## 已知限制

- 跨进程 `cleanup_stale` 仍可能删除另一个存活 mirador 的临时根，未在本次修复范围。
- mtime + size 相同但内容变化的旧缓存仍可能命中；是否加 ctime/ino 需要单独取舍。
