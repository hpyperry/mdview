# Markdown 全类型样张

这一页按类型把 mdview 能渲染的元素全摆出来，用来对照 Xcode 与经典两套预设。
每节标题就是类型名，下面紧接着该类型的实例。

## 段落与行内格式

普通段落。**加粗**、*斜体*、***加粗斜体***、~~删除线~~、`行内代码`、
<kbd>Ctrl</kbd> 这样的裸 HTML，还有上标示例 x<sup>2</sup> 与下标 H<sub>2</sub>O。
转义示例：\*不会变斜体\*、\_不会变斜体\_、\`不会变代码\`。
实体示例：&copy; &amp; &mdash; &hellip;。

这一行末尾是两个空格，  
所以这里是硬换行。

这一行末尾是反斜杠，\
这里是另一处硬换行。

## 标题层级

### 三级标题

#### 四级标题

##### 五级标题

###### 六级标题

Setext 一级标题
==============

Setext 二级标题
--------------

## 列表

### 无序列表

- 第一项
- 第二项，带 **加粗** 和 `代码`
  - 嵌套一层
    - 嵌套两层
- 第三项

### 有序列表

1. 第一项
2. 第二项
   1. 嵌套有序
   2. 另一个嵌套有序
3. 第三项

从 5 开始的有序列表：

5. 第五项
6. 第六项

### 松散列表

- 第一段

- 第二段，中间有空行

### 任务列表

任务列表渲染成只读复选框，勾选状态保留，但不能点击：

- [ ] 未完成
- [x] 已完成
  - [x] 嵌套的已完成项
  - [ ] 嵌套的未完成项

## 引用

> 单段引用。
>
> 第二段，检查块内段间距。
>
> > 嵌套引用。
> >
> > - 引用里的列表
> > - 第二项

## 代码

行内代码：`const answer = 42;`，双反引号里的反引号：`` a ` b ``。

带语言的围栏代码块：

```ts
type StylePreset = 'xcode' | 'classic';

export function apply(style: StylePreset): void {
  document.documentElement.dataset.style = style;
}
```

不带语言的围栏代码块：

```
plain fence text
第二行
```

缩进代码块：

    indented code block
    second line

```python
def greet(name: str) -> str:
    return f"hello {name}"
```

## 表格

默认对齐：

| 列 | 含义 | 示例 |
|---|---|---|
| 预设 | 风格标识 | `xcode` / `classic` |
| 明暗 | 主题模式 | system / light / dark |
| 存储 | localStorage 键 | `mdview-style` |

带对齐与行内格式：

| 左对齐 | 居中 | 右对齐 |
|:-------|:----:|-------:|
| 文本 | **加粗** | 42 |
| `code` | [链接](https://example.com) | 3.14 |
| 长一点的单元格 | ~~删除~~ | 1,000 |

## 链接

行内链接：[示例站点](https://example.com "标题")。
相对链接：[复测文档](README.md)。
锚点链接：[跳到代码](#代码)。
引用式链接：[引用一][ref1]、[引用二][ref2]、[简写引用]。

裸链接会自动链接化：https://example.com/path?q=1
尖括号自动链接：<https://example.com/angle>

[ref1]: https://example.com/one
[ref2]: https://example.com/two "引用二标题"
[简写引用]: https://example.com/short

## 图片

![内联小图](pixel.png)

带标题的图片：

![带标题](pixel.png "图片标题")

被链接包住的图片：

[![可点图片](pixel.png)](https://example.com)

## 分隔线

上行内容。

---

中间内容。

***

下行内容。

## 裸 HTML

块级 HTML 会原样透传：

<div class="demo-note">
  <strong>这是一个 div 块</strong>，带内联样式：<span style="color:#007aff">蓝色文字</span>。
</div>

行内 HTML：<em>斜体</em>、<code>代码</code>、<br>换行标签。

## 混合嵌套

> 引用里放代码与表格：
>
> ```js
> console.log('inside quote');
> ```
>
> | 列 | 值 |
> |---|---|
> | a | 1 |

1. 列表项里放引用：

   > 引用在列表里。

2. 列表项里放代码块：

   ```bash
   mdview --root . --port 8000
   ```

## 长段落

Markdown 的排版问题往往只在长段落里暴露：行高是否够松、段间距是否稳定、行内代码
是否把行距撑开、链接下划线与文字基线是否打架。这一段故意写长，用来在 1200px
上限内观察换行、标点挤压和两端对齐的表现，也顺便看看中英文混排时 `inline code`
和 **加粗** 会不会显得过重。

最后一段：确认分隔线、表格横线、代码块圆角在浅色与深色下都不刺眼。
