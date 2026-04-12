import { describe, expect, it } from 'vitest'
import { ApiError } from '@/utils/api'
import type { Chapter, Character } from '@/types'
import {
  buildGroupedChapters,
  buildGroupedCharacters,
  determineChapterSelectionDecision,
  hasSameValidationIssues,
  interpretChapterContentError,
  normalizeLegacyOutline,
  normalizeChapterContent,
  prepareChapterOpenState,
  resolveChapterRuntimeState,
  resolveChapterGoalCard,
  resolveSelectedCharacter,
  shouldRefreshChapters,
} from './projectDetailContent'

describe('projectDetailContent', () => {
  it('groups characters by configured order and falls back unknown types', () => {
    const characters: Character[] = [
      { id: 1, characterType: 'supporting', name: '配角甲', profile: '...' },
      { id: 2, characterType: 'mentor', name: '导师', profile: '...' },
      { id: 3, characterType: 'mystery', name: '神秘人', profile: '...' },
    ]

    expect(buildGroupedCharacters(characters)).toEqual([
      expect.objectContaining({ type: 'mentor', label: '🎓 导师', icon: '📚', characters: [characters[1]] }),
      expect.objectContaining({ type: 'supporting', label: '📜 配角', icon: '👤', characters: [characters[0]] }),
      expect.objectContaining({ type: 'mystery', label: 'mystery', icon: '👤', characters: [characters[2]] }),
    ])
  })

  it('groups chapters by volume and sorts chapters inside each volume', () => {
    const chapters: Chapter[] = [
      { id: 3, volumeNumber: 2, chapterNumber: 2, name: '卷二第二章', actualWordCount: 0, status: 'planned' },
      { id: 1, volumeNumber: 1, chapterNumber: 2, name: '卷一第二章', actualWordCount: 0, status: 'planned' },
      { id: 2, volumeNumber: 1, chapterNumber: 1, name: '卷一第一章', actualWordCount: 0, status: 'planned' },
    ]

    expect(buildGroupedChapters(chapters)).toEqual([
      {
        volumeNumber: 1,
        label: '第 1 卷',
        chapters: [chapters[2], chapters[1]],
      },
      {
        volumeNumber: 2,
        label: '第 2 卷',
        chapters: [chapters[0]],
      },
    ])
  })

  it('resolves chapter goal card from structured chapter fields', () => {
    expect(resolveChapterGoalCard({
      id: 1,
      volumeNumber: 1,
      chapterNumber: 2,
      name: '第二章',
      summary: ' 主角第一次发现异常线索 ',
      keyEvents: ['线索出现', ' ', '与同伴争执'],
      actualWordCount: 0,
      status: 'planned',
    })).toEqual({
      summary: '主角第一次发现异常线索',
      keyEvents: ['线索出现', '与同伴争执'],
      hasContent: true,
    })

    expect(resolveChapterGoalCard(null)).toEqual({
      summary: null,
      keyEvents: [],
      hasContent: false,
    })
  })

  it('resolves runtime hints for planning, writing and queued chapters', () => {
    const chapter: Chapter = {
      id: 1,
      volumeNumber: 1,
      chapterNumber: 2,
      name: '第二章',
      actualWordCount: 0,
      status: 'planned',
    }

    expect(resolveChapterRuntimeState({
      chapter,
      currentStep: 5,
      currentChapterNumber: 2,
      currentVolumeNumber: 1,
      chapterVolumeNumber: 1,
      workflowStatus: 'running',
    })).toEqual({
      badge: '规划中',
      hint: '正在规划本章目标与关键事件',
      tone: 'planning',
    })

    expect(resolveChapterRuntimeState({
      chapter,
      currentStep: 8,
      currentChapterNumber: 2,
      currentVolumeNumber: 1,
      chapterVolumeNumber: 1,
      workflowStatus: 'running',
    })).toEqual({
      badge: '写作中',
      hint: '正在生成本章正文，可稍后刷新查看',
      tone: 'writing',
    })

    expect(resolveChapterRuntimeState({
      chapter: { ...chapter, chapterNumber: 3 },
      currentStep: 5,
      currentChapterNumber: 2,
      currentVolumeNumber: 1,
      chapterVolumeNumber: 1,
      workflowStatus: 'running',
    })).toEqual({
      badge: '等待中',
      hint: '等待前序章节完成后继续推进',
      tone: 'queued',
    })
  })

  it('compares validation issues by value and order', () => {
    expect(hasSameValidationIssues(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(hasSameValidationIssues(['a', 'b'], ['b', 'a'])).toBe(false)
  })

  it('normalizes legacy outline payload', () => {
    expect(normalizeLegacyOutline({
      id: 1,
      project_id: 2,
      main_plot: '主线',
      world_setting: '世界观',
      volume_count: 4,
      total_chapters: 40,
      quality_score: 88,
    })).toEqual({
      id: 1,
      projectId: 2,
      mainPlot: '主线',
      worldSetting: '世界观',
      volumeCount: 4,
      totalChapters: 40,
      qualityScore: 88,
    })
  })

  it('normalizes chapter content payload from snake_case and camelCase', () => {
    expect(normalizeChapterContent({
      id: '9',
      chapter_id: '10',
      chapter_text: '正文',
      word_count: '1200',
      agent_type: 'ContentGenerationAgent',
      has_dialogue: 1,
      iteration_count: '2',
      rollback_count: '1',
      quality_score: 91,
      generation_timestamp: 123456,
    })).toEqual({
      id: 9,
      chapterId: 10,
      chapterText: '正文',
      wordCount: 1200,
      agentType: 'ContentGenerationAgent',
      coreEvent: null,
      hook: null,
      hasDialogue: true,
      iterationCount: 2,
      rollbackCount: 1,
      qualityScore: 91,
      generationTimestamp: 123456,
    })
  })

  it('refreshes chapters only after step 5 and when key workflow fields change', () => {
    const previous = {
      currentStep: 5,
      nodeId: 'E',
      status: 'running',
    }

    expect(shouldRefreshChapters({ currentStep: 4, nodeId: 'D', status: 'running' }, previous)).toBe(false)
    expect(shouldRefreshChapters({ currentStep: 5, nodeId: 'E', status: 'running' }, previous)).toBe(false)
    expect(shouldRefreshChapters({ currentStep: 6, nodeId: 'F', status: 'running' }, previous)).toBe(true)
  })

  it('preserves selected character when it still exists', () => {
    const characters: Character[] = [
      { id: 1, characterType: 'main', name: '甲', profile: '...' },
      { id: 2, characterType: 'supporting', name: '乙', profile: '...' },
    ]

    expect(resolveSelectedCharacter(characters, 2)).toEqual(characters[1])
    expect(resolveSelectedCharacter(characters, 99)).toEqual(characters[0])
    expect(resolveSelectedCharacter([], 2)).toBeNull()
  })

  it('plans chapter selection for empty chapter lists', () => {
    expect(determineChapterSelectionDecision({
      nextChapters: [],
      activeTab: 'chapters',
    })).toEqual({
      selectedChapter: null,
      showChapterDialog: false,
      selectedChapterContentShouldBeCleared: true,
      chapterContentError: '',
      shouldLoadChapterContent: false,
    })
  })

  it('plans content loading when the default chapter is already completed', () => {
    const chapter: Chapter = {
      id: 10,
      volumeNumber: 1,
      chapterNumber: 1,
      name: '第一章',
      actualWordCount: 3200,
      status: 'completed',
    }

    expect(determineChapterSelectionDecision({
      nextChapters: [chapter],
      activeTab: 'chapters',
    })).toEqual({
      selectedChapter: chapter,
      showChapterDialog: true,
      selectedChapterContentShouldBeCleared: false,
      chapterContentError: '',
      shouldLoadChapterContent: true,
      targetChapterIdToLoad: 10,
    })
  })

  it('returns a replanned error when the previously selected chapter disappears', () => {
    const previousChapter: Chapter = {
      id: 10,
      volumeNumber: 1,
      chapterNumber: 1,
      name: '第一章',
      actualWordCount: 1800,
      status: 'running',
    }
    const replacementChapter: Chapter = {
      id: 11,
      volumeNumber: 1,
      chapterNumber: 2,
      name: '第二章',
      actualWordCount: 0,
      status: 'planned',
    }

    expect(determineChapterSelectionDecision({
      nextChapters: [replacementChapter],
      previousSelected: previousChapter,
      activeTab: 'chapters',
      previousShowChapterDialog: true,
    })).toEqual({
      selectedChapter: null,
      showChapterDialog: false,
      selectedChapterContentShouldBeCleared: true,
      chapterContentError: '当前章节已被重新规划，请关闭后重新选择。',
      shouldLoadChapterContent: false,
    })
  })

  it('reloads chapter content when a visible chapter becomes completed', () => {
    const previousChapter: Chapter = {
      id: 10,
      volumeNumber: 1,
      chapterNumber: 1,
      name: '第一章',
      actualWordCount: 1800,
      status: 'running',
    }
    const refreshedChapter: Chapter = {
      ...previousChapter,
      actualWordCount: 3200,
      status: 'completed',
    }

    expect(determineChapterSelectionDecision({
      nextChapters: [refreshedChapter],
      previousSelected: previousChapter,
      activeTab: 'chapters',
      previousShowChapterDialog: true,
    })).toEqual({
      selectedChapter: refreshedChapter,
      showChapterDialog: true,
      selectedChapterContentShouldBeCleared: false,
      chapterContentError: '',
      shouldLoadChapterContent: true,
      targetChapterIdToLoad: 10,
    })
  })

  it('marks unfinished chapters as streaming when opening them', () => {
    expect(prepareChapterOpenState({
      id: 10,
      volumeNumber: 1,
      chapterNumber: 1,
      name: '第一章',
      actualWordCount: 1200,
      status: 'running',
    })).toEqual({
      isChapterStreaming: true,
      chapterContentError: '该章节还在生成中，正文生成完成后可在此查看。',
    })
  })

  it('maps chapter content errors to user-friendly messages', () => {
    expect(interpretChapterContentError(new ApiError('not found', 404))).toBe('该章节正文暂未落库，请等待本轮生成完成。')
    expect(interpretChapterContentError(new Error('boom'))).toBe('正文加载失败，请稍后重试。')
  })
})
