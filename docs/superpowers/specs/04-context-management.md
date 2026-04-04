# 上下文管理设计

## 一、大模型上下文限制配置

```typescript
const MODEL_CONTEXT_LIMITS = {
  "qwen-long": {
    maxContextTokens: 10000,
    reservedForOutput: 4000,
    availableForInput: 6000
  },
  "qwen-max": {
    maxContextTokens: 8000,
    reservedForOutput: 3000,
    availableForInput: 5000
  },
  "qwen-plus": {
    maxContextTokens: 6000,
    reservedForOutput: 2000,
    availableForInput: 4000
  },
  "qwen-turbo": {
    maxContextTokens: 4000,
    reservedForOutput: 1500,
    availableForInput: 2500
  }
};
```

---

## 二、上下文预算管理

### 按Agent类型分配预算

**内容生成Agent示例**：
- 章节大纲：40% = 1000token
- 人物档案：20% = 500token
- 前几章内容：30% = 750token
- 历史经验：10% = 250token

---

## 三、优先级系统

```typescript
const CONTEXT_PRIORITY_LEVELS = {
  CRITICAL: 100,  // 必须包含，不可压缩
  HIGH: 80,       // 高优先级，尽量完整保留
  MEDIUM: 60,     // 中等优先级，可以压缩
  LOW: 40,        // 低优先级，可以大幅压缩
  OPTIONAL: 20    // 可选内容，空间不足时省略
};
```

### 优先级示例

**内容生成Agent**：
- CRITICAL: 当前章节大纲、主角档案
- HIGH: 本章涉及的配角档案
- MEDIUM: 前一章摘要
- LOW: 前3章全文、世界观设定

---

## 四、智能压缩算法

### 三级压缩策略

**轻度压缩**（保留80%+）：
- 移除冗余描述
- 保留核心内容

**中度压缩**（保留50-80%）：
- 生成结构化摘要
- 提取关键段落

**重度压缩**（保留<50%）：
- 提取关键要点列表
- 只保留核心信息

### 特殊压缩

**人物档案压缩**：
- 高优先级字段完整保留（姓名、性格、核心能力）
- 低优先级字段压缩（外貌描写、次要特征）

**前几章压缩（滑动窗口）**：
- 最近一章：轻度压缩
- 前2-3章：摘要
- 更早章节：极简要点

---

## 五、Token计数与验证

**Qwen模型**：
- 中文：约1.5字符/token
- 英文：约4字符/token

**验证流程**：
1. 计算各部分token数
2. 检查是否超限
3. 自动调整压缩策略
4. 最终验证

---

**下一步**: 查看[WebUI设计](./05-webui-design.md)