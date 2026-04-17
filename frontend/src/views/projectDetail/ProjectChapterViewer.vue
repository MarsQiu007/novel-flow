<template>
  <div class="chapter-dialog chapter-dialog--inline">
    <div class="chapter-dialog__header">
      <div>
        <p v-if="selectedChapter" class="chapter-dialog__eyebrow">
          卷{{ selectedChapter.volumeNumber }}-第{{ selectedChapter.chapterNumber }}章
        </p>
        <h2>{{ selectedChapter?.name || '章节正文' }}</h2>
      </div>
    </div>

    <div v-if="selectedChapter" class="chapter-dialog__meta">
      <span :class="['chapter-status', selectedChapter.status]">
        {{ getProjectChapterStatusLabel(selectedChapter.status) }}
      </span>
      <span>{{ formatProjectWordCount(selectedChapter.actualWordCount || 0) }}</span>
      <span v-if="selectedChapterContent?.qualityScore">质量：{{ selectedChapterContent.qualityScore }}/100</span>
    </div>

    <div class="chapter-dialog__body">
      <div v-if="loadingChapterContent" class="loading">正文加载中...</div>
      <div v-else-if="chapterContentError" class="empty-state">
        <p>{{ chapterContentError }}</p>
      </div>
      <div v-else-if="selectedChapterContent" class="chapter-dialog__content">
        <p class="chapter-dialog__summary">
          生成字数：{{ formatProjectWordCount(selectedChapterContent.wordCount) }}
          <span v-if="selectedChapterContent.generationTimestamp">
            · 最近生成于 {{ formatProjectDateTime(selectedChapterContent.generationTimestamp) }}
          </span>
        </p>
        <section v-if="chapterGoalCard.hasContent" class="chapter-goal-card">
          <div class="chapter-goal-card__header">
            <strong>章节目标卡</strong>
            <span>用于约束本章推进目标，减少续写漂移</span>
          </div>
          <p v-if="chapterGoalCard.summary" class="chapter-goal-card__summary">
            {{ chapterGoalCard.summary }}
          </p>
          <ul v-if="chapterGoalCard.keyEvents.length" class="chapter-goal-card__events">
            <li v-for="(event, index) in chapterGoalCard.keyEvents" :key="`goal-event-${index}`">
              {{ event }}
            </li>
          </ul>
        </section>
        <pre class="chapter-dialog__text">{{ displayedChapterText }}</pre>
        <div ref="streamAnchor" class="chapter-dialog__stream-anchor"></div>
      </div>
      <div v-else class="empty-state">
        <p>该章节正文尚未生成，请稍后再来查看。</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { formatProjectWordCount, formatProjectDateTime, getProjectChapterStatusLabel } from '../projectDetailFormatting'
import { resolveChapterGoalCard, normalizeChapterContent } from '../projectDetailContent'
import { buildDisplayedChapterText } from '../projectDetailStreaming'
import type { Chapter, ChapterContent } from '@/types'

interface Props {
  selectedChapter: Chapter | null
  selectedChapterContent: ChapterContent | null
  loadingChapterContent: boolean
  chapterContentError: string
  chapterStreamingBuffer: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const streamAnchor = ref<HTMLElement | null>(null)

const chapterGoalCard = computed(() => resolveChapterGoalCard(props.selectedChapter))

const displayedChapterText = computed(() => {
  return buildDisplayedChapterText(props.selectedChapterContent, props.chapterStreamingBuffer)
})

// Auto-scroll when streaming
watch(() => props.chapterStreamingBuffer, () => {
  nextTick(() => {
    streamAnchor.value?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  })
})
</script>

<style scoped>
.chapter-dialog {
  width: min(900px, 92vw);
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.chapter-dialog--inline {
  width: 100%;
  max-height: none;
  min-height: 100%;
  background: transparent;
  border: none;
  box-shadow: none;
}

.chapter-dialog__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.85rem;
  padding: 1rem 1.2rem 0.85rem;
  border-bottom: 1px solid var(--border-light);
}

.chapter-dialog__header h2 {
  margin: 0;
  color: var(--text-primary);
}

.chapter-dialog__eyebrow {
  margin: 0 0 0.375rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
}

.chapter-dialog__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  padding: 0.8rem 1.2rem;
  border-bottom: 1px solid var(--border-light);
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.chapter-dialog__body {
  overflow-y: auto;
  padding: 1.35rem 1.2rem 0;
}

.chapter-dialog__content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chapter-dialog__summary {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.chapter-goal-card {
  display: grid;
  gap: 0.75rem;
  padding: 0.95rem 1rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.chapter-goal-card__header {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  align-items: flex-start;
  flex-wrap: wrap;
}

.chapter-goal-card__header strong {
  color: var(--text-primary);
}

.chapter-goal-card__header span {
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.chapter-goal-card__summary {
  margin: 0;
  color: var(--text-primary);
  line-height: 1.75;
}

.chapter-goal-card__events {
  margin: 0;
  padding-left: 1.15rem;
  color: var(--text-secondary);
  line-height: 1.7;
}

.chapter-goal-card__events li + li {
  margin-top: 0.35rem;
}

.chapter-dialog__text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.08rem;
  line-height: 1.95;
}

.chapter-dialog__stream-anchor {
  width: 100%;
  height: 1px;
}

.chapter-status {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
}

.chapter-status.planned {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

.chapter-status.in_progress {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.chapter-status.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.loading, .empty-state {
  text-align: center;
  padding: 2.2rem 1rem;
  color: var(--text-secondary);
}
</style>