import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError, api } from '@/utils/api'
import { useSettingsStore } from './settings'
import { createDefaultModelConfig } from '@/utils/agentModels'

vi.mock('@/utils/api', async () => {
  const actual = await vi.importActual<typeof import('@/utils/api')>('@/utils/api')

  return {
    ...actual,
    api: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      download: vi.fn(),
    },
  }
})

describe('useSettingsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('在加载设置接口返回 502 时记录错误并结束加载状态', async () => {
    const store = useSettingsStore()

    vi.mocked(api.get).mockRejectedValueOnce(
      new ApiError('Request failed', 502, { error: 'Request failed' }),
    )

    await store.loadSettings()

    expect(api.get).toHaveBeenCalledWith('/api/settings')
    expect(store.error).toBe('Request failed')
    expect(store.isLoading).toBe(false)
    expect(store.availableModels).toEqual([])
    expect(store.models).toEqual(createDefaultModelConfig())
  })
})
