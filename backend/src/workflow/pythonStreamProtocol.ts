export type PythonStreamChunkEvent = {
  type: 'chunk'
  streamType?: string
  projectId?: number
  chapterId?: number
  volumeNumber?: number
  chapterNumber?: number
  agentType?: string
  chunk: string
}

export type PythonStreamResultEvent = {
  type: 'result'
  payload: {
    success: boolean
    result?: unknown
    qualityScore?: number
    tokenUsage?: number
    error?: string
    metadata?: Record<string, unknown>
  }
}

export type PythonStreamEvent = PythonStreamChunkEvent | PythonStreamResultEvent

export function createPythonStreamParser(
  onEvent: (event: PythonStreamEvent) => void,
): { push: (chunk: string) => void; finish: () => void } {
  let buffer = ''

  const consumeLine = (line: string) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{')) {
      return
    }

    try {
      const parsed = JSON.parse(trimmed) as PythonStreamEvent | Record<string, unknown>
      if (parsed && typeof parsed === 'object' && 'type' in parsed) {
        onEvent(parsed as PythonStreamEvent)
        return
      }

      if (parsed && typeof parsed === 'object') {
        onEvent({
          type: 'result',
          payload: parsed as PythonStreamResultEvent['payload'],
        })
      }
    } catch {
      // 忽略非协议 JSON 或残缺行
    }
  }

  return {
    push(chunk: string) {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        consumeLine(line)
      }
    },
    finish() {
      if (buffer.trim()) {
        consumeLine(buffer)
      }
      buffer = ''
    },
  }
}
