import type { WorkflowNodeId, JudgeDecision } from './runtime.js'

export class JudgeGateway {
  evaluate(nodeId: WorkflowNodeId, output: unknown, allowedRollbackTargets: WorkflowNodeId[]): JudgeDecision {
    const payload = output as any
    const qualityScore = typeof payload?.qualityScore === 'number' ? payload.qualityScore : 80

    if (qualityScore >= 80) {
      return {
        decision: 'pass',
        reason: '质量审核通过'
      }
    }

    if (qualityScore >= 70) {
      return {
        decision: 'retry',
        reason: '质量分数偏低，需要重试',
        issues: ['quality_score_below_threshold'],
        revisionNotes: '优化内容完整性与一致性'
      }
    }

    const rollbackTarget = allowedRollbackTargets[0] || nodeId
    return {
      decision: 'rollback',
      reason: '质量不达标，需要回退重建',
      rollbackTarget,
      issues: ['quality_score_too_low']
    }
  }
}
