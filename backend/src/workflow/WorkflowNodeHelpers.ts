import type { Database } from 'bun:sqlite'
import {
  type WorkflowInstance,
  type WorkflowNodeId,
  type WorkflowRevisionContext,
  type JudgeDecision,
} from './runtime.js'
import { evaluateRecentChapterSimilarity } from './chapterSimilarity.js'
import { normalizeChapterRecords } from './chapterNormalization.js'
import { WorkflowOrchestratorBase } from './WorkflowOrchestratorCore.js'

/**
 * Pure utility functions for workflow node execution.
 * These don't depend on `this` context and can be used standalone.
 */

export function getChapterId(db: Database, projectId: number, volumeNumber: number, chapterNumber: number): number | null {
  const row = db.prepare(`
    SELECT c.id
    FROM chapters c
    JOIN volumes v ON v.id = c.volume_id
    WHERE v.project_id = ? AND v.volume_number = ? AND c.chapter_number = ?
    LIMIT 1
  `).get(projectId, volumeNumber, chapterNumber) as { id: number } | undefined
  return row?.id ?? null
}

export function getVolumeForNumber(asRecord: (v: unknown) => Record<string, any> | null, volumes: unknown, volumeNumber: number): Record<string, any> | null {
  if (!Array.isArray(volumes)) return null
  const exact = volumes.find((item) => asRecord(item)?.volume_number === volumeNumber)
  if (exact) return asRecord(exact)
  return asRecord(volumes[volumeNumber - 1])
}

export function getChapterForNumber(asRecord: (v: unknown) => Record<string, any> | null, chapters: unknown, chapterNumber: number): Record<string, any> | null {
  const normalizedChapters = normalizeChapterRecords(chapters)
  if (normalizedChapters.length === 0) return null
  const exact = normalizedChapters.find((item) => asRecord(item)?.chapter_number === chapterNumber)
  if (exact) return asRecord(exact)
  return asRecord(normalizedChapters[chapterNumber - 1])
}

export function formatChapterOutline(resolveOpeningStyleFallback: (n: number) => string, chapter: Record<string, any> | null): string {
  if (!chapter) return '待补充章节纲要'
  const title = typeof chapter.title === 'string' ? chapter.title : '未命名章节'
  const summary = typeof chapter.summary === 'string' ? chapter.summary : '待补充摘要'
  const events = Array.isArray(chapter.key_events) ? chapter.key_events.join('；') : '待补充关键事件'
  const wordCount = typeof chapter.word_count === 'number' ? chapter.word_count : '待定'
  const openingStyle = typeof chapter.opening_style === 'string' ? chapter.opening_style : resolveOpeningStyleFallback(Number(chapter.chapter_number || 1))
  return `标题：${title}\n摘要：${summary}\n关键事件：${events}\n开篇策略：${openingStyle}\n建议字数：${wordCount}`
}

export function shouldApplyRevisionContext(nodeId: WorkflowNodeId, instance: WorkflowInstance, revisionContext: WorkflowRevisionContext): boolean {
  if (revisionContext.targetNodeId === 'A' || revisionContext.targetNodeId === 'B' || revisionContext.targetNodeId === 'C' || revisionContext.targetNodeId === 'D') {
    return true
  }
  if (!['E', 'F', 'G', 'H'].includes(nodeId)) {
    return true
  }
  const currentChapterNumber = instance.workflowContext.currentChapterNumber
  const affectedChapterNumbers = revisionContext.affectedChapterNumbers ?? []
  if (affectedChapterNumbers.length === 0) {
    return true
  }
  return affectedChapterNumbers.includes(currentChapterNumber)
    || (typeof revisionContext.startChapterNumber === 'number' && currentChapterNumber >= revisionContext.startChapterNumber)
}

export function formatRevisionPrompt(revisionContext: WorkflowRevisionContext): string {
  const affectedChapters = revisionContext.affectedChapterNumbers?.length
    ? `受影响章节：第 ${revisionContext.affectedChapterNumbers.join('、')} 章。`
    : '请结合已有章节与设定判断受影响范围。'
  const affectedCharacters = revisionContext.affectedCharacterNames?.length
    ? `重点角色：${revisionContext.affectedCharacterNames.join('、')}。`
    : ''
  return [
    '【本轮修订要求】',
    revisionContext.summary,
    `用户原始请求：${revisionContext.userRequest}`,
    affectedChapters,
    affectedCharacters,
    '生成时必须优先遵循这轮修订要求，并保持前后设定与情节连贯。',
  ].filter(Boolean).join('\n')
}

export function collectCharacters(characterArtifact: Record<string, any> | null): Array<Record<string, any>> {
  if (!characterArtifact) return []
  const mainCharacters = Array.isArray(characterArtifact.main_characters) ? characterArtifact.main_characters : []
  const supportingCharacters = Array.isArray(characterArtifact.supporting_characters) ? characterArtifact.supporting_characters : []
  return [...mainCharacters, ...supportingCharacters].filter((item) => item && typeof item === 'object') as Array<Record<string, any>>
}

export function getRecentChapterOpenings(db: Database, extractOpening: (t: string) => string, projectId: number, volumeNumber: number, chapterNumber: number): string[] {
  const rows = db.prepare(`
    SELECT cc.chapter_text
    FROM chapter_contents cc
    JOIN chapters c ON c.id = cc.chapter_id
    JOIN volumes v ON v.id = c.volume_id
    WHERE v.project_id = ?
      AND (v.volume_number < ? OR (v.volume_number = ? AND c.chapter_number < ?))
    ORDER BY v.volume_number DESC, c.chapter_number DESC, cc.id DESC
    LIMIT 3
  `).all(projectId, volumeNumber, volumeNumber, chapterNumber) as Array<{ chapter_text: string }>
  return rows
    .map((row) => extractOpening(row.chapter_text || ''))
    .filter((item) => item.length > 0)
}

export function extractChapterOpening(text: string): string {
  const normalized = text.trim()
  if (!normalized) return ''
  return normalized.slice(0, 220)
}

export function resolveOpeningStyleFallback(chapterNumber: number): string {
  const styles = ['action_hook', 'dialogue_hook', 'mood_image', 'mystery_reveal', 'aftermath_hook']
  return styles[(Math.max(chapterNumber, 1) - 1) % styles.length]
}

export function evaluateChapterSimilarityDecision(
  db: Database,
  asRecord: (v: unknown) => Record<string, any> | null,
  extractOpening: (t: string) => string,
  buildGoalCardText: (s: string | null, k: string | null) => string,
  projectId: number,
  workflowContext: { currentVolumeNumber: number; currentChapterNumber: number },
  output: unknown,
): JudgeDecision | null {
  const payload = asRecord(output)
  const chapterText = typeof payload?.chapter_text === 'string' ? payload.chapter_text.trim() : ''
  if (!chapterText) return null

  const currentGoalCard = db.prepare(`
    SELECT c.summary, c.key_events_json
    FROM chapters c
    JOIN volumes v ON v.id = c.volume_id
    WHERE v.project_id = ? AND v.volume_number = ? AND c.chapter_number = ?
    LIMIT 1
  `).get(projectId, workflowContext.currentVolumeNumber, workflowContext.currentChapterNumber) as { summary: string | null; key_events_json: string | null } | undefined

  const recentRows = db.prepare(`
    SELECT cc.chapter_text, c.summary, c.key_events_json
    FROM chapter_contents cc
    JOIN chapters c ON c.id = cc.chapter_id
    JOIN volumes v ON v.id = c.volume_id
    WHERE v.project_id = ?
      AND (v.volume_number < ? OR (v.volume_number = ? AND c.chapter_number < ?))
    ORDER BY v.volume_number DESC, c.chapter_number DESC, cc.id DESC
    LIMIT ${WorkflowOrchestratorBase.RECENT_CHAPTER_SIMILARITY_LIMIT}
  `).all(projectId, workflowContext.currentVolumeNumber, workflowContext.currentVolumeNumber, workflowContext.currentChapterNumber) as Array<{ chapter_text: string; summary: string | null; key_events_json: string | null }>

  if (recentRows.length === 0) return null

  const textSimilarity = evaluateRecentChapterSimilarity(chapterText, recentRows.map((row) => row.chapter_text))
  const openingSimilarity = evaluateRecentChapterSimilarity(extractOpening(chapterText), recentRows.map((row) => extractOpening(row.chapter_text)))
  const currentGoalCardText = buildGoalCardText(currentGoalCard?.summary ?? null, currentGoalCard?.key_events_json ?? null)
  const goalCardReferences = recentRows.map((row) => buildGoalCardText(row.summary, row.key_events_json)).filter((v): v is string => v.length > 0)
  const goalCardSimilarity = currentGoalCardText && goalCardReferences.length > 0 ? evaluateRecentChapterSimilarity(currentGoalCardText, goalCardReferences) : null

  const textTooSimilar = textSimilarity.maxSimilarity >= WorkflowOrchestratorBase.CHAPTER_TEXT_SIMILARITY_THRESHOLD
  const openingTooSimilar = openingSimilarity.maxSimilarity >= WorkflowOrchestratorBase.CHAPTER_OPENING_SIMILARITY_THRESHOLD
  const goalCardTooSimilar = (goalCardSimilarity?.maxSimilarity ?? 0) >= WorkflowOrchestratorBase.CHAPTER_GOAL_CARD_SIMILARITY_THRESHOLD

  if (!textTooSimilar && !goalCardTooSimilar && !openingTooSimilar) return null

  const issues: string[] = []
  const reasons: string[] = []
  const revisionNotes: string[] = []

  if (textTooSimilar) {
    const percent = Math.round(textSimilarity.maxSimilarity * 100)
    issues.push(`chapter_similarity_too_high:${percent}`)
    reasons.push(`正文与最近章节相似度过高（${percent}%）`)
    revisionNotes.push('请改写本章的场景切入、冲突推进方式和表达措辞，避免重复最近章节。')
  }
  if (openingTooSimilar) {
    const percent = Math.round(openingSimilarity.maxSimilarity * 100)
    issues.push(`chapter_opening_similarity_too_high:${percent}`)
    reasons.push(`章节开篇与最近章节过于接近（${percent}%）`)
    revisionNotes.push('请更换本章开场策略，禁止沿用最近章节的首段节奏、镜头语言和起手句式。')
  }
  if (goalCardTooSimilar) {
    const percent = Math.round((goalCardSimilarity?.maxSimilarity ?? 0) * 100)
    issues.push(`chapter_goal_card_similarity_too_high:${percent}`)
    reasons.push(`章节目标卡与最近章节重复度过高（${percent}%）`)
    revisionNotes.push('请调整本章摘要与关键事件，避免和最近章节重复同一种推进目标或事件组合。')
  }

  return { decision: 'retry', reason: `${reasons.join('；')}，需要重写以拉开差异`, issues, revisionNotes: revisionNotes.join(' ') }
}
