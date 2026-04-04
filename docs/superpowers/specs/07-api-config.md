# API配置管理设计

## 一、阿里百炼 Coding Plan 统一接入

### 核心优势
- **统一API接口**：兼容 OpenAI 和 Anthropic 协议
- **多模型支持**：通义千问、智谱GLM、月之暗面Kimi、MiniMax
- **灵活切换**：代码自动选择最适合的模型
- **成本优化**：根据任务类型选择性价比最优模型

### API 接入点
```
OpenAI协议兼容：https://coding.dashscope.aliyuncs.com/v1
Anthropic协议兼容：https://coding.dashscope.aliyuncs.com/apps/anthropic
```

---

## 二、可用模型列表

### 通义千问系列（阿里自研）

#### qwen3-max-2026-01-23（旗舰版）
- **定位**：最强大的创作能力
- **推荐Agent**：大纲Agent、人物Agent、内容生成Agent、润色Agent
- **特点**：高质量创意写作、复杂逻辑推理
- **适用场景**：核心创作任务

#### qwen3.5-plus（平衡版）
- **定位**：性能与成本平衡
- **推荐Agent**：质量监督Agent、读者Agent、优化Agents
- **特点**：快速响应、质量稳定
- **适用场景**：质量检查、分析评估

#### qwen3-coder-plus（编程增强）
- **定位**：逻辑推理与结构化输出
- **推荐Agent**：章纲Agent、卷纲Agent
- **特点**：强逻辑性、结构化输出优秀
- **适用场景**：大纲规划、结构设计

#### qwen3-coder-next（前沿版）
- **定位**：最新技术预览
- **推荐Agent**：实验性任务
- **特点**：最新能力、可能不稳定
- **适用场景**：创新尝试

---

### 智谱GLM系列

#### glm-5（最新旗舰）
- **定位**：综合能力强
- **推荐Agent**：读者Agent、质量监督Agent
- **特点**：理解力强、评估准确
- **适用场景**：质量评估、内容审查

#### glm-4.7（稳定版）
- **定位**：稳定可靠
- **推荐Agent**：情节优化Agent、文风统一Agent
- **特点**：输出稳定、一致性高
- **适用场景**：优化调整任务

---

### 月之暗面 Kimi系列

#### kimi-k2.5
- **定位**：长文本处理专家
- **推荐Agent**：大纲Agent、卷纲Agent
- **特点**：超长上下文、记忆能力强
- **适用场景**：长篇创作、上下文关联

---

### MiniMax系列

#### MiniMax-M2.5
- **定位**：创新能力强
- **推荐Agent**：人物Agent、内容生成Agent
- **特点**：创意丰富、风格多样
- **适用场景**：创意写作、人物设计

---

## 三、Agent与模型映射策略

### 主模型推荐

```typescript
const agentModelMapping = {
  // 核心创作类 - 使用最强模型
  OutlineAgent: {
    primary: 'qwen3-max-2026-01-23',
    fallback: 'kimi-k2.5',
    strategy: 'quality_first',
    reason: '大纲是整书基础，需要最强创作能力'
  },

  CharacterAgent: {
    primary: 'qwen3-max-2026-01-23',
    fallback: 'MiniMax-M2.5',
    strategy: 'quality_first',
    reason: '人物设计需要创意和深度'
  },

  ContentGenerationAgent: {
    primary: 'qwen3-max-2026-01-23',
    fallback: 'MiniMax-M2.5',
    strategy: 'quality_first',
    reason: '内容生成是核心任务，质量优先'
  },

  PolishAgent: {
    primary: 'qwen3-max-2026-01-23',
    fallback: 'qwen3.5-plus',
    strategy: 'quality_first',
    reason: '润色直接影响阅读体验'
  },

  // 规划类 - 使用逻辑强的模型
  VolumeContentAgent: {
    primary: 'qwen3-coder-plus',
    fallback: 'kimi-k2.5',
    strategy: 'balanced',
    reason: '卷纲需要强逻辑性和长上下文'
  },

  ChapterContentAgent: {
    primary: 'qwen3-coder-plus',
    fallback: 'qwen3.5-plus',
    strategy: 'balanced',
    reason: '章纲需要结构化输出'
  },

  // 评估类 - 使用理解力强的模型
  QualitySupervisorAgent: {
    primary: 'qwen3.5-plus',
    fallback: 'glm-5',
    strategy: 'balanced',
    reason: '质量检查需要快速响应'
  },

  ReaderAgent: {
    primary: 'glm-5',
    fallback: 'qwen3.5-plus',
    strategy: 'quality_first',
    reason: '读者评估需要强理解力'
  },

  // 优化类 - 使用稳定模型
  PlotOptimizationAgent: {
    primary: 'glm-4.7',
    fallback: 'qwen3.5-plus',
    strategy: 'balanced',
    reason: '优化需要稳定输出'
  },

  StyleConsistencyAgent: {
    primary: 'glm-4.7',
    fallback: 'qwen3.5-plus',
    strategy: 'balanced',
    reason: '文风统一需要一致性'
  },

  CharacterConsistencyAgent: {
    primary: 'glm-4.7',
    fallback: 'qwen3.5-plus',
    strategy: 'balanced',
    reason: '人物一致性检查需要稳定'
  }
};
```

---

## 四、配置文件结构（YAML）

```yaml
# config/model-providers.yaml

global:
  provider: alibaba-bailian-coding-plan
  api_protocol: openai  # openai 或 anthropic
  
  # 成本控制
  cost_control:
    enable_tracking: true
    alert_threshold: 50.0    # 50元提醒
    hard_limit: 100.0        # 100元暂停
  
  # 模型选择策略
  selection_strategy: auto  # auto, manual
  fallback_enabled: true     # 自动故障转移

# 模型配置
models:
  # 通义千问系列
  - name: qwen3-max-2026-01-23
    enabled: true
    capabilities:
      - creative-writing
      - logic-reasoning
      - long-context
    context_limit: 128000
    recommended_for:
      - OutlineAgent
      - CharacterAgent
      - ContentGenerationAgent
      - PolishAgent
  
  - name: qwen3.5-plus
    enabled: true
    capabilities:
      - fast-response
      - quality-analysis
    context_limit: 32000
    recommended_for:
      - QualitySupervisorAgent
      - ReaderAgent
  
  - name: qwen3-coder-plus
    enabled: true
    capabilities:
      - logic-reasoning
      - structured-output
    context_limit: 64000
    recommended_for:
      - VolumeContentAgent
      - ChapterContentAgent
  
  - name: qwen3-coder-next
    enabled: false  # 实验性，默认禁用
    capabilities:
      - experimental
    context_limit: 64000
  
  # 智谱GLM系列
  - name: glm-5
    enabled: true
    capabilities:
      - understanding
      - evaluation
    context_limit: 128000
    recommended_for:
      - ReaderAgent
      - QualitySupervisorAgent
  
  - name: glm-4.7
    enabled: true
    capabilities:
      - stable-output
      - consistency
    context_limit: 128000
    recommended_for:
      - PlotOptimizationAgent
      - StyleConsistencyAgent
      - CharacterConsistencyAgent
  
  # 月之暗面Kimi
  - name: kimi-k2.5
    enabled: true
    capabilities:
      - ultra-long-context
      - memory
    context_limit: 200000
    recommended_for:
      - OutlineAgent
      - VolumeContentAgent
  
  # MiniMax
  - name: MiniMax-M2.5
    enabled: true
    capabilities:
      - creative
      - diverse-style
    context_limit: 64000
    recommended_for:
      - CharacterAgent
      - ContentGenerationAgent

# Agent模型映射（覆盖默认推荐）
agent_model_mapping:
  OutlineAgent:
    primary: qwen3-max-2026-01-23
    fallback: kimi-k2.5
    strategy: quality_first
  
  CharacterAgent:
    primary: qwen3-max-2026-01-23
    fallback: MiniMax-M2.5
    strategy: quality_first
  
  VolumeContentAgent:
    primary: qwen3-coder-plus
    fallback: kimi-k2.5
    strategy: balanced
  
  ChapterContentAgent:
    primary: qwen3-coder-plus
    fallback: qwen3.5-plus
    strategy: balanced
  
  ContentGenerationAgent:
    primary: qwen3-max-2026-01-23
    fallback: MiniMax-M2.5
    strategy: quality_first
  
  QualitySupervisorAgent:
    primary: qwen3.5-plus
    fallback: glm-5
    strategy: balanced
  
  ReaderAgent:
    primary: glm-5
    fallback: qwen3.5-plus
    strategy: quality_first
  
  PlotOptimizationAgent:
    primary: glm-4.7
    fallback: qwen3.5-plus
    strategy: balanced
  
  StyleConsistencyAgent:
    primary: glm-4.7
    fallback: qwen3.5-plus
    strategy: balanced
  
  CharacterConsistencyAgent:
    primary: glm-4.7
    fallback: qwen3.5-plus
    strategy: balanced
  
  PolishAgent:
    primary: qwen3-max-2026-01-23
    fallback: qwen3.5-plus
    strategy: quality_first
```

---

## 五、环境变量配置（.env）

```bash
# 阿里百炼 Coding Plan API Key
ALIBABA_BAILIAN_API_KEY=sk-xxxxxxxxxxxxxxxx

# API 接入点（二选一）
# OpenAI协议兼容
ALIBABA_BAILIAN_OPENAI_ENDPOINT=https://coding.dashscope.aliyuncs.com/v1

# Anthropic协议兼容（可选）
# ALIBABA_BAILIAN_ANTHROPIC_ENDPOINT=https://coding.dashscope.aliyuncs.com/apps/anthropic

# 数据库配置
DATABASE_PATH=./data/novel-flow.db

# WebSocket配置
WEBSOCKET_PORT=8080

# 日志配置
LOG_LEVEL=info
LOG_FILE=./logs/novel-flow.log

# 成本控制
COST_ALERT_THRESHOLD=50.0
COST_HARD_LIMIT=100.0
```

---

## 六、API调用实现

### OpenAI协议调用示例

```typescript
import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.ALIBABA_BAILIAN_API_KEY,
  baseURL: process.env.ALIBABA_BAILIAN_OPENAI_ENDPOINT
});

async function callModel(agentType: string, messages: any[]) {
  // 代码自动选择模型
  const modelSelection = configManager.getRecommendedModelForAgent(agentType);
  
  const response = await client.chat.completions.create({
    model: modelSelection.model,
    messages: messages,
    temperature: 0.7,
    max_tokens: 3000
  });
  
  return response;
}
```

### Anthropic协议调用示例

```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ALIBABA_BAILIAN_API_KEY,
  baseURL: process.env.ALIBABA_BAILIAN_ANTHROPIC_ENDPOINT
});

async function callModelWithAnthropic(agentType: string, messages: any[]) {
  const modelSelection = configManager.getRecommendedModelForAgent(agentType);
  
  const response = await client.messages.create({
    model: modelSelection.model,
    messages: messages,
    max_tokens: 3000
  });
  
  return response;
}
```

---

## 七、智能模型选择逻辑

### 选择策略（代码实现）

```typescript
class ModelSelector {
  selectModelForAgent(agentType: string, context: TaskContext): ModelSelection {
    const mapping = config.agent_model_mapping[agentType];
    
    // 策略1: 质量优先
    if (mapping.strategy === 'quality_first') {
      return this.selectQualityModel(mapping, context);
    }
    
    // 策略2: 平衡策略
    if (mapping.strategy === 'balanced') {
      return this.selectBalancedModel(mapping, context);
    }
    
    // 策略3: 成本优先
    if (mapping.strategy === 'cost_optimized') {
      return this.selectCostOptimizedModel(mapping, context);
    }
    
    // 默认：使用主模型
    return {
      model: mapping.primary,
      reason: 'default-primary'
    };
  }
  
  private selectQualityModel(mapping: any, context: TaskContext): ModelSelection {
    // 检查主模型是否可用
    if (this.isModelAvailable(mapping.primary)) {
      return {
        model: mapping.primary,
        reason: 'quality-first-primary'
      };
    }
    
    // 降级到备用模型
    if (this.isModelAvailable(mapping.fallback)) {
      return {
        model: mapping.fallback,
        reason: 'fallback-after-primary-unavailable'
      };
    }
    
    // 最终降级：选择任何可用的高质量模型
    return this.selectBestAvailableModel(['qwen3-max-2026-01-23', 'glm-5', 'kimi-k2.5']);
  }
  
  private selectBalancedModel(mapping: any, context: TaskContext): ModelSelection {
    // 考虑上下文长度
    const contextTokens = this.estimateContextTokens(context);
    
    // 如果上下文很长，选择长上下文模型
    if (contextTokens > 64000) {
      return {
        model: 'kimi-k2.5',
        reason: 'long-context-required'
      };
    }
    
    // 正常情况使用主模型
    if (this.isModelAvailable(mapping.primary)) {
      return {
        model: mapping.primary,
        reason: 'balanced-primary'
      };
    }
    
    return {
      model: mapping.fallback,
      reason: 'balanced-fallback'
    };
  }
}
```

---

## 八、故障转移与容错

### 自动故障转移

当主模型不可用时，系统自动切换到备用模型：

```typescript
async function callWithFallback(agentType: string, messages: any[]) {
  const mapping = config.agent_model_mapping[agentType];
  
  try {
    // 尝试主模型
    return await callModel(mapping.primary, messages);
  } catch (error) {
    console.warn(`主模型 ${mapping.primary} 调用失败:`, error);
    
    try {
      // 尝试备用模型
      return await callModel(mapping.fallback, messages);
    } catch (fallbackError) {
      console.error(`备用模型 ${mapping.fallback} 也失败:`, fallbackError);
      
      // 最终降级：选择任何可用模型
      const anyAvailableModel = this.getAnyAvailableModel();
      return await callModel(anyAvailableModel, messages);
    }
  }
}
```

### 模型健康检查

```typescript
class ModelHealthChecker {
  private modelStatus: Map<string, ModelStatus> = new Map();
  
  async checkModelHealth(modelName: string): Promise<boolean> {
    try {
      // 发送简单测试请求
      const response = await callModel(modelName, [
        { role: 'user', content: 'test' }
      ]);
      
      this.modelStatus.set(modelName, {
        available: true,
        lastChecked: Date.now(),
        latency: response.latency
      });
      
      return true;
    } catch (error) {
      this.modelStatus.set(modelName, {
        available: false,
        lastChecked: Date.now(),
        error: error.message
      });
      
      return false;
    }
  }
  
  getAvailableModels(): string[] {
    const available: string[] = [];
    
    for (let [model, status] of this.modelStatus) {
      if (status.available) {
        available.push(model);
      }
    }
    
    return available;
  }
}
```

---

## 九、成本监控与优化

### 实时成本跟踪

```typescript
class CostTracker {
  private projectCosts: Map<number, number> = new Map();
  
  recordUsage(projectId: number, model: string, inputTokens: number, outputTokens: number) {
    const cost = this.calculateCost(model, inputTokens, outputTokens);
    
    const currentCost = this.projectCosts.get(projectId) || 0;
    const newCost = currentCost + cost;
    
    this.projectCosts.set(projectId, newCost);
    
    // 检查阈值
    if (newCost >= config.cost_control.alert_threshold) {
      this.sendAlert(projectId, newCost);
    }
    
    if (newCost >= config.cost_control.hard_limit) {
      this.pauseProject(projectId);
    }
    
    // 保存到数据库
    database.saveTokenUsage({
      projectId,
      model,
      inputTokens,
      outputTokens,
      cost,
      timestamp: Date.now()
    });
  }
  
  calculateCost(model: string, inputTokens: number, outputTokens: number): number {
    // 阿里百炼Coding Plan统一计费
    // 具体价格需参考官方文档
    const pricing = {
      'qwen3-max-2026-01-23': { input: 0.04, output: 0.12 },
      'qwen3.5-plus': { input: 0.008, output: 0.02 },
      'qwen3-coder-plus': { input: 0.01, output: 0.03 },
      'glm-5': { input: 0.035, output: 0.035 },
      'glm-4.7': { input: 0.02, output: 0.02 },
      'kimi-k2.5': { input: 0.06, output: 0.06 },
      'MiniMax-M2.5': { input: 0.03, output: 0.03 }
    };
    
    const price = pricing[model] || { input: 0.01, output: 0.01 };
    
    return (inputTokens / 1000) * price.input + 
           (outputTokens / 1000) * price.output;
  }
}
```

---

## 十、WebUI模型配置界面

用户可以在WebUI中为每个Agent手动选择模型：

```vue
<template>
  <div class="agent-config">
    <h4>Agent模型配置</h4>
    
    <div class="model-selector">
      <label>选择模型</label>
      <select v-model="selectedModel">
        <optgroup label="通义千问系列">
          <option value="qwen3-max-2026-01-23">Qwen3 Max (旗舰版)</option>
          <option value="qwen3.5-plus">Qwen3.5 Plus (平衡版)</option>
          <option value="qwen3-coder-plus">Qwen3 Coder Plus (逻辑版)</option>
        </optgroup>
        
        <optgroup label="智谱GLM系列">
          <option value="glm-5">GLM-5 (最新旗舰)</option>
          <option value="glm-4.7">GLM-4.7 (稳定版)</option>
        </optgroup>
        
        <optgroup label="其他模型">
          <option value="kimi-k2.5">Kimi K2.5 (长文本)</option>
          <option value="MiniMax-M2.5">MiniMax M2.5 (创意)</option>
        </optgroup>
      </select>
    </div>
    
    <div class="model-info">
      <p>模型特点：{{ modelInfo.capabilities }}</p>
      <p>上下文限制：{{ modelInfo.contextLimit }} tokens</p>
      <p>推荐场景：{{ modelInfo.recommendedFor }}</p>
    </div>
  </div>
</template>
```

---

**设计文档更新完成！返回[主文档](./2026-04-04-novel-flow-design.md)**