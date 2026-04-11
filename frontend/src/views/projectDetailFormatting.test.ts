import { describe, expect, it } from 'vitest'
import {
  formatProjectWordCount,
  formatProjectDateTime,
  getProjectStatusLabel,
  getProjectWorkflowStatusLabel,
  getProjectCharacterTypeLabel,
  getProjectNodeStatusLabel,
  getProjectChapterStatusLabel,
} from './projectDetailFormatting'

describe('projectDetailFormatting', () => {
  it('formats large word counts with 万字 unit', () => {
    expect(formatProjectWordCount(12500)).toBe('1.3万字')
  })

  it('formats empty word count as 0字', () => {
    expect(formatProjectWordCount(0)).toBe('0字')
  })

  it('returns workflow status labels in Chinese', () => {
    expect(getProjectWorkflowStatusLabel('rollback')).toBe('回滚中')
  })

  it('returns unknown fallback for empty node status', () => {
    expect(getProjectNodeStatusLabel()).toBe('未知')
  })

  it('returns configured character type label and fallback label', () => {
    expect(getProjectCharacterTypeLabel('mentor')).toBe('导师角色')
    expect(getProjectCharacterTypeLabel()).toBe('未分类角色')
  })

  it('returns chapter status labels in Chinese', () => {
    expect(getProjectChapterStatusLabel('in_progress')).toBe('创作中')
  })

  it('formats timestamps to zh-CN readable datetime', () => {
    expect(formatProjectDateTime(new Date('2024-01-02T03:04:00+08:00').getTime())).toBe('01/02 03:04')
  })

  it('returns project status label and falls back to raw status', () => {
    expect(getProjectStatusLabel('paused')).toBe('已暂停')
    expect(getProjectStatusLabel('custom')).toBe('custom')
  })
})
