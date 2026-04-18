import { beforeEach, describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import type { Server } from 'socket.io'
import initializeDatabase from '../../src/database'
import { WorkflowOrchestrator } from '../../src/workflow/WorkflowOrchestrator'

describe('WorkflowOrchestrator workflow context', () => {
  let db: Database
  let orchestrator: WorkflowOrchestrator

  beforeEach(() => {
    db = initializeDatabase(':memory:')
    const io = {
      to: () => ({
        emit: () => undefined,
      }),
    } as unknown as Server
    orchestrator = new WorkflowOrchestrator(db, io)
  })

  test('keeps current volume stable after volume planning and updates planned totals', () => {
    const next = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: {
          totalVolumes: 1,
          chaptersPerVolume: 30,
          totalChaptersTarget: 90,
          totalChaptersGenerated: 0,
          currentVolumeNumber: 1,
          currentChapterNumber: 1,
          currentVolumeChapterTarget: 30,
        },
      },
      'D',
      {
        volume_count: 3,
        volumes: [{ volume_number: 1 }, { volume_number: 2 }, { volume_number: 3 }],
      },
    )

    expect(next.currentVolumeNumber).toBe(1)
    expect(next.currentChapterNumber).toBe(1)
    expect(next.totalVolumes).toBe(3)
    expect(next.chaptersPerVolume).toBe(30)
  })

  test('uses a single volume for short projects instead of splitting every chapter into a volume', () => {
    const result = orchestrator.start({
      projectId: 1,
      userInput: '测试短篇',
      genre: '悬疑',
      targetWordCount: 2400,
      chapterCount: 3,
      chapterWordCountMin: 1000,
      chapterWordCountMax: 1200,
    })

    expect(result.instance.workflowContext.totalVolumes).toBe(1)
    expect(result.instance.workflowContext.chaptersPerVolume).toBe(3)
    expect(result.instance.workflowContext.currentVolumeChapterTarget).toBe(3)
  })

  test('updates chapter target after chapter planning without resetting current chapter cursor', () => {
    const next = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: {
          totalVolumes: 3,
          chaptersPerVolume: 30,
          totalChaptersTarget: 90,
          totalChaptersGenerated: 0,
          currentVolumeNumber: 1,
          currentChapterNumber: 4,
          currentVolumeChapterTarget: 30,
        },
      },
      'E',
      {
        chapter_count: 24,
      },
    )

    expect(next.currentVolumeNumber).toBe(1)
    expect(next.currentChapterNumber).toBe(4)
    expect(next.currentVolumeChapterTarget).toBe(24)
  })

  test('keeps next chapter cursor after finishing a chapter and re-entering E in the same volume', () => {
    const afterChapterOne = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: {
          totalVolumes: 1,
          chaptersPerVolume: 3,
          totalChaptersTarget: 3,
          totalChaptersGenerated: 0,
          currentVolumeNumber: 1,
          currentChapterNumber: 1,
          currentVolumeChapterTarget: 3,
        },
      },
      'H',
      {
        chapter_text: '第一章正文',
      },
    )

    const replanned = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: afterChapterOne,
      },
      'E',
      {
        chapter_count: 3,
      },
    )

    expect(afterChapterOne.currentChapterNumber).toBe(2)
    expect(replanned.currentChapterNumber).toBe(2)
    expect(replanned.currentVolumeChapterTarget).toBe(3)
  })

  test('advances chapter number within the same volume', () => {
    const next = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: {
          totalVolumes: 3,
          chaptersPerVolume: 30,
          totalChaptersTarget: 90,
          totalChaptersGenerated: 10,
          currentVolumeNumber: 1,
          currentChapterNumber: 5,
          currentVolumeChapterTarget: 24,
        },
      },
      'H',
      {
        chapter_text: '正文',
      },
    )

    expect(next.totalChaptersGenerated).toBe(11)
    expect(next.currentVolumeNumber).toBe(1)
    expect(next.currentChapterNumber).toBe(6)
  })

  test('moves to next volume after completing current volume target', () => {
    const next = (orchestrator as any).advanceWorkflowContext(
      {
        workflowContext: {
          totalVolumes: 3,
          chaptersPerVolume: 30,
          totalChaptersTarget: 90,
          totalChaptersGenerated: 23,
          currentVolumeNumber: 1,
          currentChapterNumber: 24,
          currentVolumeChapterTarget: 24,
        },
      },
      'H',
      {
        chapter_text: '正文',
      },
    )

    expect(next.totalChaptersGenerated).toBe(24)
    expect(next.currentVolumeNumber).toBe(2)
    expect(next.currentChapterNumber).toBe(1)
    expect(next.currentVolumeChapterTarget).toBe(30)
  })

  test('does not route back to volume planning when staying in the same final volume', () => {
    const nextNodeAfterH = (orchestrator as any).getNextNode({}, 'H', {
      totalChaptersGenerated: 2,
      totalChaptersTarget: 3,
      currentVolumeNumber: 1,
      currentChapterNumber: 2,
      currentVolumeChapterTarget: 2,
    })
    const nextNodeAfterM = (orchestrator as any).getNextNode({}, 'M', {
      totalChaptersGenerated: 2,
      totalChaptersTarget: 3,
      currentVolumeNumber: 1,
      currentChapterNumber: 2,
      currentVolumeChapterTarget: 2,
    })

    expect(nextNodeAfterH).toBe('I')
    expect(nextNodeAfterM).toBe('E')
  })

  test('routes to volume planning only when a new volume starts', () => {
    const nextNodeForVolumeTransitionAfterM = (orchestrator as any).getNextNode({}, 'M', {
      totalChaptersGenerated: 24,
      totalChaptersTarget: 90,
      currentVolumeNumber: 2,
      currentChapterNumber: 1,
      currentVolumeChapterTarget: 30,
    })
    const nextNodeForChapterLoopAfterM = (orchestrator as any).getNextNode({}, 'M', {
      totalChaptersGenerated: 11,
      totalChaptersTarget: 90,
      currentVolumeNumber: 1,
      currentChapterNumber: 6,
      currentVolumeChapterTarget: 24,
    })

    expect(nextNodeForVolumeTransitionAfterM).toBe('D')
    expect(nextNodeForChapterLoopAfterM).toBe('E')
  })

  test('requests retry when generated chapter is too similar to recent content', () => {
    db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at, user_input, output_directory) VALUES (1, '测试项目', '玄幻', 100000, 120000, 110000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()}, '测试', './novels')`)
    db.exec(`INSERT INTO volumes (id, project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, 1, '第一卷', 100000, 120000, 0, 20, 1, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (1, 1, 1, '第一章', 2800, 4500, 3200, 'opening', 1, 1, 1, 1, 'completed', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (2, 1, 2, '第二章', '林玄进入大殿调查异象', '["推门入殿","观察火把异动"]', 2800, 4500, 0, 'opening', 2, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapter_contents (chapter_id, chapter_text, word_count, agent_type, core_event, hook, has_dialogue, iteration_count, rollback_count, quality_score, generation_timestamp) VALUES (1, '林玄推开石门，冷风灌入大殿，四周火把同时摇晃。', 3200, 'ContentGenerationAgent', null, null, 1, 1, 0, 88, ${Date.now()})`)

    const decision = (orchestrator as any).evaluateChapterSimilarityDecision(1, {
      currentVolumeNumber: 1,
      currentChapterNumber: 2,
    }, {
      chapter_text: '林玄推开石门，冷风灌入大殿，火把同时摇晃。',
    })

    expect(decision).not.toBeNull()
    expect(decision.decision).toBe('retry')
    expect(decision.reason).toContain('相似度过高')
  })

  test('requests retry when chapter goal card repeats recent chapter goals even if body text differs', () => {
    db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at, user_input, output_directory) VALUES (1, '测试项目', '玄幻', 100000, 120000, 110000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()}, '测试', './novels')`)
    db.exec(`INSERT INTO volumes (id, project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, 1, '第一卷', 100000, 120000, 0, 20, 1, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (1, 1, 1, '第一章', '林玄进入大殿调查异象', '["推门入殿","观察火把异动"]', 2800, 4500, 3200, 'opening', 1, 1, 1, 1, 'completed', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (2, 1, 2, '第二章', '林玄进入大殿调查异象', '["推门入殿","观察火把异动"]', 2800, 4500, 0, 'opening', 2, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapter_contents (chapter_id, chapter_text, word_count, agent_type, core_event, hook, has_dialogue, iteration_count, rollback_count, quality_score, generation_timestamp) VALUES (1, '清晨集市喧闹，林玄在酒馆里听人议论城中异闻。', 3200, 'ContentGenerationAgent', null, null, 1, 1, 0, 88, ${Date.now()})`)

    const decision = (orchestrator as any).evaluateChapterSimilarityDecision(1, {
      currentVolumeNumber: 1,
      currentChapterNumber: 2,
    }, {
      chapter_text: '夜雨落在屋檐上，林玄独自在客栈内复盘白天得到的消息。',
    })

    expect(decision).not.toBeNull()
    expect(decision.decision).toBe('retry')
    expect(decision.issues).toContainEqual(expect.stringContaining('chapter_goal_card_similarity_too_high'))
    expect(decision.reason).toContain('目标卡')
  })

  test('requests retry when chapter opening is too similar even if body is otherwise different', () => {
    db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at, user_input, output_directory) VALUES (1, '测试项目', '玄幻', 100000, 120000, 110000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()}, '测试', './novels')`)
    db.exec(`INSERT INTO volumes (id, project_id, volume_number, name, target_word_count_min, target_word_count_max, actual_word_count, chapter_count, structure_opening, structure_development, structure_twist, structure_climax, status, created_at) VALUES (1, 1, 1, '第一卷', 100000, 120000, 0, 20, 1, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (1, 1, 1, '第一章', '调查异象', '["推门入殿"]', 2800, 4500, 3200, 'opening', 1, 1, 1, 1, 'completed', ${Date.now()})`)
    db.exec(`INSERT INTO chapters (id, volume_id, chapter_number, name, summary, key_events_json, target_word_count_min, target_word_count_max, actual_word_count, phase, position_in_phase, must_have_hook, must_have_dialogue, must_have_action, status, created_at) VALUES (2, 1, 2, '第二章', '继续追查', '["发现新线索"]', 2800, 4500, 0, 'opening', 2, 1, 1, 1, 'planned', ${Date.now()})`)
    db.exec(`INSERT INTO chapter_contents (chapter_id, chapter_text, word_count, agent_type, core_event, hook, has_dialogue, iteration_count, rollback_count, quality_score, generation_timestamp) VALUES (1, '林玄推开石门，冷风灌入大殿，四周火把同时摇晃，墙上的影子像活物一样游走，地面还残留着潮湿脚印。之后他沿着回廊继续搜查，终于在尽头发现暗门。', 3200, 'ContentGenerationAgent', null, null, 1, 1, 0, 88, ${Date.now()})`)

    const decision = (orchestrator as any).evaluateChapterSimilarityDecision(1, {
      currentVolumeNumber: 1,
      currentChapterNumber: 2,
    }, {
      chapter_text: '林玄推开石门，冷风灌入大殿，四周火把同时摇晃，墙上的影子像活物一样游走，地面还残留着潮湿脚印。随后他没有继续搜查，而是退到外院追问守门人。',
    })

    expect(decision).not.toBeNull()
    expect(decision.decision).toBe('retry')
    expect(decision.issues).toContainEqual(expect.stringContaining('chapter_opening_similarity_too_high'))
    expect(decision.reason).toContain('开篇')
  })

  test('requests retry when generated chapter is shorter than configured minimum', () => {
    const decision = (orchestrator as any).evaluateChapterWordCountDecision(
      {
        initialInput: {
          chapterWordCountMin: 1000,
          chapterWordCountMax: 1200,
        },
      },
      {
        chapter_text: '短章节内容',
        word_count: 200,
      },
    )

    expect(decision).not.toBeNull()
    expect(decision.decision).toBe('retry')
    expect(decision.reason).toContain('正文长度不足')
  })

  test('cleans up runningProjectIds after runInstance throws exception', async () => {
    const projectId = 999
    db.exec(`INSERT INTO novel_projects (id, name, genre, target_word_count_min, target_word_count_max, target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, actual_word_count, status, created_at, updated_at, user_input, output_directory) VALUES (${projectId}, '测试项目', '玄幻', 100000, 120000, 110000, 2800, 4500, 0, 'in_progress', ${Date.now()}, ${Date.now()}, '测试', './novels')`)

    const result = orchestrator.start({
      projectId,
      userInput: '测试异常清理',
      genre: '玄幻',
      targetWordCount: 10000,
      chapterCount: 10,
      chapterWordCountMin: 2800,
      chapterWordCountMax: 4500,
    })

    expect(result.success).toBe(true)
    expect((WorkflowOrchestrator as any).hasRunningProject(projectId)).toBe(true)

    const instance = result.instance
    const definition = (orchestrator as any).definitionRepository.getActiveDefinition()
    const input = {
      projectId,
      userInput: '测试',
      genre: '玄幻',
      targetWordCount: 10000,
      chapterCount: 10,
      chapterWordCountMin: 2800,
      chapterWordCountMax: 4500,
    }

    const originalExecute = (orchestrator as any).agentGateway.execute
    ;(orchestrator as any).agentGateway.execute = async () => {
      throw new Error('模拟异常')
    }

    try {
      await (orchestrator as any).runInstance(instance.id, input, definition)
    } catch {
      // 忽略异常，测试重点是清理逻辑
    }

    ;(orchestrator as any).agentGateway.execute = originalExecute

    expect((WorkflowOrchestrator as any).hasRunningProject(projectId)).toBe(false)
  })
})
