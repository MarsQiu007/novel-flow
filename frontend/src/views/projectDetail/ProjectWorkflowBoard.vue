<template>
  <div class="workflow-board">
    <div class="workflow-board__spine"></div>

    <section
      v-for="(group, groupIndex) in workflowNodeGroups"
      :key="`stage-${group.key}`"
      :class="[
        'workflow-stage',
        `workflow-stage--${getWorkflowGroupStatus(group.nodes)}`,
        { 'workflow-stage--active': isWorkflowGroupActive(group.nodes) },
      ]"
    >
      <div class="workflow-stage__rail">
        <span class="workflow-stage__rail-dot"></span>
        <span
          v-if="groupIndex < workflowNodeGroups.length - 1"
          :class="[
            'workflow-stage__rail-line',
            { 'workflow-stage__rail-line--active': isWorkflowGroupTraversed(group.nodes) || isWorkflowGroupActive(group.nodes) },
          ]"
        ></span>
      </div>

      <div class="workflow-stage__body">
        <div class="workflow-stage__header">
          <div>
            <span class="workflow-stage__eyebrow">阶段 {{ groupIndex + 1 }}</span>
            <strong>{{ group.label }}</strong>
            <p>{{ group.description }}</p>
          </div>
          <div class="workflow-stage__summary">
            <span>{{ getWorkflowGroupCompletedCount(group.nodes) }}/{{ group.nodes.length }} 已完成</span>
            <strong>{{ getWorkflowGroupProgress(group.nodes) }}%</strong>
          </div>
        </div>

        <div class="workflow-stage__nodes workflow-stage__nodes--board">
          <article
            v-for="(node, nodeIndex) in group.nodes"
            :key="`main-${node.nodeId}`"
            :class="['workflow-node', `workflow-node--${node.status}`, { 'workflow-node--current': node.isCurrent }]"
          >
            <div class="workflow-node__anchor"></div>
            <div class="workflow-node__halo"></div>

            <div class="workflow-node__top">
              <div class="workflow-node__title">
                <span class="workflow-node__index">{{ node.nodeId }}</span>
                <div>
                  <span class="workflow-node__stage">{{ workflowStageMeta[node.stage].label }}</span>
                  <strong>{{ node.label }}</strong>
                  <p>{{ node.hint }}</p>
                </div>
              </div>
              <span :class="['status-badge', node.status]">{{ getProjectNodeStatusLabel(node.status) }}</span>
            </div>

            <div class="agent-progress agent-progress--compact">
              <div class="progress-bar">
                <div class="progress-fill" :style="{ width: `${node.progress}%` }"></div>
              </div>
              <span class="progress-text">{{ node.progress }}%</span>
            </div>

            <div class="workflow-node__meta">
              <span>步骤 {{ node.step }}</span>
              <span>已调用 {{ node.callCount }} 次</span>
              <span>{{ node.isCurrent ? '当前焦点' : node.callCount > 0 ? '路径已到达' : '等待流转' }}</span>
            </div>

            <div class="workflow-node__route">
              <span class="workflow-node__route-label">
                {{
                  nodeIndex < group.nodes.length - 1
                    ? '继续推进本阶段'
                    : groupIndex < workflowNodeGroups.length - 1
                      ? '流向下一阶段'
                      : '完成章节输出'
                }}
              </span>
              <span
                :class="[
                  'workflow-node__connector',
                  { 'workflow-node__connector--active': node.callCount > 0 || node.isCurrent },
                ]"
              >
                {{ nodeIndex < group.nodes.length - 1 ? '↓' : groupIndex < workflowNodeGroups.length - 1 ? '↘' : '✓' }}
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { getProjectNodeStatusLabel } from '../projectDetailFormatting'
import {
  getWorkflowGroupCompletedCount,
  getWorkflowGroupProgress,
  getWorkflowGroupStatus,
  isWorkflowGroupActive,
  isWorkflowGroupTraversed,
  type WorkflowPanelNode,
  type WorkflowNodeGroup,
  type WorkflowStageKey,
} from '../projectDetailWorkflow'

interface Props {
  workflowNodeGroups: WorkflowNodeGroup[]
  workflowStageMeta: Record<WorkflowStageKey, { label: string; description: string }>
}

defineProps<Props>()
</script>

<style scoped>
.workflow-board {
  position: relative;
  display: grid;
  gap: 1rem;
  padding-left: 0.2rem;
}

.workflow-board__spine {
  position: absolute;
  left: 1.1rem;
  top: 0.35rem;
  bottom: 0.35rem;
  width: 2px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(221, 185, 124, 0.58), rgba(255, 255, 255, 0.06));
  opacity: 0.45;
}

.workflow-stage {
  position: relative;
  display: grid;
  grid-template-columns: 2.25rem minmax(0, 1fr);
  gap: 0.95rem;
  padding: 0.25rem 0 0.25rem 0;
}

.workflow-stage__rail {
  position: relative;
  display: flex;
  justify-content: center;
}

.workflow-stage__rail-dot {
  position: relative;
  z-index: 2;
  margin-top: 1rem;
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  border: 2px solid rgba(255, 255, 255, 0.28);
  box-shadow: 0 0 0 8px rgba(255, 255, 255, 0.015);
}

.workflow-stage__rail-line {
  position: absolute;
  top: 2rem;
  bottom: -1rem;
  width: 2px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.03));
}

.workflow-stage__rail-line--active {
  background: linear-gradient(180deg, rgba(221, 185, 124, 0.6), rgba(221, 185, 124, 0.08));
}

.workflow-stage__body {
  display: grid;
  gap: 0.9rem;
  padding: 1rem 1rem 1rem 1.05rem;
  border-radius: 1.1rem;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.022), rgba(255, 255, 255, 0.012)),
    rgba(8, 11, 17, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.06);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
}

.workflow-stage--active .workflow-stage__body {
  border-color: rgba(221, 185, 124, 0.22);
  box-shadow: 0 0 0 1px rgba(221, 185, 124, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.workflow-stage--completed .workflow-stage__body {
  border-color: rgba(125, 193, 156, 0.16);
}

.workflow-stage--failed .workflow-stage__body,
.workflow-stage--rollback .workflow-stage__body {
  border-color: rgba(201, 149, 153, 0.2);
}

.workflow-stage--paused .workflow-stage__body {
  border-color: rgba(208, 192, 161, 0.22);
}

.workflow-stage--running .workflow-stage__rail-dot,
.workflow-stage--active .workflow-stage__rail-dot {
  background: rgba(221, 185, 124, 0.9);
  border-color: rgba(255, 235, 198, 0.75);
  box-shadow: 0 0 0 8px rgba(221, 185, 124, 0.14);
}

.workflow-stage--completed .workflow-stage__rail-dot {
  background: rgba(125, 193, 156, 0.9);
  border-color: rgba(201, 242, 221, 0.7);
}

.workflow-stage__header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: flex-start;
}

.workflow-stage__eyebrow {
  display: inline-flex;
  margin-bottom: 0.35rem;
  color: var(--text-tertiary);
  font-size: 0.74rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.workflow-stage__header strong {
  display: block;
  color: var(--text-primary);
}

.workflow-stage__header p {
  margin: 0.18rem 0 0;
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.workflow-stage__header span {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-stage__summary {
  display: grid;
  justify-items: end;
  gap: 0.18rem;
  min-width: 88px;
}

.workflow-stage__summary strong {
  color: var(--text-primary);
  font-size: 1.05rem;
}

.workflow-stage__nodes {
  display: grid;
  gap: 0.7rem;
}

.workflow-stage__nodes--board {
  gap: 0.85rem;
}

.workflow-node {
  position: relative;
  display: grid;
  gap: 0.75rem;
  padding: 1rem 1rem 0.95rem 1rem;
  margin-left: 0;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background:
    radial-gradient(circle at top left, rgba(255, 255, 255, 0.06), transparent 42%),
    rgba(255, 255, 255, 0.015);
  overflow: hidden;
}

.workflow-node::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
}

.workflow-node--current {
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08) inset;
}

.workflow-node--running {
  border-color: rgba(221, 185, 124, 0.28);
  background: rgba(221, 185, 124, 0.08);
}

.workflow-node--running::before,
.workflow-node--current::before {
  background: rgba(221, 185, 124, 0.92);
}

.workflow-node--completed {
  border-color: rgba(125, 193, 156, 0.2);
}

.workflow-node--completed::before {
  background: rgba(125, 193, 156, 0.86);
}

.workflow-node--failed,
.workflow-node--rollback {
  border-color: rgba(201, 149, 153, 0.2);
}

.workflow-node--failed::before,
.workflow-node--rollback::before {
  background: rgba(201, 149, 153, 0.78);
}

.workflow-node--paused {
  border-color: rgba(208, 192, 161, 0.2);
}

.workflow-node--paused::before {
  background: rgba(208, 192, 161, 0.82);
}

.workflow-node__anchor {
  position: absolute;
  left: -0.7rem;
  top: 1.25rem;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.28);
  border: 2px solid rgba(10, 14, 21, 0.9);
  z-index: 2;
}

.workflow-node__halo {
  position: absolute;
  right: -2rem;
  top: -2rem;
  width: 7rem;
  height: 7rem;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(221, 185, 124, 0.12), transparent 68%);
  opacity: 0;
  pointer-events: none;
}

.workflow-node--current .workflow-node__halo,
.workflow-node--running .workflow-node__halo {
  opacity: 1;
}

.workflow-node__top {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  align-items: flex-start;
}

.workflow-node__title {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
}

.workflow-node__title strong {
  display: block;
  color: var(--text-primary);
}

.workflow-node__stage {
  display: inline-block;
  margin-bottom: 0.22rem;
  color: var(--text-tertiary);
  font-size: 0.74rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.workflow-node__title p {
  margin: 0.2rem 0 0;
  color: var(--text-secondary);
  font-size: 0.87rem;
}

.workflow-node__index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 700;
  flex-shrink: 0;
}

.workflow-node__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.workflow-node__route {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
  padding-top: 0.15rem;
  border-top: 1px dashed rgba(255, 255, 255, 0.07);
}

.workflow-node__route-label {
  color: var(--text-tertiary);
  font-size: 0.78rem;
}

.workflow-node__connector {
  width: 1.75rem;
  height: 1.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  color: rgba(255, 255, 255, 0.28);
  font-size: 0.95rem;
}

.workflow-node__connector--active {
  color: var(--color-primary);
  border-color: rgba(221, 185, 124, 0.28);
  background: rgba(221, 185, 124, 0.1);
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

@media (max-width: 980px) {
  .workflow-board {
    padding-left: 0;
  }

  .workflow-board__spine,
  .workflow-stage__rail-line {
    display: none;
  }

  .workflow-stage {
    grid-template-columns: 1fr;
  }

  .workflow-stage__rail {
    display: none;
  }

  .workflow-stage__body {
    padding-left: 0.9rem;
  }

  .workflow-stage__summary {
    justify-items: start;
  }
}
</style>