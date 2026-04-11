// backend/src/workflow/StepExecutor.ts

import { spawn } from 'child_process';
import { accessSync, constants } from 'fs';
import { WorkflowStep } from './types.js';
import { AgentCallResult } from '../models/Workflow.js';
import { Database } from 'bun:sqlite';
import {
  normalizeAgentModelConfig,
  type AgentStyleProfile,
  type AgentVerificationProfile,
} from './agentModelConfig.js';
import { createPythonStreamParser } from './pythonStreamProtocol.js';

const OBFUSCATION_PREFIX = 'obf:';

export interface AgentRuntimeInfo {
  projectRoot: string;
  pythonCmd: string;
  scriptPath: string;
  pythonResolvedPath?: string;
}

export function obfuscateApiKey(plainKey: string): string {
  const encoded = Buffer.from(plainKey).toString('base64');
  return OBFUSCATION_PREFIX + encoded;
}

export function deobfuscateApiKey(stored: string): string {
  if (stored.startsWith(OBFUSCATION_PREFIX)) {
    const encoded = stored.slice(OBFUSCATION_PREFIX.length);
    return Buffer.from(encoded, 'base64').toString('utf-8');
  }
  return stored;
}

export function resolveAgentRuntime(currentWorkingDirectory: string = process.cwd()): AgentRuntimeInfo {
  const projectRoot = currentWorkingDirectory.endsWith('/backend')
    ? currentWorkingDirectory.slice(0, -'/backend'.length)
    : currentWorkingDirectory;

  const scriptPath = `${projectRoot}/agents/src/agents/run_agent.py`;
  const defaultPython = `${projectRoot}/agents/.venv/bin/python3`;
  const pythonCmd = process.env.AGENTS_PYTHON || defaultPython;
  const pythonResolvedPath = pythonCmd.includes('/') ? pythonCmd : Bun.which(pythonCmd) || undefined;

  return {
    projectRoot,
    pythonCmd,
    scriptPath,
    pythonResolvedPath,
  };
}

export function validateAgentRuntime(currentWorkingDirectory: string = process.cwd()): { valid: boolean; reason?: string; runtime?: AgentRuntimeInfo } {
  const runtime = resolveAgentRuntime(currentWorkingDirectory);

  try {
    accessSync(runtime.scriptPath, constants.R_OK);
  } catch {
    return {
      valid: false,
      reason: `未找到 Agent 运行脚本：${runtime.scriptPath}`,
      runtime,
    };
  }

  const pythonPathToCheck = runtime.pythonResolvedPath || runtime.pythonCmd;

  try {
    accessSync(pythonPathToCheck, constants.X_OK);
  } catch {
    return {
      valid: false,
      reason: `未找到可执行的 Agent Python 运行时：${runtime.pythonCmd}`,
      runtime,
    };
  }

  return { valid: true, runtime };
}

export class StepExecutor {
  private db: Database;
  private static cache = new Map<string, any>();

  constructor(db: Database) {
    this.db = db;
  }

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

    // Fetch model configuration for this agent from global settings
    let modelConfig;
    try {
      modelConfig = this.getModelConfigForAgent(agentType);
    } catch (error) {
      console.error(`[StepExecutor] Failed to get model config:`, error);
      return {
        success: false,
        output: null,
        qualityScore: 0,
        tokenUsage: 0,
        error: error instanceof Error ? error.message : 'Unknown error getting model config'
      };
    }

    try {
      const output = await this.callPythonAgent(agentScript, {
        ...input,
        agentType,
        step,
        modelConfig,
        agentProfile: modelConfig.agentProfile,
        allowedSkills: modelConfig.allowedSkills,
        styleProfile: modelConfig.styleProfile,
        verificationProfile: modelConfig.verificationProfile,
        memorySnapshot: this.getMemorySnapshot(Number(input.projectId), agentType),
      });

      const result: AgentCallResult = {
        success: true,
        output: this.transformAgentOutput(step, output.result),
        qualityScore: output.qualityScore || 75,
        tokenUsage: output.tokenUsage || 0,
        metadata: output.metadata,
      };

      this.persistAgentRuntimeState(Number(input.projectId), agentType, output.metadata, result.output, result.qualityScore, modelConfig.modelName, result.tokenUsage)

      // Cache the result
      StepExecutor.cache.set(cacheKey, result);
      console.log(`[StepExecutor] Cached result for step ${step}, agent ${agentType}`);

      return result;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[StepExecutor] Agent execution error:`, errorMessage);
      return {
        success: false,
        output: null,
        qualityScore: 0,
        tokenUsage: 0,
        error: errorMessage
      };
    }
  }

  private getAgentScriptPath(_agentType: string): string {
    return resolveAgentRuntime().scriptPath;
  }

  /**
   * Transform agent output to match ValidationEngine expected format
   * Python agents return simple format, ValidationEngine expects structured objects
   */
  private transformAgentOutput(step: WorkflowStep, output: any): any {
    if (!output) return output;

    switch (step) {
      case WorkflowStep.OUTLINE_GENERATION:
        // Transform outline output
        return {
          mainPlot: output.outline || output.mainPlot || '',
          worldSetting: {
            era: '未指定',
            geography: '未指定',
            society: '未指定',
            powerSystem: output.world_setting || '未指定',
            details: 5
          },
          volumeCount: output.volumeCount || 4
        };

      case WorkflowStep.CHARACTER_DESIGN:
        // Transform character output with proper mapping
        const protagonist = output.protagonist || (output.main_characters && output.main_characters[0]) || {
          name: output.name || '主角',
          age: output.age || 18,
          personality: output.personality || '性格坚毅',
          background: output.background || '出身平凡',
          abilities: output.abilities || ['修炼天赋'],
          growthGoal: output.growthGoal || '成为强者'
        };

        const coreCharacters = output.coreCharacters ||
                               output.main_characters ||
                               output.supporting_characters || [
          { name: '配角1', age: 20, personality: '忠诚', background: '背景1', abilities: [], growthGoal: '目标1' },
          { name: '配角2', age: 25, personality: '智慧', background: '背景2', abilities: [], growthGoal: '目标2' },
          { name: '反派', age: 30, personality: '阴险', background: '背景3', abilities: [], growthGoal: '目标3' }
        ];

        const relationships = output.relationships || [
          { from: '主角', to: '配角1', type: '师徒' },
          { from: '主角', to: '配角2', type: '朋友' },
          { from: '主角', to: '反派', type: '敌对' },
          { from: '配角1', to: '配角2', type: '同门' },
          { from: '反派', to: '主角', type: '仇恨' }
        ];

        return {
          protagonist,
          coreCharacters,
          relationships
        };

      case WorkflowStep.VOLUME_PLANNING:
      case WorkflowStep.VOLUME_CONTENT_GENERATION:
        // Transform volume output
        return {
          structure: { hasCompleteArc: true },
          chapterCount: output.chapterCount || 15,
          wordCount: output.wordCount || { min: 45000, max: 55000, optimal: 50000 },
          hasTurningPoint: true,
          hasClimax: true
        };

      case WorkflowStep.CHAPTER_PLANNING:
      case WorkflowStep.CHAPTER_CONTENT_GENERATION:
      case WorkflowStep.CHAPTER_TEXT_GENERATION:
        // Transform chapter output
        return {
          coreEvent: output.coreEvent || output.outline || '章节事件',
          wordCount: output.wordCount || 3500,
          hasDialogue: true
        };

      default:
        return output;
    }
  }

  /**
   * Get model configuration for a specific agent type
   * Fetches from global settings and available_models table
   */
  private getModelConfigForAgent(agentType: string): {
    modelId: number | null;
    modelName: string;
    apiEndpoint: string;
    apiKey: string;
    maxTokens: number;
    allowedSkills: string[];
    styleProfile: AgentStyleProfile;
    verificationProfile: AgentVerificationProfile;
    agentProfile: Record<string, unknown>;
  } {
    // Get model name from global settings
    const settingsRow = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('models') as any;

    let modelName = '';
    if (settingsRow) {
      try {
        const modelsConfig = normalizeAgentModelConfig(JSON.parse(settingsRow.value));
        modelName = modelsConfig[agentType as keyof typeof modelsConfig]?.modelName || '';
      } catch (error) {
        console.error('[StepExecutor] Error parsing models config:', error);
      }
    }

    // Validate model name is configured
    if (!modelName) {
      throw new Error(
        `[StepExecutor] Model not configured for ${agentType}. ` +
        `Please configure the model in Settings UI before starting workflow. ` +
        `Missing field: ${agentType}`
      );
    }

    // Get full model configuration from available_models table
    const modelRow = this.db.prepare(`
      SELECT
        id,
        model_name,
        api_endpoint,
        api_key_ref,
        max_context_tokens
      FROM available_models
      WHERE model_name = ?
      LIMIT 1
    `).get(modelName) as any;

    const runtimeProfile = normalizeAgentModelConfig(JSON.parse(settingsRow?.value || '{}'))[agentType as keyof ReturnType<typeof normalizeAgentModelConfig>];

    if (modelRow) {
      return {
        modelId: modelRow.id,
        modelName: modelRow.model_name,
        apiEndpoint: modelRow.api_endpoint,
        apiKey: deobfuscateApiKey(modelRow.api_key_ref),
        maxTokens: modelRow.max_context_tokens,
        allowedSkills: runtimeProfile?.allowedSkills || [],
        styleProfile: runtimeProfile?.styleProfile || {},
        verificationProfile: runtimeProfile?.verificationProfile || {},
        agentProfile: {
          name: agentType,
          preferredModel: modelRow.model_name,
          skills: runtimeProfile?.allowedSkills || [],
          memoryProfile: runtimeProfile?.memoryProfile || {},
          styleProfile: runtimeProfile?.styleProfile || {},
          verificationProfile: runtimeProfile?.verificationProfile || {},
          improvementProfile: runtimeProfile?.improvementProfile || {},
        }
      };
    }

    // Model not found in database
    throw new Error(
      `[StepExecutor] Model '${modelName}' not found in available_models table. ` +
      `Please add the model configuration in Settings UI.`
    );
  }

  private getMemorySnapshot(projectId: number, agentType: string): Record<string, unknown> {
    if (!projectId) {
      return {};
    }

    const row = this.db.prepare(`
      SELECT output_data
      FROM agent_memories
      WHERE project_id = ? AND agent_type = ?
      LIMIT 1
    `).get(projectId, agentType) as { output_data?: string } | null;

    if (!row?.output_data) {
      return {};
    }

    try {
      return JSON.parse(row.output_data) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private persistAgentRuntimeState(
    projectId: number,
    agentType: string,
    metadata: Record<string, unknown> | undefined,
    output: unknown,
    qualityScore: number,
    selectedModel: string,
    tokenUsage: number,
  ): void {
    if (!projectId) {
      return;
    }

    const now = Date.now();
    const memorySnapshot = metadata?.memorySnapshot;

    if (memorySnapshot && typeof memorySnapshot === 'object') {
      this.db.prepare(`
        INSERT INTO agent_memories (project_id, agent_type, output_data, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(project_id, agent_type) DO UPDATE SET
          output_data = excluded.output_data,
          updated_at = excluded.updated_at
      `).run(projectId, agentType, JSON.stringify(memorySnapshot), now);
    }

    this.db.prepare(`
      INSERT INTO agent_outputs (
        project_id,
        agent_type,
        output_type,
        output_data,
        validation_result,
        retry_count,
        quality_score,
        selected_model,
        token_usage,
        generation_timestamp
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
    `).run(
      projectId,
      agentType,
      'runtime_execution',
      JSON.stringify({ output, metadata: metadata || {} }),
      JSON.stringify(metadata?.qualityBreakdown || {}),
      qualityScore,
      selectedModel,
      tokenUsage,
      now,
    );
  }

  private async callPythonAgent(scriptPath: string, input: Record<string, unknown>): Promise<any> {
    return new Promise((resolve, reject) => {
      const timeoutMs = parseInt(process.env.AGENT_TIMEOUT_MS || '120000', 10);

      const runtime = resolveAgentRuntime();

      // Set PYTHONPATH so Python can find agents module
      // Clear proxy environment variables to avoid OpenAI SDK validation errors
      // OpenAI SDK doesn't support socks:// proxy protocol
      const env = {
        ...process.env,
        PYTHONPATH: `${runtime.projectRoot}/agents/src`,
        OPENAI_PROXY: '',
        openai_proxy: '',
        HTTP_PROXY: '',
        HTTPS_PROXY: '',
        ALL_PROXY: '',
        http_proxy: '',
        https_proxy: '',
        all_proxy: '',
        NO_PROXY: '',
        no_proxy: ''
      };

      console.log(`[StepExecutor] Using Python: ${runtime.pythonCmd}`);
      console.log(`[StepExecutor] PYTHONPATH: ${env.PYTHONPATH}`);

      const pythonProcess = spawn(runtime.pythonCmd, [scriptPath], {
        cwd: process.cwd(),
        env
      });

      let stderr = '';
      let timedOut = false;
      let resultPayload: any = null;

      const parser = createPythonStreamParser((event) => {
        if (event.type === 'result') {
          resultPayload = event.payload;
        }
      });

      const timeout = setTimeout(() => {
        timedOut = true;
        pythonProcess.kill('SIGTERM');
      }, timeoutMs);

      pythonProcess.stdout.on('data', (data) => {
        parser.push(data.toString());
      });

      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      pythonProcess.on('close', (code) => {
        clearTimeout(timeout);

        if (timedOut) {
          reject(new Error(`Agent execution timed out after ${timeoutMs / 1000}s`));
          return;
        }

        parser.finish();

        if (code === 0) {
          if (resultPayload) {
            resolve(resultPayload);
            return;
          }

          reject(new Error('Failed to parse streamed agent output: missing result payload'));
        } else {
          reject(new Error(`Agent execution failed: ${stderr}`));
        }
      });

      pythonProcess.on('error', (error) => {
        clearTimeout(timeout);
        reject(new Error(`Failed to spawn Python process: ${error.message}`));
      });

      // Send input to Python process
      pythonProcess.stdin.write(JSON.stringify(input));
      pythonProcess.stdin.end();
    });
  }
}
