type GenericRecord = Record<string, any>

function asRecord(value: unknown): GenericRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as GenericRecord
    : null
}

function toPositiveInteger(value: unknown): number | null {
  const normalized = Number(value)
  if (!Number.isInteger(normalized) || normalized <= 0) {
    return null
  }

  return normalized
}

function extractChapterNumberFromText(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null
  }

  const match = value.match(/第\s*(\d+)\s*章/u)
  return match ? toPositiveInteger(match[1]) : null
}

function resolveExplicitChapterNumber(record: GenericRecord | null): number | null {
  if (!record) {
    return null
  }

  return toPositiveInteger(record.chapter_number)
    ?? toPositiveInteger(record.chapterNumber)
    ?? extractChapterNumberFromText(record.title)
    ?? extractChapterNumberFromText(record.name)
}

export function normalizeChapterRecords(chapters: unknown): GenericRecord[] {
  if (!Array.isArray(chapters)) {
    return []
  }

  const records = chapters
    .map((chapter) => asRecord(chapter))
    .filter((chapter): chapter is GenericRecord => chapter !== null)
    .map((chapter, index) => ({
      chapter,
      originalIndex: index,
      explicitNumber: resolveExplicitChapterNumber(chapter),
    }))

  if (records.length === 0) {
    return []
  }

  const explicitNumbers = records.map((record) => record.explicitNumber)
  const hasCompleteExplicitSequence = explicitNumbers.every((number) => number !== null)
  const hasDuplicateExplicitNumber = new Set(explicitNumbers.filter((number): number is number => number !== null)).size !== records.length

  const orderedRecords = hasCompleteExplicitSequence && !hasDuplicateExplicitNumber
    ? [...records].sort((left, right) => (left.explicitNumber ?? 0) - (right.explicitNumber ?? 0))
    : records

  return orderedRecords.map((record, index) => {
    const chapterNumber = hasCompleteExplicitSequence && !hasDuplicateExplicitNumber
      ? record.explicitNumber ?? index + 1
      : index + 1

    return {
      ...record.chapter,
      chapter_number: chapterNumber,
      chapterNumber,
    }
  })
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/gu, ' ').trim()
}

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value
  }

  return `${value.slice(0, Math.max(1, maxLength - 1)).trim()}…`
}

function extractRepresentativeSentences(chapterText: string): string[] {
  const sentences = chapterText
    .split(/(?<=[。！？!?])/u)
    .map((sentence) => normalizeWhitespace(sentence))
    .filter((sentence) => sentence.length >= 12)

  if (sentences.length === 0) {
    const fallback = normalizeWhitespace(chapterText)
    return fallback ? [truncateText(fallback, 80)] : []
  }

  const candidates = [
    sentences[0],
    sentences[Math.floor(sentences.length / 2)],
    sentences[sentences.length - 1],
  ].filter(Boolean)

  return Array.from(new Set(candidates)).map((sentence) => truncateText(sentence, 80))
}

export function summarizePreviousChapterText(chapterText: unknown): string {
  if (typeof chapterText !== 'string') {
    return ''
  }

  const normalized = chapterText.trim()
  if (!normalized) {
    return ''
  }

  const facts = extractRepresentativeSentences(normalized)
  if (facts.length === 0) {
    return ''
  }

  const labels = ['开场状态', '过程推进', '结尾悬念']
  const lines = facts.map((fact, index) => `- ${labels[index] ?? `关键信息${index + 1}`}：${fact}`)

  return ['前情摘要（仅保留承接事实，禁止直接复用原句）：', ...lines].join('\n')
}

/**
 * Structured previous chapter context for JSON storage.
 * Maintains backward compatibility with text summary while adding structured fields.
 */
export interface StructuredPreviousContext {
  /** Brief summary of what happened in the previous chapter */
  summary: string
  /** Key events that occurred (3-5 bullet points) */
  key_events: string[]
  /** Current character states/situations after the chapter */
  character_states: string[]
  /** World setting updates or revelations */
  world_updates: string[]
  /** Unresolved conflicts to carry forward */
  unresolved_conflicts?: string[]
  /** Clue progress tracking */
  clue_progress?: string[]
  /** Current location */
  location?: string
  /** Emotional tone at chapter end */
  emotional_tone?: string
}

export function buildStructuredPreviousContext(
  chapterText: unknown,
  chapterState?: Record<string, any> | null
): StructuredPreviousContext {
  const textSummary = summarizePreviousChapterText(chapterText)
  
  // Extract structured data from chapter state if available
  const state = chapterState && typeof chapterState === 'object' ? chapterState : {}
  
  // Parse key events from state or extract from text
  const keyEvents = Array.isArray(state.key_events) || Array.isArray(state.keyEvents)
    ? (state.key_events || state.keyEvents).map((e: any) => String(e).trim()).filter(Boolean)
    : textSummary ? [textSummary.split('\n').slice(0, 3).join('; ')] : []
  
  // Extract character states
  const characterStates = Array.isArray(state.character_states) || Array.isArray(state.characterStates)
    ? (state.character_states || state.characterStates).map((c: any) => String(c).trim()).filter(Boolean)
    : []
  
  // Extract world updates
  const worldUpdates = Array.isArray(state.world_updates) || Array.isArray(state.worldUpdates)
    ? (state.world_updates || state.worldUpdates).map((w: any) => String(w).trim()).filter(Boolean)
    : []
  
  // Extract optional fields
  const unresolvedConflicts = Array.isArray(state.unresolved_conflicts) || Array.isArray(state.unresolvedConflicts)
    ? (state.unresolved_conflicts || state.unresolvedConflicts).map((c: any) => String(c).trim()).filter(Boolean)
    : []
  
  const clueProgress = Array.isArray(state.clue_progress) || Array.isArray(state.clueProgress)
    ? (state.clue_progress || state.clueProgress).map((c: any) => String(c).trim()).filter(Boolean)
    : []
  
  const location = typeof state.location === 'string' ? state.location.trim() : undefined
  const emotionalTone = typeof state.emotional_tone === 'string' ? state.emotional_tone.trim() : undefined
  
  return {
    summary: textSummary || '无',
    key_events: keyEvents,
    character_states: characterStates,
    world_updates: worldUpdates,
    unresolved_conflicts: unresolvedConflicts,
    clue_progress: clueProgress,
    location,
    emotional_tone: emotionalTone,
  }
}
