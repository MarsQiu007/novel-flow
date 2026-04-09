import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AgentStatus, WorkflowStatusPayload } from '@/types'
import { io, Socket } from 'socket.io-client'
import { getWebSocketUrl } from '@/utils/api'
import { useNotificationStore } from '@/stores/notification'
import { useProjectStore } from '@/stores/project'
import { getAgentNameForStep } from '@/utils/workflow'

export type WorkflowStatus = {
  projectId: number
  currentStep: number
  status: WorkflowStatusPayload['status'] | 'connected'
  progress: number
  reason?: string
  validationIssues?: string[]
  instanceId?: number
  nodeId?: WorkflowStatusPayload['nodeId']
  checkpointId?: number | null
  rollbackTarget?: WorkflowStatusPayload['rollbackTarget']
  updatedAt?: number
}

export const useAgentStore = defineStore('agent', () => {
  const agents = ref<AgentStatus[]>([])
  const socket = ref<Socket | null>(null)
  const isConnected = ref(false)
  const currentProjectId = ref<number | null>(null)
  const workflowStatus = ref<WorkflowStatus | null>(null)
  const reconnecting = ref(false)
  const reconnectAttempts = ref(0)

  function upsertAgentFromWorkflow(data: WorkflowStatus) {
    const agentName = getAgentNameForStep(data.currentStep)
    const existingIndex = agents.value.findIndex(a => a.name === agentName)

    if (data.currentStep > 0) {
      agents.value = agents.value.filter(agent => agent.name !== 'Workflow')
    }

    const agentStatus: AgentStatus = {
      name: agentName,
      status: data.status === 'running' ? 'running' :
              data.status === 'completed' ? 'completed' :
              data.status === 'paused' ? 'idle' :
              data.status === 'failed' ? 'failed' :
              data.status === 'rollback' ? 'running' : 'idle',
      progress: data.progress || 0,
      startedAt: Date.now()
    }

    if (existingIndex >= 0) {
      agents.value[existingIndex] = agentStatus
    } else {
      agents.value.push(agentStatus)
    }
  }

  function syncAgentsFromWorkflow(data: WorkflowStatus | null) {
    if (!data || data.status === 'connected') {
      return
    }

    upsertAgentFromWorkflow(data)
  }

  function initializeWebSocket() {
    if (socket.value) return

    const wsUrl = getWebSocketUrl()
    const notificationStore = useNotificationStore()
    const projectStore = useProjectStore()

    console.log('[WebSocket] Connecting to:', wsUrl)
    console.log('[WebSocket] Current page:', window.location.href)

    socket.value = io(wsUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.5
    })

    socket.value.on('connect', () => {
      isConnected.value = true
      console.log('[WebSocket] Connected successfully')

      // Join project room if projectId was set before connection
      if (currentProjectId.value) {
        console.log('[WebSocket] Joining saved project room:', currentProjectId.value)
        socket.value!.emit('join:project', { projectId: currentProjectId.value })
      }
    })

    socket.value.on('disconnect', () => {
      isConnected.value = false
      console.log('[WebSocket] Disconnected')
    })

    socket.value.on('connect_error', (error) => {
      console.error('[WebSocket] Connection error:', error.message)
      isConnected.value = false
    })

    socket.value.io.on('reconnect_attempt', (attempt: number) => {
      reconnecting.value = true
      reconnectAttempts.value = attempt
      if (attempt === 1) {
        notificationStore.warning('正在尝试重新连接...', '连接中断')
      }
      console.log(`[WebSocket] Reconnection attempt ${attempt}`)
    })

    socket.value.io.on('reconnect', (attempt: number) => {
      reconnecting.value = false
      reconnectAttempts.value = 0
      notificationStore.success(`已重新连接（尝试 ${attempt} 次）`, '连接恢复')
      console.log(`[WebSocket] Reconnected after ${attempt} attempts`)
    })

    socket.value.io.on('reconnect_error', (err: Error) => {
      console.error('[WebSocket] Reconnection error:', err.message)
    })

    socket.value.io.on('reconnect_failed', () => {
      reconnecting.value = false
      notificationStore.error('无法连接到服务器，请检查网络后刷新页面', '连接失败')
      console.error('[WebSocket] Reconnection failed after max attempts')
    })

    // Listen for workflow status updates
    socket.value.on('workflow:status', (data: WorkflowStatus) => {
      console.log('[WebSocket] Workflow status:', data)
      workflowStatus.value = data

      if (isWorkflowStatusPayload(data)) {
        projectStore.applyWorkflowStatus(data)
      }

      if (data.status === 'failed') {
        notificationStore.error(
          data.reason || '工作流步骤执行失败',
          '执行失败'
        )
      } else if (data.status === 'paused') {
        notificationStore.warning(
          data.reason || '工作流已暂停，需要人工干预',
          '工作流暂停'
        )
      } else if (data.status === 'rollback') {
        const stepName = getAgentNameForStep(data.currentStep)
        notificationStore.warning(
          `${data.reason || '验证未通过'}，回退到 ${stepName}`,
          '执行回滚'
        )
      } else if (data.validationIssues?.length) {
        notificationStore.info(
          `验证问题: ${data.validationIssues.slice(0, 2).join('; ')}`,
          '重新尝试中'
        )
      }

      upsertAgentFromWorkflow(data)
    })

    // Listen for agent status updates
    socket.value.on('agent:status', (data: AgentStatus) => {
      const index = agents.value.findIndex(a => a.name === data.name)

      if (index >= 0) {
        agents.value[index] = data
      } else {
        agents.value.push(data)
      }
    })

    socket.value.on('agent:progress', (data: { agent: string; progress: number }) => {
      const agent = agents.value.find(a => a.name === data.agent)
      if (agent) {
        agent.progress = data.progress
      }
    })

    // Listen for test events
    socket.value.on('agent:test-start', (data) => {
      console.log('[WebSocket] Agent test started:', data)
    })

    socket.value.on('agent:test-result', (data) => {
      console.log('[WebSocket] Agent test result:', data)
    })

    socket.value.on('agent:test-error', (data) => {
      console.error('[WebSocket] Agent test error:', data)
    })
  }

  function joinProject(projectId: number) {
    const previousProjectId = currentProjectId.value

    if (previousProjectId === projectId) {
      if (!socket.value) {
        initializeWebSocket()
      } else if (!isConnected.value) {
        console.log('[WebSocket] Will join project after connection')
      } else {
        console.log(`[WebSocket] Already in project room: project:${projectId}`)
      }
      return
    }

    if (previousProjectId) {
      leaveProject(previousProjectId)
    }

    currentProjectId.value = projectId

    if (!socket.value) {
      // Initialize WebSocket if not already
      initializeWebSocket()
      return
    }

    if (!isConnected.value) {
      // Will join after connection is established (see connect handler)
      console.log('[WebSocket] Will join project after connection')
      return
    }

    console.log(`[WebSocket] Joining project room: project:${projectId}`)
    socket.value.emit('join:project', { projectId })
  }

  function leaveProject(projectId = currentProjectId.value) {
    if (!socket.value || !projectId) return

    console.log(`[WebSocket] Leaving project room: project:${projectId}`)
    socket.value.emit('leave:project', { projectId })

    if (currentProjectId.value === projectId) {
      currentProjectId.value = null
    }
  }

  function disconnectWebSocket() {
    if (socket.value) {
      leaveProject()
      socket.value.disconnect()
      socket.value = null
      isConnected.value = false
      currentProjectId.value = null
      workflowStatus.value = null
    }
  }

  function resetAgents() {
    agents.value = []
    workflowStatus.value = null
  }

  function isWorkflowStatusPayload(status: WorkflowStatus): status is WorkflowStatusPayload {
    return status.status !== 'connected'
      && typeof status.instanceId === 'number'
      && status.nodeId !== undefined
      && typeof status.updatedAt === 'number'
  }

  return {
    agents,
    socket,
    isConnected,
    reconnecting,
    reconnectAttempts,
    currentProjectId,
    workflowStatus,
    syncAgentsFromWorkflow,
    initializeWebSocket,
    joinProject,
    leaveProject,
    disconnectWebSocket,
    resetAgents
  }
})
