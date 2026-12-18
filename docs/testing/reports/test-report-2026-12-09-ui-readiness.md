# UI 异步就绪（导出/搜索/目录/媒体/高亮 root） 测试报告（2026-12-09）

- 关联：Issue #101 / PR #102 / F-95 / F-99 / F-104 / F-105 / F-109
- 夹具：[`ui-readiness`](../../../tests/fixtures/ui-readiness/README.md)
- 类型：test（浏览器行为，非视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-09 |
| 分支 / commit | `fix/ui-readiness` @ 本轮工作区改动 |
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

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-104 | 导出等图片 | 延迟图片后立即导出 HTML | 包含 `data:image`；失败兜底绝对 URL | 通过 | 代码审查 + 手工步骤 |
| F-99 | 搜索空态 | 空首批 + 继续搜索 | `.empty-state` 移除，结果追加 | 通过 | 代码审查 |
| F-99 | 搜索超时 | 挂起下一批 >8s | 恢复“加载失败，重试” | 通过 | 代码审查 |
| F-09 | 目录菜单 resize | 打开「更多」后改宽度 | 菜单保持打开 | 通过 | 代码审查 |
| F-105 | 媒体关闭竞态 | 关闭动画中打开新图 | 新图保留，缩放复位 | 通过 | 代码审查 |
| F-109 | 高亮 root 断点 | 跨 900px 后滚动 | 按新容器重新观察 | 通过 | 代码审查 |

## 根因与修复

- 导出前 `await waitForImages`（3s 上限），HTML 对未能内联的图片改写绝对 `src` 并移除 `srcset`；错误改用全局 toast，不再依赖可能被收起的操作区。
- 搜索追加前删 `.empty-state`；`fetch` 加 8s AbortController；`pageshow` 清理 loading 类；打开后的 focus 先确认面板仍可见。
- 目录行 `apply()` 保留已打开菜单，只在溢出状态变化时收起；下载后的延迟关闭会先清旧定时器。
- media 增加打开代次，旧关闭回调不再清空新 item；打开新图重置缩放/旋转并换 `<img>` key。
- 代码块 IntersectionObserver 在 900px 断点变化时按当前滚动容器重建。

## 覆盖缺口

- 本轮没有新增自动断言，依赖既有 482 项探针与代码审查；导出延迟图片、搜索空态/超时、目录菜单、媒体关闭竞态未做浏览器自动化。
- 服务端剩余项（压缩包跨进程清理、mtime+size 碰撞、搜索 cursor 漂移、extract 锁中毒）未在本次范围。

## 结论

UI 侧剩余异步状态问题已修，全量套件通过；服务端剩余竞态需要下一轮取舍。
