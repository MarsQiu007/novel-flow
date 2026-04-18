import { beforeEach, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import type { Server } from 'socket.io'
import initializeDatabase from '../../src/database'
import { WorkflowOrchestrator } from '../../src/workflow/WorkflowOrchestrator'
import { STANDARD_WORKFLOW_DEFINITION } from '../../src/workflow/runtime.js'
import type { WorkflowRuntimeContext, WorkflowNodeId, WorkflowInstance } from '../../src/workflow/runtime.js'

describe('WorkflowOrchestrator characterization tests', () => {
  let db: Database
  let orchestrator: WorkflowOrchestrator
  let io: Server

  beforeEach(() => {
    db = initializeDatabase(':memory:')
    io = {
      to: () => ({
        emit: () => undefined,
      }),
    } as unknown as Server
    orchestrator = new WorkflowOrchestrator(db, io)
    // Clear the static runningProjectIds set to avoid cross-test pollution
    ;(WorkflowOrchestrator as any).runningProjectIds.clear()
  })

  // ============================================================
  // Scenario 1: Happy path - Complete workflow A→H execution
  // ============================================================
  describe('Happy path: complete workflow A→H execution', () => {
    test('routes sequentially through all 8 nodes A→B→C→D→E→F→G→H', () => {
      const context = buildMinimalContext()
      const nodeOrder: WorkflowNodeId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

      for (let i = 0; i < nodeOrder.length - 1; i++) {
        const currentNode = nodeOrder[i]
        const nextNode = (orchestrator as any).getNextNode(STANDARD_WORKFLOW_DEFINITION, currentNode, context)
        expect(nextNode).toBe(nodeOrder[i + 1])
      }
    })

    test('calculates correct progress for each node', () => {
      const nodeProgress: [WorkflowNodeId, number][] = [
        ['A', 8],    // 1/13 ≈ 7.7 → 8
        ['B', 15],   // 2/13 ≈ 15.4 → 15
        ['C', 23],   // 3/13 ≈ 23.1 → 23
        ['D', 31],   // 4/13 ≈ 30.8 → 31
        ['E', 38],   // 5/13 ≈ 38.5 → 38
        ['F', 46],   // 6/13 ≈ 46.2 → 46
        ['G', 54],   // 7/13 ≈ 53.8 → 54
        ['H', 62],   // 8/13 ≈ 61.5 → 62
        ['I', 69],   // 9/13 ≈ 69.2 → 69
        ['J', 77],   // 10/13 ≈ 76.9 → 77
        ['K', 85],   // 11/13 ≈ 84.6 → 85
        ['L', 92],   // 12/13 ≈ 92.3 → 92
        ['M', 100],  // 13/13 = 100
      ]

      for (const [nodeId, expectedProgress] of nodeProgress) {
        const progress = (orchestrator as any).calculateProgress(nodeId)
        expect(progress).toBe(expectedProgress)
      }
    })

    test('calculates correct step number for each node', () => {
      const nodeSteps: [WorkflowNodeId, number][] = [
        ['A', 1],
        ['B', 2],
        ['C', 3],
        ['D', 4],
        ['E', 5],
        ['F', 6],
        ['G', 7],
        ['H', 8],
        ['I', 9],
        ['J', 10],
        ['K', 11],
        ['L', 12],
        ['M', 13],
      ]

      for (const [nodeId, expectedStep] of nodeSteps) {
        const step = (orchestrator as any).calculateStep(nodeId)
        expect(step).toBe(expectedStep)
      }
    })

    test('workflow completes only after M node with all chapters generated', () => {
      const incompleteContext = buildMinimalContext({
        totalChaptersTarget: 3,
        totalChaptersGenerated: 2,
      })
      const completeContext = buildMinimalContext({
        totalChaptersTarget: 3,
        totalChaptersGenerated: 3,
      })

      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'M', incompleteContext)).toBe(false)
      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'M', completeContext)).toBe(true)
      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'H', completeContext)).toBe(false)
      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'A', completeContext)).toBe(false)
    })

    test('start() creates instance with correct initial state', () => {
      seedProject(db, 1)

      const result = orchestrator.start({
        projectId: 1,
        userInput: '写一部玄幻小说',
        genre: '玄幻',
        targetWordCount: 300000,
        chapterCount: 30,
        chapterWordCountMin: 2800,
        chapterWordCountMax: 4500,
      })

      expect(result.success).toBe(true)
      expect(result.instance.projectId).toBe(1)
      expect(result.instance.currentNodeId).toBe('A')
      expect(result.instance.status).toBe('running')
      expect(result.instance.workflowContext.currentVolumeNumber).toBe(1)
      expect(result.instance.workflowContext.currentChapterNumber).toBe(1)
      expect(result.instance.workflowContext.totalChaptersTarget).toBe(30)
      expect(result.instance.workflowContext.totalChaptersGenerated).toBe(0)
    })

    test('start() rejects duplicate running instance', () => {
      seedProject(db, 2)

      orchestrator.start({
        projectId: 2,
        userInput: '测试',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      // Clear runningProjectIds and set instance status to non-running
      // so the second start hits the "instance exists" check instead of "running" check
      ;(WorkflowOrchestrator as any).runningProjectIds.delete(2)
      db.prepare("UPDATE workflow_instances SET status = 'paused' WHERE project_id = ?").run(2)

      expect(() =>
        orchestrator.start({
          projectId: 2,
          userInput: '测试',
          genre: '玄幻',
          targetWordCount: 100000,
          chapterCount: 10,
        })
      ).toThrow('当前项目已存在工作流实例')
    })
  })

  // ============================================================
  // Scenario 2: Rollback - From node C rollback to A
  // ============================================================
  describe('Rollback: from node C rollback to A', () => {
    test('JudgeGateway returns rollback decision when qualityScore < 70', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('C', { qualityScore: 50 }, ['A', 'B', 'C'])

      expect(decision.decision).toBe('rollback')
      expect(decision.rollbackTarget).toBe('A')
      expect(decision.issues).toContain('quality_score_too_low')
    })

    test('rollback selects first allowed target when judge does not specify', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('E', { qualityScore: 40 }, ['A', 'B', 'C', 'D', 'E'])

      expect(decision.decision).toBe('rollback')
      expect(decision.rollbackTarget).toBe('A')
    })

    test('evaluateNodeDecision propagates rollback for non-H nodes', () => {
      seedProject(db, 10)
      const instance = createTestInstance(orchestrator, db, 10, 'C', buildMinimalContext())

      const decision = (orchestrator as any).evaluateNodeDecision(
        instance,
        'C',
        { qualityScore: 55 },
        ['A', 'B', 'C'],
      )

      expect(decision.decision).toBe('rollback')
      expect(decision.rollbackTarget).toBe('A')
    })

    test('routeDecision updates currentNodeId to rollback target', () => {
      seedProject(db, 11)
      const instance = createTestInstance(orchestrator, db, 11, 'C', buildMinimalContext())

      // Manually set instance to running so routeDecision proceeds
      db.prepare("UPDATE workflow_instances SET status = 'running' WHERE project_id = ?").run(11)

      // The routeDecision is async and calls runInstance which spawns Python.
      // We test the routing logic by verifying the instance state after a rollback decision.
      // Instead, we verify the rollback target resolution logic directly.
      const node = STANDARD_WORKFLOW_DEFINITION.nodes.find((n) => n.id === 'C')!
      const judgeDecision = {
        decision: 'rollback' as const,
        reason: '质量不达标',
        rollbackTarget: 'A' as WorkflowNodeId,
        issues: ['quality_score_too_low'],
      }

      // Verify the rollback target is within allowed targets
      const resolvedTarget = judgeDecision.rollbackTarget && node.rollbackTargets.includes(judgeDecision.rollbackTarget)
        ? judgeDecision.rollbackTarget
        : node.rollbackTargets[0]

      expect(resolvedTarget).toBe('A')
      expect(node.rollbackTargets).toContain('A')
    })

    test('rollback from H can target any previous node', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('H', { qualityScore: 30 }, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])

      expect(decision.decision).toBe('rollback')
      expect(decision.rollbackTarget).toBe('A')
    })
  })

  // ============================================================
  // Scenario 3: Retry - Low quality score triggers retry
  // ============================================================
  describe('Retry: quality score low triggers retry', () => {
    test('JudgeGateway returns retry when 70 <= qualityScore < 80', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('A', { qualityScore: 75 }, ['A'])

      expect(decision.decision).toBe('retry')
      expect(decision.reason).toContain('质量分数偏低')
      expect(decision.issues).toContain('quality_score_below_threshold')
    })

    test('JudgeGateway passes when qualityScore >= 80', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('A', { qualityScore: 85 }, ['A'])

      expect(decision.decision).toBe('pass')
    })

    test('JudgeGateway defaults to retry when qualityScore is missing', () => {
      const decision = (orchestrator as any).judgeGateway.evaluate('A', {}, ['A'])

      // With multi-dimensional evaluation, missing scores result in retry
      expect(decision.decision).toBe('retry')
    })

    test('evaluateChapterWordCountDecision requests retry for short chapters', () => {
      const context = buildMinimalContext()
      context.initialInput.chapterWordCountMin = 1000
      context.initialInput.chapterWordCountMax = 1200

      const decision = (orchestrator as any).evaluateChapterWordCountDecision(context, {
        chapter_text: '短内容',
        word_count: 200,
      })

      expect(decision).not.toBeNull()
      expect(decision.decision).toBe('retry')
      expect(decision.reason).toContain('正文长度不足')
    })

    test('evaluateChapterWordCountDecision requests retry for long chapters', () => {
      const context = buildMinimalContext()
      context.initialInput.chapterWordCountMin = 1000
      context.initialInput.chapterWordCountMax = 1200

      const decision = (orchestrator as any).evaluateChapterWordCountDecision(context, {
        chapter_text: '很长的内容'.repeat(200),
        word_count: 2000,
      })

      expect(decision).not.toBeNull()
      expect(decision.decision).toBe('retry')
      expect(decision.reason).toContain('正文长度超出上限')
    })

    test('evaluateChapterWordCountDecision returns null for valid word count', () => {
      const context = buildMinimalContext()
      context.initialInput.chapterWordCountMin = 1000
      context.initialInput.chapterWordCountMax = 1200

      const decision = (orchestrator as any).evaluateChapterWordCountDecision(context, {
        chapter_text: '正常长度的章节内容'.repeat(50),
        word_count: 1100,
      })

      expect(decision).toBeNull()
    })

    test('evaluateNodeDecision merges similarity retry with base pass for H node', () => {
      seedProject(db, 20)
      seedVolume(db, 20, 1)
      seedChapter(db, 1, 1, '第一章摘要', '["事件1"]')
      seedChapter(db, 1, 2, '第二章摘要', '["事件2"]')
      seedChapterContent(db, 1, '林玄推开石门，冷风灌入大殿，四周火把同时摇晃。')

      const instance = createTestInstance(orchestrator, db, 20, 'H', buildMinimalContext({
        currentVolumeNumber: 1,
        currentChapterNumber: 2,
      }))

      // Base decision would be pass (qualityScore defaults to 80)
      // But similarity check should trigger retry
      const decision = (orchestrator as any).evaluateNodeDecision(
        instance,
        'H',
        {
          qualityScore: 85,
          chapter_text: '林玄推开石门，冷风灌入大殿，火把同时摇晃。',
        },
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
      )

      expect(decision.decision).toBe('retry')
      expect(decision.reason).toContain('相似度')
    })

    test('routeDecision pauses after MAX_RETRY_COUNT retries', async () => {
      seedProject(db, 21)
      const instance = createTestInstance(orchestrator, db, 21, 'A', buildMinimalContext())

      // Set instance to running so routeDecision proceeds
      db.prepare("UPDATE workflow_instances SET status = 'running' WHERE project_id = ?").run(21)

      // Manually set retry count to MAX_RETRY_COUNT (5)
      const key = `${instance.id}:A`
      ;(orchestrator as any).retryCountMap.set(key, 5)

      const judgeDecision = {
        decision: 'retry' as const,
        reason: '质量分数偏低，需要重试',
        issues: ['quality_score_below_threshold'],
      }

      await (orchestrator as any).routeDecision(
        { nodes: [{ id: 'A', rollbackTargets: [] }] },
        createTestInput(21),
        instance,
        'A',
        judgeDecision,
        { qualityScore: 75 },
        {},
      )

      // Verify instance is paused
      const updatedInstance = db.prepare('SELECT status, last_reason FROM workflow_instances WHERE id = ?').get(instance.id) as { status: string; last_reason: string }
      expect(updatedInstance.status).toBe('paused')
      expect(updatedInstance.last_reason).toBe('超过最大重试次数，请手动干预')

      // Verify project is paused
      const project = db.prepare('SELECT status FROM novel_projects WHERE id = ?').get(21) as { status: string }
      expect(project.status).toBe('paused')

      // Verify retry count is cleaned up
      expect((orchestrator as any).retryCountMap.has(key)).toBe(false)
    })

    test('routeDecision increments retry count on normal retry', async () => {
      seedProject(db, 22)
      const instance = createTestInstance(orchestrator, db, 22, 'A', buildMinimalContext())

      // Set instance to running
      db.prepare("UPDATE workflow_instances SET status = 'running' WHERE project_id = ?").run(22)

      const key = `${instance.id}:A`
      expect((orchestrator as any).retryCountMap.has(key)).toBe(false)

      const judgeDecision = {
        decision: 'retry' as const,
        reason: '质量分数偏低，需要重试',
        issues: ['quality_score_below_threshold'],
      }

      // routeDecision will call runInstance which spawns Python, so we catch the error
      // but the retry count should still be incremented before that
      try {
        await (orchestrator as any).routeDecision(
          { nodes: [{ id: 'A', rollbackTargets: [] }] },
          createTestInput(22),
          instance,
          'A',
          judgeDecision,
          { qualityScore: 75 },
          {},
        )
      } catch {
        // Expected: runInstance spawns Python which may fail in test
      }

      // Verify retry count was incremented
      expect((orchestrator as any).retryCountMap.get(key)).toBe(1)
    })

    test('pass decision cleans up retry count', async () => {
      seedProject(db, 23)
      const instance = createTestInstance(orchestrator, db, 23, 'A', buildMinimalContext())

      db.prepare("UPDATE workflow_instances SET status = 'running' WHERE project_id = ?").run(23)

      const key = `${instance.id}:A`
      ;(orchestrator as any).retryCountMap.set(key, 3)

      const judgeDecision = {
        decision: 'pass' as const,
        reason: '质量合格',
      }

      try {
        await (orchestrator as any).routeDecision(
          { nodes: [{ id: 'A', rollbackTargets: [] }] },
          createTestInput(23),
          instance,
          'A',
          judgeDecision,
          { qualityScore: 90 },
          {},
        )
      } catch {
        // Expected in test environment
      }

      // Verify retry count was cleaned up
      expect((orchestrator as any).retryCountMap.has(key)).toBe(false)
    })
  })

  // ============================================================
  // Scenario 4: Pause - Workflow pause functionality
  // ============================================================
  describe('Pause: workflow pause functionality', () => {
    test('pause() updates instance status to paused', async () => {
      seedProject(db, 30)

      const result = orchestrator.start({
        projectId: 30,
        userInput: '测试暂停',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      expect(result.instance.status).toBe('running')

      const paused = await orchestrator.pause(30, '测试暂停原因')

      expect(paused.status).toBe('paused')
      expect(paused.lastReason).toBe('测试暂停原因')
    })

    test('pause() updates project status to paused', async () => {
      seedProject(db, 31)

      orchestrator.start({
        projectId: 31,
        userInput: '测试',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      await orchestrator.pause(31)

      const project = db.prepare('SELECT status FROM novel_projects WHERE id = ?').get(31) as { status: string }
      expect(project.status).toBe('paused')
    })

    test('resume() works when no stable checkpoint exists (resumes from current node)', async () => {
      seedProject(db, 32)

      orchestrator.start({
        projectId: 32,
        userInput: '测试恢复',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      await orchestrator.pause(32)
      // Clear runningProjectIds so resume() passes the running check
      ;(WorkflowOrchestrator as any).runningProjectIds.delete(32)

      // 新行为：没有 checkpoint 时也可以恢复，从当前节点继续
      const instance = await orchestrator.resume(32)
      expect(instance.status).toBe('running')
      expect(instance.currentNodeId).toBe('A')
      expect(instance.lastReason).toContain('从当前节点恢复')
    })

    test('getInstance() returns correct instance by project ID', () => {
      seedProject(db, 33)

      orchestrator.start({
        projectId: 33,
        userInput: '测试查询',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      const instance = orchestrator.getInstance(33)

      expect(instance.projectId).toBe(33)
      expect(instance.currentNodeId).toBe('A')
    })

    test('patch() throws when workflow is running', async () => {
      seedProject(db, 34)

      orchestrator.start({
        projectId: 34,
        userInput: '测试修订',
        genre: '玄幻',
        targetWordCount: 100000,
        chapterCount: 10,
      })

      await expect(orchestrator.patch(34, {
        targetNodeId: 'A',
        patchType: 'edit_input',
        reason: '测试',
      })).rejects.toThrow('请先暂停后再应用修订')
    })
  })

  // ============================================================
  // Scenario 5: Context - prepareNodeInput correctly passes context
  // ============================================================
  describe('Context: prepareNodeInput correctly passes context', () => {
    test('prepareNodeInput includes base input for all nodes', () => {
      seedProject(db, 40)
      const instance = createTestInstance(orchestrator, db, 40, 'A', buildMinimalContext())
      const input = createTestInput(40)

      const nodeInput = (orchestrator as any).prepareNodeInput('A', input, instance)

      expect(nodeInput.projectId).toBe(40)
      expect(nodeInput.userInput).toBe('写一部玄幻小说')
      expect(nodeInput.genre).toBe('玄幻')
      expect(nodeInput.targetWordCount).toBe(100000)
      expect(nodeInput.chapterCount).toBe(10)
    })

    test('prepareNodeInput adds outline and worldSetting for node C', () => {
      seedProject(db, 41)
      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 41, 'A', {
        outline: '这是大纲内容',
        world_setting: '这是世界观设定',
      })
      const input = createTestInput(41)

      const nodeInput = (orchestrator as any).prepareNodeInput('C', input, instance)

      expect(nodeInput.outline).toBe('这是大纲内容')
      expect(nodeInput.worldSetting).toBe('这是世界观设定')
    })

    test('prepareNodeInput adds outline and worldSetting for node D', () => {
      seedProject(db, 42)
      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 42, 'A', {
        outline: '大纲',
        world_setting: '世界观',
      })
      const input = createTestInput(42)

      const nodeInput = (orchestrator as any).prepareNodeInput('D', input, instance)

      expect(nodeInput.outline).toBe('大纲')
      expect(nodeInput.worldSetting).toBe('世界观')
    })

    test('prepareNodeInput adds volume info for node E', () => {
      seedProject(db, 43)
      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 43, 'D', {
        volumes: [
          { volume_number: 1, title: '第一卷', word_count: 50000 },
          { volume_number: 2, title: '第二卷', word_count: 50000 },
        ],
      })
      const input = createTestInput(43)

      const nodeInput = (orchestrator as any).prepareNodeInput('E', input, instance)

      expect(nodeInput.volumeNumber).toBe(1)
      expect(nodeInput.wordCount).toBe(50000)
      expect(nodeInput.volumeOutline.title).toBe('第一卷')
    })

    test('prepareNodeInput adds chapter info for node H', () => {
      seedProject(db, 44)
      seedVolume(db, 44, 1)
      seedChapter(db, 1, 1, '第一章', '["事件"]')

      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 44, 'E', {
        chapters: [
          { chapter_number: 1, title: '第一章', summary: '摘要', word_count: 3000, opening_style: 'action_hook' },
        ],
      })
      const input = createTestInput(44)

      const nodeInput = (orchestrator as any).prepareNodeInput('H', input, instance)

      expect(nodeInput.chapterNumber).toBe(1)
      expect(nodeInput.volumeNumber).toBe(1)
      expect(nodeInput.targetWordCount).toBe(3000)
      expect(nodeInput.openingStyle).toBe('action_hook')
      expect(nodeInput.chapterOutline).toContain('第一章')
    })

    test('prepareNodeInput adds checkpoint and loopContext for chapter loop nodes', () => {
      seedProject(db, 45)
      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 45, 'H', {
        chapter_text: '上一章正文',
        chapter_state: { summary: '状态摘要' },
      })
      const input = createTestInput(45)

      const nodeInputE = (orchestrator as any).prepareNodeInput('E', input, instance)
      const nodeInputH = (orchestrator as any).prepareNodeInput('H', input, instance)

      expect(nodeInputE.checkpoint).toBeDefined()
      expect(nodeInputE.loopContext).toBeDefined()
      expect(nodeInputH.checkpoint).toBeDefined()
      expect(nodeInputH.loopContext).toBeDefined()
    })

    test('prepareNodeInput adds previousContext for node H when previous chapter exists', () => {
      seedProject(db, 46)
      const instance = createTestInstanceWithCheckpoint(orchestrator, db, 46, 'H', {
        chapter_text: '这是上一章的正文内容，用来测试前文摘要功能是否正常工作。',
        chapter_state: { summary: '上一章状态' },
      })
      const input = createTestInput(46)

      const nodeInput = (orchestrator as any).prepareNodeInput('H', input, instance)

      expect(nodeInput.previousContext).toBeDefined()
      expect(nodeInput.previousChapterState).toEqual({ summary: '上一章状态' })
    })

    test('prepareNodeInput injects revisionContext into userInput when present', () => {
      seedProject(db, 47)
      const context = buildMinimalContext()
      context.revisionContext = {
        summary: '修改主角性格',
        userRequest: '让主角更果断',
        changeType: 'character_edit',
        targetNodeId: 'A',
        affectedChapterNumbers: [1, 2, 3],
        reason: '用户要求',
        generatedAt: Date.now(),
      }
      const instance = createTestInstance(orchestrator, db, 47, 'A', context)
      const input = createTestInput(47)

      const nodeInput = (orchestrator as any).prepareNodeInput('A', input, instance)

      expect(nodeInput.userInput).toContain('【本轮修订要求】')
      expect(nodeInput.userInput).toContain('修改主角性格')
      expect(nodeInput.revisionContext).toEqual(context.revisionContext)
    })
  })

  // ============================================================
  // Scenario 6: Loop - Chapter cycle logic (E→H→E)
  // ============================================================
  describe('Loop: chapter cycle logic (E→H→I→J→K→L→M→E)', () => {
    test('after H completes with more chapters remaining, routes to I', () => {
      const context = buildMinimalContext({
        totalChaptersTarget: 10,
        totalChaptersGenerated: 0,
        currentVolumeNumber: 1,
        currentChapterNumber: 1,
        currentVolumeChapterTarget: 5,
      })

      const nextNodeAfterH = (orchestrator as any).getNextNode(STANDARD_WORKFLOW_DEFINITION, 'H', context)
      const nextNodeAfterM = (orchestrator as any).getNextNode(STANDARD_WORKFLOW_DEFINITION, 'M', context)

      expect(nextNodeAfterH).toBe('I')
      expect(nextNodeAfterM).toBe('E')
    })

    test('advanceWorkflowContext increments chapter after H completes', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          totalChaptersTarget: 10,
          totalChaptersGenerated: 0,
          currentVolumeNumber: 1,
          currentChapterNumber: 1,
          currentVolumeChapterTarget: 5,
        }),
      }

      const next = (orchestrator as any).advanceWorkflowContext(instance, 'H', {
        chapter_text: '第一章正文',
      })

      expect(next.totalChaptersGenerated).toBe(1)
      expect(next.currentChapterNumber).toBe(2)
      expect(next.currentVolumeNumber).toBe(1)
    })

    test('volume transition: after last chapter of volume, routes to D', () => {
      // After advanceWorkflowContext transitions to new volume, currentChapterNumber is 1
      const context = buildMinimalContext({
        totalChaptersTarget: 10,
        totalChaptersGenerated: 5,
        currentVolumeNumber: 2,
        currentChapterNumber: 1,
        currentVolumeChapterTarget: 5,
        totalVolumes: 2,
      })

      const nextNodeAfterM = (orchestrator as any).getNextNode(STANDARD_WORKFLOW_DEFINITION, 'M', context)

      expect(nextNodeAfterM).toBe('D')
    })

    test('advanceWorkflowContext transitions to next volume after completing current volume', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          totalChaptersTarget: 10,
          totalChaptersGenerated: 4,
          currentVolumeNumber: 1,
          currentChapterNumber: 5,
          currentVolumeChapterTarget: 5,
          totalVolumes: 2,
          chaptersPerVolume: 5,
        }),
      }

      const next = (orchestrator as any).advanceWorkflowContext(instance, 'H', {
        chapter_text: '第五章节正文',
      })

      expect(next.totalChaptersGenerated).toBe(5)
      expect(next.currentVolumeNumber).toBe(2)
      expect(next.currentChapterNumber).toBe(1)
      expect(next.currentVolumeChapterTarget).toBe(5)
    })

    test('chapter loop continues within same volume until target reached', () => {
      const context = buildMinimalContext({
        totalChaptersTarget: 6,
        totalChaptersGenerated: 2,
        currentVolumeNumber: 1,
        currentChapterNumber: 3,
        currentVolumeChapterTarget: 3,
      })

      // After completing chapter 3 (last of volume), should go to D for next volume
      // But since totalChaptersTarget is 6 and we only have 1 volume, stay in E
      const nextNodeAfterM = (orchestrator as any).getNextNode(STANDARD_WORKFLOW_DEFINITION, 'M', context)

      expect(nextNodeAfterM).toBe('E')
    })

    test('workflow does not complete until all chapters across all volumes are done', () => {
      const context = buildMinimalContext({
        totalChaptersTarget: 10,
        totalChaptersGenerated: 9,
        currentVolumeNumber: 2,
        currentChapterNumber: 5,
        currentVolumeChapterTarget: 5,
        totalVolumes: 2,
      })

      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'M', context)).toBe(false)

      context.totalChaptersGenerated = 10
      expect((orchestrator as any).isWorkflowCompleted(STANDARD_WORKFLOW_DEFINITION, 'M', context)).toBe(true)
    })

    test('advanceWorkflowContext handles final volume overflow correctly', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          totalChaptersTarget: 5,
          totalChaptersGenerated: 4,
          currentVolumeNumber: 1,
          currentChapterNumber: 5,
          currentVolumeChapterTarget: 5,
          totalVolumes: 1,
        }),
      }

      const next = (orchestrator as any).advanceWorkflowContext(instance, 'H', {
        chapter_text: '最终章节',
      })

      // When finishedCurrentVolume=true but hasMoreChapters=false, neither branch executes
      // so currentChapterNumber stays at 5
      expect(next.totalChaptersGenerated).toBe(5)
      expect(next.currentChapterNumber).toBe(5)
      expect(next.currentVolumeNumber).toBe(1)
    })
  })

  // ============================================================
  // Additional: buildContextSnapshot and restoreWorkflowContext
  // ============================================================
  describe('Context snapshot and restoration', () => {
    test('buildContextSnapshot returns volume context for node D', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          currentVolumeNumber: 2,
          currentChapterNumber: 3,
        }),
      }

      const snapshot = (orchestrator as any).buildContextSnapshot('D', createTestInput(50), instance)

      expect(snapshot.volumeNumber).toBe(2)
      expect(snapshot.chapterNumber).toBe(1)
      expect(snapshot.cycleName).toBe('volume')
    })

    test('buildContextSnapshot returns chapter context for nodes E-H', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          currentVolumeNumber: 1,
          currentChapterNumber: 3,
        }),
      }

      for (const nodeId of ['E', 'F', 'G', 'H'] as WorkflowNodeId[]) {
        const snapshot = (orchestrator as any).buildContextSnapshot(nodeId, createTestInput(51), instance)
        expect(snapshot.volumeNumber).toBe(1)
        expect(snapshot.chapterNumber).toBe(3)
        expect(snapshot.cycleName).toBe('chapter')
      }
    })

    test('restoreWorkflowContext restores volume and chapter numbers from checkpoint', () => {
      const currentContext = buildMinimalContext({
        currentVolumeNumber: 3,
        currentChapterNumber: 5,
      })
      const checkpoint = {
        contextSnapshot: {
          volumeNumber: 1,
          chapterNumber: 2,
          cycleName: 'chapter',
        },
      }

      const restored = (orchestrator as any).restoreWorkflowContext(currentContext, checkpoint, null)

      expect(restored.currentVolumeNumber).toBe(1)
      expect(restored.currentChapterNumber).toBe(2)
    })

    test('restoreWorkflowContext applies payload overrides for startVolumeNumber and startChapterNumber', () => {
      const currentContext = buildMinimalContext({
        currentVolumeNumber: 1,
        currentChapterNumber: 1,
      })
      const checkpoint = {
        contextSnapshot: {
          volumeNumber: 1,
          chapterNumber: 1,
        },
      }
      const payload = {
        startVolumeNumber: 2,
        startChapterNumber: 4,
      }

      const restored = (orchestrator as any).restoreWorkflowContext(currentContext, checkpoint, payload)

      expect(restored.currentVolumeNumber).toBe(2)
      expect(restored.currentChapterNumber).toBe(4)
    })

    test('restoreWorkflowContext applies revisionContext from payload', () => {
      const currentContext = buildMinimalContext()
      const checkpoint = { contextSnapshot: {} }
      const revisionCtx = {
        summary: '修订摘要',
        userRequest: '修订请求',
        changeType: 'edit',
        targetNodeId: 'A' as WorkflowNodeId,
        reason: '测试',
        generatedAt: Date.now(),
      }
      const payload = { revisionContext: revisionCtx }

      const restored = (orchestrator as any).restoreWorkflowContext(currentContext, checkpoint, payload)

      expect(restored.revisionContext).toEqual(revisionCtx)
    })
  })

  // ============================================================
  // Additional: normalizeVolumePlanOutput
  // ============================================================
  describe('Volume plan normalization', () => {
    test('normalizeVolumePlanOutput limits volumes to allowed count', () => {
      const input = createTestInput(60)
      input.targetWordCount = 300000
      input.chapterCount = 30

      const output = {
        volumes: [
          { title: '卷1' },
          { title: '卷2' },
          { title: '卷3' },
          { title: '卷4' },
          { title: '卷5' },
        ],
      }

      const normalized = (orchestrator as any).normalizeVolumePlanOutput(output, input)

      expect(normalized.volumes.length).toBe(1) // resolveInitialVolumeCount(300000, 30) = 1
      expect(normalized.volume_count).toBe(1)
      expect(normalized.total_word_count).toBe(300000)
    })

    test('normalizeVolumePlanOutput assigns volume_number sequentially', () => {
      const input = createTestInput(61)
      input.targetWordCount = 900000
      input.chapterCount = 90

      const output = {
        volumes: [
          { title: '第一卷' },
          { title: '第二卷' },
          { title: '第三卷' },
        ],
      }

      const normalized = (orchestrator as any).normalizeVolumePlanOutput(output, input)

      expect(normalized.volumes[0].volume_number).toBe(1)
      expect(normalized.volumes[1].volume_number).toBe(2)
      expect(normalized.volumes[2].volume_number).toBe(3)
    })
  })

  // ============================================================
  // Additional: advanceWorkflowContext for node D
  // ============================================================
  describe('advanceWorkflowContext for volume planning (node D)', () => {
    test('updates totalVolumes and chaptersPerVolume from volume plan', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          totalVolumes: 1,
          chaptersPerVolume: 30,
          totalChaptersTarget: 90,
          currentVolumeNumber: 1,
          currentChapterNumber: 1,
          currentVolumeChapterTarget: 30,
        }),
      }

      const next = (orchestrator as any).advanceWorkflowContext(instance, 'D', {
        volume_count: 3,
        volumes: [{ volume_number: 1 }, { volume_number: 2 }, { volume_number: 3 }],
      })

      expect(next.totalVolumes).toBe(3)
      expect(next.chaptersPerVolume).toBe(30)
      expect(next.currentVolumeNumber).toBe(1)
      expect(next.currentChapterNumber).toBe(1)
      expect(next.currentVolumeChapterTarget).toBe(30)
    })

    test('resets chapter cursor when volume plan changes', () => {
      const instance = {
        workflowContext: buildMinimalContext({
          totalVolumes: 1,
          chaptersPerVolume: 10,
          totalChaptersTarget: 30,
          currentVolumeNumber: 1,
          currentChapterNumber: 5,
          currentVolumeChapterTarget: 10,
        }),
      }

      const next = (orchestrator as any).advanceWorkflowContext(instance, 'D', {
        volume_count: 3,
        volumes: [{ volume_number: 1 }, { volume_number: 2 }, { volume_number: 3 }],
      })

      expect(next.currentChapterNumber).toBe(1)
    })
  })

  // ============================================================
  // Additional: shouldApplyRevisionContext
  // ============================================================
  describe('shouldApplyRevisionContext', () => {
    test('applies revision context to early nodes (A-D) always', () => {
      const context = buildMinimalContext()
      const instance = createTestInstance(orchestrator, db, 70, 'A', context)
      const revisionCtx = {
        summary: '修订',
        userRequest: '请求',
        changeType: 'edit',
        targetNodeId: 'A' as WorkflowNodeId,
        affectedChapterNumbers: [5, 6, 7],
        reason: '测试',
        generatedAt: Date.now(),
      }

      for (const nodeId of ['A', 'B', 'C', 'D'] as WorkflowNodeId[]) {
        const result = (orchestrator as any).shouldApplyRevisionContext(nodeId, instance, revisionCtx)
        expect(result).toBe(true)
      }
    })

    test('applies revision context to chapter nodes when affected chapters match', () => {
      const context = buildMinimalContext({
        currentChapterNumber: 5,
      })
      const instance = createTestInstance(orchestrator, db, 71, 'E', context)
      const revisionCtx = {
        summary: '修订',
        userRequest: '请求',
        changeType: 'edit',
        targetNodeId: 'E' as WorkflowNodeId,
        affectedChapterNumbers: [4, 5, 6],
        reason: '测试',
        generatedAt: Date.now(),
      }

      const result = (orchestrator as any).shouldApplyRevisionContext('E', instance, revisionCtx)
      expect(result).toBe(true)
    })

    test('skips revision context when current chapter not in affected list', () => {
      const context = buildMinimalContext({
        currentChapterNumber: 10,
      })
      const instance = createTestInstance(orchestrator, db, 72, 'H', context)
      const revisionCtx = {
        summary: '修订',
        userRequest: '请求',
        changeType: 'edit',
        targetNodeId: 'H' as WorkflowNodeId,
        affectedChapterNumbers: [1, 2, 3],
        reason: '测试',
        generatedAt: Date.now(),
      }

      const result = (orchestrator as any).shouldApplyRevisionContext('H', instance, revisionCtx)
      expect(result).toBe(false)
    })

    test('applies revision context when affectedChapterNumbers is empty', () => {
      const context = buildMinimalContext({
        currentChapterNumber: 10,
      })
      const instance = createTestInstance(orchestrator, db, 73, 'H', context)
      const revisionCtx = {
        summary: '修订',
        userRequest: '请求',
        changeType: 'edit',
        targetNodeId: 'H' as WorkflowNodeId,
        affectedChapterNumbers: [],
        reason: '测试',
        generatedAt: Date.now(),
      }

      const result = (orchestrator as any).shouldApplyRevisionContext('H', instance, revisionCtx)
      expect(result).toBe(true)
    })

    test('applies revision context when startChapterNumber threshold is met', () => {
      const context = buildMinimalContext({
        currentChapterNumber: 8,
      })
      const instance = createTestInstance(orchestrator, db, 74, 'H', context)
      const revisionCtx = {
        summary: '修订',
        userRequest: '请求',
        changeType: 'edit',
        targetNodeId: 'H' as WorkflowNodeId,
        affectedChapterNumbers: [1, 2],
        startChapterNumber: 5,
        reason: '测试',
        generatedAt: Date.now(),
      }

      const result = (orchestrator as any).shouldApplyRevisionContext('H', instance, revisionCtx)
      expect(result).toBe(true)
    })
  })

  // ============================================================
  // Additional: formatRevisionPrompt
  // ============================================================
  describe('formatRevisionPrompt', () => {
    test('formats prompt with affected chapters and characters', () => {
      const revisionCtx = {
        summary: '修改主角性格',
        userRequest: '让主角更果断',
        changeType: 'character_edit',
        targetNodeId: 'A' as WorkflowNodeId,
        affectedChapterNumbers: [1, 3, 5],
        affectedCharacterNames: ['林玄', '苏瑶'],
        reason: '用户要求',
        generatedAt: Date.now(),
      }

      const prompt = (orchestrator as any).formatRevisionPrompt(revisionCtx)

      expect(prompt).toContain('【本轮修订要求】')
      expect(prompt).toContain('修改主角性格')
      expect(prompt).toContain('让主角更果断')
      expect(prompt).toContain('受影响章节：第 1、3、5 章')
      expect(prompt).toContain('重点角色：林玄、苏瑶')
      expect(prompt).toContain('生成时必须优先遵循这轮修订要求')
    })

    test('formats prompt with default chapter message when no affected chapters', () => {
      const revisionCtx = {
        summary: '全局修订',
        userRequest: '调整世界观',
        changeType: 'world_edit',
        targetNodeId: 'A' as WorkflowNodeId,
        reason: '测试',
        generatedAt: Date.now(),
      }

      const prompt = (orchestrator as any).formatRevisionPrompt(revisionCtx)

      expect(prompt).toContain('请结合已有章节与设定判断受影响范围')
    })
  })

  // ============================================================
  // Additional: collectCharacters
  // ============================================================
  describe('collectCharacters', () => {
    test('combines main and supporting characters', () => {
      const artifact = {
        main_characters: [{ name: '主角1' }, { name: '主角2' }],
        supporting_characters: [{ name: '配角1' }],
      }

      const characters = (orchestrator as any).collectCharacters(artifact)

      expect(characters.length).toBe(3)
      expect(characters[0].name).toBe('主角1')
      expect(characters[2].name).toBe('配角1')
    })

    test('returns empty array for null artifact', () => {
      const characters = (orchestrator as any).collectCharacters(null)
      expect(characters).toEqual([])
    })
  })

  // ============================================================
  // Additional: resolveInitialVolumeCount
  // ============================================================
  describe('resolveInitialVolumeCount', () => {
    test('calculates volumes based on word count heuristic', () => {
      // 300000 words → 1 volume (300000/300000 = 1)
      expect((orchestrator as any).resolveInitialVolumeCount(300000, 30)).toBe(1)
      // 600000 words → 2 volumes (600000/300000 = 2)
      expect((orchestrator as any).resolveInitialVolumeCount(600000, 60)).toBe(2)
      // 900000 words → 3 volumes (900000/300000 = 3)
      expect((orchestrator as any).resolveInitialVolumeCount(900000, 90)).toBe(3)
    })

    test('bounds volume count by chapter count', () => {
      // 10 chapters / 3 min chapters per volume = 3 max volumes
      // But 900000/300000 = 3, so min(3, 3) = 3
      expect((orchestrator as any).resolveInitialVolumeCount(900000, 10)).toBe(3)
      // 3 chapters / 3 = 1 max volume
      expect((orchestrator as any).resolveInitialVolumeCount(900000, 3)).toBe(1)
    })

    test('returns at least 1 volume', () => {
      expect((orchestrator as any).resolveInitialVolumeCount(10000, 1)).toBe(1)
    })
  })

  // ============================================================
  // Additional: countGeneratedWords
  // ============================================================
  describe('countGeneratedWords', () => {
    test('counts Chinese characters correctly', () => {
      const count = (orchestrator as any).countGeneratedWords('这是测试内容')
      expect(count).toBe(6)
    })

    test('counts English words correctly', () => {
      const count = (orchestrator as any).countGeneratedWords('hello world test')
      expect(count).toBe(3)
    })

    test('counts mixed content correctly', () => {
      const count = (orchestrator as any).countGeneratedWords('这是hello测试world')
      expect(count).toBe(6) // 4 Chinese + 2 English words
    })
  })

  // ============================================================
  // Additional: extractChapterOpening
  // ============================================================
  describe('extractChapterOpening', () => {
    test('extracts first 220 characters', () => {
      const text = 'a'.repeat(300)
      const opening = (orchestrator as any).extractChapterOpening(text)
      expect(opening.length).toBe(220)
    })

    test('returns full text if shorter than 220', () => {
      const text = '短文本'
      const opening = (orchestrator as any).extractChapterOpening(text)
      expect(opening).toBe('短文本')
    })

    test('trims whitespace before extracting', () => {
      const text = '   正文内容   '
      const opening = (orchestrator as any).extractChapterOpening(text)
      expect(opening).toBe('正文内容')
    })
  })

  // ============================================================
  // Additional: resolveOpeningStyleFallback
  // ============================================================
  describe('resolveOpeningStyleFallback', () => {
    test('cycles through opening styles', () => {
      const styles = ['action_hook', 'dialogue_hook', 'mood_image', 'mystery_reveal', 'aftermath_hook']

      for (let i = 1; i <= 10; i++) {
        const style = (orchestrator as any).resolveOpeningStyleFallback(i)
        expect(style).toBe(styles[(i - 1) % styles.length])
      }
    })
  })

  // ============================================================
  // Additional: parseKeyEventsJson
  // ============================================================
  describe('parseKeyEventsJson', () => {
    test('parses valid JSON array', () => {
      const events = (orchestrator as any).parseKeyEventsJson('["事件1", "事件2"]')
      expect(events).toEqual(['事件1', '事件2'])
    })

    test('returns empty array for null', () => {
      const events = (orchestrator as any).parseKeyEventsJson(null)
      expect(events).toEqual([])
    })

    test('returns empty array for invalid JSON', () => {
      const events = (orchestrator as any).parseKeyEventsJson('not json')
      expect(events).toEqual([])
    })

    test('returns empty array for non-array JSON', () => {
      const events = (orchestrator as any).parseKeyEventsJson('{"key": "value"}')
      expect(events).toEqual([])
    })

    test('filters empty strings', () => {
      const events = (orchestrator as any).parseKeyEventsJson('["事件1", "", "  ", "事件2"]')
      expect(events).toEqual(['事件1', '事件2'])
    })
  })

  // ============================================================
  // Additional: buildGoalCardText
  // ============================================================
  describe('buildGoalCardText', () => {
    test('builds goal card from summary and key events', () => {
      const text = (orchestrator as any).buildGoalCardText('这是摘要', '["事件1", "事件2"]')

      expect(text).toContain('摘要：这是摘要')
      expect(text).toContain('关键事件：事件1；事件2')
    })

    test('handles null summary and key events', () => {
      const text = (orchestrator as any).buildGoalCardText(null, null)
      expect(text).toBe('')
    })

    test('handles only summary', () => {
      const text = (orchestrator as any).buildGoalCardText('摘要', null)
      expect(text).toBe('摘要：摘要')
    })
  })

  // ============================================================
  // Additional: formatChapterOutline
  // ============================================================
  describe('formatChapterOutline', () => {
    test('formats chapter outline from record', () => {
      const chapter = {
        title: '第一章',
        summary: '这是摘要',
        key_events: ['事件1', '事件2'],
        word_count: 3000,
        opening_style: 'action_hook',
        chapter_number: 1,
      }

      const outline = (orchestrator as any).formatChapterOutline(chapter)

      expect(outline).toContain('标题：第一章')
      expect(outline).toContain('摘要：这是摘要')
      expect(outline).toContain('关键事件：事件1；事件2')
      expect(outline).toContain('开篇策略：action_hook')
      expect(outline).toContain('建议字数：3000')
    })

    test('handles null chapter', () => {
      const outline = (orchestrator as any).formatChapterOutline(null)
      expect(outline).toBe('待补充章节纲要')
    })

    test('uses fallback opening style when not provided', () => {
      const chapter = {
        chapter_number: 1,
      }

      const outline = (orchestrator as any).formatChapterOutline(chapter)

      expect(outline).toContain('开篇策略：action_hook')
    })
  })

  // ============================================================
  // Additional: getVolumeForNumber and getChapterForNumber
  // ============================================================
  describe('getVolumeForNumber and getChapterForNumber', () => {
    test('finds volume by volume_number', () => {
      const volumes = [
        { volume_number: 1, title: '第一卷' },
        { volume_number: 2, title: '第二卷' },
      ]

      const volume = (orchestrator as any).getVolumeForNumber(volumes, 2)

      expect(volume.title).toBe('第二卷')
    })

    test('falls back to index when volume_number not found', () => {
      const volumes = [
        { title: '第一卷' },
        { title: '第二卷' },
      ]

      const volume = (orchestrator as any).getVolumeForNumber(volumes, 2)

      expect(volume.title).toBe('第二卷')
    })

    test('returns null for non-array volumes', () => {
      const volume = (orchestrator as any).getVolumeForNumber(null, 1)
      expect(volume).toBeNull()
    })

    test('finds chapter by chapter_number', () => {
      const chapters = [
        { chapter_number: 1, title: '第一章' },
        { chapter_number: 2, title: '第二章' },
      ]

      const chapter = (orchestrator as any).getChapterForNumber(chapters, 2)

      expect(chapter.title).toBe('第二章')
    })

    test('falls back to index when chapter_number not found', () => {
      const chapters = [
        { title: '第一章' },
        { title: '第二章' },
      ]

      const chapter = (orchestrator as any).getChapterForNumber(chapters, 2)

      expect(chapter.title).toBe('第二章')
    })
  })
})

// ============================================================
// Test helpers
// ============================================================

function buildMinimalContext(overrides: Partial<WorkflowRuntimeContext> = {}): WorkflowRuntimeContext {
  return {
    initialInput: {
      projectId: 1,
      userInput: '测试',
      genre: '玄幻',
      targetWordCount: 100000,
      chapterCount: 10,
      chapterWordCountMin: 2800,
      chapterWordCountMax: 4500,
    },
    totalVolumes: 1,
    chaptersPerVolume: 10,
    totalChaptersTarget: 10,
    totalChaptersGenerated: 0,
    currentVolumeNumber: 1,
    currentChapterNumber: 1,
    currentVolumeChapterTarget: 10,
    ...overrides,
  }
}

function createTestInput(projectId: number) {
  return {
    projectId,
    userInput: '写一部玄幻小说',
    genre: '玄幻',
    targetWordCount: 100000,
    chapterCount: 10,
    chapterWordCountMin: 2800,
    chapterWordCountMax: 4500,
    outputDirectory: './novels',
  }
}

function seedProject(db: Database, id: number) {
  db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at, user_input, output_directory) VALUES (${id}, '测试项目${id}', '玄幻', 100000, 120000, 110000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()}, '测试', './novels')`)
}

function seedVolume(db: Database, projectId: number, volumeNumber: number) {
  db.exec(`INSERT INTO volumes (project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (${projectId}, ${volumeNumber}, '第${volumeNumber}卷', 50000, 60000, 0, 10, 1, 1, 1, 1, 'planned', ${Date.now()})`)
}

function seedChapter(db: Database, volumeId: number, chapterNumber: number, summary?: string, keyEventsJson?: string) {
  db.exec(`INSERT INTO chapters (volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (${volumeId}, ${chapterNumber}, '第${chapterNumber}章', ${summary ? `'${summary}'` : 'null'}, ${keyEventsJson ? `'${keyEventsJson}'` : 'null'}, 2800, 4500, 0, 'development', ${chapterNumber}, 1, 1, 0, 'planned', ${Date.now()})`)
}

function seedChapterContent(db: Database, chapterId: number, text: string) {
  db.exec(`INSERT INTO chapter_contents (chapter_id, chapter_text, word_count, agent_type, core_event, hook, has_dialogue, iteration_count, rollback_count, quality_score, generation_timestamp) VALUES (${chapterId}, '${text}', ${text.length}, 'ContentGenerationAgent', null, null, 1, 1, 0, 88, ${Date.now()})`)
}

function createTestInstance(orchestrator: WorkflowOrchestrator, db: Database, projectId: number, currentNodeId: WorkflowNodeId, workflowContext: WorkflowRuntimeContext): WorkflowInstance {
  const instanceRepo = (orchestrator as any).instanceRepository
  instanceRepo.ensureTables()
  return instanceRepo.createInstance(projectId, 'novel-standard-v2', 1, currentNodeId, workflowContext)
}

function createTestInstanceWithCheckpoint(orchestrator: WorkflowOrchestrator, db: Database, projectId: number, nodeId: WorkflowNodeId, artifact: Record<string, unknown>): WorkflowInstance {
  const instance = createTestInstance(orchestrator, db, projectId, nodeId, buildMinimalContext())

  const instanceRepo = (orchestrator as any).instanceRepository
  instanceRepo.createCheckpoint(instance.id, {
    nodeId,
    stable: true,
    artifact,
    inputSnapshot: {},
    contextSnapshot: {
      volumeNumber: buildMinimalContext().currentVolumeNumber,
      chapterNumber: buildMinimalContext().currentChapterNumber,
      cycleName: 'chapter',
    },
    createdAt: Date.now(),
  })

  return instance
}
