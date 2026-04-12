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
