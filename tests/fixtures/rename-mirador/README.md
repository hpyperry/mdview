# 更名 mirador 与文档重整复测文档

- 关联：Issue [#137](https://github.com/hpyperry/mirador/issues/137) / 文档与项目名整改
- 关联测试报告：`docs/testing/reports/test-report-2026-12-19-reposition-rename.md`
- 证据：非可视化改动，报告内附关键命令输出
- 夹具根：`tests/fixtures/rename-mirador/`（README-only；实际浏览入口使用仓库 `docs/`）
- 启动：

```bash
cargo build --release
./target/release/mirador --root docs --trust --port 8006 --port-tries 0
```

## 复测步骤

1. 操作：运行 `./target/release/mirador --version` 与 `--help`。
   预期：命令名与版本输出均为 `mirador`，帮助描述是“单文件离线只读目录与工作区浏览服务器”。

2. 操作：打开 `http://127.0.0.1:8006/`、`/index.md` 与 `/_nav?__mirador=nav`。
   预期：页面标题、meta description 与启动横幅使用 mirador；内部导航请求必须带
   `__mirador=nav`；不带标记的 `/search`、`/_nav`、`/_assets/app.css` 按普通文件路径
   处理（缺失即 404）。

3. 操作：打开 `/index.md`，检查页面内链、标题锚点、任务列表与代码块。
   预期：任务列表是只读复选框、标题有 `id`/锚点、裸 HTML 保留；页面无外部资源请求。

4. 操作：打开 `/search?__mirador=search&q=mirador`，切换外观浮层浅色/深色并刷新。
   预期：搜索分批与结果行正常；外观偏好保存在 localStorage 的 `mirador-theme`，
   导航展开状态键为 `mirador-nav-expanded`。

5. 操作：在含中文链接的文档点击“导出 HTML → 离线包”并解压。
   预期：zip 内的样式/脚本目录为 `_mirador/`，文档内相对链接改写正确。

6. 操作：在 TTY 中首次对临时目录启动并回答信任询问。
   预期：配置写入用户配置目录的 `mirador/trust.toml`（Linux 为
   `~/.config/mirador/trust.toml`），不再使用旧 `mdview` 目录。

7. 操作：在仓库根运行 `rg -n 'mdview|MDVIEW'`。
   预期：活跃代码、测试与现行文档无旧名；只在 `docs/archive/`、`docs/releases/`、
   旧版 `CHANGELOG.md` 记录、迁移说明和二进制示例夹具中保留旧名。

8. 操作：检查 `docs/architecture/adr/` 与 `docs/architecture/adr/README.md`。
   预期：只保留与当前实现一致的 22 篇 ADR；已被取代、与实现偏离或只是旧版本测量值/
   阈值快照的历史 ADR 已移除，索引中的链接全部可解析，剩余 ADR 不再引用已删除的
   ADR 或旧名。

## 自动化覆盖

- `cargo test`：单元/渲染/golden；覆盖内部标记、资源版本、标题/任务列表等。
- `bash tests/selftest-rust.sh`：真二进制路由、`__mirador` 内部标记、静态 HTML 原文等。
- `node tests/browser-probe.mjs`：岛屿水合、外观持久化、导航与搜索请求标记。
- `node tests/check-doc-links.mjs`、`node tests/check-css-baseline.mjs`。

## 已知限制

- 本轮不改功能行为、不重排 `F-xx`；历史发布说明与归档保留旧名，不参与“旧名清零”。
- `docs/preview/binary/real.pdf` 是二进制示例夹具，内容保留旧样本字符串。

## 清理

- 停止临时服务，释放 8006 端口；删除临时导出文件。
