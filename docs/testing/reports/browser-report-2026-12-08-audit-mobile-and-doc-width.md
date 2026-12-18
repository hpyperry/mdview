# 窄屏顶栏提示、单列正文与宽表格自主测试（2026-12-08）

- 关联：F-100 / F-110（用户要求的全量自主测试与修复轮次）
- 夹具：[`mobile-topbar-tooltip`](../../../tests/fixtures/mobile-topbar-tooltip/README.md)、
  [`doc-width-table`](../../../tests/fixtures/doc-width-table/README.md)
- 类型：browser（浏览器/视觉）

## 环境

| 项 | 值 |
|---|---|
| 日期 | 2026-12-08 |
| 分支 / commit | `feat/comrak-baseline` @ `baa856f` + 本轮工作区改动 |
| 平台 | macOS 27.2.1 / arm64 |
| Rust / Node | cargo 1.96.0 / Node 22.22.3 |
| 浏览器 | Google Chrome 158.0.8127.108（headless） |
| 被测根 | 仓库根、`tests/fixtures/*` 各夹具、`--safe` / `--untrusted` 临时实例 |
| 端口 | 8617 / 8618 / 8700–8726 / 8790 / 8795 / 8796 / 8797 |

## 自动套件

| 套件 | 命令 | 结果 |
|---|---|---|
| 单元/集成 | `cargo test` | 101 + 137 + 32 golden 全过 |
| 黑盒 HTTP | `bash tests/selftest-rust.sh` | PASS=310 FAIL=0 |
| 浏览器探针 | `node tests/browser-probe.mjs` | PASS=453 FAIL=0 |
| TTY 信任 | `bash tests/trust-tty.sh` | PASS=9 FAIL=0 |
| artifact 冒烟 | `bash tests/smoke-artifact.sh target/release/mirador` | PASS=7 FAIL=0 |
| 全量本地验收 | `bash tests/run-all.sh` | ALL LOCAL CHECKS PASSED |

## 测试范围

除 `tests/run-all.sh` 外，本轮用 CDP 脚本额外扫了探针没覆盖的状态：

- 27 个 fixture 根目录与其中的 Markdown / HTML / 源码 / 压缩包页面；
- 1440 / 390 两档，浅色、手动深色与系统深色；320 / 360 / 900 / 1000 / 1100 /
  1200 / 1279 / 1360 / 1361 / 1600 宽度复查；
- 404、400、尾斜杠、`%2f`、`..`、压缩包越界路径、`--safe`、未信任根与第二 origin；
- 外观浮层、搜索弹层、导航抽屉、更多菜单、查找框、内联 TOC、媒体预览岛的
  实际打开状态与边界；
- 键盘 Tab 顺序与 focus 轮廓、no-JS 渲染、系统深色；
- 文件名含引号/单引号/换行/中文空格时的 `Content-Disposition`，目录 HTML 转义；
- 指向 root 外的软链接、NUL、反斜杠与双重编码路径。

## 发现与处理

| 编号 | 场景 | 现象 | 处理 | 证据 |
|---|---|---|---|---|
| 1 | 390px 全站 | 顶栏按钮的 `::after` 提示浮层居中定位，外观按钮的“Xcode · 跟随系统”向右伸出视口，`documentElement.scrollWidth` 比视口多 14px | 顶栏提示改为右对齐（`left:auto; right:0`），窄屏不再撑宽页面 | 测量：修复前 404 / 视口 390；修复后 390。截图 `mobile-tooltip-after-390.png` |
| 2 | ≤1279px 文档页 | 正文最大宽度按 `100vw - 92px` 计算且 `margin: 0`，在 390px 只占 298px 并贴左，右侧留下约 70px 空白；900–1279 同样左贴 | 单列时正文铺满主岛；≥1280 仍居中并限制 1200px | 修复前 `body 11..309`（card 10..380），修复后 `body 11..379`，截图 `doc-width-before-390.png` / `doc-width-after-390.png` |
| 3 | 窄屏宽表格 | `.content-card` 的 `overflow: hidden` 把超出正文列的表格直接裁掉，右侧列无法阅读 | 表格改为 `display:block; overflow-x:auto`，在正文列内横向滚动 | 表格 `clientWidth 328 / scrollWidth 394`；截图 `doc-table-before-390.png` / `doc-table-after-scroll-390.png` |
| 4 | 原始 HTML 夹具 | 第二 origin 的 favicon.ico 返回 404 | 不是缺陷：静态镜像是整体原字节返回，不注入 mirador favicon | 审计报告中的 `HTTP 404 /favicon.ico` 记录 |
| 5 | 未信任根 | 未加 `--trust` 仍直接放行仓库根 | 不是缺陷：本机 `trust.toml` 已持久化该根；改用 `--untrusted` 后按预期出现信任页/302 | `curl` 与浏览器复测 |

其余扫描项均通过：没有控制台异常、页面脚本错误、外链请求、重复 id、空主岛、
破损图片或额外横向溢出；320/360 下目录、源码与搜索页正常；系统深色与手动深色
一致；no-JS 下目录、搜索、Trust、404 与源码全文可读；键盘焦点轮廓可见且不越界。

## 复测步骤与证据

| 编号 | 场景 | 操作 | 预期 | 结果 | 证据 |
|---|---|---|---|---|---|
| F-100 | 390px 顶栏提示 | 打开 `/`，悬停右上角外观按钮 | 提示完整落在视口内，页面无横向滚动 | 通过 | `../evidence/2026-12-08/mobile-tooltip-after-390.png` |
| F-110 | 390px 单列正文 | 打开 `/AGENTS.md` | 正文左右留白对称、铺满主岛 | 通过 | 前/后截图各一张 |
| F-110 | 390px 宽表格 | 打开 `/AGENTS.md`，滑到表格并向右滑动 | 右侧“说明”列可完整读到，主岛不裁切 | 通过 | `doc-table-before-390.png` / `doc-table-after-scroll-390.png` |
| F-110 | 900 / 1000 / 1100 / 1279 | 调宽窗口 | 单列正文铺满；1280 起居中并限制 1200px | 通过 | CDP 尺寸数据 |
| F-110 | 1280 / 1440 | 调宽窗口 | 正文居中、主岛为 TOC 岛让位 | 通过 | 浏览器探针 `正文在主岛内居中` 等断言 |

## 覆盖缺口

- 只在 Chrome 158 上跑了自动与视觉检查；Chromium 88、Firefox、Safari 仍是
  人工/基线 lint 覆盖，没有真机回归。
- 移动端宽表格依赖手势横向滚动；headless 截图看不出滚动条，证据用了“滑到最右”
  的第二张截图。
- 未重新跑导出 PNG/PDF 的人工视觉检查；这部分由探针断言覆盖。
- 第二 origin 的 favicon 404 属于静态镜像预期，未做“补 favicon”处理。

## 结论

本轮自主测试发现并修复了 3 个布局问题：窄屏顶栏提示撑宽页面、单列正文左贴且
右侧留白过大、宽表格被主岛裁切。其余页面、交互、主题、no-JS 与安全边界未发现
新的可复现缺陷。新增 8 条浏览器断言（453 项），全量本地套件通过。
