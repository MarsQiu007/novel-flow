import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createDefaultModelConfig } from '@/utils/agentModels'

const pushMock = vi.fn()

const settingsStore = reactive({
  models: createDefaultModelConfig(),
  output: {
    defaultDirectory: '',
    defaultFormat: 'markdown',
  },
  availableModels: [],
  isLoading: false,
  error: null as string | null,
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
  resetSettings: vi.fn(),
  addModel: vi.fn(),
  testModel: vi.fn(),
  deleteModel: vi.fn(),
})

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}))

vi.mock('@/stores/settings', () => ({
  useSettingsStore: () => settingsStore,
}))

vi.mock('@/components/DirectoryBrowser.vue', () => ({
  default: {
    name: 'DirectoryBrowser',
    template: '<div data-test="directory-browser" />',
  },
}))

vi.mock('@/components/AddModelDialog.vue', () => ({
  default: {
    name: 'AddModelDialog',
    props: ['visible'],
    template: '<div v-if="visible" data-test="add-model-dialog" />',
  },
}))

describe('SettingsView', () => {
  beforeEach(() => {
    settingsStore.models = createDefaultModelConfig()
    settingsStore.output = {
      defaultDirectory: '',
      defaultFormat: 'markdown',
    }
    settingsStore.availableModels = []
    settingsStore.isLoading = false
    settingsStore.error = null
    settingsStore.loadSettings = vi.fn().mockResolvedValue(undefined)
    settingsStore.saveSettings = vi.fn()
    settingsStore.resetSettings = vi.fn()
    settingsStore.addModel = vi.fn()
    settingsStore.testModel = vi.fn()
    settingsStore.deleteModel = vi.fn()
    pushMock.mockReset()
  })

  it('挂载时会触发加载设置', async () => {
    const { default: SettingsView } = await import('./SettingsView.vue')

    mount(SettingsView)
    await flushPromises()

    expect(settingsStore.loadSettings).toHaveBeenCalledTimes(1)
  })

  it('存在错误时显示错误信息', async () => {
    settingsStore.error = 'Request failed'
    const { default: SettingsView } = await import('./SettingsView.vue')

    const wrapper = mount(SettingsView)
    await flushPromises()

    expect(wrapper.text()).toContain('错误: Request failed')
  })

  it('按分组展示 agent 模型配置', async () => {
    const { default: SettingsView } = await import('./SettingsView.vue')

    const wrapper = mount(SettingsView)
    await flushPromises()

    expect(wrapper.text()).toContain('创作筹备')
    expect(wrapper.text()).toContain('章节推进')
    expect(wrapper.text()).toContain('质检交付')
  })
})
