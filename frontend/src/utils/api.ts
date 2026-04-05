/**
 * API配置工具
 * 自动检测当前主机，支持局域网访问
 */

/**
 * 获取API基础URL
 * 在开发环境中，使用相对路径通过Vite代理访问后端
 */
export function getApiBaseUrl(): string {
  // 如果环境变量中指定了API URL，优先使用
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL
  }

  // 生产环境：API和前端在同一域名下
  if (import.meta.env.PROD) {
    return ''
  }

  // 开发环境：使用相对路径，让Vite代理转发请求
  // Vite代理配置在vite.config.ts中，会将/api请求转发到localhost:3000
  // 这样可以避免CORS问题，并且局域网访问也能正常工作
  return ''
}

/**
 * 发送API请求
 * 自动处理URL和错误
 */
export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const baseUrl = getApiBaseUrl()
  const url = `${baseUrl}${endpoint}`

  // 创建AbortController用于超时控制
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    controller.abort()
    console.error(`[API] Request timeout: ${url}`)
  }, 30000) // 30秒超时

  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  try {
    console.log(`[API] Requesting: ${url}`)
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: defaultHeaders,
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      console.error(`[API] Response error: ${response.status} ${response.statusText}`)
    } else {
      console.log(`[API] Response OK: ${url}`)
    }

    return response
  } catch (error: any) {
    clearTimeout(timeoutId)

    if (error.name === 'AbortError') {
      console.error(`[API] Timeout after 30s: ${url}`)
      throw new Error('请求超时，请检查网络连接或后端服务是否运行')
    }

    console.error(`[API] Fetch error:`, error)
    throw new Error(`网络错误: ${error.message || '无法连接到服务器'}`)
  }
}

/**
 * 测试后端连接
 */
export async function testConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    const baseUrl = getApiBaseUrl()
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
    })

    if (response.ok) {
      return { ok: true, message: '后端连接正常' }
    } else {
      return { ok: false, message: `后端响应错误: ${response.status}` }
    }
  } catch (error: any) {
    return { ok: false, message: `无法连接到后端: ${error.message}` }
  }
}

/**
 * API便捷方法
 */
export const api = {
  async get(endpoint: string) {
    const response = await apiRequest(endpoint, { method: 'GET' })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }
    return response.json()
  },

  async post(endpoint: string, data?: any) {
    // Debug: log the data before serialization
    console.log('[API POST] endpoint:', endpoint)
    console.log('[API POST] data:', data)
    console.log('[API POST] data type:', typeof data)
    if (data) {
      console.log('[API POST] JSON.stringify(data):', JSON.stringify(data))
    }

    const response = await apiRequest(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }
    return response.json()
  },

  async put(endpoint: string, data?: any) {
    const response = await apiRequest(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }
    return response.json()
  },

  async delete(endpoint: string) {
    const response = await apiRequest(endpoint, { method: 'DELETE' })
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }
    return response.json()
  },
}