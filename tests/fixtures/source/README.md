# 源码页、行锚点、分块与轻量模式

- 对应功能：F-28 / F-29 / F-30 / F-31 / F-32 / F-33 / F-34 / F-35 / F-101 / F-106 / F-107 / F-108 / F-109 / F-122
- 夹具根：`tests/fixtures/source/root/`

启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/source/root --trust --port 8003 --port-tries 0
```

- 自动测试：`node tests/run-feature.mjs source`

## 人工复测

1. 打开 `/demo.rs`，检查行号、语法高亮、点击行号 `#L3` 跳转、页内查找与复制、minimap/large 文件表现。
2. 打开 `/plain.txt`、`/notes`、`/mdx.mdx` 确认源码页头与编码/行数信息；`?raw=1` 查看 Markdown 源码。
3. 自动测试会在临时副本生成 >256KB 且 >500 行文件与 >20MiB 文件，分别验证分块懒加载与 `data-source-lite` 轻量模式。

## 清理

- 停止临时服务，释放测试端口；自动测试使用临时副本，不修改夹具文件。
