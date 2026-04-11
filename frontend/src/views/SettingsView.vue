<template>
  <div class="settings page-shell">
    <section class="settings-hero card editor-surface">
      <div>
        <button @click="goBack" class="btn btn-text settings-hero__back">← 返回</button>
        <p class="settings-hero__eyebrow">全局设置</p>
        <h2>把默认规则统一好。</h2>
        <p>
          模型映射、导出格式和目录策略会直接影响每个项目的起点。
        </p>
      </div>

      <div class="settings-hero__meta">
        <div>
          <span>可用模型</span>
          <strong>{{ settingsStore.availableModels.length }}</strong>
        </div>
        <div>
          <span>默认导出</span>
          <strong>{{ settingsStore.output.defaultFormat.toUpperCase() }}</strong>
        </div>
      </div>
    </section>

    <div v-if="settingsStore.isLoading" class="loading">
      加载中...
    </div>

    <div v-else-if="settingsStore.error" class="error">
      错误: {{ settingsStore.error }}
    </div>

    <div v-else class="settings-content">
      <section class="settings-panel editor-surface">
        <div class="settings-panel__header">
          <div>
            <h3>模型配置</h3>
            <p>按阶段绑定默认模型。</p>
          </div>
        </div>

        <div class="settings-groups">
          <section v-for="group in modelGroups" :key="group.id" class="settings-group">
            <header class="settings-group__header">
              <div>
                <p class="settings-group__eyebrow">{{ group.id }}</p>
                <h4>{{ group.title }}</h4>
              </div>
              <p>{{ group.description }}</p>
            </header>

            <div class="settings-grid">
              <div v-for="item in group.items" :key="item.agentType" class="form-group settings-group__field">
                <label :for="item.agentType">{{ item.label }}</label>
                <select :id="item.agentType" v-model="settingsStore.models[item.agentType].modelName">
                  <option v-for="model in settingsStore.availableModels" :key="model.id" :value="model.model_name">
                    {{ model.model_name }} ({{ model.model_provider }})
                  </option>
                </select>
                <span class="hint">{{ item.description }}</span>
              </div>
            </div>
          </section>
        </div>

        <div class="model-testing">
          <div class="model-testing__header">
            <div>
              <h4>模型测试</h4>
              <p>批量确认已选模型当前是否可连通。</p>
            </div>
            <button @click="testSelectedModels" class="btn btn-secondary" :disabled="isTestingSelectedModels">
              {{ isTestingSelectedModels ? '🧪 测试中...' : '🧪 测试所有已选模型' }}
            </button>
          </div>

          <p v-if="testProgressMessage" class="test-progress">{{ testProgressMessage }}</p>

          <div v-if="testResults.length > 0" class="test-results">
            <div v-for="result in testResults" :key="result.modelName" class="test-result">
              <div>
                <strong class="model-name">{{ result.modelName }}</strong>
                <span class="response-time">{{ result.response_time_ms }}ms</span>
              </div>
              <span :class="['status', result.connected ? 'success' : 'failed']">
                {{ result.connected ? '✅ 成功' : '❌ 失败' }}
              </span>
              <span v-if="result.error" class="error-message">{{ result.error }}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="settings-panel editor-surface">
        <div class="settings-panel__header">
          <div>
            <h3>模型管理</h3>
            <p>维护可用模型，并按需单独测试。</p>
          </div>
          <button @click="showAddModelDialog" class="btn btn-secondary">+ 添加新模型</button>
        </div>

        <div class="model-list">
          <div v-for="model in settingsStore.availableModels" :key="model.id" class="model-item">
            <div class="model-info">
              <strong class="model-name">{{ model.model_name }}</strong>
              <span class="model-provider">{{ model.model_provider }}</span>
              <span class="model-endpoint">{{ model.api_endpoint }}</span>
            </div>
            <div class="model-actions">
              <button @click="testSingleModel(model)" class="btn btn-sm btn-secondary">测试</button>
              <button @click="deleteModel(model.id)" class="btn btn-sm btn-danger">删除</button>
            </div>
          </div>
        </div>
      </section>

      <section class="settings-panel editor-surface">
        <div class="settings-panel__header">
          <div>
            <h3>导出设置</h3>
            <p>统一默认格式与输出目录。</p>
          </div>
        </div>

        <div class="settings-grid settings-grid--output">
          <div class="form-group">
            <label for="defaultExportFormat">默认导出格式</label>
            <select id="defaultExportFormat" v-model="settingsStore.output.defaultFormat">
              <option value="markdown">Markdown (.md)</option>
              <option value="txt">纯文本 (.txt)</option>
            </select>
          </div>

          <div class="form-group settings-grid__wide">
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
            <span class="hint">新建项目时自动填入的默认输出目录。</span>
          </div>
        </div>
      </section>

      <div class="form-actions settings-actions">
        <button @click="resetSettings" class="btn btn-secondary" :disabled="settingsStore.isLoading">
          重置默认
        </button>
        <button @click="saveSettings" class="btn btn-primary" :disabled="settingsStore.isLoading">
          保存设置
        </button>
      </div>
    </div>

    <div v-if="showBrowser" class="modal-overlay" @click.self="closeDirectoryBrowser">
      <div class="modal-content settings-modal">
        <DirectoryBrowser
          @select="handleDirectorySelect"
          @cancel="closeDirectoryBrowser"
        />
      </div>
    </div>

    <AddModelDialog
      :visible="showAddModel"
      @submit="handleAddModelSubmit"
      @cancel="closeAddModelDialog"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSettingsStore } from '@/stores/settings'
import DirectoryBrowser from '@/components/DirectoryBrowser.vue'
import AddModelDialog from '@/components/AddModelDialog.vue'
import { agentModelFieldMeta, agentModelGroups } from '@/utils/agentModels'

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

const modelGroups = computed(() => {
  const itemMap = new Map(agentModelFieldMeta.map((item) => [item.agentType, item]))

  return agentModelGroups.map((group) => ({
    ...group,
    items: group.agentTypes
      .map((agentType) => itemMap.get(agentType))
      .filter((item): item is NonNullable<typeof item> => Boolean(item)),
  }))
})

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

  const selectedModels = Object.values(settingsStore.models)
    .map((profile) => profile.modelName)
    .filter((modelName, index, allModels) => Boolean(modelName) && allModels.indexOf(modelName) === index)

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
.page-shell {
  display: grid;
  gap: 1rem;
}

.settings-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(220px, 0.7fr);
  gap: 1rem;
  align-items: end;
}

.settings-hero__back {
  margin-bottom: 0.45rem;
}

.settings-hero__eyebrow {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin-bottom: 0.35rem;
}

.settings-hero h2 {
  margin: 0;
  font-size: var(--heading-page);
  font-weight: var(--font-weight-semibold);
  line-height: 1.25;
}

.settings-hero p:last-child {
  margin-top: 0.35rem;
  color: var(--text-secondary);
  max-width: 58ch;
  font-size: var(--text-ui);
}

.settings-hero__meta {
  display: grid;
  gap: 0.6rem;
}

.settings-hero__meta div {
  padding: 0.8rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.settings-hero__meta span {
  display: block;
  color: var(--text-muted);
  font-size: 0.8rem;
  margin-bottom: 0.24rem;
}

.settings-hero__meta strong {
  font-size: var(--heading-card);
}

.settings-content {
  display: grid;
  gap: 1rem;
  width: min(860px, 100%);
}

.settings-panel {
  display: grid;
  gap: 0.95rem;
  padding: 1.05rem 1.1rem;
}

.settings-panel__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 0.85rem;
}

.settings-panel__header h3 {
  margin: 0;
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.settings-panel__header p {
  margin-top: 0.22rem;
  color: var(--text-secondary);
  font-size: var(--text-ui);
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.8rem;
}

.settings-groups {
  display: grid;
  gap: 1rem;
}

.settings-group {
  display: grid;
  gap: 0.85rem;
  padding: 1rem 0 0;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.settings-group:first-child {
  padding-top: 0;
  border-top: none;
}

.settings-group__header {
  display: grid;
  gap: 0.28rem;
}

.settings-group__eyebrow {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.settings-group__header h4 {
  margin: 0;
  font-size: var(--heading-card);
  font-weight: var(--font-weight-semibold);
}

.settings-group__header p {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--text-ui);
  max-width: 58ch;
}

.settings-group__field {
  padding: 0.85rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.settings-grid__wide {
  grid-column: 1 / -1;
}

.model-testing {
  display: grid;
  gap: 0.75rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border-light);
}

.model-testing__header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 0.8rem;
}

.model-testing__header h4 {
  margin: 0;
}

.model-testing__header p,
.test-progress,
.response-time,
.model-provider,
.model-endpoint,
.error-message {
  color: var(--text-secondary);
}

.test-results,
.model-list {
  display: grid;
  gap: 0.6rem;
}

.test-result,
.model-item {
  display: grid;
  gap: 0.35rem;
  padding: 0.82rem 0;
  border-radius: 0.95rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 0;
  padding-inline: 0;
}

.test-result {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
}

.model-name {
  color: var(--text-primary);
}

.status.success {
  color: var(--color-success);
}

.status.failed {
  color: var(--color-error);
}

.model-item {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
}

.model-info {
  display: grid;
  gap: 0.26rem;
}

.model-actions,
.form-actions,
.directory-input-group {
  display: flex;
  gap: 0.6rem;
}

.directory-input-group input {
  flex: 1;
}

.settings-actions {
  justify-content: flex-end;
}

.settings-modal {
  width: min(880px, 94vw);
  padding: 0.8rem;
}

@media (max-width: 980px) {
  .settings-hero,
  .settings-grid,
  .model-item,
  .test-result {
    grid-template-columns: 1fr;
  }

  .settings-panel__header,
  .model-testing__header {
    flex-direction: column;
  }

  .model-actions,
  .form-actions,
  .directory-input-group {
    flex-direction: column;
  }
}
</style>
