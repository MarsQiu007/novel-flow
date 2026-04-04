# 记忆系统设计

## 一、三层记忆架构

### 第一层：工作记忆（Working Memory）
**当前任务的即时上下文**
- currentTask: 当前任务描述
- inputContext: 输入数据（其他Agent输出）
- generationHistory: 本次任务的所有尝试记录
- feedbackReceived: 本次收到的反馈

### 第二层：短期记忆（Short-Term Memory）
**当前小说项目的上下文**
- novelProjectId: 项目ID
- myPreviousOutputs: 我在这个项目中的所有历史输出
- relatedAgentOutputs: 其他Agent在这个项目的输出
- iterationHistory: 迭代修改历史
- rollbackHistory: 回退历史

### 第三层：长期记忆（Long-Term Memory）
**跨项目的知识积累**
- successfulCases: 我的历史成功案例
- failedCases: 我的历史失败案例
- learnedPatterns: 我学到的创作模式
- optimizedPrompts: 我优化的提示词模板
- skillEvolution: 我的Skill进化历史

---

## 二、四阶段进化循环

```
执行任务 → 收集反馈 → 分析成败 → 优化策略 → 进化Skill → 执行任务
```

### 阶段1：反馈收集
- 结构验证反馈（代码）
- 质量监督反馈（Agent）
- 读者反馈（Agent）
- 迭代效率反馈（代码计算）
- 人类干预反馈（如果有）

### 阶段2：成败分析
**成功分析（代码提取）**：
- 识别有效策略
- 分析提示词效果
- 分析上下文利用效果

**失败分析（代码提取）**：
- 结构问题
- 质量问题
- 读者体验问题
- 根因分析

### 阶段3：策略优化
**强化成功策略**：
- 固化有效模式到长期记忆
- 保存成功案例

**改进失败策略**：
- 调整生成参数
- 添加结构约束
- 优化策略组合

### 阶段4：Skill进化
**创建新Skill**（条件）：
- 成功案例积累 > 10个
- 新发现的模式与现有Skill不同
- 成功率 > 80%

**更新现有Skill**：
- 更新成功率统计
- 优化Skill逻辑
- 更新置信度

---

## 三、提示词自动优化

**触发条件**：每10次任务后执行

**优化流程**：
1. 分析提示词问题（缺少指令、冗余指令）
2. 生成优化提示词
3. 验证优化效果
4. 保存新版本

---

**下一步**: 查看[上下文管理设计](./04-context-management.md)