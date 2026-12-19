# 安装、运行与 Trust

这篇文档放在 `docs/guides/` 下，同时作为相对链接/图片相对路径的演示样例，并说明
当前 mirador 的启动方式、参数与安全模型。

## 构建

```bash
npm --prefix web ci
cargo build --release
# 产物：target/release/mirador（macOS/Linux）或 mirador.exe（Windows）
```

从源码构建需要 Node 22；`build.rs` 会运行 `web/` 的 esbuild 构建并把
`app.js`/`app.css` 嵌入二进制。跨平台 musl 构建可先在 host 运行
`npm --prefix web run build:web`，再用 `MIRADOR_WEB_PREBUILT=web/dist` 构建。

CI 为四个目标平台构建单文件二进制：

| 平台 | target |
|------|--------|
| macOS Apple Silicon | `aarch64-apple-darwin` |
| Linux x86_64 (musl) | `x86_64-unknown-linux-musl` |
| Linux arm64 (musl) | `aarch64-unknown-linux-musl` |
| Windows x86_64 (static CRT) | `x86_64-pc-windows-msvc` |

二进制内嵌 CSS、highlight.js 与客户端脚本，运行时**不请求任何外部资源**，
也不依赖 Python/Node。

## 运行

```bash
# 服务当前目录，本机访问
mirador --root . --host 127.0.0.1

# 只暴露 Markdown、图片与 HTML 源码
mirador --root docs --host 127.0.0.1 --safe

# 端口被占用时自动 +1 重试（默认 10 次）
mirador --root docs --port 8000
```

默认监听 `127.0.0.1:8000`（只监听本机）；需要局域网访问时显式加 `--host 0.0.0.0`。

| 参数 | 默认 | 说明 |
|------|------|------|
| `--host` | `127.0.0.1` | 监听地址；局域网访问改为 `0.0.0.0` |
| `--port` | `8000` | 起始端口 |
| `--port-tries` | `10` | 端口占用时向后尝试次数 |
| `--root` | 当前目录 | 服务根目录 |
| `--safe` | 关 | 只放行 `.md`/`.markdown`、图片与 HTML 源码；文本与压缩包等 404 |
| `--max-preview` | `20M` | 超过此大小的 Markdown 直接显示源码，源码页切换轻量模式（关闭语法高亮、缩略图、页内搜索和行锚点）；不再强制下载；`0` 不限制 |
| `--export-max-bytes` | `50M` | 单文件 HTML 导出可内嵌资源总量上限；`0` 不限制 |
| `--export-max-pages` | `200` | 单文件 HTML 导出最多内嵌链接文档篇数；`0` 不限制（配合链接文档内嵌） |
| `--export-max-depth` | `16` | 单文件 HTML 导出链接递归最大层数（根文档为第 0 层）；`0` 不限制（配合链接文档内嵌） |
| `--no-search` | 关 | 关闭全文搜索 |
| `--trust` / `--untrusted` | — | 本次运行强制信任/不信任（不写入配置） |
| `--security-level` | 配置或 `0` | CSP 级别 0–3 |
| `--tls-cert` | — | TLS 证书链 PEM 文件；必须与 `--tls-key` 同时提供 |
| `--tls-key` | — | TLS 私钥 PEM 文件；必须与 `--tls-cert` 同时提供 |

启用 `--tls-cert` + `--tls-key` 后主端口接受 HTTPS；同端口收到的明文 HTTP 请求会在监听层嗅探首字节并返回 `308 Permanent Redirect` 到对应 `https://<原 Host/端口><原路径与查询>`（保留方法与路径，主端口与第二 origin 一致）。未信任根启动的 HTML 第二 origin 使用同一证书监听独立 HTTPS 端口，重定向地址也是 `https://`。只传其中一个参数会报错退出：`TLS 启动信息不完整：必须同时指定 --tls-cert 和 --tls-key，只提供其中一个无法启动`。

## Trust：为什么第一次打开会问一次

裸 HTML 按 [ADR 0006](../architecture/adr/0006-html-trust-and-csp.md) **原样透传**，
因此“是否信任这个目录”决定了页面能执行什么：

- **trusted**：Markdown 直接渲染；
- **untrusted**：每个 `.md` 首次打开出现确认页，点“仍要打开”后生成一次性令牌
  （绑定路径、60 秒有效、消费一次）。`?raw=1` 与 `?download=1` 不受拦截。

启动时如果该根目录没有已保存的信任状态，会在 TTY 里问一次并写入配置；
非交互环境默认 **untrusted**。配置位置（`directories` crate）：

| 平台 | 路径 |
|------|------|
| macOS | `~/Library/Application Support/mirador/trust.toml` |
| Linux | `~/.config/mirador/trust.toml` |
| Windows | `%APPDATA%\mirador\config\trust.toml` |

`--trust` / `--untrusted` 只影响本次运行，不写配置；`--security-level` 会写入。

## CSP（4 档）

| 级别 | 行为 |
|------|------|
| 0 Strict | 脚本只允许 per-response nonce；图片/样式/字体允许 `self`、`https:`、`data:`；`frame/form/base/object 'none'` |
| 1 Allow HTTP | 在 0 的基础上为图片/样式/字体额外允许 `http:` |
| 2 Disable（不推荐） | 不发送 CSP |
| 3 Allow localhost HTTP | 在 0 的基础上额外允许 `http://localhost:*` / `http://127.0.0.1:*` |

所有响应带 `X-Content-Type-Options: nosniff`；渲染页与源码页带 per-response nonce，
`script-src` 只信任该 nonce（没有 `'self'`）。

## 相对链接

- 回到上级：[../index.md](../index.md)
- 同级文件：[advanced.md](advanced.md)
- 回到本节：本页开头（标题自动生成 `id` 与锚点，见 [边界](advanced.md)）

## 图片相对路径

相对路径按「**当前文档所在目录**」解析，因此 `../media/logo.svg` 指向
`docs/media/logo.svg`，与用哪个 `--root` 启动无关：

![示例图片](../media/logo.svg)

以 `/` 开头的站内路径按「**服务根**」解析，所以下面这张图只有在
`--root docs` 时才加载得出来：

![示例图片（根路径）](/media/logo.svg)

### 路径里有空格

文件名带空格时，尖括号写法与百分号写法渲染出的 `src` 完全相同：

![带空格的图片（尖括号写法）](<../media/带 空格.png>)

![带空格的图片（百分号写法）](../media/带%20空格.png)

输出都是：

```html
<img src="/media/%E5%B8%A6%20%E7%A9%BA%E6%A0%BC.png" alt="…" />
```

> 相对目标按现行 URL 契约**解码两次、编码一次**。代价是文件名里**字面**含
> `%xx` 的文件（如 `x%20y.png`）不能通过相对 Markdown 目标到达；用目录索引或
> 绝对 URL 访问。理由见 [ADR 0040](../architecture/adr/0040-comrak-as-baseline.md)
> 与 [ADR 0017](../architecture/adr/0017-internal-url-query-disambiguation.md)。

## 目录结构

```text
mirador/
├─ Cargo.toml
├─ src/                     # Rust 实现
│  ├─ main.rs / lib.rs
│  ├─ cli.rs / trust.rs
│  ├─ server.rs / render.rs / assets.rs
│  ├─ encoding.rs / archive.rs / offline.rs / file_icons.rs
├─ assets/                  # 内嵌的 CSS / highlight.js / 字体 / 文件图标
├─ web/                     # TypeScript/Preact 岛屿与 Material 3 样式
├─ tests/                   # 自动套件、golden 与人工复测夹具
└─ docs/                    # 本目录
```

## 返回

[回到首页](../index.md)
