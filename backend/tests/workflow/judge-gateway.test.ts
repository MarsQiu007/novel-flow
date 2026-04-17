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
        originality_score: 80,
        readability_score: 75
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 90*0.4 + 85*0.3 + 80*0.2 + 75*0.1 = 36 + 25.5 + 16 + 7.5 = 85
      expect(decision.decision).toBe('pass');
      expect(decision.reason).toContain('综合评分');
      expect(decision.reason).toContain('85.0');
    });

    it('should return retry when composite score is between 70 and 85', () => {
      const output = {
        quality_score: 75,
        consistency_score: 70,
        originality_score: 75,
        readability_score: 70
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 75*0.4 + 70*0.3 + 75*0.2 + 70*0.1 = 30 + 21 + 15 + 7 = 73
      expect(decision.decision).toBe('retry');
      expect(decision.reason).toContain('综合评分');
      expect(decision.issues).toBeDefined();
    });

    it('should return rollback when composite score is below 70', () => {
      const output = {
        quality_score: 60,
        consistency_score: 65,
        originality_score: 60,
        readability_score: 65
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 60*0.4 + 65*0.3 + 60*0.2 + 65*0.1 = 24 + 19.5 + 12 + 6.5 = 62
      expect(decision.decision).toBe('rollback');
      expect(decision.rollbackTarget).toBe('H');
      expect(decision.issues).toContain('composite_score_too_low');
    });

    it('should identify weak dimensions when retrying', () => {
      const output = {
        quality_score: 90,
        consistency_score: 65,
        originality_score: 85,
        readability_score: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
      expect(decision.issues).toContain('consistency_score_below_threshold');
      expect(decision.issues).toContain('readability_score_below_threshold');
      expect(decision.issues).not.toContain('quality_score_below_threshold');
      expect(decision.issues).not.toContain('originality_score_below_threshold');
    });

    it('should generate appropriate revision notes based on weak dimensions', () => {
      const output = {
        quality_score: 65,
        consistency_score: 85,
        originality_score: 60,
        readability_score: 80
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
        readability_score: 60
      };

      const customWeights: DimensionWeights = {
        quality: 0.7,
        consistency: 0.1,
        originality: 0.1,
        readability: 0.1
      };

      const decision = gateway.evaluate('H', output, ['H'], customWeights);

      // Expected with custom weights: 100*0.7 + 60*0.1 + 60*0.1 + 60*0.1 = 70 + 6 + 6 + 6 = 88
      expect(decision.decision).toBe('pass');

      // With default weights it would fail: 100*0.4 + 60*0.3 + 60*0.2 + 60*0.1 = 40 + 18 + 12 + 6 = 76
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
        readability_score: 60
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Should use multi-dimensional: 60*0.4 + 60*0.3 + 60*0.2 + 60*0.1 = 60
      expect(decision.decision).toBe('rollback');
    });
  });

  describe('Edge cases', () => {
    it('should use default scores when payload is missing', () => {
      const output = {};

      const decision = gateway.evaluate('H', output, ['H']);

      // All defaults are 80, composite = 80, which is below 85 threshold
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
        readability_score: 85
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('pass');
    });

    it('should retry exactly at threshold 70', () => {
      const output = {
        quality_score: 70,
        consistency_score: 70,
        originality_score: 70,
        readability_score: 70
      };

      const decision = gateway.evaluate('H', output, ['H']);

      expect(decision.decision).toBe('retry');
    });

    it('should retry just below pass threshold (84.9)', () => {
      const output = {
        quality_score: 84,
        consistency_score: 85,
        originality_score: 85,
        readability_score: 85
      };

      const decision = gateway.evaluate('H', output, ['H']);

      // Expected: 84*0.4 + 85*0.3 + 85*0.2 + 85*0.1 = 33.6 + 25.5 + 17 + 8.5 = 84.6
      expect(decision.decision).toBe('retry');
    });
  });

  describe('Score extraction', () => {
    it('should extract scores from nested payload structure', () => {
      const output = {
        data: {
          quality_score: 90,
          consistency_score: 90,
          originality_score: 90,
          readability_score: 90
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
        readability_score: 85
      };

      // Should use defaults for invalid numbers
      const decision = gateway.evaluate('H', output, ['H']);

      // quality=80, consistency=80, originality=80, readability=85
      // Expected: 80*0.4 + 80*0.3 + 80*0.2 + 85*0.1 = 32 + 24 + 16 + 8.5 = 80.5
      expect(decision.decision).toBe('retry');
    });
  });
});
