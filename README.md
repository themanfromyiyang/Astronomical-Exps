# 天文实验课

本项目包含八个天文实验网页，均已有可运行开发入口。功能、科学标定、教学流程和智慧白板实机仍按各实验分别验收；已有页面不作为完工模板。

展示面向智慧白板大屏，统一 16:9 横屏，以点击、拖拽为主。核心流程不依赖悬停或滚动；悬停与选中效果一致（选中即悬浮）。通用设计规范、实验专项入口和 lint 覆盖见[设计规范目录](design-system/spec/README.md)。

## 从这里开始

1. 阅读[贡献者使用说明](docs/STUDENT_GUIDE.md)，完成安装和仓库下载。
2. 在下表找到负责的实验，阅读需求。使用 Agent（如 Codex）开发时，也要让它读取该目录的 `AGENTS.md`。
3. 平时保存版本、上传备份；整页自检和亲自试玩通过后，再提交维护者审核。

协作规则见 [CONTRIBUTING.md](CONTRIBUTING.md)。不熟悉 GitHub 可以先按贡献者说明操作，不必先学会所有 Git 命令。

## 实验目录

[UI 控件示例页](experiments/ui-controls-demo/index.html)提供可操作的控件试样和 SVG／静态颗粒对照；[页面布局独立预览](previews/components/experiment-layout.html)展示统一安全区、标题、右上状态和右下主次操作。

| 编号 | 实验 | 当前状态 | 页面入口 | 需求 |
| --- | --- | --- | --- | --- |
| EXP-01 | 傅科摆 | 可运行开发版；整页验收待完成 | [index.html](experiments/foucault-pendulum/index.html) | [阅读](experiments/foucault-pendulum/REQUIREMENTS.md) |
| EXP-02 | 月面环形山高度 | 可运行开发版；整页验收待完成 | [index.html](experiments/lunar-crater-height/index.html) | [阅读](experiments/lunar-crater-height/REQUIREMENTS.md) |
| EXP-03 | 陨石坑撞击 | 可运行开发版；整页验收待完成 | [index.html](experiments/meteor-impact/index.html) | [阅读](experiments/meteor-impact/REQUIREMENTS.md) |
| EXP-04 | 地球周长 | 当天正午经线确认、自动夹角与测距计算；科学与整页验收待完成 | [index.html](experiments/earth-circumference/index.html) | [阅读](experiments/earth-circumference/REQUIREMENTS.md) |
| EXP-05 | 光污染 | 固定夜景、星空联动与屏幕动效；科学参数尚未标定 | [index.html](experiments/light-pollution/index.html) | [阅读](experiments/light-pollution/REQUIREMENTS.md) |
| EXP-06 | 日月食 | 可运行开发版；整页验收待完成 | [index.html](experiments/solar-lunar-eclipses/index.html) | [阅读](experiments/solar-lunar-eclipses/REQUIREMENTS.md) |
| EXP-07 | 牛顿望远镜 | 可运行开发版；整页验收待完成 | [index.html](experiments/newton-telescope/index.html) | [阅读](experiments/newton-telescope/REQUIREMENTS.md) |
| EXP-08 | 火箭发射 | 可运行开发版；整页验收待完成 | [index.html](experiments/rocket-launch/index.html) | [阅读](experiments/rocket-launch/REQUIREMENTS.md) |

`npm run dev -- --experiment <目录名>` 支持八个实验；通用离线导出支持光污染和牛顿望远镜。贡献者协作工具仍只登记这两页，其他页面须由维护者另行接入登记和导出检查，不能绕过范围校验。

## 本地运行

需要 Python 3.10+、Node.js 22+。在仓库根目录（本文件所在文件夹）打开终端，首次安装：

```sh
npm ci
npx playwright install chromium
```

选择一个入口运行，打开终端显示的地址。服务运行时保留终端，结束时按 `Ctrl+C`。

```sh
npm run dev -- --experiment newton-telescope
npm run dev -- --experiment light-pollution
npm run dev -- --experiment components
```

默认端口为 8793；占用时加 `--port 8795`，或用 `--port 0` 自动选择空闲端口，以终端输出地址为准。八个实验也都可以通过仓库根目录静态服务打开，例如：

```sh
python -m http.server 8381 --bind 127.0.0.1
```

- 傅科摆：`http://127.0.0.1:8381/experiments/foucault-pendulum/`
- 月面环形山：`http://127.0.0.1:8381/experiments/lunar-crater-height/`
- 地球周长：`http://127.0.0.1:8381/experiments/earth-circumference/`

源码需通过根目录服务访问。离线文件需单独导出：

```sh
npm run export -- newton-telescope
npm run export -- light-pollution
```

结果为 `dist/<实验目录>/index.html`，可离线打开；`dist/` 不提交到仓库。

维护者可运行 `npm run export:eight -- <输出目录>` 一次生成八个普通教学模式的独立 HTML 和校验清单。省略目录时写入 `dist/eight-pages-20261118/`。八页可分别在断网浏览器中打开。

## 检查

搭建新网页后，在根目录运行 `npm run check -- <入口.html>`。它同时检查显式指定的网页和 Git 新增 HTML，按页面执行字体、图标、控件、数字输入及两种视口的布局与品牌检查，随后运行项目静态检查和该页所属实验已登记的交互场景。GitHub Actions 在 push 和 PR 上自动运行同一入口，并执行八个实验的全量回归。检查范围和示例见[新网页设计检查](design-system/spec/README.md#新网页设计检查)。

`npm run check` 同时按[设计规范](design-system/spec/README.md)核对设计系统与实验公共样式的字号、页面布局尺寸、品牌色，以及八个实验登记的正文和标题样式。

所有供人键入数字的输入框都要声明触摸键盘布局。整数使用 `inputmode="numeric"`，允许小数的测量值使用 `inputmode="decimal"`。保留为 `type="text"` 的数值框加 `data-numeric` 标明用途。用 JS 创建数字输入框时，在设置类型后紧接着设置同一元素的 `inputMode`。`npm run lint:numeric-input` 单独检查这些声明，`npm run check` 也会执行。白板实机验收时，触摸整数框和小数框，检查键盘弹出并实际输入；经度等有符号字段还要检查负值输入。Windows 的触摸键盘设置会影响自动弹出行为。

```sh
npm run check
npm test
npm run test:browser
npm run lint:layout
```

前两项检查代码和现有测试；第三项用浏览器检查已接入页面、组件预览和离线导出，默认自行启动临时服务。自动检查后仍需亲自试玩。仅修改文档时运行前两项，并核对链接；修改页面或组件时三项都要运行。

`npm run lint:layout` 在 1920×1080 和 1280×720 下打开八个默认入口及脚本登记的交互状态，测量可见横向分段控件的左右留白、选项间距、重叠与越界。默认识别 Tab、单选组及现有分段控件。自定义控件可在外框上加 `data-segmented-control`，选项使用直接子级按钮、标签或具有 tab/radio 角色的元素。规则允许 1 CSS px 的取整误差，违规或无法进入登记状态时返回非零退出码。完整测量及覆盖清单见 `artifacts/segmented-layout.json`。在 PowerShell 中可将 `SEGMENTED_LINT_URL` 设为夜天光离线预览的 `file://` URL 来单独复核，报告写到 `artifacts/segmented-layout-preview.json`。

Windows 上通过 `npm run dev` 打开的实验和组件预览会在点击可编辑数字框时请求系统触摸键盘。`npm run lint:windows-keyboard` 需在已登录的 Windows 桌面运行，使用有界面的 Edge。它先做全项目输入声明检查，再打开八个实验的默认入口和已登记的输入场景，逐个关闭系统键盘、点击字段并核对焦点及 Windows 输入面板的实际可见区域。已发现但没有操作到的数字框会导致失败。新增按需创建数字框的交互时，把打开步骤加入 `design-system/verify/lint/lint-windows-keyboard.cjs`。触控白板的实际按键布局与输入仍需在对应设备上检查。普通静态托管和离线 HTML 的系统键盘由浏览器和设备提供。

`npm run lint:layout` 和 `npm run lint:brand` 也执行八个实验的交互状态规则。场景登记在 `design-system/verify/lint/lint-interaction-states.cjs`，提供实际操作、状态就绪条件和固定控件定位。报告的 `interactions` 记录各阶段的测量结果。

- **跨状态保持锚点**：在同一视口下，固定尺寸控件跨状态比较 x、y、宽、高。折叠或拉伸控件用 `fixedAnchors` 声明固定边或角，跨状态比较这些坐标，回到同一状态时比较该状态首次测得的完整外框。日月食分类区登记右上锚点，展开态和折叠态分别留存外框。任意测量项偏差超过 1 CSS px 即报错。
- **动效往复**：通过页面操作执行 A → B → A → B，并验证每次都到达约定状态。可中断的动效可登记转场进行中的条件、返回状态和迟到回调观察期。当前以月食相机转场覆盖中途返回。
- **页面状态规则**：检查恢复状态、关键内容遮挡、同组条目完整和对齐、退出后操作可达。共用判定和初始场景见 `design-system/verify/lint/lint-page-rules.cjs`，恢复规则复用往返路径。报告的 `ruleChecks` 列出实际覆盖及违规，未登记的路径仍需专项检查。

GitHub Actions 运行 `npm run lint:brand`，同时执行完整布局检查，并将实际控件颜色偏差作为失败处理。本地复核同样使用此命令，默认运行 Playwright 安装的 Chromium。遇到浏览器退出时，可设置 `DEBUG=pw:browser` 查看进程日志，或设置 `BROWSER_CHANNEL=chrome` 使用本机已安装的 Chrome。

## 其他文档

- [当前实现与文档状态](docs/CURRENT_STATUS.md)：八个实验的默认入口、实现阶段和已知差距。
- [文档目录](docs/README.md)：按贡献者、开发和维护用途查找。
- 实验功能、参数和验收项见上表各实验的需求文档。
- [视觉规范](Visual-Spec/README.md)、[页面与控制布局规范](Visual-Spec/CONTROL_LAYOUT.md)与[字体规范](shared/typography/README.md)：共用画风、页面骨架和字体，各实验独立配色。
- [设计资料与前端参考](docs/DESIGN_REFERENCES.md)：建议贡献者按需阅读的设计、图标和组件网站。
- [公共组件](shared/README.md)：可复用接口及预览。

仓库地址：[TeutonicMepheles/Astronomical-Exps](https://github.com/TeutonicMepheles/Astronomical-Exps)。本仓库已公开，任何人均可浏览、Clone 和 Pull，无需维护者授权。具有写入权限的协作者可 Push 自己的任务分支，并通过 PR 提交维护者审核；尚无写入权限的贡献者可先 Fork，将修改 Push 到自己的 Fork 后向本仓库发起 PR，或联系维护者添加协作者权限。请遵循上述协作流程，不直接向 main 推送。

服务端保护的历史配置见 [GitHub 配置记录](docs/GITHUB_SETUP.md)，其中私有仓库及套餐限制的记录仅代表当时状态。

2026-11-11 三实验整理与验收边界见 [交付记录](docs/LOCAL_EXPERIMENTS_DELIVERY_20261111.md)。

2026-11-13 全量整合的来源、资源剔除及验证边界见 [整合记录](docs/INTEGRATION_20261113.md)。
