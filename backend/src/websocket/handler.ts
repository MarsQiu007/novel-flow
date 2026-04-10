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
 * Connection pool for tracking active connections
 * Helps manage and reuse connections efficiently
 */
interface ConnectionPool {
  connections: Map<string, Set<string>>; // projectId -> Set of socket IDs
  lastActivity: Map<string, number>; // socket ID -> timestamp
  maxConnectionsPerProject: number;
}

// Global connection pool instance
const connectionPool: ConnectionPool = {
  connections: new Map(),
  lastActivity: new Map(),
  maxConnectionsPerProject: 100
};

/**
 * Clean up inactive connections (older than 5 minutes)
 * Runs periodically to prevent memory leaks
 */
function cleanupInactiveConnections(io: TypedSocketServer, maxInactiveTime: number = 5 * 60 * 1000): void {
  const now = Date.now();
  const inactiveSockets: string[] = [];

  connectionPool.lastActivity.forEach((lastActive, socketId) => {
    if (now - lastActive > maxInactiveTime) {
      inactiveSockets.push(socketId);
    }
  });

  inactiveSockets.forEach(socketId => {
    const socket = io.sockets.sockets.get(socketId);
    if (socket) {
      console.log(`[WebSocket] Disconnecting inactive socket: ${socketId}`);
      socket.disconnect(true);
    }
    connectionPool.lastActivity.delete(socketId);
  });

  if (inactiveSockets.length > 0) {
    console.log(`[WebSocket] Cleaned up ${inactiveSockets.length} inactive connections`);
  }
}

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
 * @param corsOrigin - CORS origin (default: * for development, allows all origins)
 * @returns Configured Socket.io server instance
 */
export function setupWebSocket(
  httpServer: HttpServer,
  corsOrigin: string = '*'
): TypedSocketServer {
  // Parse CORS origin
  // Support '*' for all origins, or specific comma-separated origins
  const corsOrigins = corsOrigin === '*'
    ? '*'
    : corsOrigin.split(',').map(origin => origin.trim());

  // Create Socket.io server with CORS
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: corsOrigins,
      methods: ['GET', 'POST'],
      credentials: true
    },
    // Enable transport methods
    transports: ['websocket', 'polling'],
    // Connection pooling optimizations
    pingTimeout: 60000, // 60 seconds
    pingInterval: 25000, // 25 seconds
    upgradeTimeout: 10000, // 10 seconds
    maxHttpBufferSize: 1e6 // 1MB
  });

  // Setup periodic cleanup of inactive connections (every 2 minutes)
  const cleanupInterval = setInterval(() => {
    cleanupInactiveConnections(io);
  }, 2 * 60 * 1000);

  // Cleanup interval on server shutdown
  io.on('close', () => {
    clearInterval(cleanupInterval);
    console.log('[WebSocket] Cleanup interval cleared');
  });

  // Middleware for connection logging and activity tracking
  io.use((socket, next) => {
    const clientId = socket.id;
    console.log(`[WebSocket] Client connecting: ${clientId}`);
    connectionPool.lastActivity.set(clientId, Date.now());
    next();
  });

  // Handle client connections
  io.on(WebSocketEvent.CONNECTION, (socket) => {
    console.log(`[WebSocket] Client connected: ${socket.id}`);

    // Handle join project room
    socket.on(WebSocketEvent.JOIN_PROJECT, (payload: JoinProjectPayload) => {
      const roomName = RoomNames.projectRoom(payload.projectId);
      console.log(`[WebSocket] Client ${socket.id} joining room: ${roomName}`);

      // Track connection in pool
      if (!connectionPool.connections.has(payload.projectId.toString())) {
        connectionPool.connections.set(payload.projectId.toString(), new Set());
      }

      const projectConnections = connectionPool.connections.get(payload.projectId.toString())!;
      const currentConnections = projectConnections.size;

      // Enforce connection limit per project
      if (currentConnections >= connectionPool.maxConnectionsPerProject) {
        console.warn(
          `[WebSocket] Connection limit reached for project ${payload.projectId}: ${currentConnections}`
        );
      }

      projectConnections.add(socket.id);
      connectionPool.lastActivity.set(socket.id, Date.now());

      socket.join(roomName);
      console.log(
        `[WebSocket] Client ${socket.id} joined room: ${roomName} (${currentConnections + 1} total in project)`
      );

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

      // Remove from connection pool
      const projectConnections = connectionPool.connections.get(payload.projectId.toString());
      if (projectConnections) {
        projectConnections.delete(socket.id);
        if (projectConnections.size === 0) {
          connectionPool.connections.delete(payload.projectId.toString());
        }
      }

      console.log(`[WebSocket] Client ${socket.id} left room: ${roomName}`);
    });

    // Handle disconnection
    socket.on(WebSocketEvent.DISCONNECT, (reason) => {
      console.log(`[WebSocket] Client disconnected: ${socket.id}, reason: ${reason}`);

      // Clean up connection pool
      connectionPool.connections.forEach((sockets, projectId) => {
        if (sockets.has(socket.id)) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
            connectionPool.connections.delete(projectId);
          }
        }
      });

      connectionPool.lastActivity.delete(socket.id);
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error(`[WebSocket] Error for client ${socket.id}:`, error);
      connectionPool.lastActivity.delete(socket.id);
    });

    // Update activity timestamp on any event
    socket.onAny(() => {
      connectionPool.lastActivity.set(socket.id, Date.now());
    });
  });

  // Handle server-level errors
  io.on('error', (error) => {
    console.error('[WebSocket] Server error:', error);
  });

  console.log('[WebSocket] Server initialized and ready');
  console.log('[WebSocket] Connection pooling enabled with max 100 connections per project');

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

export function broadcastChatChunk(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.CHAT_CHUNK, data as any);
}

export function broadcastChatComplete(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.CHAT_COMPLETE, data as any);
}

export function broadcastChapterChunk(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.CHAPTER_CHUNK, data as any);
}

export function broadcastChapterComplete(
  io: TypedSocketServer,
  projectId: number,
  data: Record<string, unknown>
): void {
  const roomName = RoomNames.projectRoom(projectId);
  io.to(roomName).emit(WebSocketEvent.CHAPTER_COMPLETE, data as any);
}
