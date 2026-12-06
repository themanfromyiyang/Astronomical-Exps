# 公共实现

[字体](typography/typography.css)和[品牌主题](components/brand-themes.css)取自原项目 `shared/`，字库保留原声明、来源和校验清单。[ExperimentLayout](components/experiment-layout.css)提供标题、状态区和主次操作的公开布局类。宿主负责颜色、业务状态与导航。在不同画幅缩放时，将公开类 design-type-scale 加在设置 --type-unit 的宿主节点上，让共享字号使用该映射。

[图标目录](icons/README.md)指向统一管理入口。旧资产快照属于盘点，不能作为新组件的公共默认。

取样基线 `da0f4ad`。本次复制供独立预览，原实验未切换引用。正式消费者迁移时决定单一维护源，避免两边长期并行修改。
