# 压缩包虚拟目录、格式与安全

- 对应功能：F-81 / F-82 / F-83 / F-84 / F-85 / F-92
- 夹具根：`tests/fixtures/archives/root/`

启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/archives/root --trust --port 8003 --port-tries 0
```

- 自动测试：`node tests/run-feature.mjs archives`

## 人工复测

1. 依次打开 `/sample.zip/`、`/sample.tar.gz/`、`/sample.tar.bz2/`、`/sample.tar.xz/`、`/sample.7z/`、`/sample.jar/`、`/sample.epub/`、`/sample.cbz/`。
2. 检查包内 Markdown 渲染、HTML 原文/第二 origin、源码页、图片与下载；压缩包可下载原包、条目可下载。
3. 检查 `inner.zip` 不递归、`encrypted.zip` 拒绝、`high-dict.tar.xz` 拒绝、`docs/page.xhtml` 走源码页。

## 清理

- 停止临时服务，释放测试端口；自动测试使用临时副本，不修改夹具文件。
