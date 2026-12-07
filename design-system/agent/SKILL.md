---
name: astronomical-design-system
description: 从八个天文实验的现行规范选择字体、图标和二维控件并验证接入。用于教学网页、组件选型或设计规范维护。
---

# 使用实验设计系统

1. 从 [设计系统入口](../README.md) 和 [规范](../spec/README.md) 找本次改动对应的用途、状态及来源。用语义字号，不把设计画幅尺寸直接写进不同内部坐标的场景。
2. 查 [公共实现](../library/README.md) 和本地规范站。保留各实验主题和业务状态。盘点快照是现状证据，原页面当前画法不能自动变成强制规范。
3. 搭建新网页时，从仓库根执行 `npm run check -- <新网页入口.html>`，多个入口一并传入，包括已提交的入口。核对报告列出的文件、视口及违规。维护规范站时在 `design-system/` 运行 `npm run check`，也可传入仓库相对入口路径。验证真实实验时另打开默认入口，实际点按、拖动或往返。登记操作后才出现的状态和白板待验项。
4. 交付时给出真实规则结果、证据路径和未验证项。规范站的样板通过不代表生产页面、离线导出或白板实机通过。

## pstack 辅助技能

按任务显式读取对应技能，沿用本项目的目录边界和验证命令。上游文件中的 Cursor 命令和其他技能名称仅供参考。

- [把重复返修变成可执行的规则](pstack/principle-encode-lessons-in-structure/SKILL.md)：把明确的要求落到共享组件、静态 lint 或浏览器检查；需要视觉判断时补充示例。
- [建立功能验收地图](pstack/create-verification-skill/SKILL.md)：缺少验收路径时，优先复用现有 Playwright 脚本和场景登记，补齐用户操作、预期结果与证据。
- [先设计组件的公开接口](pstack/architect/SKILL.md)：修改公共边界前明确参数、事件和状态归属。
- [用真实操作证明交付结果](pstack/principle-prove-it-works/SKILL.md)：运行页面与受影响的流程，记录实际结果和未覆盖项。

来源：[Cursor pstack 固定版本](https://github.com/cursor/plugins/tree/ab87fbc2134ca71833bfb23e44ac4cb398960053/pstack)，按 [MIT 许可](pstack/LICENSE) 保留上游原文。
