<template>
  <div class="home page-shell">
    <section class="home-panel home-panel--primary card editor-surface">
      <div class="home-panel__header">
        <div>
          <p class="home-panel__eyebrow">工作台</p>
          <h2>从最近的文稿继续。</h2>
        </div>
        <button @click="goToNewProject" class="btn btn-primary">新建项目</button>
      </div>

      <div class="home-hero" v-if="latestProject">
        <div class="home-hero__main">
          <div class="home-hero__meta">
            <span>{{ latestProject.genre }}</span>
            <span>{{ formatWordCount(latestProject.actualWordCount) }}</span>
            <span>{{ formatRelativeTime(latestProject.updatedAt) }}</span>
          </div>
          <h3>{{ latestProject.name }}</h3>
          <p class="home-hero__summary">
            {{ latestProject.userInput || '进入项目后继续查看大纲、人物和章节进度。' }}
          </p>
          <div class="home-hero__actions">
            <button @click="goToProject(latestProject.id)" class="btn btn-primary">继续创作</button>
            <button @click="goToBookshelf" class="btn btn-secondary">打开书架</button>
          </div>
        </div>

        <aside class="home-hero__aside">
          <div class="home-metric">
            <span>状态</span>
            <strong>{{ getStatusLabel(latestProject.status) }}</strong>
          </div>
          <div class="home-metric">
            <span>流程</span>
            <strong>{{ getWorkflowStatusLabel(latestProject.workflowStatus) }}</strong>
          </div>
          <div class="home-metric">
            <span>目标字数</span>
            <strong>{{ formatWordCount(latestProject.targetWordCountOptimal) }}</strong>
          </div>
        </aside>
      </div>

      <div v-else class="empty-state home-empty">
        <p>还没有创建项目，先从一份新文稿开始。</p>
        <button @click="goToNewProject" class="btn btn-secondary">创建第一本小说</button>
      </div>
    </section>

    <section class="home-grid">
      <article class="home-panel card editor-surface">
        <div class="home-panel__header home-panel__header--compact">
          <div>
            <p class="home-panel__eyebrow">最近更新</p>
            <h3>项目列表</h3>
          </div>
          <button @click="goToBookshelf" class="btn btn-text">查看全部</button>
        </div>

        <div v-if="recentProjects.length" class="recent-projects">
          <button
            v-for="project in recentProjects"
            :key="project.id"
            type="button"
            class="recent-project"
            @click="goToProject(project.id)"
          >
            <div>
              <strong>{{ project.name }}</strong>
              <p>{{ project.genre }} · {{ formatWordCount(project.actualWordCount) }}</p>
            </div>
            <span>{{ formatRelativeTime(project.updatedAt) }}</span>
          </button>
        </div>
        <p v-else class="home-panel__hint">项目创建后，这里会显示最近更新的文稿。</p>
      </article>

      <article class="home-panel card editor-surface home-panel--quiet">
        <div class="home-panel__header home-panel__header--compact">
          <div>
            <p class="home-panel__eyebrow">入口</p>
            <h3>常用操作</h3>
          </div>
        </div>

        <div class="quick-actions">
          <button type="button" class="quick-action" @click="goToNewProject">
            <strong>新建项目</strong>
            <span>整理题材、字数和创意前提</span>
          </button>
          <button type="button" class="quick-action" @click="goToBookshelf">
            <strong>整理书架</strong>
            <span>查看进度、导出内容、清理旧稿</span>
          </button>
          <button type="button" class="quick-action" @click="goToSettings">
            <strong>检查设置</strong>
            <span>统一模型映射和输出目录</span>
          </button>
        </div>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useProjectStore } from '@/stores/project'

const router = useRouter()
const projectStore = useProjectStore()
const { projects } = storeToRefs(projectStore)

const sortedProjects = computed(() => [...projects.value].sort((a, b) => b.updatedAt - a.updatedAt))
const latestProject = computed(() => sortedProjects.value[0] ?? null)
const recentProjects = computed(() => sortedProjects.value.slice(0, 4))

onMounted(async () => {
  if (!projects.value.length) {
    await projectStore.fetchProjects()
  }
})

function goToNewProject() {
  router.push('/project/new')
}

function goToBookshelf() {
  router.push('/bookshelf')
}

function goToSettings() {
  router.push('/settings')
}

function goToProject(id: number) {
  router.push(`/project/${id}`)
}

function formatWordCount(count: number): string {
  if (!count) return '0字'
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`
  }

  return `${count}字`
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp
  const hour = 1000 * 60 * 60
  const day = hour * 24

  if (diff < hour) {
    return '刚刚更新'
  }

  if (diff < day) {
    return `${Math.max(1, Math.floor(diff / hour))}小时前`
  }

  return `${Math.max(1, Math.floor(diff / day))}天前`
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
</script>

<style scoped>
.page-shell {
  display: grid;
  gap: 1rem;
}

.home-panel {
  display: grid;
  gap: 1rem;
}

.home-panel--primary {
  padding: 1.2rem;
}

.home-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.home-panel__header--compact {
  align-items: end;
}

.home-panel__eyebrow {
  margin-bottom: 0.35rem;
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.home-panel__header h2,
.home-panel__header h3 {
  margin: 0;
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
}

.home-panel__header h3 {
  font-size: var(--heading-section);
}

.home-panel__hint {
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.home-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(220px, 0.7fr);
  gap: 1rem;
}

.home-hero__main {
  display: grid;
  gap: 0.9rem;
}

.home-hero__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  color: var(--text-muted);
  font-size: var(--text-note);
}

.home-hero__main h3 {
  margin: 0;
  font-size: 1.18rem;
  font-weight: var(--font-weight-semibold);
}

.home-hero__summary {
  max-width: 66ch;
  color: var(--text-secondary);
  line-height: 1.8;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.home-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}

.home-hero__aside {
  display: grid;
  gap: 0.7rem;
}

.home-metric {
  display: grid;
  gap: 0.2rem;
  padding: 0.85rem 0.95rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.home-metric span {
  color: var(--text-muted);
  font-size: var(--text-note);
}

.home-metric strong {
  font-size: var(--heading-card);
}

.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr);
  gap: 1rem;
}

.recent-projects,
.quick-actions {
  display: grid;
  gap: 0.55rem;
}

.recent-project,
.quick-action {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
  padding: 0.88rem 0.95rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition-base), background var(--transition-base), transform var(--transition-fast);
}

.recent-project:hover,
.quick-action:hover {
  transform: translateY(-1px);
  border-color: rgba(216, 200, 178, 0.2);
  background: rgba(255, 255, 255, 0.025);
}

.recent-project strong,
.quick-action strong {
  display: block;
  font-size: var(--heading-card);
}

.recent-project p,
.quick-action span {
  margin-top: 0.2rem;
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.recent-project > span {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: var(--text-note);
}

.home-empty {
  gap: 0.9rem;
}

@media (max-width: 960px) {
  .home-hero,
  .home-grid {
    grid-template-columns: 1fr;
  }

  .home-panel__header,
  .recent-project,
  .quick-action {
    align-items: start;
  }
}
</style>
