// backend/src/workflow/StepExecutor.ts

import { spawn } from 'child_process';
import { WorkflowStep } from './types.js';
import { AgentCallResult } from '../models/Workflow.js';

export class StepExecutor {
  // Static cache for agent calls to avoid redundant subprocess spawning
  private static cache = new Map<string, any>();

  private readonly stepAgentMapping: Record<WorkflowStep, string> = {
    [WorkflowStep.OUTLINE_GENERATION]: 'OutlineAgent',
    [WorkflowStep.CHARACTER_DESIGN]: 'CharacterAgent',
    [WorkflowStep.VOLUME_PLANNING]: 'VolumeOutlineAgent',
    [WorkflowStep.VOLUME_CONTENT_GENERATION]: 'VolumeOutlineAgent',
    [WorkflowStep.CHAPTER_PLANNING]: 'ChapterOutlineAgent',
    [WorkflowStep.CHAPTER_CONTENT_GENERATION]: 'ContentGenerationAgent',
    [WorkflowStep.CHAPTER_TEXT_GENERATION]: 'ContentGenerationAgent',
    [WorkflowStep.PLOT_OPTIMIZATION]: 'PlotOptimizationAgent',
    [WorkflowStep.STYLE_UNIFICATION]: 'StyleConsistencyAgent',
    [WorkflowStep.CHARACTER_CONSISTENCY]: 'CharacterConsistencyAgent',
    [WorkflowStep.POLISH]: 'PolishAgent',
    [WorkflowStep.READER_ASSESSMENT]: 'ReaderAgent',
    [WorkflowStep.FINAL_APPROVAL]: 'FinalApprovalAgent'
  };

  /**
   * Clear the agent call cache
   * Should be called between workflows to prevent stale data
   */
  static clearCache(): void {
    StepExecutor.cache.clear();
    console.log('[StepExecutor] Cache cleared');
  }

  /**
   * Get cache statistics
   */
  static getCacheStats(): { size: number; keys: string[] } {
    return {
      size: StepExecutor.cache.size,
      keys: Array.from(StepExecutor.cache.keys())
    };
  }

  getAgentType(step: WorkflowStep): string {
    return this.stepAgentMapping[step] || 'UnknownAgent';
  }

  async executeAgent(step: WorkflowStep, input: Record<string, unknown>): Promise<AgentCallResult> {
    const agentType = this.getAgentType(step);

    // Create cache key from step and input
    const cacheKey = `${step}:${JSON.stringify(input)}`;

    // Check cache for existing result
    if (StepExecutor.cache.has(cacheKey)) {
      console.log(`[StepExecutor] Cache hit for step ${step}, agent ${agentType}`);
      return StepExecutor.cache.get(cacheKey);
    }

    const agentScript = this.getAgentScriptPath(agentType);

    try {
      const output = await this.callPythonAgent(agentScript, {
        ...input,
        agentType,
        step
      });

      const result: AgentCallResult = {
        success: true,
        output: output.result,
        qualityScore: output.qualityScore || 75,
        tokenUsage: output.tokenUsage || 0
      };

      // Cache the result
      StepExecutor.cache.set(cacheKey, result);
      console.log(`[StepExecutor] Cached result for step ${step}, agent ${agentType}`);

      return result;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        output: null,
        qualityScore: 0,
        tokenUsage: 0,
        error: errorMessage
      };
    }
  }

  private getAgentScriptPath(agentType: string): string {
    const agentMap: Record<string, string> = {
      'OutlineAgent': 'agents/src/agents/outline_agent.py',
      'CharacterAgent': 'agents/src/agents/character_agent.py',
      'VolumeOutlineAgent': 'agents/src/agents/volume_outline_agent.py',
      'ChapterOutlineAgent': 'agents/src/agents/chapter_outline_agent.py',
      'ContentGenerationAgent': 'agents/src/agents/content_generation_agent.py',
      'PlotOptimizationAgent': 'agents/src/agents/plot_optimization_agent.py',
      'StyleConsistencyAgent': 'agents/src/agents/style_consistency_agent.py',
      'CharacterConsistencyAgent': 'agents/src/agents/character_consistency_agent.py',
      'PolishAgent': 'agents/src/agents/polish_agent.py',
      'ReaderAgent': 'agents/src/agents/reader_agent.py'
    };
    return agentMap[agentType] || 'agents/src/main.py';
  }

  private async callPythonAgent(scriptPath: string, input: Record<string, unknown>): Promise<any> {
    return new Promise((resolve, reject) => {
      const pythonProcess = spawn('python3', [scriptPath], {
        cwd: process.cwd()
      });

      let stdout = '';
      let stderr = '';

      pythonProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      pythonProcess.on('close', (code) => {
        if (code === 0) {
          try {
            const result = JSON.parse(stdout);
            resolve(result);
          } catch {
            reject(new Error(`Failed to parse agent output: ${stdout}`));
          }
        } else {
          reject(new Error(`Agent execution failed: ${stderr}`));
        }
      });

      pythonProcess.on('error', (error) => {
        reject(new Error(`Failed to spawn Python process: ${error.message}`));
      });

      // Send input to Python process
      pythonProcess.stdin.write(JSON.stringify(input));
      pythonProcess.stdin.end();
    });
  }
}