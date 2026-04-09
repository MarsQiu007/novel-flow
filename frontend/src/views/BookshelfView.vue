<template>
  <div class="bookshelf">
    <header class="bookshelf-header">
      <h1>📚 我的书架</h1>
      <div class="header-actions">
        <button @click="goToNewProject" class="btn-primary">
          ✨ 新建小说
        </button>
      </div>
    </header>

    <!-- 搜索和筛选 -->
    <div class="filters">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="搜索小说名称..."
        class="search-input"
      />
      <select v-model="statusFilter" class="status-filter">
        <option value="all">全部状态</option>
        <option value="in_progress">创作中</option>
        <option value="completed">已完成</option>
        <option value="paused">已暂停</option>
      </select>
    </div>

    <!-- 项目列表 -->
    <div v-if="loading" class="loading">
      加载中...
    </div>

    <div v-else-if="filteredProjects.length === 0" class="empty-state">
      <p>还没有任何小说项目</p>
      <button @click="goToNewProject" class="btn-secondary">
        开始创作第一部小说
      </button>
    </div>

    <div v-else class="projects-grid">
      <div
        v-for="project in filteredProjects"
        :key="project.id"
        class="project-card"
        @click="goToProject(project.id)"
      >
        <div class="card-header">
          <h3>{{ project.name }}</h3>
          <span :class="['status-badge', project.status]">
            {{ getStatusLabel(project.status) }}
          </span>
        </div>

        <div v-if="project.workflowStatus" class="workflow-chip">
          <span class="workflow-chip__label">工作流</span>
          <span class="workflow-chip__value">{{ getWorkflowStatusLabel(project.workflowStatus) }}</span>
          <span class="workflow-chip__progress">{{ project.workflowProgress ?? 0 }}%</span>
        </div>

        <div class="card-body">
          <p class="genre">{{ project.genre }}</p>
          <p class="word-count">
            {{ formatWordCount(project.actualWordCount) }} /
            {{ formatWordCount(project.targetWordCountOptimal) }}
          </p>
          <p v-if="project.workflowStatus" class="workflow-status">
            工作流：{{ getWorkflowStatusLabel(project.workflowStatus) }}
            <span v-if="project.workflowStep">（{{ getWorkflowStepLabel(project.workflowStep) }}）</span>
          </p>
          <p v-if="project.workflowUpdatedAt" class="workflow-updated-at">
            最近更新：{{ formatDateTime(project.workflowUpdatedAt) }}
          </p>
          <p v-if="project.workflowReason && ['failed', 'paused'].includes(project.workflowStatus || '')" class="workflow-reason">
            原因：{{ project.workflowReason }}
          </p>
          <div class="progress-bar">
            <div
              class="progress-fill"
              :style="{ width: calculateProgress(project) + '%' }"
            ></div>
          </div>
          <p class="created-at">
            创建于 {{ formatDate(project.createdAt) }}
          </p>
        </div>

        <div class="card-actions" @click.stop>
          <button @click="exportProject(project)" class="btn-icon" title="导出">
            📤
          </button>
          <button @click="confirmDelete(project)" class="btn-icon danger" title="删除">
            🗑️
          </button>
        </div>
      </div>
    </div>

    <!-- 删除确认对话框 -->
    <div v-if="showDeleteDialog" class="dialog-overlay" @click="cancelDelete">
      <div class="dialog" @click.stop>
        <h2>确认删除</h2>
        <p>确定要删除《{{ projectToDelete?.name }}》吗？</p>
        <p class="warning">此操作不可恢复！</p>
        <div class="dialog-actions">
          <button @click="cancelDelete" class="btn-secondary">取消</button>
          <button @click="deleteProject" class="btn-danger">删除</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { api } from '@/utils/api'
import type { Project } from '@/types'

type WorkflowStatusType = NonNullable<Project['workflowStatus']>
import { useAgentStore } from '@/stores/agent'

const router = useRouter()
const projectStore = useProjectStore()
const { projects } = storeToRefs(projectStore)
const agentStore = useAgentStore()
const loading = ref(true)
const searchQuery = ref('')
const statusFilter = ref('all')
const showDeleteDialog = ref(false)
const projectToDelete = ref<Project | null>(null)

const filteredProjects = computed(() => {
  return projects.value.filter(project => {
    const matchesSearch = project.name.toLowerCase().includes(searchQuery.value.toLowerCase())
    const matchesStatus = statusFilter.value === 'all' || project.status === statusFilter.value
    return matchesSearch && matchesStatus
  })
})

onMounted(async () => {
  agentStore.initializeWebSocket()

  if (agentStore.socket) {
    agentStore.socket.on('workflow:status', handleWorkflowStatus)
  }

  await loadProjects()
})

onUnmounted(() => {
  if (agentStore.socket) {
    agentStore.socket.off('workflow:status', handleWorkflowStatus)
  }
})

async function loadProjects() {
  try {
    await projectStore.fetchProjects()
  } catch (error) {
    console.error('Failed to load projects:', error)
  } finally {
    loading.value = false
  }
}

function handleWorkflowStatus(payload: any) {
  if (!payload?.projectId) return

  const index = projects.value.findIndex((project) => project.id === payload.projectId)
  if (index < 0) return

  const project = projects.value[index]
  const status = payload.status as WorkflowStatusType
  const progress = typeof payload.progress === 'number'
    ? payload.progress
    : (project.workflowProgress ?? calculateProgress(project))

  const normalizedProjectStatus = status === 'completed'
    ? 'completed'
    : (status === 'paused' || status === 'failed')
      ? 'paused'
      : 'in_progress'

  projects.value[index] = {
    ...project,
    status: normalizedProjectStatus,
    workflowStatus: status,
    workflowStep: payload.currentStep ?? project.workflowStep,
    workflowProgress: Math.max(0, Math.min(100, progress)),
    workflowReason: payload.reason || project.workflowReason,
    workflowUpdatedAt: Date.now()
  }
}

function goToNewProject() {
  router.push('/project/new')
}

function goToProject(id: number) {
  router.push(`/project/${id}`)
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    'in_progress': '创作中',
    'completed': '已完成',
    'paused': '已暂停'
  }
  return labels[status] || status
}

function getWorkflowStatusLabel(status?: string): string {
  const labels: Record<string, string> = {
    pending: '待开始',
    running: '执行中',
    completed: '已完成',
    failed: '失败',
    rollback: '回滚中',
    paused: '已暂停',
    connected: '已连接',
  }
  return labels[status || ''] || status || '未知'
}

function formatWordCount(count: number): string {
  if (!count) return '0字'
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`
  }
  return `${count}字`
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('zh-CN')
}

function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function calculateProgress(project: Project): number {
  if (typeof project.workflowProgress === 'number') {
    return Math.max(0, Math.min(100, Math.round(project.workflowProgress)))
  }

  if (!project.targetWordCountOptimal) return 0
  return Math.min(100, Math.round((project.actualWordCount / project.targetWordCountOptimal) * 100))
}

async function exportProject(project: Project) {
  try {
    const blob = await api.download(`/api/projects/${project.id}/export`)
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${project.name}.zip`
    a.click()
    window.URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Export failed:', error)
    alert('导出失败，请稍后重试')
  }
}

function confirmDelete(project: Project) {
  projectToDelete.value = project
  showDeleteDialog.value = true
}

function cancelDelete() {
  showDeleteDialog.value = false
  projectToDelete.value = null
}

async function deleteProject() {
  if (!projectToDelete.value) return

  try {
    await api.delete(`/api/projects/${projectToDelete.value.id}`)
    projectStore.removeProject(projectToDelete.value.id)
    projects.value = projects.value.filter(p => p.id !== projectToDelete.value!.id)
    showDeleteDialog.value = false
    projectToDelete.value = null
  } catch (error) {
    console.error('Delete failed:', error)
    alert('删除失败，请稍后重试')
  }
}
</script>

<style scoped>
.bookshelf {
  max-width: 1200px;
  margin: 0 auto;
  padding: 2rem;
}

.bookshelf-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
}

.bookshelf-header h1 {
  color: var(--text-primary);
  margin: 0;
}

.header-actions {
  display: flex;
  gap: 1rem;
}

.filters {
  display: flex;
  gap: 1rem;
  margin-bottom: 2rem;
}

.search-input {
  flex: 1;
  padding: 0.75rem 1rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  font-size: 1rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.status-filter {
  padding: 0.75rem 1rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  font-size: 1rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  min-width: 150px;
}

.loading, .empty-state {
  text-align: center;
  padding: 4rem 2rem;
  color: var(--text-secondary);
}

.projects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.5rem;
}

.project-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  padding: 1.5rem;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}

.project-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.workflow-chip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.75rem;
  border-radius: var(--radius-md);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.workflow-chip__label {
  color: var(--text-tertiary);
}

.workflow-chip__value {
  font-weight: 600;
}

.workflow-chip__progress {
  margin-left: auto;
  color: var(--color-primary);
  font-weight: 600;
}

.card-header h3 {
  margin: 0;
  font-size: 1.25rem;
  color: var(--text-primary);
  flex: 1;
  margin-right: 1rem;
  word-break: break-word;
}

.status-badge {
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius-full);
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
}

.status-badge.in_progress {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.status-badge.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.status-badge.paused {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

.card-body {
  color: var(--text-secondary);
}

.genre {
  color: var(--text-tertiary);
  margin: 0 0 0.5rem 0;
}

.word-count {
  margin: 0.5rem 0;
  font-weight: 500;
}

.workflow-status {
  margin: 0.25rem 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.workflow-updated-at {
  margin: 0.125rem 0 0.375rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.workflow-reason {
  margin: 0.25rem 0;
  font-size: 0.8125rem;
  color: var(--color-danger);
  line-height: 1.4;
}

.progress-bar {
  height: 8px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
  margin: 1rem 0;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  border-radius: var(--radius-full);
  transition: width 0.3s;
}

.created-at {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  margin: 0;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-light);
}

.btn-icon {
  background: transparent;
  border: none;
  padding: 0.5rem;
  font-size: 1.25rem;
  cursor: pointer;
  border-radius: var(--radius-md);
  transition: background 0.2s;
}

.btn-icon:hover {
  background: var(--bg-tertiary);
}

.btn-icon.danger:hover {
  background: var(--color-danger-light);
}

/* Dialog */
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

.dialog {
  background: var(--bg-primary);
  padding: 2rem;
  border-radius: var(--radius-lg);
  max-width: 400px;
  width: 90%;
}

.dialog h2 {
  margin: 0 0 1rem 0;
  color: var(--text-primary);
}

.dialog p {
  margin: 0.5rem 0;
  color: var(--text-secondary);
}

.dialog .warning {
  color: var(--color-danger);
  font-weight: 500;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  margin-top: 1.5rem;
}
</style>
