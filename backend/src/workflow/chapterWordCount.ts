export interface ChapterWordCountRange {
  min: number
  max: number
}

export const DEFAULT_CHAPTER_WORD_COUNT_MIN = 2800
export const DEFAULT_CHAPTER_WORD_COUNT_MAX = 4500

export function getDefaultChapterWordCountRange(): ChapterWordCountRange {
  return {
    min: DEFAULT_CHAPTER_WORD_COUNT_MIN,
    max: DEFAULT_CHAPTER_WORD_COUNT_MAX,
  }
}

export function resolveChapterWordCountRange(input: {
  chapterWordCountMin?: unknown
  chapterWordCountMax?: unknown
}): ChapterWordCountRange {
  const fallback = getDefaultChapterWordCountRange()
  const min = normalizePositiveInteger(input.chapterWordCountMin, fallback.min)
  const max = normalizePositiveInteger(input.chapterWordCountMax, fallback.max)

  if (min > max) {
    return fallback
  }

  return { min, max }
}

export function isValidChapterWordCountRange(input: {
  chapterWordCountMin?: unknown
  chapterWordCountMax?: unknown
}): boolean {
  const min = Number(input.chapterWordCountMin)
  const max = Number(input.chapterWordCountMax)

  return Number.isInteger(min) && Number.isInteger(max) && min > 0 && max > 0 && min <= max
}

export function estimateChapterCount(targetWordCount: number, range: ChapterWordCountRange): number {
  const averageChapterWordCount = Math.max(1, Math.round((range.min + range.max) / 2))
  return Math.max(1, Math.ceil(targetWordCount / averageChapterWordCount))
}

export function clampChapterWordCount(wordCount: number, range: ChapterWordCountRange): number {
  return Math.min(range.max, Math.max(range.min, Math.round(wordCount)))
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
  const normalized = Number(value)

  if (!Number.isInteger(normalized) || normalized <= 0) {
    return fallback
  }

  return normalized
}
