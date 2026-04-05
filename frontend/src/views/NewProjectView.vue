<template>
  <div class="new-project">
    <h1>✨ 创建新项目</h1>

    <form @submit.prevent="handleSubmit" class="project-form">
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
        <span class="hint">建议：100万字以上</span>
      </div>

      <div class="form-group">
        <label for="userInput">创意构思</label>
        <textarea
          id="userInput"
          v-model="form.userInput"
          placeholder="描述您的故事创意、核心情节、主角设定等..."
          rows="6"
          required
        ></textarea>
        <span class="hint">详细描述有助于AI生成更符合您期望的内容</span>
      </div>

      <div class="form-group">
        <label for="outputDirectory">输出目录</label>
        <input
          id="outputDirectory"
          v-model="form.outputDirectory"
          type="text"
          placeholder="/path/to/novels/my-novel"
        />
        <span class="hint">小说文件将保存到此目录（留空则使用默认目录）</span>
      </div>

      <div class="form-group">
        <label for="exportFormat">导出格式</label>
        <select id="exportFormat" v-model="form.exportFormat">
          <option value="markdown">Markdown (.md)</option>
          <option value="txt">纯文本 (.txt)</option>
        </select>
        <span class="hint">选择章节内容的导出格式</span>
      </div>

      <div class="form-actions">
        <button type="button" @click="cancel" class="btn-secondary">
          取消
        </button>
        <button type="submit" :disabled="isSubmitting" class="btn-primary">
          {{ isSubmitting ? '创建中...' : '开始创作' }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'

const router = useRouter()
const projectStore = useProjectStore()

const form = reactive({
  name: '',
  genre: '玄幻',
  targetWordCount: 1200000,
  userInput: '',
  outputDirectory: '',
  exportFormat: 'markdown'
})

const isSubmitting = ref(false)

async function handleSubmit() {
  if (isSubmitting.value) return

  isSubmitting.value = true

  try {
    const project = await projectStore.createProject(form)

    // Navigate to project detail to watch Agent creation
    router.push(`/project/${project.id}`)
  } catch (error) {
    console.error('Failed to create project:', error)
    alert('创建项目失败，请重试')
  } finally {
    isSubmitting.value = false
  }
}

function cancel() {
  router.push('/')
}
</script>

<style scoped>
.new-project {
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
}

h1 {
  margin-bottom: 2rem;
  color: #35495e;
}

.project-form {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #35495e;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 1rem;
  transition: border-color 0.2s;
}

.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus {
  outline: none;
  border-color: #42b883;
}

.hint {
  display: block;
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #888;
}

.form-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 2rem;
}

.btn-secondary,
.btn-primary {
  padding: 0.75rem 2rem;
  border-radius: 6px;
  font-size: 1rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-secondary {
  background: white;
  border: 1px solid #ddd;
  color: #666;
}

.btn-secondary:hover {
  border-color: #999;
}

.btn-primary {
  background: #42b883;
  border: none;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #3aa876;
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>