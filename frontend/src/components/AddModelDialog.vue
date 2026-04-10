<template>
  <div v-if="visible" class="modal-overlay" @click.self="handleCancel">
    <div class="modal-content">
      <h2>添加新模型配置</h2>

      <form @submit.prevent="handleSubmit" class="model-form">
        <!-- 模型名称 -->
        <div class="form-group">
          <label for="modelName">
            模型名称 <span class="required">*</span>
          </label>
          <input
            id="modelName"
            ref="modelNameInput"
            v-model="formData.model_name"
            type="text"
            required
            autocomplete="off"
            spellcheck="false"
            placeholder="例如：qwen-max, glm-5, gpt-4"
            class="input-field"
            @blur="validateField('model_name')"
          />
          <span v-if="errors.model_name" class="error-hint">{{ errors.model_name }}</span>
          <span v-else class="hint">模型的唯一标识名称，不可重复</span>
        </div>

        <!-- Provider -->
        <div class="form-group">
          <label for="modelProvider">
            Provider <span class="required">*</span>
          </label>
          <input
            id="modelProvider"
            v-model="formData.model_provider"
            type="text"
            required
            autocomplete="off"
            spellcheck="false"
            placeholder="例如：alibaba, anthropic, openai"
            class="input-field"
            @blur="validateField('model_provider')"
          />
          <span v-if="errors.model_provider" class="error-hint">{{ errors.model_provider }}</span>
          <span v-else class="hint">模型提供商名称</span>
        </div>

        <!-- API Endpoint -->
        <div class="form-group">
          <label for="apiEndpoint">
            API Endpoint <span class="required">*</span>
          </label>
          <input
            id="apiEndpoint"
            v-model="formData.api_endpoint"
            type="url"
            required
            autocomplete="off"
            spellcheck="false"
            placeholder="https://api.example.com/v1"
            class="input-field"
            @blur="validateField('api_endpoint')"
          />
          <span v-if="errors.api_endpoint" class="error-hint">{{ errors.api_endpoint }}</span>
          <span v-else class="hint">API基础URL地址（OpenAI兼容格式）</span>
        </div>

        <!-- API Key -->
        <div class="form-group">
          <label for="apiKey">
            API Key <span class="required">*</span>
          </label>
          <div class="password-input-wrapper">
            <input
              id="apiKey"
              v-model="formData.api_key"
              :type="showApiKey ? 'text' : 'password'"
              required
              autocomplete="new-password"
              placeholder="sk-..."
              class="input-field"
              @blur="validateField('api_key')"
            />
            <button
              type="button"
              class="toggle-password"
              @click="showApiKey = !showApiKey"
              tabindex="-1"
            >
              {{ showApiKey ? '🙈' : '👁️' }}
            </button>
          </div>
          <span v-if="errors.api_key" class="error-hint">{{ errors.api_key }}</span>
          <span v-else class="hint">API访问密钥（将安全存储）</span>
        </div>

        <!-- Max Context Tokens -->
        <div class="form-group">
          <label for="maxTokens">
            Max Context Tokens <span class="required">*</span>
          </label>
          <input
            id="maxTokens"
            v-model.number="formData.max_context_tokens"
            type="number"
            required
            min="1000"
            step="1000"
            placeholder="32000"
            class="input-field"
            @blur="validateField('max_context_tokens')"
          />
          <span v-if="errors.max_context_tokens" class="error-hint">{{ errors.max_context_tokens }}</span>
          <span v-else class="hint">模型支持的最大上下文长度（建议：32000-128000）</span>
        </div>

        <!-- Cost (Optional) -->
        <div class="form-group">
          <label for="costPerToken">
            Cost per 1K Tokens <span class="optional">(可选)</span>
          </label>
          <input
            id="costPerToken"
            v-model.number="formData.cost_per_1k_tokens"
            type="number"
            min="0"
            step="0.001"
            placeholder="0.01"
            class="input-field"
          />
          <span class="hint">每1000 tokens的成本（用于成本估算）</span>
        </div>

        <!-- 操作按钮 -->
        <div class="form-actions">
          <button type="button" @click="handleCancel" class="btn-secondary">
            取消
          </button>
          <button type="submit" class="btn-primary" :disabled="!isFormValid || isSubmitting">
            <span v-if="isSubmitting">添加中...</span>
            <span v-else>添加模型</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'

interface ModelFormData {
  model_name: string
  model_provider: string
  api_endpoint: string
  api_key: string
  max_context_tokens: number
  cost_per_1k_tokens?: number
}

interface Props {
  visible: boolean
}

interface Emits {
  (e: 'submit', data: ModelFormData): void
  (e: 'cancel'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const modelNameInput = ref<HTMLInputElement | null>(null)
const showApiKey = ref(false)
const isSubmitting = ref(false)

const formData = ref<ModelFormData>({
  model_name: '',
  model_provider: '',
  api_endpoint: '',
  api_key: '',
  max_context_tokens: 32000,
  cost_per_1k_tokens: 0
})

const errors = ref<Record<string, string>>({})

// 重置表单
function resetForm() {
  formData.value = {
    model_name: '',
    model_provider: '',
    api_endpoint: '',
    api_key: '',
    max_context_tokens: 32000,
    cost_per_1k_tokens: 0
  }
  errors.value = {}
  showApiKey.value = false
}

// 监听visible变化，重置表单并聚焦第一个输入框
watch(() => props.visible, (newVal) => {
  if (newVal) {
    resetForm()
    nextTick(() => {
      modelNameInput.value?.focus()
    })
  }
})

// 字段验证
function validateField(field: string): boolean {
  switch (field) {
    case 'model_name':
      if (!formData.value.model_name.trim()) {
        errors.value.model_name = '请输入模型名称'
        return false
      }
      delete errors.value.model_name
      return true

    case 'model_provider':
      if (!formData.value.model_provider.trim()) {
        errors.value.model_provider = '请输入Provider'
        return false
      }
      delete errors.value.model_provider
      return true

    case 'api_endpoint':
      if (!formData.value.api_endpoint.trim()) {
        errors.value.api_endpoint = '请输入API Endpoint'
        return false
      }
      try {
        new URL(formData.value.api_endpoint)
        delete errors.value.api_endpoint
        return true
      } catch {
        errors.value.api_endpoint = 'URL格式不正确'
        return false
      }

    case 'api_key':
      if (!formData.value.api_key.trim()) {
        errors.value.api_key = '请输入API Key'
        return false
      }
      delete errors.value.api_key
      return true

    case 'max_context_tokens':
      if (formData.value.max_context_tokens < 1000) {
        errors.value.max_context_tokens = '必须 >= 1000'
        return false
      }
      delete errors.value.max_context_tokens
      return true

    default:
      return true
  }
}

// 表单整体验证
const isFormValid = computed(() => {
  return (
    formData.value.model_name.trim() !== '' &&
    formData.value.model_provider.trim() !== '' &&
    formData.value.api_endpoint.trim() !== '' &&
    formData.value.api_key.trim() !== '' &&
    formData.value.max_context_tokens >= 1000 &&
    Object.keys(errors.value).length === 0
  )
})

// 提交表单
async function handleSubmit() {
  // 验证所有字段
  const fields = ['model_name', 'model_provider', 'api_endpoint', 'api_key', 'max_context_tokens']
  const allValid = fields.every(field => validateField(field))

  if (!allValid) {
    return
  }

  isSubmitting.value = true

  try {
    emit('submit', { ...formData.value })
  } finally {
    isSubmitting.value = false
  }
}

// 取消
function handleCancel() {
  resetForm()
  emit('cancel')
}
</script>

<style scoped>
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
  backdrop-filter: blur(4px);
}

.modal-content {
  background: linear-gradient(180deg, rgba(23, 31, 59, 0.98), rgba(10, 15, 29, 0.98));
  border-radius: 1.5rem;
  padding: 1.6rem;
  max-width: 600px;
  width: 90%;
  max-height: 85vh;
  overflow-y: auto;
  box-shadow: var(--shadow-lg);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

h2 {
  margin: 0 0 1.5rem 0;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.32rem;
}

.model-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

label {
  font-weight: 600;
  color: var(--text-primary);
  font-size: 0.95rem;
}

.required {
  color: #e74c3c;
  margin-left: 0.25rem;
}

.optional {
  color: var(--text-muted);
  font-size: 0.85rem;
  margin-left: 0.25rem;
}

.input-field {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid var(--border-light);
  border-radius: 1rem;
  font-size: 1rem;
  transition: all 0.2s ease;
  background: var(--bg-input);
  color: var(--text-primary);
  caret-color: var(--accent-gold);
}

.input-field:focus {
  outline: none;
  border-color: var(--border-focus);
  background: rgba(10, 15, 31, 0.92);
  color: var(--text-primary);
  caret-color: var(--accent-gold);
  box-shadow: 0 0 0 4px rgba(245, 171, 53, 0.12);
}

.input-field:hover:not(:focus) {
  border-color: var(--border-medium);
}

.input-field::placeholder {
  color: var(--text-placeholder);
}

/* 确保输入文字清晰可见 */
.input-field::-webkit-input-placeholder {
  color: #bbb;
}

.input-field::-moz-placeholder {
  color: #bbb;
}

.input-field:-ms-input-placeholder {
  color: #bbb;
}

.input-field::-ms-input-placeholder {
  color: #bbb;
}

.password-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.password-input-wrapper .input-field {
  padding-right: 3rem;
}

.toggle-password {
  position: absolute;
  right: 0.75rem;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1.25rem;
  padding: 0;
  opacity: 0.6;
  transition: opacity 0.2s;
}

.toggle-password:hover {
  opacity: 1;
}

.hint {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
}

.error-hint {
  font-size: 0.85rem;
  color: var(--color-error);
  margin-top: 0.25rem;
  font-weight: 500;
}

.form-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: 1.2rem;
  padding-top: 1.2rem;
  border-top: 1px solid var(--border-light);
}

.btn-secondary,
.btn-primary {
  padding: 0.75rem 2rem;
  border-radius: 999px;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
  border: 1px solid var(--border-light);
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: var(--border-medium);
}

.btn-primary {
  background: linear-gradient(135deg, #ffd277 0%, var(--accent-gold) 48%, #ff8f5a 100%);
  color: #16110b;
  font-weight: 600;
}

.btn-primary:hover:not(:disabled) {
  background: linear-gradient(135deg, #ffdf98 0%, var(--accent-gold) 48%, #ff9964 100%);
  transform: translateY(-1px);
  box-shadow: 0 20px 40px rgba(245, 171, 53, 0.22);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: rgba(255, 255, 255, 0.16);
  color: var(--text-muted);
}

.btn-primary:disabled:hover {
  transform: none;
  box-shadow: none;
}

/* 滚动条样式 */
.modal-content::-webkit-scrollbar {
  width: 8px;
}

.modal-content::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 4px;
}

.modal-content::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 4px;
}

.modal-content::-webkit-scrollbar-thumb:hover {
  background: #bbb;
}
</style>
