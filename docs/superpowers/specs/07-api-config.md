# API配置管理设计

## 一、混合模型池配置

### 阿里百炼（主提供商）
**模型列表**：
- qwen-long（长文本，10k上下文）
  - 推荐：大纲Agent、卷纲Agent
  - 成本：输入0.02元/1k token，输出0.06元/1k token

- qwen-max（高质量创作）
  - 推荐：人物Agent、内容生成Agent、润色Agent
  - 成本：输入0.04元/1k token，输出0.12元/1k token

- qwen-plus（平衡型）
  - 推荐：质量监督Agent、读者Agent、优化Agents
  - 成本：输入0.008元/1k token，输出0.02元/1k token

- qwen-turbo（高效型）
  - 推荐：章纲Agent
  - 成本：输入0.002元/1k token，输出0.006元/1k token

### OpenAI（备用提供商）
- gpt-4-turbo（128k上下文）
  - 推荐：读者Agent、质量监督Agent

- gpt-3.5-turbo（16k上下文）
  - 推荐：内容生成Agent

### Anthropic（专用提供商）
- claude-3-opus（200k上下文）
  - 推荐：读者Agent、大纲Agent

- claude-3-sonnet（200k上下文）
  - 推荐：人物Agent、优化Agents

---

## 二、配置文件结构（YAML）

```yaml
global:
  default_provider: alibaba-bailian
  fallback_provider: openai
  cost_limit_per_project: 100.0

providers:
  - name: alibaba-bailian
    enabled: true
    api_key_env: ALIBABA_BAILIAN_API_KEY
    models:
      - name: qwen-long
        enabled: true
        max_requests_per_minute: 60
      - name: qwen-max
        enabled: true
      - name: qwen-plus
        enabled: true
      - name: qwen-turbo
        enabled: true
    rate_limits:
      requests_per_minute: 60
      tokens_per_minute: 150000
    load_balancing:
      enabled: true
      strategy: round_robin

  - name: openai
    enabled: true
    api_key_env: OPENAI_API_KEY
    models:
      - name: gpt-4-turbo
        enabled: true
      - name: gpt-3.5-turbo
        enabled: true

  - name: anthropic
    enabled: true
    api_key_env: ANTHROPIC_API_KEY
    models:
      - name: claude-3-opus
        enabled: true
      - name: claude-3-sonnet
        enabled: true

agent_model_mapping:
  OutlineAgent:
    primary: qwen-long
    fallback: gpt-4-turbo
    strategy: quality_first

  CharacterAgent:
    primary: qwen-max
    fallback: claude-3-sonnet
    strategy: quality_first

  ContentGenerationAgent:
    primary: qwen-max
    fallback: claude-3-sonnet
    strategy: quality_first

  ReaderAgent:
    primary: qwen-plus
    fallback: claude-3-opus
    strategy: quality_first

cost_control:
  enable_tracking: true
  alert_threshold: 50.0
  hard_limit: 100.0
```

---

## 三、环境变量配置（.env）

```bash
# 阿里百炼API Keys（支持多账号负载均衡）
ALIBABA_BAILIAN_API_KEY=sk-xxx
ALIBABA_BAILIAN_API_KEY_2=sk-yyy

# OpenAI API Key
OPENAI_API_KEY=sk-zzz

# Anthropic API Key
ANTHROPIC_API_KEY=sk-aaa

# 数据库配置
DATABASE_PATH=./data/novel-flow.db

# WebSocket配置
WEBSOCKET_PORT=8080

# 成本控制
COST_ALERT_THRESHOLD=50.0
COST_HARD_LIMIT=100.0
```

---

## 四、API调用流程

### 1. 模型选择（代码自动）
```typescript
// 代码根据Agent类型自动选择模型
const selection = configManager.getRecommendedModelForAgent('ContentGenerationAgent');
// 返回：{ provider: 'alibaba-bailian', model: 'qwen-max', strategy: 'quality_first' }
```

### 2. 速率限制检查（代码自动）
- 检查请求频率
- 检查Token使用量
- 如果超限，自动切换到备用模型

### 3. 请求发送（代码自动）
- 构建API请求（不同提供商格式不同）
- 发送请求
- 失败自动重试（指数退避）

### 4. 成本跟踪（代码自动）
- 计算每次调用成本
- 累计项目总成本
- 超过阈值发送警告

---

## 五、成本监控

### 成本计算
```typescript
const cost = (inputTokens/1000) * costPer1kInput
           + (outputTokens/1000) * costPer1kOutput;
```

### 成本控制
- **提醒阈值**：50元时发送通知
- **硬限制**：100元时暂停项目
- **实时显示**：WebUI底部仪表盘显示总消耗

### 成本优化策略
- 智能上下文压缩减少输入token
- 根据任务难度选择合适成本模型
- 批量请求减少API调用次数

---

**设计文档完成！返回[主文档](./2026-04-04-novel-flow-design.md)**