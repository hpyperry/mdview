# Material 3 指南

这是生产迁移复测夹具，用于检查 **Material 3 + GitHub 浅色 / Dracula 深色**、字体与组件状态层。

## 代码与表格

| 元素 | 预期 |
|---|---|
| 主岛 | 中性边框、16px 圆角 |
| 链接 | 蓝色 `#0969da`（浅色）/ 紫色 `#bd93f9`（深色） |
| 错误 | 红色 `#cf222e`（浅色）/ `#ff5555`（深色） |

```rust
fn main() {
    println!("material 3");
}
```

> 引用块使用 accent container 底色与 4px 强调边。

> [!NOTE]
> 提示块同样跟随 Material 3 色彩角色。

- [x] Roboto 与 Roboto Mono 内嵌
- [x] Material Symbols Rounded 全量内嵌
- [ ] 人工视觉复核

相关目录：[子目录](sub/)、[子文档](sub/child.md)。
