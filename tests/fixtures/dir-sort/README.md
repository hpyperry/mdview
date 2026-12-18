# dir-sort 复测夹具

对应目录页表头、按大小/修改时间排序与文件夹时间显示（F-118）。

## 启动

```bash
cargo build --release
target/release/mirador \
  --root tests/fixtures/dir-sort/root \
  --trust \
  --host 127.0.0.1 --port 8306 --port-tries 0
```

夹具根：`tests/fixtures/dir-sort/root/`。

Git 不保留修改时间；需要固定时间顺序时先执行：

```bash
touch -t 202501050000 tests/fixtures/dir-sort/root/alpha-folder
touch -t 202501010000 tests/fixtures/dir-sort/root/beta-folder
touch -t 202501030000 tests/fixtures/dir-sort/root/a-small.txt
touch -t 202501020000 tests/fixtures/dir-sort/root/b-large.txt
touch -t 202501040000 tests/fixtures/dir-sort/root/c-medium.txt
```

## 复测入口

| 场景 | URL | 预期 |
|---|---|---|
| 表头与文件夹时间 | `/` | 列表上方有“名称 / 大小 / 修改时间 / 操作”表头；两个文件夹行显示 `—` 大小与修改时间，不再只有文件名；默认按名称升序但所有表头列无选中态（无箭头、无强调色、`aria-sort="none"`） |
| 按大小排序 | 点击“大小”表头 | 文件夹仍在最前并按名称排；文件从小到大为 `a-small.txt`、`c-medium.txt`、`b-large.txt`，箭头向上；再点一次倒序 |
| 按时间排序 | 点击“修改时间”表头 | 文件夹内和时间列整体按时间排序（文件夹始终在前）；首次点击升序为 `beta-folder`、`alpha-folder`、`b-large.txt`、`a-small.txt`、`c-medium.txt`，再点一次倒序 |
| 名称排序 | 默认未选中时点击“名称”表头 | 首次直接切到名称倒序：`beta-folder`、`alpha-folder`、`c-medium.txt`、`b-large.txt`、`a-small.txt`，显示 ↓；再点变名称升序（↑），之后升降序轮换 |
| 名称排序（其他列活跃时） | 先按大小/时间排序，再点“名称” | 按新列首次升序处理，名称升序且其他列箭头与 `aria-sort` 清空 |
| 窄屏 | 视口 390px 打开 `/` | 表头只保留名称列，大小/时间列与目录行一致隐藏，无横向溢出 |
| 无 JS | 关闭 JavaScript 打开 `/` | 行仍按名称升序；表头文字可读，排序按钮禁用且无箭头/可点击样式，`aria-sort` 均为 `none` |

自动化覆盖：Rust 单测、`tests/selftest-rust.sh`、`tests/browser-probe.mjs` 的
`== directory header and sorting ==` 段。

关联测试报告：
[`docs/testing/reports/browser-report-2026-12-16-dir-header-sort.md`](../../../docs/testing/reports/browser-report-2026-12-16-dir-header-sort.md)。

截图证据：
[`docs/testing/evidence/2026-12-16/`](../../../docs/testing/evidence/2026-12-16/)。
