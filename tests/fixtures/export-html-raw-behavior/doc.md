# 原始内容行为与代码复制

这段文档同时验证 Markdown 裸 HTML 的原始行为与代码块复制按钮。

<script>window.__miradorRawScript = 'raw-ok';</script>

<div id="raw-onclick" onclick="this.dataset.clicked='yes'">点我</div>

<iframe id="raw-frame" srcdoc="<p id='frame-text'>frame</p>"></iframe>

<form id="raw-form" action="/submit"><input name="q" value="x"><button type="submit">提交</button></form>

<a id="raw-js-link" href="javascript:void(0)">js link</a>

## Python 代码

```python
def greet(name):
    return f"hello {name}"

print(greet("mirador"))
```

## JavaScript 代码

```js
const answer = 42;
console.log(answer);
```
