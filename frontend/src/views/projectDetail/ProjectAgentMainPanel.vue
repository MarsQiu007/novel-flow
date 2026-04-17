<template>
  <div class="agent-main-panel">
    <div class="agent-status agent-status--main">
      <div class="agent-status__header">
        <div>
          <h2>Agent 执行总览</h2>
          <p>左侧看流程，右侧看当前节点。</p>
        </div>
        <span v-if="workflowState" class="agent-status__step">步骤 {{ workflowState.currentStep }}/8</span>
      </div>

      <div v-if="!workflowState && agents.length === 0 && !workflowOverview" class="empty-state">
        <p>等待 Agent 启动...</p>
      </div>

      <div v-else class="agent-dashboard agent-dashboard--main">
        <div class="agent-dashboard__rail">
          <section class="agent-card agent-card--section">
            <div class="agent-history__header">
              <strong>运行中节点</strong>
              <span>{{ runningWorkflowNodes.length }} 个节点</span>
            </div>

            <div v-if="runningWorkflowNodes.length" class="agent-running-list">
              <article v-for="node in runningWorkflowNodes" :key="`main-running-${node.nodeId}`" class="agent-running-item">
                <div class="agent-running-item__top">
                  <div>
                    <strong>{{ node.label }}</strong>
                    <p>{{ node.hint }}</p>
                  </div>
                  <span :class="['status-badge', node.status]">{{ getProjectNodeStatusLabel(node.status) }}</span>
                </div>

                <div class="agent-progress agent-progress--compact">
                  <div class="progress-bar">
                    <div class="progress-fill" :style="{ width: `${node.progress}%` }"></div>
                  </div>
                  <span class="progress-text">{{ node.progress }}%</span>
                </div>

                <div class="agent-running-item__meta">
                  <span>节点 {{ node.nodeId }}</span>
                  <span>步骤 {{ node.step }}</span>
                  <span>已调用 {{ node.callCount }} 次</span>
                </div>
              </article>
            </div>

            <p v-else class="agent-empty-hint">当前没有运行中的节点，下一次状态推送到达后会自动更新。</p>
          </section>

          <section class="agent-card agent-card--section workflow-rail-card">
            <div class="agent-history__header">
              <strong>流程图</strong>
              <span>{{ completedNodeCount }}/{{ workflowNodes.length }} 节点完成</span>
            </div>

            <div class="workflow-overview__stats">
              <div class="workflow-overview__stat">
                <span class="workflow-overview__label">总调用次数</span>
                <strong class="workflow-overview__value">{{ workflowOverview?.totalIterations ?? totalNodeCalls }}</strong>
              </div>
              <div class="workflow-overview__stat">
                <span class="workflow-overview__label">回滚次数</span>
                <strong class="workflow-overview__value">{{ workflowOverview?.rollbackCount ?? 0 }}</strong>
              </div>
              <div class="workflow-overview__stat">
                <span class="workflow-overview__label">整体进度</span>
                <strong class="workflow-overview__value">{{ workflowState?.progress ?? workflowOverview?.progress ?? 0 }}%</strong>
              </div>
            </div>

            <div class="workflow-cycle-card">
              <div class="workflow-cycle-card__grid">
                <div class="workflow-cycle-card__item">
                  <span class="workflow-cycle-card__label">当前卷</span>
                  <strong class="workflow-cycle-card__value">{{ workflowCycleDisplay.currentVolumeLabel }}</strong>
                </div>
                <div class="workflow-cycle-card__item">
                  <span class="workflow-cycle-card__label">当前章</span>
                  <strong class="workflow-cycle-card__value">{{ workflowCycleDisplay.currentChapterLabel }}</strong>
                </div>
                <div class="workflow-cycle-card__item">
                  <span class="workflow-cycle-card__label">卷内循环</span>
                  <strong class="workflow-cycle-card__value">{{ workflowCycleDisplay.volumeProgressLabel }}</strong>
                </div>
                <div class="workflow-cycle-card__item">
                  <span class="workflow-cycle-card__label">全书章节</span>
                  <strong class="workflow-cycle-card__value">{{ workflowCycleDisplay.chapterProgressLabel }}</strong>
                </div>
              </div>
              <p class="workflow-cycle-card__hint">{{ workflowCycleDisplay.loopHint }}</p>
            </div>

            <div class="workflow-stage-legend">
              <span v-for="group in workflowNodeGroups" :key="`legend-${group.key}`" class="workflow-stage-chip">
                <strong>{{ group.label }}</strong>
                <span>{{ group.description }}</span>
              </span>
            </div>

            <ProjectWorkflowBoard
              :workflow-node-groups="workflowNodeGroups"
              :workflow-stage-meta="workflowStageMeta"
            />
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getProjectNodeStatusLabel } from '../projectDetailFormatting'
import type { WorkflowStatus } from '@/stores/agent'
import type { AgentStatus } from '@/types'
import type { WorkflowOverview } from './types'
import type { WorkflowPanelNode, WorkflowNodeGroup, WorkflowStageKey } from '../projectDetailWorkflow'
import ProjectWorkflowBoard from './ProjectWorkflowBoard.vue'

interface Props {
  workflowState: WorkflowStatus | null
  workflowOverview: WorkflowOverview | null
  agents: AgentStatus[]
  workflowNodes: WorkflowPanelNode[]
  workflowNodeGroups: WorkflowNodeGroup[]
  workflowStageMeta: Record<WorkflowStageKey, { label: string; description: string }>
  workflowCycleDisplay: {
    currentVolumeLabel: string
    currentChapterLabel: string
    volumeProgressLabel: string
    chapterProgressLabel: string
    loopHint: string
  }
  runningWorkflowNodes: WorkflowPanelNode[]
  completedNodeCount: number
  totalNodeCalls: number
}

defineProps<Props>()
</script>

<style scoped>
.agent-main-panel {
  height: 100%;
  width: 100%;
}

.agent-status {
  display: grid;
  gap: 0.9rem;
}

.agent-status--main {
  height: 100%;
  width: 100%;
  max-width: 100%;
  margin: 0;
  padding: 1.6rem 1.8rem;
}

.agent-status__header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: flex-start;
}

.agent-status h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.agent-status__header p {
  margin: 0.3rem 0 0;
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.agent-status__step {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.agent-dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1.18fr) minmax(280px, 0.92fr);
  gap: 1rem;
  align-items: start;
}

.agent-dashboard--main {
  grid-template-columns: 1fr;
}

.agent-dashboard__rail {
  display: grid;
  gap: 1rem;
}

.agent-card--section {
  display: grid;
  gap: 0.85rem;
}

.agent-card {
  background: rgba(255, 255, 255, 0.02);
  padding: 0.9rem;
  border-radius: 1.05rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.agent-history__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.agent-history__header span {
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.agent-empty-hint {
  margin: 0;
  padding: 0.85rem 0.95rem;
  color: var(--text-secondary);
  line-height: 1.7;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px dashed rgba(255, 255, 255, 0.08);
}

.agent-running-list {
  display: grid;
  gap: 0.7rem;
}

.agent-running-item {
  display: grid;
  gap: 0.55rem;
  padding: 0.85rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.agent-running-item__top {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  align-items: flex-start;
}

.agent-running-item__top strong {
  color: var(--text-primary);
}

.agent-running-item__top p {
  margin: 0.2rem 0 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
}

.agent-running-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.agent-progress--compact {
  margin-bottom: 0.2rem;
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

.progress-text {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.status-badge {
  padding: 0.24rem 0.58rem;
  border-radius: 999px;
  font-size: var(--text-note);
  font-weight: var(--font-weight-semibold);
}

.status-badge.running {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.status-badge.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.status-badge.idle {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

.status-badge.failed {
  background: rgba(201, 149, 153, 0.18);
  color: #f3b6bb;
}

.status-badge.paused {
  background: rgba(208, 192, 161, 0.18);
  color: #e7d3a6;
}

.status-badge.rollback {
  background: rgba(158, 178, 200, 0.18);
  color: #c4d7eb;
}

.workflow-overview__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
}

.workflow-overview__stat {
  display: grid;
  gap: 0.25rem;
  padding: 0.85rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.workflow-overview__label {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-overview__value {
  color: var(--text-primary);
  font-size: 1rem;
}

.workflow-cycle-card {
  position: relative;
  display: grid;
  gap: 0.8rem;
  padding: 0.95rem 1rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.025);
  overflow: hidden;
}

.workflow-cycle-card::after {
  content: '';
  position: absolute;
  inset: -20% -10%;
  background:
    radial-gradient(circle at 20% 30%, rgba(221, 185, 124, 0.12), transparent 28%),
    radial-gradient(circle at 78% 68%, rgba(102, 196, 255, 0.08), transparent 24%);
  opacity: 0.92;
  animation: workflow-breathe 4.4s ease-in-out infinite;
  pointer-events: none;
}

.workflow-cycle-card__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.workflow-cycle-card__item {
  display: grid;
  gap: 0.18rem;
}

.workflow-cycle-card__label {
  color: var(--text-tertiary);
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.workflow-cycle-card__value {
  color: var(--text-primary);
  font-size: 0.98rem;
}

.workflow-cycle-card__hint {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
  line-height: 1.6;
}

.workflow-stage-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.workflow-stage-chip {
  display: inline-flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.7rem 0.85rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.workflow-stage-chip strong {
  color: var(--text-primary);
  font-size: 0.85rem;
}

.workflow-stage-chip span {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.empty-state {
  text-align: center;
  padding: 2.2rem 1rem;
  color: var(--text-secondary);
}

@keyframes workflow-breathe {
  0%, 100% {
    transform: scale(0.985);
    opacity: 0.7;
  }
  50% {
    transform: scale(1.015);
    opacity: 1;
  }
}

@media (max-width: 980px) {
  .agent-status__header,
  .workflow-stage__header,
  .agent-running-item__top,
  .agent-history__header {
    flex-direction: column;
    align-items: flex-start;
  }

  .agent-dashboard {
    grid-template-columns: 1fr;
  }

  .workflow-overview__stats,
  .workflow-cycle-card__grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 640px) {
  .workflow-overview__stats,
  .workflow-cycle-card__grid {
    grid-template-columns: 1fr;
  }
}
</style>