# 牛顿望远镜实验边界

遵守根 AGENTS.md。实验任务只修改 experiments/newton-telescope/，本目录仍在开发中。

- 开始先阅读本实验 README.md 和 REQUIREMENTS.md。
- 公共组件只引用公开入口，不直接修改；适配层放 adapters，定制副本放 components 并登记 SOURCE.md。
- 配色由本实验决定；字体遵循 shared/typography/README.md。不把当前画面和操作方式当作定稿。
- 不引入其他实验、previews 或历史资料 的运行依赖。
- 验证：根目录 npm run check、npm test、npm run test:browser；离线交付 npm run export -- newton-telescope。
- 试玩验证当前受影响的真实操作，科学参数不明时保留待确认。不要仅凭截图或单元测试宣称实验完工。

## 本实验需求与参考入口

1. 先读本目录 [REQUIREMENTS.md](REQUIREMENTS.md)，其中列出正式功能、参数、待确认问题、核对项和初步资料位置。
2. 核对本实验当前实现及验收项。遇到文档冲突或待确认参数时向维护者报告。
3. 历史资料仅供追溯，边界见 REQUIREMENTS.md。
