import type { WorkflowNodeId, JudgeDecision } from './runtime.js'

export interface DimensionWeights {
  quality: number
  consistency: number
  originality: number
  homogeneity: number
  depth: number
  diversity: number
}

export interface MultiDimensionalScores {
  quality_score: number
  consistency_score: number
  originality_score: number
  homogeneity_score: number
  depth_score: number
  diversity_score: number
}

export class JudgeGateway {
  private readonly DEFAULT_WEIGHTS: DimensionWeights = {
    quality: 0.3,
    consistency: 0.2,
    originality: 0.2,
    homogeneity: 0.1,
    depth: 0.1,
    diversity: 0.1
  }

  private readonly PASS_THRESHOLD = 85
  private readonly RETRY_THRESHOLD = 70

  evaluate(
    nodeId: WorkflowNodeId,
    output: unknown,
    allowedRollbackTargets: WorkflowNodeId[],
    weights?: DimensionWeights
  ): JudgeDecision {
    const payload = output as any
    const appliedWeights = weights ?? this.DEFAULT_WEIGHTS

    // Extract multi-dimensional scores with defaults
    const scores: MultiDimensionalScores = {
      quality_score: typeof payload?.quality_score === 'number' ? payload.quality_score : 80,
      consistency_score: typeof payload?.consistency_score === 'number' ? payload.consistency_score : 80,
      originality_score: typeof payload?.originality_score === 'number' ? payload.originality_score : 80,
      homogeneity_score: typeof payload?.homogeneity_score === 'number' ? payload.homogeneity_score : 80,
      depth_score: typeof payload?.depth_score === 'number' ? payload.depth_score : 80,
      diversity_score: typeof payload?.diversity_score === 'number' ? payload.diversity_score : 80
    }

    // Calculate weighted composite score
    const compositeScore =
      scores.quality_score * appliedWeights.quality +
      scores.consistency_score * appliedWeights.consistency +
      scores.originality_score * appliedWeights.originality +
      scores.homogeneity_score * appliedWeights.homogeneity +
      scores.depth_score * appliedWeights.depth +
      scores.diversity_score * appliedWeights.diversity

    // Backward compatibility: support legacy single qualityScore field
    const legacyQualityScore = typeof payload?.qualityScore === 'number' ? payload.qualityScore : null
    if (legacyQualityScore !== null) {
      // Use legacy score as composite if multi-dimensional scores not provided
      if (
        !payload?.quality_score &&
        !payload?.consistency_score &&
        !payload?.originality_score &&
        !payload?.homogeneity_score &&
        !payload?.depth_score &&
        !payload?.diversity_score
      ) {
        return this.evaluateLegacy(nodeId, legacyQualityScore, allowedRollbackTargets)
      }
    }

    // Determine decision based on composite score
    if (compositeScore >= this.PASS_THRESHOLD) {
      return {
        decision: 'pass',
        reason: `质量审核通过（综合评分：${compositeScore.toFixed(1)}）`
      }
    }

    if (compositeScore >= this.RETRY_THRESHOLD) {
      const issues = this.identifyWeakDimensions(scores, appliedWeights)
      return {
        decision: 'retry',
        reason: `质量分数偏低，需要重试（综合评分：${compositeScore.toFixed(1)}）`,
        issues,
        revisionNotes: this.generateRevisionNotes(issues)
      }
    }

    const rollbackTarget = allowedRollbackTargets[0] || nodeId
    return {
      decision: 'rollback',
      reason: `质量不达标，需要回退重建（综合评分：${compositeScore.toFixed(1)}）`,
      rollbackTarget,
      issues: ['composite_score_too_low']
    }
  }

  private evaluateLegacy(
    nodeId: WorkflowNodeId,
    qualityScore: number,
    allowedRollbackTargets: WorkflowNodeId[]
  ): JudgeDecision {
    if (qualityScore >= this.PASS_THRESHOLD) {
      return {
        decision: 'pass',
        reason: '质量审核通过'
      }
    }

    if (qualityScore >= this.RETRY_THRESHOLD) {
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

  private identifyWeakDimensions(
    scores: MultiDimensionalScores,
    weights: DimensionWeights
  ): string[] {
    const issues: string[] = []
    const threshold = this.RETRY_THRESHOLD

    if (scores.quality_score < threshold) {
      issues.push('quality_score_below_threshold')
    }
    if (scores.consistency_score < threshold) {
      issues.push('consistency_score_below_threshold')
    }
    if (scores.originality_score < threshold) {
      issues.push('originality_score_below_threshold')
    }
    if (scores.homogeneity_score < threshold) {
      issues.push('homogeneity_score_below_threshold')
    }
    if (scores.depth_score < threshold) {
      issues.push('depth_score_below_threshold')
    }
    if (scores.diversity_score < threshold) {
      issues.push('diversity_score_below_threshold')
    }

    return issues
  }

  private generateRevisionNotes(issues: string[]): string {
    const notes: string[] = []

    if (issues.includes('quality_score_below_threshold')) {
      notes.push('提升内容完整性与逻辑性')
    }
    if (issues.includes('consistency_score_below_threshold')) {
      notes.push('确保与设定的一致性')
    }
    if (issues.includes('originality_score_below_threshold')) {
      notes.push('增强创意与原创性')
    }
    if (issues.includes('homogeneity_score_below_threshold')) {
      notes.push('减少跨章节重复模式')
    }
    if (issues.includes('depth_score_below_threshold')) {
      notes.push('深化主题与情感层次')
    }
    if (issues.includes('diversity_score_below_threshold')) {
      notes.push('丰富表达多样性')
    }

    return notes.join(';')
  }
}
