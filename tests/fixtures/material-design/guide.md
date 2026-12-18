# Material 3 指南

这是统一 Material 3 设计语言的生产复测夹具，用于检查 **雾蓝灰低饱和种子色**、字体、统一中性底块的按类型文件图标与组件状态层。

## 代码与表格

| 元素 | 预期 |
|---|---|
| 主岛 | 无边框、28px 圆角、surface-container-lowest |
| 链接 | 雾蓝灰 `#4F5F73`（浅色）/ `#B9C8DD`（深色） |
| 错误 | 红色 `#B3261E`（浅色）/ `#F2B8B5`（深色） |

```rust
fn main() {
    println!("material 3");
}
```

> 引用块使用 surface-container 底色与 4px primary 强调边。

> [!NOTE]
> 提示块使用 secondary-container tonal 底色。

- [x] Roboto 与 Roboto Mono 内嵌
- [x] Material Symbols Rounded 全量内嵌
- [ ] 人工视觉复核

相关目录：[子目录](sub/)、[子文档](sub/child.md)。
