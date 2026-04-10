import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '@/utils/api'
import {
  type ModelConfig,
  createDefaultModelConfig,
  normalizeModelConfig,
} from '@/utils/agentModels'

/**
 * Settings Store
 * Manages global application settings via backend API
 * Handles model configuration and output directory settings
 */

export interface OutputConfig {
  defaultDirectory: string
  defaultFormat: string
}

export interface AvailableModel {
  id: number
  model_name: string
  model_provider: string
  api_endpoint: string
  max_context_tokens: number
  cost_per_1k_tokens: number
  status: string
  has_api_key?: boolean
}

export const useSettingsStore = defineStore('settings', () => {
  // State
  const models = ref<ModelConfig>(createDefaultModelConfig())

  const output = ref<OutputConfig>({
    defaultDirectory: '',
    defaultFormat: 'markdown'
  })

  const availableModels = ref<AvailableModel[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  /**
   * Load settings from backend
   */
  async function loadSettings() {
    isLoading.value = true
    error.value = null

    try {
      // Load global settings
      const settingsData = await api.get('/api/settings')

      // Update state with backend data
      if (settingsData.models) {
        models.value = normalizeModelConfig(settingsData.models, models.value)
      }

      if (settingsData.output) {
        output.value = { ...output.value, ...settingsData.output }
      }

      // Load available models
      availableModels.value = await api.get('/api/models')
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      console.error('Error loading settings:', err)
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Save settings to backend
   */
  async function saveSettings() {
    isLoading.value = true
    error.value = null

    try {
      const result = await api.put('/api/settings', {
        models: models.value,
        output: output.value
      })

      if (result.success) {
        // Update state with confirmed backend data
        if (result.settings.models) {
          models.value = normalizeModelConfig(result.settings.models, models.value)
        }
        if (result.settings.output) {
          output.value = result.settings.output
        }
      }

      return result.success
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      console.error('Error saving settings:', err)
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Update specific model in settings
   */
  async function updateModelConfig(newModels: Partial<ModelConfig>) {
    models.value = normalizeModelConfig({ ...models.value, ...newModels }, models.value)
    return await saveSettings()
  }

  /**
   * Update output settings
   */
  async function updateOutputConfig(newOutput: Partial<OutputConfig>) {
    output.value = { ...output.value, ...newOutput }
    return await saveSettings()
  }

  /**
   * Add a new model configuration
   */
  async function addModel(modelData: {
    model_name: string
    model_provider: string
    api_endpoint: string
    api_key: string
    max_context_tokens: number
    cost_per_1k_tokens?: number
  }) {
    isLoading.value = true
    error.value = null

    try {
      const result = await api.post('/api/models', modelData)

      if (result.success) {
        // Reload available models
        await loadSettings()
      }

      return result
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      console.error('Error adding model:', err)
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Test model connection
   */
  async function testModel(modelId: number) {
    isLoading.value = true
    error.value = null

    try {
      const result = await api.post(`/api/models/${modelId}/test`)

      return result.result as {
        connected: boolean
        response_time_ms: number
        error?: string
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      console.error('Error testing model:', err)
      return {
        connected: false,
        response_time_ms: 0,
        error: err instanceof Error ? err.message : 'Unknown error'
      }
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Delete a model configuration
   */
  async function deleteModel(modelId: number) {
    isLoading.value = true
    error.value = null

    try {
      const result = await api.delete(`/api/models/${modelId}`)

      if (result.success) {
        // Reload available models
        await loadSettings()
      }

      return result.success
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Unknown error'
      console.error('Error deleting model:', err)
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Reset to default settings
   */
  async function resetSettings() {
    models.value = createDefaultModelConfig()

    output.value = {
      defaultDirectory: '',
      defaultFormat: 'markdown'
    }

    return await saveSettings()
  }

  return {
    // State
    models,
    output,
    availableModels,
    isLoading,
    error,

    // Actions
    loadSettings,
    saveSettings,
    updateModelConfig,
    updateOutputConfig,
    addModel,
    testModel,
    deleteModel,
    resetSettings
  }
})
