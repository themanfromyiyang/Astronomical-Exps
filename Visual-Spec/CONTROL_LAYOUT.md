# 页面与控制布局规范

本文件补充[视觉规范](VISUAL_SPEC.md)中的页面级布局约束，解决八个实验在页面留白、标题、右上控件和右下主次操作上的差异。本文是设计目标与公共接口约定，不表示八个页面已经完成迁移或整页验收。

## 设计基准

- 最终设计与验收画幅为 **1920×1080**，按 16:9 等比缩放并居中留边。
- 场景背景可以满版出血；页面标题、导航、状态和操作控件必须进入安全区。
- 现有 1600×900 内部坐标只是场景几何单位。接入方通过 `--experiment-layout-unit` 映射到最终 1920 画幅，不另建一套视觉值。
- 页面级布局使用[公共布局样式](../shared/components/experiment-layout.css)。实验只提供业务状态、主题色和控件皮肤。

## 页面安全区

| 项目 | 1920×1080 基准 | 规则 |
| --- | --- | --- |
| 四周安全边距 | 48px | 标题、右上状态和操作按钮都不越过 |
| 标题锚点 | `x=48, y=48` | 左上对齐，不包围独立卡片 |
| 内容安全区 | `x=48–1872`，`y=144–936` | 场景可满版，但可读信息和交互对象进入此范围 |
| 右下操作区 | 距右 48px、距下 48px | 当页实验的主次操作使用这一基线 |
| 操作按钮高度 | 64px | 常规主次按钮及右上跨页导航一致，右下特殊主按钮见下文 |
| 主次按钮间距 | 16px | 次按钮在主按钮左侧 |
| 按钮圆角 | 12px | 颜色、边框和阴影由实验主题皮肤提供 |

以上数值以 `--experiment-layout-unit` 为单位映射。若实验内部坐标仍为 1600×900，则公共布局实际使用 40/120/53.33 等对应逻辑值，最终在 1920×1080 显示为 48/144/64。

## 页面标题

- 使用共享字体令牌：标题 48、字重 500、行高 1.2、字距 1。
- 标题固定在左上安全区；删除标题上方的短横线、标题卡片和逐阶段独立标题字号。
- 标题保持单行，建议内容宽度不超过 560px。
- 阶段切换只更新标题、说明和业务内容，不改变标题锚点。
- 标题不使用渐变字、文字阴影、胶囊底或装饰框；主题只决定文字颜色。

公共标记：

```html
<header class="experiment-layout__heading">
  <h1 class="experiment-layout__title">地球周长实验</h1>
</header>
```

## 右上角内容

右上角通过与标题同一行、右侧对齐的 `experiment-layout__status` 承载。页面按任务需要选择以下一种内容，不在同一页面同时放两套：

1. **横向阶段进度**：沿用[共享步骤条](VISUAL_SPEC.md#步骤条stepper)，显示当前步骤、步骤编号和名称；进度交互由各实验提供。
2. **跨页导航**：当页面提供顺序跨页导航时，将通往下一教学页面的“图标 + 文字”按钮放在这里，文字使用目标页名称。没有跨页导航时，可按任务需要使用横向阶段进度或留空。导航使用 `experiment-action--secondary` 的 24/400 文字和低强调描边，保留 64px 触控高度。实色强调留给右下的当页主操作。

跨页导航沿用课程定义的显示、禁用和解锁条件。章节目录可以保留其独立位置。

右上内容的最大宽度为 760px；与左侧标题至少保留 32px 间距。点击后展开的面板必须向下或向左展开，不得改变标题和按钮的位置。

## 右下主次操作

- 操作组右对齐，主按钮始终在最右，次按钮在其左侧。
- 主按钮承载推进当前实验的动作，例如开始、发射、确认、提交或完成。跨教学页面的顺序导航放在右上。
- 次按钮承载当页的暂停、取消、重置或查看记录等辅助动作，具体角色可随实验状态变化。直接作用于场景对象的操作保留在场景中。若当页以互斥模式切换为主，可使用页签；无合适操作时可留空。
- 常规主按钮最小宽度 192px；次按钮文字形态最小宽度 128px。
- 右下主按钮可采用圆形等特殊样式，并按图文大小确定宽高、圆角和内边距。保留距右、距下各 48px 的安全边距，整个按钮应可直接点击，点击区域至少为 64×64px。展开面板时保持按钮位置不变。
- 同一操作组临时隐藏主按钮且次按钮继续可用时，保留主按钮槽位。页面只有一个固定操作，或当前状态由另一个可用操作接替主按钮时，使用最右侧槽位。
- 可用操作应能直接点击。按钮的显示与禁用遵循当页实验状态，核心流程不依赖悬停、滚轮或滚动。

## 按钮内容形式

主要和次要按钮都支持以下三种形式：

| 形式 | 修饰类 | 规则 |
| --- | --- | --- |
| 纯文字 | `experiment-action--label-only` | 隐藏图标，仅保留文字 |
| 纯 ICON | `experiment-action--icon-only` | 方形 `64×64px`；必须有 `aria-label` |
| ICON + 文字 | `experiment-action--icon-label` | 图标在前，文字在后，间距 10px |

当页主、次操作有文字时统一使用 24 px／600，图标使用 24×24 px 面性图标。主操作使用主题浅色填底和深色文字，次操作使用低强调的主题描边及低对比底色。右上顺序跨页按钮沿用 24 px／400。纯 ICON 必须提供可访问名称。字号以[统一字体规范](../shared/typography/README.md)为准。

## 公共标记

示例图标采用 Phosphor Icons Fill，来源和 MIT 许可见 [Layout Demo](../previews/components/experiment-layout.html)。

```html
<div class="experiment-layout">
  <header class="experiment-layout__heading">
    <h1 class="experiment-layout__title">地球周长实验</h1>
  </header>

  <div class="experiment-layout__status">
    <button class="experiment-action experiment-action--secondary experiment-action--icon-label" type="button">
      <svg class="experiment-action__icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm45.66,109.66-32,32a8,8,0,0,1-11.32-11.32L148.69,136H88a8,8,0,0,1,0-16h60.69l-18.35-18.34a8,8,0,0,1,11.32-11.32l32,32A8,8,0,0,1,173.66,133.66Z"/></svg>
      <span class="experiment-action__label">计算地球周长</span>
    </button>
  </div>

  <div class="experiment-layout__actions" role="group" aria-label="当页实验操作">
    <button class="experiment-action experiment-action--secondary experiment-action--icon-label" type="button">
      <svg class="experiment-action__icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><mask id="layout-reset-cutout"><rect width="256" height="256" fill="white"/><path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L60.63,81.29l17,17A8,8,0,0,1,72,112H24a8,8,0,0,1-8-8V56A8,8,0,0,1,29.66,50.3L49.31,70,60.25,60A96,96,0,0,1,224,128Z" transform="translate(51.2 51.2) scale(.6)" fill="black"/></mask><circle cx="128" cy="128" r="104" mask="url(#layout-reset-cutout)"/></svg>
      <span class="experiment-action__label">重置</span>
    </button>
    <button class="experiment-action experiment-action--primary experiment-action--icon-label" type="button">
      <svg class="experiment-action__icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z"/></svg>
      <span class="experiment-action__label">开始观测</span>
    </button>
  </div>
</div>
```

加载顺序：

1. `shared/typography/typography.css`
2. 实验自己的字体映射 `typography.css`
3. `shared/components/experiment-layout.css`
4. 实验主题控件皮肤

实验可覆盖 `--experiment-layout-unit` 和少量间距变量以兼容现有固定舞台，但不能改变标题、右上状态和右下操作三者共享的安全区基线。

## 接入检查

- 1920×1080 与 1280×720 下，标题、右上内容和操作组不重叠或越界。
- 标题值符合 48/500/1.2/1，且没有额外短横线或标题卡片。
- 主按钮在右、次按钮在左，常规按钮高度和间距一致。
- 常规纯文字、纯 ICON、文字 + ICON 三种形式都保持 64px 高度，纯 ICON 为 `64×64px` 且有可访问名称。右下特殊主按钮检查安全边距、内边距、点击区域和展开前后的位置。
- 切换右上进度和跨页导航时，左侧标题不动；“仅次按钮”状态为主按钮预留空间。
- 对话框、提示和局部面板不改变页面级操作按钮位置。

自动预览与检查入口：[experiment-layout.html](../previews/components/experiment-layout.html)、[experiment-layout.test.cjs](../previews/components/experiment-layout.test.cjs)。

## 迁移边界

本次先提供规范、公共几何样式和独立预览，不批量改写八个实验的页面结构。各实验后续按页面菜单逐步接入，并分别完成白板点击、拖拽、缩放、碰撞和视觉验收。

## 火箭发射实验的章节导航与播放控件

火箭发射实验使用左侧章节导航与右上跨页按钮。其他实验沿用上文的通用布局。

- 左侧三个章节使用共享步骤条竖排。章节节点以 1920×1080 为设计基准，胶囊高度 66 px（1280×720 下为 44 px），节点间距 40，左距 48、顶距 150，随画幅等比缩放。
- 章节主轴使用 5 px 圆点，重复间距 8 px，整体不透明度 50%。圆点线在展开的子页组旁继续贯通。章节间、展开组旁和分离阶段轨道使用相同的不透明度。
- 子页在当前章节下展开。父项与第一个子页间距 24 px，子页间距 8 px。子页文字与章节文字左对齐，子页不加圆点或独立连线。当前子页使用独立的圆端渐变底纹。
- 右上使用透明描边胶囊显示下一页名称与箭头。部件认识与组装通过页内入口推进。分级分离播放开始后，左栏替换为六个只读阶段标记。
- 高山大炮的「开始」「暂停／继续」「调整初速度」轮流占据同一网格槽位，槽宽 248 设计 px，左右内边距各 24 设计 px。布局检查验证按钮文字两侧的实际留白。
- 轨迹播放期间，标题、章节导航、部件页签、右上跳页和设置控件在 180 ms 内淡出，暂停时维持隐藏，播放结束后恢复。开启减少动态效果时直接切换。右下保留暂停／继续入口。
