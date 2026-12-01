# 日食实拍素材

地面观测小窗按模拟食相从日全食、日环食各 11 张及日偏食 26 张实拍照片中选帧，页面标识“实拍示意”。照片经过逐帧裁切、居中和缩放。照片采样时刻与模拟接触时刻不同。日全食首尾使用源图最接近的偏食画面。亮环开始和结束使用相邻照片，全食及环食期间使用中间帧。太阳在地平线下、自由模式、无日食和月食沿用原有模拟。

| 本地资源 | 原始资料 | 署名 |
| --- | --- | --- |
| `total.webp` | [2017-08-21 Madras 日全食，NASA 照片 NHQ201708210105](https://www.nasa.gov/image-article/2017-total-solar-eclipse-composite/) · [源图及美国公有领域标注](https://commons.wikimedia.org/wiki/File:2017_Total_Solar_Eclipse_(NHQ201708210105).jpg) | NASA / Aubrey Gemignani |
| `annular.webp` | [2023-10-14 Albuquerque 日环食，NASA SVS 14450](https://svs.gsfc.nasa.gov/14450) · [NASA 媒体使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/) | NASA / Paul Morris |
| `partial.webp` | [日偏食实拍序列](https://commons.wikimedia.org/wiki/File:Partial_Solar_Eclipse_sequence_(54419585197).jpg) · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | Steve Elliott |

全食和环食事件的偏食区共用此序列，按各自模拟食程映射取帧。偏食图集由原图裁切、居中、缩放及重新排布，依原许可 CC BY-SA 2.0 分发。

B 点播放时按每张照片的日面边缘校正圆心、半径和曝光。相邻曝光之间用首帧的完整日面补足新露出的细窄区域，按两帧测得的月缘位置插值绘制遮挡。中间画面为实拍序列的过渡示意。

三张 WebP 图集按需加载，同类日食复用已解码的图集，使用现有帧调度和 2D 小窗，无额外动画循环或 WebGL 纹理上传。图集加载失败时显示模拟画面。
