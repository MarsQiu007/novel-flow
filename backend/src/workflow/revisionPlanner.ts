import type { WorkflowNodeId } from './runtime.js'

export type RevisionChangeType = 'outline' | 'character' | 'world' | 'plot' | 'chapter'
export type RevisionScope = 'project' | 'volume' | 'chapter'

export interface RevisionPlan {
  version: 1
  userRequest: string
  summary: string
  changeType: RevisionChangeType
  scope: RevisionScope
  targetNodeId: WorkflowNodeId
  reason: string
  startVolumeNumber?: number
  startChapterNumber?: number
  endChapterNumber?: number
  impact: {
    affectsOutline: boolean
    affectsCharacters: boolean
    affectsVolumes: boolean
    affectsChapters: boolean
    affectedChapterNumbers: number[]
    affectedCharacterNames: string[]
  }
  execution: {
    patchType: 'edit_artifact' | 'edit_input' | 'replan_branch'
    steps: string[]
  }
}

type PlannerProject = {
  name?: string
  genre?: string
}

type PlannerOutline = {
  main_plot?: string
  world_setting?: string
}

type PlannerCharacter = {
  name?: string
  character_type?: string
}

type PlannerChapter = {
  chapter_number?: number
  volume_number?: number
  name?: string
  status?: string
}

type BuildRevisionPlanInput = {
  message: string
  project?: PlannerProject | null
  outline?: PlannerOutline | null
  characters?: PlannerCharacter[]
  chapters?: PlannerChapter[]
}

const REVISION_TRIGGER_PATTERN = /修改|调整|重写|改写|改一下|修正|修订|更新设定|故事走向|剧情走向|发展方向|人物设定|角色设定|大纲|世界观|章节|卷纲|提纲/

const NODE_LABELS: Record<WorkflowNodeId, string> = {
  A: '大纲节点',
  B: '阵营节点',
  C: '人物节点',
  D: '卷规划节点',
  E: '章节规划节点',
  F: '世界刷新节点',
  G: '人物刷新节点',
  H: '正文生成节点',
}

export function detectRevisionRequest(message: string): boolean {
  return REVISION_TRIGGER_PATTERN.test(message)
}

export function buildRevisionPlan(input: BuildRevisionPlanInput): RevisionPlan | null {
  const message = input.message.trim()
  if (!message || !detectRevisionRequest(message)) {
    return null
  }

  const chapterNumbers = extractNumbers(message, /第\s*(\d+)\s*章/g)
  const volumeNumbers = extractNumbers(message, /第\s*(\d+)\s*卷/g)
  const changeType = inferChangeType(message)
  const scope = inferScope(changeType, chapterNumbers, volumeNumbers)
  const targetNodeId = inferTargetNodeId(message, changeType, chapterNumbers)
  const affectedCharacterNames = findMentionedCharacters(message, input.characters ?? [])
  const affectedChapterNumbers = inferAffectedChapterNumbers({
    message,
    changeType,
    scope,
    chapterNumbers,
    volumeNumbers,
    chapters: input.chapters ?? [],
  })

  const startChapterNumber = affectedChapterNumbers[0]
  const endChapterNumber = affectedChapterNumbers.length > 0
    ? affectedChapterNumbers[affectedChapterNumbers.length - 1]
    : undefined
  const startVolumeNumber = volumeNumbers[0]

  const summary = buildSummary({
    changeType,
    scope,
    projectName: input.project?.name,
    genre: input.project?.genre,
    message,
    chapterNumbers: affectedChapterNumbers,
    characterNames: affectedCharacterNames,
  })

  return {
    version: 1,
    userRequest: message,
    summary,
    changeType,
    scope,
    targetNodeId,
    reason: `根据对话中的修订请求，从${NODE_LABELS[targetNodeId]}重新进入工作流`,
    startVolumeNumber,
    startChapterNumber,
    endChapterNumber,
    impact: {
      affectsOutline: targetNodeId === 'A' || targetNodeId === 'B' || targetNodeId === 'D',
      affectsCharacters: targetNodeId === 'C' || targetNodeId === 'G' || affectedCharacterNames.length > 0,
      affectsVolumes: targetNodeId === 'D',
      affectsChapters: affectedChapterNumbers.length > 0 || targetNodeId === 'E' || targetNodeId === 'H',
      affectedChapterNumbers,
      affectedCharacterNames,
    },
    execution: {
      patchType: targetNodeId === 'H' ? 'edit_artifact' : 'replan_branch',
      steps: buildExecutionSteps(targetNodeId, affectedChapterNumbers, affectedCharacterNames),
    },
  }
}

function inferChangeType(message: string): RevisionChangeType {
  if (/世界观|设定|规则|背景|阵营|势力/.test(message)) return 'world'
  if (/主角|角色|人物|性格|动机|名字|人设/.test(message)) return 'character'
  if (/章节|第\s*\d+\s*章|正文|对白|描写|重写/.test(message)) return 'chapter'
  if (/主线|故事|剧情|走向|转折|结局|发展方向/.test(message)) return 'plot'
  return 'outline'
}

function inferScope(
  changeType: RevisionChangeType,
  chapterNumbers: number[],
  volumeNumbers: number[],
): RevisionScope {
  if (chapterNumbers.length > 0 || changeType === 'chapter') return 'chapter'
  if (volumeNumbers.length > 0 || changeType === 'plot') return 'volume'
  return 'project'
}

function inferTargetNodeId(
  message: string,
  changeType: RevisionChangeType,
  chapterNumbers: number[],
): WorkflowNodeId {
  if (/阵营|势力/.test(message)) return 'B'
  if (/卷纲|分卷|卷结构/.test(message)) return 'D'
  if (changeType === 'character') return 'C'
  if (changeType === 'world') return 'A'
  if (changeType === 'chapter') {
    if (/提纲|章纲|节奏|结构/.test(message)) return 'E'
    if (/对白|描写|文风|正文|重写/.test(message) || chapterNumbers.length > 0) return 'H'
    return 'E'
  }
  if (changeType === 'plot') return chapterNumbers.length > 0 ? 'E' : 'D'
  return 'A'
}

function inferAffectedChapterNumbers(input: {
  message: string
  changeType: RevisionChangeType
  scope: RevisionScope
  chapterNumbers: number[]
  volumeNumbers: number[]
  chapters: PlannerChapter[]
}): number[] {
  const allChapterNumbers = input.chapters
    .map((chapter) => Number(chapter.chapter_number || 0))
    .filter((value) => value > 0)
    .sort((left, right) => left - right)

  if (input.chapterNumbers.length > 0) {
    const start = Math.min(...input.chapterNumbers)
    if (input.changeType === 'chapter' && /重写|重做|改写|正文|对白|描写/.test(input.message)) {
      return uniqueNumbers(input.chapterNumbers)
    }
    return uniqueNumbers(allChapterNumbers.filter((chapterNumber) => chapterNumber >= start))
  }

  if (input.volumeNumbers.length > 0) {
    const matched = input.chapters
      .filter((chapter) => input.volumeNumbers.includes(Number(chapter.volume_number || 0)))
      .map((chapter) => Number(chapter.chapter_number || 0))
    return uniqueNumbers(matched)
  }

  if (input.scope === 'project') {
    return uniqueNumbers(allChapterNumbers)
  }

  if (input.scope === 'volume') {
    return uniqueNumbers(allChapterNumbers.slice(0, Math.min(allChapterNumbers.length, 6)))
  }

  return []
}

function findMentionedCharacters(message: string, characters: PlannerCharacter[]): string[] {
  return characters
    .map((character) => String(character.name || '').trim())
    .filter((name) => name && message.includes(name))
}

function buildSummary(input: {
  changeType: RevisionChangeType
  scope: RevisionScope
  projectName?: string
  genre?: string
  message: string
  chapterNumbers: number[]
  characterNames: string[]
}): string {
  const subject = input.projectName ? `《${input.projectName}》` : '当前项目'
  const scopeLabel = input.scope === 'project' ? '全局改稿' : input.scope === 'volume' ? '卷级改稿' : '章节改稿'
  const chapterText = input.chapterNumbers.length > 0 ? `，重点覆盖第 ${input.chapterNumbers.join('、')} 章` : ''
  const characterText = input.characterNames.length > 0 ? `，涉及角色：${input.characterNames.join('、')}` : ''
  return `${subject}将按${scopeLabel}处理这次${mapChangeTypeLabel(input.changeType)}请求${chapterText}${characterText}。`
}

function buildExecutionSteps(
  targetNodeId: WorkflowNodeId,
  affectedChapterNumbers: number[],
  affectedCharacterNames: string[],
): string[] {
  const steps = [`从${NODE_LABELS[targetNodeId]}恢复工作流并重建受影响上下文`]

  if (affectedCharacterNames.length > 0) {
    steps.push(`重新校准角色卡与人物状态：${affectedCharacterNames.join('、')}`)
  }

  if (affectedChapterNumbers.length > 0) {
    steps.push(`重算受影响章节：第 ${affectedChapterNumbers.join('、')} 章`)
  }

  steps.push('运行一致性校验，确认改动后的设定与情节连贯')
  return steps
}

function mapChangeTypeLabel(changeType: RevisionChangeType): string {
  const labels: Record<RevisionChangeType, string> = {
    outline: '大纲',
    character: '人物',
    world: '世界观',
    plot: '剧情走向',
    chapter: '章节',
  }
  return labels[changeType]
}

function extractNumbers(message: string, pattern: RegExp): number[] {
  return Array.from(message.matchAll(pattern))
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value) && value > 0)
}

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right)
}
