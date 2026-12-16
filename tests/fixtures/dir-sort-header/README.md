# 目录表头排序与文件夹时间复测文档

- 关联：Issue [#121](https://github.com/hpyperry/mdview/issues/121) / F-118
- 关联测试报告：[`docs/testing/reports/browser-report-2026-12-16-dir-sort-header.md`](../../../docs/testing/reports/browser-report-2026-12-16-dir-sort-header.md)
- 夹具根：`tests/fixtures/dir-sort-header/`（可直接作为 `--root`）
- 启动：

```bash
cargo build --release
./target/release/mdview --root tests/fixtures/dir-sort-header --trust --port 8003 --port-tries 0
```

- 入口：`/`
- 自动化覆盖：`tests/browser-probe.mjs` 的 `== directory sort ==` 段（表头、文件夹时间/—、默认排序、大小/时间/名称点击排序与 URL、箭头/aria-sort、非法参数回退、≤720px 隐藏列）；`src/server.rs` 单测

## 复测步骤

1. 准备固定修改时间（可选，确保时间排序明显）：

```bash
touch -t 202601010101 tests/fixtures/dir-sort-header/alpha.md
touch -t 202601030303 tests/fixtures/dir-sort-header/beta.txt
touch -t 202601040404 tests/fixtures/dir-sort-header/gamma.bin
touch -t 202601010000 tests/fixtures/dir-sort-header/old-folder
touch -t 202601050000 tests/fixtures/dir-sort-header/new-folder
```

2. 操作：打开 `/`。
   预期：列表顶部有五列网格表头：名称 / 大小 / 修改时间 / 操作；对齐方式参考 Mac Finder：四个表头文字都左对齐到各自列缘，数据行名称左对齐、大小数值右对齐、修改时间左对齐、操作图标右对齐；表头四个单元格字体样式一致，操作列不可排序；文件与文件夹行对齐；文件夹行大小显示 `—`、修改时间显示；默认 `new-folder` > `old-folder`（名称升序，文件夹在前），文件 `alpha.md` > `beta.txt` > `gamma.bin`。
3. 操作：点击「大小」表头，再点一次。
   预期：首次 URL 变为 `?sort=size&order=desc`，文件夹在前且组内名称升序，文件按大小降序（beta.txt 最大在前、alpha.md 最小）；表头显示 `aria-sort="descending"` 与 ↓；再点一次变 `order=asc` 与 ↑。
4. 操作：在大小降序基础上点击「修改时间」表头，再点一次。
   预期：URL 变为 `?sort=time&order=desc`（替换为单列排序，不累加），时间按新到旧；表头只保留时间箭头；再点一次变 `order=asc` 与 ↑。
5. 操作：打开 `/` 点击「名称」表头，再点一次。
   预期：默认名称升序下首次点击变为降序 `?sort=name&order=desc`；再点变回升序 `?sort=name&order=asc`，不会移除排序；文件夹仍在前。
6. 操作：访问 `/?sort=bad&order=bad` 或 `/?sort=time`；点击压缩包虚拟目录 `/sample.zip/` 的表头（需在含压缩包根）。
   预期：非法/缺少参数回退默认名称升序；压缩包虚拟目录也有同样表头并支持排序。
7. 操作：缩窄到 ≤720px。
   预期：表头与行的大小/修改时间列隐藏，只留图标/名称/操作，不横向溢出。

## 已知限制

- 文件夹大小统一显示 `—`，不递归计算目录体积；文件夹时间来自目录自身 metadata 修改时间。
- 排序只改变当前目录展示顺序，不改变 URL 中其他无关查询参数；空目录仍显示空状态，不显示表头（可另建空目录验证）。
- 仅支持单列排序（点击列头替换排序，再次点击切换升降序），不支持多列排序；≤720px 隐藏排序列。

## 清理

- 停止临时服务，释放端口（8003）。
