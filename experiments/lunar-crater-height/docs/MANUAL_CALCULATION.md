# 手动网格测高

选定 A、B 后打开「手动测量」，沿水平方向数格，允许估读小数。在公式内输入格数和太阳高度角，点击「计算」得到高度差。修改输入会清除上一次结果，关闭后重新测量从空表单开始。

A、B 的水平间距含不足一格的部分时，俯视目镜自动对准两点并放大。B 所在的最后一格用九条竖向虚线分成十份，每份为 0.1 格。每个大格对应的公里数沿用全景标定，关闭手动测量即恢复全景。

Δh = 格数 × 每格公里数 × tan(太阳高度角)。网格从 A 点对齐，按全景投影比例取最接近右侧光线间距的整数公里格距。公式显示换算系数。边缘透明度跟随目镜半径，覆盖动画只在打开时播放，减少动态效果模式下直接显示网格。

输入框保留原生数字输入，在支持 VirtualKeyboard API 的浏览器中，点击已聚焦的数值框也会重新请求触摸键盘。Windows 实机需分别验证鼠标点击与触摸。浏览器专项检查使用 tools/verify-manual-calculation.cjs。

## Windows 本机预览

使用项目开发入口 `npm run dev -- --experiment lunar-crater-height` 打开终端给出的地址，点击“格数”或“高度角”即可请求 Windows 触摸键盘。项目级实机检查为 `npm run lint:windows-keyboard`。

使用 Rider 的 `http://localhost:63342` 预览时，先在项目根目录运行 `npm run dev -- --experiment lunar-crater-height --port 18793` 并保持服务运行。双击太阳高度角或辅助圆的数值条进入输入时，也会请求系统键盘。

在项目根目录运行 `python experiments/lunar-crater-height/tools/windows-preview.py`，会打开本机预览。此入口仅监听 127.0.0.1。点击公式数值框时，页面向同源预览服务请求 Windows 触摸键盘。服务先检查系统输入面板的可见区域，已打开时保留当前面板。结束预览可在终端按 Ctrl+C。

直接打开 HTML 或使用普通静态服务时，使用浏览器原生虚拟键盘 API 和系统的自动弹出设置。
