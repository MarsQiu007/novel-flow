# 完整系统集成与端到端测试设计

**创建日期**: 2026-04-05
**版本**: 1.0
**状态**: 设计阶段

---

## 一、集成目标

将已完成的三个核心层（数据持久层、Agent协作层、WebUI层）完整集成，实现端到端小说创作流程，并补充原设计的流程控制机制。

### 核心要求

根据原设计文档，系统集成必须包含：
1. **流程编排器** - 13步骤工作流控制
2. **结构验证引擎** - 代码检查Agent输出
3. **回退决策引擎** - 自动回退机制
4. **完整Agent体系** - 11个Agent协作
5. **双层监督机制** - 过程监督 + 结果监督

---

## 二、系统集成架构

### 2.1 四层协作流程

```
┌─────────────────────────────────────────────────┐
│         WebUI交互层 (Vue3)                       │
│  用户创建项目 → WebSocket监听状态 → 查看结果      │
└─────────────────────────────────────────────────┘
                        ↕ WebSocket (Socket.io)
┌─────────────────────────────────────────────────┐
│      编排控制层 (Node.js + Express)              │
│  流程编排器 + 验证引擎 + 回退引擎 + 状态管理       │
│  ┌──────────────────────────────────────────┐  │
│  │  WorkflowEngine                          │  │
│  │  - 执行步骤顺序控制                       │  │
│  │  - 调用Python Agent                      │  │
│  │  - 验证输出结构                           │  │
│  │  - 触发回退决策                           │  │
│  │  - WebSocket实时推送                      │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
                        ↕ 子进程 (JSON-RPC)
┌─────────────────────────────────────────────────┐
│      Agent协作层 (Python + CrewAI)               │
│  11个Agent + 双层监督 + 记忆系统                  │
│  ┌──────────────────────────────────────────┐  │
│  │  NovelCreationCrew                       │  │
│  │  - 大纲Agent → 质量监督                   │  │
│  │  - 人物Agent → 质量监督                   │  │
│  │  - 卷纲Agent → 质量监督                   │  │
│  │  - 章纲Agent → 质量监督                   │  │
│  │  - 内容生成 → 优化链 → 润色               │  │
│  │  - 读者Agent评估 → 回退决策               │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
                        ↕ SQL查询
┌─────────────────────────────────────────────────┐
│       数据持久层 (SQLite)                         │
│  20个表 + 流程控制表 + Agent记忆表                │
└─────────────────────────────────────────────────┘
```

---

## 三、流程编排器设计

### 3.0 当前落地版循环语义

```mermaid
flowchart TD
  A[OutlineAgent] --> B[FactionDesignAgent]
  B --> C[CharacterAgent]
  C --> D[VolumeOutlineAgent]
  D --> E[ChapterOutlineAgent\n规划当前卷]
  E --> F[WorldRefreshAgent]
  F --> G[CharacterRefreshAgent]
  G --> H[ContentGenerationAgent\n生成当前章正文]
  H --> I{当前卷章节写完?}
  I -- 否 --> E
  I -- 是 --> J{总章节达标?}
  J -- 否 --> D
  J -- 是 --> K[Completed]
```

当前实现采用以下运行时约束：

- `currentVolumeNumber` / `currentChapterNumber` 永远指向当前写入目标
- 卷切换在正文完成后显式发生，不依赖偏移推导
- 章节规划产物在落库前必须做编号规范化
- 正文节点读取结构化前情摘要，而不是原文截断片段

### 3.1 工作流步骤定义

```typescript
enum WorkflowStep {
  OUTLINE_GENERATION = 1,      // 大纲生成
  CHARACTER_DESIGN = 2,        // 人物设计
  VOLUME_PLANNING = 3,         // 卷规划
  VOLUME_CONTENT_GENERATION = 4, // 卷内容生成
  CHAPTER_PLANNING = 5,        // 章节规划
  CHAPTER_CONTENT_GENERATION = 6, // 章节内容生成
  CHAPTER_TEXT_GENERATION = 7, // 章节文本生成
  PLOT_OPTIMIZATION = 8,       // 情节优化
  STYLE_UNIFICATION = 9,       // 文风统一
  CHARACTER_CONSISTENCY = 10,  // 人物一致性
  POLISH = 11,                 // 润色
  READER_ASSESSMENT = 12,      // 读者评估
  FINAL_APPROVAL = 13          // 最终验收
}
```

### 3.2 WorkflowEngine核心类

```typescript
class WorkflowEngine {
  private currentStep: WorkflowStep;
  private projectId: number;
  private iterationCount: Map<WorkflowStep, number>;
  private rollbackHistory: RollbackRecord[];

  // 执行流程
  async executeWorkflow(input: CreateNovelInput): Promise<WorkflowResult> {
    // 步骤1: 大纲生成
    await this.executeStep(WorkflowStep.OUTLINE_GENERATION);

    // 步骤2: 人物设计
    await this.executeStep(WorkflowStep.CHARACTER_DESIGN);

    // 步骤3: 卷规划
    await this.executeStep(WorkflowStep.VOLUME_PLANNING);

    // ... 依次执行13步骤

    // 双层监督机制
    // - 每个步骤后：质量监督检查
    // - 章节完成后：读者Agent评估
  }

  // 执行单个步骤
  private async executeStep(step: WorkflowStep): Promise<void> {
    // 1. 调用Python Agent
    const agentResult = await this.callAgent(step);

    // 2. 验证输出结构
    const validationResult = this.validateOutput(step, agentResult);

    // 3. 如果验证失败，触发回退
    if (!validationResult.passed) {
      await this.handleRollback(step, validationResult);
    }

    // 4. WebSocket推送状态
    this.broadcastStatus(step, agentResult);

    // 5. 数据入库
    await this.saveToDatabase(step, agentResult);
  }

  // 回退决策
  private async handleRollback(
    currentStep: WorkflowStep,
    validation: ValidationResult
  ): Promise<void> {
    const rollbackStep = this.decideRollbackStep(currentStep, validation);

    // 检查迭代次数
    if (this.iterationCount.get(rollbackStep) >= 5) {
      // 超过阈值，暂停并通知人类
      await this.notifyHumanIntervention(rollbackStep);
      return;
    }

    // 回退到对应步骤重新执行
    this.iterationCount.set(rollbackStep,
      this.iterationCount.get(rollbackStep) + 1);

    await this.executeStep(rollbackStep);
  }
}
```

### 3.3 回退决策映射

```typescript
const rollbackMapping = {
  "style_problem": WorkflowStep.POLISH,
  "chapter_logic_problem": WorkflowStep.CHAPTER_CONTENT_GENERATION,
  "volume_logic_problem": WorkflowStep.VOLUME_CONTENT_GENERATION,
  "character_problem": WorkflowStep.CHARACTER_DESIGN,
  "outline_problem": WorkflowStep.OUTLINE_GENERATION
};
```

---

## 四、结构验证引擎设计

### 4.1 验证规则

**大纲验证**：
```typescript
function validateOutline(output: OutlineOutput): ValidationResult {
  const checks = [
    output.mainPlot.length > 500,     // 主线情节>500字
    output.worldSetting.complete,      // 世界观完整
    output.volumeCount === plannedVolumes, // 卷数符合规划
  ];

  return {
    passed: checks.every(c => c),
    issues: collectIssues(checks)
  };
}
```

**人物验证**：
```typescript
function validateCharacters(output: CharactersOutput): ValidationResult {
  const checks = [
    output.protagonist !== null,       // 必须有主角
    output.protagonist.profile.complete, // 主角档案完整
    output.coreCharacters.length >= 3,  // 至少3个配角
    output.relationships.length >= 5,    // 至少5条关系线
  ];

  return {
    passed: checks.every(c => c),
    issues: collectIssues(checks)
  };
}
```

**卷纲验证**：
```typescript
function validateVolume(output: VolumeOutput): ValidationResult {
  const checks = [
    output.structure.hasCompleteArc(),  // 完整起承转合
    output.chapterCount === planned,     // 章节数符合
    output.wordCount.inRange(),          // 字数在区间
    output.hasTurningPoint(),            // 有转折点
    output.hasClimax(),                  // 有高潮点
  ];

  return {
    passed: checks.every(c => c),
    issues: collectIssues(checks)
  };
}
```

---

## 五、Agent层补充设计

### 5.1 需补充的Agent列表

当前已实现5个Agent，需要补充6个：

| Agent名称 | 职责 | 推荐模型 | 当前状态 |
|----------|------|---------|---------|
| VolumeOutlineAgent | 卷级规划 | qwen-long | ❌ 待实现 |
| ChapterOutlineAgent | 章节规划 | qwen-turbo | ❌ 待实现 |
| PlotOptimizationAgent | 情节优化 | qwen-plus | ❌ 待实现 |
| StyleConsistencyAgent | 文风统一 | qwen-plus | ❌ 待实现 |
| CharacterConsistencyAgent | 人物一致性 | qwen-plus | ❌ 待实现 |
| ReaderAgent | 读者评估 | qwen-max | ❌ 待实现 |

### 5.2 Agent接口统一

所有Agent遵循统一接口：
```python
class BaseAgent:
    async def execute(self, input: AgentInput) -> AgentOutput:
        # 1. 执行生成任务
        # 2. 返回结构化输出
        # 3. 包含质量分数
        pass

    def validate(self, output: AgentOutput) -> ValidationResult:
        # Agent自验证方法
        pass
```

---

## 六、WebSocket实时通信设计

### 6.1 事件类型（符合原设计）

**后端推送事件**：
- `agent-status-update` - Agent状态更新（开始/完成/错误）
- `task-output-stream` - 实时输出流（进度百分比）
- `quality-metrics-update` - 质量指标更新（质量分数、通过率）
- `workflow-step-update` - 步骤进度更新（当前步骤、已完成步骤）
- `rollback-triggered` - 回退触发通知（回退原因、目标步骤）

**前端发送事件**：
- `human-intervention` - 人工干预（修改建议、暂停指令）
- `update-agent-config` - 更新Agent配置（模型选择、参数调整）
- `regenerate-chapter` - 重新生成章节
- `approve-result` - 人工审批通过

### 6.2 WebSocket服务器实现

```typescript
// backend/src/websocket/handler.ts
import { Server } from 'socket.io';

export function setupWebSocket(httpServer: any) {
  const io = new Server(httpServer, {
    cors: { origin: "http://localhost:5173" }
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    // 监听人工干预
    socket.on('human-intervention', (data) => {
      handleHumanIntervention(data);
    });

    // 监听配置更新
    socket.on('update-agent-config', (data) => {
      handleConfigUpdate(data);
    });
  });

  return io;
}

// WorkflowEngine中使用
class WorkflowEngine {
  private io: Server;

  private broadcastStatus(step: WorkflowStep, result: any) {
    this.io.emit('agent-status-update', {
      step: step,
      agent: getAgentName(step),
      status: 'completed',
      result: result
    });
  }

  private broadcastProgress(step: WorkflowStep, progress: number) {
    this.io.emit('task-output-stream', {
      step: step,
      progress: progress
    });
  }
}
```

---

## 七、API路由完整设计

### 7.1 新增API路由

```typescript
// backend/src/routes/novels.ts
POST   /api/novels/create           // 启动完整创作流程
GET    /api/novels/:id/status       // 获取当前流程状态
POST   /api/novels/:id/pause        // 暂停流程
POST   /api/novels/:id/resume       // 恢复流程
POST   /api/novels/:id/intervention // 人工干预

// backend/src/routes/chapters.ts
GET    /api/chapters/:id            // 查询章节内容
PUT    /api/chapters/:id            // 人工修改章节
POST   /api/chapters/:id/regenerate // 重新生成章节

// backend/src/routes/outlines.ts
GET    /api/outlines/:projectId     // 查询大纲

// backend/src/routes/characters.ts
GET    /api/characters/:projectId   // 查询人物

// backend/src/routes/workflow.ts
GET    /api/workflow/:projectId/history  // 流程执行历史
GET    /api/workflow/:projectId/rollback // 回退历史
```

---

## 八、数据库补充设计

### 8.1 流程控制表

```sql
-- 流程步骤追踪表
CREATE TABLE IF NOT EXISTS workflow_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  step_number INTEGER NOT NULL,
  step_name TEXT NOT NULL,
  status TEXT DEFAULT 'pending',  -- pending/running/completed/failed/rollback
  agent_type TEXT NOT NULL,
  iteration_count INTEGER DEFAULT 0,
  quality_score INTEGER,
  started_at INTEGER,
  completed_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);

-- 验证结果表
CREATE TABLE IF NOT EXISTS validation_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  step_id INTEGER NOT NULL,
  passed INTEGER NOT NULL,  -- 0/1
  issues TEXT,              -- JSON array of issues
  validated_at INTEGER NOT NULL,
  FOREIGN KEY (step_id) REFERENCES workflow_steps(id)
);

-- 回退历史表
CREATE TABLE IF NOT EXISTS rollback_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  from_step INTEGER NOT NULL,
  to_step INTEGER NOT NULL,
  reason TEXT NOT NULL,
  rollback_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES novel_projects(id)
);
```

---

## 九、端到端测试策略

### 9.1 测试场景

**场景1: 完整创作流程**
1. 用户创建项目（前端表单）
2. 后端启动WorkflowEngine
3. WebSocket实时推送13步骤进度
4. 前端实时更新状态显示
5. 完成后查询大纲、人物、章节数据

**场景2: 质量监督触发回退**
1. 大纲Agent生成输出
2. 验证引擎检测质量问题
3. WorkflowEngine触发回退
4. WebSocket推送回退通知
5. 前端显示回退原因
6. 重新执行大纲生成

**场景3: 人工干预流程**
1. 用户在前端发送暂停指令
2. WorkflowEngine暂停当前步骤
3. 用户输入修改建议
4. Agent根据建议调整生成
5. 继续执行后续步骤

### 9.2 测试工具

**后端单元测试**：
```typescript
// backend/tests/workflow/workflow-engine.test.ts
describe('WorkflowEngine', () => {
  it('should execute all 13 steps in order', async () => {
    const engine = new WorkflowEngine(db, io);
    const result = await engine.executeWorkflow(mockInput);

    expect(result.stepsCompleted).toBe(13);
    expect(result.finalApproval).toBe(true);
  });

  it('should rollback when validation fails', async () => {
    const engine = new WorkflowEngine(db, io);
    // 模拟验证失败
    const result = await engine.executeWorkflow(badInput);

    expect(result.rollbackCount).toBeGreaterThan(0);
  });
});
```

**端到端测试**：
```typescript
// e2e/novel-creation.test.ts (Playwright)
test('complete novel creation flow', async ({ page }) => {
  // 1. 创建项目
  await page.goto('/project/new');
  await page.fill('[name="name"]', '测试玄幻小说');
  await page.click('[type="submit"]');

  // 2. 监控Agent状态
  await page.waitForSelector('.agent-status.running');

  // 3. 检查实时更新
  const progress = await page.locator('.workflow-progress').textContent();
  expect(progress).toContain('Step 1: Outline Generation');

  // 4. 等待完成
  await page.waitForSelector('.workflow-status.completed');

  // 5. 查看结果
  await page.click('.view-outline');
  const outline = await page.locator('.outline-content').textContent();
  expect(outline.length).toBeGreaterThan(500);
});
```

---

## 十、性能优化方案

### 10.1 Agent调用优化

- **异步执行** - Agent调用不阻塞API响应
- **进度流式推送** - 每秒推送进度百分比，避免轮询
- **结果缓存** - 相同输入缓存Agent输出，减少重复调用
- **并发控制** - 多章节并行生成，限制并发数（最多5个）

### 10.2 数据库优化

- **批量插入** - 章节内容批量写入（每卷一次）
- **索引优化** - 为查询频繁的表添加索引
- **分页查询** - 大纲、章节列表分页返回

### 10.3 WebSocket优化

- **连接池** - 复用WebSocket连接，避免频繁创建
- **消息压缩** - 大型结果JSON压缩传输
- **断线重连** - 前端自动重连机制

---

## 十一、错误处理策略

### 11.1 Agent调用失败

```typescript
try {
  const result = await this.callAgent(step);
} catch (error) {
  // 1. 记录错误
  await this.logError(step, error);

  // 2. WebSocket推送错误
  this.io.emit('agent-status-update', {
    step: step,
    status: 'failed',
    error: error.message
  });

  // 3. 等待人工决策
  await this.waitForHumanDecision(step);
}
```

### 11.2 验证失败回退

```typescript
if (!validationResult.passed) {
  // 检查迭代次数
  const iterations = this.iterationCount.get(step);

  if (iterations >= 5) {
    // 超过阈值，暂停
    await this.notifyHumanIntervention(step);
  } else {
    // 触发回退
    await this.handleRollback(step, validationResult);
  }
}
```

### 11.3 WebSocket断连

```typescript
// 前端自动重连
socket.on('disconnect', () => {
  setTimeout(() => {
    socket.connect();
  }, 1000);
});
```

---

## 十二、实施顺序

### Phase 5: 流程控制层实现
1. WorkflowEngine核心类
2. 验证引擎
3. 回退引擎
4. WebSocket服务器
5. 流程控制数据库表

### Phase 6: Agent层补充
1. VolumeOutlineAgent
2. ChapterOutlineAgent
3. 优化类Agent（3个）
4. ReaderAgent
5. Agent接口统一

### Phase 7: API路由完整
1. Novels路由（创作流程控制）
2. Chapters路由
3. Outlines路由
4. Characters路由
5. Workflow路由

### Phase 8: 端到端集成测试
1. 后端单元测试
2. 前端组件测试
3. Playwright端到端测试
4. 性能测试

### Phase 9: 功能优化
1. Agent调用异步化
2. WebSocket优化
3. 数据库查询优化
4. 前端虚拟滚动
5. 错误处理完善

---

## 十三、成功指标

### 集成完成标准

- [ ] WorkflowEngine实现13步骤流程控制
- [ ] 验证引擎完成所有验证规则
- [ ] 回退引擎正确处理回退逻辑
- [ ] WebSocket实时推送状态更新
- [ ] 补充6个缺失Agent
- [ ] 所有API路由可用
- [ ] 端到端测试全部通过
- [ ] 性能优化指标达标（响应时间<500ms，并发支持5个章节）

---

**下一步**: 编写详细实施计划并提交代码。
