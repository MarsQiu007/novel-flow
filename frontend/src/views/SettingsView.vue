<template>
  <div class="settings">
    <div class="settings-header">
      <button @click="goBack" class="btn btn-text">← 返回</button>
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
      <section class="card">
        <h2 class="card-header">模型配置</h2>
        <p class="text-muted mb-md">选择生成内容时使用的AI模型</p>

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

        <!-- Model Testing -->
        <div class="model-testing">
          <h3>模型测试</h3>
          <p class="hint">测试模型连接是否正常</p>
          <p v-if="testProgressMessage" class="test-progress">{{ testProgressMessage }}</p>

          <button @click="testSelectedModels" class="btn btn-secondary" :disabled="isTestingSelectedModels">
            {{ isTestingSelectedModels ? '🧪 测试中...' : '🧪 测试所有已选模型' }}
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
      <section class="card">
        <h2 class="card-header">模型管理</h2>
        <p class="text-muted mb-md">添加和管理可用的AI模型配置</p>

        <div class="model-list">
          <div v-for="model in settingsStore.availableModels" :key="model.id" class="model-item">
            <div class="model-info">
              <span class="model-name">{{ model.model_name }}</span>
              <span class="model-provider">{{ model.model_provider }}</span>
              <span class="model-endpoint">{{ model.api_endpoint }}</span>
            </div>
            <div class="model-actions">
              <button @click="testSingleModel(model)" class="btn btn-sm btn-secondary">测试</button>
              <button @click="deleteModel(model.id)" class="btn btn-sm btn-danger">删除</button>
            </div>
          </div>
        </div>

        <button @click="showAddModelDialog" class="btn btn-secondary">+ 添加新模型</button>
      </section>

      <!-- Export Settings Section -->
      <section class="card">
        <h2 class="card-header">导出设置</h2>
        <p class="text-muted mb-md">配置默认导出格式和目录</p>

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
            <button @click="showDirectoryBrowser" class="btn btn-secondary">浏览...</button>
          </div>
          <span class="hint">新建项目时的默认输出目录</span>
        </div>
      </section>

      <div class="form-actions">
        <button @click="resetSettings" class="btn btn-secondary" :disabled="settingsStore.isLoading">
          重置默认
        </button>
        <button @click="saveSettings" class="btn btn-primary" :disabled="settingsStore.isLoading">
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
const isTestingSelectedModels = ref(false)
const testProgressMessage = ref('')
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

async function testSelectedModels() {
  if (isTestingSelectedModels.value) {
    return
  }

  isTestingSelectedModels.value = true
  testResults.value = []

  const selectedModels = [
    settingsStore.models.outlineModel,
    settingsStore.models.characterModel,
    settingsStore.models.contentModel,
    settingsStore.models.qualityModel
  ].filter((modelName, index, allModels) => Boolean(modelName) && allModels.indexOf(modelName) === index)

  if (selectedModels.length === 0) {
    testProgressMessage.value = '请先选择至少一个模型'
    isTestingSelectedModels.value = false
    return
  }

  try {
    for (const [index, modelName] of selectedModels.entries()) {
      testProgressMessage.value = `正在测试 ${index + 1}/${selectedModels.length}：${modelName}`

      const model = settingsStore.availableModels.find(m => m.model_name === modelName)

      if (!model) {
        testResults.value.push({
          modelName,
          connected: false,
          response_time_ms: 0,
          error: '未找到对应的模型配置，请先添加并保存该模型'
        })
        continue
      }

      try {
        const result = await settingsStore.testModel(model.id)
        testResults.value.push({
          modelName: model.model_name,
          ...result
        })
      } catch (error) {
        testResults.value.push({
          modelName: model.model_name,
          connected: false,
          response_time_ms: 0,
          error: error instanceof Error ? error.message : '测试过程中发生未知错误'
        })
      }
    }

    testProgressMessage.value = `测试完成，共 ${selectedModels.length} 个模型`
  } finally {
    isTestingSelectedModels.value = false
  }
}

function goBack() {
  router.push('/')
}
</script>

<style scoped>
.settings {
  max-width: 900px;
  margin: 0 auto;
  padding: var(--spacing-2xl);
}

.settings-header {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  margin-bottom: var(--spacing-2xl);
}

.settings-header h1 {
  color: var(--text-primary);
  margin: 0;
}

.loading,
.error {
  text-align: center;
  padding: var(--spacing-2xl);
  font-size: var(--font-size-lg);
}

.error {
  color: var(--color-error);
  background-color: var(--bg-secondary);
  border-radius: var(--radius-lg);
}

.settings-content {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.model-testing {
  margin-top: var(--spacing-xl);
  padding-top: var(--spacing-xl);
  border-top: 1px solid var(--border-light);
}

.model-testing h3 {
  margin-bottom: var(--spacing-sm);
  color: var(--text-primary);
}

.test-progress {
  margin: 0 0 var(--spacing-md);
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.test-results {
  margin-top: var(--spacing-md);
  padding: var(--spacing-md);
  background-color: var(--bg-secondary);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
}

.test-result {
  display: flex;
  gap: var(--spacing-md);
  padding: var(--spacing-sm);
  border-bottom: 1px solid var(--border-light);
}

.test-result:last-child {
  border-bottom: none;
}

.status.success {
  color: var(--color-success);
  font-weight: var(--font-weight-semibold);
}

.status.failed {
  color: var(--color-error);
  font-weight: var(--font-weight-semibold);
}

.response-time {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

.error-message {
  color: var(--color-error);
  font-size: var(--font-size-sm);
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-md);
}

.model-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-md);
  background-color: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
}

.model-info {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.model-info .model-name {
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}

.model-info .model-provider,
.model-info .model-endpoint {
  font-size: var(--font-size-sm);
  color: var(--text-muted);
}

.model-actions {
  display: flex;
  gap: var(--spacing-sm);
}

.directory-input-group {
  display: flex;
  gap: var(--spacing-sm);
}

.directory-input-group input {
  flex: 1;
}

.form-actions {
  display: flex;
  gap: var(--spacing-md);
  justify-content: flex-end;
  margin-top: var(--spacing-xl);
  padding-top: var(--spacing-xl);
  border-top: 1px solid var(--border-light);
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
  z-index: var(--z-modal);
}

.modal-content {
  background: var(--bg-primary);
  border-radius: var(--radius-xl);
  padding: var(--spacing-xl);
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: var(--shadow-xl);
}
</style>
