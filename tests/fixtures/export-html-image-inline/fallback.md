# 图片失败回退

缺失的同源图片:

![缺失图片](/missing.png)

外链图片:

![外链图片](https://example.invalid/offline.png)

大图片（浏览器探针会在导出时替换为超过 50 MB 的响应）:

<img id="oversized-image" src="huge.svg" alt="超大图片">

超大图片后的正常图片仍应内嵌:

![后续图片](pic.png)
