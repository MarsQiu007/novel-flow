<template>
  <div v-if="visible" class="modal-overlay" @click.self="handleCancel">
    <div class="modal-content model-dialog">
      <div class="model-dialog__header">
        <div>
          <p class="model-dialog__eyebrow">模型管理</p>
          <h2>添加模型配置</h2>
          <p class="model-dialog__summary">填写名称、服务商和接口信息，保存后即可在设置页统一绑定。</p>
        </div>
      </div>

      <form @submit.prevent="handleSubmit" class="model-form">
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
            placeholder="例如：qwen-max、glm-5、gpt-4"
            @blur="validateField('model_name')"
          />
          <span v-if="errors.model_name" class="error-hint">{{ errors.model_name }}</span>
          <span v-else class="hint">模型的唯一标识名称，不可重复。</span>
        </div>

        <div class="form-group">
          <label for="modelProvider">
            服务商 <span class="required">*</span>
          </label>
          <input
            id="modelProvider"
            v-model="formData.model_provider"
            type="text"
            required
            autocomplete="off"
            spellcheck="false"
            placeholder="例如：alibaba、anthropic、openai"
            @blur="validateField('model_provider')"
          />
          <span v-if="errors.model_provider" class="error-hint">{{ errors.model_provider }}</span>
          <span v-else class="hint">用于标记模型来源，方便后续筛选。</span>
        </div>

        <div class="form-group">
          <label for="apiEndpoint">
            接口地址 <span class="required">*</span>
          </label>
          <input
            id="apiEndpoint"
            v-model="formData.api_endpoint"
            type="url"
            required
            autocomplete="off"
            spellcheck="false"
            placeholder="https://api.example.com/v1"
            @blur="validateField('api_endpoint')"
          />
          <span v-if="errors.api_endpoint" class="error-hint">{{ errors.api_endpoint }}</span>
          <span v-else class="hint">填写 OpenAI 兼容接口地址。</span>
        </div>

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
              @blur="validateField('api_key')"
            />
            <button
              type="button"
              class="toggle-password"
              @click="showApiKey = !showApiKey"
              tabindex="-1"
            >
              {{ showApiKey ? '隐藏' : '显示' }}
            </button>
          </div>
          <span v-if="errors.api_key" class="error-hint">{{ errors.api_key }}</span>
          <span v-else class="hint">密钥将保存到模型配置中，请确认来源可信。</span>
        </div>

        <div class="form-group">
          <label for="maxTokens">
            上下文长度 <span class="required">*</span>
          </label>
          <input
            id="maxTokens"
            v-model.number="formData.max_context_tokens"
            type="number"
            required
            min="1000"
            step="1000"
            placeholder="32000"
            @blur="validateField('max_context_tokens')"
          />
          <span v-if="errors.max_context_tokens" class="error-hint">{{ errors.max_context_tokens }}</span>
          <span v-else class="hint">建议填写模型支持的最大上下文长度，例如 32000 或 128000。</span>
        </div>

        <div class="form-group">
          <label for="costPerToken">
            每千 Tokens 成本 <span class="optional">（可选）</span>
          </label>
          <input
            id="costPerToken"
            v-model.number="formData.cost_per_1k_tokens"
            type="number"
            min="0"
            step="0.001"
            placeholder="0.01"
          />
          <span class="hint">仅用于成本估算，不影响实际请求。</span>
        </div>

        <div class="form-actions">
          <button type="button" @click="handleCancel" class="btn btn-secondary">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="!isFormValid || isSubmitting">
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
  cost_per_1k_tokens: 0,
})

const errors = ref<Record<string, string>>({})

function resetForm() {
  formData.value = {
    model_name: '',
    model_provider: '',
    api_endpoint: '',
    api_key: '',
    max_context_tokens: 32000,
    cost_per_1k_tokens: 0,
  }
  errors.value = {}
  showApiKey.value = false
}

watch(() => props.visible, (newVal) => {
  if (newVal) {
    resetForm()
    nextTick(() => {
      modelNameInput.value?.focus()
    })
  }
})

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
        errors.value.model_provider = '请输入服务商'
        return false
      }
      delete errors.value.model_provider
      return true

    case 'api_endpoint':
      if (!formData.value.api_endpoint.trim()) {
        errors.value.api_endpoint = '请输入接口地址'
        return false
      }
      try {
        new URL(formData.value.api_endpoint)
        delete errors.value.api_endpoint
        return true
      } catch {
        errors.value.api_endpoint = 'URL 格式不正确'
        return false
      }

    case 'api_key':
      if (!formData.value.api_key.trim()) {
        errors.value.api_key = '请输入 API Key'
        return false
      }
      delete errors.value.api_key
      return true

    case 'max_context_tokens':
      if (formData.value.max_context_tokens < 1000) {
        errors.value.max_context_tokens = '必须大于等于 1000'
        return false
      }
      delete errors.value.max_context_tokens
      return true

    default:
      return true
  }
}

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

async function handleSubmit() {
  const fields = ['model_name', 'model_provider', 'api_endpoint', 'api_key', 'max_context_tokens']
  const allValid = fields.every((field) => validateField(field))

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

function handleCancel() {
  resetForm()
  emit('cancel')
}
</script>

<style scoped>
.model-dialog {
  width: min(620px, 92vw);
  max-height: 86vh;
  padding: 1.15rem;
  overflow-y: auto;
}

.model-dialog__header {
  display: grid;
  gap: 0.3rem;
  padding-bottom: 0.95rem;
  border-bottom: 1px solid var(--border-light);
}

.model-dialog__eyebrow {
  color: var(--text-muted);
  font-size: 0.74rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: var(--heading-section);
  font-weight: var(--font-weight-semibold);
}

.model-dialog__summary {
  color: var(--text-secondary);
  font-size: var(--text-ui);
  line-height: 1.7;
}

.model-form {
  display: grid;
  gap: 1rem;
  padding-top: 1rem;
}

.required {
  color: var(--color-error);
  margin-left: 0.25rem;
}

.optional {
  color: var(--text-muted);
  font-size: var(--text-note);
  margin-left: 0.25rem;
}

.password-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.password-input-wrapper input {
  padding-right: 4rem;
}

.toggle-password {
  position: absolute;
  right: 0.85rem;
  color: var(--text-secondary);
  font-size: var(--text-note);
  cursor: pointer;
  letter-spacing: 0.04em;
}

.toggle-password:hover {
  color: var(--text-primary);
}

.hint,
.error-hint {
  font-size: var(--text-note);
}

.error-hint {
  color: var(--color-error);
}

.form-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 0.2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-light);
}

.model-dialog::-webkit-scrollbar {
  width: 8px;
}

.model-dialog::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.04);
  border-radius: 4px;
}

.model-dialog::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.14);
  border-radius: 4px;
}

.model-dialog::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.22);
}
</style>
