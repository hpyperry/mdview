# HTML 文件 Trust 门控、第二 origin 与子资源

- 对应功能：F-63 / F-75 / F-76 / F-77 / F-78 / F-79 / F-96 / F-58 / F-59 / F-60 / F-61 / F-62
- 夹具根：`tests/fixtures/html/root/`

启动：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/html/root --trust --port 8003 --port-tries 0
```

- 自动测试：`node tests/run-feature.mjs html`

## 人工复测

1. 可信根访问 `/index.html`，确认原字节顶层返回、无外壳/无 CSP，脚本、localStorage、同源 fetch 正常。
2. 未信任根访问 `/index.html` 302 到 HTML 第二 origin，检查只读静态镜像、真实 MIME、module/sessionStorage/SW/fetch、目录 404。
3. `?raw=1` 始终是主 origin 源码页；`/evil.svg` 直开带 sandbox CSP 脚本不执行。
4. 检查 `legacy.html`/`docs.js` 子资源 MIME，以及第二 origin 不暴露 mirador 导航/资产。

## 清理

- 停止临时服务，释放测试端口；自动测试使用临时副本，不修改夹具文件。
