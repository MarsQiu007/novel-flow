import { Server } from 'socket.io';

export class WorkflowBroadcaster {
  constructor(private readonly io: Server) {}

  broadcastStatus(projectId: number, status: Record<string, unknown>): void {
    const room = `project:${projectId}`;
    console.log(`[WorkflowEngine] Broadcasting to room ${room}:`, JSON.stringify(status).slice(0, 100));
    this.io.to(room).emit('workflow:status', status);
  }
}
