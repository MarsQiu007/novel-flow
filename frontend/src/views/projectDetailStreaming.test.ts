import { describe, expect, it, vi } from 'vitest'
import {
  appendChatChunkToState,
  finalizeChatStreamState,
  createInitialChapterContent,
  appendChapterChunkToState,
  buildDisplayedChapterText,
  finalizeChapterStreamState,
  createStreamingHandlerBinder,
} from './projectDetailStreaming'

describe('projectDetailStreaming', () => {
  it('appends chat chunk to existing active message', () => {
    const state = {
      projectId: 1,
      activeChatStreamId: 'stream-1',
      activeChatMessageId: 2,
      chatMessages: [
        { id: 1, role: 'user', content: '你好' },
        { id: 2, role: 'agent', content: '已' },
      ],
    }

    const nextState = appendChatChunkToState(state, {
      projectId: 1,
      streamId: 'stream-1',
      chunk: '收到',
      timestamp: 1,
    }, () => 3)

    expect(nextState.chatMessages[1].content).toBe('已收到')
    expect(nextState.activeChatStreamId).toBe('stream-1')
  })

  it('creates agent message on first chat chunk when no active message exists', () => {
    const nextState = appendChatChunkToState({
      projectId: 1,
      activeChatStreamId: null,
      activeChatMessageId: null,
      chatMessages: [],
    }, {
      projectId: 1,
      streamId: 'stream-2',
      chunk: '首块',
      timestamp: 2,
    }, () => 7)

    expect(nextState.activeChatStreamId).toBe('stream-2')
    expect(nextState.activeChatMessageId).toBe(7)
    expect(nextState.chatMessages).toEqual([{ id: 7, role: 'agent', content: '首块' }])
  })

  it('finalizes active chat message and clears stream state', () => {
    const nextState = finalizeChatStreamState({
      projectId: 1,
      activeChatStreamId: 'stream-3',
      activeChatMessageId: 5,
      chatMessages: [{ id: 5, role: 'agent', content: '中间内容' }],
    }, {
      projectId: 1,
      streamId: 'stream-3',
      message: '最终回复',
      timestamp: 3,
    }, () => 9)

    expect(nextState.chatMessages[0].content).toBe('最终回复')
    expect(nextState.activeChatStreamId).toBeNull()
    expect(nextState.activeChatMessageId).toBeNull()
  })

  it('creates initial chapter content with streaming defaults', () => {
    expect(createInitialChapterContent({
      id: 11,
      volumeNumber: 1,
      chapterNumber: 2,
      name: '第二章',
      actualWordCount: 0,
      status: 'planned',
    }, 'ContentGenerationAgent', 123)).toEqual({
      id: 0,
      chapterId: 11,
      chapterText: '',
      wordCount: 0,
      agentType: 'ContentGenerationAgent',
      coreEvent: null,
      hook: null,
      hasDialogue: false,
      iterationCount: 0,
      rollbackCount: 0,
      qualityScore: null,
      generationTimestamp: 123,
    })
  })

  it('appends chapter chunk, updates word count and schedules flush', () => {
    const scheduleFlush = vi.fn()
    const nextState = appendChapterChunkToState({
      projectId: 1,
      selectedChapter: {
        id: 11,
        volumeNumber: 1,
        chapterNumber: 2,
        name: '第二章',
        actualWordCount: 0,
        status: 'planned',
      },
      showChapterDialog: true,
      loadingChapterContent: true,
      chapterContentError: '旧错误',
      isChapterStreaming: false,
      selectedChapterContent: null,
      chapterStreamingBuffer: '',
    }, {
      projectId: 1,
      chapterId: 11,
      volumeNumber: 1,
      chapterNumber: 2,
      chunk: '新的正文',
      timestamp: 999,
      agentType: 'ContentGenerationAgent',
    }, createInitialChapterContent, scheduleFlush)

    expect(nextState.loadingChapterContent).toBe(false)
    expect(nextState.chapterContentError).toBe('')
    expect(nextState.isChapterStreaming).toBe(true)
    expect(nextState.chapterStreamingBuffer).toBe('新的正文')
    expect(nextState.selectedChapterContent?.wordCount).toBe(4)
    expect(nextState.selectedChapterContent?.generationTimestamp).toBe(999)
    expect(scheduleFlush).toHaveBeenCalledTimes(1)
  })

  it('builds displayed chapter text from persisted text and buffer', () => {
    expect(buildDisplayedChapterText({
      id: 0,
      chapterId: 11,
      chapterText: '已有',
      wordCount: 2,
      agentType: 'ContentGenerationAgent',
      coreEvent: null,
      hook: null,
      hasDialogue: false,
      iterationCount: 0,
      rollbackCount: 0,
      qualityScore: null,
      generationTimestamp: 1,
    }, '新增')).toBe('已有新增')
  })

  it('finalizes chapter stream state only when payload matches current chapter', () => {
    const nextState = finalizeChapterStreamState({
      projectId: 1,
      selectedChapter: {
        id: 11,
        volumeNumber: 1,
        chapterNumber: 2,
        name: '第二章',
        actualWordCount: 0,
        status: 'planned',
      },
      isChapterStreaming: true,
      chapterStreamingBuffer: '缓冲内容',
    }, {
      projectId: 1,
      chapterId: 11,
      volumeNumber: 1,
      chapterNumber: 2,
      timestamp: 999,
      agentType: 'ContentGenerationAgent',
    })

    expect(nextState.isChapterStreaming).toBe(false)
    expect(nextState.chapterStreamingBuffer).toBe('')
  })

  it('binds and unbinds streaming handlers on socket', () => {
    const on = vi.fn()
    const off = vi.fn()
    const detach = createStreamingHandlerBinder(
      { on, off },
      {
        onChatChunk: vi.fn(),
        onChatComplete: vi.fn(),
        onChapterChunk: vi.fn(),
        onChapterComplete: vi.fn(),
      },
    )

    expect(on).toHaveBeenCalledTimes(4)
    detach()
    expect(off).toHaveBeenCalledTimes(4)
  })
})
