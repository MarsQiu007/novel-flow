<template>
  <div class="bookshelf page-shell">
    <section class="bookshelf-header card">
      <div>
        <p class="bookshelf-header__eyebrow">Project archive</p>
        <h2>把所有小说项目放进同一张可检索的创作地图。</h2>
        <p>
          搜索、筛选、查看工作流进度、导出成品与清理旧项目都在这里完成。
        </p>
      </div>

      <div class="header-actions">
        <button @click="goToNewProject" class="btn btn-primary">
          ✨ 新建小说
        </button>
      </div>
    </section>

    <section class="filters card">
      <div class="filters__group">
        <label class="filters__label" for="searchProjects">搜索项目</label>
        <input
          id="searchProjects"
          v-model="searchQuery"
          type="text"
          placeholder="搜索小说名称..."
          class="search-input"
        />
      </div>

      <div class="filters__group filters__group--compact">
        <label class="filters__label" for="statusFilter">状态筛选</label>
        <select id="statusFilter" v-model="statusFilter" class="status-filter">
          <option value="all">全部状态</option>
          <option value="in_progress">创作中</option>
          <option value="completed">已完成</option>
          <option value="paused">已暂停</option>
        </select>
      </div>
    </section>

    <div v-if="loading" class="loading">
      加载中...
    </div>

    <div v-else-if="filteredProjects.length === 0" class="empty-state bookshelf-empty card">
      <p>还没有任何小说项目</p>
      <button @click="goToNewProject" class="btn btn-secondary">
        开始创作第一部小说
      </button>
    </div>

    <section v-else class="projects-grid editor-surface">
      <article
        v-for="project in filteredProjects"
        :key="project.id"
        class="project-card"
        @click="goToProject(project.id)"
      >
        <div class="project-card__top">
          <div>
            <p class="project-card__genre">{{ project.genre }}</p>
            <h3>{{ project.name }}</h3>
          </div>
          <span :class="['status-badge', project.status]">
            {{ getStatusLabel(project.status) }}
          </span>
        </div>

        <div v-if="project.workflowStatus" class="workflow-chip">
          <span class="workflow-chip__label">工作流</span>
          <span class="workflow-chip__value">{{ getWorkflowStatusLabel(project.workflowStatus) }}</span>
          <span class="workflow-chip__progress">{{ project.workflowProgress ?? 0 }}%</span>
        </div>

        <div class="project-card__stats">
          <div>
            <span>字数</span>
            <strong>{{ formatWordCount(project.actualWordCount) }}</strong>
          </div>
          <div>
            <span>目标</span>
            <strong>{{ formatWordCount(project.targetWordCountOptimal) }}</strong>
          </div>
          <div>
            <span>创建于</span>
            <strong>{{ formatDate(project.createdAt) }}</strong>
          </div>
        </div>

        <div class="project-card__body">
          <p v-if="project.workflowStatus" class="workflow-status">
            工作流：{{ getWorkflowStatusLabel(project.workflowStatus) }}
            <span v-if="project.workflowStep"> · {{ getWorkflowStepLabel(project.workflowStep) }}</span>
          </p>
          <p v-if="project.workflowUpdatedAt" class="workflow-updated-at">
            最近更新：{{ formatDateTime(project.workflowUpdatedAt) }}
          </p>
          <p v-if="project.workflowReason && ['failed', 'paused'].includes(project.workflowStatus || '')" class="workflow-reason">
            原因：{{ project.workflowReason }}
          </p>
        </div>

        <div class="progress-bar project-card__progress">
          <div class="progress-fill" :style="{ width: calculateProgress(project) + '%' }"></div>
        </div>

        <div class="card-actions" @click.stop>
          <button @click="exportProject(project)" class="btn-icon" title="导出">
            📤
          </button>
          <button @click="confirmDelete(project)" class="btn-icon danger" title="删除">
            🗑️
          </button>
        </div>
      </article>
    </section>

    <div v-if="showDeleteDialog" class="dialog-overlay" @click="cancelDelete">
      <div class="dialog delete-dialog" @click.stop>
        <h2>确认删除</h2>
        <p>确定要删除《{{ projectToDelete?.name }}》吗？</p>
        <p class="warning">此操作不可恢复。</p>
        <div class="dialog-actions">
          <button @click="cancelDelete" class="btn btn-secondary">取消</button>
          <button @click="deleteProject" class="btn btn-danger">删除</button>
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
import { getWorkflowStepLabel } from '@/utils/workflow'

const router = useRouter()
const projectStore = useProjectStore()
const { projects } = storeToRefs(projectStore)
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
  await loadProjects()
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

function goToNewProject() {
  router.push('/project/new')
}

function goToProject(id: number) {
  router.push(`/project/${id}`)
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    in_progress: '创作中',
    completed: '已完成',
    paused: '已暂停'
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
.page-shell {
  display: grid;
  gap: 1rem;
}

.bookshelf-header {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 1rem;
}

.bookshelf-header__eyebrow {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  margin-bottom: 0.55rem;
}

.bookshelf-header h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.8rem, 3.4vw, 2.5rem);
  line-height: 1;
}

.bookshelf-header p:last-child {
  margin-top: 0.45rem;
  color: var(--text-secondary);
  max-width: 56ch;
  font-size: 0.95rem;
}

.filters {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(220px, 0.6fr);
  gap: 0.8rem;
  align-items: end;
}

.filters__group {
  display: grid;
  gap: 0.55rem;
}

.filters__label {
  font-size: 0.84rem;
  color: var(--text-muted);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.projects-grid {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0.2rem 1rem;
}

.project-card {
  display: grid;
  gap: 0.65rem;
  padding: 1rem 0.25rem;
  border-radius: 0;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  background: transparent;
  box-shadow: none;
  cursor: pointer;
  transition: transform var(--transition-base), border-color var(--transition-base), box-shadow var(--transition-base);
}

.project-card:hover {
  transform: translateX(2px);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: none;
}

.project-card__top {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.project-card__genre {
  margin: 0 0 0.45rem;
  color: var(--text-muted);
  letter-spacing: 0.14em;
  font-size: 0.76rem;
  text-transform: uppercase;
}

.project-card h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.28rem;
}

.workflow-chip {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.7rem;
  border-radius: 999px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
}

.workflow-chip__label {
  color: var(--text-muted);
}

.workflow-chip__value,
.workflow-chip__progress {
  font-weight: 600;
  color: var(--text-primary);
}

.workflow-chip__progress {
  margin-left: auto;
}

.project-card__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  max-width: 520px;
}

.project-card__stats div {
  display: grid;
  gap: 0.24rem;
  padding: 0.68rem 0.78rem;
  border-radius: 0.9rem;
  background: transparent;
  border: none;
}

.project-card__stats span {
  color: var(--text-muted);
  font-size: 0.78rem;
}

.project-card__stats strong {
  font-size: 0.96rem;
}

.project-card__body {
  display: grid;
  gap: 0.36rem;
  color: var(--text-secondary);
  max-width: 70ch;
}

.workflow-status,
.workflow-updated-at,
.workflow-reason {
  margin: 0;
}

.workflow-updated-at {
  color: var(--text-muted);
  font-size: 0.88rem;
}

.workflow-reason {
  color: var(--color-error);
}

.project-card__progress {
  height: 0.6rem;
}

.status-badge {
  align-self: start;
  padding: 0.38rem 0.72rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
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

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.45rem;
}

.btn-icon {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 999px;
  color: var(--text-primary);
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: background var(--transition-base), transform var(--transition-fast);
}

.btn-icon:hover {
  transform: translateY(-1px);
  background: rgba(255, 255, 255, 0.04);
}

.btn-icon.danger:hover {
  background: rgba(201, 149, 153, 0.08);
}

.bookshelf-empty {
  gap: 1rem;
}

.delete-dialog {
  width: min(460px, 92vw);
  padding: 1.2rem;
}

.delete-dialog h2 {
  margin-bottom: 0.75rem;
}

.delete-dialog p {
  color: var(--text-secondary);
}

.delete-dialog .warning {
  margin-top: 0.4rem;
  color: #ffd8d7;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1.1rem;
}

@media (max-width: 860px) {
  .bookshelf-header,
  .filters,
  .project-card__stats {
    grid-template-columns: 1fr;
  }

  .bookshelf-header {
    align-items: start;
  }

  .project-card__top {
    flex-direction: column;
  }
}
</style>
