import { describe, expect, test } from 'bun:test'
import {
  normalizeChapterRecords,
  summarizePreviousChapterText,
  buildStructuredPreviousContext,
} from '../../src/workflow/chapterNormalization'

describe('chapterNormalization', () => {
  test('normalizes duplicate or missing chapter numbers into sequential order', () => {
    const normalized = normalizeChapterRecords([
      { title: '序章' },
      { chapter_number: 1, title: '第一章' },
      { chapterNumber: 1, title: '重复编号章' },
    ])

    expect(normalized.map((chapter) => chapter.chapter_number)).toEqual([1, 2, 3])
    expect(normalized.map((chapter) => chapter.chapterNumber)).toEqual([1, 2, 3])
  })

  test('sorts complete explicit chapter numbers before returning records', () => {
    const normalized = normalizeChapterRecords([
      { chapter_number: 3, title: '第三章' },
      { chapter_number: 1, title: '第一章' },
      { chapter_number: 2, title: '第二章' },
    ])

    expect(normalized.map((chapter) => chapter.title)).toEqual(['第一章', '第二章', '第三章'])
    expect(normalized.map((chapter) => chapter.chapter_number)).toEqual([1, 2, 3])
  })

  test('builds structured previous chapter summary instead of raw excerpt', () => {
    const summary = summarizePreviousChapterText(
      '林玄在雨夜追到废弃仓库。黑衣人突然引爆法阵，逼得他当场破境。最终，仓库深处传来一声低笑，真正的幕后之人现身。',
    )

    expect(summary).toContain('前情摘要')
    expect(summary).toContain('开场状态')
    expect(summary).toContain('结尾悬念')
    expect(summary).not.toContain('slice')
  })

  test('builds structured previous context with all required fields', () => {
    const chapterText = '林玄在雨夜追到废弃仓库。黑衣人突然引爆法阵，逼得他当场破境。最终，仓库深处传来一声低笑，真正的幕后之人现身。'
    const chapterState = {
      summary: '林玄追到仓库，遭遇黑衣人',
      key_events: ['追到废弃仓库', '黑衣人引爆法阵', '林玄破境', '幕后之人现身'],
      character_states: ['林玄：破境成功，但受伤', '黑衣人：逃离现场'],
      world_updates: ['法阵存在，可被引爆'],
      unresolved_conflicts: ['幕后之人身份未明'],
      clue_progress: ['仓库深处的低声'],
      location: '废弃仓库',
      emotional_tone: '紧张，悬疑',
    }

    const structured = buildStructuredPreviousContext(chapterText, chapterState)

    expect(structured).toHaveProperty('summary')
    expect(structured).toHaveProperty('key_events')
    expect(structured).toHaveProperty('character_states')
    expect(structured).toHaveProperty('world_updates')
    expect(structured.summary).toContain('前情摘要')
    expect(structured.key_events).toHaveLength(4)
    expect(structured.character_states).toHaveLength(2)
    expect(structured.world_updates).toHaveLength(1)
    expect(structured.unresolved_conflicts).toHaveLength(1)
    expect(structured.clue_progress).toHaveLength(1)
    expect(structured.location).toBe('废弃仓库')
    expect(structured.emotional_tone).toBe('紧张，悬疑')
  })

  test('handles missing chapter state gracefully', () => {
    const chapterText = '简单的一章内容。'
    const structured = buildStructuredPreviousContext(chapterText, null)

    expect(structured).toHaveProperty('summary')
    expect(structured.key_events).toBeInstanceOf(Array)
    expect(structured.character_states).toBeInstanceOf(Array)
    expect(structured.world_updates).toBeInstanceOf(Array)
    expect(structured.summary).not.toBe('')
  })

  test('supports camelCase field names for backward compatibility', () => {
    const chapterState = {
      keyEvents: ['事件 1', '事件 2'],
      characterStates: ['状态 1'],
      worldUpdates: ['更新 1'],
      unresolvedConflicts: ['冲突 1'],
      clueProgress: ['线索 1'],
    }

    const structured = buildStructuredPreviousContext('测试文本', chapterState)

    expect(structured.key_events).toHaveLength(2)
    expect(structured.character_states).toHaveLength(1)
    expect(structured.world_updates).toHaveLength(1)
    expect(structured.unresolved_conflicts).toHaveLength(1)
    expect(structured.clue_progress).toHaveLength(1)
  })

  test('returns empty arrays for missing optional fields', () => {
    const chapterState = {
      summary: '仅有摘要',
    }

    const structured = buildStructuredPreviousContext('测试文本', chapterState)

    expect(structured.summary).toContain('前情摘要')
    // Optional fields default to empty arrays for safety
    expect(structured.key_events).toBeInstanceOf(Array)
    expect(structured.character_states).toHaveLength(0)
    expect(structured.world_updates).toHaveLength(0)
    expect(structured.unresolved_conflicts).toBeInstanceOf(Array)
    expect(structured.clue_progress).toBeInstanceOf(Array)
    expect(structured.location).toBeUndefined()
    expect(structured.emotional_tone).toBeUndefined()
  })
})
