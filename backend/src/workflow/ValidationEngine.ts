// backend/src/workflow/ValidationEngine.ts

import { ValidationResult, WorkflowStep, Outline, Characters, Volume, Chapter, WorldSetting } from './types.js';

/**
 * Validation rules constants
 * Extracts magic numbers into named constants for maintainability
 */
const VALIDATION_RULES = {
  MIN_PLOT_LENGTH: 500,
  MIN_CORE_CHARACTERS: 3,
  MIN_RELATIONSHIPS: 5,
  MIN_CORE_EVENT_LENGTH: 100,
  MIN_CHAPTER_WORDS: 2800,
  MAX_CHAPTER_WORDS: 4500,
  QUALITY_THRESHOLDS: {
    OUTLINE_BASE: 70,
    CHARACTER_BASE: 75,
    VOLUME: 85,
    CHAPTER: 80,
    OPTIMIZATION: 70
  }
} as const;

/**
 * Context object for validation methods
 */
export interface ValidationContext {
  plannedVolumes?: number;
  chapterWordCountMin?: number;
  chapterWordCountMax?: number;
  [key: string]: unknown;
}

/**
 * ValidationEngine
 *
 * Responsible for validating workflow outputs at each step.
 * Ensures quality standards are met before proceeding to the next step.
 *
 * @example
 * ```typescript
 * const engine = new ValidationEngine();
 * const result = engine.validateOutline(outline, 4);
 * if (!result.passed) {
 *   console.log('Validation failed:', result.issues);
 * }
 * ```
 */
export class ValidationEngine {
  /**
   * Validates an outline against quality standards
   *
   * @param outline - The outline to validate
   * @param plannedVolumes - Expected number of volumes
   * @returns ValidationResult with pass/fail status, issues, and quality score
   *
   * Validation rules:
   * - Main plot must be at least 500 characters
   * - World setting must include era, geography, society, and power system
   * - Volume count must match planned volumes
   */
  validateOutline(outline: Outline | null | undefined, plannedVolumes: number): ValidationResult {
    const issues: string[] = [];

    // Null check
    if (!outline) {
      return { passed: false, issues: ['Outline is required'], qualityScore: 0 };
    }

    // Check main plot length
    if (!outline.mainPlot || outline.mainPlot.length < VALIDATION_RULES.MIN_PLOT_LENGTH) {
      issues.push(`Main plot must be at least ${VALIDATION_RULES.MIN_PLOT_LENGTH} characters`);
    }

    // Check world setting completeness
    if (!outline.worldSetting || !this.isWorldSettingComplete(outline.worldSetting)) {
      issues.push('World setting must include era, geography, society, and power system');
    }

    // Check volume count
    if (outline.volumeCount !== plannedVolumes) {
      issues.push(`Volume count must be ${plannedVolumes}`);
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? this.calculateOutlineScore(outline) : 50;

    return { passed, issues, qualityScore };
  }

  /**
   * Validates character designs against quality standards
   *
   * @param characters - The character data to validate
   * @returns ValidationResult with pass/fail status, issues, and quality score
   *
   * Validation rules:
   * - Must have a protagonist with name, age, personality, background, abilities, and growthGoal
   * - Must have at least 3 core characters
   * - Must have at least 5 relationship lines
   */
  validateCharacters(characters: Characters | null | undefined): ValidationResult {
    const issues: string[] = [];

    // Null check
    if (!characters) {
      return { passed: false, issues: ['Characters are required'], qualityScore: 0 };
    }

    // Check protagonist exists
    if (!characters.protagonist) {
      issues.push('Must have a protagonist');
    } else {
      // Check protagonist profile completeness
      const requiredFields = ['name', 'age', 'personality', 'background', 'abilities', 'growthGoal'] as const;
      for (const field of requiredFields) {
        if (!characters.protagonist[field]) {
          issues.push(`Protagonist must have ${field}`);
        }
      }
    }

    // Check core characters count
    if (!characters.coreCharacters || characters.coreCharacters.length < VALIDATION_RULES.MIN_CORE_CHARACTERS) {
      issues.push(`Must have at least ${VALIDATION_RULES.MIN_CORE_CHARACTERS} core characters`);
    }

    // Check relationships count
    if (!characters.relationships || characters.relationships.length < VALIDATION_RULES.MIN_RELATIONSHIPS) {
      issues.push(`Must have at least ${VALIDATION_RULES.MIN_RELATIONSHIPS} relationship lines`);
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? this.calculateCharacterScore(characters) : 50;

    return { passed, issues, qualityScore };
  }

  /**
   * Validates a volume structure against quality standards
   *
   * @param volume - The volume data to validate
   * @returns ValidationResult with pass/fail status, issues, and quality score
   *
   * Validation rules:
   * - Must have complete arc structure (起承转合)
   * - Must have at least 1 chapter
   * - Word count must be within target range (min, max, optimal)
   * - Must have a turning point
   * - Must have a climax
   */
  validateVolume(volume: Volume | null | undefined): ValidationResult {
    const issues: string[] = [];

    // Null check
    if (!volume) {
      return { passed: false, issues: ['Volume is required'], qualityScore: 0 };
    }

    // Check complete arc structure
    if (!volume.structure || !volume.structure.hasCompleteArc) {
      issues.push('Volume must have complete arc structure (起承转合)');
    }

    // Check chapter count
    if (!volume.chapterCount || volume.chapterCount < 1) {
      issues.push('Volume must have at least 1 chapter');
    }

    // Check word count in range
    if (!volume.wordCount || !this.isWordCountInRange(volume.wordCount)) {
      issues.push('Word count must be within target range');
    }

    // Check turning point
    if (!volume.hasTurningPoint) {
      issues.push('Volume must have a turning point');
    }

    // Check climax
    if (!volume.hasClimax) {
      issues.push('Volume must have a climax');
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? VALIDATION_RULES.QUALITY_THRESHOLDS.VOLUME : 50;

    return { passed, issues, qualityScore };
  }

  /**
   * Validates a chapter against quality standards
   *
   * @param chapter - The chapter data to validate
   * @returns ValidationResult with pass/fail status, issues, and quality score
   *
   * Validation rules:
   * - Must have core event description (at least 100 characters)
   * - Word count must be between 2800-4500
   * - Must include dialogue
   */
  validateChapter(chapter: Chapter | null | undefined, context?: ValidationContext): ValidationResult {
    const issues: string[] = [];
    const minChapterWords = context?.chapterWordCountMin || VALIDATION_RULES.MIN_CHAPTER_WORDS
    const maxChapterWords = context?.chapterWordCountMax || VALIDATION_RULES.MAX_CHAPTER_WORDS

    // Null check
    if (!chapter) {
      return { passed: false, issues: ['Chapter is required'], qualityScore: 0 };
    }

    // Check core event
    if (!chapter.coreEvent || chapter.coreEvent.length < VALIDATION_RULES.MIN_CORE_EVENT_LENGTH) {
      issues.push(`Chapter must have core event description (至少${VALIDATION_RULES.MIN_CORE_EVENT_LENGTH}字)`);
    }

    // Check word count in range
    if (!chapter.wordCount || chapter.wordCount < minChapterWords || chapter.wordCount > maxChapterWords) {
      issues.push(`Chapter word count must be ${minChapterWords}-${maxChapterWords}`);
    }

    // Check dialogue exists
    if (!chapter.hasDialogue) {
      issues.push('Chapter must include dialogue');
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? VALIDATION_RULES.QUALITY_THRESHOLDS.CHAPTER : 50;

    return { passed, issues, qualityScore };
  }

  /**
   * Routes validation to the appropriate method based on workflow step
   *
   * @param step - The current workflow step
   * @param output - The output data to validate (type depends on step)
   * @param context - Optional context data (e.g., plannedVolumes for outline validation)
   * @returns ValidationResult with pass/fail status, issues, and quality score
   */
  validate(
    step: WorkflowStep,
    output: Outline | Characters | Volume | Chapter | unknown,
    context?: ValidationContext
  ): ValidationResult {
    switch (step) {
      case WorkflowStep.OUTLINE_GENERATION:
        return this.validateOutline(output as Outline, context?.plannedVolumes || 4);

      case WorkflowStep.CHARACTER_DESIGN:
        return this.validateCharacters(output as Characters);

      case WorkflowStep.VOLUME_PLANNING:
      case WorkflowStep.VOLUME_CONTENT_GENERATION:
        return this.validateVolume(output as Volume);

      case WorkflowStep.CHAPTER_PLANNING:
      case WorkflowStep.CHAPTER_CONTENT_GENERATION:
      case WorkflowStep.CHAPTER_TEXT_GENERATION:
        return this.validateChapter(output as Chapter, context);

      default:
        // Optimization steps
        const outputObj = output as { qualityScore?: number };
        return {
          passed: (outputObj.qualityScore || 75) >= VALIDATION_RULES.QUALITY_THRESHOLDS.OPTIMIZATION,
          issues: (outputObj.qualityScore || 75) < VALIDATION_RULES.QUALITY_THRESHOLDS.OPTIMIZATION
            ? ['Quality score below threshold']
            : [],
          qualityScore: outputObj.qualityScore || 75
        };
    }
  }

  /**
   * Checks if a world setting has all required fields
   *
   * @param setting - The world setting to check
   * @returns true if all required fields are present
   */
  private isWorldSettingComplete(setting: WorldSetting | null | undefined): boolean {
    return !!(setting?.era && setting.geography && setting.society && setting.powerSystem);
  }

  /**
   * Checks if word count object has valid structure
   *
   * @param wordCount - The word count object to check
   * @returns true if min, max, and optimal are present
   */
  private isWordCountInRange(wordCount: { min: number; max: number; optimal: number } | null | undefined): boolean {
    return !!(wordCount?.min && wordCount.max && wordCount.optimal);
  }

  /**
   * Calculates quality score for outline
   *
   * @param outline - The outline to score
   * @returns Quality score between 0-100
   *
   * Scoring criteria:
   * - Base score: 70
   * - +10 if main plot > 1000 characters
   * - +10 if world setting details > 5
   */
  private calculateOutlineScore(outline: Outline): number {
    let score = VALIDATION_RULES.QUALITY_THRESHOLDS.OUTLINE_BASE;
    if (outline.mainPlot.length > 1000) score += 10;
    if (outline.worldSetting.details && outline.worldSetting.details > 5) score += 10;
    return Math.min(score, 100);
  }

  /**
   * Calculates quality score for characters
   *
   * @param characters - The character data to score
   * @returns Quality score between 0-100
   *
   * Scoring criteria:
   * - Base score: 75
   * - +5 if core characters > 5
   * - +5 if relationships > 8
   */
  private calculateCharacterScore(characters: Characters): number {
    let score = VALIDATION_RULES.QUALITY_THRESHOLDS.CHARACTER_BASE;
    if (characters.coreCharacters && characters.coreCharacters.length > 5) score += 5;
    if (characters.relationships && characters.relationships.length > 8) score += 5;
    return Math.min(score, 100);
  }
}
