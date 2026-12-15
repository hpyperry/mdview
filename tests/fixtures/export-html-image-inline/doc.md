# 图片离线内嵌复测

Markdown 图片:

![PNG 原图](pic.png)

![GIF 动画](anim.gif)

![SVG 矢量](vector.svg)

![JPEG 照片](photo.jpg)

裸 HTML 图片与候选集:

<img src="pic.png" alt="裸 HTML img">

<img src="pic.png" srcset="pic.png 1x, vector.svg 2x" alt="srcset img">

<picture>
  <source srcset="vector.svg 1x, pic.png 2x">
  <img src="pic.png" alt="picture img">
</picture>

data URI 图片保持原样:

![data URI](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==)
