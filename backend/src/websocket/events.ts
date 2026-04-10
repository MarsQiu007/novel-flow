// backend/src/websocket/events.ts

/**
 * WebSocket Event Types
 *
 * Defines all event types for real-time communication between backend and frontend.
 * These events are broadcast by the workflow orchestrator to notify clients about workflow progress.
 */

export enum WebSocketEvent {
  // Workflow execution events
  WORKFLOW_STATUS = 'workflow:status',
  AGENT_STATUS = 'agent:status',
  STEP_COMPLETED = 'step:completed',
  ROLLBACK_TRIGGERED = 'rollback:triggered',
  HUMAN_INTERVENTION = 'human:intervention',
  CHAT_CHUNK = 'chat:chunk',
  CHAT_COMPLETE = 'chat:complete',
  CHAPTER_CHUNK = 'chapter:chunk',
  CHAPTER_COMPLETE = 'chapter:complete',

  // Connection events
  CONNECTION = 'connection',
  DISCONNECT = 'disconnect',
  JOIN_PROJECT = 'join:project',
  LEAVE_PROJECT = 'leave:project'
}

/**
 * Workflow status event payload
 * Broadcast when workflow state changes
 */
export interface WorkflowStatusPayload {
  projectId: number;
  currentStep: number;
  status: string;
  progress?: number;
  iteration?: number;
  qualityScore?: number;
  validationFailed?: boolean;
  issues?: string[];
  reason?: string;
  validationIssues?: string[];
  rollbackTarget?: number;
  rollbackCount?: number;
  finalQuality?: number;
}

/**
 * Agent execution status event payload
 * Broadcast when an agent starts/completes execution
 */
export interface AgentStatusPayload {
  projectId: number;
  step: number;
  agentType: string;
  status: 'started' | 'completed' | 'failed';
  timestamp: number;
  error?: string;
  qualityScore?: number;
}

/**
 * Step completion event payload
 * Broadcast when a workflow step completes successfully
 */
export interface StepCompletedPayload {
  projectId: number;
  step: number;
  stepName: string;
  qualityScore: number;
  duration: number;
  timestamp: number;
}

/**
 * Rollback event payload
 * Broadcast when a rollback is triggered
 */
export interface RollbackTriggeredPayload {
  projectId: number;
  fromStep: number;
  toStep: number;
  reason: string;
  rollbackCount: number;
  timestamp: number;
}

/**
 * Human intervention event payload
 * Broadcast when workflow requires human intervention
 */
export interface HumanInterventionPayload {
  projectId: number;
  step: number;
  reason: string;
  validationIssues: string[];
  iterationCount: number;
  timestamp: number;
  suggestedActions?: string[];
}

export interface ChatChunkPayload {
  projectId: number;
  streamId: string;
  chunk: string;
  timestamp: number;
}

export interface ChatCompletePayload {
  projectId: number;
  streamId: string;
  message: string;
  timestamp: number;
  error?: string;
}

export interface ChapterChunkPayload {
  projectId: number;
  chapterId: number;
  chunk: string;
  timestamp: number;
  agentType: string;
  volumeNumber?: number;
  chapterNumber?: number;
}

export interface ChapterCompletePayload {
  projectId: number;
  chapterId: number;
  timestamp: number;
  agentType: string;
}

/**
 * Client-to-server event payloads
 */
export interface JoinProjectPayload {
  projectId: number;
}

export interface LeaveProjectPayload {
  projectId: number;
}

/**
 * Socket.io event map for type-safe events
 */
export interface ServerToClientEvents {
  [WebSocketEvent.WORKFLOW_STATUS]: (payload: WorkflowStatusPayload) => void;
  [WebSocketEvent.AGENT_STATUS]: (payload: AgentStatusPayload) => void;
  [WebSocketEvent.STEP_COMPLETED]: (payload: StepCompletedPayload) => void;
  [WebSocketEvent.ROLLBACK_TRIGGERED]: (payload: RollbackTriggeredPayload) => void;
  [WebSocketEvent.HUMAN_INTERVENTION]: (payload: HumanInterventionPayload) => void;
  [WebSocketEvent.CHAT_CHUNK]: (payload: ChatChunkPayload) => void;
  [WebSocketEvent.CHAT_COMPLETE]: (payload: ChatCompletePayload) => void;
  [WebSocketEvent.CHAPTER_CHUNK]: (payload: ChapterChunkPayload) => void;
  [WebSocketEvent.CHAPTER_COMPLETE]: (payload: ChapterCompletePayload) => void;
}

export interface ClientToServerEvents {
  [WebSocketEvent.JOIN_PROJECT]: (payload: JoinProjectPayload) => void;
  [WebSocketEvent.LEAVE_PROJECT]: (payload: LeaveProjectPayload) => void;
}

/**
 * Socket.io room naming utilities
 */
export const RoomNames = {
  /**
   * Get room name for a specific project
   * @param projectId - Project ID
   * @returns Room name string
   */
  projectRoom: (projectId: number): string => `project:${projectId}`,

  /**
   * Get global broadcast room
   * @returns Global room name
   */
  globalRoom: (): string => 'global'
};
