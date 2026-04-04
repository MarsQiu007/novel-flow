<template>
  <div class="project-detail">
    <header class="project-header">
      <h1>{{ project?.name || '加载中...' }}</h1>
      <p class="project-meta">
        <span>{{ project?.genre }}</span>
        <span>•</span>
        <span>{{ formatWordCount(project?.targetWordCount || 0) }}</span>
      </p>
    </header>

    <div class="agent-status">
      <h2>🤖 Agent 执行状态</h2>
      <div v-if="agents.length === 0" class="empty-state">
        <p>等待 Agent 启动...</p>
      </div>
      <div v-else class="agent-list">
        <div v-for="agent in agents" :key="agent.name" class="agent-card">
          <div class="agent-header">
            <h3>{{ getAgentLabel(agent.name) }}</h3>
            <span :class="['status-badge', agent.status]">
              {{ getStatusLabel(agent.status) }}
            </span>
          </div>
          <div class="agent-progress">
            <div class="progress-bar">
              <div
                class="progress-fill"
                :style="{ width: `${agent.progress}%` }"
              ></div>
            </div>
            <span class="progress-text">{{ agent.progress }}%</span>
          </div>
          <div v-if="agent.qualityScore" class="quality-score">
            质量分数: <strong>{{ agent.qualityScore }}/100</strong>
          </div>
          <div v-if="agent.error" class="error-message">
            ❌ {{ agent.error }}
          </div>
        </div>
      </div>
    </div>

    <div v-if="project?.userInput" class="user-input">
      <h2>💡 创意构思</h2>
      <p>{{ project.userInput }}</p>
    </div>

    <div class="actions">
      <button @click="goBack" class="btn-secondary">
        返回首页
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useAgentStore } from '@/stores/agent'

const route = useRoute()
const router = useRouter()
const projectStore = useProjectStore()
const agentStore = useAgentStore()

const project = computed(() => projectStore.currentProject)
const agents = computed(() => agentStore.agents)

onMounted(async () => {
  const projectId = Number(route.params.id)

  // Fetch project details
  try {
    await projectStore.fetchProject(projectId)
  } catch (error) {
    console.error('Failed to fetch project:', error)
  }

  // Initialize WebSocket for real-time updates
  agentStore.initializeWebSocket()
})

onUnmounted(() => {
  agentStore.resetAgents()
})

function goBack() {
  agentStore.disconnectWebSocket()
  projectStore.clearCurrentProject()
  router.push('/')
}

function formatWordCount(count: number): string {
  return `${(count / 10000).toFixed(0)}万字`
}

function getAgentLabel(name: string): string {
  const labels: Record<string, string> = {
    'OutlineAgent': '大纲生成',
    'CharacterAgent': '人物设计',
    'ContentGenerationAgent': '内容创作',
    'QualitySupervisorAgent': '质量监督'
  }
  return labels[name] || name
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    'idle': '待执行',
    'running': '执行中',
    'completed': '已完成',
    'failed': '失败'
  }
  return labels[status] || status
}
</script>

<style scoped>
.project-detail {
  max-width: 1000px;
  margin: 0 auto;
  padding: 2rem;
}

.project-header {
  margin-bottom: 2rem;
}

.project-header h1 {
  margin-bottom: 0.5rem;
  color: #35495e;
}

.project-meta {
  color: #666;
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.agent-status {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
  margin-bottom: 2rem;
}

.agent-status h2 {
  margin-bottom: 1.5rem;
  color: #35495e;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: #888;
}

.agent-list {
  display: grid;
  gap: 1rem;
}

.agent-card {
  background: white;
  padding: 1.5rem;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.agent-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.agent-header h3 {
  margin: 0;
  font-size: 1.1rem;
  color: #35495e;
}

.status-badge {
  padding: 0.25rem 0.75rem;
  border-radius: 12px;
  font-size: 0.85rem;
  font-weight: 600;
}

.status-badge.idle {
  background: #f0f0f0;
  color: #666;
}

.status-badge.running {
  background: #fff3e0;
  color: #f57c00;
}

.status-badge.completed {
  background: #e8f5e9;
  color: #4caf50;
}

.status-badge.failed {
  background: #ffebee;
  color: #f44336;
}

.agent-progress {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #42b883 0%, #3aa876 100%);
  transition: width 0.3s;
}

.progress-text {
  font-size: 0.9rem;
  color: #666;
  min-width: 45px;
  text-align: right;
}

.quality-score {
  font-size: 0.9rem;
  color: #666;
}

.error-message {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: #ffebee;
  border-radius: 4px;
  font-size: 0.9rem;
  color: #c62828;
}

.user-input {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
  margin-bottom: 2rem;
}

.user-input h2 {
  margin-bottom: 1rem;
  color: #35495e;
}

.user-input p {
  color: #666;
  line-height: 1.6;
}

.actions {
  display: flex;
  justify-content: center;
}

.btn-secondary {
  background: white;
  border: 1px solid #ddd;
  color: #666;
  padding: 0.75rem 2rem;
  border-radius: 6px;
  font-size: 1rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary:hover {
  border-color: #999;
}
</style>