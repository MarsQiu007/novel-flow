import { Server } from 'socket.io'
import { WebSocketEvent } from '../websocket/events.js'

export class WorkflowBroadcaster {
  constructor(private readonly io: Server) {}

  broadcastStatus(projectId: number, status: object): void {
    const room = `project:${projectId}`
    console.log(`[WorkflowOrchestrator] Broadcasting to room ${room}:`, JSON.stringify(status).slice(0, 100))
    this.io.to(room).emit('workflow:status', status)
  }

  broadcastChapterChunk(projectId: number, payload: object): void {
    const room = `project:${projectId}`
    this.io.to(room).emit(WebSocketEvent.CHAPTER_CHUNK, payload as any)
  }

  broadcastChapterComplete(projectId: number, payload: object): void {
    const room = `project:${projectId}`
    this.io.to(room).emit(WebSocketEvent.CHAPTER_COMPLETE, payload as any)
  }
}
