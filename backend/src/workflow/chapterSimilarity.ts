function normalizeText(value: string): string {
  return value
    .replace(/\s+/gu, '')
    .replace(/[，。！？；：“”‘’、,.!?;:"'()（）【】\-—]/gu, '')
    .trim()
}

function buildShingles(value: string, size = 4): Set<string> {
  const normalized = normalizeText(value)
  if (!normalized) {
    return new Set()
  }

  if (normalized.length <= size) {
    return new Set([normalized])
  }

  const shingles = new Set<string>()
  for (let index = 0; index <= normalized.length - size; index += 1) {
    shingles.add(normalized.slice(index, index + size))
  }

  return shingles
}

export function calculateTextSimilarity(left: string, right: string): number {
  const leftShingles = buildShingles(left)
  const rightShingles = buildShingles(right)

  if (leftShingles.size === 0 || rightShingles.size === 0) {
    return 0
  }

  let intersection = 0
  leftShingles.forEach((shingle) => {
    if (rightShingles.has(shingle)) {
      intersection += 1
    }
  })

  const union = leftShingles.size + rightShingles.size - intersection
  return union === 0 ? 0 : intersection / union
}

export function evaluateRecentChapterSimilarity(candidate: string, references: string[]) {
  const scored = references
    .map((reference, index) => ({ index, similarity: calculateTextSimilarity(candidate, reference) }))
    .sort((left, right) => right.similarity - left.similarity)

  const highest = scored[0] ?? { index: -1, similarity: 0 }
  return {
    maxSimilarity: highest.similarity,
    closestReferenceIndex: highest.index,
    scored,
  }
}
