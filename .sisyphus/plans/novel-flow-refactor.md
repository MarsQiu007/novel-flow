# Novel Flow 全栈重构工作计划

## TL;DR

> **Quick Summary**: 分阶段重构 Novel Flow 全栈架构，修复 Agent 协作问题、完善质量检测系统、优化创作流程，实现内容自动达到出版标准。
>
> **Deliverables**:
> - Phase 0: Characterization Tests + 中文质量指标定义
> - Phase 1: Agent 协作修复（删除双架构、修复硬编码、统一上下文）
> - Phase 2: 质量检测完善（新增 4 维度检测）
> - Phase 3: 架构重构（大文件拆分、流程优化）
> - Final: 端到端验证 + 出版标准达标
>
> **Estimated Effort**: XL（分阶段长周期，总计 8 周）
> **Parallel Execution**: YES - Phase 内任务并行，Phase 间顺序依赖
> **Critical Path**: Phase 0 → Phase 1 → Phase 2 → Phase 3 → Final Verification

---

## Context

### Original Request
用户要求分析 Novel Flow 项目，目标是**规划重构**。具体需求：
- **重构层级**: 全栈统一重构（前端 + 后端 + Agent 系统）
- **重构深度**: 大规模重构（重新设计架构、大规模拆分、改变模块边界）
- **测试策略**: 先补充测试
- **质量目标**: 自动达到出版标准（生成内容无需人工修改即可交付）
- **时间周期**: 分阶段长周期重构（每阶段 2-3 周，总计 6-8 周）
- **优先级**: 优先修复 Agent 协作 → 其次完善质量检测 → 最后架构重构

### Interview Summary
**Key Discussions**:
- **Agent 协作问题**: Agent 未正确参与协作、输出互相矛盾、缺乏上下文共享、执行失败或质量不稳定（用户确认全部存在）
- **内容质量问题**: 情节/人物/设定重复、写作风格单一、人物行为不一致、世界观逻辑混乱（用户确认全部存在）
- **质量检测现状**: 检测维度不全面（用户确认）
- **出版标准定义**: 商业出版标准（语言流畅、情节完整、人物立体）

**Research Findings**:
- **双架构并存**: WorkflowOrchestrator (ACTIVE) vs WorkflowEngine (LEGACY) 导致冲突
- **上下文孤岛**: Agent 独立获取检查点，无版本一致性验证
- **JudgeGateway 过简化**: 只检查 qualityScore >= 80
- **QualitySupervisorAgent 硬编码**: lines 170-192 返回固定 75 分，LLM 响应未解析
- **质量检测步骤被架空**: AgentGateway 只映射 8 节点 (A-H)，缺失 I-M (质量检测)
- **相似度阈值过松**: 0.58 → 应为 0.15
- **PolishAgent/FinalApprovalAgent 未独立**: 复用 QualitySupervisorAgent
- **缺失检测维度**: 原创性、跨章节同质化、深度评估、风格多样性

### Metis Review
**Identified Gaps** (addressed):
- **数据迁移策略**: 需在删除 WorkflowEngine 前备份数据 → 已加入 Phase 1
- **质量阈值校准**: Flesch 是英语标准，需定义中文质量指标 → 已加入 Phase 0
- **性能基线**: 需重构前性能基准 → 已加入 Phase 0
- **用户验收测试**: 需人工评审校准自动指标 → 已加入 Final Verification
- **Characterization Tests**: Metis 建议新增 Phase 0 → 已采纳

---

## Work Objectives

### Core Objective
分阶段重构 Novel Flow 全栈架构，解决 Agent 协作、质量检测、架构复杂度三大问题，实现生成内容自动达到商业出版标准。

### Concrete Deliverables
- **Phase 0 (Week 1)**: Characterization Tests + 中文质量指标定义文档
- **Phase 1 (Weeks 2-3)**: Agent 协作修复（删除 LEGACY 架构、修复硬编码 bug、统一上下文管理）
- **Phase 2 (Weeks 4-5)**: 质量检测完善（新增 4 维度检测 Agent）
- **Phase 3 (Weeks 6-7)**: 架构重构（拆分大文件、优化流程）
- **Final (Week 8)**: 端到端验证 + 出版标准达标测试

### Definition of Done
- [x] 所有单元测试通过（bun test + pytest + vitest）
- [x] E2E 测试通过（完整创作流程无中断）
- [x] 生成内容质量评分 >= 85（不再硬编码 75）
- [x] 相似度阈值 <= 0.15（从 0.58 降至 0.15）
- [x] WorkflowEngine 代码已删除，无生产引用
- [x] WorkflowOrchestrator.ts < 50KB（从当前拆分）
- [x] 4 个新检测维度已实现并集成

### Must Have
- 修复 QualitySupervisorAgent 硬编码 bug（parse LLM response）
- 删除 WorkflowEngine LEGACY 架构
- 统一上下文版本管理（消除孤岛）
- 新增 4 维度质量检测（原创性、跨章节同质化、深度、风格多样性）
- 降低相似度阈值至 0.15
- 创建独立的 PolishAgent 和 FinalApprovalAgent

### Must NOT Have (Guardrails from Metis)
- **Phase 1-2**: 禁止修改 ProjectDetailView.vue（104KB 过大，Phase 3 独立处理）
- **Phase 1**: 禁止修改数据库 schema（数据迁移风险）
- **Phase 2**: 禁止新增工作流节点（修复现有 A→H）
- **所有 Phase**: 禁止添加超过 4 个新质量维度（防止 scope creep）
- **所有 Phase**: 禁止迁移到 PostgreSQL（保持 SQLite）
- **所有 Phase**: 禁止用 TypeScript 重写 Python Agent（保持 Python）

---

## Verification Strategy (MANDATORY)

> **ZERO HUMAN INTERVENTION** - ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES（bun test + pytest + vitest + Playwright）
- **Automated tests**: YES (先补充测试) - TDD 模式
- **Framework**: bun test (后端) + pytest (Agent) + vitest (前端) + Playwright (E2E)
- **Characterization Tests**: Phase 0 先添加，确保重构有保护

### QA Policy
Every task MUST include agent-executed QA scenarios with:
- **Frontend/UI**: Playwright - Navigate, interact, assert DOM, screenshot
- **TUI/CLI**: Bash (tmux) - Run command, validate output
- **API/Backend**: Bash (curl) - Send requests, assert status + response
- **Agent/Python**: pytest - Unit tests, integration tests

---

## Execution Strategy

### Parallel Execution Waves

```
Phase 0 (Week 1 - Characterization Tests + 质量指标定义):
├── Task 1: WorkflowOrchestrator characterization tests [deep]
├── Task 2: Performance baseline measurement [quick]
└── Task 3: Chinese quality metrics definition [writing]

Phase 1 (Weeks 2-3 - Agent 协作修复):
Wave 1-1 (Week 2 - 核心修复):
├── Task 4: Fix QualitySupervisorAgent hardcoded bug [quick]
├── Task 5: Create independent PolishAgent [unspecified-high]
├── Task 6: Create independent FinalApprovalAgent [unspecified-high]
└── Task 7: Enhance JudgeGateway multi-dimensional evaluation [quick]

Wave 1-2 (Week 2-3 - LEGACY 清理):
├── Task 8: Delete WorkflowEngine LEGACY architecture [quick]
├── Task 9: Database backup before LEGACY cleanup [quick]
├── Task 10: Update all LEGACY references in tests [quick]

Wave 1-3 (Week 3 - 上下文统一):
├── Task 11: Create WorkflowContextManager [deep]
├── Task 12: Implement context version control [deep]
├── Task 13: Add quality detection nodes I-M to AgentGateway [quick]

Phase 2 (Weeks 4-5 - 质量检测完善):
Wave 2-1 (Week 4 - 新增检测 Agent):
├── Task 14: Implement OriginalityDetectionAgent [deep]
├── Task 15: Implement CrossChapterHomogeneityAgent [deep]
├── Task 16: Implement DepthEvaluationAgent [deep]
└── Task 17: Enhance StyleConsistencyAgent with diversity metrics [quick]

Wave 2-2 (Week 5 - 集成与阈值):
├── Task 18: Integrate 4 new dimensions to JudgeGateway [quick]
├── Task 19: Lower similarity threshold (0.58 → 0.15) [quick]

Phase 3 (Weeks 6-7 - 架构重构):
Wave 3-1 (Week 6 - 大文件拆分):
├── Task 20: Split WorkflowOrchestrator.ts [deep]
├── Task 21: Split ProjectDetailView.vue [visual-engineering]
└── Task 22: Enhance backend Service layer [unspecified-high]

Wave 3-2 (Week 7 - 流程优化):
├── Task 23: Optimize chapter planning (node E) [deep]
├── Task 24: Optimize content generation (node H) [deep]
├── Task 25: Improve previousContext transmission [quick]

Final (Week 8 - Verification):
├── Task F1: Plan compliance audit (oracle)
├── Task F2: Code quality review (unspecified-high)
├── Task F3: Real manual QA - human review for publishing standard (unspecified-high)
└── Task F4: Scope fidelity check (deep)
-> Present results -> Get explicit user okay

Critical Path: Phase 0 → Phase 1 → Phase 2 → Phase 3 → Final
Parallel Speedup: Phase 内任务并行执行
Max Concurrent: 7 (Phase 1 Wave 1-1 + Wave 1-2)
```

### Dependency Matrix

> Phase 间顺序依赖，Phase 内任务可并行

- **Phase 0**: - - Phase 1 (T1-T3 must complete before Phase 1)
- **Phase 1**: Phase 0 - Phase 2 (T4-T13 must complete before Phase 2)
- **Phase 2**: Phase 1 - Phase 3 (T14-T19 must complete before Phase 3)
- **Phase 3**: Phase 2 - Final (T20-T25 must complete before Final)

### Agent Dispatch Summary

- **Phase 0**: **3** - T1 → `deep`, T2 → `quick`, T3 → `writing`
- **Phase 1 Wave 1-1**: **4** - T4 → `quick`, T5-T6 → `unspecified-high`, T7 → `quick`
- **Phase 1 Wave 1-2**: **3** - T8-T10 → `quick`
- **Phase 1 Wave 1-3**: **3** - T11-T12 → `deep`, T13 → `quick`
- **Phase 2 Wave 2-1**: **4** - T14-T16 → `deep`, T17 → `quick`
- **Phase 2 Wave 2-2**: **2** - T18-T19 → `quick`
- **Phase 3 Wave 3-1**: **3** - T20 → `deep`, T21 → `visual-engineering`, T22 → `unspecified-high`
- **Phase 3 Wave 3-2**: **3** - T23-T24 → `deep`, T25 → `quick`
- **Final**: **4** - F1 → `oracle`, F2-F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.

### Phase 0: Characterization Tests + 中文质量指标定义 (Week 1)

- [x] 1. WorkflowOrchestrator Characterization Tests

  **What to do**:
  - 为 WorkflowOrchestrator 的核心路径添加 characterization tests
  - 覆盖 8 节点路由逻辑（A→B→C→D→E→F→G→H 循环）
  - 覆盖 JudgeGateway 决策路径（pass/retry/rollback/pause）
  - 覆盖上下文传递机制（prepareNodeInput）
  - 使用真实数据库 fixture（而非 mock）

  **Must NOT do**:
  - 修改 WorkflowOrchestrator 代码（仅添加测试）
  - 添加新的测试框架（使用现有 bun test）

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入理解 WorkflowOrchestrator 的复杂逻辑（50KB）
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 0 (with Task 2, 3)
  - **Blocks**: Phase 1
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:1-1203` - 完整工作流编排逻辑
  - `backend/src/workflow/JudgeGateway.ts:4-31` - 质量审核决策逻辑
  - `backend/tests/workflow/workflow-orchestrator.test.ts` - 现有测试模式参考

  **QA Scenarios**:

  ```
  Scenario: Happy path - complete workflow A→H
    Tool: Bash (bun test)
    Preconditions: Database fixture with test project
    Steps:
      1. bun test backend/tests/workflow/workflow-orchestrator-characterization.test.ts
      2. Assert all 8 nodes executed in order
      3. Assert qualityScore != 75 (variable, not hardcoded)
    Expected Result: All tests pass, coverage >= 70%
    Evidence: .sisyphus/evidence/task-1-characterization-tests.txt

  Scenario: Edge case - rollback from node C to A
    Tool: Bash (bun test)
    Preconditions: Mock JudgeGateway returns 'rollback' decision
    Steps:
      1. Test workflow rollback from node C
      2. Assert instance.currentNodeId reset to 'A'
      3. Assert checkpoint deleted
    Expected Result: Rollback logic verified
    Evidence: .sisyphus/evidence/task-1-rollback-test.txt
  ```

  **Commit**: YES
  - Message: `test(workflow): add characterization tests for orchestrator`
  - Files: `backend/tests/workflow/workflow-orchestrator-characterization.test.ts`

- [x] 2. Performance Baseline Measurement

  **What to do**:
  - 测量当前工作流性能基线（重构前）
  - 指标：平均完成时间、Token 使用量、内存占用、WebSocket 消息吞吐
  - 创建性能测试脚本（benchmark-workflow.ts）
  - 记录基线数据到 .sisyphus/drafts/performance-baseline.md

  **Must NOT do**:
  - 修改任何生产代码
  - 添加性能监控到生产环境（仅测试）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 测量任务，执行性能脚本并记录数据
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 0 (with Task 1, 3)
  - **Blocks**: Phase 3 (performance comparison)
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:950-1000` - runInstance 执行逻辑
  - `backend/src/workflow/AgentGateway.ts:98-130` - Agent 执行超时（300s）

  **QA Scenarios**:

  ```
  Scenario: Measure workflow completion time
    Tool: Bash (bun run benchmark)
    Preconditions: Test project with 10 chapters
    Steps:
      1. bun run backend/scripts/benchmark-workflow.ts
      2. Parse output for completion_time_seconds
      3. Record to .sisyphus/drafts/performance-baseline.md
    Expected Result: Baseline metrics recorded
    Evidence: .sisyphus/evidence/task-2-performance-baseline.txt

  Scenario: Measure token usage per chapter
    Tool: Bash (bun run benchmark)
    Preconditions: Real LLM API configured
    Steps:
      1. Run workflow for 1 chapter
      2. Extract tokenUsage from AgentGateway output
      3. Calculate average tokens per chapter
    Expected Result: Token baseline recorded
    Evidence: .sisyphus/evidence/task-2-token-baseline.txt
  ```

  **Commit**: NO (documentation only)

- [x] 3. Chinese Quality Metrics Definition

  **What to do**:
  - 定义中文小说质量指标（替代英语 Flesch Reading Ease）
  - 研究 Chinese Readability Index、CLCI、文本复杂度指标
  - 定义原创性检测阈值（针对中文文本）
  - 定义同质化检测标准（情节/人物/设定重复度）
  - 创建质量指标文档：docs/superpowers/specs/chinese-quality-metrics.md

  **Must NOT do**:
  - 直接使用英语指标（Flesch）
  - 定义过多维度（限于 4 个）

  **Recommended Agent Profile**:
  - **Category**: `writing`
    - Reason: 文档撰写，需要研究外部资料
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 0 (with Task 1, 2)
  - **Blocks**: Phase 2 (质量检测阈值校准)
  - **Blocked By**: None

  **References**:
  - `docs/superpowers/specs/` - 现有设计文档模式
  - `agents/src/agents/quality_supervisor_agent.py` - 当前质量检测实现

  **QA Scenarios**:

  ```
  Scenario: Validate Chinese readability metrics
    Tool: Bash (grep)
    Preconditions: Chinese quality metrics document created
    Steps:
      1. grep "Chinese Readability" docs/superpowers/specs/chinese-quality-metrics.md
      2. grep "原创性阈值" docs/superpowers/specs/chinese-quality-metrics.md
      3. Assert both found
    Expected Result: Chinese-specific metrics defined
    Evidence: .sisyphus/evidence/task-3-chinese-metrics.txt
  ```

  **Commit**: YES
  - Message: `docs(quality): define Chinese novel quality metrics`
  - Files: `docs/superpowers/specs/chinese-quality-metrics.md`

### Phase 1 Wave 1-1: 核心修复 (Week 2)

- [x] 4. Fix QualitySupervisorAgent Hardcoded Bug

  **What to do**:
  - 修复 quality_supervisor_agent.py lines 170-192 硬编码 bug
  - 实现 LLM 响应解析逻辑（parse quality score from response）
  - 参考 reader_agent.py 的 regex-based extraction 模式
  - 修复 StepExecutor.ts 中的 fallback：`qualityScore || 75` → 真实值或抛错
  - 添加单元测试验证解析逻辑

  **Must NOT do**:
  - 重写整个 QualitySupervisorAgent（仅修复解析）
  - 添加新的质量维度（Phase 2 任务）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单文件 bug 修复，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-1 (with Task 5, 6, 7)
  - **Blocks**: Task 18 (JudgeGateway integration)
  - **Blocked By**: Task 1 (characterization tests)

  **References**:
  - `agents/src/agents/quality_supervisor_agent.py:170-192` - 硬编码 bug 位置
  - `agents/src/agents/reader_agent.py:regex-extraction` - 解析模式参考
  - `backend/src/workflow/StepExecutor.ts:qualityScore || 75` - fallback 位置

  **QA Scenarios**:

  ```
  Scenario: Quality score parsing works
    Tool: pytest
    Preconditions: Mock LLM response with quality score JSON
    Steps:
      1. pytest agents/tests/test_quality_supervisor_agent.py -v
      2. Assert quality_score != 75
      3. Assert quality_score extracted from LLM response
    Expected Result: All tests pass, score varies
    Evidence: .sisyphus/evidence/task-4-quality-parse-test.txt

  Scenario: Hardcoded bug removed
    Tool: Bash (grep)
    Preconditions: Code fixed
    Steps:
      1. grep "quality_score = 75" agents/src/agents/quality_supervisor_agent.py
      2. Assert no match found
    Expected Result: Hardcoded value removed
    Evidence: .sisyphus/evidence/task-4-hardcoded-removed.txt
  ```

  **Commit**: YES
  - Message: `fix(agent): parse LLM response for quality score`
  - Files: `agents/src/agents/quality_supervisor_agent.py`, `backend/src/workflow/StepExecutor.ts`
  - Pre-commit: `pytest agents/tests/test_quality_supervisor_agent.py`

- [x] 5. Create Independent PolishAgent

  **What to do**:
  - 创建独立的 polish_agent.py（不再复用 QualitySupervisorAgent）
  - 实现 PolishAgent 专用逻辑：语言润色、表达优化、节奏调整
  - 在 run_agent.py 中添加独立入口（而非映射到 QualitySupervisorAgent）
  - 添加 AgentGateway 节点映射（I: PolishAgent）
  - 添加单元测试验证润色效果

  **Must NOT do**:
  - 复用 QualitySupervisorAgent（必须独立实现）
  - 添加超过 3 个润色维度

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 需创建新 Agent，理解现有 Agent 模式
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-1 (with Task 4, 6, 7)
  - **Blocks**: Task 13 (AgentGateway I-M nodes)
  - **Blocked By**: None

  **References**:
  - `agents/src/agents/style_consistency_agent.py` - Agent 实现模式参考
  - `agents/src/run_agent.py:79` - 当前 PolishAgent 映射位置（需修改）
  - `backend/src/workflow/AgentGateway.ts:34-41` - NODE_TO_AGENT 映射

  **QA Scenarios**:

  ```
  Scenario: PolishAgent is independent
    Tool: Bash (grep)
    Preconditions: PolishAgent created
    Steps:
      1. grep '"PolishAgent":.*Agent' agents/src/run_agent.py
      2. Assert mapping is NOT QualitySupervisorAgent
      3. Assert polish_agent.py exists
    Expected Result: Independent PolishAgent found
    Evidence: .sisyphus/evidence/task-5-polish-independent.txt

  Scenario: PolishAgent produces polished output
    Tool: pytest
    Preconditions: Mock input with rough text
    Steps:
      1. pytest agents/tests/test_polish_agent.py -v
      2. Assert output text differs from input
      3. Assert polish_score >= 70
    Expected Result: PolishAgent tests pass
    Evidence: .sisyphus/evidence/task-5-polish-test.txt
  ```

  **Commit**: YES
  - Message: `feat(agent): create independent PolishAgent`
  - Files: `agents/src/agents/polish_agent.py`, `agents/src/run_agent.py`
  - Pre-commit: `pytest agents/tests/test_polish_agent.py`

- [x] 6. Create Independent FinalApprovalAgent

  **What to do**:
  - 创建独立的 final_approval_agent.py（不再复用 QualitySupervisorAgent）
  - 实现 FinalApprovalAgent 专用逻辑：综合评估、出版标准验证、最终审批
  - 在 run_agent.py 中添加独立入口（而非映射到 QualitySupervisorAgent）
  - 添加 AgentGateway 节点映射（M: FinalApprovalAgent）
  - 添加单元测试验证审批逻辑

  **Must NOT do**:
  - 复用 QualitySupervisorAgent（必须独立实现）
  - 添加超过 5 个审批维度

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 需创建新 Agent，理解现有 Agent 模式
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-1 (with Task 4, 5, 7)
  - **Blocks**: Task 13 (AgentGateway I-M nodes)
  - **Blocked By**: None

  **References**:
  - `agents/src/agents/quality_supervisor_agent.py` - 综合评估逻辑参考
  - `agents/src/run_agent.py:80` - 当前 FinalApprovalAgent 映射位置（需修改）
  - `backend/src/workflow/AgentGateway.ts:34-41` - NODE_TO_AGENT 映射

  **QA Scenarios**:

  ```
  Scenario: FinalApprovalAgent is independent
    Tool: Bash (grep)
    Preconditions: FinalApprovalAgent created
    Steps:
      1. grep '"FinalApprovalAgent":.*Agent' agents/src/run_agent.py
      2. Assert mapping is NOT QualitySupervisorAgent
      3. Assert final_approval_agent.py exists
    Expected Result: Independent FinalApprovalAgent found
    Evidence: .sisyphus/evidence/task-6-approval-independent.txt

  Scenario: FinalApprovalAgent validates publishing standard
    Tool: pytest
    Preconditions: Mock input with quality scores
    Steps:
      1. pytest agents/tests/test_final_approval_agent.py -v
      2. Assert approval_decision == 'approved' when quality >= 85
      3. Assert approval_decision == 'rejected' when quality < 70
    Expected Result: FinalApprovalAgent tests pass
    Evidence: .sisyphus/evidence/task-6-approval-test.txt
  ```

  **Commit**: YES
  - Message: `feat(agent): create independent FinalApprovalAgent`
  - Files: `agents/src/agents/final_approval_agent.py`, `agents/src/run_agent.py`
  - Pre-commit: `pytest agents/tests/test_final_approval_agent.py`

- [x] 7. Enhance JudgeGateway Multi-Dimensional Evaluation

  **What to do**:
  - 增强 JudgeGateway.ts 的 evaluate() 方法
  - 添加多维度评分检查（而非仅 qualityScore >= 80）
  - 维度：quality_score, consistency_score, originality_score, readability_score
  - 添加维度权重配置（quality: 40%, consistency: 30%, originality: 20%, readability: 10%）
  - 修改 pass 阈值：综合评分 >= 85（而非单维度 >= 80）

  **Must NOT do**:
  - 删除现有单维度逻辑（保持向后兼容）
  - 添加超过 4 个维度

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单文件增强，逻辑清晰
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-1 (with Task 4, 5, 6)
  - **Blocks**: Task 18 (Phase 2 JudgeGateway integration)
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/JudgeGateway.ts:4-31` - 当前 evaluate() 逻辑
  - `backend/src/workflow/types.ts` - JudgeDecision 类型定义

  **QA Scenarios**:

  ```
  Scenario: Multi-dimensional evaluation works
    Tool: Bash (bun test)
    Preconditions: JudgeGateway enhanced
    Steps:
      1. bun test backend/tests/workflow/judge-gateway.test.ts
      2. Assert evaluate() returns weighted score
      3. Assert pass threshold is 85
    Expected Result: Multi-dimensional tests pass
    Evidence: .sisyphus/evidence/task-7-judge-enhanced.txt

  Scenario: Pass threshold increased
    Tool: Bash (grep)
    Preconditions: JudgeGateway enhanced
    Steps:
      1. grep ">= 85" backend/src/workflow/JudgeGateway.ts
      2. Assert found
    Expected Result: Threshold changed to 85
    Evidence: .sisyphus/evidence/task-7-threshold-85.txt
  ```

  **Commit**: YES
  - Message: `refactor(judge): enhance multi-dimensional evaluation`
  - Files: `backend/src/workflow/JudgeGateway.ts`
  - Pre-commit: `bun test backend/tests/workflow/judge-gateway.test.ts`

### Phase 1 Wave 1-2: LEGACY 架构清理 (Week 2-3)

- [x] 8. Delete WorkflowEngine LEGACY Architecture

  **What to do**:
  - 删除 backend/src/workflow/WorkflowEngine.ts（232 行，LEGACY）
  - 删除 StepExecutor.ts 中对 WorkflowEngine 的依赖
  - 删除所有 WorkflowEngine 相关 imports
  - 保留 WorkflowBroadcaster（被 WorkflowOrchestrator 共用）

  **Must NOT do**:
  - 删除 WorkflowOrchestrator（仅删除 LEGACY WorkflowEngine）
  - 删除数据库表（Phase 1 后续任务）
  - 删除测试文件中对 WorkflowEngine 的引用（Task 10 处理）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 删除废弃代码，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-2 (with Task 9, 10)
  - **Blocks**: None（LEGACY 不影响生产）
  - **Blocked By**: Task 1 (characterization tests)

  **References**:
  - `backend/src/workflow/WorkflowEngine.ts` - LEGACY 文件（待删除）
  - `backend/src/workflow/StepExecutor.ts` - 可能依赖 WorkflowEngine
  - `backend/tests/workflow/workflow-engine.test.ts` - LEGACY 测试（Task 10 处理）

  **QA Scenarios**:

  ```
  Scenario: WorkflowEngine deleted from production
    Tool: Bash (grep)
    Preconditions: WorkflowEngine.ts deleted
    Steps:
      1. grep -r "WorkflowEngine" backend/src/routes/
      2. Assert no imports found
      3. ls backend/src/workflow/WorkflowEngine.ts
      4. Assert file not found
    Expected Result: WorkflowEngine removed from production
    Evidence: .sisyphus/evidence/task-8-engine-deleted.txt

  Scenario: WorkflowBroadcaster preserved
    Tool: Bash (grep)
    Preconditions: Cleanup done
    Steps:
      1. grep "WorkflowBroadcaster" backend/src/workflow/WorkflowOrchestrator.ts
      2. Assert found (still used)
    Expected Result: Shared component preserved
    Evidence: .sisyphus/evidence/task-8-broadcaster-preserved.txt
  ```

  **Commit**: YES
  - Message: `refactor(workflow): delete LEGACY WorkflowEngine`
  - Files: `backend/src/workflow/WorkflowEngine.ts`
  - Pre-commit: `bun test backend/tests/workflow/` (excluding engine tests)

- [x] 9. Database Backup Before LEGACY Cleanup

  **What to do**:
  - 创建数据库备份脚本：backend/scripts/backup-legacy-tables.ts
  - 备份 LEGACY 相关表：workflow_steps, validation_results（如果存在）
  - 保存备份到 backups/legacy-tables-{timestamp}.sql
  - 记录备份位置到 .sisyphus/drafts/backup-log.md

  **Must NOT do**:
  - 删除数据库表（仅备份）
  - 修改生产数据库 schema

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 数据库备份脚本，执行简单
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-2 (with Task 8, 10)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `backend/src/database/schema.sql` - 数据库 schema 参考
  - `backend/src/database/index.ts` - 数据库连接逻辑

  **QA Scenarios**:

  ```
  Scenario: Backup script exists
    Tool: Bash (ls)
    Preconditions: Backup script created
    Steps:
      1. ls backend/scripts/backup-legacy-tables.ts
      2. Assert file found
    Expected Result: Backup script ready
    Evidence: .sisyphus/evidence/task-9-backup-script.txt

  Scenario: Backup file created
    Tool: Bash (bun run)
    Preconditions: Backup script executed
    Steps:
      1. bun run backend/scripts/backup-legacy-tables.ts
      2. ls backups/legacy-tables-*.sql
      3. Assert backup file exists
    Expected Result: Database backed up
    Evidence: .sisyphus/evidence/task-9-backup-created.txt
  ```

  **Commit**: YES
  - Message: `chore(db): add backup script for legacy tables`
  - Files: `backend/scripts/backup-legacy-tables.ts`

- [x] 10. Update LEGACY References in Tests

  **What to do**:
  - 更新 backend/tests/workflow/workflow-engine.test.ts（删除或标记 skip）
  - 更新所有测试文件中的 WorkflowEngine imports
  - 确保所有测试在删除 WorkflowEngine 后仍能通过
  - 添加注释说明 LEGACY 测试已废弃

  **Must NOT do**:
  - 删除所有测试（保留非 LEGACY 测试）
  - 修改测试逻辑（仅更新 imports）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 测试文件更新，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-2 (with Task 8, 9)
  - **Blocks**: None
  - **Blocked By**: Task 8 (WorkflowEngine deleted)

  **References**:
  - `backend/tests/workflow/workflow-engine.test.ts` - LEGACY 测试文件
  - `backend/tests/workflow/*.test.ts` - 所有 workflow 测试文件

  **QA Scenarios**:

  ```
  Scenario: All tests pass after cleanup
    Tool: Bash (bun test)
    Preconditions: LEGACY references updated
    Steps:
      1. bun test backend/tests/workflow/
      2. Assert all tests pass (excluding skipped LEGACY tests)
    Expected Result: Tests pass after cleanup
    Evidence: .sisyphus/evidence/task-10-tests-pass.txt

  Scenario: LEGACY test skipped
    Tool: Bash (grep)
    Preconditions: LEGACY test updated
    Steps:
      1. grep "skip" backend/tests/workflow/workflow-engine.test.ts
      2. Assert found
    Expected Result: LEGACY test marked as skip
    Evidence: .sisyphus/evidence/task-10-legacy-skipped.txt
  ```

  **Commit**: YES
  - Message: `test(workflow): update LEGACY references`
  - Files: `backend/tests/workflow/workflow-engine.test.ts`
  - Pre-commit: `bun test backend/tests/workflow/`

### Phase 1 Wave 1-3: 上下文统一管理 (Week 3)

- [x] 11. Create WorkflowContextManager

  **What to do**:
  - 创建 backend/src/workflow/WorkflowContextManager.ts
  - 统一管理上下文视图，消除孤岛
  - 实现 getConsistentContext(nodeId) - 获取版本一致的上下文
  - 实现 validateContextVersion(checkpoints) - 验证检查点版本一致性
  - 替换 WorkflowOrchestrator.ts 中的独立检查点获取逻辑

  **Must NOT do**:
  - 修改数据库 schema（仅添加管理逻辑）
  - 添加新的检查点类型

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入理解上下文传递机制，设计一致性验证逻辑
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-3 (with Task 12, 13)
  - **Blocks**: Phase 2
  - **Blocked By**: Task 1 (characterization tests)

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:723-834` - 当前 prepareNodeInput 逻辑
  - `backend/src/workflow/WorkflowInstanceRepository.ts:193-210` - 检查点获取逻辑
  - `backend/src/workflow/runtime.ts:86-94` - WorkflowCheckpoint 类型

  **QA Scenarios**:

  ```
  Scenario: ContextManager provides consistent context
    Tool: Bash (bun test)
    Preconditions: ContextManager created
    Steps:
      1. bun test backend/tests/workflow/context-manager.test.ts
      2. Assert getConsistentContext() returns version-matched checkpoints
      3. Assert validateContextVersion() detects mismatches
    Expected Result: Context consistency verified
    Evidence: .sisyphus/evidence/task-11-context-manager.txt

  Scenario: Orchestrator uses ContextManager
    Tool: Bash (grep)
    Preconditions: Integration done
    Steps:
      1. grep "WorkflowContextManager" backend/src/workflow/WorkflowOrchestrator.ts
      2. Assert found
      3. grep "getLatestStableCheckpointForNode" backend/src/workflow/WorkflowOrchestrator.ts
      4. Assert NOT found (replaced)
    Expected Result: Orchestrator uses new manager
    Evidence: .sisyphus/evidence/task-11-orchestrator-integration.txt
  ```

  **Commit**: YES
  - Message: `feat(workflow): create WorkflowContextManager`
  - Files: `backend/src/workflow/WorkflowContextManager.ts`, `backend/src/workflow/WorkflowOrchestrator.ts`
  - Pre-commit: `bun test backend/tests/workflow/context-manager.test.ts`

- [x] 12. Implement Context Version Control

  **What to do**:
  - 在 WorkflowInstanceRepository.ts 中添加版本号字段
  - 实现 createCheckpoint() 时自动递增版本号
  - 实现 validateVersionConsistency() - 检查多个检查点版本是否一致
  - 更新 WorkflowCheckpoint 类型定义（添加 version 字段）

  **Must NOT do**:
  - 修改数据库 schema（Phase 3 任务）
  - 添加复杂的版本控制逻辑（仅递增版本号）

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需设计版本控制逻辑，理解检查点机制
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-3 (with Task 11, 13)
  - **Blocks**: Task 11 (ContextManager uses version)
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/WorkflowInstanceRepository.ts:174-198` - createCheckpoint 逻辑
  - `backend/src/workflow/runtime.ts:86-94` - WorkflowCheckpoint 类型定义
  - `backend/src/workflow/types.ts` - 类型定义文件

  **QA Scenarios**:

  ```
  Scenario: Version number increments
    Tool: Bash (bun test)
    Preconditions: Version control implemented
    Steps:
      1. bun test backend/tests/workflow/version-control.test.ts
      2. Assert checkpoint.version increments on each create
      3. Assert version starts at 1
    Expected Result: Version increments verified
    Evidence: .sisyphus/evidence/task-12-version-increment.txt

  Scenario: Version consistency validated
    Tool: Bash (bun test)
    Preconditions: Validation implemented
    Steps:
      1. Test validateVersionConsistency() with mismatched checkpoints
      2. Assert returns false for version mismatch
      3. Test with matched versions
      4. Assert returns true
    Expected Result: Version validation works
    Evidence: .sisyphus/evidence/task-12-version-validation.txt
  ```

  **Commit**: YES
  - Message: `feat(workflow): implement context version control`
  - Files: `backend/src/workflow/WorkflowInstanceRepository.ts`, `backend/src/workflow/runtime.ts`
  - Pre-commit: `bun test backend/tests/workflow/version-control.test.ts`

- [x] 13. Add Quality Detection Nodes I-M to AgentGateway

  **What to do**:
  - 在 AgentGateway.ts 的 NODE_TO_AGENT 映射中添加 I-M 节点
  - I: PlotOptimizationAgent, J: StyleConsistencyAgent, K: CharacterConsistencyAgent
  - L: PolishAgent, M: FinalApprovalAgent
  - 更新 runtime.ts 的 STANDARD_WORKFLOW_DEFINITION（添加 I-M 节点定义）
  - 添加节点间的依赖关系（H → I → J → K → L → M）

  **Must NOT do**:
  - 修改现有 A-H 节点定义
  - 添加超过 5 个新节点（限于 I-M）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 映射更新，逻辑简单
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 1 Wave 1-3 (with Task 11, 12)
  - **Blocks**: Phase 2
  - **Blocked By**: Task 5, 6 (PolishAgent and FinalApprovalAgent created)

  **References**:
  - `backend/src/workflow/AgentGateway.ts:34-41` - NODE_TO_AGENT 映射
  - `backend/src/workflow/runtime.ts` - STANDARD_WORKFLOW_DEFINITION
  - `backend/src/workflow/WorkflowOrchestrator.ts:1146-1159` - getNextNode 逻辑

  **QA Scenarios**:

  ```
  Scenario: I-M nodes mapped
    Tool: Bash (grep)
    Preconditions: Mapping updated
    Steps:
      1. grep "I:.*Agent" backend/src/workflow/AgentGateway.ts
      2. Assert PlotOptimizationAgent found
      3. grep "M:.*Agent" backend/src/workflow/AgentGateway.ts
      4. Assert FinalApprovalAgent found
    Expected Result: All 5 nodes mapped
    Evidence: .sisyphus/evidence/task-13-node-mapping.txt

  Scenario: Workflow definition includes I-M
    Tool: Bash (grep)
    Preconditions: Definition updated
    Steps:
      1. grep "id: 'I'" backend/src/workflow/runtime.ts
      2. Assert found
      3. grep "id: 'M'" backend/src/workflow/runtime.ts
      4. Assert found
    Expected Result: Nodes I-M in workflow definition
    Evidence: .sisyphus/evidence/task-13-workflow-definition.txt
  ```

  **Commit**: YES
  - Message: `feat(workflow): add quality detection nodes I-M`
  - Files: `backend/src/workflow/AgentGateway.ts`, `backend/src/workflow/runtime.ts`
  - Pre-commit: `bun test backend/tests/workflow/`

### Phase 2 Wave 2-1: 新增质量检测 Agent (Week 4)

- [x] 14. Implement OriginalityDetectionAgent

  **What to do**:
  - 创建 agents/src/agents/originality_detection_agent.py
  - 实现原创性检测逻辑：AI 套路检测、模板化表达检测、情节模式重复检测
  - 参考 Task 3 的中文原创性阈值
  - 返回 originality_score（0-100）和 detected_patterns
  - 添加单元测试验证原创性检测

  **Must NOT do**:
  - 使用英语原创性检测指标
  - 添加超过 3 个检测维度

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需设计原创性检测逻辑，理解 AI 生成的套路模式
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-1 (with Task 15, 16, 17)
  - **Blocks**: Task 18 (JudgeGateway integration)
  - **Blocked By**: Task 3 (Chinese quality metrics defined)

  **References**:
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 原创性阈值定义
  - `agents/src/agents/reader_agent.py` - Agent 实现模式参考
  - `agents/src/agents/plot_optimization_agent.py` - 情节模式分析参考

  **QA Scenarios**:

  ```
  Scenario: OriginalityAgent detects AI patterns
    Tool: pytest
    Preconditions: Mock input with template-like content
    Steps:
      1. pytest agents/tests/test_originality_agent.py -v
      2. Assert originality_score < 70 for template content
      3. Assert detected_patterns includes "模板化表达"
    Expected Result: Originality detection works
    Evidence: .sisyphus/evidence/task-14-originality-test.txt

  Scenario: OriginalityAgent approves original content
    Tool: pytest
    Preconditions: Mock input with unique creative content
    Steps:
      1. pytest agents/tests/test_originality_agent.py -v
      2. Assert originality_score >= 80 for original content
    Expected Result: Original content approved
    Evidence: .sisyphus/evidence/task-14-originality-approve.txt
  ```

  **Commit**: YES
  - Message: `feat(agent): implement OriginalityDetectionAgent`
  - Files: `agents/src/agents/originality_detection_agent.py`
  - Pre-commit: `pytest agents/tests/test_originality_agent.py`

- [x] 15. Implement CrossChapterHomogeneityAgent

  **What to do**:
  - 创建 agents/src/agents/cross_chapter_homogeneity_agent.py
  - 实现跨章节同质化检测：情节重复、人物设定重复、世界观设定重复
  - 检测全书范围的同质化（而非仅相邻章节）
  - 返回 homogeneity_score（0-100，越高越同质化）和 repeated_elements
  - 添加单元测试验证跨章节检测

  **Must NOT do**:
  - 仅检测相邻章节（必须全书范围）
  - 添加超过 3 个检测维度

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需设计全书范围的同质化检测，理解章节间关系
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-1 (with Task 14, 16, 17)
  - **Blocks**: Task 18 (JudgeGateway integration)
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/chapterSimilarity.ts` - 现有相邻章节相似度检测
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 同质化阈值定义
  - `agents/src/agents/content_generation_agent.py` - 章节内容结构

  **QA Scenarios**:

  ```
  Scenario: CrossChapterAgent detects plot repetition
    Tool: pytest
    Preconditions: Mock input with 10 chapters, similar plots
    Steps:
      1. pytest agents/tests/test_cross_chapter_homogeneity_agent.py -v
      2. Assert homogeneity_score > 60 for repetitive chapters
      3. Assert repeated_elements includes "情节重复"
    Expected Result: Cross-chapter detection works
    Evidence: .sisyphus/evidence/task-15-cross-chapter-test.txt

  Scenario: CrossChapterAgent approves diverse chapters
    Tool: pytest
    Preconditions: Mock input with 10 chapters, diverse content
    Steps:
      1. pytest agents/tests/test_cross_chapter_homogeneity_agent.py -v
      2. Assert homogeneity_score <= 40 for diverse chapters
    Expected Result: Diverse content approved
    Evidence: .sisyphus/evidence/task-15-cross-chapter-approve.txt
  ```

  **Commit**: YES
  - Message: `feat(agent): implement CrossChapterHomogeneityAgent`
  - Files: `agents/src/agents/cross_chapter_homogeneity_agent.py`
  - Pre-commit: `pytest agents/tests/test_cross_chapter_homogeneity_agent.py`

- [x] 16. Implement DepthEvaluationAgent

  **What to do**:
  - 创建 agents/src/agents/depth_evaluation_agent.py
  - 实现深度评估逻辑：主题深度、情感层次、思想内涵
  - 参考 Task 3 的中文深度评估标准
  - 返回 depth_score（0-100）和 depth_dimensions
  - 添加单元测试验证深度评估

  **Must NOT do**:
  - 使用英语深度评估指标
  - 添加超过 3 个评估维度

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需设计深度评估逻辑，理解文学质量标准
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-1 (with Task 14, 15, 17)
  - **Blocks**: Task 18 (JudgeGateway integration)
  - **Blocked By**: Task 3 (Chinese quality metrics defined)

  **References**:
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 深度评估标准
  - `agents/src/agents/reader_agent.py` - 读者视角评估参考

  **QA Scenarios**:

  ```
  Scenario: DepthAgent evaluates theme depth
    Tool: pytest
    Preconditions: Mock input with shallow content
    Steps:
      1. pytest agents/tests/test_depth_evaluation_agent.py -v
      2. Assert depth_score < 60 for shallow content
      3. Assert depth_dimensions.theme_depth < 5
    Expected Result: Depth evaluation works
    Evidence: .sisyphus/evidence/task-16-depth-test.txt

  Scenario: DepthAgent approves deep content
    Tool: pytest
    Preconditions: Mock input with deep, meaningful content
    Steps:
      1. pytest agents/tests/test_depth_evaluation_agent.py -v
      2. Assert depth_score >= 80 for deep content
    Expected Result: Deep content approved
    Evidence: .sisyphus/evidence/task-16-depth-approve.txt
  ```

  **Commit**: YES
  - Message: `feat(agent): implement DepthEvaluationAgent`
  - Files: `agents/src/agents/depth_evaluation_agent.py`
  - Pre-commit: `pytest agents/tests/test_depth_evaluation_agent.py`

- [x] 17. Enhance StyleConsistencyAgent with Diversity Metrics

  **What to do**:
  - 增强 agents/src/agents/style_consistency_agent.py
  - 在现有的一致性检测基础上，添加多样性检测
  - 维度：语言多样性、叙述手法多样性、节奏变化多样性
  - 返回 diversity_score（0-100）和 diversity_issues
  - 修复当前仅检测"一致性"的问题

  **Must NOT do**:
  - 重写 StyleConsistencyAgent（仅增强）
  - 添加超过 3 个多样性维度

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 增强现有 Agent，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-1 (with Task 14, 15, 16)
  - **Blocks**: Task 18 (JudgeGateway integration)
  - **Blocked By**: None

  **References**:
  - `agents/src/agents/style_consistency_agent.py` - 当前实现
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 风格多样性标准

  **QA Scenarios**:

  ```
  Scenario: StyleAgent detects single style
    Tool: pytest
    Preconditions: Mock input with uniform style
    Steps:
      1. pytest agents/tests/test_style_consistency_agent.py -v
      2. Assert diversity_score < 50 for uniform style
      3. Assert diversity_issues includes "语言多样性不足"
    Expected Result: Diversity detection works
    Evidence: .sisyphus/evidence/task-17-diversity-test.txt

  Scenario: StyleAgent approves diverse style
    Tool: pytest
    Preconditions: Mock input with varied style
    Steps:
      1. pytest agents/tests/test_style_consistency_agent.py -v
      2. Assert diversity_score >= 70 for varied style
    Expected Result: Diverse style approved
    Evidence: .sisyphus/evidence/task-17-diversity-approve.txt
  ```

  **Commit**: YES
  - Message: `refactor(agent): enhance StyleConsistencyAgent with diversity metrics`
  - Files: `agents/src/agents/style_consistency_agent.py`
  - Pre-commit: `pytest agents/tests/test_style_consistency_agent.py`

### Phase 2 Wave 2-2: 集成与阈值调整 (Week 5)

- [x] 18. Integrate 4 New Quality Dimensions to JudgeGateway

  **What to do**:
  - 在 JudgeGateway.ts 中集成 4 个新质量维度
  - 维度：originality, homogeneity (reverse), depth, diversity
  - 更新权重配置：
    - quality: 30%, consistency: 20%, originality: 20%, homogeneity: 10%, depth: 10%, diversity: 10%
  - 更新 pass 阈值：综合评分 >= 85

  **Must NOT do**:
  - 删除现有维度（向后兼容）
  - 添加超过 4 个新维度

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: JudgeGateway 增强，集成逻辑简单
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-2 (with Task 19)
  - **Blocks**: Phase 3
  - **Blocked By**: Task 14, 15, 16, 17 (4 new agents created)

  **References**:
  - `backend/src/workflow/JudgeGateway.ts` - 当前 evaluate() 逻辑
  - `backend/src/workflow/AgentGateway.ts` - NODE_TO_AGENT 映射

  **QA Scenarios**:

  ```
  Scenario: JudgeGateway uses 4 new dimensions
    Tool: Bash (bun test)
    Preconditions: JudgeGateway integrated
    Steps:
      1. bun test backend/tests/workflow/judge-gateway.test.ts
      2. Assert evaluate() returns weighted score including new dimensions
      3. Assert score calculation includes originality, depth, diversity
    Expected Result: 4 dimensions integrated
    Evidence: .sisyphus/evidence/task-18-dimensions-integrated.txt

  Scenario: Weight configuration updated
    Tool: Bash (grep)
    Preconditions: JudgeGateway updated
    Steps:
      1. grep "originality.*20" backend/src/workflow/JudgeGateway.ts
      2. Assert found
      3. grep "homogeneity.*10" backend/src/workflow/JudgeGateway.ts
      4. Assert found
    Expected Result: Weights configured
    Evidence: .sisyphus/evidence/task-18-weights-config.txt
  ```

  **Commit**: YES
  - Message: `refactor(judge): integrate 4 new quality dimensions`
  - Files: `backend/src/workflow/JudgeGateway.ts`
  - Pre-commit: `bun test backend/tests/workflow/judge-gateway.test.ts`

- [x] 19. Lower Similarity Threshold (0.58 → 0.15)

  **What to do**:
  - 修改 backend/src/workflow/WorkflowOrchestrator.ts
  - 将相似度阈值从 0.58 降低到 0.15
  - 位置：WorkflowOrchestrator.ts:40 (SIMILARITY_THRESHOLD)
  - 添加阈值常量定义：SIMILARITY_THRESHOLD = 0.15
  - 更新相似度检测逻辑使用新阈值

  **Must NOT do**:
  - 删除相似度检测逻辑
  - 设置过低阈值（< 0.10）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单常量修改，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 2 Wave 2-2 (with Task 18)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:40` - SIMILARITY_THRESHOLD 位置
  - `backend/src/workflow/chapterSimilarity.ts` - 相似度计算逻辑
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 相似度阈值定义

  **QA Scenarios**:

  ```
  Scenario: Threshold lowered to 0.15
    Tool: Bash (grep)
    Preconditions: Threshold updated
    Steps:
      1. grep "SIMILARITY_THRESHOLD.*0.15" backend/src/workflow/WorkflowOrchestrator.ts
      2. Assert found
    Expected Result: Threshold is 0.15
    Evidence: .sisyphus/evidence/task-19-threshold-0.15.txt

  Scenario: High similarity chapters rejected
    Tool: Bash (bun test)
    Preconditions: Threshold updated
    Steps:
      1. Test workflow with chapters similarity > 0.15
      2. Assert chapters are regenerated (retry)
    Expected Result: High similarity rejected
    Evidence: .sisyphus/evidence/task-19-similarity-test.txt
  ```

  **Commit**: YES
  - Message: `refactor(workflow): lower similarity threshold to 0.15`
  - Files: `backend/src/workflow/WorkflowOrchestrator.ts`
  - Pre-commit: `bun test backend/tests/workflow/`

### Phase 3 Wave 3-1: 大文件拆分 (Week 6)

- [x] 20. Split WorkflowOrchestrator.ts

  **What to do**:
  - 拆分 backend/src/workflow/WorkflowOrchestrator.ts（50KB）
  - 拆分为 5-8 个模块：
    - WorkflowOrchestratorCore.ts（核心编排逻辑）
    - WorkflowNodeExecutor.ts（节点执行逻辑）
    - WorkflowContextBuilder.ts（上下文构建）
    - WorkflowDecisionRouter.ts（决策路由）
    - WorkflowLoopManager.ts（循环管理）
  - 确保每个模块 < 15KB
  - 保持所有测试通过

  **Must NOT do**:
  - 创建过多小文件（> 10 个）
  - 修改核心业务逻辑
  - 改变模块间接口

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入理解 WorkflowOrchestrator 结构，设计拆分方案
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-1 (with Task 21, 22)
  - **Blocks**: None
  - **Blocked By**: Phase 2 complete

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:1-1203` - 完整文件
  - `backend/src/workflow/WorkflowContextManager.ts` - 已拆分的上下文管理（Task 11）
  - `backend/tests/workflow/workflow-orchestrator.test.ts` - 测试保护

  **QA Scenarios**:

  ```
  Scenario: WorkflowOrchestrator split into modules
    Tool: Bash (wc)
    Preconditions: Split complete
    Steps:
      1. wc -c backend/src/workflow/WorkflowOrchestrator*.ts
      2. Assert all files < 15000 bytes
      3. Assert total files >= 5
    Expected Result: Files split correctly
    Evidence: .sisyphus/evidence/task-20-split-files.txt

  Scenario: All tests pass after split
    Tool: Bash (bun test)
    Preconditions: Split complete
    Steps:
      1. bun test backend/tests/workflow/
      2. Assert all tests pass
    Expected Result: Tests pass after refactoring
    Evidence: .sisyphus/evidence/task-20-tests-pass.txt
  ```

  **Commit**: YES
  - Message: `refactor(workflow): split WorkflowOrchestrator into modules`
  - Files: `backend/src/workflow/WorkflowOrchestrator*.ts`
  - Pre-commit: `bun test backend/tests/workflow/`

- [x] 21. Split ProjectDetailView.vue

  **What to do**:
  - 拆分 frontend/src/views/ProjectDetailView.vue（104KB）
  - 拆分为 5-8 个子组件：
    - ProjectContentPanel.vue（内容面板）
    - ProjectOutlineSidebar.vue（大纲侧边栏）
    - ProjectAgentSidebar.vue（Agent 侧边栏）
    - ProjectWorkflowProgress.vue（工作流进度）
    - ProjectManuscriptViewer.vue（正文查看器）
  - 确保每个组件 < 20KB
  - 保持所有测试通过

  **Must NOT do**:
  - 创建过多小组件（> 10 个）
  - 修改组件业务逻辑
  - 改变 props/events 接口

  **Recommended Agent Profile**:
  - **Category**: `visual-engineering`
    - Reason: Vue 组件拆分，需要前端工程能力
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-1 (with Task 20, 22)
  - **Blocks**: None
  - **Blocked By**: Phase 2 complete

  **References**:
  - `frontend/src/views/ProjectDetailView.vue:1-2000+` - 完整文件
  - `frontend/src/components/ProjectOutlineSidebar.vue` - 已存在的侧边栏组件
  - `frontend/src/views/*.test.ts` - 测试保护

  **QA Scenarios**:

  ```
  Scenario: ProjectDetailView split into components
    Tool: Bash (wc)
    Preconditions: Split complete
    Steps:
      1. wc -c frontend/src/views/projectDetail/*.vue
      2. Assert all files < 20000 bytes
      3. Assert total files >= 5
    Expected Result: Components split correctly
    Evidence: .sisyphus/evidence/task-21-split-components.txt

  Scenario: Frontend tests pass after split
    Tool: Bash (vitest)
    Preconditions: Split complete
    Steps:
      1. vitest run frontend/src/views/*.test.ts
      2. Assert all tests pass
    Expected Result: Tests pass after refactoring
    Evidence: .sisyphus/evidence/task-21-tests-pass.txt
  ```

  **Commit**: YES
  - Message: `refactor(frontend): split ProjectDetailView into components`
  - Files: `frontend/src/views/projectDetail/*.vue`
  - Pre-commit: `vitest run frontend/src/views/*.test.ts`

- [x] 22. Enhance Backend Service Layer

  **What to do**:
  - 增强 backend/src/services/ 目录
  - 创建缺失的服务类：
    - ProjectService.ts（项目管理）
    - NovelService.ts（小说管理）
    - ChapterService.ts（章节管理）
    - OutlineService.ts（大纲管理）
  - 将路由中的业务逻辑迁移到服务层
  - 确保服务层与路由层解耦

  **Must NOT do**:
  - 重写所有路由逻辑（仅迁移）
  - 创建过多的服务类（限于 4 个核心）
  - 改变 API 接口

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 需设计服务层架构，理解现有路由逻辑
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-1 (with Task 20, 21)
  - **Blocks**: None
  - **Blocked By**: Phase 2 complete

  **References**:
  - `backend/src/routes/projects.ts` - 项目路由（逻辑待迁移）
  - `backend/src/routes/novels.ts` - 小说路由（逻辑待迁移）
  - `backend/src/services/FileManager.ts` - 现有服务参考

  **QA Scenarios**:

  ```
  Scenario: Service layer created
    Tool: Bash (ls)
    Preconditions: Services created
    Steps:
      1. ls backend/src/services/ProjectService.ts
      2. Assert file found
      3. ls backend/src/services/NovelService.ts
      4. Assert file found
    Expected Result: Service files exist
    Evidence: .sisyphus/evidence/task-22-service-files.txt

  Scenario: Routes delegate to services
    Tool: Bash (grep)
    Preconditions: Migration complete
    Steps:
      1. grep "ProjectService" backend/src/routes/projects.ts
      2. Assert found
      3. grep "NovelService" backend/src/routes/novels.ts
      4. Assert found
    Expected Result: Routes use services
    Evidence: .sisyphus/evidence/task-22-service-integration.txt
  ```

  **Commit**: YES
  - Message: `refactor(back): enhance service layer`
  - Files: `backend/src/services/*.ts`
  - Pre-commit: `bun test backend/tests/routes/`

### Phase 3 Wave 3-2: 流程优化 (Week 7)

- [x] 23. Optimize Chapter Planning (Node E)

  **What to do**:
  - 优化 agents/src/agents/chapter_outline_agent.py
  - 增强差异化约束：强制对比最近 3 章的摘要
  - 增加关键事件重复度检测
  - 优化开篇策略轮换逻辑（严格执行）
  - 添加章节规划的质量评分输出

  **Must NOT do**:
  - 重写章节规划逻辑（仅优化）
  - 添加超过 3 个新约束

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入理解章节规划逻辑，设计差异化约束
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-2 (with Task 24, 25)
  - **Blocks**: None
  - **Blocked By**: Task 19 (similarity threshold lowered)

  **References**:
  - `agents/src/agents/chapter_outline_agent.py:668-737` - 章节规划逻辑
  - `backend/src/workflow/WorkflowOrchestrator.ts:430-580` - 相似度检测逻辑

  **QA Scenarios**:

  ```
  Scenario: Chapter planning differs from recent chapters
    Tool: pytest
    Preconditions: Optimization complete
    Steps:
      1. pytest agents/tests/test_chapter_outline_agent.py -v
      2. Assert new chapter outline differs from last 3 chapters
      3. Assert key_events not repeated
    Expected Result: Chapters differ
    Evidence: .sisyphus/evidence/task-23-chapter-diff.txt

  Scenario: Opening strategies rotate
    Tool: pytest
    Preconditions: Optimization complete
    Steps:
      1. Test 5 consecutive chapter outlines
      2. Assert opening_style rotates
    Expected Result: Openings vary
    Evidence: .sisyphus/evidence/task-23-opening-rotate.txt
  ```

  **Commit**: YES
  - Message: `refactor(agent): optimize chapter planning with differentiation`
  - Files: `agents/src/agents/chapter_outline_agent.py`
  - Pre-commit: `pytest agents/tests/test_chapter_outline_agent.py`

- [x] 24. Optimize Content Generation (Node H)

  **What to do**:
  - 优化 agents/src/agents/content_generation_agent.py
  - 增强 recent_openings 约束力度（严格避免相似开篇）
  - 使用新阈值 0.15 检测相似度
  - 优化 previousContext 传递（使用结构化存储而非文本摘要）
  - 添加正文生成质量评分输出

  **Must NOT do**:
  - 重写正文生成逻辑（仅优化）
  - 删除现有约束

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入理解正文生成逻辑，优化上下文传递
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-2 (with Task 23, 25)
  - **Blocks**: None
  - **Blocked By**: Task 19 (similarity threshold lowered)

  **References**:
  - `agents/src/agents/content_generation_agent.py:396-400` - recent_openings 逻辑
  - `backend/src/workflow/WorkflowOrchestrator.ts:799-803` - previousContext 逻辑

  **QA Scenarios**:

  ```
  Scenario: Content generation avoids similar openings
    Tool: pytest
    Preconditions: Optimization complete
    Steps:
      1. pytest agents/tests/test_content_generation_agent.py -v
      2. Assert opening text similarity < 0.15
    Expected Result: Openings differ
    Evidence: .sisyphus/evidence/task-24-opening-diff.txt

  Scenario: Content quality score output
    Tool: pytest
    Preconditions: Optimization complete
    Steps:
      1. Test content generation agent
      2. Assert output includes quality_score
      3. Assert quality_score >= 70
    Expected Result: Quality score provided
    Evidence: .sisyphus/evidence/task-24-quality-output.txt
  ```

  **Commit**: YES
  - Message: `refactor(agent): optimize content generation with similarity constraints`
  - Files: `agents/src/agents/content_generation_agent.py`
  - Pre-commit: `pytest agents/tests/test_content_generation_agent.py`

- [x] 25. Improve PreviousContext Transmission

  **What to do**:
  - 优化 backend/src/workflow/WorkflowOrchestrator.ts 中的 previousContext 逻辑
  - 使用结构化存储（JSON）而非文本摘要
  - 包含：summary, key_events, character_states, world_updates
  - 确保前后章节信息传递完整

  **Must NOT do**:
  - 删除摘要机制（保持向后兼容）
  - 修改数据库 schema

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单逻辑优化，范围明确
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Phase 3 Wave 3-2 (with Task 23, 24)
  - **Blocks**: None
  - **Blocked By**: None

  **References**:
  - `backend/src/workflow/WorkflowOrchestrator.ts:799-803` - previousContext 逻辑
  - `backend/src/workflow/WorkflowOrchestrator.ts:723-834` - prepareNodeInput 逻辑

  **QA Scenarios**:

  ```
  Scenario: PreviousContext uses structured storage
    Tool: Bash (grep)
    Preconditions: Optimization complete
    Steps:
      1. grep "previousContext.*JSON" backend/src/workflow/WorkflowOrchestrator.ts
      2. Assert found
      3. grep "character_states" backend/src/workflow/WorkflowOrchestrator.ts
      4. Assert found
    Expected Result: Structured context found
    Evidence: .sisyphus/evidence/task-25-structured-context.txt

  Scenario: Context transmission complete
    Tool: Bash (bun test)
    Preconditions: Optimization complete
    Steps:
      1. Test workflow with chapter transitions
      2. Assert previous chapter state passed to next chapter
    Expected Result: Context transmission verified
    Evidence: .sisyphus/evidence/task-25-context-transmission.txt
  ```

  **Commit**: YES
  - Message: `refactor(workflow): improve previousContext transmission`
  - Files: `backend/src/workflow/WorkflowOrchestrator.ts`
  - Pre-commit: `bun test backend/tests/workflow/`

---

## Final Verification Wave (MANDATORY)

> 4 review agents run in PARALLEL. ALL must APPROVE.

- [x] F1. **Plan Compliance Audit** — `oracle`
- [x] F2. **Code Quality Review** — `unspecified-high`
- [x] F3. **Real Manual QA** — `unspecified-high`
- [x] F4. **Scope Fidelity Check** — `deep`

---

## Commit Strategy

- **Phase 0**: `test(workflow): add characterization tests` - backend/tests/workflow/
- **Phase 1**: `refactor(agent): fix hardcoded quality score` - agents/src/agents/
- **Phase 2**: `feat(quality): add 4 new detection dimensions` - agents/src/agents/
- **Phase 3**: `refactor(workflow): split large files` - backend/src/workflow/, frontend/src/views/

### Final Verification Wave (Week 8 - All Phases Complete)

> **CRITICAL**: This wave runs ONLY after ALL implementation tasks (Phase 0-3) are complete.
> 4 review agents run in PARALLEL. ALL must APPROVE before user okay.

- [x] F1. Plan Compliance Audit — `oracle`

  **What to do**:
  - 读取工作计划完整内容
  - 验证所有"Must Have"是否存在：QualitySupervisorAgent bug 修复、WorkflowEngine 删除、4 新维度集成、相似度阈值降低
  - 验证所有"Must NOT Have"是否未出现：ProjectDetailView Phase 1-2 修改、数据库 schema Phase 1 修改
  - 检查所有 evidence 文件是否存在（.sisyphus/evidence/）
  - 比对 deliverables 与计划一致性

  **Recommended Agent Profile**:
  - **Category**: `oracle`
    - Reason: 高 IQ 推理验证，审计工作计划合规性
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Final Wave (with F2, F3, F4)
  - **Blocks**: User okay (final approval)
  - **Blocked By**: All Phase 0-3 tasks complete

  **References**:
  - `.sisyphus/plans/novel-flow-refactor.md` - 工作计划
  - `.sisyphus/evidence/` - 所有 evidence 文件

  **QA Scenarios**:

  ```
  Scenario: Must Have items present
    Tool: Bash (grep + ls)
    Preconditions: All tasks complete
    Steps:
      1. grep "quality_score != 75" agents/src/agents/quality_supervisor_agent.py
      2. ls backend/src/workflow/WorkflowEngine.ts
      3. Assert file NOT found
      4. grep "originality.*20" backend/src/workflow/JudgeGateway.ts
      5. Assert found
      6. grep "SIMILARITY_THRESHOLD.*0.15" backend/src/workflow/WorkflowOrchestrator.ts
      7. Assert found
    Expected Result: All Must Have present
    Evidence: .sisyphus/evidence/F1-must-have.txt

  Scenario: Must NOT Have items absent
    Tool: Bash (git log)
    Preconditions: All tasks complete
    Steps:
      1. git log --all --oneline -- frontend/src/views/ProjectDetailView.vue | grep "Phase 1"
      2. Assert NOT found
      3. git log --all --oneline -- backend/src/database/schema.sql | grep "Phase 1"
      4. Assert NOT found
    Expected Result: All Must NOT Have absent
    Evidence: .sisyphus/evidence/F1-must-not-have.txt
  ```

  **Commit**: NO (verification task)

- [x] F2. Code Quality Review — `unspecified-high`

  **What to do**:
  - 运行 `bun test` + `pytest` + `vitest` + `playwright test`
  - 检查所有修改文件：`as any`/`@ts-ignore`、空 catches、console.log、注释代码、未使用 imports
  - 检查 AI slop：过度注释、过度抽象、通用名称（data/result/item/temp）
  - 验证代码风格一致性
  - 输出代码质量报告

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 代码审查，需要工程经验和质量判断
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Final Wave (with F1, F3, F4)
  - **Blocks**: User okay (final approval)
  - **Blocked By**: All Phase 0-3 tasks complete

  **References**:
  - `backend/src/workflow/*.ts` - 后端修改文件
  - `agents/src/agents/*.py` - Agent 修改文件
  - `frontend/src/views/*.vue` - 前端修改文件

  **QA Scenarios**:

  ```
  Scenario: All tests pass
    Tool: Bash (test commands)
    Preconditions: All tasks complete
    Steps:
      1. bun test backend/tests/
      2. pytest agents/tests/
      3. vitest run frontend/src/
      4. playwright test e2e/
      5. Assert all pass
    Expected Result: All tests pass
    Evidence: .sisyphus/evidence/F2-tests-pass.txt

  Scenario: No AI slop patterns
    Tool: Bash (grep)
    Preconditions: All tasks complete
    Steps:
      1. grep -r "as any" backend/src/workflow/*.ts | wc -l
      2. Assert count < 5
      3. grep -r "@ts-ignore" backend/src/workflow/*.ts | wc -l
      4. Assert count < 3
      5. grep -r "console.log" backend/src/workflow/*.ts | wc -l
      5. Assert count < 10
    Expected Result: Code clean
    Evidence: .sisyphus/evidence/F2-code-clean.txt
  ```

  **Commit**: NO (verification task)

- [x] F3. Real Manual QA - Human Review for Publishing Standard — `unspecified-high`

  **What to do**:
  - 生成测试小说（10 章节）使用重构后系统
  - 人工评审内容质量（语言流畅性、情节完整性、人物立体度）
  - 验证是否达到商业出版标准
  - 检测同质化问题（情节/人物/设定重复）
  - 检测不一致问题（人物行为、世界观）
  - 记录评审结果和改进建议

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: 人工评审需要文学判断，但 agent 执行生成和记录
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Final Wave (with F1, F2, F4)
  - **Blocks**: User okay (final approval)
  - **Blocked By**: All Phase 0-3 tasks complete

  **References**:
  - `docs/superpowers/specs/chinese-quality-metrics.md` - 出版标准定义
  - `backend/src/routes/novels.ts` - 小说创建 API

  **QA Scenarios**:

  ```
  Scenario: Test novel generated
    Tool: Bash (curl)
    Preconditions: System running
    Steps:
      1. curl -X POST http://localhost:3000/api/novels/create -d '{"chapterCount":10}'
      2. Wait for workflow completion
      3. Assert novel created
    Expected Result: Novel generated successfully
    Evidence: .sisyphus/evidence/F3-novel-generated.txt

  Scenario: Quality metrics meet standard
    Tool: Bash (curl)
    Preconditions: Novel generated
    Steps:
      1. curl http://localhost:3000/api/projects/1/quality
      2. Assert quality_score >= 85
      3. Assert homogeneity_score <= 40
      4. Assert originality_score >= 80
    Expected Result: Metrics meet standard
    Evidence: .sisyphus/evidence/F3-quality-metrics.txt

  Scenario: Human review report created
    Tool: Bash (ls)
    Preconditions: Review complete
    Steps:
      1. ls .sisyphus/evidence/human-review-report.md
      2. Assert file found
    Expected Result: Human review documented
    Evidence: .sisyphus/evidence/F3-human-review.txt
  ```

  **Commit**: NO (verification task)

- [x] F4. Scope Fidelity Check — `deep`

  **What to do**:
  - 对每个任务：读取"What to do"，读取实际 diff（git log/diff）
  - 验证 1:1 一致性：计划中的都实现了（无缺失），实现的不超出计划（无 creep）
  - 检查"Must NOT do"合规性
  - 检测跨任务污染：Task N 是否意外修改了 Task M 的文件
  - 标记未说明的改动

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: 需深入比对计划与实现，检测 scope creep
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Final Wave (with F1, F2, F3)
  - **Blocks**: User okay (final approval)
  - **Blocked By**: All Phase 0-3 tasks complete

  **References**:
  - `.sisyphus/plans/novel-flow-refactor.md` - 工作计划
  - `git log --all --stat` - 所有提交记录
  - `git diff main..HEAD` - 当前分支所有改动

  **QA Scenarios**:

  ```
  Scenario: All tasks implemented as planned
    Tool: Bash (git log + grep)
    Preconditions: All tasks complete
    Steps:
      1. git log --all --oneline --grep="Task" | wc -l
      2. Assert count >= 25 (all tasks committed)
      3. For each task, grep commit message matches task description
    Expected Result: Tasks match plan
    Evidence: .sisyphus/evidence/F4-tasks-match.txt

  Scenario: No scope creep detected
    Tool: Bash (git diff)
    Preconditions: All tasks complete
    Steps:
      1. git diff main --stat
      2. Check each modified file against plan
      3. Assert no unexpected modifications
    Expected Result: No creep
    Evidence: .sisyphus/evidence/F4-no-creep.txt

  Scenario: Must NOT do compliance
    Tool: Bash (git log)
    Preconditions: All tasks complete
    Steps:
      1. git log --all --oneline -- frontend/src/views/ProjectDetailView.vue
      2. Assert commits only in Phase 3 (Task 21)
      3. git log --all --oneline -- backend/src/database/schema.sql
      4. Assert no commits in Phase 1
    Expected Result: Guardrails respected
    Evidence: .sisyphus/evidence/F4-guardrails.txt
  ```

  **Commit**: NO (verification task)

---

## Success Criteria

### Verification Commands
```bash
# WorkflowEngine 已删除
grep -r "WorkflowEngine" backend/src/routes/ && echo "FAIL" || echo "PASS"

# QualitySupervisorAgent 返回解析分数
pytest agents/tests/test_quality_supervisor.py -v | grep "quality_score != 75"

# 相似度阈值已降低
grep "SIMILARITY_THRESHOLD.*0.15" backend/src/workflow/WorkflowOrchestrator.ts

# WorkflowOrchestrator 已拆分
wc -c backend/src/workflow/WorkflowOrchestrator.ts | awk '$1 < 50000'

# 所有测试通过
bun test && pytest && vitest run && playwright test
```

### Final Checklist
- [x] All "Must Have" present
- [x] All "Must NOT Have" absent
- [x] All tests pass
- [x] Content quality score >= 85
- [x] Similarity threshold <= 0.15
- [x] 4 new quality dimensions integrated