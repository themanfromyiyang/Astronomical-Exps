# 天文实验设计系统

从八个既有实验整理字体、图标和 2D 控件。本目录独立启动。项目与设计系统的 lint 实现集中在 [verify/lint/](verify/lint/)。八个实验的检查命令从仓库根目录运行，规范站的检查命令从本目录运行。

本地直接打开 [index.html](index.html) 即可。在 Rider 编辑器里按住 Shift 点 Edge 或 Chrome 图标，用本地文件方式预览。无需先运行命令或生成导出包。

```sh
cd design-system
npm run dev
```

打开终端显示的网址（默认端口 8794）。站点运行不需要安装依赖或联网。字体、图标和 2D 控件各有独立索引页。图标页集中检索与预览 Kubai 的平面双色图标。控件页按类型直接试用样张，可在同一页面切换材质对照和布局样板。展示标题与导航使用规范名称，样张保留太阳高度角、灯光亮度等实际场景的标签、读数和单位。

需要把站点作为单个文件发给别人时，在本目录运行 `npm run export`。产物为 `dist/astronomical-design-system.html`，保留所有栏目和可操作样张，字体、图标和规则数据均内嵌。独立运行 `npm run test:offline` 可重新导出并断网验证。

[规范目录](spec/README.md)集中维护字体、配色、图标、布局、控件和交互验收。改动规范 JSON 或 Kubai 图标目录后，运行 `npm run prepare:local` 同步现行字阶表和本地预览数据。直接打开入口时使用随源码提供的数据，无需运行此命令。

| 位置 | 用途 |
| --- | --- |
| [spec/](spec/README.md) | 字体用途、图标规范、规则和验收条件 |
| [library/](library/README.md) | 可直接引用的现有字体、主题和页面骨架 |
| [site/](site/) | 规范站、现有资产盘点和控件样张 |
| [build/](build/) | 从规范站生成独立 HTML |
| [agent/SKILL.md](agent/SKILL.md) | Agent 的选型、接入与验收入口，可显式读取 |
| [verify/](verify/) | 本地服务、静态 lint 和浏览器检查 |

独立安装验证工具后执行 `npm run check`。在同一仓库已有 Playwright 时可以复用现有安装。独立安装命令如下。

在本仓库搭建新网页时，从仓库根执行 `npm run check -- <入口.html>`。规范站的 `npm run lint` 和 `npm run check` 也会检查 Git 新增页面，并接受仓库相对路径或绝对路径。目录单独使用、没有 Git 基准时，请传入目录内的入口；新页检查使用 Python 3.10+ 启动本地服务并检查数字输入。

```sh
npm ci
npx playwright install chromium
npm run check
```

如使用本机已安装的 Chrome，设置 `BROWSER_CHANNEL=chrome` 后运行。检查报告与截图在 `artifacts/latest/`。旧控件或旧图标出现在站内表示可以查阅，不能据此宣称已经迁移、白板验收或符合双色规范。

首版读取本地字体，复用现有示例的交互，仅按用户操作更新页面。没有引入持续帧循环、WebGL 或远程运行依赖。本项目的页面验收不替代八个实验原有检查。
