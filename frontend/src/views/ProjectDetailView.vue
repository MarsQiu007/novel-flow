<template>
  <div class="project-detail">
    <!-- 标题栏 -->
    <header class="project-header">
      <div class="header-left">
        <button @click="goBack" class="btn-back">← 返回</button>
        <div class="project-info">
          <h1>{{ project?.name || '加载中...' }}</h1>
          <p class="project-meta">
            <span>{{ project?.genre }}</span>
            <span>•</span>
            <span>{{ formatWordCount(project?.targetWordCountOptimal || 0) }}</span>
            <span>•</span>
            <span :class="['status', project?.status]">{{ getStatusLabel(project?.status) }}</span>
          </p>
        </div>
      </div>
      <div class="header-actions">
        <button @click="showChatDialog = true" class="btn-primary">
          💬 与Agent对话
        </button>
      </div>
    </header>

    <!-- Workflow failure/pause/rollback banner -->
    <div
      v-if="agentStore.workflowStatus && ['failed', 'paused', 'rollback'].includes(agentStore.workflowStatus.status)"
      :class="['workflow-alert', `workflow-alert--${agentStore.workflowStatus.status}`]"
    >
      <div class="workflow-alert__header">
        <span class="workflow-alert__icon">
          {{ agentStore.workflowStatus.status === 'failed' ? '✗' : '!' }}
        </span>
        <span class="workflow-alert__title">
          {{ agentStore.workflowStatus.status === 'failed' ? '执行失败' :
             agentStore.workflowStatus.status === 'paused' ? '工作流已暂停' : '执行回滚' }}
        </span>
      </div>
      <p class="workflow-alert__reason">
        {{ agentStore.workflowStatus.reason || '未知原因' }}
      </p>
      <ul
        v-if="agentStore.workflowStatus.validationIssues?.length"
        class="workflow-alert__issues"
      >
        <li
          v-for="(issue, idx) in agentStore.workflowStatus.validationIssues"
          :key="idx"
        >{{ issue }}</li>
      </ul>
    </div>

    <!-- 标签页导航 -->
    <div class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        :class="['tab', { active: activeTab === tab.id }]"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Agent状态面板 -->
    <div v-if="activeTab === 'agents'" class="tab-content">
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
                <div class="progress-fill" :style="{ width: `${agent.progress}%` }"></div>
              </div>
              <span class="progress-text">{{ agent.progress }}%</span>
            </div>
            <div v-if="agent.qualityScore" class="quality-score">
              质量分数: <strong>{{ agent.qualityScore }}/100</strong>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 大纲面板 -->
    <div v-if="activeTab === 'outline'" class="tab-content">
      <div v-if="loadingOutline" class="loading">加载中...</div>
      <div v-else-if="!outline" class="empty-state">
        <p>{{ outlinePending ? '大纲生成中，正在自动刷新...' : '大纲尚未生成' }}</p>
      </div>
      <div v-else class="outline-content">
        <h2>📖 故事大纲</h2>
        <div class="outline-section">
          <h3>主线剧情</h3>
          <p class="outline-text">{{ outline.mainPlot }}</p>
        </div>
        <div class="outline-section">
          <h3>世界观设定</h3>
          <p class="outline-text">{{ outline.worldSetting }}</p>
        </div>
        <div class="outline-meta">
          <span>卷数: {{ outline.volumeCount }}</span>
          <span>章节: {{ outline.totalChapters }}</span>
          <span>质量: {{ outline.qualityScore }}/100</span>
        </div>
      </div>
    </div>

    <!-- 人物面板 -->
    <div v-if="activeTab === 'characters'" class="tab-content">
      <div v-if="loadingCharacters" class="loading">加载中...</div>
      <div v-else-if="characters.length === 0" class="empty-state">
        <p>人物尚未生成</p>
      </div>
      <div v-else class="characters-grid">
        <div v-for="char in characters" :key="char.id" class="character-card">
          <div class="character-type">{{ char.characterType }}</div>
          <h3>{{ char.name }}</h3>
          <p class="character-profile">{{ char.profile?.slice(0, 200) }}...</p>
          <div v-if="char.qualityScore" class="quality-score">
            质量: {{ char.qualityScore }}/100
          </div>
        </div>
      </div>
    </div>

    <!-- 章节面板 -->
    <div v-if="activeTab === 'chapters'" class="tab-content">
      <div v-if="loadingChapters" class="loading">加载中...</div>
      <div v-else-if="chapters.length === 0" class="empty-state">
        <p>章节尚未生成</p>
      </div>
      <div v-else class="chapters-list">
        <div v-for="chapter in chapters" :key="chapter.id" class="chapter-item">
          <div class="chapter-info">
            <span class="chapter-number">
              卷{{ chapter.volumeNumber }}-第{{ chapter.chapterNumber }}章
            </span>
            <h4>{{ chapter.name }}</h4>
            <span class="chapter-status" :class="chapter.status">
              {{ getChapterStatusLabel(chapter.status) }}
            </span>
          </div>
          <div class="chapter-stats">
            <span>{{ formatWordCount(chapter.actualWordCount || 0) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 对话弹窗 -->
    <div v-if="showChatDialog" class="dialog-overlay" @click="showChatDialog = false">
      <div class="chat-dialog" @click.stop>
        <div class="chat-header">
          <h2>💬 与Agent对话</h2>
          <button @click="showChatDialog = false" class="btn-close">×</button>
        </div>
        <div class="chat-messages">
          <div v-for="msg in chatMessages" :key="msg.id" :class="['message', msg.role]">
            <div class="message-content">{{ msg.content }}</div>
          </div>
        </div>
        <div class="chat-input">
          <textarea
            v-model="chatInput"
            placeholder="输入您的要求，例如：修改主角性格、调整剧情走向..."
            @keydown.enter.ctrl="sendChat"
          ></textarea>
          <button @click="sendChat" :disabled="!chatInput.trim()" class="btn-send">
            发送
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useAgentStore } from '@/stores/agent'
import { api, ApiError } from '@/utils/api'
import type { Outline, Character, Chapter } from '@/types'

const route = useRoute()
const router = useRouter()
const projectStore = useProjectStore()
const agentStore = useAgentStore()

const project = computed(() => projectStore.currentProject)
const agents = computed(() => agentStore.agents)

const activeTab = ref('agents')
const tabs = [
  { id: 'agents', label: '🤖 Agent状态' },
  { id: 'outline', label: '📖 大纲' },
  { id: 'characters', label: '👥 人物' },
  { id: 'chapters', label: '📚 章节' }
]

const outline = ref<Outline | null>(null)
const characters = ref<Character[]>([])
const chapters = ref<Chapter[]>([])
const loadingOutline = ref(false)
const loadingCharacters = ref(false)
const loadingChapters = ref(false)
const outlinePending = ref(false)
const outlineRetryCount = ref(0)
const outlineRetryTimer = ref<number | null>(null)

const OUTLINE_RETRY_DELAY = 3000
const MAX_OUTLINE_RETRIES = 20

function isWorkflowActive(status?: string): boolean {
  return status === 'running' || status === 'rollback'
}

function isOutlineExpectedToBeReady(status?: string): boolean {
  return isWorkflowActive(status) || status === 'completed'
}

function normalizeLegacyOutline(raw: any): Outline {
  return {
    id: raw.id,
    projectId: raw.project_id,
    mainPlot: raw.main_plot,
    worldSetting: raw.world_setting,
    volumeCount: raw.volume_count,
    totalChapters: raw.total_chapters,
    qualityScore: raw.quality_score
  }
}

const showChatDialog = ref(false)
const chatInput = ref('')
const chatMessages = ref<Array<{ id: number; role: string; content: string }>>([])

onMounted(async () => {
  const projectId = Number(route.params.id)

  // 初始化WebSocket
  agentStore.initializeWebSocket()
  agentStore.joinProject(projectId)

  // 加载项目详情
  try {
    await projectStore.fetchProject(projectId)
  } catch (error) {
    console.error('Failed to fetch project:', error)
  }

  // 仅在工作流进入可生成阶段后再加载大纲，避免初始 connected 状态触发无效404
  const initialWorkflowStatus = agentStore.workflowStatus?.status
  if (isOutlineExpectedToBeReady(initialWorkflowStatus)) {
    void loadOutline(projectId)
  } else {
    outline.value = null
    outlinePending.value = initialWorkflowStatus === 'connected' || initialWorkflowStatus === 'pending'
  }

  // 加载其他数据
  loadCharacters(projectId)
  loadChapters(projectId)
})

onUnmounted(() => {
  clearOutlineRetryTimer()
  agentStore.leaveProject()
  agentStore.resetAgents()
})

watch(() => agentStore.workflowStatus, (status) => {
  const projectId = Number(route.params.id)

  if (!projectId || !status || status.projectId !== projectId) {
    return
  }

  if (status.status === 'connected' || status.status === 'pending') {
    outlinePending.value = true
    return
  }

  if (status.status === 'failed' || status.status === 'paused') {
    outlinePending.value = false
    clearOutlineRetryTimer()
    return
  }

  if (!isOutlineExpectedToBeReady(status.status)) {
    return
  }

  outlinePending.value = true

  if (!loadingOutline.value) {
    void loadOutline(projectId)
  }
}, { deep: true })

function clearOutlineRetryTimer() {
  if (outlineRetryTimer.value !== null) {
    window.clearTimeout(outlineRetryTimer.value)
    outlineRetryTimer.value = null
  }
}

function scheduleOutlineRetry(projectId: number) {
  const status = agentStore.workflowStatus?.status
  if (!isWorkflowActive(status)) {
    outlinePending.value = false
    clearOutlineRetryTimer()
    return
  }

  if (outlineRetryTimer.value !== null || outlineRetryCount.value >= MAX_OUTLINE_RETRIES) {
    return
  }

  outlineRetryTimer.value = window.setTimeout(() => {
    outlineRetryTimer.value = null
    void loadOutline(projectId)
  }, OUTLINE_RETRY_DELAY)
}

async function loadOutline(projectId: number) {
  if (loadingOutline.value) return

  const workflowStatus = agentStore.workflowStatus?.status
  const shouldSilentNotFound = !isOutlineExpectedToBeReady(workflowStatus)

  loadingOutline.value = true
  try {
    outline.value = await api.get(`/api/projects/${projectId}/outline`, {
      silentErrorStatuses: shouldSilentNotFound ? [404] : []
    })
    outlinePending.value = false
    outlineRetryCount.value = 0
    clearOutlineRetryTimer()
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        const legacyOutline = await api.get(`/api/outlines/${projectId}`, {
          silentErrorStatuses: shouldSilentNotFound ? [404] : []
        })
        outline.value = normalizeLegacyOutline(legacyOutline)
        outlinePending.value = false
        outlineRetryCount.value = 0
        clearOutlineRetryTimer()
      } catch (legacyError: any) {
        if (legacyError instanceof ApiError && legacyError.status === 404) {
          outline.value = null
          outlinePending.value = true
          outlineRetryCount.value += 1
          scheduleOutlineRetry(projectId)
        } else {
          outlinePending.value = false
          clearOutlineRetryTimer()
          console.error('Failed to load outline from fallback endpoint:', legacyError)
        }
      }
    } else {
      outlinePending.value = false
      clearOutlineRetryTimer()
      console.error('Failed to load outline:', error)
    }
  } finally {
    loadingOutline.value = false
  }
}

async function loadCharacters(projectId: number) {
  loadingCharacters.value = true
  try {
    characters.value = await api.get(`/api/projects/${projectId}/characters`)
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      characters.value = []
    } else {
      console.error('Failed to load characters:', error)
    }
  } finally {
    loadingCharacters.value = false
  }
}

async function loadChapters(projectId: number) {
  loadingChapters.value = true
  try {
    chapters.value = await api.get(`/api/projects/${projectId}/chapters`)
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      chapters.value = []
    } else {
      console.error('Failed to load chapters:', error)
    }
  } finally {
    loadingChapters.value = false
  }
}

function goBack() {
  agentStore.disconnectWebSocket()
  projectStore.clearCurrentProject()
  router.push('/bookshelf')
}

function formatWordCount(count: number): string {
  if (!count) return '0字'
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`
  }
  return `${count}字`
}

function getStatusLabel(status?: string): string {
  const labels: Record<string, string> = {
    'idle': '待执行',
    'running': '执行中',
    'completed': '已完成',
    'failed': '失败',
    'in_progress': '创作中',
    'paused': '已暂停'
  }
  return labels[status || ''] || status || '未知'
}

function getChapterStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    'planned': '计划中',
    'in_progress': '创作中',
    'completed': '已完成'
  }
  return labels[status] || status
}

function getAgentLabel(name: string): string {
  const labels: Record<string, string> = {
    'OutlineAgent': '大纲生成',
    'CharacterAgent': '人物设计',
    'VolumeOutlineAgent': '卷规划',
    'ChapterOutlineAgent': '章节规划',
    'ContentGenerationAgent': '内容创作',
    'PlotOptimizationAgent': '情节优化',
    'StyleConsistencyAgent': '风格一致性',
    'CharacterConsistencyAgent': '人物一致性',
    'PolishAgent': '润色',
    'ReaderAgent': '读者评估'
  }
  return labels[name] || name
}

let messageId = 0

async function sendChat() {
  if (!chatInput.value.trim()) return

  const projectId = Number(route.params.id)
  const message = {
    id: ++messageId,
    role: 'user',
    content: chatInput.value.trim()
  }

  chatMessages.value.push(message)
  const userMessage = chatInput.value.trim()
  chatInput.value = ''

  try {
    const data = await api.post(`/api/projects/${projectId}/chat`, {
      message: userMessage,
      history: chatMessages.value.slice(-10).map(m => ({
        role: m.role === 'agent' ? 'assistant' : m.role,
        content: m.content
      }))
    })

    chatMessages.value.push({
      id: ++messageId,
      role: 'agent',
      content: data.response
    })
  } catch (error) {
    console.error('Chat error:', error)
    chatMessages.value.push({
      id: ++messageId,
      role: 'agent',
      content: '抱歉，发生了错误。请稍后重试。'
    })
  }
}
</script>

<style scoped>
.project-detail {
  max-width: 1200px;
  margin: 0 auto;
  padding: 1.5rem;
}

.project-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1.5rem;
}

.header-left {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}

.btn-back {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0.5rem;
  font-size: 1rem;
}

.btn-back:hover {
  color: var(--text-primary);
}

.project-info h1 {
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.project-meta {
  color: var(--text-secondary);
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 0;
}

.project-meta .status {
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
  font-size: 0.875rem;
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

/* Tabs */
.tabs {
  display: flex;
  gap: 0.5rem;
  border-bottom: 1px solid var(--border-light);
  margin-bottom: 1.5rem;
}

.tab {
  padding: 0.75rem 1.5rem;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.tab:hover {
  color: var(--text-primary);
}

.tab.active {
  color: var(--color-primary);
  border-bottom-color: var(--color-primary);
}

.tab-content {
  min-height: 400px;
}

/* Agent Status */
.agent-status h2 {
  margin-bottom: 1rem;
  color: var(--text-primary);
}

.agent-list {
  display: grid;
  gap: 1rem;
}

.agent-card {
  background: var(--bg-secondary);
  padding: 1rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
}

.agent-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.agent-header h3 {
  margin: 0;
  font-size: 1rem;
}

.status-badge {
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
  font-size: 0.75rem;
  font-weight: 500;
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

/* Outline */
.outline-content {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: var(--radius-lg);
}

.outline-content h2 {
  margin: 0 0 1rem 0;
}

.outline-section {
  margin-bottom: 1.5rem;
}

.outline-section h3 {
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.outline-text {
  color: var(--text-secondary);
  line-height: 1.6;
  white-space: pre-wrap;
}

.outline-meta {
  display: flex;
  gap: 1.5rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
}

/* Characters */
.characters-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}

.character-card {
  background: var(--bg-secondary);
  padding: 1rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
}

.character-type {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  margin-bottom: 0.5rem;
}

.character-card h3 {
  margin: 0 0 0.5rem 0;
}

.character-profile {
  color: var(--text-secondary);
  font-size: 0.875rem;
  margin: 0;
}

/* Chapters */
.chapters-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.chapter-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bg-secondary);
  padding: 1rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
  cursor: pointer;
  transition: all 0.2s;
}

.chapter-item:hover {
  border-color: var(--color-primary);
}

.chapter-info {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.chapter-number {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  min-width: 80px;
}

.chapter-info h4 {
  margin: 0;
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

/* Chat Dialog */
.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.chat-dialog {
  background: var(--bg-primary);
  border-radius: var(--radius-lg);
  width: 90%;
  max-width: 600px;
  height: 80vh;
  display: flex;
  flex-direction: column;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid var(--border-light);
}

.chat-header h2 {
  margin: 0;
  font-size: 1.25rem;
}

.btn-close {
  background: transparent;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: var(--text-secondary);
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.message {
  max-width: 80%;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-md);
}

.message.user {
  align-self: flex-end;
  background: var(--color-primary);
  color: white;
}

.message.agent {
  align-self: flex-start;
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.chat-input {
  padding: 1rem;
  border-top: 1px solid var(--border-light);
  display: flex;
  gap: 0.5rem;
}

.chat-input textarea {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  resize: none;
  font-family: inherit;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.btn-send {
  padding: 0.75rem 1.5rem;
  background: var(--color-primary);
  color: white;
  border: none;
  border-radius: var(--radius-md);
  cursor: pointer;
}

.btn-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.loading, .empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-secondary);
}

.quality-score {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-top: 0.5rem;
}

.workflow-alert {
  margin: var(--spacing-md) 0;
  padding: var(--spacing-md);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-light);
}
.workflow-alert--failed {
  background: #fef2f2;
  border-color: var(--color-error);
}
.workflow-alert--paused {
  background: #fffbeb;
  border-color: var(--color-warning);
}
.workflow-alert--rollback {
  background: #fffbeb;
  border-color: var(--color-warning);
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
</style>
