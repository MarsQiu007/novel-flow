import { marked } from 'marked'

marked.setOptions({
  breaks: true,
  gfm: true,
})

export function renderMarkdown(text: string): string {
  if (!text) return ''
  return marked.parse(text) as string
}

export function truncateMarkdown(text: string, maxLength: number): string {
  if (!text) return ''
  const stripped = text.replace(/[#*`_\[\]]/g, '').replace(/\n+/g, ' ')
  if (stripped.length <= maxLength) return stripped
  return stripped.slice(0, maxLength) + '...'
}