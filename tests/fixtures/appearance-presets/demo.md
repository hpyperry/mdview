# 外观预设视觉样张

用一页把两套预设会影响的元素都摆出来：标题层级、段落、引用、列表、表格、行内代码、
代码块、链接与强调。

## 二级标题

正文用来判断字号、行高和段间距。Xcode 取向是窗口灰底配白色内容面、系统蓝强调、
细灰分隔线。下面这句是普通段落，末尾带一个[链接](https://example.com)和 `inline code`。

### 三级标题

- 一级列表项
- 另一个列表项，带 `code` 与**加粗**
  - 嵌套列表项
  - 另一个嵌套项
- 最后一项

1. 有序列表第一项
2. 有序列表第二项
3. 有序列表第三项

> 引用块用来对照底色与左边框：Xcode 是淡蓝底 + 细左边框，经典是更饱和的淡蓝底。
>
> 第二段引用，检查块内段间距与首末留白。

| 列 | 含义 | 示例 |
|---|---|---|
| 预设 | 风格标识 | `xcode` / `classic` |
| 明暗 | 主题模式 | system / light / dark |
| 存储 | localStorage 键 | `mdview-style` |

```ts
type StylePreset = 'xcode' | 'classic';

export function apply(style: StylePreset): void {
  document.documentElement.dataset.style = style;
}
```

行内代码 `--read-width`、`data-style`、`#007aff` 放在句子里检查底色与字色。

---

最后一段：确认分隔线、表格横线、代码块圆角在浅色与深色下都不刺眼。
