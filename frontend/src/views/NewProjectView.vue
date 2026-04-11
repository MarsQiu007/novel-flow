<template>
  <div class="new-project page-shell">
    <section class="kickoff card editor-surface">
      <div class="kickoff__intro">
        <p class="kickoff__eyebrow">新建项目</p>
        <h2>先把创作前提写清楚。</h2>
        <p>名称、题材、字数和创意设定会成为后续大纲与正文的起点。</p>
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
              <div class="select-shell">
                <select id="genre" v-model="form.genre" required>
                  <option value="玄幻">玄幻</option>
                  <option value="仙侠">仙侠</option>
                  <option value="都市">都市</option>
                  <option value="历史">历史</option>
                  <option value="科幻">科幻</option>
                  <option value="奇幻">奇幻</option>
                </select>
              </div>
              <span class="hint">用于匹配故事常见节奏与题材基调。</span>
            </div>

            <div class="form-group">
              <label for="targetWordCount">目标字数</label>
              <input
                id="targetWordCount"
                v-model.number="form.targetWordCount"
                type="number"
                placeholder="例如：1200000"
                required
                min="10000"
                step="10000"
              />
              <span class="hint">建议 100 万字以上，便于长线规划。</span>
            </div>
          </div>

          <div class="form-grid form-grid--compact">
            <div class="form-group">
              <label for="chapterWordCountMin">单章最少字数</label>
              <input
                id="chapterWordCountMin"
                v-model.number="form.chapterWordCountMin"
                type="number"
                min="1000"
                step="100"
                required
              />
              <span class="hint">用于约束章节规划与正文生成的下限。</span>
            </div>

            <div class="form-group">
              <label for="chapterWordCountMax">单章最多字数</label>
              <input
                id="chapterWordCountMax"
                v-model.number="form.chapterWordCountMax"
                type="number"
                min="1000"
                step="100"
                required
              />
              <span class="hint">系统会尽量把每章控制在这个区间内。</span>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="userInput">创意构思</label>
          <textarea
            id="userInput"
            v-model="form.userInput"
            placeholder="描述故事背景、主角目标、核心冲突和希望保留的名场面。"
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
            <div class="select-shell">
              <select id="exportFormat" v-model="form.exportFormat">
                <option value="markdown">Markdown (.md)</option>
                <option value="txt">纯文本 (.txt)</option>
              </select>
            </div>
            <span class="hint">决定章节正文最终导出形式。</span>
          </div>
        </div>

        <div class="form-actions">
          <button type="button" @click="cancel" class="btn btn-secondary">取消</button>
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
  chapterWordCountMin: 2800,
  chapterWordCountMax: 4500,
  userInput: '',
  outputDirectory: '',
  exportFormat: 'markdown',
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
    if (form.chapterWordCountMin > form.chapterWordCountMax) {
      alert('单章最少字数不能大于单章最多字数')
      return
    }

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
  width: min(760px, 100%);
  margin: 0 auto;
  display: grid;
  gap: 1.15rem;
  padding: 1.2rem;
}

.kickoff__intro {
  display: grid;
  gap: 0.5rem;
}

.kickoff__eyebrow {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.kickoff__intro h2 {
  margin: 0;
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
}

.kickoff__intro p {
  color: var(--text-secondary);
  font-size: var(--text-ui);
  line-height: 1.7;
}

.kickoff__form {
  display: grid;
  gap: 1rem;
  padding-top: 1rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.kickoff__form .form-group {
  margin-bottom: 0;
}

.form-cluster {
  display: grid;
  gap: 0.95rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
  align-items: start;
}

.form-grid--compact .form-group {
  align-content: start;
}

.form-grid--compact .hint {
  min-height: 1.25rem;
}

.select-shell {
  position: relative;
}

.select-shell::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 1rem;
  width: 0.5rem;
  height: 0.5rem;
  border-right: 1.5px solid rgba(217, 230, 245, 0.72);
  border-bottom: 1.5px solid rgba(217, 230, 245, 0.72);
  transform: translateY(-65%) rotate(45deg);
  pointer-events: none;
}

.select-shell select {
  padding-right: 2.9rem;
  background-image: none;
}

.select-shell select option {
  color: #0f1724;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  margin-top: 0.2rem;
  padding-top: 0.9rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

@media (max-width: 860px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
