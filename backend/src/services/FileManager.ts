// backend/src/services/FileManager.ts

import { Database } from 'bun:sqlite';
import { mkdir, writeFile, readFile, access, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { Outline, Characters, Chapter } from '../workflow/types.js';
import type { Project } from '../models/Project.js';

/**
 * FileManager
 *
 * Manages file system operations for novel project output.
 * Creates directory structures, writes chapter files, outlines, characters,
 * and exports full novels in various formats.
 *
 * Directory Structure:
 * {outputDirectory}/{projectName}/
 * ├── project.json          # Project metadata
 * ├── outline.md            # Outline
 * ├── characters.json       # Character profiles
 * ├── volumes/
 * │   ├── volume-01/
 * │   │   ├── chapter-001.md
 * │   │   ├── chapter-002.md
 * │   │   └── ...
 * │   └── volume-02/
 * └── exports/
 *     └── full-novel.md
 */
export class FileManager {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * Create project directory structure
   *
   * @param project - Project metadata
   * @returns Absolute path to project directory
   */
  async createProjectDirectory(project: Project): Promise<string> {
    const projectPath = this.getProjectPath(project.id);

    try {
      // Create main project directory
      await mkdir(projectPath, { recursive: true });

      // Create volumes directory
      await mkdir(join(projectPath, 'volumes'), { recursive: true });

      // Create exports directory
      await mkdir(join(projectPath, 'exports'), { recursive: true });

      // Write project metadata
      await this.writeProjectMetadata(project);

      console.log(`[FileManager] Project directory created: ${projectPath}`);
      return projectPath;
    } catch (error) {
      console.error(`[FileManager] Error creating project directory:`, error);
      throw error;
    }
  }

  /**
   * Write project metadata JSON file
   *
   * @param project - Project metadata
   */
  private async writeProjectMetadata(project: Project): Promise<void> {
    const projectPath = this.getProjectPath(project.id);
    const metadataPath = join(projectPath, 'project.json');

    const metadata = {
      id: project.id,
      name: project.name,
      genre: project.genre,
      targetWordCount: {
        min: project.targetWordCountMin,
        max: project.targetWordCountMax,
        optimal: project.targetWordCountOptimal
      },
      chapterWordCount: {
        min: project.chapterWordCountMin,
        max: project.chapterWordCountMax,
      },
      actualWordCount: project.actualWordCount,
      status: project.status,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      userInput: project.userInput,
      outputDirectory: project.outputDirectory
    };

    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');
  }

  /**
   * Write outline to markdown file
   *
   * @param projectId - Project ID
   * @param outline - Outline data
   */
  async writeOutline(projectId: number, outline: Outline): Promise<void> {
    const projectPath = this.getProjectPath(projectId);
    const outlinePath = join(projectPath, 'outline.md');

    // Format outline as markdown
    const content = this.formatOutlineMarkdown(outline);

    await writeFile(outlinePath, content, 'utf-8');
    console.log(`[FileManager] Outline written: ${outlinePath}`);
  }

  /**
   * Format outline as markdown
   *
   * @param outline - Outline data
   * @returns Markdown formatted outline
   */
  private formatOutlineMarkdown(outline: Outline): string {
    let md = '# 小说大纲\n\n';

    md += `## 主线情节\n\n${outline.mainPlot}\n\n`;

    md += '## 世界设定\n\n';
    md += `- **时代**: ${outline.worldSetting.era}\n`;
    md += `- **地理**: ${outline.worldSetting.geography}\n`;
    md += `- **社会**: ${outline.worldSetting.society}\n`;
    md += `- **力量体系**: ${outline.worldSetting.powerSystem}\n\n`;

    md += `## 卷数规划\n\n总计 ${outline.volumeCount} 卷\n`;

    return md;
  }

  /**
   * Write characters to JSON file
   *
   * @param projectId - Project ID
   * @param characters - Characters data
   */
  async writeCharacters(projectId: number, characters: Characters): Promise<void> {
    const projectPath = this.getProjectPath(projectId);
    const charactersPath = join(projectPath, 'characters.json');

    await writeFile(charactersPath, JSON.stringify(characters, null, 2), 'utf-8');
    console.log(`[FileManager] Characters written: ${charactersPath}`);
  }

  /**
   * Write chapter to markdown file in volume directory
   *
   * @param projectId - Project ID
   * @param volumeNum - Volume number (1-based)
   * @param chapterNum - Chapter number (1-based within volume)
   * @param chapter - Chapter content
   * @param chapterText - Chapter text content
   */
  async writeChapter(
    projectId: number,
    volumeNum: number,
    chapterNum: number,
    chapter: Chapter,
    chapterText: string
  ): Promise<void> {
    const projectPath = this.getProjectPath(projectId);
    const volumeDir = join(projectPath, 'volumes', `volume-${String(volumeNum).padStart(2, '0')}`);
    const chapterFile = join(volumeDir, `chapter-${String(chapterNum).padStart(3, '0')}.md`);

    // Create volume directory if it doesn't exist
    await mkdir(volumeDir, { recursive: true });

    // Format chapter as markdown
    const content = this.formatChapterMarkdown(chapter, chapterText);

    await writeFile(chapterFile, content, 'utf-8');
    console.log(`[FileManager] Chapter written: ${chapterFile}`);
  }

  /**
   * Format chapter as markdown
   *
   * @param chapter - Chapter metadata
   * @param chapterText - Chapter text content
   * @returns Markdown formatted chapter
   */
  private formatChapterMarkdown(chapter: Chapter, chapterText: string): string {
    let md = `# 章节\n\n`;
    md += `**核心事件**: ${chapter.coreEvent}\n\n`;
    md += `**字数**: ${chapter.wordCount}\n\n`;
    md += `---\n\n`;
    md += chapterText;

    return md;
  }

  /**
   * Export full novel as single markdown file
   *
   * @param projectId - Project ID
   * @returns Path to exported novel file
   */
  async exportFullNovel(projectId: number): Promise<string> {
    const projectPath = this.getProjectPath(projectId);
    const exportPath = join(projectPath, 'exports', 'full-novel.md');

    // Get project metadata
    const project = await this.getProject(projectId);

    let novelContent = `# ${project.name}\n\n`;
    novelContent += `**类型**: ${project.genre}\n\n`;
    novelContent += `**总字数**: ${project.actualWordCount}\n\n`;
    novelContent += `---\n\n`;

    // Read outline
    const outlinePath = join(projectPath, 'outline.md');
    try {
      const outline = await readFile(outlinePath, 'utf-8');
      novelContent += outline + '\n\n---\n\n';
    } catch (error) {
      console.warn('[FileManager] Outline file not found');
    }

    // Read all volumes and chapters
    const volumesPath = join(projectPath, 'volumes');
    const volumeDirs = await this.getSortedDirectories(volumesPath);

    for (const volumeDir of volumeDirs) {
      const volumeName = volumeDir.replace('volume-', '第').replace(/0(\d)/, '$1卷');
      novelContent += `# ${volumeName}\n\n`;

      const volumePath = join(volumesPath, volumeDir);
      const chapterFiles = await this.getSortedFiles(volumePath, '.md');

      for (const chapterFile of chapterFiles) {
        const chapterPath = join(volumePath, chapterFile);
        const chapterContent = await readFile(chapterPath, 'utf-8');
        novelContent += chapterContent + '\n\n';
      }
    }

    await writeFile(exportPath, novelContent, 'utf-8');
    console.log(`[FileManager] Full novel exported: ${exportPath}`);

    return exportPath;
  }

  /**
   * Get project file path
   *
   * @param projectId - Project ID
   * @returns Absolute path to project directory
   */
  getProjectPath(projectId: number): string {
    const project = this.db.prepare('SELECT name, output_directory FROM novel_projects WHERE id = ?').get(projectId) as any;

    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    const projectName = this.sanitizeProjectName(project.name);
    return join(project.output_directory || './novels', projectName);
  }

  /**
   * Get project from database
   *
   * @param projectId - Project ID
   * @returns Project metadata
   */
  private async getProject(projectId: number): Promise<Project> {
    const row = this.db.prepare(
      'SELECT * FROM novel_projects WHERE id = ?'
    ).get(projectId) as any;

    if (!row) {
      throw new Error(`Project ${projectId} not found`);
    }

    return {
      id: row.id,
      name: row.name,
      genre: row.genre,
      targetWordCountMin: row.target_word_count_min,
      targetWordCountMax: row.target_word_count_max,
      targetWordCountOptimal: row.target_word_count_optimal,
      chapterWordCountMin: row.chapter_word_count_min,
      chapterWordCountMax: row.chapter_word_count_max,
      actualWordCount: row.actual_word_count,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      userInput: row.user_input,
      outputDirectory: row.output_directory
    };
  }

  /**
   * Update project configuration file
   *
   * @param projectId - Project ID
   * @param updates - Fields to update
   */
  async updateProjectConfig(projectId: number, updates: Partial<Project>): Promise<void> {
    const projectPath = this.getProjectPath(projectId);
    const configPath = join(projectPath, 'project.json');

    // Read existing config
    let config: any = {};
    try {
      const existing = await readFile(configPath, 'utf-8');
      config = JSON.parse(existing);
    } catch (error) {
      // File doesn't exist, will create new one
    }

    // Merge updates
    Object.assign(config, updates);

    // Write updated config
    await writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
    console.log(`[FileManager] Project config updated: ${configPath}`);
  }

  /**
   * Check if project directory exists
   *
   * @param projectId - Project ID
   * @returns True if directory exists
   */
  async projectDirectoryExists(projectId: number): Promise<boolean> {
    try {
      const projectPath = this.getProjectPath(projectId);
      await access(projectPath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get sorted list of directories in a path
   *
   * @param path - Directory path
   * @returns Sorted array of directory names
   */
  private async getSortedDirectories(path: string): Promise<string[]> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      return entries
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort();
    } catch (error) {
      return [];
    }
  }

  /**
   * Get sorted list of files with specific extension
   *
   * @param path - Directory path
   * @param extension - File extension to filter
   * @returns Sorted array of file names
   */
  private async getSortedFiles(path: string, extension: string): Promise<string[]> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      return entries
        .filter(entry => entry.isFile() && entry.name.endsWith(extension))
        .map(entry => entry.name)
        .sort();
    } catch (error) {
      return [];
    }
  }

  /**
   * Sanitize project name for filesystem
   *
   * @param name - Project name
   * @returns Sanitized name safe for filesystem
   */
  private sanitizeProjectName(name: string): string {
    // Replace spaces and special characters with hyphens
    return name
      .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
  }

  /**
   * Delete project directory and all contents
   *
   * @param projectId - Project ID
   */
  async deleteProjectDirectory(projectId: number): Promise<void> {
    const projectPath = this.getProjectPath(projectId);

    // Note: This is a destructive operation
    // In production, you might want to implement recursive deletion with proper error handling
    console.warn(`[FileManager] Project directory deletion requested: ${projectPath}`);
    // TODO: Implement with proper safety checks
  }
}
