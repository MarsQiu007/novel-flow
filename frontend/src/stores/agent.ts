import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AgentStatus } from '@/types'
import { io, Socket } from 'socket.io-client'

export const useAgentStore = defineStore('agent', () => {
  const agents = ref<AgentStatus[]>([])
  const socket = ref<Socket | null>(null)
  const isConnected = ref(false)

  function initializeWebSocket() {
    if (socket.value) return

    // Connect to backend WebSocket
    socket.value = io('http://localhost:3000', {
      transports: ['websocket']
    })

    socket.value.on('connect', () => {
      isConnected.value = true
      console.log('WebSocket connected')
    })

    socket.value.on('disconnect', () => {
      isConnected.value = false
      console.log('WebSocket disconnected')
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
  }

  function disconnectWebSocket() {
    if (socket.value) {
      socket.value.disconnect()
      socket.value = null
      isConnected.value = false
    }
  }

  function resetAgents() {
    agents.value = []
  }

  return {
    agents,
    socket,
    isConnected,
    initializeWebSocket,
    disconnectWebSocket,
    resetAgents
  }
})