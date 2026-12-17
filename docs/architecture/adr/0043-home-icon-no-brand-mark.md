# 顶栏首页入口改用 home 图标，移除自定义品牌标与 favicon

- Status: accepted；取代 [ADR 0037](0037-brand-mark-and-favicon.md) 的品牌标记、顶栏 logo 与 favicon 部分
- Date: 2026-12-17

## 背景

ADR 0037 在顶栏最左放置蓝色 M 方块作为返回首页入口，并同时作为站点 favicon。2026-12-17
用户明确表示不需要品牌标识：首页返回入口直接用常见的 home 图标即可，不必把品牌标
放到每个标识位置。

## 决定

1. 顶栏最左的返回首页入口改为 Material Symbols Rounded `home` 图标按钮，仍链接 `/`，
   `aria-label="返回首页"`；不再输出 `<img class="brand-mark">`。
2. 移除自定义品牌标与 favicon 资产：删除 `assets/favicon.svg`、`assets/favicon.png`、
   `/_assets/favicon.svg`、`/_assets/favicon.png` 路由与 `src/assets.rs` 内嵌常量；
   页面头部用 `<link rel="icon" href="data:,">` 占位，避免浏览器额外请求 `/favicon.ico`。
3. 视觉原型同步：原型页面顶部入口改为 home 图标，画廊页头不再使用品牌图片；原型不再
   依赖 `assets/favicon.svg`。
4. 保留蓝色主题本身（GitHub 浅色 + Dracula 深色）与其余 Material 3 约定，仅移除品牌
   标识这一层。

## 后果

- 服务端单测、浏览器探针与复测文档不再要求 favicon 双链接或 `brand-mark` 图片；改为
  验证 home 图标入口与品牌标/favicon 移除。
- 二进制不再内嵌 favicon 资产，资产 hash 相应变化。
- 历史报告与 ADR 0037 保留作记录，不再按它恢复蓝色 M 标。
