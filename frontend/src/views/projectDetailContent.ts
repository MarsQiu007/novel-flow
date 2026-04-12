import { ApiError } from '@/utils/api'
import type { Chapter, ChapterContent, Character, Outline } from '@/types'

const CHAPTER_STREAMING_MESSAGE = '该章节还在生成中，正文生成完成后可在此查看。'
const CHAPTER_REPLANNED_MESSAGE = '当前章节已被重新规划，请关闭后重新选择。'
const CHAPTER_CONTENT_PENDING_MESSAGE = '该章节正文暂未落库，请等待本轮生成完成。'
const CHAPTER_CONTENT_FAILED_MESSAGE = '正文加载失败，请稍后重试。'

export type ChapterRuntimeState = {
  badge: string | null
  hint: string
  tone: 'idle' | 'planning' | 'writing' | 'queued'
}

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

export function buildGroupedChapters(chapters: Chapter[]) {
  const groups = new Map<number, Chapter[]>()

  chapters.forEach((chapter) => {
    const volumeNumber = Number(chapter.volumeNumber || 0) || 1
    const existing = groups.get(volumeNumber) ?? []
    existing.push(chapter)
    groups.set(volumeNumber, existing)
  })

  return Array.from(groups.entries())
    .sort((left, right) => left[0] - right[0])
    .map(([volumeNumber, volumeChapters]) => ({
      volumeNumber,
      label: `第 ${volumeNumber} 卷`,
      chapters: volumeChapters.slice().sort((left, right) => left.chapterNumber - right.chapterNumber),
    }))
}

export function resolveChapterGoalCard(chapter: Chapter | null): {
  summary: string | null
  keyEvents: string[]
  hasContent: boolean
} {
  if (!chapter) {
    return {
      summary: null,
      keyEvents: [],
      hasContent: false,
    }
  }

  const summary = typeof chapter.summary === 'string' && chapter.summary.trim().length > 0
    ? chapter.summary.trim()
    : null
  const keyEvents = Array.isArray(chapter.keyEvents)
    ? chapter.keyEvents
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0)
    : []

  return {
    summary,
    keyEvents,
    hasContent: summary !== null || keyEvents.length > 0,
  }
}

export function resolveChapterRuntimeState(params: {
  chapter: Chapter
  currentStep?: number | null
  currentChapterNumber?: number | null
  currentVolumeNumber?: number | null
  chapterVolumeNumber?: number | null
  workflowStatus?: string | null
}): ChapterRuntimeState {
  const {
    chapter,
    currentStep,
    currentChapterNumber,
    currentVolumeNumber,
    chapterVolumeNumber,
    workflowStatus,
  } = params

  if (chapter.status === 'completed') {
    return {
      badge: null,
      hint: '点击在左侧打开正文',
      tone: 'idle',
    }
  }

  const sameVolume = currentVolumeNumber != null && chapterVolumeNumber != null
    ? currentVolumeNumber === chapterVolumeNumber
    : true
  const sameChapter = currentChapterNumber != null && chapter.chapterNumber === currentChapterNumber

  if (workflowStatus === 'running' && sameVolume && sameChapter) {
    if (currentStep === 5) {
      return {
        badge: '规划中',
        hint: '正在规划本章目标与关键事件',
        tone: 'planning',
      }
    }

    if (currentStep === 8) {
      return {
        badge: '写作中',
        hint: '正在生成本章正文，可稍后刷新查看',
        tone: 'writing',
      }
    }

    if (currentStep === 6 || currentStep === 7) {
      return {
        badge: '校准中',
        hint: '正在刷新本章上下文与人物状态',
        tone: 'planning',
      }
    }
  }

  if (workflowStatus === 'running' && sameVolume && currentChapterNumber != null && chapter.chapterNumber > currentChapterNumber) {
    return {
      badge: '等待中',
      hint: '等待前序章节完成后继续推进',
      tone: 'queued',
    }
  }

  return {
    badge: null,
    hint: '正文生成后可查看',
    tone: 'idle',
  }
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
