<template>
  <div
    v-if="workflowState"
    class="workflow-summary editor-surface workflow-summary--compact tool-surface editor-sidebar__panel"
    :class="{ 'workflow-summary--live': workflowState.status === 'running' }"
  >
    <div class="workflow-summary__grid">
      <div class="workflow-summary__item">
        <span class="workflow-summary__label">工作流状态</span>
        <strong class="workflow-summary__value">{{ getProjectWorkflowStatusLabel(workflowState.status) }}</strong>
      </div>
      <div class="workflow-summary__item">
        <span class="workflow-summary__label">当前步骤</span>
        <strong class="workflow-summary__value">{{ workflowStepRuntimeLabel || getWorkflowStepLabel(workflowState.currentStep) }}</strong>
      </div>
      <div class="workflow-summary__item">
        <span class="workflow-summary__label">整体进度</span>
        <strong class="workflow-summary__value">{{ workflowState.progress }}%</strong>
      </div>
    </div>
    <div class="workflow-summary__loop">
      <span>{{ workflowCycleDisplay.currentVolumeLabel }}</span>
      <span>{{ workflowCycleDisplay.currentChapterLabel }}</span>
      <span>{{ workflowCycleDisplay.volumeProgressLabel }}</span>
    </div>
    <div class="chapter-loop-timeline">
      <div
        v-for="item in chapterLoopTimeline"
        :key="item.key"
        class="chapter-loop-timeline__item"
        :class="[`chapter-loop-timeline__item--${item.status}`]"
        :title="item.description"
      >
        <span class="chapter-loop-timeline__dot"></span>
        <span class="chapter-loop-timeline__label">{{ item.label }}</span>
      </div>
    </div>
    <div class="progress-bar workflow-summary__progress">
      <div class="progress-fill" :style="{ width: `${workflowState.progress}%` }"></div>
    </div>
    <p v-if="workflowState.reason" class="workflow-summary__reason">
      {{ workflowState.reason }}
    </p>
  </div>

  <div
    v-if="workflowState && ['failed', 'paused', 'rollback'].includes(workflowState.status)"
    :class="['workflow-alert', `workflow-alert--${workflowState.status}`, 'editor-sidebar__panel']"
  >
    <div class="workflow-alert__header">
      <span class="workflow-alert__icon">
        {{ workflowState.status === 'failed' ? '✗' : '!' }}
      </span>
      <span class="workflow-alert__title">
        {{ workflowState.status === 'failed' ? '执行失败' :
           workflowState.status === 'paused' ? '工作流已暂停' : '执行回滚' }}
      </span>
    </div>
    <p class="workflow-alert__reason">
      {{ workflowState.reason || '未知原因' }}
    </p>
    <ul
      v-if="workflowState.validationIssues?.length"
      class="workflow-alert__issues"
    >
      <li
        v-for="(issue, idx) in workflowState.validationIssues"
        :key="idx"
      >{{ issue }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { getProjectWorkflowStatusLabel } from '../projectDetailFormatting'
import { getWorkflowStepLabel } from '@/utils/workflow'
import type { WorkflowStatus } from '@/stores/agent'
import type { WorkflowCycleDisplay, ChapterLoopTimelineItem } from '../projectDetailWorkflow'

interface Props {
  workflowState: WorkflowStatus | null
  workflowStepRuntimeLabel: string | null
  workflowCycleDisplay: WorkflowCycleDisplay
  chapterLoopTimeline: ChapterLoopTimelineItem[]
}

defineProps<Props>()
</script>

<style scoped>
.workflow-summary--compact {
  padding: 0.9rem 1rem;
}

.workflow-summary--live {
  position: relative;
  overflow: hidden;
  border-color: rgba(221, 185, 124, 0.18);
  box-shadow: 0 0 0 1px rgba(221, 185, 124, 0.08), 0 0 28px rgba(221, 185, 124, 0.08);
}

.workflow-summary--live::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 18%, rgba(221, 185, 124, 0.08) 48%, transparent 78%);
  transform: translateX(-100%);
  animation: workflow-sheen 7s linear infinite;
  pointer-events: none;
}

.workflow-summary__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
}

.workflow-summary__item {
  display: grid;
  gap: 0.25rem;
}

.workflow-summary__label {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-summary__value {
  color: var(--text-primary);
  font-size: 1rem;
}

.workflow-summary__loop {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.75rem;
}

.workflow-summary__loop span {
  display: inline-flex;
  align-items: center;
  padding: 0.3rem 0.6rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-summary__progress {
  margin-top: 0.75rem;
}

.workflow-summary__reason {
  margin: 0.5rem 0 0;
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.chapter-loop-timeline {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.45rem;
  margin-top: 0.75rem;
}

.chapter-loop-timeline__item {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 0.28rem;
  padding: 0.48rem 0.35rem 0.4rem;
  border-radius: 0.85rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.chapter-loop-timeline__item:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 0.8rem;
  right: -0.38rem;
  width: 0.76rem;
  height: 1px;
  background: rgba(255, 255, 255, 0.12);
}

.chapter-loop-timeline__dot {
  width: 0.52rem;
  height: 0.52rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  box-shadow: 0 0 0 6px rgba(255, 255, 255, 0.02);
}

.chapter-loop-timeline__label {
  color: var(--text-secondary);
  font-size: 0.72rem;
  text-align: center;
  line-height: 1.35;
}

.chapter-loop-timeline__item--completed {
  border-color: rgba(125, 193, 156, 0.16);
  background: rgba(125, 193, 156, 0.06);
}

.chapter-loop-timeline__item--completed .chapter-loop-timeline__dot {
  background: rgba(125, 193, 156, 0.95);
}

.chapter-loop-timeline__item--active {
  border-color: rgba(221, 185, 124, 0.2);
  background: rgba(221, 185, 124, 0.08);
  box-shadow: 0 0 18px rgba(221, 185, 124, 0.08);
}

.chapter-loop-timeline__item--active .chapter-loop-timeline__dot {
  background: rgba(221, 185, 124, 0.96);
  animation: workflow-breathe-text 2.8s ease-in-out infinite;
}

.chapter-loop-timeline__item--active .chapter-loop-timeline__label {
  color: var(--text-primary);
}

.workflow-alert {
  padding: var(--spacing-md);
  border-radius: var(--radius-xl);
  border: 1px solid var(--border-light);
  border-left-width: 3px;
  max-width: 100%;
}

.workflow-alert--failed {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(201, 149, 153, 0.24);
}

.workflow-alert--paused {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(208, 192, 161, 0.24);
}

.workflow-alert--rollback {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(158, 178, 200, 0.22);
}

.workflow-alert__header {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-xs);
}

.workflow-alert__icon {
  font-weight: var(--font-weight-bold);
}

.workflow-alert__title {
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}

.workflow-alert__reason {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  margin: 0;
}

.workflow-alert__issues {
  margin: var(--spacing-xs) 0 0;
  padding-left: var(--spacing-md);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.progress-bar {
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-primary);
  transition: width 0.3s;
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
  .workflow-summary__grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 640px) {
  .workflow-summary__grid {
    grid-template-columns: 1fr;
  }
}
</style>