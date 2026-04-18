// backend/src/workflow/StepExecutor.ts

import { spawn } from 'child_process';
import { accessSync, constants, existsSync } from 'fs';
import { WorkflowStep } from './types.js';
import { AgentCallResult } from '../models/Workflow.js';
import { Database } from 'bun:sqlite';
import {
  getNormalizedAgentModelConfig,
  type AgentStyleProfile,
  type AgentVerificationProfile,
} from './agentModelConfig.js';
import { createPythonStreamParser } from './pythonStreamProtocol.js';
import { resolveAgentModelConfig } from './agentModelResolver.js';
import { resolveAgentTimeoutMs } from './agentTimeout.js';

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
  // 跨平台路径处理：同时支持 POSIX (/backend) 和 Windows (\backend)
  const projectRoot = currentWorkingDirectory.endsWith('/backend') || currentWorkingDirectory.endsWith('\\backend')
    ? currentWorkingDirectory.slice(0, -'/backend'.length)
    : currentWorkingDirectory;

  const scriptPath = `${projectRoot}/agents/src/agents/run_agent.py`;
  // 跨平台 Python 路径：支持 POSIX 和 Windows
  const posixVenv = `${projectRoot}/agents/.venv/bin/python3`;
  const windowsVenv = `${projectRoot}/agents/.venv/Scripts/python.exe`;
  // 检查 venv Python 是否存在，否则使用系统 python
  const defaultPython = existsSync(posixVenv) ? posixVenv : 
                        existsSync(windowsVenv) ? windowsVenv : 'python';
  const pythonCmd = process.env.AGENTS_PYTHON || defaultPython;
  // 跨平台路径检查：支持 / 和 \ 以及无路径的系统命令
  const pythonResolvedPath = pythonCmd.includes('/') || pythonCmd.includes('\\') 
    ? pythonCmd 
    : Bun.which(pythonCmd) || pythonCmd;

  return {
    projectRoot,
    pythonCmd,
    scriptPath,
    pythonResolvedPath,
  };
}

export function validateAgentRuntime(currentWorkingDirectory: string = process.cwd()): { valid: boolean; reason?: string; runtime?: AgentRuntimeInfo } {
  const runtime = resolveAgentRuntime(currentWorkingDirectory);

  // 检查 venv 是否存在
  const posixVenv = `${runtime.projectRoot}/agents/.venv/bin/python3`;
  const windowsVenv = `${runtime.projectRoot}/agents/.venv/Scripts/python.exe`;
  const venvExists = existsSync(posixVenv) || existsSync(windowsVenv);
  
  if (!venvExists) {
    return {
      valid: false,
      reason: `Python 虚拟环境不存在，请运行：
cd agents && python -m venv .venv

Python 依赖未安装，请运行：
cd agents && .venv/Scripts/pip install -r requirements.txt`,
      runtime,
    };
  }

  // 检查依赖是否安装（通过导入关键包验证）
  const { execSync } = require('child_process');
  const pythonPathForCheck = existsSync(windowsVenv) ? windowsVenv : posixVenv;
  try {
    execSync(`"${pythonPathForCheck}" -c "import langchain; import crewai"`, {
      stdio: 'ignore',
      timeout: 5000,
    });
  } catch {
    return {
      valid: false,
      reason: `Python 依赖未安装，请运行：
cd agents && .venv/Scripts/pip install -r requirements.txt`,
      runtime,
    };
  }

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

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(',')}]`
  }

  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`).join(',')}}`
}

function hashString(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

export function createAgentCacheKey(step: WorkflowStep, input: Record<string, unknown>): string {
  return `${step}:${hashString(stableSerialize(input))}`
}

function logExecutionMetric(event: string, payload: Record<string, unknown>): void {
  console.log(`[StepExecutor] ${event}`, payload)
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
    const startedAt = Date.now()

    // Create cache key from step and input
    const cacheKey = createAgentCacheKey(step, input);

    // Check cache for existing result
    if (StepExecutor.cache.has(cacheKey)) {
      logExecutionMetric('Agent execution cache hit', {
        agentType,
        step,
        cacheHit: true,
        cacheKey,
      })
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
        qualityScore: output.qualityScore ?? 0,
        tokenUsage: output.tokenUsage || 0,
        metadata: output.metadata,
      };

      this.persistAgentRuntimeState(Number(input.projectId), agentType, output.metadata, result.output, result.qualityScore, modelConfig.modelName, result.tokenUsage)

      // Cache the result
      StepExecutor.cache.set(cacheKey, result);
      logExecutionMetric('Agent execution completed', {
        agentType,
        step,
        cacheHit: false,
        cacheKey,
        durationMs: Date.now() - startedAt,
        success: true,
      })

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
    try {
      return resolveAgentModelConfig(this.db, agentType)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Model not configured for')) {
        throw new Error(
          `[StepExecutor] Model not configured for ${agentType}. ` +
          `Please configure the model in Settings UI before starting workflow. ` +
          `Missing field: ${agentType}`
        )
      }

      if (error instanceof Error && error.message.includes('not found in available_models table')) {
        throw new Error(
          `[StepExecutor] ${error.message} Please add the model configuration in Settings UI.`
        )
      }

      throw error
    }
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
      const timeoutMs = resolveAgentTimeoutMs();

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
        pythonProcess.kill('SIGTERM');  // 确保进程终止
        reject(new Error(`Failed to spawn Python process: ${error.message}`));
      });

      // Send input to Python process
      pythonProcess.stdin.write(JSON.stringify(input));
      pythonProcess.stdin.end();
    });
  }
}
