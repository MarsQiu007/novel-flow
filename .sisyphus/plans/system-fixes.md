# Novel Flow 系统问题修复工作计划

## TL;DR

> **核心目标**: 修复工作流系统的 5 个关键问题，确保稳定运行
> 
> **交付物**:
> - 无限 retry 循环修复（添加 MAX_RETRY_COUNT）
> - runningProjectIds 泄漏修复（finally 清理）
> - Python 进程泄漏修复（error 事件清理）
> - 状态一致性修复（事务更新）
> - 数据库清理（异常实例清理）

## Context

### 问题发现过程

通过数据库查询和代码分析发现以下问题：

**数据库状态**：
- paused 实例: 18 个
- running 实例: 7 个
- 高尝试次数: Instance 23 Node A = **831 次**, Instance 24 Node A = **189 次**
- 所有实例缺失 checkpoint

**代码问题**：
1. 无限 retry 循环 - WorkflowDecisionRouter 无重试次数限制
2. runningProjectIds 泄漏 - catch 块未清理内存状态
3. Python 进程泄漏 - error 事件未显式终止进程
4. 状态不一致 - instance 和 project 状态分别更新，无事务保护
5. 数据流断裂（已修复）- qualityScore 已通过 commit aa40e93 修复

---

## Work Objectives

### 核心目标
修复工作流系统的关键缺陷，确保：
- 重试有次数限制，不会无限循环
- 异常情况下资源被正确清理
- 状态更新原子性，避免不一致

### 具体交付物
- `backend/src/workflow/WorkflowLoopManager.ts` - 重试计数逻辑
- `backend/src/workflow/WorkflowOrchestrator.ts` - finally 清理
- `backend/src/workflow/StepExecutor.ts` - 进程清理
- `backend/src/workflow/AgentGateway.ts` - 进程清理
- `backend/src/workflow/WorkflowInstanceRepository.ts` - 事务更新

### 验收标准
- [x] 单元测试全部通过（278+ pass）
- [x] 新建的实例不会出现超过 5 次的 retry
- [x] 异常情况下 runningProjectIds 被正确清理
- [x] 状态更新使用事务，不会出现不一致

---

## Verification Strategy

### 测试策略
- **TDD**: 先写测试验证重试限制逻辑
- **集成测试**: 验证事务性状态更新
- **手动验证**: 创建新项目测试修复效果

### QA 场景
每个任务包含具体的 QA 验证步骤。

---

## Execution Strategy

### 并行执行波

```
Wave 1（立即开始 - 核心修复）:
├── Task 1: 无限 retry 循环修复 [deep]
├── Task 2: runningProjectIds 泄漏修复 [quick]
└── Task 3: Python 进程清理修复 [quick]

Wave 2（Wave 1 后 - 数据一致性）:
├── Task 4: 状态事务更新修复 [quick]
└── Task 5: 数据库异常实例清理 [quick]

Wave FINAL（验证）:
├── Task F1: 单元测试验证
├── Task F2: 新项目创建测试
└── Task F3: 代码审查
```

---

## TODOs

### Wave 1: 核心修复

- [x] 1. 无限 retry 循环修复

  **问题**: WorkflowDecisionRouter 在 retry 决策时直接递归调用 runInstance，无次数限制。已导致项目 23 尝试 831 次。

  **修复方案**:
  
  1. 在 `WorkflowOrchestratorCore.ts` 或 `WorkflowLoopManager.ts` 中添加重试计数器：
  ```typescript
  private readonly MAX_RETRY_COUNT = 5;
  private readonly retryCountMap = new Map<string, number>();
  ```
  
  2. 在 `WorkflowDecisionRouter.ts` 的 retry 处理中添加计数检查：
  ```typescript
  if (judgeDecision.decision === 'retry') {
    const key = `${instance.id}:${currentNodeId}`;
    const currentCount = this.retryCountMap.get(key) || 0;
    
    if (currentCount >= this.MAX_RETRY_COUNT) {
      // 超过最大重试次数，转为 pause
      this.retryCountMap.delete(key);
      return { decision: 'pause', reason: '超过最大重试次数，请手动干预' };
    }
    
    this.retryCountMap.set(key, currentCount + 1);
    await this.runInstance(instance.id, input, definition);
    return;
  }
  ```
  
  3. 在 `pass` 或 `rollback` 决策时清理计数器。

  **QA 场景**:
  ```
  Scenario: 重试超过最大次数后暂停
    Tool: Bun test
    Steps:
      1. 创建测试用例模拟连续失败
      2. 验证第 6 次 retry 时转为 pause
      3. 验证 lastReason 包含 "超过最大重试次数"
    Expected: 第 6 次失败后 status = 'paused'
  ```

  **Commit**: `fix(workflow): 添加重试次数限制，防止无限循环`

---

- [x] 2. runningProjectIds 泄漏修复

  **问题**: WorkflowOrchestrator.runInstance 的 catch 块未调用 removeRunningProject，导致项目被锁定无法恢复。

  **修复方案**:
  
  在 `WorkflowOrchestrator.ts` 的 runInstance 方法中添加 finally 块：
  ```typescript
  try {
    // ... existing code
  } catch (error) {
    // ... existing error handling
  } finally {
    // 确保清理 runningProjectIds
    WorkflowOrchestratorBase.removeRunningProject(input.projectId);
  }
  ```

  **注意**: launchInstance 中已有 `.finally()` 清理，但 runInstance 内部异常可能不触发外层 finally。

  **QA 场景**:
  ```
  Scenario: 异常后 runningProjectIds 被清理
    Tool: Bun test
    Steps:
      1. 模拟 runInstance 内部抛出异常
      2. 验证 hasRunningProject(projectId) 返回 false
    Expected: 异常后项目不在 runningProjectIds 中
  ```

  **Commit**: `fix(workflow): 确保 finally 清理 runningProjectIds`

---

- [x] 3. Python 进程清理修复

  **问题**: StepExecutor 和 AgentGateway 中 Python 进程在 error 事件触发时未被显式终止，可能产生僵尸进程。

  **修复文件**: `StepExecutor.ts:528-531`, `AgentGateway.ts:255-258`

  **修复方案**:
  ```typescript
  pythonProcess.on('error', (error) => {
    clearTimeout(timeout);
    pythonProcess.kill('SIGTERM');  // 确保进程终止
    reject(new Error(`Failed to spawn Python process: ${error.message}`));
  });
  ```

  **QA 场景**:
  ```
  Scenario: spawn 失败时进程被终止
    Tool: Bun test
    Steps:
      1. 使用无效的 Python 命令触发 error 事件
      2. 验证进程被 kill
    Expected: 无僵尸进程残留
  ```

  **Commit**: `fix(workflow): Python 进程 error 事件清理`

---

### Wave 2: 数据一致性

- [x] 4. 状态事务更新修复

  **问题**: workflow_instances.status 和 novel_projects.status 分别更新，无事务保护。

  **修复方案**:
  
  在 `WorkflowInstanceRepository.ts` 中添加事务性更新方法：
  ```typescript
  updateInstanceAndProjectStatus(instanceId: number, projectId: number, status: string, now: number = Date.now()) {
    const tx = this.db.transaction(() => {
      this.db.prepare('UPDATE workflow_instances SET status = ?, updated_at = ? WHERE id = ?').run(status, now, instanceId);
      this.db.prepare('UPDATE novel_projects SET status = ?, updated_at = ? WHERE id = ?').run(status, now, projectId);
    });
    tx();
  }
  ```
  
  更新 WorkflowOrchestrator.ts 和 WorkflowDecisionRouter.ts 中使用此方法。

  **QA 场景**:
  ```
  Scenario: 状态更新原子性
    Tool: Bun test
    Steps:
      1. 模拟第二次更新失败
      2. 验证事务回滚，两个表状态一致
    Expected: 两个表状态一致或都未更新
  ```

  **Commit**: `fix(workflow): 使用事务更新实例和项目状态`

---

- [x] 5. 数据库异常实例清理

  **问题**: 数据库中存在大量异常实例（831 次重试、paused 状态等）。

  **修复方案**:
  
  1. 清理高尝试次数实例：
  ```sql
  DELETE FROM workflow_node_runs WHERE instance_id IN (23, 24);
  DELETE FROM workflow_instances WHERE id IN (23, 24);
  DELETE FROM novel_projects WHERE id IN (23, 24);
  ```
  
  2. 或重置异常 running 实例为 paused：
  ```sql
  UPDATE workflow_instances SET status = 'paused', last_reason = '系统修复重置' 
  WHERE status = 'running' AND id NOT IN (SELECT MIN(id) FROM workflow_instances);
  ```

  **QA 场景**:
  ```
  Scenario: 数据库清理成功
    Tool: Bash (bun sqlite)
    Steps:
      1. 执行清理 SQL
      2. 查询确认异常实例已删除
    Expected: 无 attempt_no > 10 的记录
  ```

  **Commit**: `chore: 清理异常工作流实例数据`

---

### Wave FINAL: 验证

- [x] F1. 单元测试验证
- [x] F2. 新项目创建测试
- [x] F3. 代码审查

---

## Commit Strategy

按顺序提交，每个任务一个 commit：

1. `fix(workflow): 添加重试次数限制，防止无限循环`
2. `fix(workflow): 确保 finally 清理 runningProjectIds`
3. `fix(workflow): Python 进程 error 事件清理`
4. `fix(workflow): 使用事务更新实例和项目状态`
5. `chore: 清理异常工作流实例数据`

---

## Success Criteria

### 验证命令
```bash
bun test                                              # 278+ pass
bun -e "SELECT MAX(attempt_no) FROM workflow_node_runs" # < 10
```

### 最终验收清单
- [x] 所有单元测试通过
- [x] 新建项目不会无限 retry
- [x] 数据库无 attempt_no > 10 的记录
- [x] 代码无 TypeScript 错误