# 缓存竞态（压缩包驱逐 / render rel） 测试报告（2026-12-09）

- 关联：Issue #97 / PR #98 / F-26 / F-82
- 夹具：[`cache-races`](../../../tests/fixtures/cache-races/README.md)
- 类型：test（服务端缓存与安全，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/cache-races` @ 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 159.0.8154.58（headless） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 107 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=482 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增单测：

- `evict_skips_entry_with_live_reader`：缓存超限时跳过仍被其他请求持有的条目，
  不删除其解压目录。
- `cache_hit_drops_missing_root`：解压根目录消失后，命中缓存返回未命中并清掉条目。
- `render_cache_keeps_rel_for_symlink_aliases`：同一 canonical 文件的软链接别名
  不会复用错误的链接改写 HTML。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-82 | 驱逐在用条目 | 单测构造超 4 GB 缓存并持有旧条目 Arc | 旧目录保留，淘汰其他条目 | 通过 | `cargo test --lib archive` |
| F-82 | 解压目录被清理 | 单测删除 entry.root 后 lookup | 返回未命中并重新解压 | 通过 | `cargo test --lib archive` |
| F-26 | 软链接别名缓存 | `/sub/pic.md` 后请求 `/alias.md` | 各自生成 `/sub/pic.png`、`/pic.png` | 通过 | `cargo test --lib render_cache` |

## 根因与修复

- `ArchiveStore::get` 直接在锁内返回 `Arc<Extracted>`，`evict` 不看 `strong_count`
  就删目录；现在驱逐只选 `Arc::strong_count == 1` 的条目，命中缓存先校验
  `root.is_dir()`，失效就删除条目并重新解压。
- render 缓存键加入请求 `rel`；同一文件的别名或 `..` 拼写按自己的 URL 基路径渲染，
  不再互相污染。

## 覆盖缺口

- 跨进程 `cleanup_stale` 仍可能删除另一个存活进程的临时根，未改。
- mtime + size 相同但内容变化的 stale 命中未处理，需要 ctime/ino 或内容哈希的取舍。
- 没有构造真实 >4 GB 压缩包并发夹具，驱逐路径由单测覆盖。

## 结论

在用的解压目录不再被驱逐；失效缓存会重新解压；render 缓存不再跨 `rel` 复用。
全量本地套件通过。
