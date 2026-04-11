import { ApiError } from '@/utils/api'
import type { Chapter, ChapterContent, Character, Outline } from '@/types'

const CHAPTER_STREAMING_MESSAGE = '该章节还在生成中，正文生成完成后可在此查看。'
const CHAPTER_REPLANNED_MESSAGE = '当前章节已被重新规划，请关闭后重新选择。'
const CHAPTER_CONTENT_PENDING_MESSAGE = '该章节正文暂未落库，请等待本轮生成完成。'
const CHAPTER_CONTENT_FAILED_MESSAGE = '正文加载失败，请稍后重试。'

const CHARACTER_TYPE_ORDER = [
  { key: 'protagonist', label: '🎭 主角', icon: '⭐' },
  { key: 'mentor', label: '🎓 导师', icon: '📚' },
  { key: 'love_interest', label: '💕 感情线', icon: '❤️' },
  { key: 'rival', label: '⚔️ 对手', icon: '🗡️' },
  { key: 'friend', label: '🤝 好友', icon: '👥' },
  { key: 'main', label: '🌟 核心角色', icon: '💫' },
  { key: 'supporting', label: '📜 配角', icon: '👤' },
  { key: 'antagonist', label: '👿 反派', icon: '⚡' },
] as const

const characterTypeLabels: Record<string, string> = {
  protagonist: '主角',
  mentor: '导师角色',
  love_interest: '感情线角色',
  rival: '对手角色',
  friend: '好友角色',
  main: '核心角色',
  supporting: '配角',
  antagonist: '反派角色',
}

export function buildGroupedCharacters(characters: Character[]) {
  const groups: Record<string, Character[]> = {}

  characters.forEach((character) => {
    const type = character.characterType || 'supporting'
    if (!groups[type]) {
      groups[type] = []
    }
    groups[type].push(character)
  })

  const ordered: Array<{ type: string; label: string; icon: string; characters: Character[] }> = []

  CHARACTER_TYPE_ORDER.forEach(({ key, label, icon }) => {
    if (groups[key] && groups[key].length > 0) {
      ordered.push({ type: key, label, icon, characters: groups[key] })
    }
  })

  Object.keys(groups).forEach((type) => {
    if (!ordered.find((group) => group.type === type)) {
      ordered.push({
        type,
        label: characterTypeLabels[type] || type,
        icon: '👤',
        characters: groups[type],
      })
    }
  })

  return ordered
}

export function hasSameValidationIssues(current?: string[], next?: string[]): boolean {
  const currentIssues = current ?? []
  const nextIssues = next ?? []

  return currentIssues.length === nextIssues.length
    && currentIssues.every((issue, index) => issue === nextIssues[index])
}

export function normalizeLegacyOutline(raw: any): Outline {
  return {
    id: raw.id,
    projectId: raw.project_id,
    mainPlot: raw.main_plot,
    worldSetting: raw.world_setting,
    volumeCount: raw.volume_count,
    totalChapters: raw.total_chapters,
    qualityScore: raw.quality_score,
  }
}

export function shouldRefreshChapters(
  state: Pick<{ currentStep: number; nodeId?: string; status?: string }, 'currentStep' | 'nodeId' | 'status'>,
  previous: Pick<{ currentStep: number; nodeId?: string; status?: string }, 'currentStep' | 'nodeId' | 'status'> | null | undefined,
): boolean {
  if (state.currentStep < 5) {
    return false
  }

  if (!previous) {
    return true
  }

  return state.currentStep !== previous.currentStep
    || state.nodeId !== previous.nodeId
    || state.status !== previous.status
}

export function normalizeChapterContent(raw: any): ChapterContent {
  return {
    id: Number(raw?.id ?? 0),
    chapterId: Number(raw?.chapter_id ?? raw?.chapterId ?? 0),
    chapterText: String(raw?.chapter_text ?? raw?.chapterText ?? ''),
    wordCount: Number(raw?.word_count ?? raw?.wordCount ?? 0),
    agentType: String(raw?.agent_type ?? raw?.agentType ?? ''),
    coreEvent: raw?.core_event ?? raw?.coreEvent ?? null,
    hook: raw?.hook ?? null,
    hasDialogue: Boolean(raw?.has_dialogue ?? raw?.hasDialogue),
    iterationCount: Number(raw?.iteration_count ?? raw?.iterationCount ?? 0),
    rollbackCount: Number(raw?.rollback_count ?? raw?.rollbackCount ?? 0),
    qualityScore: raw?.quality_score ?? raw?.qualityScore ?? null,
    generationTimestamp: raw?.generation_timestamp ?? raw?.generationTimestamp ?? null,
  }
}

export function resolveSelectedCharacter(characters: Character[], previousSelectedId?: number | null): Character | null {
  if (!characters.length) {
    return null
  }

  if (previousSelectedId == null) {
    return characters[0]
  }

  return characters.find((character) => character.id === previousSelectedId) ?? characters[0]
}

export type ChapterSelectionDecision = {
  selectedChapter: Chapter | null
  showChapterDialog: boolean
  selectedChapterContentShouldBeCleared: boolean
  chapterContentError: string
  shouldLoadChapterContent: boolean
  targetChapterIdToLoad?: number
}

export function determineChapterSelectionDecision(params: {
  nextChapters: Chapter[]
  previousSelected?: Chapter | null
  activeTab: string
  previousShowChapterDialog?: boolean
}): ChapterSelectionDecision {
  const {
    nextChapters,
    previousSelected = null,
    activeTab,
    previousShowChapterDialog = false,
  } = params

  if (!nextChapters.length) {
    return {
      selectedChapter: null,
      showChapterDialog: false,
      selectedChapterContentShouldBeCleared: true,
      chapterContentError: '',
      shouldLoadChapterContent: false,
    }
  }

  if (previousSelected) {
    const refreshedChapter = nextChapters.find((chapter) => chapter.id === previousSelected.id) ?? null

    if (!refreshedChapter) {
      return {
        selectedChapter: null,
        showChapterDialog: false,
        selectedChapterContentShouldBeCleared: true,
        chapterContentError: CHAPTER_REPLANNED_MESSAGE,
        shouldLoadChapterContent: false,
      }
    }

    const chapterBecameCompleted = previousSelected.status !== 'completed' && refreshedChapter.status === 'completed'
    const wordCountChanged = previousSelected.actualWordCount !== refreshedChapter.actualWordCount

    if (previousShowChapterDialog && refreshedChapter.status === 'completed' && (chapterBecameCompleted || wordCountChanged)) {
      return {
        selectedChapter: refreshedChapter,
        showChapterDialog: true,
        selectedChapterContentShouldBeCleared: false,
        chapterContentError: '',
        shouldLoadChapterContent: true,
        targetChapterIdToLoad: refreshedChapter.id,
      }
    }

    if (activeTab === 'chapters' && refreshedChapter.status !== 'completed') {
      return {
        selectedChapter: refreshedChapter,
        showChapterDialog: true,
        selectedChapterContentShouldBeCleared: true,
        chapterContentError: CHAPTER_STREAMING_MESSAGE,
        shouldLoadChapterContent: false,
      }
    }

    return {
      selectedChapter: refreshedChapter,
      showChapterDialog: true,
      selectedChapterContentShouldBeCleared: false,
      chapterContentError: '',
      shouldLoadChapterContent: false,
    }
  }

  const defaultChapter = nextChapters[0] ?? null

  if (!defaultChapter) {
    return {
      selectedChapter: null,
      showChapterDialog: false,
      selectedChapterContentShouldBeCleared: true,
      chapterContentError: '',
      shouldLoadChapterContent: false,
    }
  }

  if (activeTab === 'chapters' && defaultChapter.status === 'completed') {
    return {
      selectedChapter: defaultChapter,
      showChapterDialog: true,
      selectedChapterContentShouldBeCleared: false,
      chapterContentError: '',
      shouldLoadChapterContent: true,
      targetChapterIdToLoad: defaultChapter.id,
    }
  }

  if (activeTab === 'chapters') {
    return {
      selectedChapter: defaultChapter,
      showChapterDialog: true,
      selectedChapterContentShouldBeCleared: true,
      chapterContentError: CHAPTER_STREAMING_MESSAGE,
      shouldLoadChapterContent: false,
    }
  }

  return {
    selectedChapter: defaultChapter,
    showChapterDialog: true,
    selectedChapterContentShouldBeCleared: false,
    chapterContentError: '',
    shouldLoadChapterContent: false,
  }
}

export function prepareChapterOpenState(chapter: Chapter): {
  isChapterStreaming: boolean
  chapterContentError: string
} {
  const isChapterStreaming = chapter.status !== 'completed'

  return {
    isChapterStreaming,
    chapterContentError: isChapterStreaming ? CHAPTER_STREAMING_MESSAGE : '',
  }
}

export function interpretChapterContentError(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return CHAPTER_CONTENT_PENDING_MESSAGE
  }

  return CHAPTER_CONTENT_FAILED_MESSAGE
}
