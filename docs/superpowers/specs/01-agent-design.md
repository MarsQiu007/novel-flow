# Agent设计

## 一、核心Agent列表（11个）

### 1. 大纲Agent (OutlineAgent)
- **职责**: 整书主线框架、世界观设定、全书时间轴
- **层级**: 整书级（百万字级别）
- **推荐模型**: qwen-long
- **输出**: 大纲文档、世界观设定、全书主线时间轴

### 2. 人物Agent (CharacterAgent)
- **职责**: 全书人物体系、主要角色档案、人物关系网
- **层级**: 整书级
- **推荐模型**: qwen-max或qwen-plus
- **输出**: 人物档案库、人物关系图、人物成长路线

### 3. 卷纲Agent (VolumeOutlineAgent)
- **职责**: 将大纲分解为若干卷，规划每卷核心情节
- **层级**: 卷级（20-30万字级别）
- **推荐模型**: qwen-long
- **输出**: 分卷规划表、每卷核心情节主线、卷间衔接设计

### 4. 章纲Agent (ChapterOutlineAgent)
- **职责**: 将卷纲分解为章节结构，规划每章核心情节
- **层级**: 章级（3000-5000字级别）
- **推荐模型**: qwen-turbo
- **输出**: 章节规划表、每章核心事件、章节间衔接点

### 5. 内容生成Agent (ContentGenerationAgent)
- **职责**: 根据章纲生成具体章节内容文本
- **层级**: 段落级（微观内容）
- **推荐模型**: qwen-long或qwen-max
- **输出**: 章节初稿文本

### 6. 情节优化Agent (PlotOptimizationAgent)
- **职责**: 检查情节逻辑连贯性、转折合理性
- **推荐模型**: qwen-plus或claude
- **输出**: 情节优化建议

### 7. 文风统一Agent (StyleConsistencyAgent)
- **职责**: 确保全书文风统一、语言风格一致
- **推荐模型**: qwen-plus
- **输出**: 文风调整建议

### 8. 人物一致性Agent (CharacterConsistencyAgent)
- **职责**: 检查人物言行是否符合设定
- **推荐模型**: qwen-plus
- **输出**: 人物一致性报告

### 9. 润色Agent (PolishAgent)
- **职责**: 修辞优化、节奏调整、细节打磨
- **推荐模型**: qwen-max
- **输出**: 润色后的最终章节文本

### 10. 质量监督Agent (QualitySupervisorAgent) ⭐
- **职责**: 对每个Agent输出进行质量评估，判断是否符合标准
- **推荐模型**: qwen-plus或claude
- **工作模式**:
  1. 接收Agent输出结果
  2. 检查质量分数
  3. 如果低于阈值，生成改进建议
  4. 要求重新执行
  5. 循环直到达标（最多5次）

### 11. 读者Agent (ReaderAgent) ⭐
- **职责**: 以读者视角评估最终章节输出，决定回退
- **推荐模型**: qwen-max或claude
- **评估维度**: 文风体验、情节吸引力、人物可信度、逻辑连贯性
- **回退决策**:
  - 文风不佳 → 润色Agent
  - 章节逻辑问题 → 章纲Agent
  - 人物问题 → 人物Agent
  - 大纲问题 → 大纲Agent

---

## 二、双层监督机制

### 第一层：过程监督（质量监督Agent）
- 在每个Agent完成后立即检查
- 确保单个步骤输出符合标准
- 轻量级迭代

### 第二层：结果监督（读者Agent）
- 在章节完整生成后整体评估
- 以读者视角判断最终阅读体验
- 深度诊断问题根源，决定战略性回退

---

## 三、Agent协作流程

```
用户提供创意
  ↓
大纲Agent → 质量监督检查
  ↓
人物Agent → 质量监督检查
  ↓
卷纲Agent → 质量监督检查
  ↓
章纲Agent → 质量监督检查
  ↓
内容生成Agent → 质量监督检查
  ↓
情节优化 → 文风统一 → 人物一致性 → 润色
  ↓
读者Agent整体评估
  ↓ (如果未通过)
回退到对应步骤
  ↓ (如果通过)
章节定稿入库
```

---

## 四、Skill配置

每个Agent可配置多个Skill，例如：

**大纲Agent Skills**:
- outline-generation（大纲生成）
- plot-structure（情节结构分析）

**人物Agent Skills**:
- character-design（人物设计）
- relationship-mapping（关系网络）

**内容生成Agent Skills**:
- narrative-writing（叙述写作）
- scene-description（场景描写）
- dialogue-generation（对话生成）

---

**下一步**: 查看[流程控制设计](./02-workflow-control.md)