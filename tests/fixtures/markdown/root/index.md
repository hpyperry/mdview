---
title: Markdown Fixture
---

# Markdown Fixture

Intro **bold** *italic* ~~strike~~ `inline`.

## Lists

- one
- two
  - nested
- [x] done
- [ ] todo

## Table

| Left | Center | Right |
|:-----|:------:|------:|
| a | b | 1 |
| `code` | **bold** | ~~del~~ |

## Code

```python
def greet(name):
    return f"hi {name}"
```

```text
plain fence
```

## Extensions

> [!NOTE]
> alert body

term
: definition

==highlight== ++insert++ ||spoiler|| H~2~O X^2^ :smile:

Footnote ref[^1]

[^1]: footnote body

$inline math$ and $$display math$$

## Links and images

[guide](guide.md) · [section](#lists) · [external](https://example.com) · [mail](mailto:a@example.com)

![pixel](img.png)

<div class="raw-html">raw <b>html</b></div>

## CJK 与自动链接

中文*强调*中文；见 https://example.com/a。结束；www.example.com 与 user@example.com。

## 标题锚点

[跳到 Lists](#lists)
