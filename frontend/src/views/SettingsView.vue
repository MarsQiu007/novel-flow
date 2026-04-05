<template>
  <div class="settings">
    <div class="settings-header">
      <button @click="goBack" class="btn-back">← 返回</button>
      <h1>全局设置</h1>
    </div>

    <div v-if="settingsStore.isLoading" class="loading">
      加载中...
    </div>

    <div v-else-if="settingsStore.error" class="error">
      错误: {{ settingsStore.error }}
    </div>

    <div v-else class="settings-content">
      <!-- Model Configuration Section -->
      <section class="settings-section">
        <h2>模型配置</h2>
        <p class="section-desc">选择生成内容时使用的AI模型</p>

        <div class="form-group">
          <label for="outlineModel">大纲模型</label>
          <select id="outlineModel" v-model="settingsStore.models.outlineModel">
            <option v-for="model in settingsStore.availableModels" :key="model.id" :value="model.model_name">
              {{ model.model_name }} ({{ model.model_provider }})
            </option>
          </select>
          <span class="hint">用于生成小说大纲和世界观设定</span>
        </div>

        <div class="form-group">
          <label for="characterModel">人物模型</label>
          <select id="characterModel" v-model="settingsStore.models.characterModel">
            <option v-for="model in settingsStore.availableModels" :key="model.id" :value="model.model_name">
              {{ model.model_name }} ({{ model.model_provider }})
            </option>
          </select>
          <span class="hint">用于生成人物设定和关系网络</span>
        </div>

        <div class="form-group">
          <label for="chapterModel">章节模型</label>
          <select id="chapterModel" v-model="settingsStore.chapterModel">
            <option v-for="model in settingsStore.availableModels" :key="model.id" :value="model.model_name">
              {{ model.model_name }} ({{ model.model_provider }})
            </option>
          </select>
          <span class="hint">用于生成章节内容</span>
        </div>

        <div class="form-group">
          <label for="reviewModel">审核模型</label>
          <select id="reviewModel" v-model="settingsStore.reviewModel">
            <option v-for="model in settingsStore.availableModels" :key="model.id" :value="model.model_name">
              {{ model.model_name }} ({{ model.model_provider }})
            </option>
          </select>
          <span class="hint">用于质量检查和内容审核</span>
        </div>

        <!-- TODO: Model Testing UI - User to implement -->
        <div class="model-testing">
          <h3>模型测试</h3>
          <p class="hint">测试模型连接是否正常</p>

          <!--
            USER TASK: Implement model testing UI logic

            Requirements:
            1. Add a test button for each selected model
            2. Show testing status (idle/testing/success/failed)
            3. Display response time and error messages
            4. Handle edge cases (no model selected, API key missing, network errors)

            Use settingsStore.testModel(modelId) method
            Example: const result = await settingsStore.testModel(model.id)

            Consider UX: disable test button while testing, show spinner,
            display clear success/error states
          -->

          <button @click="testSelectedModels" class="btn-test">
            🧪 测试所有已选模型
          </button>
          <div v-if="testResults.length > 0" class="test-results">
            <div v-for="result in testResults" :key="result.modelName" class="test-result">
              <span class="model-name">{{ result.modelName }}</span>
              <span :class="['status', result.connected ? 'success' : 'failed']">
                {{ result.connected ? '✅ 成功' : '❌ 失败' }}
              </span>
              <span class="response-time">{{ result.response_time_ms }}ms</span>
              <span v-if="result.error" class="error-message">{{ result.error }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Model Management Section -->
      <section class="settings-section">
        <h2>模型管理</h2>
        <p class="section-desc">添加和管理可用的AI模型配置</p>

        <div class="model-list">
          <div v-for="model in settingsStore.availableModels" :key="model.id" class="model-item">
            <div class="model-info">
              <span class="model-name">{{ model.model_name }}</span>
              <span class="model-provider">{{ model.model_provider }}</span>
              <span class="model-endpoint">{{ model.api_endpoint }}</span>
            </div>
            <div class="model-actions">
              <button @click="testSingleModel(model)" class="btn-small">测试</button>
              <button @click="deleteModel(model.id)" class="btn-small btn-danger">删除</button>
            </div>
          </div>
        </div>

        <button @click="showAddModelDialog" class="btn-secondary">+ 添加新模型</button>
      </section>

      <!-- Export Settings Section -->
      <section class="settings-section">
        <h2>导出设置</h2>
        <p class="section-desc">配置默认导出格式和目录</p>

        <div class="form-group">
          <label for="defaultExportFormat">默认导出格式</label>
          <select id="defaultExportFormat" v-model="settingsStore.output.defaultFormat">
            <option value="markdown">Markdown (.md)</option>
            <option value="txt">纯文本 (.txt)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="defaultOutputDir">默认输出目录</label>
          <div class="directory-input-group">
            <input
              id="defaultOutputDir"
              v-model="settingsStore.output.defaultDirectory"
              type="text"
              placeholder="点击浏览选择目录..."
              readonly
            />
            <button @click="showDirectoryBrowser" class="btn-browse">浏览...</button>
          </div>
          <span class="hint">新建项目时的默认输出目录</span>
        </div>
      </section>

      <div class="form-actions">
        <button @click="resetSettings" class="btn-secondary" :disabled="settingsStore.isLoading">
          重置默认
        </button>
        <button @click="saveSettings" class="btn-primary" :disabled="settingsStore.isLoading">
          保存设置
        </button>
      </div>
    </div>

    <!-- Directory Browser Modal -->
    <div v-if="showBrowser" class="modal-overlay" @click.self="closeDirectoryBrowser">
      <div class="modal-content">
        <DirectoryBrowser
          @select="handleDirectorySelect"
          @cancel="closeDirectoryBrowser"
        />
      </div>
    </div>

    <!-- Add Model Dialog -->
    <AddModelDialog
      :visible="showAddModel"
      @submit="handleAddModelSubmit"
      @cancel="closeAddModelDialog"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '@/stores/settings'
import DirectoryBrowser from '@/components/DirectoryBrowser.vue'
import AddModelDialog from '@/components/AddModelDialog.vue'

const router = useRouter()
const settingsStore = useSettingsStore()

const showBrowser = ref(false)
const showAddModel = ref(false)
const testResults = ref<Array<{
  modelName: string
  connected: boolean
  response_time_ms: number
  error?: string
}>>([])

onMounted(async () => {
  await settingsStore.loadSettings()
})

async function saveSettings() {
  const success = await settingsStore.saveSettings()
  if (success) {
    alert('设置已保存')
  } else {
    alert('保存失败: ' + settingsStore.error)
  }
}

async function resetSettings() {
  if (confirm('确定要重置所有设置为默认值吗？')) {
    await settingsStore.resetSettings()
    alert('设置已重置')
  }
}

function showDirectoryBrowser() {
  showBrowser.value = true
}

function closeDirectoryBrowser() {
  showBrowser.value = false
}

function handleDirectorySelect(path: string) {
  settingsStore.output.defaultDirectory = path
  closeDirectoryBrowser()
}

function showAddModelDialog() {
  showAddModel.value = true
}

function closeAddModelDialog() {
  showAddModel.value = false
}

async function handleAddModelSubmit(modelData: any) {
  try {
    await settingsStore.addModel(modelData)
    closeAddModelDialog()
    alert('✅ 模型添加成功！')
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error'
    alert(`❌ 添加失败: ${errorMsg}`)
  }
}

async function testSingleModel(model: any) {
  const result = await settingsStore.testModel(model.id)
  alert(result.connected
    ? `✅ 测试成功！响应时间: ${result.response_time_ms}ms`
    : `❌ 测试失败: ${result.error}`
  )
}

async function deleteModel(modelId: number) {
  if (confirm('确定要删除这个模型配置吗？')) {
    await settingsStore.deleteModel(modelId)
  }
}

// TODO: User to implement this function
async function testSelectedModels() {
  /*
    USER IMPLEMENTATION TASK:

    Requirements:
    1. Get all selected models from settingsStore.models
    2. Find their IDs from settingsStore.availableModels
    3. Test each model sequentially
    4. Show progress indicator
    5. Display results in testResults ref
    6. Handle errors gracefully

    Example implementation skeleton:
  */
  testResults.value = []

  const selectedModels = [
    settingsStore.models.outlineModel,
    settingsStore.models.characterModel,
    settingsStore.models.contentModel,
    settingsStore.models.qualityModel
  ].filter((v, i, a) => a.indexOf(v) === i) // Dedupe

  for (const modelName of selectedModels) {
    const model = settingsStore.availableModels.find(m => m.model_name === modelName)
    if (model) {
      const result = await settingsStore.testModel(model.id)
      testResults.value.push({
        modelName: model.model_name,
        ...result
      })
    }
  }
}

function goBack() {
  router.push('/')
}
</script>

<style scoped>
.settings {
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
}

.settings-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
}

.btn-back {
  background: none;
  border: none;
  color: #42b883;
  font-size: 1rem;
  cursor: pointer;
  padding: 0.5rem;
  transition: color 0.2s;
}

.btn-back:hover {
  color: #35495e;
}

h1 {
  color: #35495e;
  margin: 0;
}

h2 {
  color: #35495e;
  margin-bottom: 0.5rem;
}

.loading,
.error {
  text-align: center;
  padding: 2rem;
  font-size: 1.1rem;
}

.error {
  color: #e74c3c;
}

.settings-content {
  background: #f9f9f9;
  padding: 2rem;
  border-radius: 12px;
}

.settings-section {
  margin-bottom: 2.5rem;
}

.section-desc {
  color: #888;
  font-size: 0.9rem;
  margin-bottom: 1.5rem;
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
.form-group select {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 1rem;
  transition: border-color 0.2s;
  background: white;
  color: #2c3e50;
  caret-color: #42b883;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #42b883;
  color: #2c3e50;
  caret-color: #42b883;
}

.form-group input::placeholder {
  color: #bbb;
}

.form-group input::-webkit-input-placeholder {
  color: #bbb;
}

.form-group input::-moz-placeholder {
  color: #bbb;
}

.hint {
  display: block;
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #888;
}

.directory-input-group {
  display: flex;
  gap: 0.5rem;
}

.directory-input-group input {
  flex: 1;
}

.btn-browse {
  padding: 0.75rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-browse:hover {
  border-color: #42b883;
  color: #42b883;
}

.form-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #ddd;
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

.btn-secondary:hover:not(:disabled) {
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

.btn-secondary:disabled,
.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-test {
  padding: 0.75rem 1.5rem;
  border: 1px solid #42b883;
  border-radius: 6px;
  background: white;
  color: #42b883;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: 1rem;
}

.btn-test:hover {
  background: #42b883;
  color: white;
}

.test-results {
  margin-top: 1rem;
  padding: 1rem;
  background: white;
  border-radius: 6px;
  border: 1px solid #ddd;
}

.test-result {
  display: flex;
  gap: 1rem;
  padding: 0.5rem;
  border-bottom: 1px solid #f0f0f0;
}

.test-result:last-child {
  border-bottom: none;
}

.status.success {
  color: #42b883;
  font-weight: 600;
}

.status.failed {
  color: #e74c3c;
  font-weight: 600;
}

.response-time {
  color: #888;
  font-size: 0.9rem;
}

.error-message {
  color: #e74c3c;
  font-size: 0.9rem;
}

.model-testing {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid #ddd;
}

.model-testing h3 {
  margin-bottom: 0.5rem;
  color: #35495e;
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.model-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: white;
  border: 1px solid #ddd;
  border-radius: 6px;
}

.model-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.model-info .model-name {
  font-weight: 600;
  color: #35495e;
}

.model-info .model-provider,
.model-info .model-endpoint {
  font-size: 0.85rem;
  color: #888;
}

.model-actions {
  display: flex;
  gap: 0.5rem;
}

.btn-small {
  padding: 0.4rem 0.8rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: white;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.btn-small:hover {
  border-color: #42b883;
  color: #42b883;
}

.btn-small.btn-danger {
  border-color: #e74c3c;
  color: #e74c3c;
}

.btn-small.btn-danger:hover {
  background: #e74c3c;
  color: white;
}

.modal-overlay {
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

.modal-content {
  background: white;
  border-radius: 8px;
  padding: 2rem;
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
}

.modal-content h2 {
  margin-bottom: 1.5rem;
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: #ccc;
}
</style>