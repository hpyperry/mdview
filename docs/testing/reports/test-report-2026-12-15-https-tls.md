# HTTPS/TLS 服务与证书私钥命令行参数测试报告（2026-12-15）

- 关联：Issue #116 / F-116；Issue #119 / F-117（同端口明文 HTTP 308 重定向）
- 夹具：[`tests/fixtures/https-tls/README.md`](../../../tests/fixtures/https-tls/README.md)（复用 `tests/fixtures/export-html-linked-docs/` 根，入口 `/doc.md`）
- 类型：test（CLI + HTTPS/第二 origin 命令验证；无视觉截图）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-15 |
| 分支 / commit | `feat/https-tls` |
| 平台 | macOS（darwin）arm64 |
| Rust / Node | rustc 1.96.0 / Node v22.22.3 |
| 证书工具 | openssl 本地自签 RSA 2048（SAN localhost/127.0.0.1） |
| 被测根 | `tests/fixtures/export-html-linked-docs/` |
| 端口 | 8443（HTTPS 主）/ 8452、8453（未信任 HTTPS 主/第二 origin） |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm --prefix web run typecheck` | 通过 |
| Rust 测试 | `cargo test` | 112 单元 + 137 渲染兼容 + golden 全过 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=538 FAIL=0 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=315 FAIL=0 |
| 全量验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

新增 CLI 单测：`tls_requires_cert_and_key_together`（同时提供可解析，只给一个报错）；`html_origin_helpers_strip_ports_and_keep_ipv6` 增加 TLS 状态下 `html_origin` 返回 `https://` 的断言；`https_redirect_keeps_host_port_path_query_and_method` 覆盖 GET/POST/HEAD、Host 带/不带端口、缺失 Host、绝对 URI 目标、畸形请求行与非法 Host。

## 复测步骤与证据

| 编号 | 场景 | 命令/操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-116 | 证书 + 私钥 HTTPS 启动 | `mirador --trust --port 8443 --tls-cert cert.pem --tls-key key.pem` | 横幅 `listen: https://127.0.0.1:8443`；HTTPS 200；同端口 HTTP 失败 | 通过 | 下方命令输出 |
| F-116 | 只给一个参数 | 分别只传 `--tls-cert` / `--tls-key` | 启动失败，提示必须同时指定 --tls-cert 和 --tls-key | 通过 | 下方命令输出 |
| F-116 | 未信任根第二 origin HTTPS | `--untrusted --tls-cert ... --tls-key ... --html-port 8453` 访问 `/b.html` | 302 `location: https://127.0.0.1:8453/b.html`；第二 origin HTTPS 200 | 通过 | 下方命令输出 |
| F-116 | 不传 TLS 参数 | 默认启动 | 保持 http 横幅与行为 | 通过 | 既有 selftest/探针回归 |
| F-117 | 同端口明文 308 | `curl -i http://127.0.0.1:8443/doc.md?x=1` 与 `-X POST .../a/path` | 返回 308，Location 为 `https://127.0.0.1:8443/doc.md?x=1` / `.../a/path`，HTTPS 请求仍 200 | 通过 | 下方命令输出 |
| F-117 | 未信任第二 origin 两跳 | 主端口 HTTP/HTTPS、第二 origin HTTP/HTTPS | 主 HTTP 308 同端口 https；主 HTTPS 302 https 第二 origin；第二 origin HTTP 308 同端口 https 第二 origin；HTTPS 200 | 通过 | 下方命令输出 |

命令输出（本地自签证书）：

```text
# https 启动
listen:      https://127.0.0.1:8443
curl -k https://127.0.0.1:8443/doc.md -> 200
纯 HTTP 同端口 -> 000（连接失败）

# 只传 cert
Error: TLS 启动信息不完整：必须同时指定 --tls-cert 和 --tls-key，只提供其中一个无法启动
# 只传 key
Error: TLS 启动信息不完整：必须同时指定 --tls-cert 和 --tls-key，只提供其中一个无法启动

# 未信任根 HTTPS 第二 origin
listen:      https://127.0.0.1:8452
html:        https://127.0.0.1:8453
GET https://127.0.0.1:8452/b.html -> HTTP/1.1 302 Found
location: https://127.0.0.1:8453/b.html
GET https://127.0.0.1:8453/b.html -> 200

# 同端口明文 HTTP 308
GET http://127.0.0.1:8443/doc.md?x=1
HTTP/1.1 308 Permanent Redirect
Location: https://127.0.0.1:8443/doc.md?x=1
POST http://127.0.0.1:8443/a/path
HTTP/1.1 308 Permanent Redirect
Location: https://127.0.0.1:8443/a/path
GET https://127.0.0.1:8443/doc.md -> 200

# 未信任根四路
GET http://127.0.0.1:8452/b.html  -> 308 Location: https://127.0.0.1:8452/b.html
HEAD https://127.0.0.1:8452/b.html -> 302 location: https://127.0.0.1:8453/b.html
GET http://127.0.0.1:8453/b.html  -> 308 Location: https://127.0.0.1:8453/b.html
GET https://127.0.0.1:8453/b.html -> 200
```

## 发现

- 采用纯 Rust `rustls` 0.23（ring provider，关闭默认 aws-lc）+ `tokio-rustls`，证书/私钥 PEM 解析直接用 `rustls-pki-types` 的 `PemObject`（避免已停止维护的 `rustls-pemfile`）；不引入系统 OpenSSL 动态库，保持单文件与 musl 交叉编译友好；`deny.toml` 放行 ISC 许可证。
- `axum::serve` 通过自定义 `TlsListener` 适配 tokio-rustls，主端口与第二 HTML origin 复用同一 `TlsAcceptor`；`AppState.tls` 控制 `html_origin()` 生成 `https://` Location，并影响启动横幅。
- `--tls-cert`/`--tls-key` 成对校验放在 `Cli::tls_files()`，`main` 在绑定端口前加载证书/私钥；只传一个、文件不存在、非 PEM、证书私钥不匹配都会直接报错退出。
- 用户确认只支持 PEM 证书 + 私钥，不考虑 P12/JKS/加密私钥；启用后仅 HTTPS，不监听 HTTP。

## 覆盖缺口

- 未在浏览器中验证自签证书的完整 UI 打开流程（依赖客户端信任证书；改用 curl -k/启动与第二 origin 断言验证）。
- 未覆盖客户端证书双向认证、密码加密 PEM、P12/JKS、ALPN/HTTP2 专项；由 rustls 默认 TLS1.2/1.3 协商。
- 未在旧内核或 reverse proxy 场景做 TLS 终止测试。

## 结论

通过。F-116 支持命令行成对指定 PEM 证书与私钥启动 HTTPS，只传一项会明确报错拒绝启动；未信任根 HTML 第二 origin 使用同证书 HTTPS 并生成 https 重定向，默认 HTTP 行为不变。
