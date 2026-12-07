# 天文实验设计规范

八个实验的共用设计规范在本目录维护。尺寸以 1920×1080 设计画幅为基准。修改规范时，在对应主题下保留适用范围、例外和确认状态。

| 主题 | 规范正文 | 自动检查与覆盖 |
| --- | --- | --- |
| 字体、字号、字重、数字排版 | [字体规范](TYPOGRAPHY.md) | [standards.json](standards.json) 中的 `fontSizesPx` 是基准字号与行高，`fontRoles` 按角色给出字号变量和字重。项目静态 lint 核对字体文件、变量数值、公共布局字重，以及八个实验排版样式中登记的正文和标题角色。傅科摆登记的是参数面板标题。规范站浏览器检查各角色实际显示的字号与字重。 |
| 品牌色、控件状态、科学语义色例外 | [品牌色板](BRAND_COLOR_REFERENCES.md) | 色板表直接供 lint 读取。静态检查核对公共样式的色值，品牌 lint 核对登记页面的主题与实际显示的控件颜色。实验主题分配及确认状态见正文。 |
| 二维控件图标 | [图标规范](ICON_SPEC.md) | 静态检查图标清单、生成的 SVG 和登记的纯色底搭配对比度。渐变覆盖处的对比度、触屏热区、20 px 下的主体识别与主辅形比例仍需按实际控件查看。 |
| 画幅、安全区、标题与页面操作 | [页面布局](CONTROL_LAYOUT.md) | `standards.json` 的 `designViewport`、`layoutPx` 规定基准尺寸。静态检查两套公共 CSS，浏览器在两种视口测量规范站、布局样板及登记的实验状态。 |
| 步骤条、提示、弹窗、材质和状态 | [视觉与控件规范](VISUAL_SPEC.md) | `horizontalStepper` 定义横向步骤条尺寸。布局与品牌 lint 检查已接入的步骤条、圆角、提示及聚光引导。纵向章节条、教学语义和指定实验的例外见正文。 |
| 往返、恢复、可见性与触屏操作 | [交互状态](INTERACTION.md) | [rules.json](rules.json) 登记规则、适用场景及应产生的报告项。布局与品牌 lint 在登记视口核对覆盖。数值输入声明另由 `lint:numeric-input` 检查，系统触摸键盘使用 `lint:windows-keyboard`。 |
| 场景、插画、生成素材与人工验收 | [视觉方案与素材设计](DESIGN_PREFERENCES.md) | 按文中的适用范围、资料优先级和实验需求进行人工审查。规范站样板用于对照。 |

## 八个实验的专项依据

科学参数、教学流程和页面专属决定随实验维护。下列入口保留当前实现、历史方案和待确认项的区分。

| 实验 | 需求与专项设计 |
| --- | --- |
| 傅科摆 | [需求](../../experiments/foucault-pendulum/REQUIREMENTS.md) · [实验设计资料](../../experiments/foucault-pendulum/DESIGN_REQUIREMENTS_LIBTV.md) |
| 月面环形山 | [需求](../../experiments/lunar-crater-height/REQUIREMENTS.md) · [控件分组](../../experiments/lunar-crater-height/docs/CONTROL_GROUPING_20261120.md) |
| 陨石坑撞击 | [需求与设计资料](../../experiments/meteor-impact/REQUIREMENTS.md) |
| 地球周长 | [需求](../../experiments/earth-circumference/REQUIREMENTS.md) · [页面布局](../../experiments/earth-circumference/docs/PAGE_LAYOUT.md) · [控件要求](../../experiments/earth-circumference/docs/EARTH_CONTROL_REQUIREMENTS.md) |
| 光污染与夜天光 | [需求与场景资料](../../experiments/light-pollution/REQUIREMENTS.md) · [夜景性能约定](../../experiments/light-pollution/city-night/PERFORMANCE.md) |
| 日月食 | [需求](../../experiments/solar-lunar-eclipses/REQUIREMENTS.md) · [标题布局记录](../../experiments/solar-lunar-eclipses/docs/TITLE_LAYOUT_20261116.md) |
| 牛顿望远镜 | [需求](../../experiments/newton-telescope/REQUIREMENTS.md) · [实验视觉说明](../../experiments/newton-telescope/VISUAL_SPEC.md) |
| 火箭发射 | [需求](../../experiments/rocket-launch/REQUIREMENTS.md) · [设计决定](../../experiments/rocket-launch/DESIGN_DECISIONS.md) · [交互约定](../../experiments/rocket-launch/docs/INTERACTION_CONTRACT_20261112.md) |

[共用组件接口](../../shared/components/README.md)记录接入方式。[控件盘点](../../experiments/ui-controls-demo/controls-coverage.md)、[画风研究](../../Visual-Spec/REFERENCES.md)与[历史实现记录](../../Visual-Spec/IMPLEMENTATION_BASELINE.md)用于追溯。字体正文列出当前采用的字阶和白板验收要求。

## 修改与检查

### 新网页设计检查

**交付命令**为仓库根的 `npm run check -- <入口.html> [其他入口.html ...]`。指定入口会和 Git 找到的新页一起检查。即使页面已提交或 CI 运行时工作树干净，显式入口仍会打开。根检查运行新页检查和项目静态检查。入口属于已登记实验时，另跑该实验的品牌、布局和交互场景，结果写入 `artifacts/segmented-layout-pages.json`。任一失败都会返回非零。CI 和显式的 `npm run lint:brand` 保留八个实验全量回归。下表的三个命令供单项复查。

| 命令 | 对照页 | 在浏览器中检查的内容 |
| --- | --- | --- |
| `npm run lint:typography` | [全局字体](../site/typography.html) | 可见 HTML 文字的字体家族、可加载字重和字阶。按语义角色核对字号与字重，正文核对行高，数字读数核对等宽数字及单位间隔。在主题的 13 档浅底和 surface 深底上核对文字颜色。 |
| `npm run lint:icons` | [图标总览](../site/icons.html) | 控件内或标明用途的 SVG、图片图标的图形尺寸、点击热区、SVG 引用、主辅形填色、主题色和可解析纯色底上的对比度。科学轨迹和场景插画单独验收。 |
| `npm run lint:controls` | [2D 控件](../site/controls.html) | 按钮的品牌色、纯图标按钮的形状和名称、图文顺序、页面主次操作的尺寸和排列。另查输入标签、开关与页签的状态声明、公共横向步骤条几何、胶囊输入与 Toast 状态播报。 |

在根目录运行。命令会自行启动本地服务并打开 Chromium。无参数时只检查 Git 新增的 `.html` 和 `.htm`，同时检查嵌套目录及未跟踪文件，遵循 Git 忽略规则。可直接传入一个或多个页面，也可用 `--base` 检查某个分支或提交以来新增的页面。例如：

```sh
npm run lint:typography -- design-system/site/examples/layout.html
npm run lint:icons -- --base origin/main
npm run lint:controls -- design-system/site/examples/layout.html
```

普通标题、段落、数字 `output` 和公共操作按钮可直接识别。自定义文字可用 `data-type-role="数据标签"` 等 [fontRoles](standards.json) 中的角色名标明用途。独立状态图标可在 SVG 或图片上加 `data-ui-icon`。成功、错误、警告、信息图标可用 `data-icon-state="success|error|warning|info"` 中的对应值标出语义色例外。

三项检查采样 1920×1080 下页面加载后的可见 DOM，输出每类采样数量和违规元素。页面没有相应元素时显示 0 项。完整入口另在 1920×1080 和 1280×720 检查分段间距、圆角、按钮文字、品牌色、公共步骤条和提示。发现可编辑的数字输入框后，Windows 项目预览会打开 Edge、实际点击并核对系统键盘。CI 将发现输入框的具体页面传给 Windows 作业逐页验证；本地缺少设备环境，或 Windows 无法确认数字键时，完整检查返回非零。操作后才出现的面板需登记交互路径。Canvas 内容、渐变处对比度及白板观看距离另行验收。

### 维护规范

1. 修改参数时，同步更新本目录中的机器可读值和相关说明。色板检查直接读取品牌色板的两张色值表。需要新交互断言时，在 [lint 目录](../verify/lint/) 登记实际用户路径，并在规则清单中注明适用范围。
2. 在仓库根目录运行 `npm --prefix design-system run prepare:local`，同步字体正文的字阶表和供离线打开的规范数据。运行 `npm run check` 检查规范站与实验使用的共享样式。
3. 运行 `npm --prefix design-system run check` 验证规范站、本地文件和离线导出。运行 `npm run lint:brand` 按规范检查八个实验已登记的布局、交互及品牌色，在 `artifacts/segmented-layout.json` 查看覆盖和违规。
4. 新增项目级 `lint:*` 命令时，在 [默认检查入口](../verify/lint/check-project.cjs) 接入实际执行路径。遗漏的命令会使根 `npm run check` 失败。
