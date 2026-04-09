/**
 * API配置工具
 * 自动检测当前主机，支持局域网访问
 */

/**
 * API错误类，携带HTTP状态码
 */
export class ApiError extends Error {
  status: number
  body: any

  constructor(message: string, status: number, body?: any) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

/**
 * API请求选项
 * - silentErrorStatuses: 指定状态码不输出错误日志（例如可预期的404）
 * - suppressErrorLog: 完全关闭本次请求的错误日志
 */
export interface ApiRequestOptions extends RequestInit {
  silentErrorStatuses?: number[]
  suppressErrorLog?: boolean
}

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
 * 获取WebSocket URL
 * WebSocket不能使用相对路径，必须基于当前主机构建绝对URL
 */
export function getWebSocketUrl(): string {
  // 如果环境变量中指定了API URL，优先使用
  if (import.meta.env.VITE_API_URL) {
    // 将http(s)转换为ws(s)
    return import.meta.env.VITE_API_URL.replace(/^http/, 'ws')
  }

  // 生产环境：使用当前页面的协议和主机
  if (import.meta.env.PROD) {
    const { protocol, hostname } = window.location
    const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:'
    return `${wsProtocol}//${hostname}`
  }

  // 开发环境：基于当前访问的hostname构建
  // 如果通过localhost访问，连接localhost:3000
  // 如果通过IP访问，连接对应IP:3000
  const { protocol, hostname } = window.location
  const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:'

  // 开发环境后端端口固定为3000
  const backendPort = '3000'

  return `${wsProtocol}//${hostname}:${backendPort}`
}

/**
 * 发送API请求
 * 自动处理URL和错误
 */
export async function apiRequest(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<Response> {
  const {
    silentErrorStatuses = [],
    suppressErrorLog = false,
    ...fetchOptions
  } = options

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
    ...fetchOptions.headers,
  }

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: defaultHeaders,
    })

    clearTimeout(timeoutId)

    if (!response.ok && !suppressErrorLog && !silentErrorStatuses.includes(response.status)) {
      console.error(`[API] Response error: ${response.status} ${response.statusText}`)
    }

    return response
  } catch (error: any) {
    clearTimeout(timeoutId)

    if (error.name === 'AbortError') {
      if (!suppressErrorLog) {
        console.error(`[API] Timeout after 30s: ${url}`)
      }
      throw new Error('请求超时，请检查网络连接或后端服务是否运行')
    }

    if (!suppressErrorLog) {
      console.error(`[API] Fetch error:`, error)
    }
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
  async get(endpoint: string, options: ApiRequestOptions = {}) {
    const response = await apiRequest(endpoint, {
      ...options,
      method: 'GET'
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new ApiError(body.error || `HTTP ${response.status}`, response.status, body)
    }
    return response.json()
  },

  async post(endpoint: string, data?: any, options: ApiRequestOptions = {}) {
    const response = await apiRequest(endpoint, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new ApiError(body.error || `HTTP ${response.status}`, response.status, body)
    }
    return response.json()
  },

  async put(endpoint: string, data?: any, options: ApiRequestOptions = {}) {
    const response = await apiRequest(endpoint, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new ApiError(body.error || `HTTP ${response.status}`, response.status, body)
    }
    return response.json()
  },

  async delete(endpoint: string, options: ApiRequestOptions = {}) {
    const response = await apiRequest(endpoint, {
      ...options,
      method: 'DELETE'
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: 'Request failed' }))
      throw new ApiError(body.error || `HTTP ${response.status}`, response.status, body)
    }
    return response.json()
  },

  async download(endpoint: string): Promise<Blob> {
    const response = await apiRequest(endpoint, { method: 'GET' })
    if (!response.ok) {
      throw new ApiError(`Download failed: HTTP ${response.status}`, response.status)
    }
    return response.blob()
  },
}
