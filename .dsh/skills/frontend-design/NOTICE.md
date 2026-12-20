# 来源、改动与许可

本目录中的技能 `frontend-design`（中文与 DeepSeek Harness 环境增强版）是基于下列两个 Apache-2.0 项目的**衍生整合**，不是 Anthropic 或 DeepSeek 官方发布，也不表示它们对本版本的认可。

## 底本：Anthropic 官方 frontend-design

- 来源：<https://github.com/anthropics/skills/tree/main/skills/frontend-design>
- 固定底本提交：`41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f`（2026-09-03，「Update frontend-design skill to avoid generic design defaults」）
- 未改动的英文原文：`references/upstream-official-en.md`
- 许可：Apache License 2.0，全文见本目录 `LICENSE.txt`

本技能把官方原文翻译、改写为中文，并按中文页面与当前环境重组了章节：保留其立场、以题材为依据、先计划再写代码、设计与文案原则、克制与自我批评等核心方法；把「截图自查」扩展为可执行的截图流程；同时调整了个别表述（如设计计划控制在约 12 行、主题不清时给方案并继续做而不是连问）。官方原文的版权归 Anthropic 所有。

## 吸收的社区补充：dsh-frontend-design-skill

- 来源：<https://github.com/kechao-sgp/dsh-frontend-design-skill>
- 出版方/维护者：kechao-sgp 与 dsh-frontend-design-skill 作者（Copyright 2026 the dsh-frontend-design-skill authors）
- 参考提交：`dca10f6652b8e51cb336c519c9431e6ee44253ad`（v0.1.0）
- 许可：Apache License 2.0

本技能参考并改写了它的这些内容：

- 中文排版专章与细则（正文 16px 起、行高 1.7–1.9、每行 28–40 字、字体栈、标点与数字规则等），整理为 `references/typography-cn.md`。
- 更细的「去 AI 味」默认值清单，与官方清单合并为 SKILL.md 第 4 节。
- 「先出 ≤12 行设计计划、对照同类产品自审」的流程（与官方两段式同源，做了表述整合）。
- 可测量的自检与无视觉降级思路（整理为 `references/critique.md`）。其中校正了原插件的两处问题：`text-spacing-trim: space-first` 并不能自动加中西文间距，以及对比度脚本对大字阈值的粗略处理；并把过硬的「出现即改」改为结合 brief 判断的默认值清单。

原插件仍安装在本机 DSH 的 desktop profile 中但保持禁用；本目录不依赖它，也不复制它的可执行入口。

## 本工作区新增

- `scripts/visual-audit.mjs`：零 npm 依赖的真实浏览器截图与布局审计脚本，使用本机 Edge/Chrome 无头模式与 CDP。固定 CSS 布局视口到真实宽度，自动滚动触发懒加载/入场动画，输出首屏与整页 PNG 及 JSON 指标；因为 Edge 最小窗口宽约 500px，脚本不使用 `--window-size` 冒充手机宽度，也不用会缩小溢出的移动视口。
- SKILL.md 中的截图自检流程、看图清单与修复复测要求。

这一部分为在本工作区整理的新增内容，不声称来自上游官方。技能文本的后续维护者进行再分发时请保留本说明与 `LICENSE.txt`。
