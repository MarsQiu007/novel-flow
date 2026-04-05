// backend/src/websocket/handler.ts

import { Server } from 'socket.io';
import { Server as HttpServer } from 'http';
import {
  WebSocketEvent,
  ServerToClientEvents,
  ClientToServerEvents,
  JoinProjectPayload,
  LeaveProjectPayload,
  RoomNames
} from './events.js';

/**
 * Socket.io server instance with type-safe events
 */
export type TypedSocketServer = Server<ClientToServerEvents, ServerToClientEvents>;

/**
 * Setup WebSocket server with Socket.io
 *
 * Configures Socket.io server with:
 * - CORS enabled for frontend connection
 * - Project-specific room support
 * - Connection/disconnection handlers
 * - Event type definitions
 *
 * @param httpServer - HTTP server instance
 * @param corsOrigin - CORS origin (default: http://localhost:5173 for Vue dev server)
 * @returns Configured Socket.io server instance
 */
export function setupWebSocket(
  httpServer: HttpServer,
  corsOrigin: string = 'http://localhost:5173'
): TypedSocketServer {
  // Create Socket.io server with CORS
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true
    },
    // Enable transport methods
    transports: ['websocket', 'polling']
  });

  // Middleware for connection logging
  io.use((socket, next) => {
    const clientId = socket.id;
    console.log(`[WebSocket] Client connecting: ${clientId}`);
    next();
  });

  // Handle client connections
  io.on(WebSocketEvent.CONNECTION, (socket) => {
    console.log(`[WebSocket] Client connected: ${socket.id}`);

    // Handle join project room
    socket.on(WebSocketEvent.JOIN_PROJECT, (payload: JoinProjectPayload) => {
      const roomName = RoomNames.projectRoom(payload.projectId);
      socket.join(roomName);
      console.log(`[WebSocket] Client ${socket.id} joined room: ${roomName}`);

      // Send acknowledgment
      socket.emit(WebSocketEvent.WORKFLOW_STATUS, {
        projectId: payload.projectId,
        currentStep: 0,
        status: 'connected',
        progress: 0
      });
    });

    // Handle leave project room
    socket.on(WebSocketEvent.LEAVE_PROJECT, (payload: LeaveProjectPayload) => {
      const roomName = RoomNames.projectRoom(payload.projectId);
      socket.leave(roomName);
      console.log(`[WebSocket] Client ${socket.id} left room: ${roomName}`);
    });

    // Handle disconnection
    socket.on(WebSocketEvent.DISCONNECT, (reason) => {
      console.log(`[WebSocket] Client disconnected: ${socket.id}, reason: ${reason}`);
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error(`[WebSocket] Error for client ${socket.id}:`, error);
    });
  });

  // Handle server-level errors
  io.on('error', (error) => {
    console.error('[WebSocket] Server error:', error);
  });

  console.log('[WebSocket] Server initialized and ready');

  return io;
}

/**
 * Broadcast workflow status to project room
 *
 * Utility function to broadcast status updates to all clients in a project room
 *
 * @param io - Socket.io server instance
 * @param projectId - Project ID
 * @param status - Status payload to broadcast
 */
export function broadcastWorkflowStatus(
  io: TypedSocketServer,
  projectId: number,
  status: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.WORKFLOW_STATUS, status as any);
}

/**
 * Broadcast agent status to project room
 *
 * @param io - Socket.io server instance
 * @param projectId - Project ID
 * @param status - Agent status payload
 */
export function broadcastAgentStatus(
  io: TypedSocketServer,
  projectId: number,
  status: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.AGENT_STATUS, status as any);
}

/**
 * Broadcast step completion to project room
 *
 * @param io - Socket.io server instance
 * @param projectId - Project ID
 * @param data - Step completion data
 */
export function broadcastStepCompleted(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.STEP_COMPLETED, data as any);
}

/**
 * Broadcast rollback event to project room
 *
 * @param io - Socket.io server instance
 * @param projectId - Project ID
 * @param data - Rollback event data
 */
export function broadcastRollbackTriggered(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.ROLLBACK_TRIGGERED, data as any);
}

/**
 * Broadcast human intervention request to project room
 *
 * @param io - Socket.io server instance
 * @param projectId - Project ID
 * @param data - Human intervention data
 */
export function broadcastHumanIntervention(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.HUMAN_INTERVENTION, data as any);
}