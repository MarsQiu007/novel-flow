# Python Venv 环境修复计划

## TL;DR

> **核心问题**: Python venv 未创建，导致 Agent 执行失败，流程卡死在大纲生成阶段
> **根本原因**: README 文档与代码 venv 命名不一致（文档说 `venv`，代码检查 `.venv`），加上验证逻辑不检查依赖安装状态
> 
> **交付物**:
> - 创建 `.venv` 目录并安装依赖
> - 统一 README 文档命名
> - 添加启动时环境验证
> - 验证 Agent 能正常执行
> 
> **预估工作量**: Quick
> **并行执行**: YES - 2 waves
> **关键路径**: Task 1 → Task 2 → Task 5

---

## Context

### 原始请求

用户创建小说后流程卡死在大纲生成阶段，`workflowReason: "Agent execution failed: "`。

### 问题分析摘要

**发现的问题**:
1. **venv 未创建**: `agents/.venv` 目录不存在
2. **依赖未安装**: 系统 Python 缺少 `langchain` 模块
3. **README/代码不一致**: 文档指导创建 `venv`（无点），但 `StepExecutor.ts` 首先检查 `.venv`
4. **验证逻辑缺陷**: `validateAgentRuntime()` 只检查文件存在，不检查依赖安装
5. **Import 失败时 stderr 为空**: 失败发生在 `main()` 之前，Python traceback 未被正确捕获

**验证结果**:
```bash
$ python -c "import langchain"
ModuleNotFoundError: No module named 'langchain'
```

### Metis 审查要点

**已解决的差距**:
- 统一使用 `.venv` 命名（修改文档）
- 添加启动时环境验证
- 验证依赖安装状态

---

## Work Objectives

### 核心目标

修复 Python 环境问题，使 Agent 能正常执行，工作流能完整运行。

### 具体交付物

- `agents/.venv/` 目录（Windows 格式）
- 已安装的 Python 依赖（langchain, crewai, openai 等）
- 统一的 README 文档（使用 `.venv` 命名）
- 启动时环境验证逻辑

### 完成定义

- [ ] `agents/.venv/Scripts/python.exe` 存在
- [ ] `import langchain; import crewai` 成功
- [ ] 创建新小说，大纲生成成功

---

## Verification Strategy

> **零人工干预原则**: 所有验收标准必须是可执行的命令

### 测试决策

- **基础设施存在**: NO（后端启动时验证）
- **自动化测试**: YES（启动验证 + 执行验证）
- **框架**: bun test（后端）
- **Agent 执行 QA**: 直接运行 Agent 测试

### QA 策略

- **Python 依赖**: 使用 `python -c "import langchain; import crewai"` 验证
- **Agent 执行**: 创建测试项目验证大纲生成
- **启动验证**: 删除 venv 后启动后端检查日志

---

## Execution Strategy

### 并行执行波次

```
Wave 1 (可立即开始 - 环境准备):
├── Task 1: 创建 Python venv [quick]
├── Task 2: 安装 Python 依赖 [quick]
└── Task 3: 统一 README 文档命名 [quick]

Wave 2 (Wave 1 完成后 - 验证测试):
├── Task 4: 添加启动时环境验证 [quick]
├── Task 5: 验证 Agent 执行 [quick]
└── Task 6: 测试完整工作流 [quick]

Wave FINAL (最终验证):
├── F1: 依赖安装验证
├── F2: Agent 执行验证
├── F3: 工作流执行验证
└── F4: 文档一致性验证
```

---

## TODOs

> 实现 + 测试 = 一个任务。不可分离。
> 每个任务必须包含：推荐代理配置 + 并行信息 + QA 场景。

- [x] 1. 创建 Python venv 目录

  **执行步骤**:
  - 在 `agents/` 目录创建 `.venv`
  - 命令: `cd agents && python -m venv .venv`
  - 验证目录存在: `agents/.venv/Scripts/python.exe` (Windows)

  **必须不做**:
  - 不要创建 `venv`（无点）目录
  - 不要修改 StepExecutor.ts 的路径逻辑

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: 简单命令执行，无需特殊技能

  **并行化**:
  - **可并行**: YES
  - **并行组**: Wave 1（与 Task 2, Task 3）
  - **阻塞**: Task 2, Task 5
  - **被阻塞**: 无（可立即开始）

  **验收标准**:
  - [ ] `agents/.venv/Scripts/python.exe` 文件存在

  **QA 场景**:
  ```
  场景: venv 创建成功
    工具: Bash
    步骤:
      1. ls -la agents/.venv/Scripts/python.exe
    预期结果: 文件存在
    失败指示: "No such file or directory"
    证据: .sisyphus/evidence/task-1-venv-exists.txt
  ```

- [x] 2. 安装 Python 依赖

  **执行步骤**:
  - 激活 venv 并安装 requirements.txt
  - Windows: `agents/.venv/Scripts/pip install -r requirements.txt`
  - 验证依赖安装成功

  **必须不做**:
  - 不要添加额外的依赖管理工具（poetry 等）
  - 不要修改 requirements.txt 的内容

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: pip 命令执行

  **并行化**:
  - **可并行**: YES（Task 1 完成后）
  - **并行组**: Wave 1（与 Task 3）
  - **阻塞**: Task 5
  - **被阻塞**: Task 1

  **验收标准**:
  - [ ] `langchain`, `crewai`, `openai` 可 import

  **QA 场景**:
  ```
  场景: 依赖安装成功
    工具: Bash
    步骤:
      1. agents/.venv/Scripts/python -c "import langchain; import crewai; from langchain_openai import ChatOpenAI; print('Dependencies OK')"
    预期结果: 输出 "Dependencies OK"
    失败指示: ModuleNotFoundError
    证据: .sisyphus/evidence/task-2-deps-ok.txt

  场景: 依赖安装失败处理
    工具: Bash
    步骤:
      1. 模拟缺少依赖情况（删除 venv 后重试）
    预期结果: pip install 成功完成，无错误
    证据: .sisyphus/evidence/task-2-pip-log.txt
  ```

- [x] 3. 统一 README 文档命名

  **执行步骤**:
  - 修改 `README.md`：将 `venv` 改为 `.venv`
  - 修改 `agents/README.md`：将 `venv` 改为 `.venv`
  - 确保所有文档使用统一的 `.venv` 命名

  **必须不做**:
  - 不要修改 StepExecutor.ts 的代码逻辑
  - 不要添加额外的文档说明

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: 文档文本修改

  **并行化**:
  - **可并行**: YES
  - **并行组**: Wave 1（与 Task 1, Task 2）
  - **阻塞**: Task 6（文档验证）
  - **被阻塞**: 无

  **引用文件**:
  - `README.md:36` - venv 创建命令指导（`python -m venv venv`）
  - `agents/README.md:8-9` - venv 创建命令指导（`python3 -m venv venv`）

  **验收标准**:
  - [ ] 所有文档使用 `.venv` 命名
  - [ ] grep 无匹配 `python -m venv venv`

  **QA 场景**:
  ```
  场景: 文档命名统一
    工具: Bash
    步骤:
      1. grep -n "python -m venv venv" README.md agents/README.md
    预期结果: 无匹配（所有使用 .venv）
    失败指示: 有匹配输出
    证据: .sisyphus/evidence/task-3-docs-unified.txt
  ```

- [x] 4. 添加启动时环境验证

  **执行步骤**:
  - 在 `validateAgentRuntime()` 中添加 venv 存在检查
  - 添加关键依赖安装状态检查
  - 提供明确的错误提示指导用户初始化

  **必须不做**:
  - 不要重构 StepExecutor.ts 的其他逻辑
  - 不要添加复杂的 Python 版本检测

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: 简单验证逻辑添加

  **并行化**:
  - **可并行**: YES（Wave 1 完成后）
  - **并行组**: Wave 2（与 Task 5, Task 6）
  - **阻塞**: F1, F2
  - **被阻塞**: Task 1, Task 2

  **引用文件**:
  - `backend/src/workflow/StepExecutor.ts:validateAgentRuntime()` - 验证函数位置

  **验收标准**:
  - [ ] venv 不存在时，后端启动输出明确提示
  - [ ] 依赖未安装时，后端启动输出明确提示

  **QA 场景**:
  ```
  场景: 启动时环境检查
    工具: Bash
    步骤:
      1. rm -rf agents/.venv（模拟 venv 不存在）
      2. cd backend && bun src/index.ts 2>&1 | grep -i "venv" || echo "Expected: venv warning"
    预期结果: 日志包含 venv 相关提示
    失败指示: 无 venv 提示
    证据: .sisyphus/evidence/task-4-env-check.txt
  ```

- [x] 5. 验证 Agent 执行

  **执行步骤**:
  - 测试 `run_agent.py` 能正常 import 所有模块
  - 测试大纲 Agent 能正常调用（可能需要配置 API Key）

  **必须不做**:
  - 不要修改 Agent 代码
  - 不要添加额外的测试框架

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: 简单验证测试

  **并行化**:
  - **可并行**: YES（Wave 1 完成后）
  - **并行组**: Wave 2（与 Task 4, Task 6）
  - **阻塞**: F3
  - **被阻塞**: Task 1, Task 2

  **验收标准**:
  - [ ] Agent import 成功
  - [ ] Agent 执行返回结果（非空 stderr）

  **QA 场景**:
  ```
  场景: Agent import 成功
    工具: Bash
    步骤:
      1. cd agents && .venv/Scripts/python -c "from agents.outline_agent import OutlineAgent; print('OK')"
    预期结果: 输出 "OK"
    失败指示: ImportError
    证据: .sisyphus/evidence/task-5-agent-import.txt
  ```

- [x] 6. 测试完整工作流

  **执行步骤**:
  - 重启后端服务（加载最新代码）
  - 创建新小说项目
  - 验证大纲生成成功

  **必须不做**:
  - 不要修改工作流逻辑
  - 不要添加额外的测试场景

  **推荐代理配置**:
  - **Category**: `quick`
  - **Skills**: []
  - 理由: API 测试验证

  **并行化**:
  - **可并行**: YES（Wave 1 完成后）
  - **并行组**: Wave 2（与 Task 4, Task 5）
  - **阻塞**: F3
  - **被阻塞**: Task 1, Task 2, Task 3

  **验收标准**:
  - [ ] 创建项目返回成功
  - [ ] 工作流状态为 "running" 或 "completed"

  **QA 场景**:
  ```
  场景: 创建小说成功
    工具: Bash (curl)
    步骤:
      1. curl -X POST http://localhost:3000/api/projects -H "Content-Type: application/json" -d '{"name":"测试小说","genre":"玄幻","targetWordCountMin":10000,"targetWordCountMax":20000}'
      2. 等待 30 秒
      3. curl http://localhost:3000/api/projects/最新ID/workflow
    预期结果: workflowStatus 不是 "paused"，workflowReason 不包含 "Agent execution failed"
    失败指示: workflowStatus 为 "paused" 且 workflowReason 包含错误
    证据: .sisyphus/evidence/task-6-workflow-test.txt
  ```

---

## Final Verification Wave

### 验证命令

```bash
# 1. 验证 venv 存在
ls -la agents/.venv/Scripts/python.exe

# 2. 验证依赖安装
agents/.venv/Scripts/python -c "import langchain; import crewai; print('OK')"

# 3. 验证 Agent 执行
curl -X POST http://localhost:3000/api/projects -d '{"name":"测试","genre":"玄幻"}'

# 4. 验证文档一致性
grep "python -m venv" README.md agents/README.md
```

---

## Commit Strategy

- **Commit 1**: `docs: 统一 venv 命名为 .venv` - README.md, agents/README.md
- **Commit 2**: `fix: 添加启动时 Python 环境验证` - backend/src/workflow/StepExecutor.ts

---

## Success Criteria

### 最终检查清单

- [x] `agents/.venv` 目录存在
- [x] 依赖安装成功（langchain, crewai 可 import）
- [x] README 文档使用 `.venv` 命名
- [x] 后端启动时检查 Python 环境
- [x] 创建新小说，大纲生成成功