import { describe, expect, test } from 'vitest'
import { renderMarkdown, truncateMarkdown } from './markdown'

describe('markdown', () => {
  describe('renderMarkdown', () => {
    test('renders basic markdown to HTML', () => {
      const result = renderMarkdown('# Hello World')
      expect(result).toContain('<h1')
      expect(result).toContain('Hello World')
    })

    test('renders bold and italic text', () => {
      const result = renderMarkdown('**bold** and *italic*')
      expect(result).toContain('<strong>bold</strong>')
      expect(result).toContain('<em>italic</em>')
    })

    test('renders lists', () => {
      const result = renderMarkdown('- item 1\n- item 2')
      expect(result).toContain('<ul>')
      expect(result).toContain('<li>')
    })

    test('handles empty string', () => {
      expect(renderMarkdown('')).toBe('')
    })

    test('handles null/undefined', () => {
      expect(renderMarkdown(null as any)).toBe('')
      expect(renderMarkdown(undefined as any)).toBe('')
    })

    test('renders Chinese characters correctly', () => {
      const result = renderMarkdown('## 主线框架\n\n这是中文内容')
      expect(result).toContain('主线框架')
      expect(result).toContain('中文内容')
    })

    test('preserves line breaks with breaks option', () => {
      const result = renderMarkdown('第一行\n第二行')
      expect(result).toContain('<br')
    })
  })

  describe('truncateMarkdown', () => {
    test('truncates long text', () => {
      const longText = '这是一段很长的文本内容，用于测试截断功能是否正常工作'
      const result = truncateMarkdown(longText, 10)
      expect(result.length).toBe(13) // 10 chars + '...'
      expect(result.endsWith('...')).toBe(true)
    })

    test('returns original text if shorter than maxLength', () => {
      const shortText = '短文本'
      const result = truncateMarkdown(shortText, 100)
      expect(result).toBe(shortText)
    })

    test('strips markdown formatting', () => {
      const markdownText = '**加粗** 和 *斜体* 以及 `代码`'
      const result = truncateMarkdown(markdownText, 100)
      expect(result).not.toContain('**')
      expect(result).not.toContain('*')
      expect(result).not.toContain('`')
    })

    test('handles empty string', () => {
      expect(truncateMarkdown('', 10)).toBe('')
    })

    test('handles null/undefined', () => {
      expect(truncateMarkdown(null as any, 10)).toBe('')
      expect(truncateMarkdown(undefined as any, 10)).toBe('')
    })

    test('collapses multiple newlines to spaces', () => {
      const text = '第一行\n\n第二行\n第三行'
      const result = truncateMarkdown(text, 100)
      expect(result).not.toContain('\n')
      expect(result).toContain(' ')
    })
  })
})