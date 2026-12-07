# 品牌色板参考

2026-11-30 经原图对照确认，Data 08 与 Analysis 05 均采用截图实测色。供各实验选择独立主题色时参考。

## 采用色值

| 色阶 | Data 08 · 蓝青 | Analysis 05 · 紫 |
| --- | --- | --- |
| 主色 | `#2682A1` | `#7E68F8` |
| 60 | `#81AFBE` | `#A5A2F7` |
| 40 | `#A8C4CE` | `#BEBDF6` |
| 22 | `#C8D8DB` | `#D6D5F3` |
| 13 | `#D8E1E1` | `#E1DFEF` |

主色和浅色取自截图中避开文字、图形和边缘的区域。60、40、22、13 沿用原图标签，原图未说明计算方式。

实验主题落地时参照[视觉规范](VISUAL_SPEC.md)，结合背景、文字、控件和状态提示检查可读性。

## 辅助令牌与用途边界

辅助令牌不属于五档色板，按角色限定用途；品牌控件内的可见颜色只取五档或下表登记值。

| 令牌 | Data 08 | Analysis 05 | 允许用途 | 禁止用途 | 对比度（实测） |
| --- | --- | --- | --- | --- | --- |
| `--brand-ink` | `#173743` | `#332D76` | 13/22/40/60 浅档上的文字与面性图标；浅色主按钮文字；浅色面板的选中项和主操作 | 面板大面积铺底 | Data：13/22/40/60 = 9.48/8.59/6.88/5.29；Analysis：9.0/8.25/6.64/5.13 |
| `--brand-focus` | `#9BDCFB` | `#C9C2FF` | 保留的既有品牌令牌 | 二维控件的键盘焦点圆环 | 深底 9.59 / 8.99；13 浅档上 1.13 / 1.27 |
| `--brand-surface` | `#152D37` | `#26243F` | 实心按钮、hover/pressed 混合、阴影与渐变停靠；深底面板内的小面积承托 | 选中/当前态、步骤/进度指示、滑条底轨/滑轨、操作提示底、浮窗/弹窗底、Toast 底、铺满 viewport | surface 上使用 13/22 字时 10.79/9.78（Data）、11.38/10.43（Analysis）；surface 与页面深背景仅 1.1–1.2:1 |
| `--brand-tooltip` | `#F8E19B` | `#F1CED2` | 全屏遮罩引导的底色、羽化及内部控件派生色；**例外**：火箭发射分级分离／释放提示族（`.separation-tip`，五个停点）及牛顿望远镜放上／取下镜片轻量提示的签体与签尾 | Info Tooltip、其余轻量操作提示、普通按钮、选中态、滑轨、步骤、图表与面板底 | 使用本主题墨色文字；该族细边取 45% 墨色混提示色 |

淡黄取自核心参考图一《太阳系与望远镜观测插画》的太阳亮部，淡粉取自核心参考图二《TRAPPIST-1 天文信息海报》底部 c 行星亮面。原图保留于清理提交 `6cc796d` 的父提交，文件分别为 `01-solar-system-observation.jpg`、`02-trappist-1-infographic.jpg`。以原图左上为零点，在 (626, 230) 和 (394, 1464) 两处分别取 7×7 像素的逐通道中位数。

用途口径：

- 进度、状态与轨道只用五档和主色：步骤圆的当前态用主色；底轨/滑轨用 60 配 ink。环形山的太阳高度角与辅助轮廓数量选择器底轨用 55% 墨色混主色，搭配 13 档读数和浅色颗粒填充，以拉开已填充与未填充部分的对比。Info Tooltip 与轻量操作提示沿用本主题的 22 档浅底。全屏遮罩引导才使用专用提示色。高亮轻量短签包括牛顿望远镜放上／取下镜片和火箭发射的分级分离／释放提示。后者（`.separation-tip`，含太阳翼共五个停点）与蓝青胶囊按钮同形相邻，用 22 档会与按钮混同，故改用 `--brand-tooltip` 作底，文字墨色，细边 ink 45% 混提示色，签尾同底同边。
- 2026-12-01 用户确认：浮窗、弹窗与 Toast 改用本页色板的 22 档铺底、`--brand-ink` 深字，不再用 surface 作面板底。操作提示、步骤与轨道同样不用 surface；日月食的地面视角采用共用圆形观察窗。
- 实心控件和深底观察区域内的小面积承托可用 surface。浮窗与 Toast 的底色见上一行。

## 页面采用规则

控件统一使用两套品牌色之一。按实验页面主体和常驻面板的主色调选定，蓝青页面用 Data 08，偏紫页面用 Analysis 05。组别识别、科学标注和层级反馈沿用各实验的语义色。

当前页面采用的色系（火箭发射、地球周长、牛顿望远镜与傅科摆由用户明确指定，其余为先行采用的方案，待用户逐页确认）：

| 色系 | 实验 |
| --- | --- |
| Data 08 · 蓝青 | 月面环形山、地球周长、日月食、牛顿望远镜、火箭发射、傅科摆 |
| Analysis 05 · 紫 | 陨石坑、光污染 |

红绿状态、光路暖色、可放置目标与焦点等语义色不随主题改变。控件表面、描边、文字与主次操作必须取自所选色系。

两套主题共用品牌控件的尺寸、材质与状态。主操作和当前步骤使用弥散颗粒浅色渐变；次操作、提示与行内输入使用低强调的浅色档（22/13）或细描边，在亮底上保持透明底。`--brand-surface`（Data `#152D37`、Analysis `#26243F`）只是承托小面积控件的辅助深色，**不是品牌主色**，不用于大面积铺底或代替品牌蓝。成组的图标与分段控件优先采用浅色胶囊，选中项用深色圆角或圆形；纯图标按钮保持正圆。主题通过 [共享品牌色样式](../../shared/components/brand-themes.css) 的 `data-brand-theme="data"` 或 `data-brand-theme="analysis"` 选择。

## 固定二维控件的色值检查

在项目根目录运行 `npm run lint:brand`。检查从八个正式入口加载实际页面，对照上表逐通道核对登记控件的文字、背景、描边和 CSS 渐变色阶。主题令牌必须是该页色卡上的精确值。白、黑、透明可以用于中性文字或遮罩，深色辅助底、文字及焦点沿用主题定义。以色卡为源的品牌颗粒渐变，检查其中声明的色阶。光学镜片、光路等实验对象和场景着色由其各自规范管理。

当前检查覆盖脚本登记的控件及状态，明细见 `artifacts/segmented-layout.json` 的 `brandChecks`。新控件和新状态应加入登记。

## 来源记录

以下数值按用户提供的两张原图中的文字记录。

| 图卡主色标注 | Data 08 | Analysis 05 |
| --- | --- | --- |
| Hex | `#2E8A9E` | `#7C5CF2` |
| RGB | `46, 138, 158` | `124, 92, 242` |
| CMYK（%） | `71, 13, 0, 38` | `49, 62, 0, 5` |

## 原图与色板对照

每张图上方为原图，下方依次为图卡标注主色、截图实测主色和四档浅色。

### Data 08

![Data 08 原图与色板对照](../../Visual-Spec/references/brand-colors/data-08-comparison.png)

### Analysis 05

![Analysis 05 原图与色板对照](../../Visual-Spec/references/brand-colors/analysis-05-comparison.png)

## 附录：颜色豁免清单

以下范围不受「品牌控件可见颜色只取五档或登记值」约束，人工验收按本表执行；豁免不等于可随意换色，仍须遵守各自的语义与线型规范。

机器可读版本 `color-exemptions.json` 与独立扫描器 `design-system/verify/lint/lint-brand-color.cjs` 尚未完成校准（G1 基线、负例与接线），暂不入库；校准前以本表为人工口径，校准后与本表同源，改一处必须同步另一处。

| 范围 | 匹配方式 | 允许的颜色来源 | 理由 |
| --- | --- | --- | --- |
| 科学标注与光路 | 精确选择器：`.angle-arc`、`.angle-equation`、`.angle-guide`、`.angle-radius`、`.angle-value`、`.observation-rod-angle`、`.measure-dot`、`.measure-handle`、`.measure-label`、`.measure-layer`、`.shadow-measure-path`、`.shadow-measure-halo`、`.shadow-measure-overlay`、`.point-guides`、`#lunarShadowScale .scale-outline`、`#lunarShadowScale text`、`#lunarShadowScale [data-model-scale]`、`[data-model-scale]`（不用通配前缀，避免误豁免 `.measure-btn` 一类控件）；`experiments/**/*.css` 全量（由选择器决定是否命中）；JS 中按实际绘制用途人工判断。科学标注与光路可按本行豁免，Canvas 控件仍按品牌色检查，赋色或渐变 API 本身不能作为豁免依据 | 视觉规范第 2 节定语义：暖黄实光路、蓝色虚延长线、刻度浅色线与深色文字描边 | 表达物理量，不承担控件品牌 |
| 状态语义色 | 类名：`.calculation-status`、`.feedback-status`、`.orbit-status`、`.observation-status`、`.observation-preparation-status`、`.developer-status`、`.separation-progress-status`、`.lesson-feedback`、`.rocket-launch-toast`，属性 `[data-status]`、`[data-tone]`；可放置目标标记 | 红、绿、暖金等固定语义色，不随主题改变 | 语义一致性优先于主题 |
| 3D 场景美术与插画 | `experiments/*/assets/**` 中的材质、贴图、背景与插画（如 `telescope-eyepiece/`、手势插画位图） | 美术原色；不进入矢量控件图标体系 | 材质与光照不可用五档表达 |
| （不豁免）UI 图标资产 | `assets/ui/`、`assets/selected-icons/`、`assets/stage-icons/`、`assets/lamp-heads/` 等图标目录 | 按[图标规范](ICON_SPEC.md)重绘或改用令牌，不套用上一行豁免 | 属于控件图标，是图标改造对象 |
| 阅读型内容配图 | `Visual-Spec/references/**`、`experiments/*/assets/storyboard*/**`、`experiments/*/docs/**` | 原图颜色 | 记录与对照用途 |
