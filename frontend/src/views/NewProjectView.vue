<template>
  <div class="new-project page-shell">
    <section class="kickoff card">
      <div class="kickoff__intro">
        <p class="kickoff__eyebrow">Draft setup</p>
        <h2>像建立一份文稿那样，先把项目背景整理清楚。</h2>
        <p>
          这里决定故事的起点、规模和导出策略。把创意前提写清楚，后续的大纲与正文会更稳定，也更容易回看。
        </p>
      </div>

      <form @submit.prevent="handleSubmit" class="project-form kickoff__form">
        <div class="form-cluster">
          <div class="form-group">
            <label for="name">小说名称</label>
            <input
              id="name"
              v-model="form.name"
              type="text"
              placeholder="例如：修仙之路"
              required
            />
          </div>

          <div class="form-grid form-grid--compact">
            <div class="form-group">
              <label for="genre">小说类型</label>
              <select id="genre" v-model="form.genre" required>
                <option value="玄幻">玄幻</option>
                <option value="仙侠">仙侠</option>
                <option value="都市">都市</option>
                <option value="历史">历史</option>
                <option value="科幻">科幻</option>
                <option value="奇幻">奇幻</option>
              </select>
            </div>

            <div class="form-group">
              <label for="targetWordCount">目标字数</label>
              <input
                id="targetWordCount"
                v-model.number="form.targetWordCount"
                type="number"
                placeholder="例如：1200000（120万字）"
                required
                min="10000"
                step="10000"
              />
              <span class="hint">建议 100 万字以上，便于长线规划。</span>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="userInput">创意构思</label>
          <textarea
            id="userInput"
            v-model="form.userInput"
            placeholder="描述故事基调、主线冲突、角色关系和想要保留的名场面……"
            rows="8"
            required
          ></textarea>
          <span class="hint">至少写清楚世界观、主角目标和主要矛盾。</span>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label for="outputDirectory">输出目录</label>
            <input
              id="outputDirectory"
              v-model="form.outputDirectory"
              type="text"
              placeholder="/path/to/novels/my-novel"
            />
            <span class="hint">留空则使用全局默认目录。</span>
          </div>

          <div class="form-group">
            <label for="exportFormat">导出格式</label>
            <select id="exportFormat" v-model="form.exportFormat">
              <option value="markdown">Markdown (.md)</option>
              <option value="txt">纯文本 (.txt)</option>
            </select>
            <span class="hint">决定章节正文最终导出形式。</span>
          </div>
        </div>

        <div class="form-actions">
          <button type="button" @click="cancel" class="btn btn-secondary">
            取消
          </button>
          <button type="submit" :disabled="isSubmitting" class="btn btn-primary">
            {{ isSubmitting ? '创建中...' : '开始创作' }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useSettingsStore } from '@/stores/settings'
import { useAgentStore } from '@/stores/agent'
import { ApiError } from '@/utils/api'

const router = useRouter()
const projectStore = useProjectStore()
const settingsStore = useSettingsStore()
const agentStore = useAgentStore()

const form = reactive({
  name: '',
  genre: '玄幻',
  targetWordCount: 1200000,
  userInput: '',
  outputDirectory: '',
  exportFormat: 'markdown'
})

const isSubmitting = ref(false)

onMounted(async () => {
  await settingsStore.loadSettings()

  if (settingsStore.output.defaultDirectory) {
    form.outputDirectory = settingsStore.output.defaultDirectory
  }

  if (settingsStore.output.defaultFormat) {
    form.exportFormat = settingsStore.output.defaultFormat
  }

  agentStore.initializeWebSocket()
})

async function handleSubmit() {
  if (isSubmitting.value) return

  isSubmitting.value = true

  try {
    agentStore.resetAgents()
    const project = await projectStore.createProject(form)
    router.push(`/project/${project.id}`)
  } catch (error) {
    console.error('Failed to create project:', error)

    if (error instanceof ApiError) {
      alert(error.message)
    } else {
      alert('创建项目失败，请重试')
    }
  } finally {
    isSubmitting.value = false
  }
}

function cancel() {
  router.push('/')
}
</script>

<style scoped>
.page-shell {
  display: grid;
}

.kickoff {
  display: grid;
  grid-template-columns: minmax(260px, 0.72fr) minmax(0, 1.18fr);
  gap: 1.5rem;
  padding: 1.55rem;
}

.kickoff__intro {
  display: grid;
  align-content: start;
  gap: 1rem;
}

.kickoff__eyebrow {
  color: var(--text-muted);
  font-size: 0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.kickoff__intro h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.95rem, 3.4vw, 2.95rem);
  line-height: 1.08;
}

.kickoff__intro p {
  color: var(--text-secondary);
  line-height: 1.72;
}

.kickoff__form {
  display: grid;
  gap: 1.1rem;
  padding: 1.3rem 1.35rem;
  border-radius: 1rem;
  background: var(--bg-paper);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.form-cluster {
  display: grid;
  gap: 1rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.95rem;
}

.form-grid--compact {
  align-items: start;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.7rem;
  margin-top: 0.4rem;
  padding-top: 0.9rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

@media (max-width: 980px) {
  .kickoff,
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
