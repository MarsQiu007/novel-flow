// backend/src/workflow/ValidationEngine.ts

import { ValidationResult, WorkflowStep } from './types.js';

export class ValidationEngine {
  validateOutline(outline: any, plannedVolumes: number): ValidationResult {
    const issues: string[] = [];

    // Check main plot length
    if (!outline.mainPlot || outline.mainPlot.length < 500) {
      issues.push('Main plot must be at least 500 characters');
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

  validateCharacters(characters: any): ValidationResult {
    const issues: string[] = [];

    // Check protagonist exists
    if (!characters.protagonist) {
      issues.push('Must have a protagonist');
    } else {
      // Check protagonist profile completeness
      const requiredFields = ['name', 'age', 'personality', 'background', 'abilities', 'growthGoal'];
      for (const field of requiredFields) {
        if (!characters.protagonist[field]) {
          issues.push(`Protagonist must have ${field}`);
        }
      }
    }

    // Check core characters count
    if (!characters.coreCharacters || characters.coreCharacters.length < 3) {
      issues.push('Must have at least 3 core characters');
    }

    // Check relationships count
    if (!characters.relationships || characters.relationships.length < 5) {
      issues.push('Must have at least 5 relationship lines');
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? this.calculateCharacterScore(characters) : 50;

    return { passed, issues, qualityScore };
  }

  validateVolume(volume: any): ValidationResult {
    const issues: string[] = [];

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
    const qualityScore = passed ? 85 : 50;

    return { passed, issues, qualityScore };
  }

  validateChapter(chapter: any): ValidationResult {
    const issues: string[] = [];

    // Check core event
    if (!chapter.coreEvent || chapter.coreEvent.length < 100) {
      issues.push('Chapter must have core event description (至少100字)');
    }

    // Check word count in range
    if (!chapter.wordCount || chapter.wordCount < 2800 || chapter.wordCount > 4500) {
      issues.push('Chapter word count must be 2800-4500');
    }

    // Check dialogue exists
    if (!chapter.hasDialogue) {
      issues.push('Chapter must include dialogue');
    }

    const passed = issues.length === 0;
    const qualityScore = passed ? 80 : 50;

    return { passed, issues, qualityScore };
  }

  validate(step: WorkflowStep, output: any, context?: any): ValidationResult {
    switch (step) {
      case WorkflowStep.OUTLINE_GENERATION:
        return this.validateOutline(output, context?.plannedVolumes || 4);
      case WorkflowStep.CHARACTER_DESIGN:
        return this.validateCharacters(output);
      case WorkflowStep.VOLUME_PLANNING:
      case WorkflowStep.VOLUME_CONTENT_GENERATION:
        return this.validateVolume(output);
      case WorkflowStep.CHAPTER_PLANNING:
      case WorkflowStep.CHAPTER_CONTENT_GENERATION:
      case WorkflowStep.CHAPTER_TEXT_GENERATION:
        return this.validateChapter(output);
      default:
        // Optimization steps - basic quality check
        const qualityScore = output.qualityScore || 75;
        return {
          passed: qualityScore >= 70,
          issues: qualityScore < 70 ? ['Quality score below threshold'] : [],
          qualityScore
        };
    }
  }

  private isWorldSettingComplete(setting: any): boolean {
    return setting.era && setting.geography && setting.society && setting.powerSystem;
  }

  private isWordCountInRange(wordCount: any): boolean {
    return wordCount.min && wordCount.max && wordCount.optimal;
  }

  private calculateOutlineScore(outline: any): number {
    let score = 70;
    if (outline.mainPlot.length > 1000) score += 10;
    if (outline.worldSetting.details > 5) score += 10;
    return Math.min(score, 100);
  }

  private calculateCharacterScore(characters: any): number {
    let score = 75;
    if (characters.coreCharacters.length > 5) score += 5;
    if (characters.relationships.length > 8) score += 5;
    return Math.min(score, 100);
  }
}