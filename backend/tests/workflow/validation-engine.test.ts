// backend/tests/workflow/validation-engine.test.ts

import { describe, it, expect } from 'vitest';
import { ValidationEngine } from '../../src/workflow/ValidationEngine.js';
import { WorkflowStep } from '../../src/workflow/types.js';

function createValidProtagonist() {
  return {
    name: 'John',
    age: 25,
    personality: 'Brave',
    background: 'Unknown',
    abilities: ['Magic'],
    growthGoal: 'Become stronger'
  };
}

describe('ValidationEngine', () => {
  const engine = new ValidationEngine();

  describe('validateOutline', () => {
    it('should pass valid outline', () => {
      const outline = {
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        volumeCount: 4
      };

      const result = engine.validateOutline(outline, 4);

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.qualityScore).toBeGreaterThanOrEqual(70);
    });

    it('should fail when main plot is too short', () => {
      const outline = {
        mainPlot: 'Short plot',
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        volumeCount: 4
      };

      const result = engine.validateOutline(outline, 4);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Main plot must be at least 500 characters');
      expect(result.qualityScore).toBe(50);
    });

    it('should fail when world setting is incomplete', () => {
      const outline = {
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: '',
          powerSystem: ''
          // missing society and powerSystem
        },
        volumeCount: 4
      };

      const result = engine.validateOutline(outline, 4);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('World setting must include era, geography, society, and power system');
    });

    it('should fail when volume count does not match', () => {
      const outline = {
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        volumeCount: 3
      };

      const result = engine.validateOutline(outline, 4);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Volume count must be 4');
    });

    it('should give higher quality score for longer main plot', () => {
      const outline = {
        mainPlot: 'A'.repeat(1200),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic',
          details: 6
        },
        volumeCount: 4
      };

      const result = engine.validateOutline(outline, 4);

      expect(result.passed).toBe(true);
      expect(result.qualityScore).toBeGreaterThan(70);
    });
  });

  describe('validateCharacters', () => {
    it('should pass valid characters', () => {
      const characters = {
        protagonist: {
          ...createValidProtagonist()
        },
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
        relationships: [
          { from: 'John', to: 'Alice', type: 'friend' },
          { from: 'John', to: 'Bob', type: 'rival' },
          { from: 'Alice', to: 'Bob', type: 'sibling' },
          { from: 'John', to: 'Charlie', type: 'mentor' },
          { from: 'Bob', to: 'Charlie', type: 'enemy' }
        ]
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.qualityScore).toBeGreaterThanOrEqual(75);
    });

    it('should fail when protagonist is missing', () => {
      const characters = {
        protagonist: null,
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
        relationships: new Array(5).fill({ from: 'A', to: 'B', type: 'friend' })
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Must have a protagonist');
      expect(result.qualityScore).toBe(50);
    });

    it('should fail when protagonist is incomplete', () => {
      const characters = {
        protagonist: {
          name: 'John',
          age: 25,
          abilities: undefined
          // missing other required fields
        },
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
        relationships: new Array(5).fill({ from: 'A', to: 'B', type: 'friend' })
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Protagonist must have personality');
      expect(result.issues).toContain('Protagonist must have background');
      expect(result.issues).toContain('Protagonist must have abilities');
      expect(result.issues).toContain('Protagonist must have growthGoal');
    });

    it('should fail when not enough core characters', () => {
      const characters = {
        protagonist: {
          ...createValidProtagonist()
        },
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }],
        relationships: new Array(5).fill({ from: 'A', to: 'B', type: 'friend' })
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Must have at least 3 core characters');
    });

    it('should fail when not enough relationships', () => {
      const characters = {
        protagonist: {
          ...createValidProtagonist()
        },
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
        relationships: [
          { from: 'A', to: 'B', type: 'friend' },
          { from: 'B', to: 'C', type: 'enemy' }
        ]
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Must have at least 5 relationship lines');
    });

    it('should give higher quality score for more characters and relationships', () => {
      const characters = {
        protagonist: {
          ...createValidProtagonist()
        },
        coreCharacters: [
          { name: 'Alice' },
          { name: 'Bob' },
          { name: 'Charlie' },
          { name: 'David' },
          { name: 'Eve' },
          { name: 'Frank' }
        ],
        relationships: new Array(10).fill({ from: 'A', to: 'B', type: 'friend' })
      };

      const result = engine.validateCharacters(characters);

      expect(result.passed).toBe(true);
      expect(result.qualityScore).toBeGreaterThan(75);
    });
  });

  describe('validateVolume', () => {
    it('should pass valid volume', () => {
      const volume = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.qualityScore).toBe(85);
    });

    it('should fail when arc structure is incomplete', () => {
      const volume = {
        structure: { hasCompleteArc: false },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Volume must have complete arc structure (起承转合)');
    });

    it('should fail when chapter count is invalid', () => {
      const volume = {
        structure: { hasCompleteArc: true },
        chapterCount: 0,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Volume must have at least 1 chapter');
    });

    it('should fail when word count is invalid', () => {
      const volume = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: undefined,
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Word count must be within target range');
    });

    it('should fail when turning point is missing', () => {
      const volume = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: false,
        hasClimax: true
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Volume must have a turning point');
    });

    it('should fail when climax is missing', () => {
      const volume = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: false
      };

      const result = engine.validateVolume(volume);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Volume must have a climax');
    });
  });

  describe('validateChapter', () => {
    it('should pass valid chapter', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 3000,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter);

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.qualityScore).toBe(80);
    });

    it('should fail when core event is too short', () => {
      const chapter = {
        coreEvent: 'Short',
        wordCount: 3000,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Chapter must have core event description (至少100字)');
    });

    it('should fail when word count is below range', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 2500,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Chapter word count must be 2800-4500');
    });

    it('should fail when word count is above range', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 5000,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Chapter word count must be 2800-4500');
    });

    it('should validate chapter against dynamic configured range', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 2200,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter, {
        chapterWordCountMin: 2000,
        chapterWordCountMax: 2600,
      });

      expect(result.passed).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('should report dynamic range in validation issues', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 1800,
        hasDialogue: true
      };

      const result = engine.validateChapter(chapter, {
        chapterWordCountMin: 2000,
        chapterWordCountMax: 2600,
      });

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Chapter word count must be 2000-2600');
    });

    it('should fail when dialogue is missing', () => {
      const chapter = {
        coreEvent: 'A'.repeat(150),
        wordCount: 3000,
        hasDialogue: false
      };

      const result = engine.validateChapter(chapter);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Chapter must include dialogue');
    });
  });

  describe('validate', () => {
    it('should route to validateOutline for OUTLINE_GENERATION step', () => {
      const output = {
        mainPlot: 'A'.repeat(600),
        worldSetting: {
          era: 'Modern',
          geography: 'Urban',
          society: 'Complex',
          powerSystem: 'Magic'
        },
        volumeCount: 4
      };

      const result = engine.validate(WorkflowStep.OUTLINE_GENERATION, output, { plannedVolumes: 4 });

      expect(result.passed).toBe(true);
    });

    it('should route to validateCharacters for CHARACTER_DESIGN step', () => {
      const output = {
        protagonist: {
          ...createValidProtagonist()
        },
        coreCharacters: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }],
        relationships: new Array(5).fill({ from: 'A', to: 'B', type: 'friend' })
      };

      const result = engine.validate(WorkflowStep.CHARACTER_DESIGN, output);

      expect(result.passed).toBe(true);
    });

    it('should route to validateVolume for VOLUME_PLANNING step', () => {
      const output = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validate(WorkflowStep.VOLUME_PLANNING, output);

      expect(result.passed).toBe(true);
    });

    it('should route to validateVolume for VOLUME_CONTENT_GENERATION step', () => {
      const output = {
        structure: { hasCompleteArc: true },
        chapterCount: 15,
        wordCount: { min: 50000, max: 80000, optimal: 65000 },
        hasTurningPoint: true,
        hasClimax: true
      };

      const result = engine.validate(WorkflowStep.VOLUME_CONTENT_GENERATION, output);

      expect(result.passed).toBe(true);
    });

    it('should route to validateChapter for CHAPTER_PLANNING step', () => {
      const output = {
        coreEvent: 'A'.repeat(150),
        wordCount: 3000,
        hasDialogue: true
      };

      const result = engine.validate(WorkflowStep.CHAPTER_PLANNING, output);

      expect(result.passed).toBe(true);
    });

    it('should route to validateChapter for CHAPTER_CONTENT_GENERATION step', () => {
      const output = {
        coreEvent: 'A'.repeat(150),
        wordCount: 3000,
        hasDialogue: true
      };

      const result = engine.validate(WorkflowStep.CHAPTER_CONTENT_GENERATION, output);

      expect(result.passed).toBe(true);
    });

    it('should route to validateChapter for CHAPTER_TEXT_GENERATION step', () => {
      const output = {
        coreEvent: 'A'.repeat(150),
        wordCount: 3000,
        hasDialogue: true
      };

      const result = engine.validate(WorkflowStep.CHAPTER_TEXT_GENERATION, output);

      expect(result.passed).toBe(true);
    });

    it('should handle optimization steps with quality score check', () => {
      const output = { qualityScore: 85 };

      const result = engine.validate(WorkflowStep.PLOT_OPTIMIZATION, output);

      expect(result.passed).toBe(true);
      expect(result.qualityScore).toBe(85);
    });

    it('should fail optimization steps with low quality score', () => {
      const output = { qualityScore: 60 };

      const result = engine.validate(WorkflowStep.STYLE_UNIFICATION, output);

      expect(result.passed).toBe(false);
      expect(result.issues).toContain('Quality score below threshold');
      expect(result.qualityScore).toBe(60);
    });

    it('should use default quality score for optimization steps without score', () => {
      const output = {};

      const result = engine.validate(WorkflowStep.CHARACTER_CONSISTENCY, output);

      expect(result.passed).toBe(true);
      expect(result.qualityScore).toBe(75);
    });
  });
});
