<template>
  <header class="project-header editor-surface">
    <div class="header-left">
      <button @click="goBack" class="btn btn-text btn-back">← 返回</button>
      <div class="project-info">
        <h1>{{ project?.name || '加载中...' }}</h1>
        <p class="project-meta">
          <span>{{ project?.genre }}</span>
          <span>•</span>
          <span>{{ formatProjectWordCount(project?.targetWordCountOptimal || 0) }}</span>
          <span>•</span>
          <span :class="['status', project?.status]">{{ getProjectStatusLabel(project?.status) }}</span>
        </p>
      </div>
    </div>
    <div class="header-actions">
      <button
        v-if="canPauseWorkflow"
        @click="pauseWorkflow"
        :disabled="workflowActionLoading"
        class="btn-secondary"
      >
        {{ workflowActionLoading ? '处理中...' : '暂停工作流' }}
      </button>
      <button
        v-if="canResumeWorkflow"
        @click="resumeWorkflow"
        :disabled="workflowActionLoading"
        class="btn-secondary"
      >
        {{ workflowActionLoading ? '处理中...' : '恢复工作流' }}
      </button>
      <button @click="$emit('openChat')" class="btn-primary">
        💬 与Agent对话
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { formatProjectWordCount, getProjectStatusLabel } from '../projectDetailFormatting'
import type { Project } from '@/types'

interface Props {
  project: Project | null
  canPauseWorkflow: boolean
  canResumeWorkflow: boolean
  workflowActionLoading: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'goBack'): void
  (e: 'pauseWorkflow'): void
  (e: 'resumeWorkflow'): void
  (e: 'openChat'): void
}>()

function goBack() {
  emit('goBack')
}

function pauseWorkflow() {
  emit('pauseWorkflow')
}

function resumeWorkflow() {
  emit('resumeWorkflow')
}
</script>

<style scoped>
.project-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 0.9rem 1rem;
}

.header-left {
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
}

.btn-back {
  padding-inline: 0;
}

.project-info h1 {
  margin: 0 0 0.55rem 0;
  color: var(--text-primary);
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
  line-height: 1.25;
}

.project-meta {
  color: var(--text-secondary);
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 0;
}

.project-meta .status {
  padding: 0.22rem 0.58rem;
  border-radius: 999px;
  font-size: var(--text-note);
  font-weight: var(--font-weight-semibold);
}

.project-meta .status.in_progress {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.project-meta .status.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.project-meta .status.paused {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

@media (max-width: 980px) {
  .project-header {
    flex-direction: column;
  }

  .header-actions {
    flex-wrap: wrap;
  }
}
</style>