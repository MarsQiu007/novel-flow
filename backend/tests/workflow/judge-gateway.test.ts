// backend/tests/workflow/judge-gateway.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { JudgeGateway, type DimensionWeights } from '../../src/workflow/JudgeGateway.js';

describe('JudgeGateway', () => {
  let gateway: JudgeGateway;

  beforeEach(() => {
    gateway = new JudgeGateway();
  });

  describe('Multi-dimensional scoring', () => {
    it('should calculate weighted composite score correctly', () => {
      const output = {
        quality_score: 90,
        consistency_score: 85,
        originality_score: 85,
        homogeneity_score: 85,
        depth_score: 85,
        diversity_score: 85
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 90*0.3 + 85*0.2 + 85*0.2 + 85*0.1 + 85*0.1 + 85*0.1 = 27 + 17 + 17 + 8.5 + 8.5 + 8.5 = 86.5
      expect(decision.decision).toBe('pass');
      expect(decision.reason).toContain('综合评分');
      expect(decision.reason).toContain('86.5');
    });

    it('should return retry when composite score is between 70 and 85', () => {
      const output = {
        quality_score: 75,
        consistency_score: 70,
        originality_score: 75,
        homogeneity_score: 70,
        depth_score: 75,
        diversity_score: 70
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 75*0.3 + 70*0.2 + 75*0.2 + 70*0.1 + 75*0.1 + 70*0.1 = 22.5 + 14 + 15 + 7 + 7.5 + 7 = 73
      expect(decision.decision).toBe('retry');
      expect(decision.reason).toContain('综合评分');
      expect(decision.issues).toBeDefined();
    });

    it('should return rollback when composite score is below 70', () => {
      const output = {
        quality_score: 60,
        consistency_score: 65,
        originality_score: 60,
        homogeneity_score: 65,
        depth_score: 60,
        diversity_score: 65
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 60*0.3 + 65*0.2 + 60*0.2 + 65*0.1 + 60*0.1 + 65*0.1 = 18 + 13 + 12 + 6.5 + 6 + 6.5 = 62
      expect(decision.decision).toBe('rollback');
      expect(decision.rollbackTarget).toBe('H');
      expect(decision.issues).toContain('composite_score_too_low');
    });

    it('should identify weak dimensions when retrying', () => {
      const output = {
        quality_score: 90,
        consistency_score: 65,
        originality_score: 85,
        homogeneity_score: 80,
        depth_score: 85,
        diversity_score: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('consistency_score_below_threshold');
      expect(decision.issues).toContain('diversity_score_below_threshold');
      expect(decision.issues).not.toContain('quality_score_below_threshold');
      expect(decision.issues).not.toContain('originality_score_below_threshold');
    });

    it('should generate appropriate revision notes based on weak dimensions', () => {
      const output = {
        quality_score: 65,
        consistency_score: 85,
        originality_score: 60,
        homogeneity_score: 80,
        depth_score: 85,
        diversity_score: 80
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
      expect(decision.revisionNotes).toContain('提升内容完整性与逻辑性');
      expect(decision.revisionNotes).toContain('增强创意与原创性');
      expect(decision.revisionNotes).not.toContain('确保与设定的一致性');
    });
  });

  describe('Custom weights', () => {
    it('should use custom weights when provided', () => {
      const output = {
        quality_score: 100,
        consistency_score: 60,
        originality_score: 60,
        homogeneity_score: 60,
        depth_score: 60,
        diversity_score: 60
      };

      const customWeights: DimensionWeights = {
        quality: 0.6,
        consistency: 0.1,
        originality: 0.1,
        homogeneity: 0.05,
        depth: 0.05,
        diversity: 0.1
      };

      const decision = gateway.evaluate('H', output, ['H'], customWeights);

      // Expected with custom weights: 100*0.6 + 60*0.1 + 60*0.1 + 60*0.05 + 60*0.05 + 60*0.1 = 60 + 6 + 6 + 3 + 3 + 6 = 84
      expect(decision.decision).toBe('retry');

      // With default weights: 100*0.3 + 60*0.2 + 60*0.2 + 60*0.1 + 60*0.1 + 60*0.1 = 30 + 12 + 12 + 6 + 6 + 6 = 72
      const decisionDefault = gateway.evaluate('H', output, ['H']);
      expect(decisionDefault.decision).toBe('retry');
    });
  });

  describe('Backward compatibility', () => {
    it('should use legacy qualityScore when multi-dimensional scores not provided', () => {
      const output = {
        qualityScore: 90
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('pass');
      expect(decision.reason).toBe('质量审核通过');
    });

    it('should retry with legacy qualityScore between 70 and 85', () => {
      const output = {
        qualityScore: 75
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('quality_score_below_threshold');
    });

    it('should rollback with legacy qualityScore below 70', () => {
      const output = {
        qualityScore: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('rollback');
      expect(decision.issues).toContain('quality_score_too_low');
    });

    it('should prioritize multi-dimensional scores over legacy qualityScore', () => {
      const output = {
        qualityScore: 90,
        quality_score: 60,
        consistency_score: 60,
        originality_score: 60,
        homogeneity_score: 60,
        depth_score: 60,
        diversity_score: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Should use multi-dimensional: 60*0.3 + 60*0.2 + 60*0.2 + 60*0.1 + 60*0.1 + 60*0.1 = 60
      expect(decision.decision).toBe('rollback');
    });
  });

  describe('Edge cases', () => {
    it('should use default scores when payload is missing', () => {
      const output = {};

      const decision = gateway.evaluate('H', output, ['H']);

      // All defaults are 80, composite = 80*1.0 = 80, which is below 85 threshold
      expect(decision.decision).toBe('retry');
    });

    it('should use default scores when payload is null', () => {
      const decision = gateway.evaluate('H', null, ['H']);

      expect(decision.decision).toBe('retry');
    });

    it('should use first allowed rollback target for rollback decision', () => {
      const output = {
        quality_score: 50,
        consistency_score: 50,
        originality_score: 50,
        readability_score: 50
      };

      const decision = gateway.evaluate('H', output, ['D', 'E', 'F']);

      expect(decision.decision).toBe('rollback');
      expect(decision.rollbackTarget).toBe('D');
    });

    it('should use current node as rollback target when no targets provided', () => {
      const output = {
        quality_score: 50,
        consistency_score: 50,
        originality_score: 50,
        readability_score: 50
      };

      const decision = gateway.evaluate('H', output, []);

      expect(decision.decision).toBe('rollback');
      expect(decision.rollbackTarget).toBe('H');
    });

    it('should pass exactly at threshold 85', () => {
      const output = {
        quality_score: 85,
        consistency_score: 85,
        originality_score: 85,
        homogeneity_score: 85,
        depth_score: 85,
        diversity_score: 85
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('pass');
    });

    it('should retry exactly at threshold 70', () => {
      const output = {
        quality_score: 70,
        consistency_score: 70,
        originality_score: 70,
        homogeneity_score: 70,
        depth_score: 70,
        diversity_score: 70
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
    });

    it('should retry just below pass threshold (84.9)', () => {
      const output = {
        quality_score: 84,
        consistency_score: 85,
        originality_score: 85,
        homogeneity_score: 85,
        depth_score: 85,
        diversity_score: 85
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 84*0.3 + 85*0.2 + 85*0.2 + 85*0.1 + 85*0.1 + 85*0.1 = 25.2 + 17 + 17 + 8.5 + 8.5 + 8.5 = 84.7
      expect(decision.decision).toBe('retry');
    });
  });

  describe('New dimensions (homogeneity, depth, diversity)', () => {
    it('should identify homogeneity_score below threshold', () => {
      const output = {
        quality_score: 75,
        consistency_score: 75,
        originality_score: 75,
        homogeneity_score: 60,
        depth_score: 75,
        diversity_score: 75
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Composite: 75*0.3 + 75*0.2 + 75*0.2 + 60*0.1 + 75*0.1 + 75*0.1 = 22.5 + 15 + 15 + 6 + 7.5 + 7.5 = 73.5
      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('homogeneity_score_below_threshold');
      expect(decision.revisionNotes).toContain('减少跨章节重复模式');
    });

    it('should identify depth_score below threshold', () => {
      const output = {
        quality_score: 75,
        consistency_score: 75,
        originality_score: 75,
        homogeneity_score: 75,
        depth_score: 60,
        diversity_score: 75
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Composite: 75*0.3 + 75*0.2 + 75*0.2 + 75*0.1 + 60*0.1 + 75*0.1 = 22.5 + 15 + 15 + 7.5 + 6 + 7.5 = 73.5
      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('depth_score_below_threshold');
      expect(decision.revisionNotes).toContain('深化主题与情感层次');
    });

    it('should identify diversity_score below threshold', () => {
      const output = {
        quality_score: 75,
        consistency_score: 75,
        originality_score: 75,
        homogeneity_score: 75,
        depth_score: 75,
        diversity_score: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Composite: 75*0.3 + 75*0.2 + 75*0.2 + 75*0.1 + 75*0.1 + 60*0.1 = 22.5 + 15 + 15 + 7.5 + 7.5 + 6 = 73.5
      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('diversity_score_below_threshold');
      expect(decision.revisionNotes).toContain('丰富表达多样性');
    });

    it('should calculate correct composite score with all 6 dimensions', () => {
      const output = {
        quality_score: 100,
        consistency_score: 90,
        originality_score: 80,
        homogeneity_score: 85,
        depth_score: 75,
        diversity_score: 70
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 100*0.3 + 90*0.2 + 80*0.2 + 85*0.1 + 75*0.1 + 70*0.1
      // = 30 + 18 + 16 + 8.5 + 7.5 + 7 = 87
      expect(decision.decision).toBe('pass');
      expect(decision.reason).toContain('87.0');
    });
  });

  describe('Score extraction', () => {
    it('should extract scores from nested payload structure', () => {
      const output = {
        data: {
          quality_score: 90,
          consistency_score: 90,
          originality_score: 90,
          homogeneity_score: 90,
          depth_score: 90,
          diversity_score: 90
        }
      };

      // Should use defaults since top-level scores not found
      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry'); // defaults to 80 each, composite = 80
    });

    it('should handle non-number score values gracefully', () => {
      const output = {
        quality_score: 'high',
        consistency_score: null,
        originality_score: undefined,
        homogeneity_score: 85,
        depth_score: 85,
        diversity_score: 85
      };

      // Should use defaults for invalid numbers
      const decision = gateway.evaluate('H', output, ['H']);

      // quality=80, consistency=80, originality=80, homogeneity=85, depth=85, diversity=85
      // Expected: 80*0.3 + 80*0.2 + 80*0.2 + 85*0.1 + 85*0.1 + 85*0.1 = 24 + 16 + 16 + 8.5 + 8.5 + 8.5 = 81.5
      expect(decision.decision).toBe('retry');
    });
  });
});
