<template>
  <div class="bookshelf page-shell">
    <section class="bookshelf-header card editor-surface">
      <div>
        <p class="bookshelf-header__eyebrow">书架</p>
        <h2>所有项目都在这里。</h2>
        <p>按名称、状态和最近更新快速找到要继续处理的文稿。</p>
      </div>

      <div class="header-actions">
        <button @click="goToNewProject" class="btn btn-primary">新建小说</button>
      </div>
    </section>

    <section class="filters card editor-surface">
      <div class="filters__group">
        <label class="filters__label" for="searchProjects">搜索项目</label>
        <input
          id="searchProjects"
          v-model="searchQuery"
          type="text"
          placeholder="输入名称或题材"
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

      <div class="filters__summary">
        <span>共 {{ projects.length }} 个项目</span>
        <strong>{{ filteredProjects.length }} 条结果</strong>
      </div>
    </section>

    <div v-if="loading" class="loading">加载中...</div>

    <div v-else-if="filteredProjects.length === 0" class="empty-state bookshelf-empty card editor-surface">
      <p>还没有符合条件的项目。</p>
      <button @click="goToNewProject" class="btn btn-secondary">新建第一部小说</button>
    </div>

    <section v-else class="projects-table card editor-surface">
      <header class="projects-table__head">
        <span>项目</span>
        <span>进度</span>
        <span>最近更新</span>
        <span>操作</span>
      </header>

      <article
        v-for="project in filteredProjects"
        :key="project.id"
        class="project-row"
        @click="goToProject(project.id)"
      >
        <div class="project-row__main">
          <div class="project-row__title">
            <strong>{{ project.name }}</strong>
            <span>{{ project.genre }}</span>
          </div>

          <div class="project-row__meta">
            <span>{{ formatWordCount(project.actualWordCount) }}</span>
            <span>目标 {{ formatWordCount(project.targetWordCountOptimal) }}</span>
            <span :class="['status-badge', project.status]">{{ getStatusLabel(project.status) }}</span>
          </div>

          <p v-if="project.workflowReason && ['failed', 'paused'].includes(project.workflowStatus || '')" class="project-row__reason">
            {{ project.workflowReason }}
          </p>
        </div>

        <div class="project-row__progress">
          <div class="project-row__progress-top">
            <span>{{ getWorkflowStatusLabel(project.workflowStatus) }}</span>
            <strong>{{ calculateProgress(project) }}%</strong>
          </div>
          <div class="progress-bar project-row__bar">
            <div class="progress-fill" :style="{ width: `${calculateProgress(project)}%` }"></div>
          </div>
          <p v-if="project.workflowStep" class="project-row__hint">{{ getWorkflowStepLabel(project.workflowStep) }}</p>
        </div>

        <div class="project-row__updated">
          <strong>{{ formatDateTime(project.workflowUpdatedAt || project.updatedAt) }}</strong>
          <span>{{ formatDate(project.createdAt) }} 创建</span>
        </div>

        <div class="project-row__actions" @click.stop>
          <button @click="exportProject(project)" class="table-action" title="导出项目">导出</button>
          <button @click="confirmDelete(project)" class="table-action table-action--danger" title="删除项目">删除</button>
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
  return projects.value.filter((project) => {
    const keyword = searchQuery.value.toLowerCase()
    const matchesSearch = project.name.toLowerCase().includes(keyword) || project.genre.toLowerCase().includes(keyword)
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
    paused: '已暂停',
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
  return labels[status || ''] || '未启动'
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
    projects.value = projects.value.filter((p) => p.id !== projectToDelete.value!.id)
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

.bookshelf-header,
.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1rem;
  align-items: end;
}

.bookshelf-header__eyebrow,
.filters__label {
  margin-bottom: 0.35rem;
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.bookshelf-header h2 {
  margin: 0;
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
}

.bookshelf-header p:last-child {
  margin-top: 0.35rem;
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.filters {
  grid-template-columns: minmax(0, 1.4fr) minmax(220px, 0.7fr) auto;
}

.filters__group {
  display: grid;
  gap: 0.5rem;
}

.filters__summary {
  display: grid;
  justify-items: end;
  gap: 0.15rem;
  color: var(--text-muted);
  font-size: var(--text-note);
}

.filters__summary strong {
  color: var(--text-primary);
  font-size: var(--heading-card);
}

.projects-table {
  padding: 0.45rem 1rem;
}

.projects-table__head,
.project-row {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(220px, 0.9fr) minmax(160px, 0.7fr) auto;
  gap: 1rem;
  align-items: center;
}

.projects-table__head {
  padding: 0.6rem 0;
  color: var(--text-muted);
  font-size: var(--text-note);
  letter-spacing: 0.08em;
}

.project-row {
  padding: 1rem 0;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  transition: background var(--transition-base), transform var(--transition-fast);
}

.project-row:hover {
  transform: translateX(2px);
}

.project-row__main,
.project-row__progress,
.project-row__updated {
  display: grid;
  gap: 0.35rem;
}

.project-row__title {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.project-row__title strong {
  font-size: 1rem;
  font-weight: var(--font-weight-semibold);
}

.project-row__title span,
.project-row__meta,
.project-row__updated span,
.project-row__hint {
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.project-row__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.project-row__reason {
  color: var(--color-error);
  font-size: var(--text-note);
}

.project-row__progress-top {
  display: flex;
  justify-content: space-between;
  gap: 0.6rem;
  font-size: var(--text-ui);
  color: var(--text-secondary);
}

.project-row__progress-top strong,
.project-row__updated strong {
  color: var(--text-primary);
  font-size: var(--text-ui);
}

.project-row__bar {
  height: 0.45rem;
}

.project-row__actions {
  display: flex;
  gap: 0.5rem;
}

.table-action {
  padding: 0.46rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: border-color var(--transition-base), color var(--transition-base), background var(--transition-base);
}

.table-action:hover {
  color: var(--text-primary);
  border-color: rgba(216, 200, 178, 0.2);
  background: rgba(255, 255, 255, 0.03);
}

.table-action--danger:hover {
  color: var(--color-error);
  border-color: rgba(201, 149, 153, 0.28);
  background: rgba(201, 149, 153, 0.08);
}

.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.58rem;
  border-radius: 999px;
  font-size: var(--text-note);
  background: rgba(255, 255, 255, 0.05);
}

.status-badge.in_progress {
  color: var(--color-warning);
}

.status-badge.completed {
  color: var(--color-success);
}

.status-badge.paused {
  color: var(--color-neutral);
}

.bookshelf-empty {
  gap: 0.9rem;
}

.delete-dialog {
  width: min(420px, 92vw);
  padding: 1.1rem;
}

.delete-dialog h2 {
  margin-bottom: 0.65rem;
  font-size: var(--heading-section);
}

.delete-dialog p {
  color: var(--text-secondary);
}

.delete-dialog .warning {
  margin-top: 0.3rem;
  color: #ffd8d7;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1rem;
}

@media (max-width: 960px) {
  .bookshelf-header,
  .filters,
  .projects-table__head,
  .project-row {
    grid-template-columns: 1fr;
  }

  .filters__summary,
  .project-row__actions {
    justify-items: start;
  }

  .projects-table__head {
    display: none;
  }
}
</style>
