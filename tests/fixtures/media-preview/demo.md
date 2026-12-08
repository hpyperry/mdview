# 媒体嵌入用例

这一页把 Markdown 里能嵌入媒体的写法都摆出来，用来对照「预览岛」现在接管了哪些。
图片、视频、音频都是真实文件，可以直接点。

## 图片语法

![彩条图](wide.png)

小图不会放大到超过原始尺寸：

![小方块](pixel.png)

引用式图片：

![引用图][pic]

[pic]: wide.png

## 链接到媒体文件

这些是普通链接，目前不会弹预览岛：

[打开视频 clip.mp4](clip.mp4)

[打开音频 tone.wav](tone.wav)

[打开图片 wide.png](wide.png)

## 裸 HTML

视频用原生控件：

<video controls src="clip.mp4" width="480"></video>

音频用原生控件：

<audio controls src="tone.wav"></audio>

裸 HTML 的图片：

<img src="wide.png" alt="裸 HTML 图片" width="320">

## 链接里包图片

徽章不包 `zoom`，点整张图会跳到目标，不弹岛：

[![徽章](pixel.png)](wide.png)

## 带标题的图片

![带标题](wide.png "彩条图标题")
