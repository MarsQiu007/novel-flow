import { Server } from 'socket.io'

export class WorkflowBroadcaster {
  constructor(private readonly io: Server) {}

  broadcastStatus(projectId: number, status: object): void {
    const room = `project:${projectId}`
    console.log(`[WorkflowOrchestrator] Broadcasting to room ${room}:`, JSON.stringify(status).slice(0, 100))
    this.io.to(room).emit('workflow:status', status)
  }
}
