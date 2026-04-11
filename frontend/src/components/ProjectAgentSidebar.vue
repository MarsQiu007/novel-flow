<template>
  <div class="agent-status agent-status--sidebar">
    <div class="agent-history__header">
      <strong>当前 Agent</strong>
      <span>{{ currentNode ? '当前焦点' : '等待启动' }}</span>
    </div>

    <template v-if="currentNode">
      <div class="agent-card agent-card--current agent-card--sidebar-focus">
        <div class="agent-header">
          <div>
            <h3>{{ currentNode.label }}</h3>
            <p class="agent-current__hint">{{ currentNode.hint }}</p>
          </div>
          <span :class="['status-badge', currentNode.status]">{{ getNodeStatusLabel(currentNode.status) }}</span>
        </div>

        <div class="agent-progress agent-progress--current">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: `${currentNode.progress}%` }"></div>
          </div>
          <span class="progress-text">{{ currentNode.progress }}%</span>
        </div>

        <div class="agent-focus__metrics agent-focus__metrics--sidebar">
          <div class="agent-focus__metric">
            <span>调用次数</span>
            <strong>{{ currentNode.callCount }}</strong>
          </div>
          <div class="agent-focus__metric">
            <span>整体进度</span>
            <strong>{{ overallProgress }}%</strong>
          </div>
          <div class="agent-focus__metric">
            <span>最近更新</span>
            <strong>{{ updatedLabel }}</strong>
          </div>
          <div class="agent-focus__metric">
            <span>质量分</span>
            <strong>{{ qualityScore ?? '—' }}</strong>
          </div>
        </div>

        <p v-if="reason" class="agent-focus__reason">{{ reason }}</p>
      </div>

      <div v-if="validationIssues.length" class="agent-history">
        <div class="agent-history__header">
          <strong>校验反馈</strong>
          <span>{{ validationIssues.length }} 条</span>
        </div>
        <ul class="workflow-alert__issues">
          <li v-for="(issue, idx) in validationIssues" :key="`sidebar-validation-${idx}`">{{ issue }}</li>
        </ul>
      </div>

      <div v-if="recentNodes.length" class="agent-history">
        <div class="agent-history__header">
          <strong>最近经过的节点</strong>
          <span>{{ recentNodes.length }} 个</span>
        </div>
        <div class="agent-history__list">
          <div v-for="node in recentNodes" :key="`sidebar-recent-${node.nodeId}`" class="agent-history__item">
            <div>
              <strong>{{ node.label }}</strong>
              <p>节点 {{ node.nodeId }} · 已调用 {{ node.callCount }} 次</p>
            </div>
            <span :class="['status-badge', node.status]">{{ getNodeStatusLabel(node.status) }}</span>
          </div>
        </div>
      </div>

      <div v-if="upcomingNodes.length" class="agent-queue">
        <div class="agent-history__header">
          <strong>后续节点</strong>
          <span>{{ upcomingNodes.length }} 个</span>
        </div>
        <div class="agent-queue__chips">
          <span v-for="node in upcomingNodes" :key="`sidebar-next-${node.nodeId}`" class="agent-queue__chip">
            {{ node.nodeId }} · {{ node.label }}
          </span>
        </div>
      </div>
    </template>

    <div v-else class="empty-state">
      <p>当前没有可展示的 Agent。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WorkflowNodeId, AgentStatus } from '@/types'

type WorkflowPanelNodeStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused' | 'rollback'

type WorkflowPanelNode = {
  nodeId: WorkflowNodeId
  step: number
  label: string
  hint: string
  progress: number
  callCount: number
  status: WorkflowPanelNodeStatus
}

interface Props {
  currentNode: WorkflowPanelNode | null
  recentNodes: WorkflowPanelNode[]
  upcomingNodes: WorkflowPanelNode[]
  validationIssues: string[]
  updatedLabel: string
  overallProgress: number
  qualityScore: AgentStatus['qualityScore'] | number | null | undefined
  reason?: string
  getNodeStatusLabel: (status?: WorkflowPanelNodeStatus) => string
}

defineProps<Props>()
</script>

<style scoped>
.agent-status {
  display: grid;
  gap: 0.8rem;
}

.agent-status--sidebar {
  width: 100%;
  min-width: 0;
  overflow: hidden;
}

.agent-history,
.agent-queue {
  display: grid;
  gap: 0.65rem;
  width: 100%;
  min-width: 0;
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

.agent-card {
  width: 100%;
  min-width: 0;
  background: rgba(255, 255, 255, 0.02);
  padding: 0.95rem;
  border-radius: 1.05rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.agent-card--current {
  background: rgba(255, 255, 255, 0.03);
}

.agent-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.agent-header h3 {
  margin: 0;
  font-size: 0.94rem;
}

.agent-current__hint {
  margin: 0 0 0.85rem;
  color: var(--text-secondary);
  line-height: 1.6;
}

.agent-progress--current {
  margin-bottom: 0.35rem;
}

.agent-focus__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
  margin-bottom: 0.8rem;
}

.agent-focus__metric {
  display: grid;
  gap: 0.22rem;
  padding: 0.8rem 0.85rem;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.agent-focus__metric span {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.agent-focus__metric strong {
  color: var(--text-primary);
  font-size: 0.98rem;
}

.agent-focus__reason {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.7;
}

.agent-history__list {
  display: grid;
  gap: 0.45rem;
  width: 100%;
}

.agent-history__item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.72rem 0.8rem;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.04);
  width: 100%;
  min-width: 0;
}

.agent-history__item strong {
  display: block;
  color: var(--text-primary);
}

.agent-history__item p {
  margin: 0.18rem 0 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
}

.agent-queue__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  width: 100%;
}

.agent-queue__chip {
  display: inline-flex;
  align-items: center;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  color: var(--text-secondary);
  font-size: 0.84rem;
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
  display: inline-flex;
  justify-content: flex-end;
  width: 100%;
  color: var(--text-secondary);
  font-size: 0.82rem;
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

.workflow-alert__issues {
  margin: var(--spacing-xs) 0 0;
  padding-left: var(--spacing-md);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .agent-focus__metrics {
    grid-template-columns: 1fr;
  }

  .agent-history__header,
  .agent-history__item,
  .agent-header {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
