# 天文实验设计系统

从八个既有实验整理字体、图标和 2D 控件。本目录独立启动。原实验的默认入口、现有公共实现和检查脚本保持原位。

```sh
cd design-system
npm run dev
```

打开终端显示的网址（默认端口 8794）。站点运行不需要安装依赖或联网。字体、图标和 2D 控件各有独立索引页。

| 位置 | 用途 |
| --- | --- |
| [spec/](spec/README.md) | 字体用途、图标规范、规则和验收条件 |
| [library/](library/README.md) | 可直接引用的现有字体、主题和页面骨架 |
| [site/](site/) | 规范站、现有资产盘点和控件样张 |
| [agent/SKILL.md](agent/SKILL.md) | Agent 的选型、接入与验收入口，可显式读取 |
| [verify/](verify/) | 本地服务、静态 lint 和浏览器检查 |

独立安装验证工具后执行 `npm run check`。在同一仓库已有 Playwright 时可以复用现有安装。独立安装命令如下。

```sh
npm ci
npx playwright install chromium
npm run check
```

如使用本机已安装的 Chrome，设置 `BROWSER_CHANNEL=chrome` 后运行。检查报告与截图在 `artifacts/latest/`。旧控件或旧图标出现在站内表示可以查阅，不能据此宣称已经迁移、白板验收或符合双色规范。

首版读取本地字体，复用现有示例的交互，仅按用户操作更新页面。没有引入持续帧循环、WebGL 或远程运行依赖。本项目的页面验收不替代八个实验原有检查。
