<template>
  <div class="tabs editor-surface tool-surface editor-sidebar__panel">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      :class="['tab', { active: activeTab === tab.id }]"
      @click="$emit('changeTab', tab.id)"
    >
      {{ tab.label }}
    </button>
  </div>

  <!-- Agent Tab Content -->
  <div v-if="activeTab === 'agents'" class="tab-content editor-sidebar__panel">
    <ProjectAgentSidebar
      class="panel-surface tool-panel tool-surface agent-sidebar-panel"
      :current-node="currentAgentNode"
      :recent-nodes="recentWorkflowNodes"
      :upcoming-nodes="upcomingWorkflowNodes"
      :validation-issues="validationIssues"
      :updated-label="currentWorkflowUpdatedLabel"
      :overall-progress="overallProgress"
      :quality-score="qualityScore"
      :reason="reason"
      :get-node-status-label="getProjectNodeStatusLabel"
    />
  </div>

  <!-- Outline Tab Content -->
  <div v-if="activeTab === 'outline'" class="tab-content editor-sidebar__panel">
    <div v-if="showOutlineLoading" class="loading">加载中...</div>
    <div v-else-if="!outline" class="empty-state">
      <p>{{ outlinePending ? '大纲生成中，正在自动刷新...' : '大纲尚未生成' }}</p>
    </div>
    <ProjectOutlineSidebar
      v-else
      class="panel-surface tool-panel tool-surface"
      :outline="outline"
      :main-plot-preview="truncateMarkdown(outline.mainPlot, 80)"
      :world-setting-preview="truncateMarkdown(outline.worldSetting, 80)"
      @jump="$emit('scrollToOutlineSection', $event)"
    />
  </div>

  <!-- Characters Tab Content -->
  <div v-if="activeTab === 'characters'" class="tab-content editor-sidebar__panel">
    <div v-if="showCharactersLoading" class="loading">加载中...</div>
    <div v-else-if="characters.length === 0" class="empty-state">
      <p>人物尚未生成</p>
    </div>
    <div v-else class="characters-list panel-surface tool-panel tool-surface">
      <div
        v-for="group in groupedCharacters"
        :key="group.type"
        class="character-group"
      >
        <div class="character-group__header">
          <span class="character-group__icon">{{ group.icon }}</span>
          <h3 class="character-group__title">{{ group.label }}</h3>
          <span class="character-group__count">{{ group.characters.length }}</span>
        </div>
        <div class="character-group__list">
          <div
            v-for="char in group.characters"
            :key="char.id"
            :class="['character-card', 'character-card--compact', { 'character-card--active': selectedCharacter?.id === char.id }]"
            role="button"
            tabindex="0"
            @click="$emit('selectCharacter', char)"
            @keydown.enter.prevent="$emit('selectCharacter', char)"
            @keydown.space.prevent="$emit('selectCharacter', char)"
          >
            <h4 class="character-card__name">{{ char.name }}</h4>
            <p class="character-card__profile">{{ truncateText(char.profile, 120) }}</p>
            <div v-if="char.qualityScore" class="character-card__quality">
              质量: {{ char.qualityScore }}/100
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Chapters Tab Content -->
  <div v-if="activeTab === 'chapters'" class="tab-content editor-sidebar__panel">
    <div v-if="showChaptersLoading" class="loading">加载中...</div>
    <div v-else-if="chapters.length === 0" class="empty-state">
      <p>章节尚未生成</p>
    </div>
    <div v-else class="chapters-list panel-surface tool-panel tool-surface chapters-list--sidebar">
      <section v-for="group in groupedChapters" :key="`volume-${group.volumeNumber}`" class="chapter-volume-group">
        <div class="chapter-volume-group__header">
          <strong>{{ group.label }}</strong>
          <span>{{ group.chapters.length }} 章</span>
        </div>

        <div class="chapter-volume-group__list">
          <div
            v-for="chapter in group.chapters"
            :key="chapter.id"
            class="chapter-item"
            :class="{
              'chapter-item--locked': chapter.status !== 'completed',
              'chapter-item--active': selectedChapter?.id === chapter.id && showChapterDialog,
              'chapter-item--live': getChapterRuntimeState(chapter).tone !== 'idle',
            }"
            role="button"
            tabindex="0"
            @click="$emit('openChapter', chapter)"
            @keydown.enter.prevent="$emit('openChapter', chapter)"
            @keydown.space.prevent="$emit('openChapter', chapter)"
          >
            <div class="chapter-info">
              <span class="chapter-number">
                第{{ chapter.chapterNumber }}章
              </span>
              <div class="chapter-copy">
                <div class="chapter-copy__title-row">
                  <h4>{{ chapter.name }}</h4>
                  <span
                    v-if="getChapterRuntimeState(chapter).badge"
                    class="chapter-runtime-badge"
                    :class="`chapter-runtime-badge--${getChapterRuntimeState(chapter).tone}`"
                  >
                    {{ getChapterRuntimeState(chapter).badge }}
                  </span>
                </div>
                <p class="chapter-hint" :class="`chapter-hint--${getChapterRuntimeState(chapter).tone}`">
                  {{ getChapterRuntimeState(chapter).hint }}
                </p>
              </div>
              <span class="chapter-status" :class="[chapter.status, `chapter-status--${getChapterRuntimeState(chapter).tone}`]">
                {{ getProjectChapterStatusLabel(chapter.status) }}
              </span>
            </div>
            <div class="chapter-stats">
              <span>{{ formatProjectWordCount(chapter.actualWordCount || 0) }}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getProjectNodeStatusLabel, getProjectChapterStatusLabel, formatProjectWordCount } from '../projectDetailFormatting'
import { truncateMarkdown } from '@/utils/markdown'
import { buildGroupedChapters, buildGroupedCharacters, resolveChapterRuntimeState } from '../projectDetailContent'
import ProjectAgentSidebar from '@/components/ProjectAgentSidebar.vue'
import ProjectOutlineSidebar from '@/components/ProjectOutlineSidebar.vue'
import type { Outline, Character, Chapter } from '@/types'
import type { WorkflowPanelNode } from '../projectDetailWorkflow'

interface CharacterGroup {
  type: string
  label: string
  icon: string
  characters: Character[]
}

interface ChapterGroup {
  volumeNumber: number
  label: string
  chapters: Chapter[]
}

interface Props {
  activeTab: string
  tabs: Array<{ id: string; label: string }>
  // Agent tab
  currentAgentNode: WorkflowPanelNode | null
  recentWorkflowNodes: WorkflowPanelNode[]
  upcomingWorkflowNodes: WorkflowPanelNode[]
  validationIssues: string[]
  currentWorkflowUpdatedLabel: string
  overallProgress: number
  qualityScore: number | null
  reason: string | null
  // Outline tab
  outline: Outline | null
  showOutlineLoading: boolean
  outlinePending: boolean
  // Characters tab
  characters: Character[]
  showCharactersLoading: boolean
  selectedCharacter: Character | null
  groupedCharacters: CharacterGroup[]
  // Chapters tab
  chapters: Chapter[]
  showChaptersLoading: boolean
  selectedChapter: Chapter | null
  showChapterDialog: boolean
  groupedChapters: ChapterGroup[]
  workflowState: {
    currentStep?: number
    currentChapterNumber?: number | null
    currentVolumeNumber?: number | null
    status?: string
  } | null
  project: {
    workflowCurrentChapterNumber?: number | null
    workflowCurrentVolumeNumber?: number | null
    workflowStatus?: string
  } | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'changeTab', tabId: string): void
  (e: 'selectCharacter', character: Character): void
  (e: 'openChapter', chapter: Chapter): void
  (e: 'scrollToOutlineSection', section: 'mainPlot' | 'worldSetting'): void
}>()

function truncateText(text: string, maxLength: number): string {
  if (!text) return ''
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

function getChapterRuntimeState(chapter: Chapter) {
  return resolveChapterRuntimeState({
    chapter,
    currentStep: props.workflowState?.currentStep,
    currentChapterNumber: props.workflowState?.currentChapterNumber ?? props.project?.workflowCurrentChapterNumber,
    currentVolumeNumber: props.workflowState?.currentVolumeNumber ?? props.project?.workflowCurrentVolumeNumber,
    chapterVolumeNumber: chapter.volumeNumber,
    workflowStatus: props.workflowState?.status ?? props.project?.workflowStatus,
  })
}
</script>

<style scoped>
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.55rem;
  align-items: center;
}

.tab {
  padding: 0.68rem 0.95rem;
  border-radius: 999px;
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-base);
}

.tab:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.03);
}

.tab.active {
  color: var(--color-primary);
  border-color: rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.tab-content {
  min-height: 280px;
}

.panel-surface {
  padding: 1rem;
  border-radius: var(--radius-xl);
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.tool-panel {
  max-width: 100%;
}

.agent-sidebar-panel {
  min-height: 0;
}

.loading, .empty-state {
  text-align: center;
  padding: 2.2rem 1rem;
  color: var(--text-secondary);
}

/* Characters */
.characters-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: 600px;
  overflow-y: auto;
}

.character-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.character-group__header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.character-group__icon {
  font-size: 1rem;
}

.character-group__title {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-primary);
}

.character-group__count {
  margin-left: auto;
  padding: 0.15rem 0.5rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 999px;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.character-group__list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-left: 0.5rem;
}

.character-card {
  background: rgba(255, 255, 255, 0.02);
  padding: 0.9rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.character-card--compact {
  padding: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.character-card--compact:hover {
  border-color: var(--color-primary);
}

.character-card--active {
  border-color: rgba(221, 210, 194, 0.42);
  background: rgba(255, 255, 255, 0.05);
}

.character-card__name {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}

.character-card__profile {
  color: var(--text-secondary);
  font-size: 0.85rem;
  margin: 0;
  line-height: 1.6;
}

.character-card__quality {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

/* Chapters */
.chapters-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.chapters-list--sidebar {
  max-width: 100%;
  margin: 0;
  padding: 0.9rem;
}

.chapter-volume-group {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.chapter-volume-group__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.35rem 0.2rem;
  color: var(--text-secondary);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.chapter-volume-group__header strong {
  color: var(--text-primary);
  font-size: 0.92rem;
}

.chapter-volume-group__header span {
  font-size: 0.78rem;
  color: var(--text-tertiary);
}

.chapter-volume-group__list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.chapter-item {
  position: relative;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.02);
  padding: 0.88rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s;
}

.chapter-item--live {
  overflow: hidden;
}

.chapter-item--live::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(120deg, transparent 10%, rgba(221, 185, 124, 0.06) 50%, transparent 90%);
  transform: translateX(-100%);
  animation: workflow-sheen 8.5s linear infinite;
  pointer-events: none;
}

.chapter-item:hover {
  border-color: var(--color-primary);
}

.chapter-item--active {
  border-color: rgba(221, 210, 194, 0.42);
  background: rgba(255, 255, 255, 0.05);
}

.chapter-item--live .chapter-number {
  animation: workflow-breathe-text 2.8s ease-in-out infinite;
}

.chapter-info {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}

.chapter-copy {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.chapter-copy__title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.chapter-number {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  min-width: 80px;
}

.chapter-info h4 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.04rem;
}

.chapter-runtime-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.5rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
}

.chapter-runtime-badge--planning {
  color: #e7d3a6;
  border-color: rgba(231, 211, 166, 0.24);
  background: rgba(231, 211, 166, 0.1);
  box-shadow: 0 0 14px rgba(231, 211, 166, 0.1);
}

.chapter-runtime-badge--writing {
  color: #ffd89a;
  border-color: rgba(255, 216, 154, 0.26);
  background: rgba(255, 216, 154, 0.12);
  box-shadow: 0 0 16px rgba(255, 216, 154, 0.12);
}

.chapter-runtime-badge--queued {
  color: #9fb4c9;
  border-color: rgba(159, 180, 201, 0.22);
  background: rgba(159, 180, 201, 0.1);
}

.chapter-hint {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 0.8125rem;
}

.chapter-hint--planning {
  color: #e7d3a6;
}

.chapter-hint--writing {
  color: #ffd89a;
}

.chapter-hint--queued {
  color: #9fb4c9;
}

.chapter-item--locked {
  opacity: 0.82;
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

.chapter-status--planning,
.chapter-status--writing {
  box-shadow: 0 0 0 1px rgba(221, 185, 124, 0.12);
}

.chapter-status--queued {
  box-shadow: 0 0 0 1px rgba(159, 180, 201, 0.12);
}

.chapter-stats {
  display: flex;
  gap: 0.5rem;
  color: var(--text-tertiary);
  font-size: 0.8rem;
}

@keyframes workflow-sheen {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}

@keyframes workflow-breathe-text {
  0%, 100% {
    text-shadow: 0 0 0 rgba(221, 185, 124, 0);
  }
  50% {
    text-shadow: 0 0 14px rgba(221, 185, 124, 0.24);
  }
}

@media (max-width: 980px) {
  .chapter-info {
    flex-wrap: wrap;
  }
}
</style>