# 埃拉托色尼地球周长测量实验 · Agent 边界

遵守[根 AGENTS.md](../../AGENTS.md)和[Git 工作流程](../../docs/AGENT_GIT_WORKFLOW.md)。贡献者协作同时读[项目 Skill](../../.agents/skills/astronomical-collab/SKILL.md)。

- 实验任务只修改 `experiments/earth-circumference/`。本目录已有可运行三阶段开发版：根 `index.html` 默认进入 `textured.html`；科学模型、完整教学流程和整页验收仍未完成。
- 纹理地球 Shader 通过 `shared/components/globe-shader-renderer/` 的公开入口使用；本实验保留 15° 连续经纬网、贴图、光照和叠加配置，不恢复私有 Shader 副本。
- 公共组件通过公开 API 使用；不修改 shared，不读取内部 DOM，不引用其他实验私有实现。需要定制时在本目录 components 独立命名并记录来源和原因。
- 独立配色，遵循根 shared/typography/README.md；其他已有页面同样不是本实验的完工模板。
- 不引入 历史资料、previews 或其他实验的运行依赖；资源默认可离线交付，不新增运行时 CDN、远程字体或密钥。
- 开发、整页试玩、提交验收分开记录；根 check/test 通过不代表本实验已通过视觉、科学或教学目标验收。修改页面后需做浏览器检查、必要的离线验证和实际试玩。

## 本实验需求与参考入口

1. 先读本目录 [REQUIREMENTS.md](REQUIREMENTS.md)，其中列出正式功能、参数、待确认问题、核对项和初步资料位置。
2. 核对本实验当前实现及验收项。遇到文档冲突或待确认参数时向维护者报告。
3. 历史资料仅供追溯，边界见 REQUIREMENTS.md。
