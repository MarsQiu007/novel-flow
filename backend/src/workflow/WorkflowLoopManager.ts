import {
  type WorkflowNodeId,
  type WorkflowDefinition,
  type WorkflowInstance,
} from './runtime.js'
import { WorkflowDecisionRouter } from './WorkflowDecisionRouter.js'

/**
 * Mixin: Loop management and progress tracking.
 * Adds getNextNode, isWorkflowCompleted, calculateProgress, calculateStep.
 */
export class WorkflowLoopManager extends WorkflowDecisionRouter {
  protected getNextNode(_definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: WorkflowInstance['workflowContext']): WorkflowNodeId {
    if (nodeId === 'A') return 'B'
    if (nodeId === 'B') return 'C'
    if (nodeId === 'C') return 'D'
    if (nodeId === 'D') return 'E'
    if (nodeId === 'E') return 'F'
    if (nodeId === 'F') return 'G'
    if (nodeId === 'G') return 'H'
    if (nodeId === 'H') return 'I'
    if (nodeId === 'I') return 'J'
    if (nodeId === 'J') return 'K'
    if (nodeId === 'K') return 'L'
    if (nodeId === 'L') return 'M'
    if (nodeId === 'M') {
      if (context.totalChaptersGenerated >= context.totalChaptersTarget) {
        return 'M'
      }
      const startingNewVolume = context.currentChapterNumber === 1 && context.totalChaptersGenerated > 0 && context.currentVolumeNumber > 1
      return startingNewVolume ? 'D' : 'E'
    }
    if (context.totalChaptersGenerated >= context.totalChaptersTarget) {
      return 'H'
    }

    const startingNewVolume = context.currentChapterNumber === 1 && context.totalChaptersGenerated > 0 && context.currentVolumeNumber > 1
    return startingNewVolume ? 'D' : 'E'
  }

  protected isWorkflowCompleted(_definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: WorkflowInstance['workflowContext']): boolean {
    return nodeId === 'M' && context.totalChaptersGenerated >= context.totalChaptersTarget
  }

  protected calculateProgress(nodeId: WorkflowNodeId): number {
    const order: WorkflowNodeId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']
    const index = order.indexOf(nodeId)
    return Math.max(0, Math.min(100, Math.round(((index + 1) / order.length) * 100)))
  }

  protected calculateStep(nodeId: WorkflowNodeId): number {
    const order: WorkflowNodeId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']
    const index = order.indexOf(nodeId)
    return index >= 0 ? index + 1 : 0
  }
}
