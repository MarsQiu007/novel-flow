# 流程控制设计

## 一、核心原则

**代码控制流程，大模型生成内容**
- 结构控制引擎：代码管理层级分解、字数分配
- 验证引擎：代码验证Agent输出结构
- 回退引擎：代码根据反馈决定回退点

---

## 二、字数区间控制

```typescript
const novelStructure = {
  totalWordCount: { min: 1000000, max: 1500000, optimal: 1200000 },
  volumeWordCount: { min: 250000, max: 350000, optimal: 300000 },
  chapterWordCount: { min: 2800, max: 4500, optimal: 3300 }
};
```

---

## 三、结构控制引擎

### 卷级分解（代码计算）
- 输入：总字数120万
- 输出：4卷，每卷30万字，每卷90章
- 结构：起15章 + 承40章 + 转20章 + 合15章

### 章级分解（代码计算）
- 输入：卷规划
- 输出：90章，每章3300字
- 模板：每3章必有悬念，必须有对话

---

## 四、流程编排器

```typescript
enum WorkflowStep {
  OUTLINE_GENERATION = 1,
  CHARACTER_DESIGN = 2,
  VOLUME_PLANNING = 3,
  VOLUME_CONTENT_GENERATION = 4,
  CHAPTER_PLANNING = 5,
  CHAPTER_CONTENT_GENERATION = 6,
  CHAPTER_TEXT_GENERATION = 7,
  PLOT_OPTIMIZATION = 8,
  STYLE_UNIFICATION = 9,
  CHARACTER_CONSISTENCY = 10,
  POLISH = 11,
  READER_ASSESSMENT = 12,
  FINAL_APPROVAL = 13
}
```

**代码控制**：
- 执行顺序
- 步骤跳转
- 回退决策
- 重试次数（最多5次）

---

## 五、结构验证引擎

### 大纲验证（代码检查）
- 必须有主线情节（>500字）
- 必须有世界观设定（时代背景、地理环境、社会结构、力量体系）
- 卷数必须符合规划

### 人物验证（代码检查）
- 必须有主角
- 主角档案必须包含：姓名、年龄、性格、背景故事、能力、成长目标
- 至少3个核心配角
- 至少5条人物关系线

### 卷纲验证（代码检查）
- 必须有完整的起承转合
- 章节数符合规划
- 字数在区间内
- 必须有转折点和高潮点

### 章纲验证（代码检查）
- 必须有核心事件（>100字）
- 符合章节模板（悬念、对话）
- 字数在区间内

---

## 六、回退决策引擎

### 代码决策规则

```typescript
const rollbackMapping = {
  "style_problem": WorkflowStep.POLISH,
  "chapter_logic_problem": WorkflowStep.CHAPTER_CONTENT_GENERATION,
  "volume_logic_problem": WorkflowStep.VOLUME_CONTENT_GENERATION,
  "character_problem": WorkflowStep.CHARACTER_DESIGN,
  "outline_problem": WorkflowStep.OUTLINE_GENERATION
};
```

### 防止死循环
- 最大迭代次数：5次
- 同一章节回退次数限制：3次
- 超过阈值暂停并通知人类

---

**下一步**: 查看[记忆系统设计](./03-memory-system.md)