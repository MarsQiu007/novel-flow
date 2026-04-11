import type { Chapter, ChapterContent } from '@/types'

export interface ChatMessage {
  id: number
  role: string
  content: string
}

export interface ChatChunkPayload {
  projectId: number
  streamId: string
  chunk: string
  timestamp: number
}

export interface ChatCompletePayload {
  projectId: number
  streamId: string
  message: string
  timestamp: number
  error?: string
}

export interface ChatStreamState {
  projectId: number
  activeChatStreamId: string | null
  activeChatMessageId: number | null
  chatMessages: ChatMessage[]
}

export interface ChapterChunkPayload {
  projectId: number
  chapterId?: number | null
  volumeNumber?: number
  chapterNumber?: number
  chunk: string
  timestamp: number
  agentType: string
}

export interface ChapterStreamState {
  projectId: number
  selectedChapter: Chapter | null
  showChapterDialog: boolean
  loadingChapterContent: boolean
  chapterContentError: string
  isChapterStreaming: boolean
  selectedChapterContent: ChapterContent | null
  chapterStreamingBuffer: string
}

export interface ChapterCompletePayload {
  projectId: number
  chapterId?: number | null
  volumeNumber?: number
  chapterNumber?: number
  timestamp: number
  agentType: string
}

export function appendChatChunkToState(
  state: ChatStreamState,
  payload: ChatChunkPayload,
  nextMessageId: () => number,
): ChatStreamState {
  if (payload.projectId !== state.projectId) {
    return state
  }

  if (state.activeChatStreamId && payload.streamId !== state.activeChatStreamId) {
    return state
  }

  const activeChatStreamId = state.activeChatStreamId ?? payload.streamId

  if (!state.activeChatMessageId) {
    const newMessageId = nextMessageId()
    return {
      ...state,
      activeChatStreamId,
      activeChatMessageId: newMessageId,
      chatMessages: [...state.chatMessages, { id: newMessageId, role: 'agent', content: payload.chunk }],
    }
  }

  return {
    ...state,
    activeChatStreamId,
    chatMessages: state.chatMessages.map((message) => {
      if (message.id !== state.activeChatMessageId) {
        return message
      }

      return {
        ...message,
        content: `${message.content}${payload.chunk}`,
      }
    }),
  }
}

export function finalizeChatStreamState(
  state: ChatStreamState,
  payload: ChatCompletePayload,
  nextMessageId: () => number,
): ChatStreamState {
  if (payload.projectId !== state.projectId) {
    return state
  }

  if (state.activeChatStreamId && payload.streamId !== state.activeChatStreamId) {
    return state
  }

  const finalMessage = payload.error || payload.message
  let chatMessages = state.chatMessages

  if (state.activeChatMessageId) {
    chatMessages = chatMessages.map((message) => {
      if (message.id !== state.activeChatMessageId || !finalMessage) {
        return message
      }

      return {
        ...message,
        content: finalMessage,
      }
    })
  } else if (finalMessage) {
    chatMessages = [...chatMessages, { id: nextMessageId(), role: 'agent', content: finalMessage }]
  }

  return {
    ...state,
    activeChatStreamId: null,
    activeChatMessageId: null,
    chatMessages,
  }
}

export function createInitialChapterContent(selectedChapter: Chapter, agentType: string, timestamp: number): ChapterContent {
  return {
    id: 0,
    chapterId: selectedChapter.id,
    chapterText: '',
    wordCount: 0,
    agentType,
    coreEvent: null,
    hook: null,
    hasDialogue: false,
    iterationCount: 0,
    rollbackCount: 0,
    qualityScore: null,
    generationTimestamp: timestamp,
  }
}

export function appendChapterChunkToState(
  state: ChapterStreamState,
  payload: ChapterChunkPayload,
  createContent: (selectedChapter: Chapter, agentType: string, timestamp: number) => ChapterContent,
  scheduleFlush: () => void,
): ChapterStreamState {
  if (payload.projectId !== state.projectId || !state.selectedChapter || !state.showChapterDialog) {
    return state
  }

  const sameChapter = payload.chapterId
    ? state.selectedChapter.id === payload.chapterId
    : state.selectedChapter.volumeNumber === payload.volumeNumber && state.selectedChapter.chapterNumber === payload.chapterNumber

  if (!sameChapter) {
    return state
  }

  const selectedChapterContent = state.selectedChapterContent
    ?? createContent(state.selectedChapter, payload.agentType, payload.timestamp)
  const chapterStreamingBuffer = `${state.chapterStreamingBuffer}${payload.chunk}`

  scheduleFlush()

  return {
    ...state,
    loadingChapterContent: false,
    chapterContentError: '',
    isChapterStreaming: true,
    selectedChapterContent: {
      ...selectedChapterContent,
      wordCount: (selectedChapterContent.chapterText + chapterStreamingBuffer).length,
      generationTimestamp: payload.timestamp,
    },
    chapterStreamingBuffer,
  }
}

export function buildDisplayedChapterText(
  selectedChapterContent: ChapterContent | null,
  chapterStreamingBuffer: string,
): string {
  const baseText = selectedChapterContent?.chapterText ?? ''
  return `${baseText}${chapterStreamingBuffer}`
}

export function finalizeChapterStreamState(
  state: Pick<ChapterStreamState, 'projectId' | 'selectedChapter' | 'isChapterStreaming' | 'chapterStreamingBuffer'>,
  payload: ChapterCompletePayload,
): Pick<ChapterStreamState, 'projectId' | 'selectedChapter' | 'isChapterStreaming' | 'chapterStreamingBuffer'> {
  if (payload.projectId !== state.projectId || !state.selectedChapter) {
    return state
  }

  const sameChapter = payload.chapterId
    ? state.selectedChapter.id === payload.chapterId
    : state.selectedChapter.volumeNumber === payload.volumeNumber && state.selectedChapter.chapterNumber === payload.chapterNumber

  if (!sameChapter) {
    return state
  }

  return {
    ...state,
    chapterStreamingBuffer: '',
    isChapterStreaming: false,
  }
}

export function createStreamingHandlerBinder(
  socket: { on: Function; off: Function } | null,
  handlers: {
    onChatChunk: (payload: ChatChunkPayload) => void
    onChatComplete: (payload: ChatCompletePayload) => void
    onChapterChunk: (payload: ChapterChunkPayload) => void
    onChapterComplete: (payload: ChapterCompletePayload) => void
  },
): () => void {
  if (!socket) {
    return () => {}
  }

  socket.on('chat:chunk', handlers.onChatChunk)
  socket.on('chat:complete', handlers.onChatComplete)
  socket.on('chapter:chunk', handlers.onChapterChunk)
  socket.on('chapter:complete', handlers.onChapterComplete)

  return () => {
    socket.off('chat:chunk', handlers.onChatChunk)
    socket.off('chat:complete', handlers.onChatComplete)
    socket.off('chapter:chunk', handlers.onChapterChunk)
    socket.off('chapter:complete', handlers.onChapterComplete)
  }
}
