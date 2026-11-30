# 光污染实验边界

遵守根 AGENTS.md。实验任务只修改 experiments/light-pollution/，本目录仍在开发中。

- 开始先阅读本实验 README.md 和 REQUIREMENTS.md。
- 公共组件只引用公开入口，不直接修改；适配层放 adapters，定制副本放 components 并登记 SOURCE.md。
- 配色由本实验决定；字体遵循 shared/typography/README.md。不把当前画面和操作方式当作定稿。
- 不引入其他实验、previews 或历史资料 的运行依赖。
- 验证：根目录 npm run check、npm test、npm run test:browser；离线交付 npm run export -- light-pollution。
- 试玩验证当前受影响的真实操作，科学参数不明时保留待确认。不要仅凭截图或单元测试宣称实验完工。

## 本实验需求与参考入口

新增或修改任何功能、制定及执行跑测前，先读 [city-night/PERFORMANCE.md](city-night/PERFORMANCE.md)，按其中的功能变更检查项判断性能影响，将适用内容纳入实现与验证，并记录结果或不适用理由。整页性能诊断、调度与缓存优化同样遵守，不限于 audit 目录内的改动。运行代码仍由原模块拥有，不集中迁入检查工具目录。

1. 先读本目录 [REQUIREMENTS.md](REQUIREMENTS.md)，其中列出正式功能、参数、待确认问题、核对项和初步资料位置。
2. 核对本实验当前实现及验收项。遇到文档冲突或待确认参数时向维护者报告。
3. 唯一实现为 `city-night/`，根 `index.html` 跳转到该页。旧横版、app 编辑器、candidate/legacy 入口及相关代码资源已从主线移除，完整资料在仓库外备份；不得重新引入。现行操作见 README.md，恢复历史资料见根 docs/WORKSPACE_RECOVERY.md。
3. 历史资料仅供追溯，边界见 REQUIREMENTS.md。
