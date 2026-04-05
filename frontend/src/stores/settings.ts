import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

/**
 * Settings Store
 * Manages global application settings via backend API
 * Handles model configuration and output directory settings
 */

export interface ModelConfig {
  outlineModel: string
  characterModel: string
  contentModel: string  // Backend field name
  qualityModel: string  // Backend field name
}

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
  const models = ref<ModelConfig>({
    outlineModel: 'qwen-long',
    characterModel: 'qwen-max',
    contentModel: 'qwen-long',
    qualityModel: 'qwen-plus'
  })

  const output = ref<OutputConfig>({
    defaultDirectory: '',
    defaultFormat: 'markdown'
  })

  const availableModels = ref<AvailableModel[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  // Computed properties for field name alignment
  // Frontend uses 'chapterModel' and 'reviewModel', backend uses 'contentModel' and 'qualityModel'
  const chapterModel = computed({
    get: () => models.value.contentModel,
    set: (value: string) => { models.value.contentModel = value }
  })

  const reviewModel = computed({
    get: () => models.value.qualityModel,
    set: (value: string) => { models.value.qualityModel = value }
  })

  /**
   * Load settings from backend
   */
  async function loadSettings() {
    isLoading.value = true
    error.value = null

    try {
      // Load global settings
      const settingsResponse = await fetch('/api/settings')
      if (!settingsResponse.ok) {
        throw new Error('Failed to load settings')
      }

      const settingsData = await settingsResponse.json()

      // Update state with backend data
      if (settingsData.models) {
        models.value = { ...models.value, ...settingsData.models }
      }

      if (settingsData.output) {
        output.value = { ...output.value, ...settingsData.output }
      }

      // Load available models
      const modelsResponse = await fetch('/api/models')
      if (!modelsResponse.ok) {
        throw new Error('Failed to load available models')
      }

      availableModels.value = await modelsResponse.json()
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
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          models: models.value,
          output: output.value
        })
      })

      if (!response.ok) {
        throw new Error('Failed to save settings')
      }

      const result = await response.json()

      if (result.success) {
        // Update state with confirmed backend data
        if (result.settings.models) {
          models.value = result.settings.models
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
    models.value = { ...models.value, ...newModels }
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
      const response = await fetch('/api/models', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(modelData)
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to add model')
      }

      const result = await response.json()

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
      const response = await fetch(`/api/models/${modelId}/test`, {
        method: 'POST'
      })

      if (!response.ok) {
        throw new Error('Failed to test model')
      }

      const result = await response.json()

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
      const response = await fetch(`/api/models/${modelId}`, {
        method: 'DELETE'
      })

      if (!response.ok) {
        throw new Error('Failed to delete model')
      }

      const result = await response.json()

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
    models.value = {
      outlineModel: 'qwen-long',
      characterModel: 'qwen-max',
      contentModel: 'qwen-long',
      qualityModel: 'qwen-plus'
    }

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

    // Computed (for field name alignment)
    chapterModel,
    reviewModel,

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