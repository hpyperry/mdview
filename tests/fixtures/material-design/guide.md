# Material 3 指南

这是生产迁移复测夹具，用于检查 **M3 冷灰表面 + 蓝色点缀**、字体与组件状态层。

## 代码与表格

| 元素 | 预期 |
|---|---|
| 主岛 | 冷灰边框、16px 圆角 |
| 链接 | 蓝色 `#345da4` |
| 错误 | 红色 `#b4271f` |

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
