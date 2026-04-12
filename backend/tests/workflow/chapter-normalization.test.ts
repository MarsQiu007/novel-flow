import { describe, expect, test } from 'bun:test'
import {
  normalizeChapterRecords,
  summarizePreviousChapterText,
} from '../../src/workflow/chapterNormalization'

describe('chapterNormalization', () => {
  test('normalizes duplicate or missing chapter numbers into sequential order', () => {
    const normalized = normalizeChapterRecords([
      { title: '序章' },
      { chapter_number: 1, title: '第一章' },
      { chapterNumber: 1, title: '重复编号章' },
    ])

    expect(normalized.map((chapter) => chapter.chapter_number)).toEqual([1, 2, 3])
    expect(normalized.map((chapter) => chapter.chapterNumber)).toEqual([1, 2, 3])
  })

  test('sorts complete explicit chapter numbers before returning records', () => {
    const normalized = normalizeChapterRecords([
      { chapter_number: 3, title: '第三章' },
      { chapter_number: 1, title: '第一章' },
      { chapter_number: 2, title: '第二章' },
    ])

    expect(normalized.map((chapter) => chapter.title)).toEqual(['第一章', '第二章', '第三章'])
    expect(normalized.map((chapter) => chapter.chapter_number)).toEqual([1, 2, 3])
  })

  test('builds structured previous chapter summary instead of raw excerpt', () => {
    const summary = summarizePreviousChapterText(
      '林玄在雨夜追到废弃仓库。黑衣人突然引爆法阵，逼得他当场破境。最终，仓库深处传来一声低笑，真正的幕后之人现身。',
    )

    expect(summary).toContain('前情摘要')
    expect(summary).toContain('开场状态')
    expect(summary).toContain('结尾悬念')
    expect(summary).not.toContain('slice')
  })
})
