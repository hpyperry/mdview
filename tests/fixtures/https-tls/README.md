# HTTPS / TLS 复测文档

- 关联：Issue #116 / F-116；Issue #119 / F-117（同端口明文 HTTP 308 重定向）
- 关联测试报告：[`docs/testing/reports/test-report-2026-12-15-https-tls.md`](../../../docs/testing/reports/test-report-2026-12-15-https-tls.md)
- 夹具根：复用 `tests/fixtures/export-html-linked-docs/`（可直接作为 `--root`）
- 启动前生成本地自签证书：

```bash
mkdir -p /tmp/mirador-tls
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout /tmp/mirador-tls/key.pem -out /tmp/mirador-tls/cert.pem \
  -days 1 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

- 启动（HTTPS）：

```bash
cargo build --release
./target/release/mirador --root tests/fixtures/export-html-linked-docs --trust \
  --host 127.0.0.1 --port 8443 --port-tries 0 \
  --tls-cert /tmp/mirador-tls/cert.pem --tls-key /tmp/mirador-tls/key.pem
```

- 入口：`https://127.0.0.1:8443/doc.md`（自签证书用 `curl -k` 或浏览器信任本地证书）

## 复测步骤

1. 操作：只传 `--tls-cert` 或只传 `--tls-key` 启动。
   预期：进程拒绝启动并输出“TLS 启动信息不完整：必须同时指定 --tls-cert 和 --tls-key，只提供其中一个无法启动”。
2. 操作：传证书 + 未加密 PEM 私钥启动，查看启动横幅与日志；分别访问同端口明文 HTTP 与 HTTPS。
   预期：横幅 `listen: https://127.0.0.1:8443`；`curl -k https://127.0.0.1:8443/doc.md` 返回 200；`curl -i "http://127.0.0.1:8443/doc.md?x=1"` 返回 `308 Permanent Redirect` 与 `Location: https://127.0.0.1:8443/doc.md?x=1`（POST 也返回 308 且保留路径）。
3. 操作：`--untrusted` 与 `--tls-cert/--tls-key` 启动，访问主端口与第二 origin 的 HTTP/HTTPS。
   预期：主端口明文 HTTP 返回 308 到主端口 https；HTTPS 主端口 302 到 HTML 第二 origin `https://127.0.0.1:8451/b.html`；第二 origin 明文 HTTP 返回 308 到 `https://127.0.0.1:8451/b.html`；第二 origin HTTPS 返回 200；横幅 `html: https://...`。
4. 操作：用空连接/畸形请求访问 HTTPS 端口后继续访问 HTTPS。
   预期：畸形/空连接被关闭，不阻塞后续 TLS/HTTP 重定向连接。
4. 操作：使用不存在的证书/错误私钥/不匹配证书私钥启动。
   预期：启动失败并提示证书/私钥读取、解析或不匹配错误。
5. 操作：不传任何 TLS 参数启动。
   预期：保持原有纯 HTTP 行为与横幅。

## 已知限制

- 只支持 PEM 证书链 + 未加密 PEM 私钥（PKCS#1/PKCS#8/SEC1 由 rustls-pemfile 解析）；不支持 P12/JKS/密码加密私钥和命令行密码。
- 启用 TLS 后不额外监听 HTTP，也不会自动把 HTTP 请求重定向到 HTTPS。
- 第二 origin 与主端口使用同一证书；客户端需信任自签/内网 CA 才能避免浏览器证书告警。

## 清理

- 停止临时服务，释放端口（8443/8450/8451）；删除 `/tmp/mirador-tls`。
